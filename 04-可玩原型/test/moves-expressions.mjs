import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {GameSession,poseFromCells} from '../src/logic.mjs';

const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url)));
const url='http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4175)+'/?test=1';
const key='cozy-cat-puzzle:v1.3:prototype',output=new URL('../artifacts/',import.meta.url);
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser=await chromium.launch({executablePath:chrome,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[];
function seeded(index,missing,moves,legacy=false){
  const game=new GameSession(config);game.setLevel(index);
  game.completed=config.levels.slice(0,index).map(level=>level.id);
  for(const [id,cells] of Object.entries(game.level.solutions[0])){
    if(!missing.includes(id))game.place(id,poseFromCells(config,id,cells));
  }
  const save=game.serialize(0,{sound:false,music:false,reducedMotion:true});
  save.moves=moves;
  if(legacy)delete save.moveRules;
  return save;
}
async function open(viewport,save,isMobile=false){
  const context=await browser.newContext({viewport,hasTouch:isMobile,isMobile,deviceScaleFactor:1});
  const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(({key,save})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));},{key,save});
  await page.goto(url);await ready(page);return {context,page};
}
const ready=page=>page.waitForSelector('[data-ready="true"]',{timeout:90000});
const state=page=>page.evaluate(()=>window.__CAT_TEST__.snapshot());
const mood=(page,id,expression)=>page.waitForFunction(({id,expression})=>window.__CAT_TEST__.motionInfo().some(m=>m.id===id&&m.visible&&m.expression===expression),{id,expression});
async function still(page,name){
  const file=new URL(name+'.png',output);
  await page.locator('#app').screenshot({path:fileURLToPath(file),animations:'disabled'});
  return file;
}
async function drag(context,page,id,pose,type='mouse',release=true){
  const card=page.locator('[data-cat="'+id+'"]');
  if(type==='touch')await card.tap();else await card.click();
  for(let i=0;i<4&&(await state(page)).trayRotations[id]!==pose.rotation;i++)await page.locator('#rotate-button').click();
  const box=await card.boundingBox(),start={x:box.x+box.width/2,y:box.y+box.height/2};
  const end=await page.evaluate(({id,pose,type})=>window.__CAT_TEST__.screenForDrop(id,pose,type),{id,pose,type});
  if(type==='mouse'){
    await page.mouse.move(start.x,start.y);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:5});
    if(release)await page.mouse.up();
  }else{
    const touch=await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,id:1}]});
    for(let i=1;i<=4;i++)await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+(end.x-start.x)*i/4,y:start.y+(end.y-start.y)*i/4,id:1}]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await touch.detach();
  }
}
try{
  const desktop=await open({width:1440,height:960},seeded(20,['I','D'],999,true));
  const {page,context}=desktop,level=config.levels[20],pose=poseFromCells(config,'I',level.solutions[0].I);
  assert.equal((await state(page)).moves,0);assert.equal((await state(page)).movesLeft,level.moveLimit);
  assert.match(await page.locator('#board-message').textContent(),/旧摆法/);
  await mood(page,'A','idle');
  const shots=[await still(page,'V0.9.2-待机')];
  await drag(context,page,'I',pose,'mouse',false);await mood(page,'I','held');
  shots.push(await still(page,'V0.9.2-拖动'));
  await page.mouse.up();await mood(page,'I','placed');
  assert.equal((await state(page)).moves,1);
  shots.push(await still(page,'V0.9.2-入位'));
  await drag(context,page,'D',{...pose,rotation:0},'mouse',false);await mood(page,'D','blocked');
  shots.push(await still(page,'V0.9.2-受阻'));
  await page.mouse.up();assert.equal((await state(page)).moves,1);
  await context.close();

  const first=config.levels[0],lastId='G',lastPose=poseFromCells(config,lastId,first.solutions[0][lastId]);
  const narrow=await open({width:320,height:568},seeded(0,[lastId],first.moveLimit-1),true);
  await drag(narrow.context,narrow.page,lastId,lastPose,'touch');
  assert.equal((await state(narrow.page)).movesLeft,0);assert.equal((await state(narrow.page)).canFinish,true);
  assert.equal(await narrow.page.locator('#move-ended').isHidden(),true);
  await still(narrow.page,'V0.9.2-320x568最后一步可收工');
  await narrow.page.locator('#finish-button').tap();
  assert.equal((await state(narrow.page)).records[0].moves,first.moveLimit);
  await narrow.page.locator('#stay-button').tap();
  await narrow.page.locator('#settings-button').tap();
  const downloaded=narrow.page.waitForEvent('download');
  await narrow.page.locator('#export-records').tap();
  const exported=JSON.parse(fs.readFileSync(await (await downloaded).path()));
  assert.equal(exported.records[0].moveRules,1);
  assert.equal(exported.attempts.at(-1).moves,first.moveLimit);
  assert.equal(exported.attempts.at(-1).moveLimit,first.moveLimit);
  await narrow.context.close();

  const exhausted=await open({width:320,height:568},seeded(0,['G','F'],first.moveLimit-1),true);
  await drag(exhausted.context,exhausted.page,lastId,lastPose,'touch');
  assert.equal((await state(exhausted.page)).outOfMoves,true);
  await exhausted.page.reload();await ready(exhausted.page);
  assert.equal(await exhausted.page.locator('#restart-limit').isVisible(),true);
  await still(exhausted.page,'V0.9.2-320x568用完可重开');
  await exhausted.page.locator('#restart-limit').tap();
  const restarted=await state(exhausted.page);
  assert.equal(restarted.moves,0);assert.deepEqual(restarted.placements,{});
  assert.equal(await exhausted.page.locator('#move-ended').isHidden(),true);
  await exhausted.context.close();
  assert.deepEqual(errors,[]);

  const sheet=await browser.newPage({viewport:{width:1040,height:1330}});
  const titles=['待机','拖动','成功入位','受阻'];
  const images=shots.map((file,i)=>'<figure><figcaption>'+titles[i]+'</figcaption><img src="data:image/png;base64,'+fs.readFileSync(file).toString('base64')+'"></figure>').join('');
  await sheet.setContent('<meta charset="utf-8"><style>body{margin:0;background:#f5ead8;font:700 22px Microsoft YaHei,sans-serif;color:#3c3029}main{padding:20px;display:grid;gap:12px;grid-template-columns:1fr 1fr}figure{margin:0;background:white;border-radius:12px;overflow:hidden;text-align:center}figcaption{padding:9px}img{width:100%;height:auto;display:block}</style><main>'+images+'</main>');
  await sheet.screenshot({path:fileURLToPath(new URL('V0.9.2-表情场景对比.png',output)),fullPage:true});
  const report={passed:true,legacyBoardPreserved:true,limitCanFinish:true,limitRestart:true,exportsMoves:true,desktopExpressions:titles,mobileViewport:'320x568',errors};
  fs.writeFileSync(new URL('V0.9.2-限步与表情验收.json',output),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
}finally{await browser.close();}
