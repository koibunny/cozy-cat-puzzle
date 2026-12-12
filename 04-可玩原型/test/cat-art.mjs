import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--no-sandbox']});
const output=name=>fileURLToPath(new URL('../artifacts/'+name+'.png',import.meta.url));
try{
  const page=await browser.newPage({viewport:{width:1240,height:740}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4173/?test=1');
  await page.waitForSelector('[data-ready="true"]');
  await page.locator('#settings-button').click();
  const results=await page.evaluate(async()=>{
    const {IllustratedCats,preloadCatArt,spritePose}=await import('/src/illustrated-cats.mjs');
    const {orientedShape}=await import('/src/logic.mjs');
    const config=await fetch('/data/levels.json').then(r=>r.json());
    const art=new IllustratedCats(config,await preloadCatArt());
    const host=document.createElement('div');
    host.style='position:fixed;inset:0;z-index:100;background:#f6eddf;padding:32px 34px;display:grid;grid-template-columns:repeat(4,1fr);gap:16px';
    document.body.append(host);
    const tests=[];
    for(const id of Object.keys(config.cats).sort()){
      const card=document.createElement('div'),cat=config.cats[id];
      card.style='border-radius:24px;background:#fffaf0;border:1px solid #e8d8bf;overflow:hidden;text-align:center;color:#61422e';
      const canvas=document.createElement('canvas');canvas.width=560;canvas.height=456;
      canvas.style='display:block;width:100%;height:227px;background:radial-gradient(ellipse at 50% 45%,#fff9eb,#f2e3cc)';
      card.append(canvas);
      const label=document.createElement('div');
      label.style='font: bold 20px/33px "Microsoft YaHei";padding-top:9px';
      label.textContent=cat.name;card.append(label);
      const breed=document.createElement('div');
      breed.style='font:14px/23px "Microsoft YaHei";color:#987654';
      breed.textContent=cat.breed+' · '+config.shapes[cat.shape].length+' 格';card.append(breed);
      host.append(card);
      const p=art.painting(id),size=96,probe=document.createElement('canvas');
      for(const rotation of [0,90,180,270]){
        const cells=orientedShape(p.cells,rotation),{width,height}=spritePose(p,rotation);
        probe.width=Math.round((width+.12)*size);probe.height=Math.round((height+.14)*size);
        art.drawThumbnail(probe,id,rotation);
        const data=probe.getContext('2d').getImageData(0,0,probe.width,probe.height).data;
        const misses=[];
        for(let y=0;y<height;y++)for(let x=0;x<width;x++){
          const occupied=cells.some(([u,v])=>x===u&&y===v);
          const offset=(Math.round((y+.57)*size)*probe.width+Math.round((x+.56)*size))*4;
          if((data[offset+3]>128)!==occupied)misses.push([x,y]);
        }
        tests.push({id,rotation,misses});
      }
      art.drawThumbnail(canvas,id,0);
    }
    return tests;
  });
  await page.screenshot({path:output('绘本猫咪-八只猫新版全身')});
  assert.deepEqual(errors,[]);
  assert.equal(results.length,32);
  assert.deepEqual(results.filter(r=>r.misses.length),[]);
  console.log('8 只猫 × 4 个方向，图像与占格中心吻合。');
}finally{await browser.close();}
