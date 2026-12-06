import fs from 'node:fs';
import path from 'node:path';
import {analyzePlaytests} from './playtest-analysis.mjs';
if(process.argv.length<4){console.error('用法：node scripts/analyze-playtest.mjs <记录JSON目录> <汇总输出目录>');process.exit(1);}
const input=path.resolve(process.argv[2]),output=path.resolve(process.argv[3]);
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const files=fs.readdirSync(input).filter(name=>name.toLowerCase().endsWith('.json')).sort(),data=[],errors=[];
for(const file of files){try{data.push(JSON.parse(fs.readFileSync(path.join(input,file),'utf8').replace(/^\uFEFF/,'')));}catch{errors.push(file);}}
const result={...analyzePlaytests(data,config.levels),unreadableFiles:errors};fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,'试玩汇总.json'),JSON.stringify(result,null,2)+'\n');
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
const rows=[['配置SHA256','程序版本','关卡','开始客户端','完成客户端','未完成客户端','尝试数','进行中','重来','换关','中断','有提示客户端','可比完成样本','累计有效用时中位数秒','无提示用时中位数秒','轻松','刚好','有点难']];
for(const group of result.groups)for(const row of group.levels)rows.push([group.sourceSHA256,group.versions.join(' → '),row.level,row.startedClients,row.completedClients,row.unfinishedClients,row.totalAttempts,row.outcomes.in_progress,row.outcomes.restarted,row.outcomes.switched,row.outcomes.interrupted,row.hintedClients,row.comparableCompletions,row.medianCumulativeActiveMs===null?'':row.medianCumulativeActiveMs/1000,row.medianNoHintActiveMs===null?'':row.medianNoHintActiveMs/1000,row.ratings.easy,row.ratings.right,row.ratings.hard]);
fs.writeFileSync(path.join(output,'逐关汇总.csv'),'\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n');
fs.writeFileSync(path.join(output,'汇总说明.txt'),(result.localClientCount?'已导入'+result.localClientCount+'个本地客户端样本，结果仅作描述。':'尚无可用于校准的常规试玩样本。自动化数据不计入真人难度证据。')+'\n'+result.notes.join('\n')+'\n');
console.log(JSON.stringify({status:result.status,clients:result.localClientCount,files:files.length,automatedExcluded:result.quality.automatedAttemptsExcluded,groups:result.groups.length,output}));
