import {chromium} from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {GameSession,poseFromCells} from '../src/logic.mjs';
const config=JSON.parse(fs.readFileSync(new URL('../data/levels.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const errors=[],picked=new Set();
async function open(session){
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await context.addInitScript(saved=>localStorage.setItem('cozy-cat-puzzle:v1.3:prototype',JSON.stringify(saved)),session.serialize(0,{sound:false,reducedMotion:true}));
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(('http://127.0.0.1:'+(process.env.CAT_PUZZLE_PORT||4173)+'/?test=1'));await page.waitForSelector('[data-ready="true"]',{timeout:90000});
  await page.waitForTimeout(300);return{context,page};
}
async function touchCell(page,cell){const point=await page.evaluate(([x,y])=>window.__CAT_TEST__.screenForCell(x,y),cell);await page.touchscreen.tap(point.x,point.y);return page.evaluate(()=>window.__CAT_TEST__.snapshot());}
try{
  const partial=new GameSession(config),cells=partial.level.solutions[0].G;
  partial.place('G',poseFromCells(config,'G',cells));
  const occupied=new Set(cells.map(c=>c.join(',')));
  const empty=partial.level.availableCells.find(([x,y])=>!occupied.has(x+','+y)&&cells.some(([cx,cy])=>Math.abs(x-cx)+Math.abs(y-cy)===1));
  assert.ok(empty);const first=await open(partial);
  assert.equal((await touchCell(first.page,empty)).selected,null,'空格不能因邻猫毛发或胡须而被当成猫');await first.context.close();
  for(const index of[0,2,19,29]){
    const session=new GameSession(config);session.completed=config.levels.slice(0,index).map(level=>level.id);session.setLevel(index);
    for(const[id,shapeCells]of Object.entries(session.level.solutions[0]))session.place(id,poseFromCells(config,id,shapeCells));
    const {page,context}=await open(session);
    for(const[id,shapeCells]of Object.entries(session.level.solutions[0])){
      const state=await touchCell(page,shapeCells[0]);assert.equal(state.selected,id,'第'+(index+1)+'关点选猫咪错误：'+id);picked.add(id);
      assert.deepEqual(state.placements,session.placements,'单击选猫不应改变布局');
    }
    await context.close();
  }
  assert.equal(picked.size,Object.keys(config.cats).length);assert.deepEqual(errors,[]);
  const report={passed:true,version:config.appVersion,scope:'实际模拟触屏点选3D模型；第1、3、20、30关；装饰毛发与胡须不占用触摸范围',checkedCats:[...picked].sort(),checkedLevels:[1,3,20,30],adjacentEmptyCellStaysUnselected:true,errors};
  fs.writeFileSync(new URL('../artifacts/V'+config.appVersion+'-猫咪点选检查.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await browser.close();}
