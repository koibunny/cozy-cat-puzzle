import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {makeSearch,verifyWitness} from '../../03-关卡设计/拼图搜索V1.3.mjs';
import {CAT_LOOKS} from '../src/cat-looks.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sourcePath=path.join(root,'..','03-关卡设计','V1.3-20关候选配置.json');
const raw=fs.readFileSync(sourcePath);
const source=JSON.parse(raw);
const extensionRaw=fs.readFileSync(path.join(path.dirname(sourcePath),'21-30关配置.json'));
const expansion=JSON.parse(extensionRaw);
Object.assign(source.cats,expansion.cats);
Object.assign(source.shapes,expansion.shapes);
const extraLevels=expansion.levels;
const previousSource='740262cf10e06adb588fa52534d0061ece868f846fc1bc2d3e00b188b97f3a4e';
const originalLevelCount=source.levels.length;
const sourceLevels=[...source.levels,...extraLevels];
const names=['窗边第一眠','安静的小角落','拐角留给谁','留一块好位置','要挨着你睡','六只猫的午后','转个弯刚刚好','长长的白日梦','各有各的小脾气','把身边留给你','另一种好安排','窗影慢慢移','热闹的小客厅','圆滚滚的默契','阳光装满一屋','尾巴拐个弯','远一点，近一点','最后一块软垫','再靠近一点点','午睡大团圆'];
const cats=Object.fromEntries(Object.entries(source.cats).map(([id,cat])=>{
  const {breed,description,coat,fur,face}=CAT_LOOKS[id];return[id,{...cat,breed,description,appearance:{coat,fur,face}}];
}));
// 从空棋盘开局至少需要每只猫一次落位。额外步数供试摆与取回。
const moveLimits=[12,15,14,16,18,17,18,17,19,18,20,19,19,18,21,20,22,20,21,22,20,19,20,21,23,21,21,22,23,24];
const levels=sourceLevels.map((level,i)=>{
  if(level.id!==i+1)throw Error('关卡编号须连续：'+level.id);
  const seen=new Set();for(const id of level.catIds){const key=cats[id].shape+':'+cats[id].breed;if(seen.has(key))throw Error('第'+level.id+'关同形状出现重复品种：'+key);seen.add(key);}
  verifyWitness(source,level);
  const result=makeSearch(source,level,true).solve({collectWitnesses:true,limit:10000});
  if(!result.exhaustive||!result.witnesses.length)throw Error('第'+level.id+'关解集未完整获得');
  const {witness,validation,seed,...publicLevel}=level;
  const moveLimit=moveLimits[i];
  if(!Number.isInteger(moveLimit)||moveLimit<=level.catIds.length)throw Error('关卡步数预算无效：'+level.id);
  return {...publicLevel,moveLimit,title:level.title??names[i],solutions:result.witnesses};
});
const appVersion=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
const data={version:'1.3-game-0.2',appVersion,compatibleSaveVersions:['1.3-prototype-0.1'],sourceVersion:'1.3',sourceSHA256:createHash('sha256').update(raw).update(extensionRaw).digest('hex'),compatibleLevelSources:{[createHash('sha256').update(raw).digest('hex')]:originalLevelCount,[previousSource]:originalLevelCount},revisedLevelSources:{[previousSource]:extraLevels.map(level=>level.id)},cats,shapes:source.shapes,levels};
fs.mkdirSync(path.join(root,'data'),{recursive:true});
fs.mkdirSync(path.join(root,'src'),{recursive:true});
fs.writeFileSync(path.join(root,'data','levels.json'),JSON.stringify(data,null,2)+'\n');
fs.copyFileSync(path.join(root,'..','03-关卡设计','拼图搜索V1.3.mjs'),path.join(root,'src','shared-puzzle.mjs'));
const vendorFiles={
  'build/three.module.js':'three.module.js',
  'build/three.core.js':'three.core.js',
  'examples/jsm/geometries/RoundedBoxGeometry.js':'addons/geometries/RoundedBoxGeometry.js',
  'examples/jsm/utils/BufferGeometryUtils.js':'addons/utils/BufferGeometryUtils.js',
  'LICENSE':'LICENSE.three.txt'
};
for(const[source,dest]of Object.entries(vendorFiles)){
  const target=path.join(root,'vendor',dest);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(root,'node_modules','three',source),target);
}
console.log('已同步完整'+levels.length+'关，通关解数量：'+levels.map(l=>l.solutions.length).join('、'));
