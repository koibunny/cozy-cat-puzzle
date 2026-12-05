import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {makeSearch,verifyWitness} from '../../03-关卡设计/拼图搜索V1.3.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sourcePath=path.join(root,'..','03-关卡设计','V1.3-20关候选配置.json');
const raw=fs.readFileSync(sourcePath,'utf8'),source=JSON.parse(raw);
const names=['窗边第一眠','安静的小角落','拐角留给谁','留一块好位置','要挨着你睡','六只猫的午后','转个弯刚刚好','长长的白日梦','各有各的小脾气','把身边留给你','另一种好安排','窗影慢慢移','热闹的小客厅','圆滚滚的默契','阳光装满一屋','尾巴拐个弯','远一点，近一点','最后一块软垫','再靠近一点点','午睡大团圆'];
const breeds={A:'狸花猫',B:'奶牛猫',C:'英短蓝猫',D:'三花猫',E:'布偶猫',F:'橘猫',G:'奶牛猫',H:'英短蓝猫'};
const descriptions={A:'长长的狸花，喜欢安安静静地做梦。',B:'黑白小喇叭，睡梦里也会嘀嘀咕咕。',C:'圆脸蓝猫，总想把暖暖的阳光抱满怀。',D:'三色小糯米，靠着芝麻才睡得安心。',E:'蓝眼睛的长毛布偶，是糯米最好的伙伴。',F:'短短胖胖的小橘子，哪里都能睡得香。',G:'黑白花的小奶盖，尾巴总要拐个弯。',H:'圆滚滚的蓝猫，最擅长把自己团成一团。'};
const levels=source.levels.map((level,i)=>{
  verifyWitness(source,level);
  const result=makeSearch(source,level,true).solve({collectWitnesses:true,limit:10000});
  if(!result.exhaustive||!result.witnesses.length)throw Error('第'+level.id+'关解集未完整获得');
  const {witness,validation,seed,...publicLevel}=level;
  return {...publicLevel,title:names[i],solutions:result.witnesses};
});
const cats=Object.fromEntries(Object.entries(source.cats).map(([id,cat])=>[id,{...cat,breed:breeds[id],description:descriptions[id]}]));
const data={version:'1.3-game-0.2',compatibleSaveVersions:['1.3-prototype-0.1'],sourceVersion:'1.3',sourceSHA256:createHash('sha256').update(raw).digest('hex'),cats,shapes:source.shapes,levels};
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
console.log('已同步V1.3完整20关，通关解数量：'+levels.map(l=>l.solutions.length).join('、'));
