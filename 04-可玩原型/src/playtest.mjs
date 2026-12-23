import {matchesLevelSource} from './logic.mjs';
export const PLAYTEST_KEY='cozy-cat-puzzle:playtest:v1';
const LIMIT=500,OUTCOMES=['in_progress','completed','restarted','switched','interrupted'];
export const RATINGS={easy:'轻松',right:'刚好',hard:'有点难'};
const COUNTERS=['placements','rotations','returns','undos','invalidDrops','hintRequests','positionHints'];
const finite=n=>Number.isFinite(n)&&n>=0;
const identifier=s=>typeof s==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(s);
function uuid(){return globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
function clean(entry){
  if(!entry||!identifier(entry.id)||!Number.isInteger(entry.level)||entry.level<1||!OUTCOMES.includes(entry.outcome)||!finite(entry.activeMs)||!entry.startedAt||!Array.isArray(entry.versions))return null;
  return{id:entry.id,level:entry.level,sourceSHA256:String(entry.sourceSHA256??''),versions:entry.versions.filter(v=>typeof v==='string').slice(-10),source:entry.source==='automated-test'?'automated-test':'local-player',coverage:entry.coverage==='full'?'full':'legacy_resume',replay:entry.replay===true,
    startedAt:String(entry.startedAt),updatedAt:String(entry.updatedAt??entry.startedAt),endedAt:entry.endedAt?String(entry.endedAt):null,outcome:entry.outcome,activeMs:entry.activeMs,resumes:finite(entry.resumes)?entry.resumes:0,
    ...(Number.isInteger(entry.moveLimit)&&entry.moveLimit>0&&Number.isInteger(entry.moves)&&entry.moves>=0?{moveLimit:entry.moveLimit,moves:Math.min(entry.moves,entry.moveLimit),moveRules:1,legacyMoveStart:entry.legacyMoveStart===true}:{}),
    counters:Object.fromEntries(COUNTERS.map(k=>[k,finite(entry.counters?.[k])?Math.floor(entry.counters[k]):0])),rating:Object.hasOwn(RATINGS,entry.rating)?entry.rating:null};
}

// This log observes play. It never changes puzzle rules, unlocking or scores.
export class PlaytestLog{
  constructor(config,saved=null,{source='local-player',now=()=>new Date().toISOString(),newId=uuid}={}){
    this.config=config;this.source=source;this.now=now;this.newId=newId;
    this.participantId=saved?.schemaVersion===1&&identifier(saved.participantId)?saved.participantId:newId();
    this.entries=saved?.schemaVersion===1&&Array.isArray(saved.entries)?saved.entries.map(clean).filter(Boolean).slice(-LIMIT):[];
    this.currentId=identifier(saved?.currentId)?saved.currentId:null;
    this.discarded=finite(saved?.discarded)?saved.discarded:0;
  }
  get active(){return this.entries.find(e=>e.id===this.currentId&&e.outcome==='in_progress')??null;}
  begin(level,{replay=false,coverage='full',activeMs=0}={}){
    if(this.active)this.end('interrupted');
    const at=this.now(),entry={id:this.newId(),level,sourceSHA256:this.config.sourceSHA256,versions:[this.config.appVersion],source:this.source,coverage,replay,startedAt:at,updatedAt:at,endedAt:null,outcome:'in_progress',activeMs:finite(activeMs)?activeMs:0,resumes:0,counters:Object.fromEntries(COUNTERS.map(k=>[k,0])),rating:null};
    this.entries.push(entry);this.currentId=entry.id;
    if(this.entries.length>LIMIT){this.discarded+=this.entries.length-LIMIT;this.entries=this.entries.slice(-LIMIT);}
    return entry;
  }
  resume({level,attemptId,finished,replay,legacy,activeMs=0}){
    const entry=this.active;
    if(!finished&&entry&&entry.id===attemptId&&entry.level===level&&matchesLevelSource(this.config,entry.sourceSHA256,level)&&entry.source===this.source){
      entry.resumes++;entry.activeMs=Math.max(entry.activeMs,finite(activeMs)?activeMs:0);entry.updatedAt=this.now();if(!entry.versions.includes(this.config.appVersion))entry.versions.push(this.config.appVersion);return entry;
    }
    if(entry)this.end('interrupted');
    return finished?null:this.begin(level,{replay,coverage:legacy?'legacy_resume':'full',activeMs});
  }
  countMoves(moves,moveLimit,legacyMoveStart){
    if(this.active&&Number.isFinite(moveLimit))Object.assign(this.active,{moves,moveLimit,moveRules:1,legacyMoveStart});
  }
  tick(ms){if(this.active&&finite(ms))this.active.activeMs+=ms;}
  action(kind){if(this.active&&COUNTERS.includes(kind)){this.active.counters[kind]++;this.active.updatedAt=this.now();}}
  end(outcome){const entry=this.active;if(!entry||!OUTCOMES.includes(outcome)||outcome==='in_progress')return null;entry.outcome=outcome;entry.endedAt=entry.updatedAt=this.now();this.currentId=null;return entry;}
  rate(id,rating){const entry=this.entries.find(e=>e.id===id);if(!entry||!Object.hasOwn(RATINGS,rating))return false;entry.rating=rating;entry.updatedAt=this.now();return true;}
  target(level){return this.active?.level===level?this.active:[...this.entries].reverse().find(e=>e.level===level)??null;}
  state(){if(this.active)this.active.updatedAt=this.now();return{schemaVersion:1,participantId:this.participantId,currentId:this.currentId,discarded:this.discarded,entries:structuredClone(this.entries)};}
  export(records,platform){
    if(this.active)this.active.updatedAt=this.now();
    return{schemaVersion:2,version:this.config.version,appVersion:this.config.appVersion,sourceSHA256:this.config.sourceSHA256,exportedAt:this.now(),participantId:this.participantId,platform,source:this.source,discardedAttempts:this.discarded,records:structuredClone(records),attempts:structuredClone(this.entries)};
  }
}
