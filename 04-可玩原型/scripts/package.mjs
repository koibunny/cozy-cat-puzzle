import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
const stage=path.join(root,'artifacts','release-'+version),delivery=path.join(root,'..','交付');
fs.mkdirSync(stage,{recursive:true});fs.mkdirSync(delivery,{recursive:true});
function copy(source,target){
  if(fs.statSync(source).isDirectory()){fs.mkdirSync(target,{recursive:true});for(const name of fs.readdirSync(source))copy(path.join(source,name),path.join(target,name));}
  else fs.writeFileSync(target,fs.readFileSync(source));
}
for(const entry of['index.html','src','data','vendor','package.json','server.mjs','start-preview.mjs','启动试玩.cmd','README.md'])copy(path.join(root,entry),path.join(stage,entry));
const files={};
function visit(dir){
  for(const item of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,item.name);if(item.isDirectory())visit(file);
    else if(item.name!=='manifest.json')files[path.relative(stage,file).replaceAll('\\','/')]=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  }
}
visit(stage);fs.writeFileSync(path.join(stage,'manifest.json'),JSON.stringify({version,files},null,2)+'\n');
const archive=path.join(delivery,'V'+version+'-猫咪挤一挤-可玩版.zip');
if(process.platform!=='win32')throw Error('当前打包步骤使用Windows Compress-Archive');
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const command=`$ErrorActionPreference='Stop'; Compress-Archive -Path ${quote(stage+path.sep+'*')} -DestinationPath ${quote(archive)} -Force`;
const result=spawnSync('powershell.exe',['-NoProfile','-EncodedCommand',Buffer.from(command,'utf16le').toString('base64')],{encoding:'utf8',windowsHide:true});
if(result.status!==0)throw Error(result.stderr||'打包失败');
console.log(JSON.stringify({archive,version,files:Object.keys(files).length,bytes:fs.statSync(archive).size,sha256:createHash('sha256').update(fs.readFileSync(archive)).digest('hex')},null,2));
