import {chromium} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {GameSession,poseFromCells} from '../src/logic.mjs';
import {analyzePlaytests} from '../scripts/playtest-analysis.mjs';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const output=fileURLToPath(new URL('../artifacts/',import.meta.url)),prefix='V'+config.appVersion,base=process.env.CAT_PUBLIC_URL??'http://127.0.0.1:4173/';
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[],checks=[];
const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const ready=()=>page.waitForSelector('[data-ready="true"]',{timeout:90000});
const data=()=>page.evaluate(()=>window.__CAT_TEST__.playtestExport());
const state=()=>page.evaluate(()=>window.__CAT_TEST__.snapshot());
async function place(id,pose){
  await page.locator('[data-cat="'+id+'"]').click();
  for(let n=0;n<4&&(await state()).trayRotations[id]!==pose.rotation;n++)await page.locator('#rotate-button').click();
  const box=await page.locator('[data-cat="'+id+'"]').boundingBox(),end=await page.evaluate(({id,pose})=>window.__CAT_TEST__.screenForDrop(id,pose,'mouse'),{id,pose});
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:12});await page.mouse.up();
}
try{
  await page.goto(new URL('?test=1',base).href);await ready();let record=await data();const initial=record.attempts[0].id;
  assert.equal(record.schemaVersion,2);assert.equal(record.attempts.length,1);assert.equal(record.attempts[0].coverage,'full');assert.equal(record.attempts[0].source,'automated-test');
  await page.waitForTimeout(150);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));const paused=(await data()).attempts[0].activeMs;await page.waitForTimeout(300);assert.equal((await data()).attempts[0].activeMs,paused);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.waitForTimeout(100);assert.ok((await data()).attempts[0].activeMs>paused);checks.push('首次安排开始记录，失焦暂停、返回继续计时');
  await page.locator('#settings-button').click();await page.locator('#playtest-button').click();const menuTime=(await data()).attempts[0].activeMs;
  await page.waitForTimeout(250);await page.locator('[data-rating="hard"]').click();assert.equal((await data()).attempts[0].activeMs,menuTime);assert.equal((await data()).attempts[0].rating,'hard');
  for(const width of[320,360,390]){await page.setViewportSize({width,height:width===320?640:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(output,prefix+'-试玩记录面板.png')});
  await page.locator('#playtest-back').click();const download=page.waitForEvent('download');await page.locator('#export-records').click();await(await download).saveAs(path.join(output,prefix+'-未完成导出.json'));
  assert.equal(JSON.parse(fs.readFileSync(path.join(output,prefix+'-未完成导出.json'))).attempts[0].outcome,'in_progress');await page.locator('#modal-close').click();checks.push('感受选填、小屏可操作、菜单不计时、未完成记录实际下载');
  await place('G',{x:0,y:1,rotation:0});assert.equal((await data()).attempts[0].counters.invalidDrops,1);
  const g=poseFromCells(config,'G',config.levels[0].solutions[0].G);await place('G',g);await page.locator('#return-button').click();await place('G',g);await page.locator('#undo-button').click();
  let counters=(await data()).attempts[0].counters;assert.equal(counters.placements,2);assert.equal(counters.returns,1);assert.equal(counters.undos,1);
  await page.locator('#hint-button').click();await page.locator('#hint-button').click();counters=(await data()).attempts[0].counters;assert.equal(counters.hintRequests,2);assert.equal(counters.positionHints,1);
  await page.locator('#reset-button').click();await page.locator('#confirm-reset').click();record=await data();assert.equal(record.attempts.length,2);assert.equal(record.attempts[0].outcome,'restarted');assert.equal(record.attempts[0].id,initial);checks.push('无效放置、取回、撤销、两阶段提示与重来完整保留');
  for(const[id,cells]of Object.entries(config.levels[0].solutions[0]))await place(id,poseFromCells(config,id,cells));
  await page.locator('#finish-button').click();assert.equal((await data()).attempts[1].outcome,'completed');await page.locator('[data-rating="right"]').click();
  assert.equal((await data()).attempts[1].rating,'right');await page.screenshot({path:path.join(output,prefix+'-通关感受.png')});
  await page.locator('#next-button').click();assert.equal((await data()).attempts[2].level,2);await page.locator('#levels-button').click();await page.locator('[data-level="0"]').click();
  record=await data();assert.equal(record.attempts[2].outcome,'switched');assert.equal(record.attempts[3].replay,true);const activeId=record.attempts[3].id;
  await page.reload();await ready();record=await data();assert.equal(record.attempts.length,4);assert.equal(record.attempts[3].id,activeId);assert.equal(record.attempts[3].resumes,1);assert.equal(record.records.length,1);
  await page.locator('#settings-button').click();const lastDownload=page.waitForEvent('download');await page.locator('#export-records').click();const finalPath=path.join(output,prefix+'-完整试玩导出.json');await(await lastDownload).saveAs(finalPath);const exported=JSON.parse(fs.readFileSync(finalPath));
  const analysis=analyzePlaytests([exported,exported],config.levels);assert.equal(analysis.localClientCount,0);assert.equal(analysis.quality.automatedAttemptsExcluded,4);checks.push('通关、换关、重玩、刷新与旧通关记录兼容；重复导出自动化数据不计作真人');
  const legacy=new GameSession(config);legacy.place('G',g);const legacyContext=await browser.newContext({viewport:{width:390,height:844}});
  await legacyContext.addInitScript(saved=>localStorage.setItem('cozy-cat-puzzle:v1.3:prototype',JSON.stringify(saved)),legacy.serialize(1234,{sound:false,music:false}));const legacyPage=await legacyContext.newPage();await legacyPage.goto(new URL('?test=1',base).href);await legacyPage.waitForSelector('[data-ready="true"]',{timeout:90000});
  const migrated=await legacyPage.evaluate(()=>({data:window.__CAT_TEST__.playtestExport(),state:window.__CAT_TEST__.snapshot()}));assert.equal(migrated.data.attempts[0].coverage,'legacy_resume');assert.ok(migrated.data.attempts[0].activeMs>=1234);assert.deepEqual(migrated.state.placements.G,g);await legacyContext.close();checks.push('升级旧存档保留布局与用时，并标记统计覆盖不完整');
  assert.deepEqual(errors,[]);const result={passed:true,version:config.appVersion,scope:process.env.CAT_PUBLIC_URL?'已发布网页的实际指针、下载及旧存档检查':'Chrome模拟触屏，真实指针与Blob文件下载；非手机真机或真人难度证据',checks,attempts:exported.attempts.length,source:exported.source,analysisStatus:analysis.status,errors};
  fs.writeFileSync(path.join(output,prefix+(process.env.CAT_PUBLIC_URL?'-在线试玩记录验证.json':'-试玩记录验证.json')),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}catch(error){await page.screenshot({path:path.join(output,prefix+'-试玩记录失败.png')});throw error;}finally{await browser.close();}
