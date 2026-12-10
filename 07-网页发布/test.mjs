import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from '../04-可玩原型/node_modules/@playwright/test/index.mjs';
import {poseFromCells} from '../04-可玩原型/src/logic.mjs';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),stage=path.join(project,'04-可玩原型/artifacts/pages-site');
const config=JSON.parse(fs.readFileSync(path.join(project,'04-可玩原型/data/levels.json'),'utf8'));
const output=path.join(project,'04-可玩原型/artifacts'),prefix='/cozy-cat-puzzle/';
const live=process.env.CAT_PUBLIC_URL;let server;
if(!live){
  server=http.createServer((req,res)=>{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(!pathname.startsWith(prefix)){res.writeHead(404);res.end();return;}
    const file=path.resolve(stage,pathname.slice(prefix.length)||'index.html');
    if(!file.startsWith(stage+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
    const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp'};
    res.writeHead(200,{'Content-Type':types[path.extname(file)]??'text/plain','Cache-Control':'no-store'});res.end(fs.readFileSync(file));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
}
const url=live??'http://127.0.0.1:'+server.address().port+prefix;
const root=new URL(url),manifest=await fetch(new URL('pages-manifest.json',root)).then(r=>{assert.equal(r.status,200);return r.json();});
assert.equal(manifest.version,config.appVersion);
await Promise.all(Object.entries(manifest.files).map(async([name,expected])=>{
  const response=await fetch(new URL(name,root));assert.equal(response.status,200,name);
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,name+' hash');
  const normalized=data=>data.toString('utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n');
  if(/\.(?:html|m?js|css|json|txt)$/.test(name))assert.equal(normalized(bytes),normalized(fs.readFileSync(path.join(stage,name))),name+' source');
  else assert.deepEqual(bytes,fs.readFileSync(path.join(stage,name)),name+' source');
}));
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[],external=[];
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',request=>{const u=new URL(request.url());if(u.protocol==='http:'||u.protocol==='https:')if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname))external.push(request.url());});
  await page.goto(new URL('?test=1',root).href);await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  for(const[id,cells]of Object.entries(config.levels[0].solutions[0])){
    const pose=poseFromCells(config,id,cells);await page.locator('[data-cat="'+id+'"]').click();
    for(let n=0;n<4;n++){if((await page.evaluate(()=>window.__CAT_TEST__.snapshot())).trayRotations[id]===pose.rotation)break;await page.locator('#rotate-button').click();}
    const card=await page.locator('[data-cat="'+id+'"]').boundingBox();
    const end=await page.evaluate(({id,pose})=>window.__CAT_TEST__.screenForDrop(id,pose,'mouse'),{id,pose});
    await page.mouse.move(card.x+card.width/2,card.y+card.height/2);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:14});await page.mouse.up();
    assert.deepEqual((await page.evaluate(()=>window.__CAT_TEST__.snapshot())).placements[id],pose);
  }
  assert.equal((await page.evaluate(()=>window.__CAT_TEST__.snapshot())).canFinish,true);
  const label=live?'在线网页':'子路径网页';await page.screenshot({path:path.join(output,'V'+config.appVersion+'-'+label+'实景.png')});
  await page.locator('#finish-button').click();assert.equal((await page.evaluate(()=>window.__CAT_TEST__.snapshot())).records.length,1);
  await page.reload();await page.waitForSelector('[data-ready="true"]',{timeout:90000});assert.equal((await page.evaluate(()=>window.__CAT_TEST__.snapshot())).completed.length,1);
  await page.locator('#levels-button').click();assert.equal(await page.locator('.level-option[data-level]').count(),config.levels.length);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const report={passed:true,version:config.appVersion,scope:live?'已发布网站：桌面Chrome模拟触屏；非手机真机':'仓库子路径下的静态发布构建检查',url,verifiedFiles:Object.keys(manifest.files).length,firstLevelPointerComplete:true,reloadPreservesProgress:true,levelMenuCount:config.levels.length,external,errors};
  fs.writeFileSync(path.join(output,'V'+config.appVersion+'-'+label+'验证.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
