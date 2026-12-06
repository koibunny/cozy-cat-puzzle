import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const checks=[];
try{
  for(const feature of['importmap','structuredClone','PointerEvent','module-load']){
    const context=await browser.newContext({viewport:{width:390,height:844}});
    if(feature==='module-load')await context.route('**/src/app.mjs',route=>route.abort());
    else await context.addInitScript(feature=>{
      if(feature==='importmap')HTMLScriptElement.supports=()=>false;
      else Object.defineProperty(window,feature,{configurable:true,value:undefined});
    },feature);
    const page=await context.newPage();await page.goto('http://127.0.0.1:4173/');
    await page.locator('#startup-retry').waitFor();
    assert.equal(await page.locator('#play-area').getAttribute('data-startup'),feature==='module-load'?'load-failed':'unsupported');
    assert.equal(await page.locator('#startup-retry').isEnabled(),true);assert.equal(await page.locator('#settings-button').isDisabled(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight),true);
    assert.equal(await page.evaluate(()=>typeof window.__CAT_TEST__),'undefined');checks.push(feature);
    if(feature==='structuredClone')await page.screenshot({path:fileURLToPath(new URL('../artifacts/V'+config.appVersion+'-旧浏览器提示.png',import.meta.url))});
    await context.close();
  }
  const report={passed:true,version:config.appVersion,scope:'缺少浏览器能力或模块加载失败时给出可操作提示，不停留在无期限加载',checks};
  fs.writeFileSync(new URL('../artifacts/V'+config.appVersion+'-启动兼容检查.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await browser.close();}
