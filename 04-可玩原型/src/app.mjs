import {GameSession,orientedShape,poseCells} from './logic.mjs';
import {CatScene} from './scene.mjs';
import {preloadCatArt} from './illustrated-cats.mjs';
import {GameAudio} from './audio.mjs';
import {PlaytestLog,PLAYTEST_KEY,RATINGS} from './playtest.mjs';
import {backgroundForLevel,preloadBackgrounds} from './backgrounds.mjs';
const paths={
  paw:'M8 14c-1-3 1-5 4-5s5 2 4 5c4 1 4 5 0 5-2 0-2-1-4-1s-2 1-4 1c-4 0-4-4 0-5ZM5 9c-2 0-3-4-1-5 2-1 4 4 1 5Zm5-3c-3 0-3-5-1-5 3 0 4 5 1 5Zm5 0c-3 0-2-5 0-5 3 0 3 5 0 5Zm4 3c-3 0-1-6 1-5 3 1 1 5-1 5Z',
  grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  settings:'m10 3-1 3-3 1-2-1-2 4 2 2v3l-2 1 2 4 3-1 3 1 1 2h4l1-3 3-1 2 1 2-4-2-2v-3l2-1-2-4-3 1-3-1-1-2h-4Zm6 9a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  cat:'m4 10 1-7 5 4h4l5-4 1 7v5c0 6-16 6-16 0v-5Zm4 3h.01M16 13h.01m-6 3 2 1 2-1',
  sun:'M12 3v1m0 16v1M3 12h1m16 0h1M5.6 5.6l.7.7m11.4 11.4.7.7M5.6 18.4l.7-.7M17.7 6.3l.7-.7M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z',
  rotate:'M20 8a8 8 0 1 0 0 8m0-8V3m0 5h-5',
  return:'m9 6-6 6 6 6M3 12h12a5 5 0 0 0 0-10',
  undo:'m9 4-6 6 6 6M3 10h11a6 6 0 0 1 0 12',
  bulb:'M8 16c0-3-3-3-3-7a7 7 0 0 1 14 0c0 4-3 4-3 7M8 17h8m-7 3h6m-5 2h4',
  reset:'M20 10a8 8 0 0 0-14-5L3 8m0-5v5h5m-4 6a8 8 0 0 0 14 5l3-3m0 5v-5h-5',
  check:'m5 12 5 5L20 6',
  close:'m6 6 12 12M18 6 6 18',
  quiet:'M5 9H2v6h3l5 4V5L5 9Zm10 0 6 6m0-6-6 6',
  heart:'M12 20 3 11C-2 4 8 0 12 7c4-7 14-3 9 4l-9 9Z',
  sound:'M5 9H2v6h3l5 4V5L5 9Zm10-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  music:'M9 18V5l11-2v13M9 9l11-2M9 18c0 3-6 4-6 1s6-4 6-1Zm11-2c0 3-6 4-6 1s6-4 6-1Z',
  musicOff:'M9 18V5l11-2v10M9 18c0 3-6 4-6 1s6-4 6-1ZM3 3l18 18',
};
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[name]??paths.paw)+'"/></svg>';
const $=id=>document.getElementById(id);
const icons=root=>(root??document).querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
icons();
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const STORAGE='cozy-cat-puzzle:v1.3:prototype';
function playClock(){return window.CatPuzzleAndroid?.foregroundMillis?.()??performance.now();}
let config,game,scene,audio,playtest,selected=null,pending=null,drag=null,hint=null,hintStage=0,activeMs=0,lastFrame=playClock(),modalOpen=false,toastTimer;
let appPaused=false;
let windowFocused=document.hasFocus();
let backgroundAssets=[];
let activeTrayPortrait=null;
let settings={sound:true,music:true,musicVolume:.35,reducedMotion:window.matchMedia('(prefers-reduced-motion: reduce)').matches};
function preferenceText(id){
  const cat=config.cats[id];
  return cat.preference==='sun'?'想晒太阳 · 至少'+Math.ceil(config.shapes[cat.shape].length/2)+'格':cat.preference==='quiet'?'想安静 · 别挨着喇叭':cat.preference==='buddy'?'想挨着'+config.cats[cat.partner].name:cat.tags.includes('noisy')?'有点吵闹 · 会打扰面条':'不挑位置，刚好放下就舒服';
}
function toast(message,error=false,duration=2300){
  const el=$('board-message');el.textContent=message;el.classList.toggle('toast-error',error);el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),duration);
}
function sound(kind){audio?.playEffect(kind);}
function renderMusicButton(){
  const button=$('music-button');button.innerHTML=icon(settings.music?'music':'musicOff');
  button.classList.toggle('is-on',settings.music);button.setAttribute('aria-pressed',String(settings.music));
  button.setAttribute('aria-label',settings.music?'关闭背景音乐':'开启背景音乐');button.title=settings.music?'关闭背景音乐':'开启背景音乐';
}
function toggleMusic(){settings.music=!settings.music;audio.sync();renderMusicButton();save();}
function syncAudioLifecycle(){audio?.setPaused(appPaused||document.hidden||(!window.CatPuzzleAndroid&&!windowFocused));}
function advanceTime(){
  const clock=playClock(),delta=Math.max(0,clock-lastFrame);lastFrame=clock;
  if(game&&!game.finished&&!document.hidden&&!appPaused&&!modalOpen&&(window.CatPuzzleAndroid||windowFocused)){activeMs+=delta;playtest?.tick(delta);}
}
function save(){
  advanceTime();
  try{localStorage.setItem(STORAGE,JSON.stringify({...game.serialize(activeMs,settings),playtestAttemptId:playtest?.active?.id??null}));}catch{}
  try{if(playtest)localStorage.setItem(PLAYTEST_KEY,JSON.stringify(playtest.state()));}catch{}
}
function exportPlaytest(){advanceTime();return playtest.export(game.records,window.CatPuzzleAndroid?'android':'web');}
function displayPlacements(){if(!drag)return game.placements;return Object.fromEntries(Object.entries(game.placements).filter(([id])=>id!==drag.id));}
function refresh(){
  renderMusicButton();
  const level=game.level,placements=displayPlacements(),requirements=game.requirements(placements),met=requirements.filter(r=>r.met).length;
  const background=backgroundForLevel(level.id),area=$('play-area');
  if(area.dataset.scene!==background.id){
    area.dataset.scene=background.id;area.style.backgroundImage='url("'+background.image+'")';area.style.backgroundColor=background.color;
    area.setAttribute('aria-label',background.name+' · 午睡拼图棋盘');
    $('scene-name').textContent=background.name+' · '+background.first+'–'+background.last+'关';
    $('scene-message').textContent=background.message;
  }
  $('level-name').textContent=level.title;$('level-chip').innerHTML='第 '+String(level.id).padStart(2,'0')+' 关<span> / '+config.levels.length+'</span>';
  $('app').classList.toggle('many-cats',level.catIds.length>4);
  $('collection-count').textContent=game.discovered.length+'/8';
  $('cell-count').textContent=level.availableCells.length;$('placed-count').textContent=Object.keys(placements).length+'/'+level.catIds.length;
  $('play-area').classList.toggle('has-cats',Object.keys(placements).length>0);
  $('need-count').textContent=met+'/'+requirements.length;$('needs-button').classList.toggle('all-met',met===requirements.length);
  const waiting=level.catIds.length-Object.keys(placements).length;
  $('tray-title').textContent=waiting?'等一个好位置':'午睡名单';
  $('waiting-count').textContent=waiting?waiting+' 只在等位置':game.finished?'都睡着啦':met===requirements.length?'全部入位，可以收工啦':'还有 '+(requirements.length-met)+' 个小要求';
  $('undo-button').disabled=!game.history.length||Boolean(drag)||game.finished;
  $('finish-button').disabled=!game.canFinish||Boolean(drag)||game.finished;
  $('rotate-button').disabled=!selected||game.finished;$('return-button').disabled=!selected||!game.placements[selected]||Boolean(drag)||game.finished;
  if(selected){
    const cat=config.cats[selected];
    $('selected-name').textContent=cat.name;
    const requirement=requirements.find(r=>r.id===selected);
    $('selected-description').textContent=cat.breed+' · '+(requirement?.met?'小要求已满足 ✓':preferenceText(selected));
    renderSelectionFace();$('selected-portrait').hidden=false;
  }else{
    $('selected-name').textContent=game.finished?'这一屋，都睡着啦':'先选一只小猫';
    $('selected-description').textContent=game.finished?'可换关或点「重来」再玩':'拖进软垫，也可以选猫后点格子';
    $('selected-portrait').hidden=true;
  }
  renderTray();scene.resting=game.finished;scene.reducedMotion=settings.reducedMotion;scene.sync(game.placements,selected,drag);
}
function renderTray(){
  const tray=$('cat-tray');
  if(tray.dataset.level!==String(game.level.id)){
    tray.innerHTML=game.level.catIds.map(id=>'<button class="cat-card" data-cat="'+id+'" aria-label="'+escape(config.cats[id].name)+'"><span class="cat-picture"><canvas width="300" height="200" aria-hidden="true" hidden></canvas><img draggable="false" alt=""></span><span class="cat-name">'+escape(config.cats[id].name)+'</span><span class="preference-badge" hidden></span><span class="rotation-badge" hidden></span></button>').join('');
    tray.dataset.level=String(game.level.id);
  }
  for(const id of game.level.catIds){
    const card=tray.querySelector('[data-cat="'+id+'"]'),cat=config.cats[id],p=game.placements[id],rotation=drag?.id===id?drag.pose.rotation:p?.rotation??game.trayRotations[id],isPlaced=Boolean(p)&&drag?.id!==id;
    card.classList.toggle('placed',isPlaced);card.classList.toggle('selected',selected===id);card.setAttribute('aria-pressed',String(selected===id));
    const img=card.querySelector('img');
    const src=isPlaced?scene.thumbnail(id,0,true,game.finished?'sleep':'neutral'):scene.thumbnail(id,rotation);
    if(img.src!==src)img.src=src;
    const requirement=game.requirements(displayPlacements()).find(r=>r.id===id);
    card.classList.toggle('unmet',Boolean(isPlaced&&requirement&&!requirement.met));card.classList.toggle('need-met',Boolean(requirement?.met));
    card.setAttribute('aria-label',cat.name+'，'+cat.breed+'，'+preferenceText(id)+(isPlaced?'，已入位':''));
    const badge=card.querySelector('.preference-badge');badge.hidden=!cat.preference&&!isPlaced;
    const settled=isPlaced&&(!requirement||requirement.met);
    if(!badge.hidden)badge.innerHTML=icon(settled?'check':cat.preference==='sun'?'sun':cat.preference==='quiet'?'quiet':'heart');
    const rot=card.querySelector('.rotation-badge');rot.hidden=!rotation||isPlaced;rot.textContent=rotation+'°';
  }
  if(game.level.catIds.length>4&&!tray.querySelector('.tray-empty')){
    for(let i=game.level.catIds.length;i<8;i++){const slot=document.createElement('div');slot.className='tray-empty';slot.setAttribute('aria-hidden','true');slot.innerHTML=icon('paw');tray.append(slot);}
  }
}
function renderSelectionFace(){
  if(!selected)return;
  const img=$('selected-portrait'),kind=game.finished?'sleep':scene.catModels.get(selected).userData.faceState;
  const key=selected+':'+kind;
  if(img.dataset.expression===key)return;
  img.dataset.expression=key;
  img.src=scene.thumbnail(selected,0,true,kind);
}
function renderTrayReaction(){
  const portrait=selected?$('cat-tray').querySelector('[data-cat="'+selected+'"] canvas'):null;
  if(activeTrayPortrait&&activeTrayPortrait!==portrait){activeTrayPortrait.hidden=true;activeTrayPortrait=null;}
  if(!portrait)return;
  const drawn=scene.drawTrayReaction(selected,game.trayRotations[selected],portrait);
  portrait.hidden=!drawn;
  activeTrayPortrait=drawn?portrait:null;
}
function select(id){
  selected=id;hintStage=0;hint=null;scene.preview(null);$('hint-label').hidden=true;
  scene.react(id,'selected');refresh();sound('meow');
}
function currentShape(id,rotation){return orientedShape(config.shapes[config.cats[id].shape],rotation);}
function shapeSize(id,rotation){const cells=currentShape(id,rotation);return{w:Math.max(...cells.map(c=>c[0]))+1,h:Math.max(...cells.map(c=>c[1]))+1};}
function liftFor(type){return type==='touch'?.42:.08;}
function beginPointer(event){
  if(modalOpen||game.finished||pending||event.button>0||event.isPrimary===false)return;
  const card=event.target.closest?.('.cat-card');let id,from,world;
  if(card){id=card.dataset.cat;from='tray';}
  else if(event.target===$('game-canvas')){
    world=scene.screenToWorld(event.clientX,event.clientY);id=scene.hitCat(event.clientX,event.clientY);
    if(id)from='board';else if(selected){id=selected;from='empty';}else{toast('先选一只小猫，再点软垫');return;}
  }else return;
  if(from!=='empty')select(id);
  const rotation=game.placements[id]?.rotation??game.trayRotations[id],size=shapeSize(id,rotation);
  let grab={x:(size.w-1)/2,y:(size.h-1)/2};
  if(from==='board'&&game.placements[id]){
    const p=scene.worldForCell(game.placements[id].x,game.placements[id].y);grab={x:world.x-p.x,y:world.z-p.z};
  }
  pending={id,from,rotation,grab,pointerId:event.pointerId,type:event.pointerType,startX:event.clientX,startY:event.clientY};
}
function updateDrag(event){
  if(!drag)return;const world=scene.screenToWorld(event.clientX,event.clientY);
  drag.clientX=event.clientX;drag.clientY=event.clientY;
  drag.pose.x=Math.round(world.x+(game.level.width-1)/2-drag.grab.x);
  drag.pose.y=Math.round(world.z+(game.level.height-1)/2-drag.grab.y-liftFor(drag.type));
  const result=game.evaluate(drag.id,drag.pose);
  scene.preview(poseCells(config,drag.id,drag.pose),result.valid?'valid':'invalid');scene.sync(game.placements,selected,drag);
}
function movePointer(event){
  if(!pending||event.pointerId!==pending.pointerId)return;
  if(!drag&&Math.hypot(event.clientX-pending.startX,event.clientY-pending.startY)>8){
    drag={...pending,pose:{x:0,y:0,rotation:pending.rotation}};
    scene.react(drag.id,null);
    try{$('app').setPointerCapture(event.pointerId);}catch{}
    refresh();
  }
  if(drag){event.preventDefault();updateDrag(event);}
}
function pointerWithin(element,x,y){const r=element.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;}
function placementReaction(id){
  let waitingForPartner=false;
  for(const requirement of game.requirements()){
    if(requirement.met||requirement.pending)continue;
    const partner=config.cats[requirement.id].partner;
    if(requirement.conflicts?.includes(id)||partner===id)return'unhappy';
    if(requirement.id===id){
      if(requirement.type!=='buddy'||game.placements[partner])return'unhappy';
      waitingForPartner=true;
    }
  }
  return waitingForPartner?null:'content';
}
function commitPlacement(id,pose){
  const result=game.place(id,pose);
  if(result.valid){
    if(result.changed)playtest.action('placements');
    scene.bounce(id);
    const reaction=placementReaction(id);
    scene.react(id,reaction);
    if(reaction==='content')sound('purr');
    else if(!reaction)sound('place');
  }else{
    playtest.action('invalidDrops');scene.reject(id);scene.react(id,'unhappy');toast(result.reason,true);sound('invalid');
  }
  hint=null;hintStage=0;$('hint-label').hidden=true;save();return result;
}
function endPointer(event){
  if(!pending||event.pointerId!==pending.pointerId)return;
  const source=pending;
  if(drag){
    updateDrag(event);
    if(pointerWithin($('waiting-area'),event.clientX,event.clientY)){if(game.takeBack(drag.id))playtest.action('returns');sound('place');save();}
    else if(pointerWithin($('game-canvas'),event.clientX,event.clientY))commitPlacement(drag.id,{...drag.pose});
    else{playtest.action('invalidDrops');scene.reject(drag.id);scene.react(drag.id,'unhappy');toast('放回原来的位置啦');sound('invalid');save();}
  }else if(source.from==='empty'){
    const world=scene.screenToWorld(event.clientX,event.clientY);
    const pose={x:Math.round(world.x+(game.level.width-1)/2),y:Math.round(world.z+(game.level.height-1)/2),rotation:source.rotation};
    commitPlacement(source.id,pose);
  }
  pending=null;drag=null;scene.preview(null);refresh();
  try{$('app').releasePointerCapture(event.pointerId);}catch{}
}
function cancelDrag(){
  if(drag)scene.react(drag.id,null);
  const pointerId=pending?.pointerId;pending=null;drag=null;
  if(scene){scene.preview(null);refresh();}
  if(pointerId!==undefined)try{$('app').releasePointerCapture(pointerId);}catch{}
}
function rotate(){
  if(!selected||game.finished)return;
  if(drag){
    const size=shapeSize(drag.id,drag.pose.rotation);drag.grab={x:size.h-1-drag.grab.y,y:drag.grab.x};drag.pose.rotation=(drag.pose.rotation+90)%360;
    playtest.action('rotations');
    updateDrag({clientX:drag.clientX,clientY:drag.clientY});refresh();sound('select');
  }else{
    const result=game.rotate(selected);if(!result.valid){toast(result.reason,true);sound('invalid');}else{playtest.action('rotations');sound('select');}refresh();save();
  }
}
function closeModal(){
  $('modal-backdrop').hidden=true;modalOpen=false;$('modal-content').innerHTML='';lastFrame=playClock();
  if(modalReturnFocus?.isConnected)modalReturnFocus.focus();
}
let modalReturnFocus=null;
function openModal(html){
  advanceTime();
  if(!modalOpen)modalReturnFocus=document.activeElement;
  cancelDrag();modalOpen=true;$('modal-content').innerHTML=html;$('modal-backdrop').hidden=false;icons($('modal-content'));
  $('modal').scrollTop=0;
  // Set initial focus now so a later frame cannot steal it from the volume slider.
  $('modal-content').querySelector('button:not(:disabled)')?.focus({preventScroll:true});
}
function showLevels(){
  const options=config.levels.map((level,i)=>{
    const unlocked=game.isUnlocked(i)||game.completed.includes(level.id);
    return'<button class="level-option '+(game.levelIndex===i?'current':'')+'" data-level="'+i+'" '+(!unlocked?'disabled':'')+'><strong>'+String(level.id).padStart(2,'0')+'</strong><span>'+escape(level.title)+'</span><span style="margin-left:auto">'+(game.completed.includes(level.id)?'✓':unlocked?'→':'未开启')+'</span></button>';
  }).join('');
  openModal('<div class="modal-hero">'+icon('paw')+'</div><h2 id="modal-title">午睡安排</h2><p class="modal-subtitle">已完成 '+game.completed.length+' / '+config.levels.length+' 关 · 把每一屋的小猫安排得刚刚好。</p><div class="level-grid">'+options+'</div>');
  $('modal-content').querySelectorAll('[data-level]').forEach(button=>button.onclick=()=>{const index=Number(button.dataset.level);if(index!==game.levelIndex)loadLevel(index);closeModal();});
}
function loadLevel(index,outcome='switched'){
  advanceTime();playtest.end(outcome);
  cancelDrag();game.setLevel(index);selected=null;hint=null;hintStage=0;activeMs=0;lastFrame=playClock();
  playtest.begin(game.level.id,{replay:game.completed.includes(game.level.id)});
  scene.setLevel(game.level);$('cat-tray').dataset.level='';$('hint-label').hidden=true;refresh();save();
  toast(index===0?'蛋挞想晒到至少2格阳光':index===1?'面条想安静，别让它挨着喇叭':index===4?'糯米想挨着芝麻，上下左右碰到就好':game.level.lesson,false,3800);
}
function requirementLabel(r){
  const cat=config.cats[r.id];
  return cat.name+' · '+(r.type==='sun'?'晒到至少'+Math.ceil(config.shapes[cat.shape].length/2)+'格阳光':r.type==='quiet'?'不与喇叭上下左右相邻':'和'+config.cats[cat.partner].name+'共一条边');
}
function showNeeds(){
  const rows=game.requirements().map(r=>'<div class="need-row '+(r.met?'met':'')+'"><i>'+icon(r.met?'check':r.type==='sun'?'sun':r.type==='quiet'?'quiet':'heart')+'</i><span>'+escape(requirementLabel(r))+'<br><small style="color:#aa957a">'+escape(r.message)+'</small></span></div>').join('');
  openModal('<div class="modal-hero">'+icon('sun')+'</div><h2 id="modal-title">小猫的小要求</h2><p class="modal-subtitle">每项需求都满足后，才可以收工。<br>可以先暂放，再慢慢调整位置。</p>'+rows+'<button class="modal-primary" id="needs-close">知道啦</button>');
  $('needs-close').onclick=closeModal;
}
function showSettings(){
  openModal('<h2 id="modal-title">午后设置</h2><p class="modal-subtitle">按你舒服的方式，慢慢安排。</p><div class="setting-row"><span>背景音乐</span><button id="music-toggle" class="'+(settings.music?'on':'')+'" aria-pressed="'+settings.music+'">'+(settings.music?'开启':'关闭')+'</button></div><label class="music-volume-row" for="music-volume"><span>音乐音量</span><input id="music-volume" type="range" min="0" max="100" step="5" value="'+Math.round(settings.musicVolume*100)+'"><output id="music-volume-value">'+Math.round(settings.musicVolume*100)+'%</output></label><div class="setting-row"><span>轻声音效</span><button id="sound-toggle" class="'+(settings.sound?'on':'')+'" aria-pressed="'+settings.sound+'">'+(settings.sound?'开启':'关闭')+'</button></div><div class="setting-row"><span>减少晃动</span><button id="motion-toggle" class="'+(settings.reducedMotion?'on':'')+'" aria-pressed="'+settings.reducedMotion+'">'+(settings.reducedMotion?'开启':'关闭')+'</button></div><button class="modal-secondary" id="export-records">导出试玩记录</button><p class="modal-subtitle" style="font-size:10px;margin-top:17px;margin-bottom:0">20关 · 8只猫 · 进度自动保存在本机<br>V'+escape(config.appVersion)+' · 午后小憩</p>');
  $('music-toggle').onclick=()=>{toggleMusic();showSettings();};
  const review=document.createElement('button');review.id='playtest-button';review.className='modal-secondary';review.textContent='试玩记录与感受';$('export-records').after(review);review.onclick=showPlaytest;
  $('music-volume').oninput=event=>{settings.musicVolume=Number(event.target.value)/100;$('music-volume-value').value=event.target.value+'%';audio.sync();save();};
  $('sound-toggle').onclick=()=>{settings.sound=!settings.sound;audio.sync();save();showSettings();};
  $('motion-toggle').onclick=()=>{settings.reducedMotion=!settings.reducedMotion;save();refresh();showSettings();};
  $('export-records').onclick=()=>{
    const json=JSON.stringify(exportPlaytest(),null,2);save();
    if(window.CatPuzzleAndroid?.exportRecords){window.CatPuzzleAndroid.exportRecords(json);return;}
    const blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='猫咪挤一挤-试玩记录.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
}
function feedbackMarkup(entry){
  if(!entry)return'';
  return'<div class="playtest-feedback"><p>这一关感觉怎么样？<span>选填</span></p><div class="feedback-choices" role="group" aria-label="关卡难度感受">'+Object.entries(RATINGS).map(([key,label])=>'<button data-rating="'+key+'" data-attempt="'+entry.id+'" aria-pressed="'+(entry.rating===key)+'">'+label+'</button>').join('')+'</div></div>';
}
function bindFeedback(){
  $('modal-content').querySelectorAll('[data-rating]').forEach(button=>button.onclick=()=>{playtest.rate(button.dataset.attempt,button.dataset.rating);save();$('modal-content').querySelectorAll('[data-rating]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.rating===button.dataset.rating)));});
}
function showPlaytest(){
  const names={in_progress:'进行中',completed:'已收工',restarted:'重新安排',switched:'换关',interrupted:'记录中断'};
  const entries=[...playtest.entries].reverse(),completed=entries.filter(e=>e.outcome==='completed').length;
  const rows=entries.slice(0,5).map(entry=>'<div class="playtest-row"><span>第'+entry.level+'关 · '+names[entry.outcome]+'</span><span>'+Math.floor(entry.activeMs/60000)+'分'+Math.floor(entry.activeMs/1000)%60+'秒</span></div>').join('');
  openModal('<h2 id="modal-title">试玩记录与感受</h2><p class="modal-subtitle">已记录'+entries.length+'次安排，其中'+completed+'次收工。<br>重来和换关也会保留，进行中不算失败。</p>'+feedbackMarkup(playtest.target(game.level.id))+'<div class="playtest-history">'+rows+'</div><p class="modal-subtitle playtest-note">记录只保存在本机，菜单和后台不计入用时。<br>可回设置导出记录，供后续调整关卡参考。</p><button class="modal-primary" id="playtest-back">返回设置</button>');
  bindFeedback();$('playtest-back').onclick=showSettings;
}
function showCollection(){
  const discovered=game.discovered;
  const cards=Object.entries(config.cats).map(([id,cat])=>{
    const known=discovered.includes(id),first=config.levels.find(l=>l.catIds.includes(id));
    return '<article class="collection-card '+(known?'':'undiscovered')+'"><img src="'+scene.thumbnail(id,0,true)+'" alt="'+(known?escape(cat.breed):'未解锁猫咪')+'"><div><strong>'+escape(known?cat.name:'等你来认识')+'</strong><span>'+escape(known?cat.breed+' · '+config.shapes[cat.shape].length+'格':'完成第'+first.id+'关解锁')+'</span></div><p>'+escape(known?cat.description:'给小猫安排好午睡，就能收集它的卡片。')+'</p></article>';
  }).join('');
  openModal('<div class="modal-hero">'+icon('cat')+'</div><h2 id="modal-title">午睡猫咪图鉴</h2><p class="modal-subtitle">已认识 '+discovered.length+' / 8 只猫。每次收工，留下一张小小的相遇。</p><div class="collection-grid">'+cards+'</div>');
}
function showHelp(){
  openModal('<div class="modal-hero">'+icon('paw')+'</div><h2 id="modal-title">安排一个好午觉</h2><p class="modal-subtitle">没有倒计时，慢慢想也没关系。</p><ol class="help-steps"><li><strong>把猫拖到软垫上</strong><span>也可先选猫，再点格子。绿框能放，红框要换个位置。</span></li><li><strong>转个方向，留好空位</strong><span>点旋转，或在电脑按 R。可拖回待摆区，也能随时撤销。</span></li><li><strong>照顾三种小要求</strong><span>蛋挞至少晒2格阳光；面条别挨喇叭；糯米要挨芝麻。相邻只算上下左右。</span></li><li><strong>摆满、满意，再收工</strong><span>右上角可查看本关需求。卡住就点两次提示，金框会给出一种位置。</span></li></ol><button class="modal-primary" id="help-close">去安排小猫</button>');
  $('help-close').onclick=closeModal;
}
function showReset(){
  if(!Object.keys(game.placements).length&&!game.moves)return toast('软垫已经准备好啦');
  openModal('<div class="modal-hero">'+icon('reset')+'</div><h2 id="modal-title">重新安排这一屋？</h2><p class="modal-subtitle">小猫会回到待摆区，已完成的关卡会保留。</p><button class="modal-primary" id="confirm-reset">重新开始</button><button class="modal-secondary" id="cancel-reset">继续安排</button>');
  $('confirm-reset').onclick=()=>{loadLevel(game.levelIndex,'restarted');closeModal();};$('cancel-reset').onclick=closeModal;
}
function showHint(){
  if(game.finished)return toast('这一屋已经安排好啦');
  if(game.canFinish)return toast('大家都安排好啦，可以收工了');
  if(drag)cancelDrag();
  if(hintStage===0||!hint){
    hint=game.hint();playtest.action('hintRequests');hintStage=1;save();
    if(hint.complete){toast(hint.reason);return;}
    selected=hint.id;refresh();toast(hint.reason+'；再点提示看看位置',false,3900);
  }else{
    game.hintPresses++;playtest.action('hintRequests');playtest.action('positionHints');save();scene.preview(poseCells(config,hint.id,hint.pose),'hint');
    const label=$('hint-label');label.hidden=false;label.textContent=hint.blockers.length?'先挪开'+hint.blockers.map(id=>config.cats[id].name).join('、')+'，再试试金色位置':'金色位置是一种可行安排，记得调整朝向';
    hintStage=0;
  }
}
function finish(){
  advanceTime();cancelDrag();const previous=game.discovered;const record=game.finish(activeMs);if(!record)return;selected=null;scene.preview(null);$('hint-label').hidden=true;const attempt=playtest.end('completed');save();refresh();sound('finish');
  const seconds=Math.floor(record.activeMs/1000),time=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
  const last=game.levelIndex===config.levels.length-1;
  const newCats=game.discovered.filter(id=>!previous.includes(id));
  const unlocks=newCats.length?'<div class="new-friends"><span>新朋友加入图鉴</span><div>'+newCats.map(id=>'<figure><img src="'+scene.thumbnail(id,0,true)+'" alt=""><figcaption>'+escape(config.cats[id].name)+'</figcaption></figure>').join('')+'</div></div>':'';
  openModal('<div class="modal-hero">'+icon('paw')+'</div><h2 id="modal-title">'+(last?'二十屋猫，都睡着啦':'这一屋，都睡着啦')+'</h2><p class="modal-subtitle">'+(last?'20关全部完成。谢谢你，给每只猫都留了好位置。':'软垫刚好铺满，每只猫的小要求也满足了。')+'</p><div class="result-stats"><div><strong>'+time+'</strong><span>有效用时</span></div><div><strong>'+record.moves+'</strong><span>调整次数</span></div><div><strong>'+record.hintPresses+'</strong><span>提示次数</span></div></div>'+unlocks+'<button class="modal-primary" id="next-button">'+(last?'回顾午睡旅程':'去下一屋')+'</button><button class="modal-secondary" id="stay-button">再看看小猫</button>');
  $('next-button').onclick=()=>{if(last)showLevels();else{loadLevel(game.levelIndex+1);closeModal();}};$('stay-button').onclick=closeModal;
  if(attempt){$('stay-button').insertAdjacentHTML('afterend',feedbackMarkup(attempt));bindFeedback();}
}
async function start(){
  if(window.CatPuzzleAndroid)document.documentElement.classList.add('android-webview');
  config=await fetch('/data/levels.json').then(r=>{if(!r.ok)throw Error('关卡读取失败');return r.json();});
  let saved=null;try{saved=JSON.parse(localStorage.getItem(STORAGE));}catch{}
  if(saved?.settings)for(const k of['sound','music','reducedMotion'])if(typeof saved.settings[k]==='boolean')settings[k]=saved.settings[k];
  if(Number.isFinite(saved?.settings?.musicVolume))settings.musicVolume=Math.max(0,Math.min(1,saved.settings.musicVolume));
  game=new GameSession(config,saved);activeMs=game.restoredActiveMs??0;
  let savedLog=null;try{savedLog=JSON.parse(localStorage.getItem(PLAYTEST_KEY));}catch{}
  playtest=new PlaytestLog(config,savedLog,{source:new URLSearchParams(location.search).has('test')?'automated-test':'local-player'});
  const restored=game.restoredActiveMs!==undefined;
  playtest.resume({level:game.level.id,finished:game.finished,replay:game.completed.includes(game.level.id),legacy:restored,activeMs,attemptId:restored?saved?.playtestAttemptId:null});
  audio=new GameAudio(settings,()=>toast('背景音乐未能加载，请重新开启试试',true));syncAudioLifecycle();
  const [backgrounds,catAtlas]=await Promise.all([preloadBackgrounds(),preloadCatArt()]);
  backgroundAssets=backgrounds;
  scene=new CatScene($('game-canvas'),config,catAtlas);scene.setLevel(game.level);refresh();
  const unlockAudio=event=>{if(!event.isTrusted)return;const quiet=!audio.unlocked&&settings.music&&event.target.closest?.('#music-button,#music-toggle');windowFocused=true;syncAudioLifecycle();audio.unlock(Boolean(quiet));};
  document.addEventListener('pointerdown',unlockAudio,{capture:true});document.addEventListener('keydown',unlockAudio,{capture:true});
  document.addEventListener('pointerdown',beginPointer);document.addEventListener('pointermove',movePointer,{passive:false});document.addEventListener('pointerup',endPointer);document.addEventListener('pointercancel',cancelDrag);
  $('cat-tray').addEventListener('click',event=>{
    const card=event.target.closest('.cat-card');
    if(card&&event.detail===0&&!modalOpen&&!game.finished&&!pending)select(card.dataset.cat);
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'){if(modalOpen)closeModal();else cancelDrag();}
    if(event.key.toLowerCase()==='r'&&!modalOpen){event.preventDefault();rotate();}
    if(event.key==='Tab'&&modalOpen){const focusable=[...$('modal').querySelectorAll('button:not(:disabled)')],first=focusable[0],last=focusable.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
  });
  $('rotate-button').onclick=rotate;$('return-button').onclick=()=>{cancelDrag();if(game.takeBack(selected)){playtest.action('returns');sound('place');refresh();save();}};
  $('undo-button').onclick=()=>{cancelDrag();if(game.undo()){playtest.action('undos');hint=null;hintStage=0;$('hint-label').hidden=true;refresh();save();sound('place');}};
  $('hint-button').onclick=showHint;$('reset-button').onclick=showReset;$('finish-button').onclick=finish;
  $('settings-button').onclick=showSettings;$('levels-button').onclick=showLevels;$('level-chip').onclick=showLevels;$('needs-button').onclick=showNeeds;$('modal-close').onclick=closeModal;
  $('music-button').onclick=toggleMusic;
  $('collection-button').onclick=showCollection;$('help-button').onclick=showHelp;
  $('modal-backdrop').onclick=e=>{if(e.target===$('modal-backdrop'))closeModal();};
  document.addEventListener('visibilitychange',()=>{cancelDrag();save();lastFrame=playClock();syncAudioLifecycle();});
  window.catPuzzleNativeBack=()=>{if(modalOpen){closeModal();return true;}if(pending||drag){cancelDrag();return true;}save();return false;};
  window.catPuzzleLifecycle=active=>{advanceTime();appPaused=!active;cancelDrag();save();lastFrame=playClock();syncAudioLifecycle();};
  window.addEventListener('blur',()=>{advanceTime();windowFocused=false;cancelDrag();save();syncAudioLifecycle();});
  window.addEventListener('focus',()=>{lastFrame=playClock();windowFocused=true;syncAudioLifecycle();});
  window.addEventListener('pagehide',()=>{cancelDrag();save();audio.setPaused(true);});
  window.addEventListener('pageshow',()=>{windowFocused=document.hasFocus();syncAudioLifecycle();});
  let lastSave=performance.now(),lastRender=0;lastFrame=playClock();
  function animate(now){
    advanceTime();
    if(!document.hidden&&!appPaused&&!modalOpen&&now-lastRender>=1000/30){scene.render(now/1000);renderTrayReaction();renderSelectionFace();lastRender=now;}
    if(now-lastSave>5000){save();lastSave=now;}requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);$('loading').hidden=true;$('play-area').dataset.ready='true';
  save();
  toast(game.finished?'这一屋已经收工，可从关卡菜单继续':game.levelIndex===0?'把小猫放进软垫，让蛋挞晒到2格阳光':'欢迎回来，继续安排小猫吧',false,3600);
  if(new URLSearchParams(location.search).has('test')){
    window.__CAT_TEST__=Object.freeze({
      audioStatus:()=>audio.status(),
      backgroundInfo:()=>({theme:backgroundForLevel(game.level.id),assets:structuredClone(backgroundAssets),transparent:scene.renderer.getClearAlpha()===0}),
      playtestExport:()=>exportPlaytest(),
      snapshot:()=>structuredClone({levelIndex:game.levelIndex,levelId:game.level.id,placements:game.placements,trayRotations:game.trayRotations,requirements:game.requirements(),canFinish:game.canFinish,completed:game.completed,records:game.records,selected,drag:drag?{id:drag.id,pose:drag.pose}:null,activeMs,clockSource:window.CatPuzzleAndroid?.foregroundMillis?'android-foreground':'browser'}),
      screenForCell:(x,y)=>scene.screenForCell(x,y),
      screenForDrop:(id,pose,type='mouse')=>{const size=shapeSize(id,pose.rotation);return scene.screenForCell(pose.x+(size.w-1)/2,pose.y+(size.h-1)/2+liftFor(type));},
      modelInfo:()=>({models:scene.catModels.size,cats:[...scene.catModels].map(([id,m])=>({id,breed:m.userData.breed,coat:m.userData.coat,fur:m.userData.fur,face:m.userData.face})),catArt:'illustrated-2d',triangles:scene.renderer.info.render.triangles,drawCalls:scene.renderer.info.render.calls,geometries:scene.renderer.info.memory.geometries,webgl:true}),
      motionInfo:()=>[...scene.catModels].map(([id,m])=>({id,visible:m.visible,held:scene.dragging?.id===id,x:m.position.x,z:m.position.z,height:m.position.y,scale:m.scale.toArray(),headAngle:m.userData.head.rotation.x,tailAngle:m.userData.tail.rotation.y,landingAge:m.userData.landingAge,rejectAge:m.userData.rejectAge,targetX:m.userData.targetX,targetZ:m.userData.targetZ,reaction:m.userData.reaction?.kind??null,face:m.userData.faceState,faceTurn:-m.userData.inner.rotation.y-m.userData.head.rotation.y,mouth:({sleep:'closed',selected:'open',held:'open',content:'smile',unhappy:'frown',neutral:'neutral'})[m.userData.faceState],eyeScale:m.userData.eyeScale})),
    });
  }
}
start().catch(error=>{
  console.error(error);$('loading').innerHTML='<p>小猫暂时没能到齐</p><p>请刷新页面再试一次</p><button class="modal-primary" onclick="location.reload()">重新打开</button>';
});
