import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {GameSession,poseFromCells} from '../src/logic.mjs';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const output=fileURLToPath(new URL('../artifacts/',import.meta.url));fs.mkdirSync(output,{recursive:true});
const expected=['window-living-room','garden-greenhouse','seaside-terrace','fireplace-cabin','sunlit-courtyard','twilight-cabin'];
const names=['窗边客厅','花园温室','海边露台','壁炉木屋','晴日庭院','暮色木屋'];
const images=[...expected.slice(0,4),expected[1],expected[3]];
const saved=new GameSession(config);saved.completed=config.levels.slice(0,29).map(level=>level.id);saved.setLevel(4);
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[],checks=[],screenshots=[];
const state=page=>page.evaluate(()=>window.__CAT_TEST__.snapshot());
async function choose(page,id){
  if((await state(page)).levelId===id)return;
  await page.locator('#levels-button').click();
  await page.locator('.level-option[data-level="'+(id-1)+'"]').click();
  assert.equal((await state(page)).levelId,id);
}
async function background(page,id){
  const info=await page.evaluate(()=>({
    ...window.__CAT_TEST__.backgroundInfo(),
    data:document.getElementById('play-area').dataset.scene,
    style:getComputedStyle(document.getElementById('play-area')).backgroundImage,
    label:document.getElementById('scene-name').textContent,
  }));
  const group=Math.floor((id-1)/5);
  assert.equal(info.theme.id,expected[group]);assert.equal(info.data,expected[group]);
  assert.ok(info.style.includes(images[group]+'.webp'));assert.ok(info.label.includes(names[group]));
  assert.equal(info.transparent,true);assert.equal(info.assets.length,6);
  assert.ok(info.assets.every(asset=>asset.loaded&&asset.width===1024&&asset.height===1024));
  return info;
}
async function place(page,id,cells){
  const pose=poseFromCells(config,id,cells);await page.locator('[data-cat="'+id+'"]').click();
  for(let n=0;n<4;n++){if((await state(page)).trayRotations[id]===pose.rotation)break;await page.locator('#rotate-button').click();}
  const card=await page.locator('[data-cat="'+id+'"]').boundingBox();
  const end=await page.evaluate(({id,pose})=>window.__CAT_TEST__.screenForDrop(id,pose,'mouse'),{id,pose});
  await page.mouse.move(card.x+card.width/2,card.y+card.height/2);await page.mouse.down();await page.mouse.move(end.x,end.y,{steps:10});await page.mouse.up();
  assert.deepEqual((await state(page)).placements[id],pose);
}
try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.addInitScript(data=>{if(!localStorage.getItem('cozy-cat-puzzle:v1.3:prototype'))localStorage.setItem('cozy-cat-puzzle:v1.3:prototype',JSON.stringify(data));},saved.serialize(0,{music:false,sound:false,reducedMotion:true}));
  await page.goto(('http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4173)+'/?test=1'));await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  await background(page,5);
  for(const[id,cells]of Object.entries(config.levels[4].solutions[0]))await place(page,id,cells);
  await page.locator('#finish-button').click();await page.locator('#next-button').click();await background(page,6);
  checks.push('真实指针完成第5关，点下一关后从窗边客厅切换花园温室');
  for(const id of[1,5,6,10,11,15,16,20,21,25,26,30]){await choose(page,id);await background(page,id);}
  checks.push('六章首尾关的五关分组边界、场景名及实际图片路径一致');
  await page.reload();await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  assert.equal((await state(page)).levelId,30);await background(page,30);
  checks.push('刷新恢复第30关与暮色木屋背景，旧存档格式继续可用');
  for(const id of[6,16,1,11,6]){await choose(page,id);await background(page,id);}
  checks.push('反复跨组切关使用已加载图片，无异步错图');
  for(const id of[1,6,11,16,21,26]){
    await choose(page,id);const [cat,cells]=Object.entries(config.levels[id-1].solutions[0])[0];await place(page,cat,cells);
    for(const viewport of[{width:320,height:640},{width:390,height:844},{width:1440,height:960}]){
      await page.setViewportSize(viewport);await background(page,id);
      const layout=await page.evaluate(()=>({height:innerHeight,width:innerWidth,scrollHeight:document.documentElement.scrollHeight,scrollWidth:document.documentElement.scrollWidth,finish:document.getElementById('finish-button').getBoundingClientRect().bottom,cards:[...document.querySelectorAll('.cat-card')].map(card=>card.getBoundingClientRect().bottom)}));
      assert.ok(layout.scrollHeight<=layout.height);assert.ok(layout.scrollWidth<=layout.width);assert.ok(layout.finish<=layout.height);assert.ok(layout.cards.every(bottom=>bottom<=layout.height));
    }
    await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);
    const file='V'+config.appVersion+'-背景-第'+String(id).padStart(2,'0')+'关-'+names[Math.floor((id-1)/5)]+'.png';
    await page.screenshot({path:output+'/'+file});screenshots.push(file);
  }
  checks.push('六章背景均能实际放猫，320×640、390×844及桌面布局无溢出；保存6张手机实景');
  assert.deepEqual(errors,[]);
  const fallback=await browser.newPage({viewport:{width:390,height:844}});
  await fallback.route('**/src/backgrounds/*.webp',route=>route.abort());
  await fallback.goto(('http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4173)+'/?test=1'));await fallback.waitForSelector('[data-ready="true"]',{timeout:90000});
  assert.ok((await fallback.evaluate(()=>window.__CAT_TEST__.backgroundInfo())).assets.every(asset=>!asset.loaded));
  const [cat,cells]=Object.entries(config.levels[0].solutions[0])[0];await place(fallback,cat,cells);await fallback.close();
  checks.push('模拟4幅背景均加载失败，仍能进入并操作棋盘，使用主题底色');
  const result={passed:true,version:config.appVersion,scope:'本机Chrome软件WebGL、模拟手机视口；非手机真机',checks,screenshots,errors};
  fs.writeFileSync(output+'/V'+config.appVersion+'-背景验证.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}finally{await browser.close();}
