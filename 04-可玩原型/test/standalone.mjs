import {chromium} from '@playwright/test';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const {version}=JSON.parse(fs.readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const root=fileURLToPath(new URL('../artifacts/独立包验证-'+version+'/',import.meta.url));
const archive=fileURLToPath(new URL('../../交付/V'+version+'-猫咪挤一挤-可玩版.zip',import.meta.url));
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const command=`$ErrorActionPreference='Stop'; Expand-Archive -LiteralPath ${quote(archive)} -DestinationPath ${quote(root)} -Force`;
const unpack=spawnSync('powershell.exe',['-NoProfile','-EncodedCommand',Buffer.from(command,'utf16le').toString('base64')],{encoding:'utf8',windowsHide:true});
assert.equal(unpack.status,0,unpack.stderr);
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
for(const[file,expected]of Object.entries(manifest.files))assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),expected,'交付文件校验失败 '+file);
assert.equal(fs.existsSync(path.join(root,'node_modules')),false);
const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,CAT_PUZZLE_PORT:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
let browser;
try{
  const url=await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('独立包服务未启动')),12000);
    server.stdout.on('data',data=>{const match=data.toString().match(/http:\/\/localhost:(\d+)/);if(match){clearTimeout(timeout);resolve('http://127.0.0.1:'+match[1]);}});
    server.once('exit',code=>{clearTimeout(timeout);reject(Error('服务提前退出 '+code));});
    server.stderr.on('data',data=>{clearTimeout(timeout);reject(Error(data.toString()));});
  });
  browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.route('**/*',route=>{
    const host=new URL(route.request().url()).hostname;
    if(host==='127.0.0.1'||host==='localhost')route.continue();else{external.push(route.request().url());route.abort();}
  });
  await page.goto(url+'/?test=1');await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  const model=await page.evaluate(()=>window.__CAT_TEST__.modelInfo());
  assert.equal(model.models,4);assert.equal(model.webgl,true);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const data=await page.evaluate(()=>fetch('/data/levels.json').then(r=>r.json()));assert.equal(data.levels.length,30);assert.equal(Object.keys(data.cats).length,11);
  await page.locator('#levels-button').click();assert.equal(await page.locator('.level-option').count(),data.levels.length);await page.locator('#modal-close').click();
  await page.screenshot({path:path.join(root,'..','V'+version+'-独立包启动.png')});
  const result={passed:true,version:manifest.version,scope:'从交付ZIP解压的独立目录启动，无node_modules，无外部网络资源',verifiedFiles:Object.keys(manifest.files).length,levels:data.levels.length,model,errors,external};
  fs.writeFileSync(path.join(root,'..','V'+version+'-独立包验证.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser?.close();if(server.exitCode===null){const ended=once(server,'exit');server.kill();await ended.catch(()=>{});}}
