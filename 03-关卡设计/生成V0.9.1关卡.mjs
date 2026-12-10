import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {normalize,rotations,key,connected,noHoles,verifyWitness,makeSearch,sortCells} from './拼图搜索V1.3.mjs';

const old=JSON.parse(execFileSync('git',['show','2a4d7d2:04-可玩原型/data/levels.json']));
const shapes={
  U6:[[0,0],[0,1],[0,2],[1,2],[2,2],[2,1]],
  S5:[[0,0],[1,0],[2,0],[2,1],[3,1]],
  T5:[[1,0],[1,1],[0,2],[1,2],[2,2]]
};
const cats={
  I:{name:'月牙',shape:'U6',tags:[],preference:null},
  J:{name:'跨步',shape:'S5',tags:[],preference:'sun'},
  K:{name:'伸爪',shape:'T5',tags:['noisy'],preference:null}
};
const config={shapes:{...old.shapes,...shapes},cats:{...old.cats,...cats}};
const specs=[
  ['ABCDEI',5,6,true,'月牙留了个窝','月牙的凹口要给别的猫留座，先试试让哪一只伸进来。'],
  ['ABDEFJ',5,5,true,'软垫里的小口袋','跨步的两端错开，试试转身后能给短猫留怎样的空位。'],
  ['ABDEJK',5,6,true,'踩着阳光跨一步','跨步要晒到三格。两端错开，试着让一头贴住窄边。'],
  ['ACDEIK',5,6,true,'横爪借过一下','伸爪占着三格横边，面条得避开伸爪，再给伙伴留共边。'],
  ['ADEIJK',5,6,true,'三种睡姿初聚','横爪、凹口和错位长身都来了，先为伙伴留一条共边。'],
  ['ACDEIK',5,6,false,'横爪挡着窗影','先比较横爪的朝向，别把两格阳光隔开。'],
  ['ABDEFJ',5,6,false,'三格月光','跨步至少晒到三格，先从能覆盖阳光的几种方向想起。'],
  ['ABDEJK',5,6,false,'斜阶旁的好邻居','面条要绕开两只吵闹猫，糯米和芝麻仍得相邻。'],
  ['ADEIJK',5,6,false,'凹口与窄边','给月牙留下入口，再核对横爪和错位长身会不会抢同一格。'],
  ['ADEIJK',5,6,false,'月光里的大团圆','三种新体型都在这一屋。先找能晒够三格的跨步，再兼顾安静与伙伴。']
];
function signature(cells){
  return [...rotations(cells),...rotations(cells.map(([x,y])=>[-x,y]))].map(r=>JSON.stringify(r.cells)).sort()[0];
}
function countStarts(config,level,result){
  const open=new Set(level.availableCells.map(key)),sun=new Set(level.sunCells.map(key));
  let legal=0,viable=0;
  for(const id of level.catIds){
    const cat=config.cats[id],base=config.shapes[cat.shape];
    const solutionStarts=new Set(result.witnesses.map(witness=>witness[id].map(key).sort().join(';')));
    viable+=solutionStarts.size;
    for(const {cells} of rotations(base))for(let y=0;y<level.height;y++)for(let x=0;x<level.width;x++){
      const moved=cells.map(([u,v])=>key([x+u,y+v]));
      if(!moved.every(cell=>open.has(cell)))continue;
      if(cat.preference==='sun'&&moved.filter(cell=>sun.has(cell)).length<Math.ceil(base.length/2))continue;
      legal++;
    }
  }
  const doomed=legal-viable;
  return {locallyPlausibleFirstMoves:legal,viable,doomed,doomedRate:doomed/legal};
}
function measure(config,level){
  const result=makeSearch(config,level,true).solve({collectWitnesses:true});
  if(!result.exhaustive)throw Error('Search incomplete: '+level.id);
  return {solutions:result.solutions,nodes:result.nodes,deadEnds:result.deadEnds,...countStarts(config,level,result)};
}
const seen=new Set(old.levels.map(level=>signature(level.availableCells)));
const report=[];
const levels=specs.map(([ids,w,h,broad,title,lesson],i)=>{
  const id=i+21,oldMetrics=measure(old,old.levels[id-1]);
  let seed=2026121080+i*1079;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
  const catIds=[...ids];
  const bit=(x,y)=>1<<(y*w+x);
  const poses=Object.fromEntries(catIds.map(cat=>[cat,rotations(config.shapes[config.cats[cat].shape]).flatMap(turn=>{
    const list=[];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const cells=turn.cells.map(([u,v])=>[u+x,v+y]);
      if(cells.every(([u,v])=>u<w&&v<h)){
        const neighbors=cells.flatMap(([u,v])=>[[u-1,v],[u+1,v],[u,v-1],[u,v+1]]);
        list.push({cells,mask:cells.reduce((m,[u,v])=>m|bit(u,v),0),near:neighbors.filter(([u,v])=>u>=0&&u<w&&v>=0&&v<h).reduce((m,[u,v])=>m|bit(u,v),0)});
      }
    }
    return list;
  })]));
  const order=[...catIds].sort((a,b)=>poses[a].length-poses[b].length);
  let best=null,bestScore=-Infinity,found=0;
  const local=new Set();
  for(let n=0;n<38000&&found<18;n++){
    const placed={},masks={};
    let used=0;
    for(const cat of order){
      const options=poses[cat].filter(p=>!(used&p.mask)
        && !(cat==='A'&&(p.near&((masks.B??0)|(masks.K??0))))
        && !((cat==='B'||cat==='K')&&(p.near&masks.A))
        && !(cat==='D'&&masks.E&&!(p.near&masks.E))
        && !(cat==='E'&&masks.D&&!(p.near&masks.D)));
      if(!options.length)break;
      const p=options[Math.floor(random()*options.length)];
      placed[cat]=p.cells;masks[cat]=p.mask;used|=p.mask;
    }
    if(Object.keys(placed).length!==catIds.length)continue;
    const all=Object.values(placed).flat();
    const x0=Math.min(...all.map(c=>c[0])),y0=Math.min(...all.map(c=>c[1]));
    const witness=Object.fromEntries(catIds.map(cat=>[cat,placed[cat].map(([x,y])=>[x-x0,y-y0]).sort(sortCells)]));
    const availableCells=Object.values(witness).flat().sort(sortCells);
    const width=Math.max(...availableCells.map(c=>c[0]))+1,height=Math.max(...availableCells.map(c=>c[1]))+1;
    if(width<4||height<4||!connected(availableCells)||!noHoles(availableCells,width,height))continue;
    const sunCat=catIds.find(cat=>config.cats[cat].preference==='sun');
    const sun=witness[sunCat],need=Math.ceil(sun.length/2);
    const sunCells=broad?availableCells.filter(c=>c[1]<=2):sun.filter(c=>c[1]<=2).slice(0,need);
    if(sun.filter(c=>c[1]<=2).length<need)continue;
    const board=signature(availableCells),layout=JSON.stringify({availableCells,sunCells});
    if(seen.has(board)||local.has(layout))continue;
    local.add(layout);
    const level={id,title,lesson,catIds,width,height,availableCells,sunCells,witness};
    const quick=makeSearch(config,level,true).solve({limit:Math.max(2,oldMetrics.solutions),nodeLimit:6000});
    if(!quick.exhaustive||!quick.solutions||quick.solutions>Math.max(1,oldMetrics.solutions-1))continue;
    const next=measure(config,level);
    found++;
    if(next.solutions>Math.max(1,oldMetrics.solutions-1))continue;
    const margin=next.doomed-oldMetrics.doomed;
    const score=margin+.5*Math.log2(next.nodes+1)+8*(next.doomedRate-oldMetrics.doomedRate);
    const qualifies=next.solutions<oldMetrics.solutions||margin>0||next.doomedRate>oldMetrics.doomedRate;
    const tierScore=i<3?score-Math.max(0,score-40)*1.2:score;
    if(qualifies&&tierScore>bestScore){best={level,next,board};bestScore=tierScore;}
  }
  if(!best)throw Error('No candidate for '+title+' baseline '+JSON.stringify(oldMetrics));
  seen.add(best.board);verifyWitness(config,best.level);
  for(const [metrics,data,board] of [[oldMetrics,old,old.levels[id-1]],[best.next,config,best.level]]){
    const geometry=makeSearch(data,board,false).solve({limit:20000,nodeLimit:100000});
    metrics.geometryOnlySolutions=geometry.solutions;
    metrics.geometryOnlyExhaustive=geometry.exhaustive;
  }
  report.push({id,title,before:oldMetrics,after:best.next});
  console.log(id,title,oldMetrics.solutions,best.next.solutions,oldMetrics.doomed,best.next.doomed,oldMetrics.doomedRate,best.next.doomedRate);
  return best.level;
});
fs.writeFileSync(new URL('./21-30关配置.json',import.meta.url),JSON.stringify({shapes,cats,levels},null,2)+'\n');
fs.writeFileSync(new URL('./V0.9.1难度对照.json',import.meta.url),JSON.stringify({baseline:'2a4d7d2 V0.9.0',method:'同一精确覆盖搜索，首步统计枚举每种落点并判断是否可延续；结果不代表真人用时。',report},null,2)+'\n');
