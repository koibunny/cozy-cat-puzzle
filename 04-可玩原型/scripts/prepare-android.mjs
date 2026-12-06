import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {poseFromCells} from '../src/logic.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const android=path.resolve(root,'..','05-安卓','app','src');
const target=path.join(android,'main','assets'),test=path.join(android,'androidTest','assets');
function copy(source,destination){
  if(fs.statSync(source).isDirectory()){fs.mkdirSync(destination,{recursive:true});for(const name of fs.readdirSync(source))copy(path.join(source,name),path.join(destination,name));}
  else fs.writeFileSync(destination,fs.readFileSync(source));
}
fs.mkdirSync(target,{recursive:true});fs.mkdirSync(test,{recursive:true});
for(const file of['index.html','src','data','vendor'])copy(path.join(root,file),path.join(target,file));
const config=JSON.parse(fs.readFileSync(path.join(root,'data','levels.json'),'utf8'));
const files={};
function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(entry.name!=='asset-manifest.json')files[path.relative(target,file).replaceAll('\\','/')]=createHash('sha256').update(fs.readFileSync(file)).digest('hex');}}
walk(target);
fs.writeFileSync(path.join(target,'asset-manifest.json'),JSON.stringify({version:config.appVersion,sourceSHA256:config.sourceSHA256,files},null,2)+'\n');
const fixtures={levels:config.levels.map(level=>({id:level.id,cats:Object.entries(level.solutions[0]).map(([id,cells])=>({id,pose:poseFromCells(config,id,cells)}))}))};
fs.writeFileSync(path.join(test,'smoke-fixtures.json'),JSON.stringify(fixtures));
console.log(JSON.stringify({assets:Object.keys(files).length,levels:fixtures.levels.length,version:config.appVersion}));
