import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.CatPuzzleAndroid={exportRecords:json=>{window.__exportedRecords=json;}};});
  await page.goto(('http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4173)+'/?test=1'));await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  assert.equal(await page.evaluate(()=>window.catPuzzleNativeBack()),false);
  await page.locator('#help-button').click();assert.equal(await page.evaluate(()=>window.catPuzzleNativeBack()),true);assert.equal(await page.locator('#modal-backdrop').isHidden(),true);
  const card=await page.locator('[data-cat="F"]').boundingBox();
  await page.mouse.move(card.x+card.width/2,card.y+card.height/2);await page.mouse.down();await page.mouse.move(190,300,{steps:6});
  assert.ok(await page.evaluate(()=>window.__CAT_TEST__.snapshot().drag));
  assert.equal(await page.evaluate(()=>window.catPuzzleNativeBack()),true);await page.mouse.up();assert.equal(await page.evaluate(()=>window.__CAT_TEST__.snapshot().drag),null);
  await page.evaluate(()=>window.catPuzzleLifecycle(false));const before=await page.evaluate(()=>window.__CAT_TEST__.snapshot().activeMs);
  await page.waitForTimeout(500);const after=await page.evaluate(()=>window.__CAT_TEST__.snapshot().activeMs);assert.equal(after,before);
  await page.evaluate(()=>window.catPuzzleLifecycle(true));await page.waitForTimeout(120);assert.ok(await page.evaluate(()=>window.__CAT_TEST__.snapshot().activeMs)>after);
  await page.locator('#settings-button').click();await page.locator('#export-records').click();const exported=JSON.parse(await page.evaluate(()=>window.__exportedRecords));assert.equal(exported.version,config.version);assert.ok(Array.isArray(exported.records));
  await page.evaluate(()=>{window.catPuzzleNativeBack();window.__nativeClock=0;window.CatPuzzleAndroid.foregroundMillis=()=>window.__nativeClock;});
  await page.waitForTimeout(100);const nativeBefore=await page.evaluate(()=>window.__CAT_TEST__.snapshot().activeMs);
  await page.waitForTimeout(180);assert.equal(await page.evaluate(()=>window.__CAT_TEST__.snapshot().activeMs),nativeBefore);
  await page.evaluate(()=>{window.__nativeClock+=900;});await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>window.__CAT_TEST__.snapshot().activeMs),nativeBefore+900);
  assert.deepEqual(errors,[]);
  const result={passed:true,version:config.appVersion,scope:'浏览器中的安卓接口适配检查；原生设备触摸由Android instrumentation另行验证',checks:['系统返回优先关闭弹层','系统返回取消悬空拖动','切后台暂停有效计时并恢复','导出记录调用原生保存入口','安卓前台时钟与网页时间解耦'],errors};
  fs.writeFileSync(new URL('../artifacts/V'+config.appVersion+'-移动适配检查.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
