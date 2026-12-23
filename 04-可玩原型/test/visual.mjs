import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {GameSession,poseFromCells} from '../src/logic.mjs';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const prefix='V'+config.appVersion;
const session=new GameSession(config);session.completed=config.levels.slice(0,19).map(l=>l.id);session.setLevel(19);
for(const[id,cells]of Object.entries(session.level.solutions[0]))session.place(id,poseFromCells(config,id,cells));
const saved=session.serialize(0,{sound:false,reducedMotion:true});
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(data=>localStorage.setItem('cozy-cat-puzzle:v1.3:prototype',JSON.stringify(data)),saved);
  await page.goto(('http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4175)+'/?test=1'));await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  await page.locator('[data-cat="A"]').click();await page.waitForTimeout(3800);
  assert.equal((await page.evaluate(()=>window.__CAT_TEST__.snapshot())).canFinish,true);
  for(const id of session.level.catIds){await page.locator('[data-cat="'+id+'"]').click();assert.equal(await page.locator('.cat-card.unmet').count(),0,'已满足全部需求时不应出现琥珀边框');}
  await page.locator('[data-cat="A"]').click();
  await page.screenshot({path:fileURLToPath(new URL('../artifacts/'+prefix+'-新版猫咪-游戏实景.png',import.meta.url))});
  const model=await page.evaluate(()=>window.__CAT_TEST__.modelInfo());
  for(const cat of model.cats){assert.equal(cat.breed,config.cats[cat.id].breed);assert.equal(cat.coat,config.cats[cat.id].appearance.coat);assert.equal(cat.fur,config.cats[cat.id].appearance.fur);}
  assert.notEqual(model.cats.find(c=>c.id==='B').coat,model.cats.find(c=>c.id==='G').coat);
  assert.notEqual(model.cats.find(c=>c.id==='C').fur,model.cats.find(c=>c.id==='H').fur);
  await page.setViewportSize({width:390,height:1100});await page.locator('#collection-button').click();
  await page.screenshot({path:fileURLToPath(new URL('../artifacts/'+prefix+'-新版猫咪-图鉴实景.png',import.meta.url))});
  assert.equal(await page.getByText('暹罗猫 · 4格',{exact:true}).count(),1);assert.equal(await page.getByText('波斯猫 · 4格',{exact:true}).count(),1);
  assert.equal(await page.locator('.collection-card').count(),Object.keys(config.cats).length);assert.equal(await page.locator('.undiscovered').count(),3);assert.deepEqual(errors,[]);
  await page.locator('#modal-close').click();
  const checkedLevels=[];
  for(const index of[0,2]){
    await page.setViewportSize({width:390,height:844});await page.locator('#levels-button').click();await page.locator('.level-option[data-level="'+index+'"]').click();
    const info=await page.evaluate(()=>window.__CAT_TEST__.modelInfo()),groups=new Map();
    for(const cat of info.cats){const shape=config.cats[cat.id].shape;if(!groups.has(shape))groups.set(shape,new Set());assert.equal(groups.get(shape).has(cat.breed),false);groups.get(shape).add(cat.breed);}
    checkedLevels.push(index+1);await page.screenshot({path:fileURLToPath(new URL('../artifacts/'+prefix+'-第'+(index+1)+'关-不同品种.png',import.meta.url))});
  }
  assert.deepEqual(errors,[]);
  const result={passed:true,version:config.appVersion,scope:'第1、3、20关3D外观与图鉴检查；完整30关规则解集另由npm test验证',checkedLevels:[...checkedLevels,20],model,errors};
  fs.writeFileSync(new URL('../artifacts/'+prefix+'-美术检查.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
