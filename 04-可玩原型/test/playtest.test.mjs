import test from 'node:test';
import assert from 'node:assert/strict';
import {PlaytestLog} from '../src/playtest.mjs';
import {analyzePlaytests} from '../scripts/playtest-analysis.mjs';
const config={version:'1.3-game-0.2',sourceSHA256:'a'.repeat(64),appVersion:'0.7.0',levels:[{id:1,title:'第一关'},{id:2,title:'第二关'}]};
function make(options={}){let id=0;return new PlaytestLog(config,null,{newId:()=>options.prefix+'id-'+id++,now:()=>new Date(1700000000000+id*1000).toISOString(),...options});}
const exportOf=log=>log.export([],'web');
test('重来、换关和进行中分别保留，撤销计数不会抹掉此前操作',()=>{
  const log=make({prefix:'a'});log.begin(1);log.tick(1200);log.action('placements');log.action('undos');log.action('invalidDrops');log.end('restarted');log.begin(1);log.tick(800);log.end('switched');log.begin(2);
  const rows=exportOf(log).attempts;assert.deepEqual(rows.map(e=>e.outcome),['restarted','switched','in_progress']);assert.equal(rows[0].activeMs+rows[1].activeMs,2000);assert.equal(rows[0].counters.placements,1);assert.equal(rows[0].counters.undos,1);
});
test('刷新沿用尝试ID与累计时间，旧版续档单列，不接入已收工旧记录',()=>{
  const log=make({prefix:'b'}),a=log.begin(1);log.tick(300);const again=new PlaytestLog(config,log.state());
  again.resume({level:1,attemptId:a.id,finished:false,activeMs:300});assert.equal(again.entries.length,1);assert.equal(again.active.id,a.id);assert.equal(again.active.resumes,1);again.tick(200);assert.equal(again.active.activeMs,500);
  const legacy=make({prefix:'c'});legacy.resume({level:1,legacy:true,activeMs:600,finished:false});assert.equal(legacy.active.coverage,'legacy_resume');assert.equal(legacy.active.activeMs,600);
  legacy.resume({level:2,finished:true});assert.equal(legacy.active,null);
});
test('感受可修改，完成只记录一次，损坏日志不妨碍开始新局',()=>{
  const log=make({prefix:'d'}),a=log.begin(1);log.end('completed');assert.equal(log.end('completed'),null);assert.equal(log.rate(a.id,'hard'),true);log.rate(a.id,'right');assert.equal(log.entries[0].rating,'right');assert.equal(log.rate(a.id,'arbitrary'),false);
  const bad=new PlaytestLog(config,{schemaVersion:1,entries:[null,{id:'broken',activeMs:NaN}],participantId:'<>bad'});assert.equal(bad.entries.length,0);assert.doesNotThrow(()=>bad.begin(1));
});
test('只保留最近500次，并报告截断，不偷偷当作完整历史',()=>{
  const log=make({prefix:'e'});for(let n=0;n<502;n++){log.begin(1);log.end('restarted');}assert.equal(log.entries.length,500);assert.equal(log.discarded,2);
});
test('重复导出去重，未完成客户端保留在分母，重来用时计入累计',()=>{
  const a=make({prefix:'f'});a.begin(1);a.tick(200);a.end('restarted');a.begin(1);a.tick(300);const earlier=exportOf(a);a.end('completed');a.rate(a.entries[1].id,'hard');
  const b=make({prefix:'g'});b.begin(1);b.tick(100);
  const report=analyzePlaytests([earlier,exportOf(a),exportOf(b)],config.levels),row=report.groups[0].levels[0];
  assert.equal(row.startedClients,2);assert.equal(row.completedClients,1);assert.equal(row.unfinishedClients,1);assert.equal(row.completionShareAtExport,.5);assert.equal(row.totalAttempts,3);assert.equal(row.medianCumulativeActiveMs,500);assert.equal(row.medianNoHintActiveMs,500);assert.equal(row.ratings.hard,1);assert.equal(report.quality.duplicateSnapshots,2);
});
test('自动化、重玩和旧版记录不冒充真人难度证据',()=>{
  const auto=make({prefix:'h',source:'automated-test'});auto.begin(1);auto.end('completed');const replay=make({prefix:'i'});replay.begin(1,{replay:true});replay.end('completed');
  const result=analyzePlaytests([exportOf(auto),exportOf(replay),{version:config.version,records:[{level:1,activeMs:3}]}],config.levels);
  assert.equal(result.status,'awaiting-playtest-data');assert.equal(result.localClientCount,0);assert.equal(result.quality.automatedAttemptsExcluded,1);assert.equal(result.quality.replayAttemptsExcluded,1);assert.equal(result.quality.legacyFiles,1);
});
test('提示、旧版续档和跨版本数据分清；不完整用时不会进入可比时间',()=>{
  const a=make({prefix:'j'});a.begin(1,{coverage:'legacy_resume'});a.tick(500);a.end('restarted');a.begin(1);a.tick(100);a.end('completed');
  const b=make({prefix:'k'});b.begin(1);b.action('hintRequests');b.tick(700);b.end('completed');
  let row=analyzePlaytests([exportOf(a),exportOf(b)],config.levels).groups[0].levels[0];assert.equal(row.startedClients,2);assert.equal(row.incompleteCoverageClients,1);assert.equal(row.comparableCompletions,1);assert.equal(row.medianCumulativeActiveMs,700);assert.equal(row.medianNoHintActiveMs,null);
  const c=make({prefix:'l'});c.begin(1);c.end('restarted');const old=exportOf(c);c.config={...config,appVersion:'0.8.0'};c.begin(1);c.end('completed');const mixed=analyzePlaytests([old,exportOf(c)],config.levels);assert.ok(mixed.groups.every(g=>g.levels[0].comparableCompletions===0));
});

test('扩关后延续旧关的进行中试玩记录，保留来源指纹',()=>{
  const previous=make({prefix:'migration'});
  const attempt=previous.begin(2);
  previous.action('placements');
  previous.tick(300);
  const next={...config,appVersion:'0.9.0',sourceSHA256:'b'.repeat(64),compatibleLevelSources:{[config.sourceSHA256]:2}};
  const upgraded=new PlaytestLog(next,previous.state());
  upgraded.resume({level:2,attemptId:attempt.id,finished:false,activeMs:300});
  assert.equal(upgraded.active.id,attempt.id);
  assert.equal(upgraded.active.sourceSHA256,config.sourceSHA256);
  assert.deepEqual(upgraded.active.versions,['0.7.0','0.9.0']);
  assert.equal(upgraded.active.counters.placements,1);
  assert.equal(upgraded.active.activeMs,300);
});

test('试玩记录保存限步版本，重新加载后导出预算与实际用步',()=>{
  const log=new PlaytestLog(config);
  log.begin(1);
  log.countMoves(7,12,true);
  const restored=new PlaytestLog(config,log.state());
  const [attempt]=restored.export([],'web').attempts;
  assert.equal(attempt.moves,7);assert.equal(attempt.moveLimit,12);
  assert.equal(attempt.moveRules,1);assert.equal(attempt.legacyMoveStart,true);
});
