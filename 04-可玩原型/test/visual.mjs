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
  await page.goto('http://127.0.0.1:4173/?test=1');await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  await page.locator('[data-cat="A"]').click();await page.waitForTimeout(3800);
  assert.equal((await page.evaluate(()=>window.__CAT_TEST__.snapshot())).canFinish,true);
  for(const id of session.level.catIds){await page.locator('[data-cat="'+id+'"]').click();assert.equal(await page.locator('.cat-card.unmet').count(),0,'已满足全部需求时不应出现琥珀边框');}
  await page.locator('[data-cat="A"]').click();
  await page.waitForFunction(()=>window.__CAT_TEST__.motionInfo().every(cat=>!cat.reaction));
  await page.screenshot({path:fileURLToPath(new URL('../artifacts/'+prefix+'-绘本猫咪-游戏实景.png',import.meta.url))});
  const model=await page.evaluate(()=>window.__CAT_TEST__.modelInfo());
  assert.equal(model.catArt,'illustrated-2d');
  for(const cat of model.cats){assert.equal(cat.breed,config.cats[cat.id].breed);assert.equal(cat.coat,config.cats[cat.id].appearance.coat);assert.equal(cat.fur,config.cats[cat.id].appearance.fur);}
  assert.notEqual(model.cats.find(c=>c.id==='B').coat,model.cats.find(c=>c.id==='G').coat);
  assert.notEqual(model.cats.find(c=>c.id==='C').fur,model.cats.find(c=>c.id==='H').fur);
  await page.setViewportSize({width:390,height:1100});await page.locator('#collection-button').click();
  const portraits=await page.locator('.collection-card img').evaluateAll(async images=>{
    await Promise.all(images.map(image=>image.decode()));
    return images.map(image=>image.src);
  });
  assert.equal(new Set(portraits).size,8);
  await page.screenshot({path:fileURLToPath(new URL('../artifacts/'+prefix+'-绘本猫咪-图鉴实景.png',import.meta.url))});
  assert.equal(await page.getByText('暹罗猫 · 4格',{exact:true}).count(),1);assert.equal(await page.getByText('波斯猫 · 4格',{exact:true}).count(),1);
  assert.equal(await page.locator('.collection-card').count(),8);assert.equal(await page.locator('.undiscovered').count(),0);assert.deepEqual(errors,[]);
  await page.locator('#modal-close').click();
  await page.locator('#finish-button').click();await page.locator('#stay-button').click();
  await page.waitForFunction(()=>window.__CAT_TEST__.motionInfo().every(cat=>cat.face==='sleep'));
  for(const viewport of [{width:390,height:844},{width:360,height:740},{width:320,height:640}]){
    await page.setViewportSize(viewport);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const oneLine=await page.locator('#selected-description').evaluate(el=>el.offsetHeight<=Math.ceil(parseFloat(getComputedStyle(el).lineHeight)));
    assert.ok(oneLine,'收工提示应保持单行 '+viewport.width);
    await page.screenshot({path:fileURLToPath(new URL('../artifacts/'+prefix+'-七猫-'+viewport.width+'x'+viewport.height+'.png',import.meta.url))});
  }
  const checkedLevels=[];
  for(const index of[0,2]){
    await page.setViewportSize({width:390,height:844});await page.locator('#levels-button').click();await page.locator('.level-option[data-level="'+index+'"]').click();
    const info=await page.evaluate(()=>window.__CAT_TEST__.modelInfo()),groups=new Map();
    for(const cat of info.cats){const shape=config.cats[cat.id].shape;if(!groups.has(shape))groups.set(shape,new Set());assert.equal(groups.get(shape).has(cat.breed),false);groups.get(shape).add(cat.breed);}
    checkedLevels.push(index+1);await page.screenshot({path:fileURLToPath(new URL('../artifacts/'+prefix+'-第'+(index+1)+'关-不同品种.png',import.meta.url))});
  }
  assert.deepEqual(errors,[]);
  const result={passed:true,version:config.appVersion,scope:'第1、3、20关2D角色外观与完整图鉴检查',checkedLevels:[...checkedLevels,20],model,errors};
  fs.writeFileSync(new URL('../artifacts/'+prefix+'-绘本猫咪-美术检查.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
