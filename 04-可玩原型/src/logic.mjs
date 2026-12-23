import {normalize,adjacent} from './shared-puzzle.mjs';
export function orientedShape(base,rotation){
  let cells=base.map(c=>[...c]);
  for(let i=0;i<((rotation%360+360)%360)/90;i++)cells=cells.map(([x,y])=>[-y,x]);
  return normalize(cells);
}
export function poseCells(config,id,pose){
  return orientedShape(config.shapes[config.cats[id].shape],pose.rotation).map(([x,y])=>[x+pose.x,y+pose.y]);
}
const serial=cells=>JSON.stringify([...cells].sort((a,b)=>a[1]-b[1]||a[0]-b[0]));
export function poseFromCells(config,id,cells){
  const x=Math.min(...cells.map(c=>c[0])),y=Math.min(...cells.map(c=>c[1]));
  for(const rotation of[0,90,180,270])if(serial(poseCells(config,id,{x,y,rotation}))===serial(cells))return{x,y,rotation};
  throw Error('无合法朝向：'+id);
}
export function matchesLevelSource(config,sourceSHA256,levelId){
  if(sourceSHA256===config.sourceSHA256)return true;
  const compatible=config.compatibleLevelSources;
  return Boolean(compatible&&Object.hasOwn(compatible,sourceSHA256)&&levelId>=1&&levelId<=compatible[sourceSHA256]);
}
export class GameSession{
  constructor(config,saved=null){
    this.config=config;this.completed=[];this.records=[];this.levelIndex=0;this.placements={};this.trayRotations={};this.history=[];this.moves=0;this.hintPresses=0;
    this.setLevel(0);
    if(saved)this.restore(saved);
  }
  get level(){return this.config.levels[this.levelIndex];}
  get moveLimit(){return this.level.moveLimit??Infinity;}
  get movesLeft(){return Math.max(0,this.moveLimit-this.moves);}
  get outOfMoves(){return this.movesLeft===0&&!this.finished&&!this.canFinish;}
  isUnlocked(index){return index===0||this.completed.includes(this.config.levels[index-1]?.id);}
  get discovered(){return [...new Set(this.config.levels.filter(l=>this.completed.includes(l.id)).flatMap(l=>l.catIds))];}
  setLevel(index){
    if(!Number.isInteger(index)||index<0||index>=this.config.levels.length)throw Error('关卡编号无效');
    this.levelIndex=index;this.placements={};this.trayRotations=Object.fromEntries(this.level.catIds.map(id=>[id,0]));this.history=[];this.moves=0;this.legacyMoveStart=false;this.hintPresses=0;this.finished=false;
  }
  snapshot(){return structuredClone({placements:this.placements,trayRotations:this.trayRotations});}
  checkpoint(){this.history.push(this.snapshot());}
  evaluate(id,pose,placements=this.placements){
    if(!this.level.catIds.includes(id)||!pose||![pose.x,pose.y,pose.rotation].every(Number.isInteger)||![0,90,180,270].includes(pose.rotation))return{valid:false,reason:'位置无效'};
    const cells=poseCells(this.config,id,pose),available=new Set(this.level.availableCells.map(c=>c.join(',')));
    if(cells.some(c=>!available.has(c.join(','))))return{valid:false,reason:'这只猫超出软垫啦',cells};
    const occupied=new Set(Object.entries(placements).filter(([other])=>other!==id).flatMap(([other,p])=>poseCells(this.config,other,p).map(c=>c.join(','))));
    if(cells.some(c=>occupied.has(c.join(','))))return{valid:false,reason:'这里已经有小猫了',cells};
    return{valid:true,cells};
  }
  place(id,pose){
    if(this.finished)return{valid:false,reason:'这一屋已经收工啦'};
    const result=this.evaluate(id,pose);if(!result.valid)return result;
    const current=this.placements[id];
    if(current?.x===pose.x&&current.y===pose.y&&current.rotation===pose.rotation)return{...result,changed:false};
    const changedCells=!current||serial(poseCells(this.config,id,current))!==serial(result.cells);
    if(changedCells&&this.movesLeft===0)return{valid:false,reason:'步数已经用完，重新开局继续试试',exhausted:true};
    this.checkpoint();this.placements[id]={x:pose.x+0,y:pose.y+0,rotation:pose.rotation};this.trayRotations[id]=pose.rotation;
    if(changedCells)this.moves++;
    return{...result,changed:true,cost:changedCells?1:0};
  }
  rotate(id){
    if(this.finished)return{valid:false,reason:'这一屋已经收工啦'};
    if(!id||!this.level.catIds.includes(id))return{valid:false,reason:'先选一只小猫'};
    const current=this.placements[id],rotation=((current?.rotation??this.trayRotations[id])+90)%360;
    if(current)return this.place(id,{...current,rotation});
    this.checkpoint();this.trayRotations[id]=rotation;return{valid:true,changed:true,cost:0};
  }
  takeBack(id){
    if(this.finished)return false;
    if(!this.placements[id]||this.movesLeft===0)return false;
    this.checkpoint();delete this.placements[id];this.moves++;return true;
  }
  undo(){
    if(this.finished)return false;
    const snapshot=this.history.pop();if(!snapshot)return false;
    this.placements=snapshot.placements;this.trayRotations=snapshot.trayRotations;return true;
  }
  requirements(placements=this.placements){
    const cells=Object.fromEntries(Object.entries(placements).map(([id,p])=>[id,poseCells(this.config,id,p)]));
    return this.level.catIds.filter(id=>this.config.cats[id].preference).map(id=>{
      const cat=this.config.cats[id],own=cells[id];
      if(!own)return{id,type:cat.preference,met:false,pending:true,message:cat.name+'还没找到位置'};
      if(cat.preference==='sun'){
        const sun=new Set(this.level.sunCells.map(c=>c.join(','))),count=own.filter(c=>sun.has(c.join(','))).length,need=Math.ceil(own.length/2);
        return{id,type:'sun',met:count>=need,count,need,message:cat.name+'的阳光 '+count+'/'+need+'格'};
      }
      if(cat.preference==='quiet'){
        const conflicts=this.level.catIds.filter(other=>this.config.cats[other].tags.includes('noisy')&&cells[other]&&adjacent(own,cells[other]));
        return{id,type:'quiet',met:!conflicts.length,conflicts,message:conflicts.length?cat.name+'想远离'+conflicts.map(other=>this.config.cats[other].name).join('、'):cat.name+'可以安静午睡'};
      }
      const met=Boolean(cells[cat.partner]&&adjacent(own,cells[cat.partner]));
      return{id,type:'buddy',met,message:met?'伙伴已经挨在一起':cat.name+'想挨着'+this.config.cats[cat.partner].name};
    });
  }
  get canFinish(){
    return this.level.catIds.every(id=>this.placements[id]&&this.evaluate(id,this.placements[id]).valid)&&Object.entries(this.placements).reduce((n,[id,p])=>n+poseCells(this.config,id,p).length,0)===this.level.availableCells.length&&this.requirements().every(r=>r.met);
  }
  finish(activeMs=0){
    if(!this.canFinish||this.finished)return false;
    this.finished=true;
    if(!this.completed.includes(this.level.id))this.completed.push(this.level.id);
    const record={level:this.level.id,activeMs:Math.round(activeMs),moves:this.moves,moveLimit:Number.isFinite(this.moveLimit)?this.moveLimit:null,moveRules:1,legacyMoveStart:this.legacyMoveStart,hintPresses:this.hintPresses,at:new Date().toISOString()};
    this.records.push(record);return record;
  }
  hint(){
    this.hintPresses++;
    const solutions=this.level.solutions;
    const same=(id,cells)=>this.placements[id]&&serial(poseCells(this.config,id,this.placements[id]))===serial(cells);
    const ranked=solutions.map(solution=>({solution,matches:Object.entries(solution).filter(([id,cells])=>same(id,cells)).length})).sort((a,b)=>b.matches-a.matches);
    const solution=ranked[0].solution;
    const mismatched=this.level.catIds.filter(id=>!same(id,solution[id]));
    if(!mismatched.length)return{complete:true,reason:'大家都安排好啦，可以收工了'};
    const misplaced=mismatched.find(id=>this.placements[id]);
    const id=misplaced??mismatched.find(id=>this.config.cats[id].preference)??mismatched[0];
    const pose=poseFromCells(this.config,id,solution[id]);
    const blockers=Object.entries(this.placements).filter(([other,p])=>other!==id&&poseCells(this.config,other,p).some(c=>solution[id].some(t=>t[0]===c[0]&&t[1]===c[1]))).map(([other])=>other);
    const cat=this.config.cats[id];
    return{id,pose,blockers,reason:misplaced?'先调整'+cat.name+'，给其他猫留个位置':cat.preference==='sun'?'先为'+cat.name+'留出至少'+Math.ceil(this.config.shapes[cat.shape].length/2)+'格阳光':'先找找'+cat.name+'适合的转角与方向'};
  }
  serialize(activeMs=0,settings={}){
    return{version:this.config.version,sourceSHA256:this.config.sourceSHA256,levelIndex:this.levelIndex,placements:this.placements,trayRotations:this.trayRotations,completed:this.completed,records:this.records,moves:this.moves,moveRules:1,legacyMoveStart:this.legacyMoveStart,hintPresses:this.hintPresses,finished:this.finished,activeMs,settings};
  }
  restoreProgress(saved){
    const levels=new Set(this.config.levels.map(level=>level.id));
    this.completed=[...new Set((Array.isArray(saved.completed)?saved.completed:[]).filter(id=>levels.has(id)))];
    this.records=Array.isArray(saved.records)?saved.records.filter(record=>levels.has(record?.level)).slice(-200):[];
  }
  restore(saved){
    try{
      if(![this.config.version,...(this.config.compatibleSaveVersions??[])].includes(saved.version))return false;
      const levelId=this.config.levels[saved.levelIndex]?.id;
      const sameLayout=matchesLevelSource(this.config,saved.sourceSHA256,levelId);
      const revisedLevels=this.config.revisedLevelSources?.[saved.sourceSHA256];
      if(!sameLayout&&!revisedLevels?.includes(levelId))return false;
      this.setLevel(saved.levelIndex);
      if(!sameLayout){
        this.restoreProgress(saved);
        this.layoutReset=true;
        return true;
      }
      const restored={};
      for(const[id,p]of Object.entries(saved.placements??{})){
        if(!this.evaluate(id,p,restored).valid)throw Error('存档位置无效');restored[id]={...p};
      }
      this.placements=restored;
      for(const id of this.level.catIds)if([0,90,180,270].includes(saved.trayRotations?.[id]))this.trayRotations[id]=saved.trayRotations[id];
      this.restoreProgress(saved);
      const knownMoves=saved.moveRules===1&&Number.isInteger(saved.moves)&&saved.moves>=0;
      this.moves=knownMoves?Math.min(saved.moves,this.moveLimit):0;
      this.legacyMoveStart=knownMoves?saved.legacyMoveStart===true:Boolean(Object.keys(restored).length||saved.moves);
      this.hintPresses=Number.isInteger(saved.hintPresses)&&saved.hintPresses>=0?saved.hintPresses:0;
      this.finished=saved.finished===true&&this.canFinish;
      this.restoredActiveMs=Number.isFinite(saved.activeMs)&&saved.activeMs>=0?saved.activeMs:0;return true;
    }catch{this.setLevel(0);return false;}
  }
}
