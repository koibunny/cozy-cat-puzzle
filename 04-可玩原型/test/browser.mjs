import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {poseFromCells} from '../src/logic.mjs';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const prefix='V'+config.appVersion;
const output=fileURLToPath(new URL('../artifacts/',import.meta.url));fs.mkdirSync(output,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[],checks=[];
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const state=p=>p.evaluate(()=>window.__CAT_TEST__.snapshot());
const wait=p=>p.waitForSelector('[data-ready="true"]',{timeout:90000});
async function chooseRotation(p,id,rotation){
  await p.locator('[data-cat="'+id+'"]').click();
  for(let i=0;i<4;i++){const s=await state(p),current=s.placements[id]?.rotation??s.trayRotations[id];if(current===rotation)return;await p.locator('#rotate-button').click();}
  throw Error('无法旋转到目标朝向');
}
async function place(p,id,cells,type='mouse'){
  const pose=poseFromCells(config,id,cells);await chooseRotation(p,id,pose.rotation);
  const card=await p.locator('[data-cat="'+id+'"]').boundingBox(),start={x:card.x+card.width/2,y:card.y+card.height/2};
  const end=await p.evaluate(({id,pose,type})=>window.__CAT_TEST__.screenForDrop(id,pose,type),{id,pose,type});
  if(type==='touch'){
    const cdp=await context.newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start.x,y:start.y,id:1}]});
    for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+(end.x-start.x)*i/5,y:start.y+(end.y-start.y)*i/5,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
  }else{
    await p.mouse.move(start.x,start.y);await p.mouse.down();await p.mouse.move(end.x,end.y,{steps:5});await p.mouse.up();
  }
  const s=await state(p);assert.deepEqual(s.placements[id],pose,'实际指针放置失败 '+id+': '+JSON.stringify(s.placements));return pose;
}
async function saveImage(p,name){await p.waitForTimeout(200);await p.screenshot({path:output+'/'+name});}
try{
  await page.goto(('http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4175)+'/?test=1'));await wait(page);
  assert.equal((await state(page)).levelId,1);assert.equal(await page.locator('.cat-card').count(),4);
  await page.locator('#levels-button').click();assert.equal(await page.locator('.level-option[data-level]').count(),config.levels.length);assert.equal(await page.locator('.level-option[data-level="1"]').isDisabled(),true);await page.locator('#modal-close').click();
  await page.locator('#help-button').click();assert.equal(await page.locator('.help-steps li').count(),4);await page.locator('#help-close').click();
  checks.push('30关菜单、逐关锁定、操作说明可访问');
  await saveImage(page,'01-初始界面.png');checks.push('手机390×844首屏、4猫14格与3D渲染');
  await chooseRotation(page,'C',0);
  const invalidEnd=await page.evaluate(()=>window.__CAT_TEST__.screenForDrop('C',{x:3,y:3,rotation:0},'mouse'));
  const card=await page.locator('[data-cat="C"]').boundingBox();
  await page.mouse.move(card.x+card.width/2,card.y+card.height/2);await page.mouse.down();await page.mouse.move(invalidEnd.x,invalidEnd.y,{steps:12});await page.mouse.up();
  assert.equal(Object.keys((await state(page)).placements).length,0);checks.push('越界松手返回待摆区');
  const solution=config.levels[0].solutions[0];
  await place(page,'G',solution.G,'touch');await place(page,'F',solution.F);
  checks.push('真实触摸拖放与90度旋转');
  const beforeCancel=(await state(page)).placements;
  const g=await page.locator('[data-cat="G"]').boundingBox();
  await page.mouse.move(g.x+g.width/2,g.y+g.height/2);await page.mouse.down();await page.mouse.move(190,340,{steps:10});await page.keyboard.press('Escape');await page.mouse.up();
  assert.deepEqual((await state(page)).placements,beforeCancel);checks.push('拖动取消不改稳定布局');
  const cancelTouch=await context.newCDPSession(page);
  await cancelTouch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:g.x+g.width/2,y:g.y+g.height/2,id:2}]});
  await cancelTouch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:190,y:340,id:2}]});
  await cancelTouch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await cancelTouch.detach();
  assert.deepEqual((await state(page)).placements,beforeCancel);checks.push('系统触摸取消恢复原布局');
  await page.reload();await wait(page);assert.deepEqual((await state(page)).placements,beforeCancel);checks.push('刷新恢复稳定存档');
  await place(page,'H',solution.C);await place(page,'C',solution.H);
  assert.equal(Object.keys((await state(page)).placements).length,4);assert.equal((await state(page)).canFinish,false);assert.equal(await page.locator('#finish-button').isDisabled(),true);
  await saveImage(page,'02-铺满但阳光未满足.png');checks.push('棋盘铺满但需求未满足时禁止收工');
  await page.locator('#undo-button').click();await page.locator('#undo-button').click();assert.equal(Object.keys((await state(page)).placements).length,2);checks.push('连续撤销恢复前两步');
  await page.locator('#hint-button').click();const hintBefore=(await state(page)).placements;await page.locator('#hint-button').click();assert.deepEqual((await state(page)).placements,hintBefore);checks.push('两阶段提示只展示，不代替玩家放置');
  await place(page,'C',solution.C);await place(page,'H',solution.H);
  assert.equal((await state(page)).canFinish,true);await saveImage(page,'03-第一关可收工.png');
  await page.locator('#hint-button').click();await page.locator('#hint-button').click();assert.equal((await state(page)).canFinish,true);checks.push('通关就绪后重复提示不会报错');
  await page.locator('#finish-button').click();await page.locator('#next-button').waitFor();
  assert.equal((await state(page)).records.length,1);await saveImage(page,'04-第一关结算.png');
  await page.locator('#next-button').click();assert.equal((await state(page)).levelId,2);
  for(const[id,cells]of Object.entries(config.levels[1].solutions[0]))await place(page,id,cells);
  assert.equal((await state(page)).canFinish,true);await saveImage(page,'05-第二关安静与阳光.png');await page.locator('#finish-button').click();await page.locator('#next-button').click();
  await place(page,'A',[[0,1],[1,1],[2,1],[3,1]]);
  await place(page,'B',[[3,0],[4,0],[4,1],[4,2]]);
  assert.equal((await state(page)).requirements.find(r=>r.id==='A').met,false);
  checks.push('几何合法但挨着吵闹猫时安静需求失败');
  await page.locator('#reset-button').click();await page.locator('#confirm-reset').click();
  for(const[id,cells]of Object.entries(config.levels[2].solutions[0]))await place(page,id,cells);
  assert.equal((await state(page)).canFinish,true);await saveImage(page,'06-第三关可收工.png');await page.locator('#finish-button').click();
  const finalState=await state(page);assert.deepEqual(finalState.completed,[1,2,3]);assert.equal(finalState.records.length,3);checks.push('3关均通过实际指针操作完成、结算与下一关');
  await page.locator('#stay-button').click();await page.reload();await wait(page);assert.equal((await state(page)).records.length,3);assert.equal(await page.locator('#finish-button').isDisabled(),true);checks.push('完成后刷新不重复结算');
  await page.locator('#levels-button').click();await page.locator('.level-option[data-level="3"]').click();
  for(let i=3;i<config.levels.length;i++){
    assert.equal((await state(page)).levelId,i+1);
    for(const[id,cells]of Object.entries(config.levels[i].solutions[0]))await place(page,id,cells,(i===4&&id==='E'||i>=20&&['I','J','K'].includes(id))?'touch':'mouse');
    assert.equal((await state(page)).canFinish,true,'第'+(i+1)+'关未就绪');
    assert.equal(await page.locator('.cat-card.unmet').count(),0);
    if(i>=4)assert.equal((await state(page)).requirements.find(r=>r.type==='buddy').met,true);
    if([4,12,19,20,25,29].includes(i))await saveImage(page,prefix+'-第'+String(i+1).padStart(2,'0')+'关-完成布局.png');
    await page.locator('#finish-button').click();assert.equal((await state(page)).records.length,i+1);assert.equal((await state(page)).records.at(-1).moves,config.levels[i].catIds.length);
    console.log('实际指针通关 '+(i+1)+'/'+config.levels.length);
    if(i<config.levels.length-1)await page.locator('#next-button').click();
  }
  assert.equal((await state(page)).completed.length,config.levels.length);assert.ok((await page.locator('#modal-title').textContent()).includes('每一屋'));
  await saveImage(page,prefix+'-30关通关结算.png');await page.locator('#stay-button').click();
  await page.reload();await wait(page);assert.equal((await state(page)).completed.length,config.levels.length);assert.equal((await state(page)).records.length,config.levels.length);
  await page.locator('#collection-button').click();assert.equal(await page.locator('.collection-card').count(),Object.keys(config.cats).length);assert.equal(await page.locator('.undiscovered').count(),0);
  await saveImage(page,prefix+'-十一只猫图鉴.png');await page.locator('#modal-close').click();
  checks.push('全部30关实际指针拖放、伙伴需求、连续结算、终章读档和11猫图鉴解锁');
  const completeState=await state(page);
  assert.ok(completeState.records.every(record=>record.moveRules===1&&record.moves<=record.moveLimit));
  await page.locator('#levels-button').click();
  assert.equal(await page.locator('.level-chapter').count(),6);
  await page.locator('.level-option[data-level="29"]').click();
  assert.equal((await state(page)).levelId,30);
  assert.deepEqual((await state(page)).placements,{});
  assert.equal((await state(page)).completed.length,30);
  await page.locator('#settings-button').click();
  await page.locator('#export-records').click();
  await page.locator('#modal-close').click();
  for(const viewport of[{width:360,height:740},{width:1440,height:960}]){
    const extraContext=await browser.newContext({viewport});const p=await extraContext.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(('http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4175)+'/?test=1'));await wait(p);
    const layout=await p.evaluate(()=>({height:innerHeight,scroll:document.documentElement.scrollHeight,buttonBottom:document.getElementById('finish-button').getBoundingClientRect().bottom}));
    assert.ok(layout.scroll<=layout.height);assert.ok(layout.buttonBottom<=layout.height);
    await saveImage(p,viewport.width===360?'07-手机360x740.png':'08-桌面预览.png');await extraContext.close();
  }
  for(const viewport of[{width:360,height:740},{width:390,height:844},{width:320,height:568}]){
    await page.setViewportSize(viewport);
    const layout=await page.evaluate(()=>({height:innerHeight,scroll:document.documentElement.scrollHeight,buttonBottom:document.getElementById('finish-button').getBoundingClientRect().bottom,cards:[...document.querySelectorAll('.cat-card')].map(e=>e.getBoundingClientRect().toJSON())}));
    assert.ok(layout.scroll<=layout.height);assert.ok(layout.buttonBottom<=layout.height);assert.equal(layout.cards.length,config.levels.at(-1).catIds.length);assert.ok(layout.cards.every(r=>r.y+r.height<=layout.height));
    await saveImage(page,prefix+'-七猫-'+viewport.width+'x'+viewport.height+'.png');
    await page.locator('#levels-button').click();await page.locator('.level-option[data-level="29"]').scrollIntoViewIfNeeded();assert.equal(await page.locator('.level-option[data-level="29"]').isEnabled(),true);await page.locator('#modal-close').click();
  }
  checks.push('多猫双行待摆区、30关滚动菜单在320×568、360×740、390×844可见');
  checks.push('360×740与1440×960布局不溢出且操作栏可见');assert.deepEqual(errors,[]);
  const result={date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),version:config.appVersion,scope:'本机Chrome软件WebGL与模拟触屏；非手机真机',checks,errors,completed:completeState.completed,model:await page.evaluate(()=>window.__CAT_TEST__.modelInfo())};
  fs.writeFileSync(output+'/浏览器验证.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
}catch(error){
  console.error(error);await page.screenshot({path:output+'/失败现场.png'}).catch(()=>{});console.log(JSON.stringify({state:await state(page).catch(()=>null),errors},null,2));process.exitCode=1;
}finally{await browser.close();}

