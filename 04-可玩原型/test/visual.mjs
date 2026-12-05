import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {GameSession,poseFromCells} from '../src/logic.mjs';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const session=new GameSession(config);session.completed=config.levels.slice(0,19).map(l=>l.id);session.setLevel(19);
for(const[id,cells]of Object.entries(session.level.solutions[0]))session.place(id,poseFromCells(config,id,cells));
const saved=session.serialize(0,{sound:false,reducedMotion:true});
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(data=>localStorage.setItem('cozy-cat-puzzle:v1.3:prototype',JSON.stringify(data)),saved);
  await page.goto('http://127.0.0.1:4173/?test=1');await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  await page.locator('[data-cat="A"]').click();await page.waitForTimeout(3800);
  assert.equal((await page.evaluate(()=>window.__CAT_TEST__.snapshot())).canFinish,true);
  for(const id of session.level.catIds){await page.locator('[data-cat="'+id+'"]').click();assert.equal(await page.locator('.cat-card.unmet').count(),0,'已满足全部需求时不应出现琥珀边框');}
  await page.locator('[data-cat="A"]').click();
  await page.screenshot({path:fileURLToPath(new URL('../artifacts/V0.2-新版猫咪-游戏实景.png',import.meta.url))});
  const model=await page.evaluate(()=>window.__CAT_TEST__.modelInfo());
  await page.setViewportSize({width:390,height:1100});await page.locator('#collection-button').click();
  await page.screenshot({path:fileURLToPath(new URL('../artifacts/V0.2-新版猫咪-图鉴实景.png',import.meta.url))});
  assert.equal(await page.locator('.collection-card').count(),8);assert.equal(await page.locator('.undiscovered').count(),0);assert.deepEqual(errors,[]);
  const result={passed:true,scope:'以可复现的第20关存档夹具检查最终3D美术和图鉴；操作通关另见浏览器验证.json',model,errors};
  fs.writeFileSync(new URL('../artifacts/V0.2-美术检查.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
