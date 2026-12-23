import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameSession,poseFromCells,poseCells,orientedShape} from '../src/logic.mjs';
import {makeSearch,rotations,connected,noHoles} from '../src/shared-puzzle.mjs';
import {CAT_LOOKS} from '../src/cat-looks.mjs';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
test('全部30关同形状角色使用不同品种，运行数据与3D外观配置一致',()=>{
  for(const level of config.levels){
    const seen=new Set();
    for(const id of level.catIds){
      const cat=config.cats[id],look=CAT_LOOKS[id],key=cat.shape+':'+cat.breed;
      assert.equal(seen.has(key),false,'第'+level.id+'关重复品种 '+key);seen.add(key);
      assert.equal(cat.breed,look.breed);assert.deepEqual(cat.appearance,{coat:look.coat,fur:look.fur,face:look.face});
    }
  }
  assert.notEqual(CAT_LOOKS.B.coat,CAT_LOOKS.G.coat);assert.notEqual(CAT_LOOKS.C.fur,CAT_LOOKS.H.fur);
});
function fill(session,solution=session.level.solutions[0]){
  for(const[id,cells]of Object.entries(solution))assert.equal(session.place(id,poseFromCells(config,id,cells)).valid,true);
}
test('V1.3全部30关通过真实裁决器，接受全部已穷举有效解',()=>{
  assert.equal(config.levels.length,30);
  for(let i=0;i<config.levels.length;i++)for(const solution of config.levels[i].solutions){
    const s=new GameSession(config);s.setLevel(i);fill(s,solution);assert.equal(s.canFinish,true);
  }
});
test('第7关铺满且其他需求满足时，仍不能跳过伙伴；第5关伙伴状态可恢复',()=>{
  const withoutBuddy=structuredClone(config);withoutBuddy.cats.D.preference=null;
  const level=config.levels[6],solutions=makeSearch(withoutBuddy,level,true).solve({collectWitnesses:true,limit:10000});
  let checked=false;
  for(const solution of solutions.witnesses){
    const s=new GameSession(config);s.setLevel(6);fill(s,solution);
    if(s.requirements().some(r=>r.type==='buddy'&&!r.met)&&s.requirements().filter(r=>r.type!=='buddy').every(r=>r.met)){
      assert.equal(s.canFinish,false);assert.equal(s.finish(),false);checked=true;break;
    }
  }
  assert.equal(checked,true,'测试需要一个只缺伙伴的实际满盘布局');
  const s=new GameSession(config);s.setLevel(4);fill(s);
  assert.equal(s.requirements().find(r=>r.id==='D').met,true);
  s.takeBack('E');assert.equal(s.requirements().find(r=>r.id==='D').met,false);
  s.undo();assert.equal(s.requirements().find(r=>r.id==='D').met,true);
});
test('伙伴对角接触不算相邻',()=>{
  const c=structuredClone(config);c.shapes.ONE=[[0,0]];c.cats.D.shape='ONE';c.cats.E.shape='ONE';
  c.levels=[{id:1,catIds:['D','E'],width:2,height:2,availableCells:[[0,0],[1,0],[0,1],[1,1]],sunCells:[]}];
  const s=new GameSession(c);s.place('D',{x:0,y:0,rotation:0});s.place('E',{x:1,y:1,rotation:0});
  assert.equal(s.requirements()[0].met,false);s.place('E',{x:1,y:0,rotation:0});assert.equal(s.requirements()[0].met,true);
});
test('30关顺序解锁、完整图鉴与终章存档可以完整恢复',()=>{
  const s=new GameSession(config);
  assert.equal(s.isUnlocked(1),false);assert.deepEqual(s.discovered,[]);
  for(let i=0;i<config.levels.length;i++){
    assert.equal(s.isUnlocked(i),true);s.setLevel(i);fill(s);assert.ok(s.finish());
  }
  assert.equal(s.discovered.length,Object.keys(config.cats).length);assert.equal(s.completed.length,30);
  const restored=new GameSession(config,s.serialize(8765));assert.equal(restored.levelIndex,29);assert.equal(restored.completed.length,30);assert.equal(restored.discovered.length,Object.keys(config.cats).length);assert.equal(restored.restoredActiveMs,8765);assert.equal(restored.finish(),false);
});
test('旧前三关进度、布局、设置与记录迁移到30关',()=>{
  const s=new GameSession(config);fill(s);s.finish();s.setLevel(1);s.place('A',poseFromCells(config,'A',s.level.solutions[0].A));
  const old=s.serialize(3210,{sound:false});old.version='1.3-prototype-0.1';old.sourceSHA256=Object.keys(config.compatibleLevelSources)[0];
  const migrated=new GameSession(config,old);assert.deepEqual(migrated.placements,s.placements);assert.deepEqual(migrated.completed,[1]);assert.equal(migrated.records.length,1);assert.equal(migrated.restoredActiveMs,3210);assert.equal(migrated.isUnlocked(1),true);
});
test('所有30关的两阶段提示都有可行目标且不改动当前布局',()=>{
  for(let i=0;i<config.levels.length;i++){
    const s=new GameSession(config);s.setLevel(i);
    for(let n=0;n<s.level.catIds.length;n++){
      const before=s.snapshot(),h=s.hint();assert.deepEqual(s.snapshot(),before);assert.ok(h.id);
      assert.equal(s.place(h.id,h.pose).valid,true);
    }
    assert.equal(s.canFinish,true);
  }
});
test('收工后不能再改变布局、撤销或旋转',()=>{
  const s=new GameSession(config);fill(s);s.finish();const before=s.snapshot();
  assert.equal(s.takeBack('C'),false);assert.equal(s.undo(),false);assert.equal(s.rotate('F').valid,false);assert.equal(s.place('C',s.placements.C).valid,false);assert.deepEqual(s.snapshot(),before);
});
test('铺满但阳光不够时不能通关',()=>{
  const s=new GameSession(config),solution=structuredClone(s.level.solutions[0]);
  [solution.C,solution.H]=[solution.H,solution.C];fill(s,solution);
  assert.equal(Object.keys(s.placements).length,4);assert.equal(s.canFinish,false);
  assert.equal(s.requirements().find(r=>r.id==='C').met,false);assert.equal(s.finish(),false);
});
test('无效放置不改变稳定布局，重叠与越界都可解释',()=>{
  const s=new GameSession(config),p=poseFromCells(config,'C',s.level.solutions[0].C);
  assert.equal(s.place('C',p).valid,true);const before=s.snapshot(),history=s.history.length;
  assert.equal(s.place('H',p).valid,false);assert.deepEqual(s.snapshot(),before);
  assert.equal(s.place('G',{x:99,y:99,rotation:0}).valid,false);assert.equal(s.history.length,history);
});
test('旋转、取回和撤销恢复同一稳定布局',()=>{
  const s=new GameSession(config);assert.equal(s.rotate('F').valid,true);assert.equal(s.trayRotations.F,90);s.undo();assert.equal(s.trayRotations.F,0);
  const p=poseFromCells(config,'G',s.level.solutions[0].G);s.place('G',p);assert.equal(s.takeBack('G'),true);assert.equal(s.placements.G,undefined);s.undo();assert.deepEqual(s.placements.G,p);
  assert.deepEqual(orientedShape(config.shapes.I2,90),[[0,0],[0,1]]);
});
test('稳定存档可恢复，篡改重叠存档被拒绝',()=>{
  const s=new GameSession(config);fill(s);const raw=s.serialize(1234);
  const restored=new GameSession(config,raw);assert.equal(restored.canFinish,true);assert.equal(restored.restoredActiveMs,1234);
  const invalid=structuredClone(raw);invalid.placements.H={...invalid.placements.C};
  const rejected=new GameSession(config,invalid);assert.equal(Object.keys(rejected.placements).length,0);
});
test('安静状态随邻居变化重算，对角接触不算共边',()=>{
  const s=new GameSession(config);s.setLevel(1);fill(s);assert.equal(s.requirements().find(r=>r.id==='A').met,true);
  const s2=new GameSession(config);s2.setLevel(2);fill(s2);assert.equal(s2.requirements().find(r=>r.id==='A').met,true);
  const before=s2.snapshot();s2.takeBack('B');assert.equal(s2.requirements().find(r=>r.id==='A').met,true);s2.undo();assert.deepEqual(s2.snapshot(),before);
  const conflict=new GameSession(config);conflict.setLevel(2);
  assert.equal(conflict.place('A',{x:0,y:1,rotation:0}).valid,true);
  assert.equal(conflict.place('B',{x:3,y:0,rotation:180}).valid,true);
  assert.equal(conflict.requirements().find(r=>r.id==='A').met,false);
  conflict.takeBack('B');assert.equal(conflict.requirements().find(r=>r.id==='A').met,true);
});
test('提示不偷偷改布局，阻挡对象需要玩家自行调整',()=>{
  const s=new GameSession(config);const wrong=poseFromCells(config,'H',s.level.solutions[0].C);s.place('H',wrong);
  const before=s.snapshot(),h=s.hint();assert.deepEqual(s.snapshot(),before);assert.ok(h.id);assert.ok(h.pose);assert.equal(s.hintPresses,1);
  assert.ok(poseCells(config,h.id,h.pose).length);
});
test('一次收工只记一条结果；读档后不能重复结算',()=>{
  const s=new GameSession(config);fill(s);assert.ok(s.finish(5000));assert.equal(s.finish(5000),false);assert.equal(s.records.length,1);assert.deepEqual(s.completed,[1]);
  const restored=new GameSession(config,s.serialize());assert.equal(restored.finish(),false);assert.equal(restored.records.length,1);
});

test('V0.8终章存档保留收工结果并解锁第21关',()=>{
  const session=new GameSession(config);
  for(let i=0;i<20;i++){
    session.setLevel(i);
    fill(session);
    assert.ok(session.finish());
  }
  const old=session.serialize(3210,{music:false});
  old.sourceSHA256=Object.keys(config.compatibleLevelSources)[0];
  const upgraded=new GameSession(config,old);
  assert.equal(upgraded.level.id,20);
  assert.equal(upgraded.finished,true);
  assert.deepEqual(upgraded.placements,session.placements);
  assert.deepEqual(upgraded.records,session.records);
  assert.equal(upgraded.isUnlocked(20),true);
  assert.equal(upgraded.isUnlocked(21),false);
  assert.equal(new GameSession(config,{...old,levelIndex:20}).level.id,1);
  assert.equal(new GameSession(config,{...old,sourceSHA256:'unrelated'}).level.id,1);
});

test('三种新拼块四朝向均能放置，且与原六形的旋转与镜像不重合',()=>{
  const ids=['I','J','K'],shapes=ids.map(id=>config.cats[id].shape);
  const canonical=cells=>[...rotations(cells),...rotations(cells.map(([x,y])=>[-x,y]))].map(item=>JSON.stringify(item.cells)).sort()[0];
  assert.equal(new Set(Object.values(config.shapes).map(canonical)).size,9);
  for(const id of ids){
    const base=config.shapes[config.cats[id].shape],turns=rotations(base);
    assert.equal(turns.length,4);
    assert.ok(config.levels.slice(20).some(level=>level.catIds.includes(id)));
    for(const {rotation,cells} of turns){
      const width=1+Math.max(...cells.map(c=>c[0])),height=1+Math.max(...cells.map(c=>c[1]));
      assert.ok(connected(cells));assert.ok(noHoles(cells,width,height));
      const level={id:1,catIds:[id],availableCells:cells,sunCells:cells,solutions:[{[id]:cells}]};
      const s=new GameSession({...config,levels:[level]});
      assert.deepEqual(s.hint().pose,{x:0,y:0,rotation});
      assert.ok(s.place(id,{x:0,y:0,rotation}).valid);
      assert.ok(s.finish());
      assert.deepEqual(new GameSession(s.config,s.serialize()).placements,s.placements);
    }
  }
});
test('V0.9.0 的改版关卡只清空旧局，保留历史和解锁',()=>{
  const sourceSHA256=Object.keys(config.revisedLevelSources)[0];
  for(const [levelIndex,finished] of [[24,false],[28,false],[29,false],[29,true]]){
    const state={version:config.version,sourceSHA256,levelIndex,finished,placements:{A:{x:1,y:1,rotation:90}},trayRotations:{A:90},moves:4,hintPresses:2,activeMs:9000,completed:Array.from({length:levelIndex+Number(finished)},(_,i)=>i+1),records:[{level:levelIndex,activeMs:3000}]};
    const s=new GameSession(config,state);
    assert.equal(s.level.id,levelIndex+1);assert.equal(s.layoutReset,true);assert.deepEqual(s.placements,{});
    assert.ok(s.isUnlocked(levelIndex));assert.equal(s.finished,false);
    assert.deepEqual(s.completed,state.completed);assert.deepEqual(s.records,state.records);
    assert.equal(s.moves,0);assert.equal(s.hintPresses,0);assert.equal(s.restoredActiveMs,undefined);
  }
});

test('30关步数预算均容纳精确铺法及试错余量',()=>{
  for(const [index,level] of config.levels.entries()){
    assert.ok(Number.isInteger(level.moveLimit)&&level.moveLimit>=level.catIds.length+6);
    const game=new GameSession(config);game.setLevel(index);
    for(const [id,cells] of Object.entries(level.solutions[0])){
      const pose=poseFromCells(config,id,cells);
      while(game.trayRotations[id]!==pose.rotation)assert.equal(game.rotate(id).cost,0);
      assert.equal(game.place(id,pose).cost,1);
      assert.equal(game.place(id,{rotation:pose.rotation,y:pose.y,x:pose.x}).changed,false);
    }
    assert.equal(game.moves,level.catIds.length);
    assert.ok(game.finish());
  }
});
test('无效放置、提示、托盘转向、同占格旋转与撤销不返还步数',()=>{
  const game=new GameSession(config),level=game.level;
  assert.equal(game.rotate('H').cost,0);game.hint();
  assert.equal(game.place('H',{x:900,y:900,rotation:0}).valid,false);
  assert.equal(game.moves,0);
  const pose=poseFromCells(config,'H',level.solutions[0].H);
  assert.equal(game.place('H',pose).cost,1);
  assert.equal(game.rotate('H').cost,0);
  assert.equal(game.takeBack('H'),true);
  assert.equal(game.moves,2);
  assert.equal(game.undo(),true);
  assert.equal(game.moves,2);
  assert.ok(game.placements.H);
});
test('最后一步既可收工，也会在未解开时耗尽并持久化',()=>{
  const game=new GameSession(config),pieces=Object.entries(game.level.solutions[0]);
  const moves=game.moveLimit-pieces.length;
  for(const [solved,cats] of [[true,pieces],[false,pieces.slice(0,-1)]]){
    const s=new GameSession(config,{...game.serialize(),moves:moves+(solved?0:1)});
    for(const [id,cells] of cats)assert.ok(s.place(id,poseFromCells(config,id,cells)).valid);
    assert.equal(s.movesLeft,0);
    const restored=new GameSession(config,s.serialize());
    assert.equal(restored.movesLeft,0);assert.equal(restored.outOfMoves,!solved);
    assert.equal(Boolean(restored.finish()),solved);
    if(!solved){
      const [id,cells]=pieces.at(-1);assert.equal(restored.place(id,poseFromCells(config,id,cells)).exhausted,true);
      assert.ok(s.undo());assert.equal(s.movesLeft,0);
      s.setLevel(0);assert.equal(s.movesLeft,s.moveLimit);
    }
  }
});
test('旧版本的计数口径不扣预算，保留已有布局和历史',()=>{
  const game=new GameSession(config);
  const id=game.level.catIds[0];game.place(id,poseFromCells(config,id,game.level.solutions[0][id]));
  const legacy={...game.serialize(),moves:999,records:[{level:1,moves:55}]};delete legacy.moveRules;
  const upgraded=new GameSession(config,legacy);
  assert.deepEqual(upgraded.placements,game.placements);assert.deepEqual(upgraded.records,legacy.records);
  assert.equal(upgraded.movesLeft,upgraded.moveLimit);assert.equal(upgraded.legacyMoveStart,true);
  assert.equal(new GameSession(config,upgraded.serialize()).legacyMoveStart,true);
});
