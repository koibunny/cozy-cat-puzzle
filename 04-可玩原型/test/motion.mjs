import {chromium} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {GameSession,poseFromCells} from '../src/logic.mjs';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const output=fileURLToPath(new URL('../artifacts/',import.meta.url)),prefix='V'+config.appVersion;
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[],checks=[];
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,recordVideo:{dir:path.join(output,'motion-'+config.appVersion),size:{width:390,height:844}}});
const saved=new GameSession(config).serialize(0,{sound:true,music:false,reducedMotion:false});
await context.addInitScript(data=>{if(!localStorage.getItem('cozy-cat-puzzle:v1.3:prototype'))localStorage.setItem('cozy-cat-puzzle:v1.3:prototype',JSON.stringify(data));},saved);
const page=await context.newPage(),video=page.video();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const state=()=>page.evaluate(()=>window.__CAT_TEST__.snapshot());
const motion=id=>page.evaluate(id=>window.__CAT_TEST__.motionInfo().find(m=>m.id===id),id);
const voices=()=>page.evaluate(()=>window.__CAT_TEST__.audioStatus().voiceCounts);
const face=(id,mouth)=>page.waitForFunction(({id,mouth})=>window.__CAT_TEST__.motionInfo().find(cat=>cat.id===id).mouth===mouth,{id,mouth});
const cdp=await context.newCDPSession(page);
async function dragStart(id,pose){
  await page.locator('[data-cat="'+id+'"]').click();
  for(let n=0;n<4&&(await state()).trayRotations[id]!==pose.rotation;n++)await page.locator('#rotate-button').click();
  const card=await page.locator('[data-cat="'+id+'"]').boundingBox(),start={x:card.x+card.width/2,y:card.y+card.height/2};
  const end=await page.evaluate(({id,pose})=>window.__CAT_TEST__.screenForDrop(id,pose,'touch'),{id,pose});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,id:1}]});
  for(let n=1;n<=14;n++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+(end.x-start.x)*n/14,y:start.y+(end.y-start.y)*n/14,id:1}]});
  return end;
}
async function drop(){await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
try{
  await page.goto('http://127.0.0.1:4173/?test=1');await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  await page.locator('[data-cat="F"]').tap();
  await page.locator('[data-cat="F"] canvas').waitFor({state:'visible'});
  await face('F','open');
  assert.equal(await page.locator('#selected-portrait').getAttribute('data-expression'),'F:selected');
  await page.waitForFunction(()=>window.__CAT_TEST__.audioStatus().voiceCounts.meow===1);
  await page.locator('[data-cat="F"] canvas').waitFor({state:'hidden'});
  assert.equal((await voices()).meow,1);checks.push('点选待摆猫时播放一次猫叫，卡片显示张嘴表情并回到常态');
  const pose=poseFromCells(config,'G',config.levels[0].solutions[0].G);
  await dragStart('G',pose);await page.waitForTimeout(160);const held=await motion('G');
  assert.equal((await state()).drag.id,'G');assert.ok(held.height>.6);assert.equal(held.mouth,'open');assert.ok(held.eyeScale>1.1);
  checks.push('真实触摸拖起，猫咪抬离软垫、睁大眼睛');
  await page.screenshot({path:path.join(output,prefix+'-拖起实景.png')});
  // Observe the release in the same event so a slow test process cannot miss the fall.
  await page.evaluate(()=>document.addEventListener('pointerup',()=>{
    window.testReleaseHeight=window.__CAT_TEST__.motionInfo().find(cat=>cat.id==='G').height;
  },{once:true}));
  await drop();assert.deepEqual((await state()).placements.G,pose);
  const dropped=await motion('G');assert.ok(await page.evaluate(()=>window.testReleaseHeight)>.3);checks.push('松手立即完成合法放置，视觉缓落不阻塞输入');
  await face('G','smile');
  assert.equal(await page.locator('#selected-portrait').getAttribute('data-expression'),'G:content');
  assert.equal(await page.locator('[data-cat="G"].placed .preference-badge').isVisible(),true);
  await page.waitForFunction(()=>window.__CAT_TEST__.audioStatus().voiceCounts.purr===1);
  checks.push('正确放置后出现舒服的笑脸，并播放一次呼噜');
  await page.waitForTimeout(100);await page.screenshot({path:path.join(output,prefix+'-落垫实景.png')});
  await page.waitForTimeout(850);const settled=await motion('G');assert.ok(Math.abs(settled.height-.255)<.002);assert.ok(settled.scale.every(v=>Math.abs(v-1)<.015));
  assert.deepEqual((await state()).placements.G,pose);checks.push('落垫后高度与形体回稳，不改变占格');
  const stable=(await state()).placements;
  // The release point stays inside the canvas; the shape crosses missing cells.
  await dragStart('G',{x:0,y:1,rotation:pose.rotation});
  await page.evaluate(()=>document.addEventListener('pointerup',()=>{
    window.testRecoil=new Promise(resolve=>{
      const sample=()=>{
        const cat=window.__CAT_TEST__.motionInfo().find(item=>item.id==='G');
        if(Math.abs(cat.x-cat.targetX)>.001)resolve(true);
        else if(cat.rejectAge>.4)resolve(false);
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
  },{once:true}));
  await drop();
  assert.deepEqual((await state()).placements,stable);
  await face('G','frown');
  assert.equal((await voices()).purr,1);
  assert.equal(await page.evaluate(()=>window.testRecoil),true);
  await page.waitForTimeout(900);assert.ok(Math.abs((await motion('G')).x-settled.targetX)<.001);checks.push('无效放置反馈后回到原位置，布局保持完整');
  await page.locator('[data-cat="H"]').tap();
  const outside=await page.evaluate(()=>window.__CAT_TEST__.screenForCell(0,3));
  await page.touchscreen.tap(outside.x,outside.y);
  await face('H','frown');
  assert.equal(await page.locator('#selected-portrait').getAttribute('data-expression'),'H:unhappy');
  await page.locator('[data-cat="H"] canvas').waitFor({state:'visible'});
  assert.equal((await state()).placements.H,undefined);checks.push('放错后退回待摆区的猫咪展示不开心表情');
  await page.locator('[data-cat="C"]').tap();
  const shade=await page.evaluate(()=>window.__CAT_TEST__.screenForCell(2,2));
  await page.touchscreen.tap(shade.x,shade.y);
  await face('C','frown');
  assert.deepEqual((await state()).placements.C,{x:2,y:2,rotation:0});
  assert.equal((await state()).requirements.find(need=>need.id==='C').met,false);
  assert.equal((await voices()).purr,1);checks.push('占格合法但缺阳光时保留暂放，猫咪皱脸且无呼噜');
  await page.locator('#settings-button').click();await page.locator('#sound-toggle').click();await page.locator('#motion-toggle').click();await page.locator('#modal-close').click();
  const silent=await voices();
  const f=poseFromCells(config,'F',config.levels[0].solutions[0].F);await dragStart('F',f);await drop();
  assert.deepEqual((await state()).placements.F,f);
  await page.waitForFunction(()=>{
    const cat=window.__CAT_TEST__.motionInfo().find(item=>item.id==='F');
    return cat.height===.255&&cat.mouth==='smile';
  });
  const reduced=await motion('F');assert.equal(reduced.height,.255);assert.deepEqual(reduced.scale,[1,1,1]);assert.equal(reduced.headAngle,0);assert.equal(reduced.tailAngle,0);
  assert.equal(reduced.mouth,'smile');assert.deepEqual(await voices(),silent);
  checks.push('减少晃动保留静态表情，关闭音效不会播放猫叫或呼噜');assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(output,prefix+'-动作反馈验证.json'),JSON.stringify({passed:true,version:config.appVersion,scope:'Chrome模拟触屏真实拖放与3D变换观察；非手机真机',checks,held,dropped,settled,reduced,errors},null,2)+'\n');
  console.log(JSON.stringify({passed:true,checks}));
}catch(error){await page.screenshot({path:path.join(output,prefix+'-动作失败.png')});throw error;}
finally{await cdp.detach();await context.close();await video.saveAs(path.join(output,prefix+'-操作反馈.webm'));await browser.close();}
