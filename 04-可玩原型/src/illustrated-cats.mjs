import * as THREE from 'three';

const ATLAS_URL=new URL('./art/cat-portraits.webp',import.meta.url);
const INK='#503729';
const PX=160;
const CHARACTER={
  A:{frame:[24,130,366,354],eyes:[[145,300,44,27],[278,296,43,28]],mouth:[220,336,41,21],coat:['#ecc597','#a47656','#704936','#976446'],iris:'#929853',tilt:.11,opening:.74},
  B:{frame:[415,130,333,358],eyes:[[526,286,27,30],[637,286,27,30]],mouth:[585,332,22,25],coat:['#fff5e4','#d2ae91','#57443b','#b98e75'],iris:'#544033',tilt:-.08,opening:1.02},
  C:{frame:[774,134,356,347],eyes:[[897,285,32,33],[1014,285,32,33]],mouth:[958,326,40,21],coat:['#bdb4b6','#847a83','#65545d','#aba3b9'],iris:'#c89155',tilt:.07,opening:.65},
  D:{frame:[1152,124,355,363],eyes:[[1275,286,43,35],[1398,286,40,21]],mouth:[1335,326,43,21],coat:['#fff1de','#daaf8e','#534139','#e8964c'],iris:'#694b35',tilt:.16,opening:.82},
  E:{frame:[14,542,376,365],eyes:[[151,714,45,34],[272,713,44,32]],mouth:[217,751,36,19],coat:['#fff1d8','#c9a78a','#92735e','#dec5ad'],iris:'#86a9bc',tilt:-.11,opening:.72},
  F:{frame:[404,546,355,352],eyes:[[522,702,39,22],[654,700,38,22]],mouth:[590,749,42,38],coat:['#ffda9c','#e89c50','#ac6238','#de8f45'],iris:'#a36a3b',tilt:.12,opening:1.10},
  G:{frame:[796,537,334,364],eyes:[[891,711,43,31],[1013,708,44,32]],mouth:[959,756,22,21],coat:['#ffdfbc','#bc8a66','#674638','#ad7d5a'],iris:'#8badbf',tilt:-.15,opening:.79},
  H:{frame:[1130,546,396,358],eyes:[[1259,710,51,21],[1396,710,46,20]],mouth:[1332,741,36,20],coat:['#fff6e5','#e6c8a5','#af8062','#e8d5b9'],iris:'#ad8c65',tilt:-.05,opening:.90},
};
export function preloadCatArt(){
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(new Error('猫咪画集加载失败'));
    image.src=ATLAS_URL.href;
  });
}

export function boundary(cells){
  const available=new Set(cells.map(cell=>cell.join(','))),edges=[];
  for(const[x,y]of cells){
    if(!available.has([x,y-1].join(',')))edges.push([[x-.5,y-.5],[x+.5,y-.5]]);
    if(!available.has([x+1,y].join(',')))edges.push([[x+.5,y-.5],[x+.5,y+.5]]);
    if(!available.has([x,y+1].join(',')))edges.push([[x+.5,y+.5],[x-.5,y+.5]]);
    if(!available.has([x-1,y].join(',')))edges.push([[x-.5,y+.5],[x-.5,y-.5]]);
  }
  const next=new Map(edges.map(([start,end])=>[start.join(','),end]));
  const first=edges[0][0],loop=[first];
  for(let point=next.get(first.join(','));point.join(',')!==first.join(',');point=next.get(point.join(',')))loop.push(point);
  return loop.filter((p,i)=>{
    const a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length];
    return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);
  });
}

function surface(width,height){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  // The transient artwork is read back for thumbnails and WebGL textures.
  if(window.CatPuzzleAndroid)canvas.getContext('2d',{willReadFrequently:true});
  return canvas;
}

function dimensions(cells){
  return {width:Math.max(...cells.map(([x])=>x))+1,height:Math.max(...cells.map(([,y])=>y))+1};
}

// The board and tray share one pivot. Rotate the footprint about its first
// cell, offset it into its bounding box and undo just the turn of the head.
export function spritePose(p,rotation){
  const {width:w,height:h}=p.frame;
  const turns=rotation/90;
  return {
    angle:turns*Math.PI/2,x:[0,h-1,w-1,0][turns],y:[0,0,h-1,w-1][turns],
    width:turns%2?h:w,height:turns%2?w:h
  };
}

function curve(ctx,points){
  ctx.beginPath();ctx.moveTo(...points[0]);
  for(let i=1;i<points.length;i+=3)ctx.bezierCurveTo(...points[i],...points[i+1],...points[i+2]);
  ctx.stroke();
}

function silhouette(id,h,square){
  if(square){
    // Folded legs tucked below a round, raised haunch.
    return new Path2D(id==='H'
      ?'M-.41 .49 Q-.48 .28 -.37 .17 Q-.37 -.07 -.20 -.12 Q-.08 -.36 .16 -.32 Q.33 -.51 .56 -.39 Q.81 -.48 .97 -.32 Q1.22 -.32 1.24 -.11 Q1.46 .01 1.38 .24 Q1.55 .49 1.38 .67 Q1.45 .93 1.26 1.02 Q1.20 1.28 .97 1.27 Q.86 1.46 .62 1.36 Q.37 1.48 .21 1.36 Q-.02 1.41 -.14 1.21 Q-.40 1.15 -.36 .92 Q-.51 .74 -.41 .49 Z'
      :'M-.425 .53 C-.45 -.12 .07 -.45 .57 -.405 C1.18 -.41 1.46 .07 1.407 .58 C1.38 1.16 1.02 1.41 .49 1.39 C-.04 1.43 -.43 1.18 -.425 .53 Z');
  }
  if(h===1){
    if(id==='F')return new Path2D('M-.31 .03 C-.32 -.34 .10 -.45 .45 -.324 C.83 -.58 1.47 -.43 1.426 .045 C1.39 .48 .96 .51 .58 .349 C.35 .446 -.29 .47 -.31 .03 Z');
    if(id==='E')return new Path2D('M-.37 .02 Q-.24 -.46 .28 -.39 Q.48 -.46 .61 -.36 Q.94 -.42 1.07 -.31 Q1.38 -.38 1.59 -.35 Q1.85 -.49 2.07 -.40 Q2.37 -.397 2.37 -.16 Q2.51 -.01 2.37 .14 Q2.39 .38 2.10 .38 Q1.94 .49 1.72 .38 Q1.48 .46 1.29 .355 Q.99 .42 .84 .35 Q.60 .47 .43 .363 Q-.38 .54 -.37 .02 Z');
    return new Path2D('M-.32 .08 C-.33 -.32 .06 -.44 .34 -.40 C1.05 -.45 1.26 -.22 1.98 -.34 C2.37 -.40 2.82 -.55 3.23 -.32 C3.58 -.12 3.45 .37 3.04 .399 C2.42 .51 2.18 .28 1.68 .35 C1.15 .43 .91 .32 .60 .369 C.13 .44 -.27 .43 -.32 .08 Z');
  }
  const hip=h-1,slim=id==='G'?.041:0,path=new Path2D();
  path.moveTo(-.38,.10);
  path.bezierCurveTo(-.38,-.30,.40,-.34,.383,.18);
  path.bezierCurveTo(.44,.44,.31-slim,hip-.66,.427,hip-.50);
  path.bezierCurveTo(.55,hip-.306,.74,hip-.48,1.074,hip-.413);
  path.bezierCurveTo(1.55,hip-.33,1.56,hip+.38,1.004,hip+.408);
  path.bezierCurveTo(.51,hip+.45,.32,hip+.28,.075,hip+.389);
  path.bezierCurveTo(-.38,hip+.50,-.49,hip+.004,-.422,hip-.296);
  path.bezierCurveTo(-.37+slim,hip-.65,-.49,.39,-.38,.10);
  path.closePath();return path;
}

function wash(ctx,x,y,rx,ry,angle,color,opacity=1){
  ctx.save();ctx.globalAlpha=opacity;ctx.translate(x,y);ctx.rotate(angle);ctx.scale(rx,ry);
  const fade=ctx.createRadialGradient(-.12,-.12,.09,0,0,1);
  fade.addColorStop(0,color);fade.addColorStop(.53,color+'ae');fade.addColorStop(1,color+'00');
  ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

// A seeded paper grain keeps the painted texture still when a cat turns.
let paper;
function grain(ctx){
  if(!paper){
    paper=surface(128,128);
    const g=paper.getContext('2d'),data=g.createImageData(128,128);
    let state=1543;
    for(let i=0;i<data.data.length;i+=4){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const tone=state&128?255:52;
      data.data.set([tone,tone,tone,6+(state>>>27)],i);
    }
    g.putImageData(data,0,0);
  }
  const pattern=ctx.createPattern(paper,'repeat');
  pattern.setTransform(new DOMMatrix().scale(1/PX));
  ctx.fillStyle=pattern;ctx.fillRect(-.5,-.5,5,4);
}

function paw(ctx,x,y,angle,scale,light,shade,ink){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);
  const foot=new Path2D('M-.17 .016 C-.18 -.09 -.10 -.14 -.02 -.13 C.09 -.14 .177 -.071 .153 .038 Q.147 .111 .077 .114 Q.015 .166 -.046 .13 Q-.15 .142 -.17 .016Z');
  const pigment=ctx.createLinearGradient(0,-.09,0,.16);
  pigment.addColorStop(0,shade);pigment.addColorStop(.52,light);pigment.addColorStop(1,shade);
  ctx.lineWidth=.014;ctx.strokeStyle=ink+'c9';ctx.fillStyle=pigment;
  ctx.shadowColor='#55301d48';ctx.shadowBlur=PX*.032;ctx.shadowOffsetY=PX*.022;ctx.fill(foot);ctx.shadowColor='transparent';ctx.stroke(foot);
  for(const toe of[-.046,.077])curve(ctx,[[toe,.04],[toe-.014,.064],[toe-.01,.092],[toe,.12]]);
  ctx.restore();
}

function markings(ctx,id,w,h){
  const [light,shade,dark,marking]=CHARACTER[id].coat;
  if(id==='A'||id==='F'){
    for(let x=.54,i=0;x<w-.63;x+=id==='A'?.394:.33,i++){
      const reach=i%2?-.10:.052;
      ctx.fillStyle=marking;ctx.beginPath();ctx.moveTo(x-.079,-.49);
      ctx.bezierCurveTo(x-.096,-.25,x-.04,reach-.06,x+.089,reach);
      ctx.bezierCurveTo(x+.053,reach-.09,x+.013,-.25,x+.107,-.48);ctx.fill();
      ctx.fillStyle=dark+'74';
      ctx.beginPath();ctx.moveTo(x-.018,-.48);ctx.quadraticCurveTo(x-.05,-.27,x+.02,-.181);
      ctx.quadraticCurveTo(x+.003,-.31,x+.048,-.48);ctx.fill();
    }
    wash(ctx,w*.45,.31,w*.53,.34,-.03,light,.91);
    for(let x=.78;x<w-.62;x+=.42){
      ctx.fillStyle=marking+'bd';ctx.beginPath();ctx.moveTo(x-.031,.45);
      ctx.quadraticCurveTo(x+.083,.25,x-.014,.125);ctx.quadraticCurveTo(x+.19,.221,x+.126,.47);ctx.fill();
    }
  }else if(id==='B'||id==='D'){
    ctx.fillStyle=dark;
    ctx.fill(new Path2D(id==='B'?'M.53 .44 C-.13 .284 -.27 .98 .155 1.12 C.46 1.28 .51 .84 .53 .44Z M-.49 1.24 C-.09 1.19 -.15 1.59 -.03 1.74 C.095 2.05 -.2 2.15 -.53 2.01Z':'M-.49 .36 Q-.142 .317 -.185 .606 C-.19 .79 .044 .815 -.09 1.14 Q-.21 1.38 -.51 1.20Z M1.12 .37 Q.78 .66 .949 .929 Q1.12 1.21 1.56 1.015 L1.485 .46Z'));
    ctx.save();ctx.translate(0,h-1);ctx.fillStyle=id==='D'?marking:dark;
    ctx.fill(new Path2D('M.503 -.53 C.289 -.33 .137 -.016 .32 .124 Q.39 .256 .567 .144 C.799 -.004 .866 .131 .999 -.12 Q1.12 -.344 .861 -.517Z'));
    ctx.restore();
  }else if(id==='G'){
    wash(ctx,-.31,1.21,.51,1.19,0,shade,.93);
    wash(ctx,1.12,2.02,.61,.53,0,marking,.94);
  }else if(id==='E'){
    wash(ctx,1.88,-.16,1.25,.68,-.14,marking,.98);
    wash(ctx,.81,.24,1.14,.48,0,light,.97);
  }
}

function textureFur(ctx,id,w,h){
  const [light,shade,dark]=CHARACTER[id].coat,fluffy=id==='E'||id==='H';
  let state=id.charCodeAt(0)*233;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  ctx.lineWidth=.006;
  for(let i=0;i<w*h*102;i++){
    const x=random()*w-.5,y=random()*h-.5,length=.025+random()*(fluffy?.105:.051);
    ctx.strokeStyle=i%3===0?dark+'23':i%3===1?light+'66':shade+'3c';
    const angle=h===1?y*1.5:w===h&&id!=='D'?Math.atan2(y-.5,x-.5)+1.2:y<h-1.3?1.41:0;
    const dx=length*Math.cos(angle),dy=length*Math.sin(angle);
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+dx*.64,y+dy*.37,x+dx,y+dy);ctx.stroke();
  }
  if(fluffy){
    ctx.lineWidth=.014;ctx.strokeStyle=shade+'af';
    for(let i=0;i<6;i++){
      const x=id==='E'?.46+.232*i:.128+.164*i,y=id==='E'?-.14+.11*Math.sin(i):.075-.29*Math.sin(i*.56);
      curve(ctx,[[x,y],[x+.07,y-.024],[x+.14,y+.028],[x+.18,y+.118]]);
      curve(ctx,[[x+.104,y+.068],[x+.148,y+.086],[x+.205,y+.131],[x+.199,y+.212]]);
    }
  }
}

function bodyArt(id,cells){
  const {width:w,height:h}=dimensions(cells),canvas=surface(w*PX,h*PX),ctx=canvas.getContext('2d');
  const square=cells.length===4&&w===2&&h===2,long=h===1;
  const [light,shade,dark]=CHARACTER[id].coat;
  const ink=id==='B'||id==='D'?'#886048':dark;
  const x=w-1,y=h-1;
  ctx.scale(PX,PX);ctx.translate(.5,.5);ctx.lineCap='round';ctx.lineJoin='round';
  const path=silhouette(id,h,square);
  const cast=long?ctx.createLinearGradient(0,-.45,0,.418):ctx.createLinearGradient(-.41,-.29,.70,y+.34);
  cast.addColorStop(0,shade);cast.addColorStop(.24,light);cast.addColorStop(.58,light);cast.addColorStop(1,shade);
  ctx.fillStyle=cast;ctx.shadowColor='#4a2b1c63';ctx.shadowBlur=.057*PX;ctx.shadowOffsetY=.038*PX;ctx.fill(path);
  ctx.shadowColor='transparent';ctx.save();ctx.clip(path);
  markings(ctx,id,w,h);
  if(square){
    wash(ctx,.84,.53,.55,.73,-.22,ink,.46);
    wash(ctx,.62,-.10,.67,.37,.02,light,.99);
    wash(ctx,.12,1.21,.68,.39,-.27,light,.96);
    ctx.strokeStyle=ink+'78';ctx.lineWidth=.017;
    curve(ctx,[[.56,.04],[.91,-.08],[1.19,.09],[1.22,.37]]);
  }else{
    // A curved hind leg runs into the tucked hind paw. Keep the coat
    // markings visible through the highlight.
    ctx.save();ctx.translate(x,y);
    wash(ctx,-.40,.123,.377,.307,.37,ink,.37);
    wash(ctx,-.17,-.047,.40,.347,-.25,light,id==='B'||id==='D'?.24:.54);
    ctx.lineWidth=.018;ctx.strokeStyle=ink+'ae';
    curve(ctx,[[-.296,.225],[-.717,.13],[-.42,-.304],[-.138,-.229]]);
    ctx.restore();
    if(!long){
      wash(ctx,-.045,y-.09,.37,.26,-.42,light,id==='G'?.41:.11);
      ctx.strokeStyle=ink+'ab';ctx.lineWidth=.015;
      curve(ctx,[[-.324,y-.195],[-.188,y-.274],[.035,y-.20],[.131,y+.012]]);
    }
  }
  textureFur(ctx,id,w,h);
  wash(ctx,square?.25:.032,square?.66:.067,square?.77:.59,square?.77:.57,0,'#492011',.62);
  ctx.restore();ctx.strokeStyle=ink+'bd';ctx.lineWidth=.019;ctx.stroke(path);
  const sock=id==='G'?'#84604d':id==='B'||id==='D'?'#fff7ea':light;
  const crease=id==='G'?'#533d36':shade;
  const foot=(x,y,a,s)=>paw(ctx,x,y,a,s,sock,crease,ink);
  if(square){
    foot(.04,1.124,-.25,1.19);foot(.417,1.202,-.02,1.22);
  }else if(long){
    foot(.478,.285,-.14,1.02);
    if(id!=='F')foot(x-.40,.265,.28,1.04);
  }else{
    foot(-.18,.467,.246,1.00);foot(.151,.515,-.122,1.04);
    foot(.484,y+.255,.051,1.12);
  }
  ctx.globalCompositeOperation='source-atop';grain(ctx);
  return canvas;
}

function tailArt(id,w,h,square){
  const [light,shade,dark]=CHARACTER[id].coat;
  const fluff=id==='E'||id==='H';
  const colors={
    A:['#d0a77c','#986b4f','#623f31'],B:['#796053','#493632','#342524'],
    C:['#bbb5bd','#8c8492','#655c6a'],D:['#f3b467','#c9793e','#955322'],
    E:['#c5a287','#96715e','#765043'],F:['#ffc578','#e9974c','#aa5c2e'],
    G:['#9a7160','#634639','#493129'],H:[light,shade,dark]
  };
  const [top,base,ink]=colors[id];
  const length=id==='A'?1.48:id==='E'?1.09:id==='F'?.29:.57;
  const points=square?[[.97,-.085],[1.43,.146],[1.377,.85],[1.090,1.12],[.921,1.29],[.697,1.317],[.646,1.072]]:
    [[.133,-.211],[.44,-.116],[.346,.302],[-length*.43,.292],
    [-length*.86,.276],[-length-.224,.142],[-length+.018,-.046]];
  const width=square?1.16:length+.74,height=square?2:1;
  const left=square?.34:.48-width,topEdge=-.5;
  const canvas=surface(Math.ceil(width*PX),height*PX),ctx=canvas.getContext('2d');
  ctx.scale(canvas.width/width,PX);ctx.translate(-left,-topEdge);ctx.lineCap='round';ctx.lineJoin='round';
  const spine=new THREE.CurvePath(),handles=points.map(([x,y])=>new THREE.Vector2(x,y));
  spine.add(new THREE.CubicBezierCurve(...handles.slice(0,4)));
  spine.add(new THREE.CubicBezierCurve(...handles.slice(3,7)));
  const samples=Array.from({length:57},(_,i)=>{
    const t=i/56,center=spine.getPoint(t),tangent=spine.getTangent(t);
    const r=(square?.156:fluff?.142:.115)*(1-.50*t)+Math.sin(t*Math.PI)*(fluff?.046:.022);
    const normal=new THREE.Vector2(-tangent.y,tangent.x);
    return {center,tangent,r,edge:k=>center.clone().addScaledVector(normal,r*k)};
  });
  const tip=samples.at(-1),path=new Path2D();
  path.moveTo(...samples[0].edge(-1));
  for(const sample of samples.slice(1))path.lineTo(...sample.edge(-1));
  const cap=tip.tangent.clone().multiplyScalar(tip.r*1.34);
  path.bezierCurveTo(...tip.edge(-1).add(cap),...tip.edge(1).add(cap),...tip.edge(1));
  for(const sample of samples.slice(0,-1).reverse())path.lineTo(...sample.edge(1));
  ctx.shadowColor='#4d241983';ctx.shadowBlur=.046*PX;ctx.shadowOffsetY=.034*PX;
  ctx.fillStyle=base;ctx.fill(path);ctx.shadowColor='transparent';
  ctx.save();ctx.clip(path);
  const trace=(edge,start,end,color,size)=>{
    ctx.strokeStyle=color;ctx.lineWidth=size;
    ctx.beginPath();ctx.moveTo(...samples[start].edge(edge));
    for(let i=start+1;i<=end;i++)ctx.lineTo(...samples[i].edge(edge));
    ctx.stroke();
  };
  trace(.24,0,56,top+'91',square?.195:.135);
  trace(.58,2,54,top+'93',.054);
  if(id==='A'||id==='F'||id==='D'){
    const bands=id==='A'?[7,15,22,29,36,43,50]:[10,23,35,47];
    for(const i of bands){
      const {edge,center,tangent}=samples[i];
      ctx.strokeStyle=(id==='D'?dark:ink)+'b9';ctx.lineWidth=id==='A'?.091:.066;
      ctx.beginPath();ctx.moveTo(...edge(-1.1));ctx.quadraticCurveTo(...center.clone().addScaledVector(tangent,.079),...edge(1.1));ctx.stroke();
    }
  }
  if(id==='B'||id==='D'||id==='E')wash(ctx,tip.center.x,tip.center.y,.224,.246,.43,'#fff3df',1);
  trace(.42,4,43,'#fff5dc28',.014);
  if(fluff){
    for(let i=8;i<52;i+=5){
      ctx.strokeStyle=ink+'9d';ctx.lineWidth=.010;
      curve(ctx,[[...samples[i].edge(-.82)],[...samples[i+3].edge(-.50)],[...samples[i+4].edge(.04)],[...samples[i+5].edge(.37)]]);
    }
  }
  grain(ctx);ctx.restore();ctx.lineWidth=.015;ctx.strokeStyle=ink+'be';ctx.stroke(path);
  // Feather the open base where it grows out of the flank.
  const fade=ctx.createRadialGradient(...points[0],square?.126:.081,...points[0],square?.38:.26);
  fade.addColorStop(0,'#0000');fade.addColorStop(1,'#000');ctx.globalCompositeOperation='destination-in';
  ctx.fillStyle=fade;ctx.fillRect(left,topEdge,width,height);
  const cx=left+width/2,cy=topEdge+height/2;
  return {canvas,x:(square?0:w-1)+cx,y:(square?0:h-1)+cy,width,height,
    anchorX:points[0][0]-cx,anchorY:points[0][1]-cy};
}

// Positions in the portrait atlas. The bottom of the nose anchors the muzzle.
const NOSE={A:[219,320],B:[584,313],C:[957,315],D:[1334,314],E:[218,739],F:[591,722],G:[960,745],H:[1332,731]};

// Blend the fur surrounding each feature in two dimensions. Separate vertical
// samples would drag the nose or the dark rim of an eye down the cheek.
function restorePigment(data,[cx,cy,rx,ry],nose){
  const {width,data:pixels}=data,samples=[];
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24,u=Math.cos(a),v=Math.sin(a);
    const x=Math.round(cx+(rx+1)*u),y=Math.round(cy+(ry+1)*v);
    if(nose&&y<nose[1]+3&&Math.abs(x-nose[0])<18)continue;
    const p=(y*width+x)*4;
    samples.push([u,v,pixels[p],pixels[p+1],pixels[p+2]]);
  }
  for(let y=cy-ry;y<=cy+ry;y++)for(let x=cx-rx;x<=cx+rx;x++){
    const u=(x-cx)/rx,v=(y-cy)/ry,r=u*u+v*v;
    if(r>=1||(nose&&y<nose[1]&&Math.abs(x-nose[0])<14))continue;
    let w=0,red=0,green=0,blue=0;
    for(const s of samples){
      const weight=1/((u-s[0])**2+(v-s[1])**2+.04);
      w+=weight;red+=weight*s[2];green+=weight*s[3];blue+=weight*s[4];
    }
    const p=(y*width+x)*4,opacity=THREE.MathUtils.smoothstep(1-r,0,.30);
    const noise=((Math.imul(x*1529+y*2029,2654435761)>>>27)-16)*.48;
    pixels[p]+=(red/w+noise-pixels[p])*opacity;
    pixels[p+1]+=(green/w+noise-pixels[p+1])*opacity;
    pixels[p+2]+=(blue/w+noise-pixels[p+2])*opacity;
  }
}

function drawEyes(ctx,p,kind){
  const {id,info,areas}=p;
  for(const [index,[x,y,rx]] of areas.eyes.entries()){
    const side=index===0?-1:1;
    ctx.save();ctx.translate(x,y);ctx.scale(side,1);
    const span=Math.min(30,rx*.76);
    if(kind==='held'||kind==='selected'){
      const w=id==='B'?19:id==='C'?24:22,h=kind==='selected'?8:w*(id==='A'?.84:1.02);
      const disc=(cx,cy,rx,ry,fill)=>{
        ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();
      };
      disc(0,0,w,h,INK);disc(0,1,w*.86,h*.86,info.iris);
      disc(-2,-1,w*.68,h*.82,'#402a23');
      disc(-side*w*.30,-h*.38,4.6,Math.min(h*.33,4.6),'#fff9e9');
      if(kind==='held')disc(side*w*.34,h*.24,2.1,2.1,'#fff2dc');
    }else if(kind==='content'){
      curve(ctx,[[-span,3],[-span*.62,-12],[span*.60,-14],[span,3]]);
    }else if(kind==='unhappy'){
      curve(ctx,[[-span,-5],[-span*.56,12],[span*.56,10],[span,5]]);
      ctx.lineWidth=4;curve(ctx,[[-span*.47,-16],[-span*.19,-12],[span*.28,-14],[span*.51,-22]]);
    }else curve(ctx,[[-span,-2],[-span*.4,9],[span*.45,10],[span,-2]]);
    ctx.restore();
  }
}

function drawMuzzle(ctx,p,kind){
  const {areas,info,id}=p,[x,y]=areas.nose;
  const span=id==='B'||id==='G'?21:28;
  ctx.save();ctx.translate(x,y);ctx.lineWidth=4.8;
  curve(ctx,[[0,-1],[0,1],[0,4],[0,7]]);
  if(kind==='unhappy'){
    curve(ctx,[[-18,20],[-10,6],[10,6],[18,20]]);
  }else{
    if(kind==='selected'||kind==='held'){
      const w=kind==='held'?11:17,h=(kind==='held'?22:31)*info.opening;
      ctx.beginPath();ctx.moveTo(-w,13);ctx.quadraticCurveTo(0,8,w,13);
      ctx.bezierCurveTo(w*.8,13+h,-w*.8,13+h,-w,13);ctx.fillStyle='#783e31';ctx.fill();
      ctx.save();ctx.clip();ctx.fillStyle='#f1a08a';
      ctx.beginPath();ctx.ellipse(2,13+h*.68,w,h*.34,0,0,2*Math.PI);ctx.fill();ctx.restore();
    }
    for(const side of[-1,1])curve(ctx,[[0,6],[side*5,17],[side*span*.79,21],[side*span,10]]);
  }
  ctx.restore();
}

function faceArt(p,kind){
  const {head,info}=p,canvas=surface(head.width,head.height),ctx=canvas.getContext('2d');
  if(!p.areas){
    const [x,y]=info.frame,relative=([cx,cy,...size])=>[cx-x,cy-y,...size];
    p.areas={eyes:info.eyes.map(relative),mouth:relative(info.mouth),nose:relative(NOSE[p.id])};
    ctx.drawImage(head,0,0);
    const data=ctx.getImageData(0,0,head.width,head.height);
    restorePigment(data,p.areas.mouth,p.areas.nose);
    p.muzzle=surface(head.width,head.height);p.muzzle.getContext('2d').putImageData(data,0,0);
    for(const eye of p.areas.eyes)restorePigment(data,eye);
    p.clean=surface(head.width,head.height);p.clean.getContext('2d').putImageData(data,0,0);
  }
  // Keep the illustrator's wink, sly glance and smile for greetings.
  const paintedEyes=kind==='selected'&&p.id!=='H';
  ctx.drawImage(paintedEyes?p.muzzle:p.clean,0,0);
  ctx.strokeStyle=INK;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=6;
  if(!paintedEyes)drawEyes(ctx,p,kind);
  drawMuzzle(ctx,p,kind);
  return canvas;
}

function texture(canvas){
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;return map;
}

function plane(map,width,height){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map,transparent:true,alphaTest:.017,depthWrite:false,toneMapped:false}));
  mesh.rotation.x=-Math.PI/2;mesh.raycast=()=>{};return mesh;
}

export class IllustratedCats{
  constructor(config,atlas){this.config=config;this.atlas=atlas;this.paintings=new Map();}

  painting(id){
    if(this.paintings.has(id))return this.paintings.get(id);
    const info=CHARACTER[id],[x,y,w,h]=info.frame,head=surface(w,h);
    head.getContext('2d').drawImage(this.atlas,x,y,w,h,0,0,w,h);
    const cat=this.config.cats[id],cells=this.config.shapes[cat.shape],frame=dimensions(cells);
    const square=cat.shape==='O4',headWidth=square?1.31:Math.min(1.04,1.024*w/h);
    const body=bodyArt(id,cells),tail=tailArt(id,frame.width,frame.height,square);
    const painting={id,info,head,body,tail:tail.canvas,frame,cells,headWidth,headHeight:headWidth*h/w,
      headX:square?.25:frame.height===1?.035:0,headY:square?.55:frame.height===1?.01:.046,
      headTurn:({A:-.08,B:.08,C:-.10,D:.08,E:.09,F:-.045,G:-.09,H:.08})[id],
      tailX:tail.x,tailY:tail.y,tailWidth:tail.width,tailHeight:tail.height,
      tailAnchor:tail,faces:new Map([['neutral',head]]),maps:new Map([['neutral',texture(head)]]),bodyMap:texture(body),tailMap:texture(tail.canvas)};
    this.paintings.set(id,painting);return painting;
  }

  face(painting,kind){
    if(painting.faces.has(kind))return painting.faces.get(kind);
    const image=faceArt(painting,kind);
    painting.faces.set(kind,image);return image;
  }

  makeModel(id){
    const painting=this.painting(id),appearance=this.config.cats[id].appearance;
    const root=new THREE.Group(),inner=new THREE.Group(),head=new THREE.Group(),tail=new THREE.Group();
    root.add(inner);inner.add(head,tail);
    const body=plane(painting.bodyMap,painting.frame.width,painting.frame.height);
    body.position.set((painting.frame.width-1)/2,0,(painting.frame.height-1)/2);inner.add(body);
    const tailMesh=plane(painting.tailMap,painting.tailWidth,painting.tailHeight);
    const tailDx=painting.tailAnchor.anchorX,tailDy=painting.tailAnchor.anchorY;
    tailMesh.position.set(-tailDx,0,-tailDy);
    tail.add(tailMesh);tail.position.set(painting.tailX+tailDx,.055,painting.tailY+tailDy);
    const headMesh=plane(painting.maps.get('neutral'),painting.headWidth,painting.headHeight);
    head.add(headMesh);head.position.set(painting.headX,.115,painting.headY);
    root.userData={id,breed:this.config.cats[id].breed,...appearance,painting,inner,head,headMesh,tail,layers:[body,tailMesh,headMesh],faceState:'neutral',eyeScale:1,
      rotation:0,baseHeight:.255,landingAge:1,rejectAge:1,reaction:null,seed:id.charCodeAt(0),targetX:0,targetZ:0};
    return root;
  }

  poseFace(data,expression,strength){
    const kind=expression&&strength>.15?expression:'neutral';
    data.eyeScale=kind==='held'?1.21:kind==='sleep'?0:kind==='content'?.18:kind==='unhappy'?.46:1;
    if(data.faceState===kind)return;
    if(!data.painting.maps.has(kind))data.painting.maps.set(kind,texture(this.face(data.painting,kind)));
    data.headMesh.material.map=data.painting.maps.get(kind);data.faceState=kind;
  }

  disposeModel(model){
    model.traverse(part=>{part.geometry?.dispose();part.material?.dispose();});
  }

  drawThumbnail(canvas,id,rotation,kind='neutral',tilt=0,portrait=false){
    const p=this.painting(id),{width,height,angle,x,y}=spritePose(p,rotation);
    const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);
    const image=this.face(p,kind);
    ctx.save();
    if(portrait){
      const ratio=Math.min(canvas.width*.96/image.width,canvas.height*.96/image.height);
      const w=image.width*ratio,h=image.height*ratio;
      ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
    }else{
      const scale=Math.min(canvas.width/(width+.12),canvas.height/(height+.14));
      ctx.translate((canvas.width-(width-1)*scale)/2,(canvas.height-(height-1)*scale)/2);ctx.scale(scale,scale);
      ctx.translate(x,y);ctx.rotate(angle);
      ctx.drawImage(p.body,-.5,-.5,p.frame.width,p.frame.height);
      ctx.drawImage(p.tail,p.tailX-p.tailWidth/2,p.tailY-p.tailHeight/2,p.tailWidth,p.tailHeight);
      ctx.translate(p.headX,p.headY);ctx.rotate(p.headTurn+tilt-angle);
      ctx.drawImage(image,-p.headWidth/2,-p.headHeight/2,p.headWidth,p.headHeight);
    }
    ctx.restore();
  }
}
