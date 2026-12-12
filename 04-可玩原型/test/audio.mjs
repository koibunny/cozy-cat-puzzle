import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox','--mute-audio']});
const errors=[],checks=[];const live=process.env.CAT_PUBLIC_URL;
const status=page=>page.evaluate(()=>window.__CAT_TEST__.audioStatus());
const playing=page=>page.waitForFunction(()=>{const a=window.__CAT_TEST__.audioStatus();return a.playing&&a.musicRms>0.00001;},{},{timeout:20000});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(new URL('?test=1',live??'http://127.0.0.1:4173/').href);await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  assert.equal((await status(page)).unlocked,false);assert.equal((await status(page)).sourceStarts,0);checks.push('首次交互前不播放');
  await page.locator('#settings-button').click();await playing(page);let audio=await status(page);
  assert.ok(Math.abs(audio.loopSeconds-58)<.05);assert.equal(audio.sourceStarts,1);checks.push('真实音频解码、播放并测得非零声波');
  await page.locator('#sound-toggle').click();assert.equal((await status(page)).effectsEnabled,false);await playing(page);checks.push('关闭操作音效不关闭背景音乐');
  await page.locator('#music-toggle').click();await page.waitForTimeout(180);
  assert.equal((await status(page)).musicEnabled,false);assert.ok((await status(page)).musicRms<0.00001);assert.equal(await page.locator('#music-button').getAttribute('aria-pressed'),'false');
  checks.push('设置开关静音，并同步主界面状态');
  await page.locator('#sound-toggle').click();await page.locator('#modal-close').click();
  const before=(await status(page)).effectCount;await page.locator('[data-cat="F"]').click();
  await page.waitForFunction(count=>window.__CAT_TEST__.audioStatus().effectCount>count,before);
  assert.equal((await status(page)).effectCount,before+1);assert.equal((await status(page)).musicEnabled,false);checks.push('关闭背景音乐后操作音效仍独立生效');
  await page.locator('#music-button').click();await playing(page);assert.equal((await status(page)).sourceStarts,1);
  for(let n=0;n<4;n++)await page.locator('#music-button').click();await playing(page);assert.equal((await status(page)).sourceStarts,1);checks.push('快捷切换无重复音轨');
  await page.locator('#settings-button').click();await page.locator('#music-volume').focus();await page.keyboard.press('Home');
  for(let n=0;n<5;n++)await page.keyboard.press('ArrowRight');
  assert.equal((await status(page)).volume,.25);assert.equal(await page.locator('#music-volume-value').textContent(),'25%');
  await page.locator('#music-toggle').click();await page.reload();await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  assert.equal((await status(page)).musicEnabled,false);assert.equal((await status(page)).volume,.25);assert.equal((await status(page)).sourceStarts,0);checks.push('刷新保留开关和音量');
  await page.locator('#music-button').click();await playing(page);
  await page.evaluate(()=>window.catPuzzleLifecycle(false));await page.waitForFunction(()=>window.__CAT_TEST__.audioStatus().contextState==='suspended');
  assert.equal((await status(page)).playing,false);await page.evaluate(()=>window.catPuzzleLifecycle(true));await playing(page);assert.equal((await status(page)).sourceStarts,1);checks.push('原生后台暂停与返回恢复');
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await page.waitForFunction(()=>window.__CAT_TEST__.audioStatus().contextState==='suspended');
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await playing(page);checks.push('网页失焦与焦点事件暂停和恢复音频');
  for(const width of[320,360,390]){
    await page.setViewportSize({width,height:640});
    const layout=await page.evaluate(()=>{const r=id=>document.getElementById(id).getBoundingClientRect();return{title:r('settings-button').left,music:r('music-button').right,brand:document.querySelector('.brand').getBoundingClientRect().right,buttonLeft:r('music-button').left,overflow:document.documentElement.scrollWidth>innerWidth};});
    assert.equal(layout.overflow,false);assert.ok(layout.brand<=layout.buttonLeft);assert.ok(layout.music<=layout.title);
  }
  await page.setViewportSize({width:390,height:844});await page.locator('#settings-button').click();
  await page.screenshot({path:fileURLToPath(new URL('../artifacts/V'+config.appVersion+'-音乐设置.png',import.meta.url))});checks.push('320、360、390像素主界面按钮无重叠');
  await page.locator('#modal-close').click();
  if(!live){
    await page.waitForFunction(()=>{const a=window.__CAT_TEST__.audioStatus();return a.elapsed>a.loopSeconds+.4&&a.musicRms>0.00001;},{},{timeout:70000});
    assert.equal((await status(page)).sourceStarts,1);checks.push('实际跨越完整乐段后继续循环播放');
  }
  assert.deepEqual(errors,[]);
  const report={passed:true,version:config.appVersion,scope:live?'已发布网页音乐与控制检查':'本机Chrome实际音频解码及Web Audio信号检查；不代表实体手机扬声器',url:live??'http://127.0.0.1:4173/',checks,audio:await status(page),errors};
  fs.writeFileSync(new URL('../artifacts/V'+config.appVersion+(live?'-在线音乐验证.json':'-背景音乐验证.json'),import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{await browser.close();}
