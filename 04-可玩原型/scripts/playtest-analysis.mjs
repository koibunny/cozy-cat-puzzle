const validNumber=n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER/500;
const outcomes=new Set(['in_progress','completed','restarted','switched','interrupted']);
const counters=['placements','rotations','returns','undos','invalidDrops','hintRequests','positionHints'];
const median=values=>{if(!values.length)return null;const a=[...values].sort((x,y)=>x-y),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;};
const percentile=(values,p)=>{const a=[...values].sort((x,y)=>x-y);return a.length?a[Math.ceil(p*a.length)-1]:null;};
const rank=e=>e.outcome==='completed'?2:e.outcome==='in_progress'?0:1;

// Imports are snapshots of local logs, not independent players or attempts.
export function analyzePlaytests(exports,levels){
  const unique=new Map(),quality={files:exports.length,legacyFiles:0,invalidEntries:0,duplicateSnapshots:0,automatedAttemptsExcluded:0,replayAttemptsExcluded:0,discardedHistoryReported:0};
  for(const data of exports){
    if(data?.schemaVersion!==2||!Array.isArray(data.attempts)||typeof data.participantId!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(data.participantId)){quality.legacyFiles++;continue;}
    quality.discardedHistoryReported=Math.max(quality.discardedHistoryReported,validNumber(data.discardedAttempts)?data.discardedAttempts:0);
    for(const entry of data.attempts){
      if(!entry||typeof entry.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(entry.id)||!levels.some(l=>l.id===entry.level)||!validNumber(entry.activeMs)||!outcomes.has(entry.outcome)||!Array.isArray(entry.versions)||!entry.versions.length||entry.versions.some(v=>typeof v!=='string'||!/^\d+\.\d+\.\d+$/.test(v))||typeof entry.sourceSHA256!=='string'||!/^[a-f0-9]{64}$/i.test(entry.sourceSHA256)||counters.some(k=>!Number.isInteger(entry.counters?.[k])||!validNumber(entry.counters[k]))||!['local-player','automated-test'].includes(entry.source)){quality.invalidEntries++;continue;}
      const key=data.participantId+':'+entry.id,old=unique.get(key),item={...entry,participantId:data.participantId,source:entry.source==='automated-test'||data.source==='automated-test'?'automated-test':'local-player',exportedAt:data.exportedAt,platform:data.platform,truncatedHistory:data.discardedAttempts>0};
      if(old){quality.duplicateSnapshots++;const newer=Date.parse(item.updatedAt??item.exportedAt)||0,previous=Date.parse(old.updatedAt??old.exportedAt)||0;if(rank(item)<rank(old)||rank(item)===rank(old)&&newer<previous)continue;}
      unique.set(key,item);
    }
  }
  const included=[];
  for(const entry of unique.values()){
    if(entry.source==='automated-test'){quality.automatedAttemptsExcluded++;continue;}
    if(entry.replay){quality.replayAttemptsExcluded++;continue;}
    included.push(entry);
  }
  const cohorts=new Map(),versionsByClientLevel=new Map();
  for(const entry of included){
    const clientKey=entry.participantId+'|'+entry.level+'|'+entry.sourceSHA256;
    if(!versionsByClientLevel.has(clientKey))versionsByClientLevel.set(clientKey,new Set());for(const version of entry.versions)versionsByClientLevel.get(clientKey).add(version);
    const key=entry.sourceSHA256+'|'+entry.versions.join(' → ');
    if(!cohorts.has(key))cohorts.set(key,{sourceSHA256:entry.sourceSHA256,versions:entry.versions,attempts:[]});cohorts.get(key).attempts.push(entry);
  }
  const groups=[...cohorts.values()].map(cohort=>({sourceSHA256:cohort.sourceSHA256,versions:cohort.versions,levels:levels.map(level=>{
    const attempts=cohort.attempts.filter(e=>e.level===level.id),clients=new Map();
    for(const entry of attempts){if(!clients.has(entry.participantId))clients.set(entry.participantId,[]);clients.get(entry.participantId).push(entry);}
    const completed=[],noHint=[],ratings={easy:0,right:0,hard:0};let hintedClients=0,incompleteCoverageClients=0;
    for(const rows of clients.values()){
      const clientKey=rows[0].participantId+'|'+level.id+'|'+cohort.sourceSHA256;
      const hints=rows.reduce((sum,e)=>sum+(e.counters?.hintRequests??0),0),coverage=rows.every(e=>e.coverage==='full'&&!e.truncatedHistory)&&versionsByClientLevel.get(clientKey).size===1;
      if(hints>0)hintedClients++;if(!coverage)incompleteCoverageClients++;
      if(rows.some(e=>e.outcome==='completed')&&coverage){const time=rows.reduce((sum,e)=>sum+e.activeMs,0);completed.push(time);if(!hints)noHint.push(time);}
      const rating=[...rows].filter(e=>['easy','right','hard'].includes(e.rating)).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))[0]?.rating;if(rating)ratings[rating]++;
    }
    const completedClients=[...clients.values()].filter(rows=>rows.some(e=>e.outcome==='completed')).length;
    return{level:level.id,title:level.title,startedClients:clients.size,completedClients,unfinishedClients:clients.size-completedClients,completionShareAtExport:clients.size?completedClients/clients.size:null,totalAttempts:attempts.length,
      outcomes:Object.fromEntries([...outcomes].map(outcome=>[outcome,attempts.filter(e=>e.outcome===outcome).length])),
      invalidDrops:attempts.reduce((sum,e)=>sum+(e.counters?.invalidDrops??0),0),hintedClients,incompleteCoverageClients,comparableCompletions:completed.length,noHintCompletions:noHint.length,medianCumulativeActiveMs:median(completed),p75CumulativeActiveMs:percentile(completed,.75),medianNoHintActiveMs:median(noHint),ratings};
  })}));
  return{schemaVersion:1,status:included.length?'descriptive-samples-only':'awaiting-playtest-data',quality,localClientCount:new Set(included.map(e=>e.participantId)).size,groups,
    notes:['客户端标识不等于真实人数；同一人跨设备须由组织者确认去重','重复导出按客户端及尝试ID合并，自动化与通关后重玩单列排除','未完成和进行中保留在开始样本中，不能称为永久失败或主动退出','可比完成用时累计同一关此前重来和换关的有效用时；旧版续档和跨版本尝试不纳入用时比较','仅有导入样本的描述统计；不能自动证明逐关递增或难度翻倍']};
}
