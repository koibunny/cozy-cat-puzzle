import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {key,sortCells,normalize,rotations,adjacent,connected,noHoles,verifyWitness,makeSearch} from './拼图搜索V1.3.mjs';
const dir=path.dirname(fileURLToPath(import.meta.url));
const baseline=JSON.parse(fs.readFileSync(path.join(dir,'V1.2-20关候选配置.json'),'utf8'));
const specs=[
  ['FGHC',4,4,'broad','四猫开局，太阳位置规划'],
  ['FABC',5,4,'tight','同时考虑阳光与安静'],
  ['ABCG',5,4,'tight','去掉小短条，比较长条与转角'],
  ['FABCG',5,4,'tight','五猫之间争用关键空位'],
  ['ABCDE',5,5,'tight','伙伴加入，三类需求同时必达'],
  ['ABCDEF',5,5,'tight','六猫布局与最后空位'],
  ['ABCDEF',5,5,'tight','六猫朝向与凹口配合'],
  ['ABCDEG',5,5,'tight','短条换成大转角，增加两格'],
  ['ABCDEG',5,5,'tight','相似轮廓与隔离位置竞争'],
  ['ABCDEG',5,5,'tight','为伙伴预留可共边位置'],
  ['ABCDEG',5,5,'tight','先比较多个局部摆法'],
  ['ABCDEG',5,5,'tight','六猫阶段综合规划'],
  ['ABCDEFG',5,5,'tight','七猫与24格布局'],
  ['ABCDEFH',5,5,'tight','两只方猫与长条位置竞争'],
  ['ABCDEGH',5,6,'tight','26格与七猫综合安排'],
  ['ABCDEGH',5,6,'tight','26格下的长条与转角牵制'],
  ['ABCDEGH',5,6,'tight','为隔离和伙伴同时保留边界'],
  ['ABCDEGH',5,6,'tight','多个局部可行方向的取舍'],
  ['ABCDEGH',5,6,'tight','三类必达需求综合预演'],
];
function rng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/2**32;};}
function shuffle(a,r){const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;}
const seen=new Set();
function construct(spec,index){
  const[ids,w,h,sunMode,lesson]=spec,random=rng(2026120500+index*1009),poses={};
  for(const id of ids){poses[id]=[];for(const r of rotations(baseline.shapes[baseline.cats[id].shape]))for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const cells=r.cells.map(([u,v])=>[u+x,v+y]);if(cells.every(([u,v])=>u<w&&v<h))poses[id].push(cells);
  }}
  let best=null,bestProxy=-Infinity,accepted=0;
  for(let attempt=0;attempt<300000&&accepted<18;attempt++){
    const placed={},used=new Set();let failed=false;
    for(const id of [...ids].sort((a,b)=>baseline.shapes[baseline.cats[b].shape].length-baseline.shapes[baseline.cats[a].shape].length)){
      const candidate=shuffle(poses[id],random).find(cells=>!cells.some(c=>used.has(key(c)))
        && !(id==='A'&&placed.B&&adjacent(cells,placed.B)) && !(id==='B'&&placed.A&&adjacent(cells,placed.A))
        && !(id==='D'&&placed.E&&!adjacent(cells,placed.E)) && !(id==='E'&&placed.D&&!adjacent(cells,placed.D)));
      if(!candidate){failed=true;break;}placed[id]=candidate;candidate.forEach(c=>used.add(key(c)));
    }
    if(failed)continue;
    const all=Object.values(placed).flat(),x0=Math.min(...all.map(c=>c[0])),y0=Math.min(...all.map(c=>c[1]));
    const witness=Object.fromEntries(Object.entries(placed).map(([id,cells])=>[id,cells.map(([x,y])=>[x-x0,y-y0]).sort(sortCells)]));
    const cells=Object.values(witness).flat().sort(sortCells),width=Math.max(...cells.map(c=>c[0]))+1,height=Math.max(...cells.map(c=>c[1]))+1;
    if(!connected(cells)||!noHoles(cells,width,height)||witness.C.filter(c=>c[1]<=1).length<2)continue;
    const sunCells=sunMode==='broad'?cells.filter(c=>c[1]<=1):witness.C.slice(0,2);
    const signature=JSON.stringify({ids,cells,sunCells});if(seen.has(signature))continue;seen.add(signature);
    const catIds=[...ids],mandatoryPreferences=catIds.filter(id=>baseline.cats[id].preference);
    const level={id:index+1,targetOrder:index+1,status:'solvable-hard-candidate-not-playtested',lesson,catIds,width,height,availableCells:cells,sunCells,initialPlacedCats:[],initialRotationDegrees:Object.fromEntries(catIds.map(id=>[id,0])),witness,mandatoryPreferences,preferenceCount:mandatoryPreferences.length,sourceVersion:'redesigned-for-1.3',baselineLevelId:index+1,seed:2026120500+index*1009};
    verifyWitness(baseline,level);accepted++;
    // 只用作筛选代理：相同搜索器下较少的几何终局与较多的失败分支；不换算为真人难度。
    const geometry=makeSearch(baseline,level,false).solve({limit:10000,nodeLimit:150000});
    const proxy=Math.log2(geometry.deadEnds+2)-Math.log2(geometry.solutions+1);
    if(proxy>bestProxy){best=level;bestProxy=proxy;}
  }
  if(!best)throw Error(`无法构造L${index+1}`);return best;
}
const levels=specs.map(construct);
const final=structuredClone(baseline.levels[19]);
final.lesson='26格首章综合挑战：全部需求必达';final.status='solvable-hard-candidate-not-playtested';
final.mandatoryPreferences=final.catIds.filter(id=>baseline.cats[id].preference);final.sourceVersion='1.2-final-board-preserved';final.baselineLevelId=20;
levels.push(final);
const config={version:'1.3',date:'2026-12-05',scope:'1—20关整体加难候选；目标约为V1.2思考难度的两倍，尚未经真人验证',clearRule:'full-coverage-and-all-present-preferences',difficultyTarget:'approximately-2x-human-planning-effort-not-yet-measured',cats:baseline.cats,shapes:baseline.shapes,levels};
let lastArea=0,lastCats=0;
for(const level of levels){
  level.validation=verifyWitness(config,level);
  if(level.availableCells.length<lastArea||level.catIds.length<lastCats)throw Error('规模曲线出现回落');
  lastArea=level.availableCells.length;lastCats=level.catIds.length;
}
for(const field of ['catIds','width','height','availableCells','sunCells','witness','snapshot'])if(JSON.stringify(final[field])!==JSON.stringify(baseline.levels[19][field]))throw Error(`末关${field}意外变化`);
fs.writeFileSync(path.join(dir,'V1.3-20关候选配置.json'),JSON.stringify(config,null,2)+'\n');
const report=[];
for(let i=0;i<20;i++){
  const old=baseline.levels[i],level=levels[i];
  const oldSearch=makeSearch(baseline,old,false),newSearch=makeSearch(config,level,true);
  const oldCount=oldSearch.solve(),newCount=newSearch.solve();
  if(!newCount.solutions)throw Error(`L${i+1}搜索没有通关解`);
  const compact=r=>({solutions:r.solutions,exhaustive:r.exhaustive,nodes:r.nodes,deadEnds:r.deadEnds,firstSolutionNodes:r.firstSolutionNodes});
  report.push({id:i+1,old:{cats:old.catIds.length,cells:old.availableCells.length,mandatoryPreferences:0,search:compact(oldCount),firstMoves:oldSearch.firstMoveStudy()},new:{cats:level.catIds.length,cells:level.availableCells.length,mandatoryPreferences:level.mandatoryPreferences.length,search:compact(newCount),firstMoves:newSearch.firstMoveStudy()}});
}
const evidence={version:'1.3',date:'2026-12-05',baseline:'V1.2普通通关：仅需铺满',revised:'V1.3通关：铺满且全部出场偏好满足',method:'固定MRV格子搜索；先展开候选最少的未覆盖格；带身份布局计数；最多10000解/1000000节点。单步研究枚举初始局部合法放置，检查不挪动该猫是否有通关延续；每分支最多100000节点。',limitations:['搜索顺序与布局数不是人的思考时间','新增约束也可能帮助人推理，不能仅凭解数宣称难度翻倍','局部合法指几何合法且当前已能判断的需求不冲突；伙伴未出场属于待满足','exhaustive=false的解数是搜索下界；单步unresolved保留为未知','新版候选经过搜索代理筛选，因此搜索指标含筛选偏向，真人验证尚未开展'],report};
fs.writeFileSync(path.join(dir,'V1.3-难度对照验证.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify({validated:20,report:report.map(r=>({id:r.id,old:`${r.old.cats}猫/${r.old.cells}格`,new:`${r.new.cats}猫/${r.new.cells}格`,mandatory:r.new.mandatoryPreferences,oldSolutions:r.old.search.solutions,newSolutions:r.new.search.solutions,oldDoomed:r.old.firstMoves.doomedRate,newDoomed:r.new.firstMoves.doomedRate,unknown:r.new.firstMoves.unresolved}))},null,2));
