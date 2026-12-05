import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyWitness,preferencesSatisfied} from './拼图搜索V1.3.mjs';
const dir=path.dirname(fileURLToPath(import.meta.url));
export function validateCurrent(configPath=path.join(dir,'V1.3-20关候选配置.json')) {
  const config=JSON.parse(fs.readFileSync(configPath,'utf8'));
  const old=JSON.parse(fs.readFileSync(path.join(dir,'V1.2-20关候选配置.json'),'utf8'));
  if(config.version!=='1.3'||config.clearRule!=='full-coverage-and-all-present-preferences'||config.levels.length!==20)throw Error('V1.3规则或关卡数量错误');
  if(JSON.stringify(config.cats)!==JSON.stringify(old.cats)||JSON.stringify(config.shapes)!==JSON.stringify(old.shapes))throw Error('既有角色或体型意外变化');
  let area=0,catCount=0;
  for(const[index,level]of config.levels.entries()){
    if(level.id!==index+1||level.availableCells.length<area||level.catIds.length<catCount)throw Error(`L${level.id}: 序号或规模曲线错误`);
    verifyWitness(config,level);
    const required=level.catIds.filter(id=>config.cats[id].preference);
    if(JSON.stringify(level.mandatoryPreferences)!==JSON.stringify(required))throw Error(`L${level.id}: 必达需求缺失`);
    if(level.initialPlacedCats.length)throw Error(`L${level.id}: 不应预放答案`);
    area=level.availableCells.length;catCount=level.catIds.length;
  }
  const first=config.levels[0],final=config.levels[19];
  if(first.catIds.length!==4||first.availableCells.length!==14)throw Error('新第一关必须为4猫14格');
  if(final.availableCells.length!==26||final.catIds.length!==7)throw Error('末关必须为26格7猫');
  for(const field of['catIds','width','height','availableCells','sunCells','witness','snapshot'])if(JSON.stringify(final[field])!==JSON.stringify(old.levels[19][field]))throw Error(`末关${field}意外变化`);
  // 同一个几何完整的180度旋转布局，在新规则下因太阳需求未满足而不能通关。
  const rotated=Object.fromEntries(Object.entries(final.witness).map(([id,cells])=>[id,cells.map(([x,y])=>[4-x,5-y])]));
  if(preferencesSatisfied(config,final,rotated))throw Error('未满足阳光需求的铺满布局被错误接受');
  const report=JSON.parse(fs.readFileSync(path.join(dir,'V1.3-难度对照验证.json'),'utf8'));
  if(report.report.length!==20||report.report.some((r,i)=>r.id!==i+1||!r.new.search.solutions||r.new.firstMoves.unresolved))throw Error('对照记录不完整');
  return {validated:20,firstLevel:{cats:4,cells:14},finalLevel:{cats:7,cells:26,boardPreserved:true},clearRule:config.clearRule,witnessChecks:true,unmetPreferenceCounterexampleRejected:true,limitations:'难度翻倍与逐关实际难度尚需真人试玩验证'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(validateCurrent(),null,2));
