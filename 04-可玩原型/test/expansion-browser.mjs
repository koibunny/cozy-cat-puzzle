import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from '@playwright/test';
import {GameSession,poseFromCells} from '../src/logic.mjs';
import {PlaytestLog,PLAYTEST_KEY} from '../src/playtest.mjs';

const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url)));
const sourceSHA256=Object.keys(config.compatibleLevelSources)[0];
const original={...config,appVersion:'0.8.0',sourceSHA256,levels:config.levels.slice(0,20)};
const old=new GameSession(original);
for(const [index,level] of original.levels.entries()){
  old.setLevel(index);
  for(const [id,cells] of Object.entries(level.solutions[0]))old.place(id,poseFromCells(original,id,cells));
  assert.ok(old.finish(2000));
}
const log=new PlaytestLog(original);
log.begin(20);
log.end('completed');

const saveKey='cozy-cat-puzzle:v1.3:prototype';
const url='http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4175)+'/';
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await context.addInitScript(({saveKey,playtestKey,save,playtest})=>{
    for(const [key,value] of [[saveKey,save],[playtestKey,playtest]]){
      if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(value));
    }
  },{saveKey,playtestKey:PLAYTEST_KEY,save:old.serialize(2000,{music:false}),playtest:log.state()});
  const page=await context.newPage();
  const ready=()=>page.waitForSelector('[data-ready="true"]',{timeout:90000});
  const state=()=>page.evaluate(()=>window.__CAT_TEST__.snapshot());
  const normalStorage=()=>page.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),[saveKey,PLAYTEST_KEY]);
  await page.goto(url+'?test=1');
  await ready();
  assert.equal((await state()).levelId,20);
  assert.deepEqual((await state()).completed,old.completed);
  assert.deepEqual((await state()).records,old.records);
  assert.deepEqual((await state()).placements,old.placements);
  assert.equal(await page.locator('#finish-button').isDisabled(),true);
  await page.locator('#levels-button').click();
  assert.equal(await page.locator('.level-option[data-level="20"]').isEnabled(),true);
  assert.equal(await page.locator('.level-option[data-level="21"]').isDisabled(),true);
  await page.locator('.level-option[data-level="20"]').click();
  assert.equal((await state()).levelId,21);
  assert.equal((await state()).records.length,20);
  await page.locator('#settings-button').click();
  const downloadEvent=page.waitForEvent('download');
  await page.locator('#export-records').click();
  const download=await downloadEvent;
  const exported=JSON.parse(fs.readFileSync(await download.path()));
  assert.equal(exported.records.length,20);
  assert.ok(exported.attempts.some(attempt=>attempt.level===21));
  assert.ok(exported.attempts.some(attempt=>attempt.level===20&&attempt.sourceSHA256===sourceSHA256));

  await page.goto(url+'?test=1');
  await ready();
  await page.goto(url+'?preview=21&test=1');
  await ready();
  const saved=await normalStorage();
  assert.equal((await state()).levelId,21);
  assert.deepEqual((await state()).records,[]);
  await page.locator('#hint-button').click();
  await page.reload();
  await ready();
  assert.equal((await state()).levelId,21);
  assert.deepEqual(await normalStorage(),saved);
  const preview=await page.evaluate(key=>JSON.parse(localStorage.getItem(key+':preview-21-v092')),PLAYTEST_KEY);
  assert.ok(preview.entries.some(attempt=>attempt.level===21&&attempt.counters.hintRequests===1));
  const revisedHash=Object.keys(config.revisedLevelSources)[0];
  await page.evaluate(({key,data})=>localStorage.setItem(key,JSON.stringify(data)),{key:saveKey,data:{...old.serialize(),sourceSHA256:revisedHash,levelIndex:21,placements:{A:{x:0,y:0,rotation:90}},moves:6,activeMs:3000,finished:false,completed:[...old.completed,21],records:[...old.records,{level:21,activeMs:1500}]}});
  // Open a fresh page so navigation cannot flush the previous preview session into the normal key.
  const migrated=await context.newPage();
  await migrated.goto(url+'?test=1');
  await migrated.waitForSelector('[data-ready="true"]',{timeout:90000});
  const upgraded=await migrated.evaluate(()=>window.__CAT_TEST__.snapshot());
  assert.equal(upgraded.levelId,22);assert.deepEqual(upgraded.placements,{});
  assert.equal(upgraded.completed.length,21);assert.equal(upgraded.records.length,21);
  await migrated.locator('#settings-button').click();
  const migratedDownload=migrated.waitForEvent('download');
  await migrated.locator('#export-records').click();
  assert.equal(JSON.parse(fs.readFileSync(await (await migratedDownload).path())).records.length,21);
  const report={passed:true,version:config.appVersion,checks:['V0.8 第20关终章存档可直接进入第21关并保留布局和记录','浏览器实际下载包含旧记录与第21关新尝试','第21关试玩刷新可续玩，正常游戏的两个存储键逐字节保持一致','V0.9.0 第22关旧局重置，21条通关记录仍可导出']};
  fs.writeFileSync(new URL('../artifacts/V'+config.appVersion+'-扩关存档与隔离试玩.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
}finally{await browser.close();}
