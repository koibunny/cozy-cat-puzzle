import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url)),logDir=path.join(root,'artifacts','service');
const {version}=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
let port=Number(process.env.CAT_PUZZLE_PORT||4173),url='http://127.0.0.1:'+port;
fs.mkdirSync(logDir,{recursive:true});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function health(){
  try{const r=await fetch(url+'/__cat_health',{signal:AbortSignal.timeout(1000)});if(!r.ok)return null;const data=await r.json();return data.app==='cozy-cat-puzzle'?data:null;}catch{return null;}
}
async function main(){
  let status=await health();
  if(status&&status.version!==version&&!process.env.CAT_PUZZLE_PORT){
    port=4174;
    url='http://127.0.0.1:'+port;
    status=await health();
  }
  if(!status){
    const out=fs.openSync(path.join(logDir,'server-out.log'),'a'),err=fs.openSync(path.join(logDir,'server-error.log'),'a');
    let launchError=null;
    const child=spawn(process.execPath,[path.join(root,'server.mjs')],{cwd:root,detached:true,windowsHide:true,stdio:['ignore',out,err],env:{...process.env,CAT_PUZZLE_PORT:String(port)}});
    child.once('error',error=>{launchError=error;});child.unref();fs.closeSync(out);fs.closeSync(err);
    for(let i=0;i<32;i++){if(launchError)throw launchError;await wait(250);status=await health();if(status)break;}
    if(!status)throw Error('试玩服务未能启动。请查看 artifacts/service/server-error.log，确认端口未被其他程序占用。');
  }
  if(status.version!==version)throw Error('端口 '+port+' 正在运行 V'+status.version+'。请用 CAT_PUZZLE_PORT 指定另一个端口。');
  const entry=process.argv.includes('--preview-21')?url+'/?preview=21':url;
  fs.writeFileSync(path.join(logDir,'service.json'),JSON.stringify({url,pid:status.pid,version:status.version,startedAt:new Date().toISOString()},null,2)+'\n');
  console.log(JSON.stringify({ready:true,url:entry,pid:status.pid,mode:'detached-background'}));
  if(process.argv.includes('--open')){
    const command=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open';
    const opener=spawn(command,[entry],{detached:true,windowsHide:true,stdio:'ignore'});opener.on('error',()=>{});opener.unref();
  }
}
main().catch(error=>{fs.writeFileSync(path.join(logDir,'launch-error.log'),error.stack+'\n');console.error(error.message);process.exitCode=1;});
