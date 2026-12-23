import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CAT_LOOKS} from './cat-looks.mjs';
import {coatMaterial} from './cat-coat.mjs';

// Appearance is independent of puzzle cells, placement and preferences.
const palettes=Object.fromEntries(Object.entries(CAT_LOOKS).map(([id,look])=>[id,look.palette]));
const mats=new Map(),cache=new Map();
const unitSphere=new THREE.SphereGeometry(1,20,12);
const furMaterial=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.58,depthWrite:false});
const whiskerMaterial=new THREE.LineBasicMaterial({color:'#eee6d5',transparent:true,opacity:.66});
const eyeMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.28});
function furBump(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),r=rng(807);
  ctx.fillStyle='#888';ctx.fillRect(0,0,256,256);
  for(let i=0;i<9200;i++){
    const x=r()*256,y=r()*256,length=2+r()*7,drift=.9*Math.sin(y/27)+.6*Math.cos(x/31);
    ctx.strokeStyle=i%2?'#969696':'#777777';ctx.lineWidth=.35+r()*.6;
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+drift*.55,y+length*.55,x+drift,y+length);ctx.stroke();
  }
  const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);return t;
}
const bumpTexture=furBump();
function material(color,roughness=.9){
  const key=color+roughness;if(!mats.has(key))mats.set(key,new THREE.MeshStandardMaterial({color,roughness}));return mats.get(key);
}
const ink=material('#3e3633'),white=material('#fff9ee',.25),pink=material('#d8a29b');
function rng(seed){let n=seed;return()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};}
function coat(id,x,y,z,face=false){
  const p=palettes[id],look=CAT_LOOKS[id];let color=p.base;
  if(look.coat==='tabby'||look.coat==='ginger'){
    const bands=Math.sin(x*12.6+Math.abs(z)*3.5+Math.sin(y*7)*.5);
    if(bands>.66&&(!face||z<-.04||Math.abs(x)>.27))color=new THREE.Color(p.base).lerp(new THREE.Color(p.dark),look.coat==='tabby'?.88:.70).getStyle();
    if(face&&z>.18&&Math.abs(x)<.26)color=p.light;
  }
  if(look.coat==='cow'){
    const spot=Math.sin(x*3.8+.8)+Math.cos(z*4.1-x*.7)+Math.sin(y*6)*.35;
    if(face?(z<.1&&Math.abs(x)>.055+Math.max(0,z)*.5):spot>.38)color=p.dark;
  }
  if(look.coat==='calico'){
    const patch=Math.sin(x*3.6+z*1.8)+Math.cos(z*4.7-y*2);
    color=patch>.65?p.dark:patch<-.25?p.orange:p.base;
    if(face){color=x<-.10?p.orange:x>.1&&z<.15?p.dark:p.base;}
  }
  if(look.coat==='bicolor'){
    if(face)color=z<.15&&Math.abs(x)>.06+Math.max(0,z)*.8?p.dark:p.light;
    else if(x>1.55)color=new THREE.Color(p.base).lerp(new THREE.Color(p.dark),Math.min(.65,(x-1.55)*.5)).getStyle();
  }
  if(look.coat==='point'){
    if(face)color=p.dark;
    else{
      const point=Math.max(y<.22?.65:0,Math.max(0,1-Math.hypot(x,z)/.66)*.8);
      color=new THREE.Color(p.base).lerp(new THREE.Color(p.dark),point).getStyle();
    }
  }
  const c=new THREE.Color(color),noise=Math.sin(x*153+Math.sin(z*218)+y*173)*.025;
  c.offsetHSL(0,0,noise);return c;
}
function paint(geometry,id,face=false){
  geometry.setAttribute('coatPosition',geometry.attributes.position.clone());return geometry;
}
function ellipse(parent,mat,x,y,z,sx,sy,sz){
  const mesh=new THREE.Mesh(unitSphere,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function stroke(parent,points,mat,radius=.01){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(8,points.length*3),radius,6,false),mat);mesh.castShadow=true;parent.add(mesh);return mesh;
}
function compact(group){
  const batches=new Map();
  for(const child of [...group.children]){
    if(!child.isMesh)continue;
    child.updateMatrix();let geo=child.geometry.clone().applyMatrix4(child.matrix);
    if(geo.index){const flat=geo.toNonIndexed();geo.dispose();geo=flat;}
    if(!batches.has(child.material))batches.set(child.material,[]);batches.get(child.material).push({child,geo});
  }
  for(const[mat,batch]of batches){
    if(batch.length<2){batch[0].geo.dispose();continue;}
    const merged=mergeGeometries(batch.map(x=>x.geo));batch.forEach(x=>x.geo.dispose());
    if(!merged)continue;
    for(const{child}of batch){group.remove(child);if(child.geometry!==unitSphere&&![...cache.values()].includes(child.geometry))child.geometry.dispose();}
    const mesh=new THREE.Mesh(merged,mat);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
}
function compactEye(group){
  const pieces=[];
  for(const child of [...group.children]){
    child.updateMatrix();let geo=child.geometry.clone().applyMatrix4(child.matrix);
    if(geo.index){const flat=geo.toNonIndexed();geo.dispose();geo=flat;}
    const colors=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<geo.attributes.position.count;i++)child.material.color.toArray(colors,i*3);
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));pieces.push(geo);group.remove(child);
    if(child.geometry!==unitSphere)child.geometry.dispose();
  }
  const merged=mergeGeometries(pieces);pieces.forEach(geo=>geo.dispose());
  const mesh=new THREE.Mesh(merged,eyeMaterial);mesh.receiveShadow=true;group.add(mesh);
}
// Follow exposed cell edges so recesses stay open on the model and its thumbnail.
function footprintBody(cells){
  const occupied=new Set(cells.map(([x,z])=>x+','+z)),edges=new Map();
  for(const [x,z] of cells){
    const corners=[[x-.5,z-.5],[x+.5,z-.5],[x+.5,z+.5],[x-.5,z+.5]];
    for(const [i,[dx,dz]] of [[0,[0,-1]],[1,[1,0]],[2,[0,1]],[3,[-1,0]]]){
      if(!occupied.has((x+dx)+','+(z+dz)))edges.set(corners[i].join(','),corners[(i+1)%4]);
    }
  }
  const start=[...edges.keys()][0],outline=[start.split(',').map(Number)];
  for(let next=edges.get(start);next.join(',')!==start;next=edges.get(next.join(',')))outline.push(next);
  const profile=new THREE.Shape();
  for(const [i,corner] of outline.entries()){
    const before=outline[(i+outline.length-1)%outline.length],after=outline[(i+1)%outline.length];
    const [x,z]=corner;
    const a=[x+(before[0]-x)*.22,z+(before[1]-z)*.22],b=[x+(after[0]-x)*.22,z+(after[1]-z)*.22];
    if(i===0)profile.moveTo(a[0],-a[1]);else profile.lineTo(a[0],-a[1]);
    profile.quadraticCurveTo(x,-z,b[0],-b[1]);
  }
  profile.closePath();
  const geometry=new THREE.ExtrudeGeometry(profile,{depth:.32,bevelEnabled:true,bevelSegments:5,bevelThickness:.20,bevelSize:-.09,curveSegments:5});
  geometry.rotateX(-Math.PI/2);geometry.translate(0,.22,0);
  return geometry;
}
function bodyGeometry(shape,cells,id,shaped){
  const key=id+shape;if(cache.has(key))return cache.get(key);
  const maxX=Math.max(...cells.map(c=>c[0]));let geo,spine;
  if(shaped){
    geo=footprintBody(cells);
  }else if(shape==='O4'){
    geo=new THREE.SphereGeometry(1,48,30);geo.scale(.94,.50,.93);geo.translate(.5,.47,.5);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const tuck=Math.exp(-((x-.37)**2+(z-.99)**2)/.24)*Math.max(0,(y-.47)/.50)*.12;
      pos.setY(i,y-tuck);
    }
    geo.computeVertexNormals();
  }else if(shape.startsWith('I')){
    const curve=new THREE.LineCurve3(new THREE.Vector3(0,0,0),new THREE.Vector3(maxX,0,0));
    spine=new THREE.LineCurve3(new THREE.Vector3(0,.41,0),new THREE.Vector3(maxX,.41,0));
    const tube=new THREE.TubeGeometry(curve,maxX*24,.445,30,false),a=new THREE.SphereGeometry(.445,30,20),b=a.clone();b.translate(maxX,0,0);
    geo=mergeGeometries([tube,a,b]);tube.dispose();a.dispose();b.dispose();geo.scale(1,.91,1);geo.translate(0,.41,0);
  }else{
    const curve=new THREE.CatmullRomCurve3(cells.map(([x,z])=>new THREE.Vector3(x,.4,z)),false,'centripetal');spine=curve;
    const tube=new THREE.TubeGeometry(curve,64,.437,30,false);const a=new THREE.SphereGeometry(.437,30,20),b=a.clone();
    a.translate(cells[0][0],.4,cells[0][1]);b.translate(cells.at(-1)[0],.4,cells.at(-1)[1]);
    geo=mergeGeometries([tube,a,b]);tube.dispose();a.dispose();b.dispose();
  }
  if(spine){
    // Shape the same surface into shoulders, a softer waist and tucked haunches.
    // The puzzle footprint and mesh resolution stay independent of these details.
    const samples=spine.getPoints(64),pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);let nearest=0,distance=Infinity;
      for(let j=0;j<samples.length;j++){const c=samples[j],d=(x-c.x)**2+(z-c.z)**2;if(d<distance){distance=d;nearest=j;}}
      const c=samples[nearest],t=nearest/64;
      const profile=.92+.10*Math.exp(-(((t-.20)/.18)**2))+.11*Math.exp(-(((t-.82)/.19)**2));
      pos.setXYZ(i,c.x+(x-c.x)*profile,c.y+(y-c.y)*.88+.035*Math.sin(t*Math.PI),c.z+(z-c.z)*profile);
    }
    geo.computeVertexNormals();
  }
  paint(geo,id);cache.set(key,geo);return geo;
}
function furOn(parent,geo,id,count,face=false,long=false,offset=null,part='body'){
  const key='fur:'+id+':'+part+':'+face+':'+long;let fur=cache.get(key);
  if(!fur){
    const pos=geo.attributes.position,norm=geo.attributes.normal,indices=geo.index,triangles=(indices?.count??pos.count)/3;
    const r=rng(id.charCodeAt(0)*547+(face?1:0)),vertices=[],colors=[];
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3(),v=new THREE.Vector3();
    const areas=[];let totalArea=0;
    for(let t=0;t<triangles;t++){
      const ix=[0,1,2].map(j=>indices?indices.getX(t*3+j):t*3+j);
      a.fromBufferAttribute(pos,ix[0]);b.fromBufferAttribute(pos,ix[1]);c.fromBufferAttribute(pos,ix[2]);
      totalArea+=b.sub(a).cross(c.sub(a)).length();areas.push(totalArea);
    }
    for(let i=0;i<count;i++){
      const sample=r()*totalArea;let low=0,high=triangles-1;
      while(low<high){const mid=(low+high)>>>1;if(areas[mid]<sample)low=mid+1;else high=mid;}
      const t=low*3,ix=[0,1,2].map(j=>indices?indices.getX(t+j):t+j);
      let u=r(),w=r();if(u+w>1){u=1-u;w=1-w;}
      a.fromBufferAttribute(pos,ix[0]);b.fromBufferAttribute(pos,ix[1]);c.fromBufferAttribute(pos,ix[2]);
      v.copy(a).multiplyScalar(1-u-w).addScaledVector(b,u).addScaledVector(c,w);
      n.fromBufferAttribute(norm,ix[0]).multiplyScalar(1-u-w);a.fromBufferAttribute(norm,ix[1]);b.fromBufferAttribute(norm,ix[2]);n.addScaledVector(a,u).addScaledVector(b,w).normalize();
      if(n.y<-.15)continue;
      const cheek=face?Math.max(0,Math.abs(v.x)-.23)*4:0;
      const len=(long?.028:.009)+r()*(long?.035:.009)+cheek*.019;
      const col=coat(id,v.x,v.y,v.z,face);
      const flow=face?new THREE.Vector3(v.x*1.9,-.23,-.15):new THREE.Vector3(.66,-.14,.12+Math.sin(v.x*1.25)*.37);
      flow.addScaledVector(n,-flow.dot(n)).multiplyScalar(long?.067:.034);
      const mid=v.clone().addScaledVector(n,len*.65).addScaledVector(flow,.35),tip=v.clone().addScaledVector(n,len).add(flow);
      vertices.push(v.x,v.y,v.z,mid.x,mid.y,mid.z,mid.x,mid.y,mid.z,tip.x,tip.y,tip.z);
      col.multiplyScalar(.94+r()*.14);
      for(const alpha of[.46,.26,.26,0])colors.push(col.r,col.g,col.b,alpha);
    }
    fur=new THREE.BufferGeometry();fur.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));fur.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));cache.set(key,fur);
  }
  const strands=new THREE.LineSegments(fur,furMaterial);strands.raycast=()=>{};if(offset)strands.position.copy(offset);parent.add(strands);
}
function ear(parent,id,side,x,z){
  const p=palettes[id],look=CAT_LOOKS[id],outer=['blue','solid-white','ginger'].includes(look.coat)?p.base:look.coat==='calico'?(side<0?p.orange:p.dark):p.dark;
  const shape=new THREE.Shape();shape.moveTo(-.145,0);shape.quadraticCurveTo(-.16,.12,-.045,.275);shape.quadraticCurveTo(-.008,.318,.035,.265);shape.quadraticCurveTo(.13,.11,.15,.015);shape.closePath();
  const group=new THREE.Group();group.position.set(x+side*.27,.94,z-.21);group.rotation.set(-1.10,side*.12,-side*.18);parent.add(group);
  const earScale=id==='G'?1.10:id==='H'?.72:roundEarScale(look);group.scale.setScalar(earScale);
  const geo=new THREE.ExtrudeGeometry(shape,{depth:.065,bevelEnabled:true,bevelSegments:3,bevelSize:.028,bevelThickness:.028,curveSegments:7});
  const mesh=new THREE.Mesh(geo,material(outer));mesh.castShadow=true;group.add(mesh);
  const inside=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.008,bevelEnabled:true,bevelSegments:2,bevelSize:.012,bevelThickness:.008,curveSegments:7}),pink);inside.position.set(0,.035,.096);inside.scale.set(.58,.61,1);group.add(inside);
  const fibers=[];
  for(let i=0;i<15;i++){
    const spread=(i-7)*.009,curve=Math.sin(i*1.7)*.012;
    fibers.push(spread,.071,.112,spread*.65+curve,.16+Math.abs(spread)*.32,.117);
  }
  const fiberGeo=new THREE.BufferGeometry();
  fiberGeo.setAttribute('position',new THREE.Float32BufferAttribute(fibers,3));
  const earFur=new THREE.LineSegments(fiberGeo,whiskerMaterial);earFur.raycast=()=>{};group.add(earFur);
  group.updateMatrix();
  for(const child of [...group.children]){
    child.updateMatrix();child.geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(group.matrix,child.matrix));
    child.position.set(0,0,0);child.rotation.set(0,0,0);child.scale.set(1,1,1);parent.add(child);
  }
  parent.remove(group);
}
function roundEarScale(look){return look.face==='round'?.86:1;}
function face(parent,id,hx,hz){
  const p=palettes[id],look=CAT_LOOKS[id],head=new THREE.Group();head.position.set(hx,0,hz);parent.add(head);
  const round=look.face==='round'||look.face==='flat-round',long=look.fur==='long';
  const rx=id==='H'?.50:round?.49:id==='G'?.405:long?.475:id==='F'?.465:.45,ry=id==='H'?.34:round?.39:.37,rz=.425,headY=.68;
  const geo=new THREE.SphereGeometry(1,40,26);geo.scale(rx,ry,rz);paint(geo,id,true);
  const skull=new THREE.Mesh(geo,coatMaterial(id,true,bumpTexture));skull.position.y=headY;skull.castShadow=true;skull.receiveShadow=true;head.add(skull);
  furOn(head,geo,id,long?1400:900,true,long,new THREE.Vector3(0,headY,0),'head');
  const surface=(x,angle,lift=0)=>{
    const span=Math.sqrt(1-(x/rx)**2),y=ry*Math.cos(angle)*span,z=rz*Math.sin(angle)*span;
    const normal=new THREE.Vector3(x/(rx*rx),y/(ry*ry),z/(rz*rz)).normalize();
    return{point:new THREE.Vector3(x,headY+y,z).addScaledVector(normal,lift),normal};
  };
  const muzzle=look.coat==='point'?new THREE.Color(p.dark).lerp(new THREE.Color(p.light),.23).getStyle():p.light;
  for(const side of[-1,1]){
    ear(head,id,side,0,0);
    const m=surface(side*.087,id==='H'?.91:1.02,.005);
    const cheek=ellipse(head,material(muzzle),m.point.x,m.point.y,m.point.z,.14,.043,.095);
    cheek.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),m.normal);
    const pawColor=look.coat==='point'?p.dark:round?p.base:p.light;
    ellipse(head,material(pawColor),side*.185,.14,.35,.15,.11,.14);
    for(let i=0;i<2;i++)stroke(head,[[side*.185+(i-.5)*.048,.227,.39],[side*.185+(i-.5)*.048,.211,.46]],material(p.dark),.0025);
  }
  const eyeParts=[];
  const whiskers=[];
  for(const side of[-1,1]){
    const e=surface(side*(round?.185:.175),.55,.014),eye=new THREE.Group();eye.position.copy(e.point);eye.rotation.x=Math.atan2(e.normal.z,e.normal.y);head.add(eye);
    {
      ellipse(eye,material('#3b3631',.6),0,0,0,.091,.016,.068);
      ellipse(eye,material(p.eye,.28),0,.010,.002,.077,.011,.058);
      ellipse(eye,material('#24282a',.22),0,.020,.005,id==='A'?.018:.026,.008,.047);
      ellipse(eye,white,-.025,.028,-.020,.012,.005,.013);
      ellipse(eye,white,.022,.026,.025,.005,.003,.006);
      stroke(eye,[[-.085,.002,-.015],[-.035,.006,-.066],[.040,.006,-.061],[.084,.002,-.009]],material(p.dark),.007);
    }
    compactEye(eye);eyeParts.push(eye);
    for(let j=0;j<3;j++){
      const a=[side*.16,.88,.35],b=[side*.33,.86,.28+j*.05],c=[side*.48,.82,.22+j*.09];
      whiskers.push(...a,...b,...b,...c);
    }
  }
  const whiskerGeometry=new THREE.BufferGeometry();whiskerGeometry.setAttribute('position',new THREE.Float32BufferAttribute(whiskers,3));
  const whiskerLines=new THREE.LineSegments(whiskerGeometry,whiskerMaterial);whiskerLines.raycast=()=>{};head.add(whiskerLines);
  const noseShape=new THREE.Shape();noseShape.moveTo(-.043,0);noseShape.quadraticCurveTo(0,.018,.043,0);noseShape.lineTo(0,-.037);noseShape.closePath();
  const nosePoint=surface(0,id==='H'?.80:.88,.025);
  const nose=new THREE.Mesh(new THREE.ExtrudeGeometry(noseShape,{depth:.009,bevelEnabled:true,bevelSegments:2,bevelSize:.005,bevelThickness:.004}),material(p.nose,.56));nose.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),nosePoint.normal);nose.position.copy(nosePoint.point);head.add(nose);
  const expressions={};
  const faceLine=(group,points,radius=.007)=>stroke(group,points.map(([x,a])=>surface(x,a,.035).point.toArray()),ink,radius);
  const curious=look.face==='slender',gentle=long||round;
  for(const mood of ['idle','held','placed','blocked']){
    const group=new THREE.Group();head.add(group);expressions[mood]=group;
    if(mood==='held'){
      faceLine(group,[[-.032,1.04],[0,.99],[.032,1.04],[0,1.14],[-.032,1.04]],.008);
    }else if(mood==='blocked'){
      faceLine(group,[[-.064,1.115],[-.027,1.028],[.012,1.042],[.067,1.12]],.009);
    }else for(const side of [-1,1]){
      const smile=mood==='placed'?.105:curious?.063:.073;
      faceLine(group,[[0,.94],[0,1.00],[side*.047,1.095],[side*smile,mood==='placed'?1.003:1.055]]);
    }
    for(const side of [-1,1]){
      const height=mood==='held'?.29:mood==='blocked'?.355:mood==='placed'?.40:gentle?.38:.34;
      const tilt=mood==='blocked'?-.102:mood==='held'?.012:curious?.05:.020;
      faceLine(group,[[side*.110,height-tilt],[side*.174,height-.035],[side*.243,height+tilt]],.010);
    }
    compact(group);group.traverse(part=>{part.raycast=()=>{};part.castShadow=false;});
    group.visible=mood==='idle';
  }
  if(id==='A'||id==='F'){
    const stripe=material(p.dark);
    stroke(head,[[-.12,.995,-.12],[-.07,1.013,-.17],[0,1.023,-.12],[.07,1.013,-.17],[.12,.995,-.12]],stripe,.008);
  }
  if(long){
    const ruffGeo=new THREE.SphereGeometry(1,28,18);ruffGeo.scale(rx*1.03,.18,.40);paint(ruffGeo,id,true);
    const ruff=new THREE.Mesh(ruffGeo,coatMaterial(id,true,bumpTexture));ruff.position.set(0,.43,.025);ruff.castShadow=true;head.add(ruff);
    furOn(head,ruffGeo,id,1500,true,true,ruff.position,'ruff');
  }
  // Animate the head around its center rather than around the floor.
  for(const child of head.children)child.position.y-=headY;
  head.position.y=headY;
  return{head,eyeParts,expressions};
}
export function makeCat(config,id){
  const cat=config.cats[id],cells=config.shapes[cat.shape],p=palettes[id],look=CAT_LOOKS[id],long=look.fur==='long';
  const root=new THREE.Group(),inner=new THREE.Group();root.add(inner);
  const geo=bodyGeometry(cat.shape,cells,id,look.pose),body=new THREE.Mesh(geo,coatMaterial(id,false,bumpTexture));body.castShadow=true;body.receiveShadow=true;inner.add(body);
  furOn(inner,geo,id,long?4200:2600,false,long);
  const maxX=Math.max(...cells.map(c=>c[0]));let hx=0,hz=0;
  if(look.pose)[hx,hz]=look.pose.head;
  else if(cat.shape==='O4'){hx=.37;hz=.96;}
  const {head,eyeParts,expressions}=face(inner,id,hx,hz);
  if(cat.shape==='O4')head.position.y+=.22;
  if(look.pose){head.scale.setScalar(.80);head.position.y-=.09;}
  const tail=new THREE.Group();inner.add(tail);const tailMat=material(id==='E'||look.coat==='point'?p.dark:p.base);
  let points;
  if(look.pose){
    const [x,z]=look.pose.tail;
    points=[[x-.20,.60,z],[x-.04,.72,z-.25],[x+.23,.71,z-.21],[x+.25,.58,z+.09],[x+.12,.61,z+.19]];
  }else if(cat.shape==='O4')points=[[1.12,.69,.07],[1.30,.68,.38],[1.26,.68,.93],[1.02,.69,1.22],[.87,.71,1.06]];
  else if(cat.shape.startsWith('L')){const[x,z]=cells.at(-1);points=[[x-.20,.56,z+.12],[x+.07,.62,z+.27],[x+.28,.62,z+.10],[x+.18,.63,z-.09]];}
  else points=[[maxX-.25,.68,-.13],[maxX+.15,.62,-.08],[maxX+.20,.62,.23],[maxX-.10,.65,.28],[maxX-.40,.67,.17]];
  const curve=new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a)));
  const radius=long?.16:cat.shape==='O4'?.14:.115,tailGeo=new THREE.TubeGeometry(curve,32,radius,10,false),tailPos=tailGeo.attributes.position;
  const coatCoords=new Float32Array(tailPos.count*3);
  for(let i=0;i<tailPos.count;i++){
    const t=Math.floor(i/11)/32,center=curve.getPoint(t),factor=1-.68*t**3;
    const point=new THREE.Vector3().fromBufferAttribute(tailPos,i).sub(center).multiplyScalar(factor).add(center);
    tailPos.setXYZ(i,point.x,point.y,point.z);coatCoords.set([t*1.75,.4,0],i*3);
  }
  tailGeo.computeVertexNormals();
  const striped=id==='A'||id==='F';
  if(striped)tailGeo.setAttribute('coatPosition',new THREE.BufferAttribute(coatCoords,3));
  const tailMesh=new THREE.Mesh(tailGeo,striped?coatMaterial(id,false,bumpTexture):tailMat);tailMesh.castShadow=true;tailMesh.receiveShadow=true;tail.add(tailMesh);
  const tailRoot=curve.getPoint(0);ellipse(tail,tailMat,tailRoot.x,tailRoot.y,tailRoot.z,radius,radius,radius);
  const tip=curve.getPoint(1);ellipse(tail,tailMat,tip.x,tip.y,tip.z,radius*.33,radius*.33,radius*.33);
  furOn(tail,tailGeo,id,long?1000:500,false,long,null,'tail');
  compact(head);compact(tail);
  for(const child of tail.children)child.position.sub(tailRoot);
  tail.position.copy(tailRoot);
  root.traverse(o=>{o.userData.catId=id;});
  root.userData={id,breed:look.breed,coat:look.coat,fur:look.fur,face:look.face,inner,head,tail,eyeParts,expressions,expression:'idle',rotation:0,baseHeight:.255,landingAge:1,rejectAge:1,seed:id.charCodeAt(0),targetX:0,targetZ:0};return root;
}
export function disposeCat(model){
  const shared=new Set([unitSphere,...cache.values()]);model.traverse(o=>{if(o.geometry&&!shared.has(o.geometry))o.geometry.dispose();});
}

export function setCatExpression(model,mood,blink=1){
  const d=model.userData,look=CAT_LOOKS[d.id];
  if(d.expression!==mood){
    d.expressions[d.expression].visible=false;
    d.expressions[mood].visible=true;
    d.expression=mood;
  }
  const resting=d.id==='H'?.47:look.fur==='long'?.72:look.face==='slender'?.89:1;
  const opening=mood==='held'?1.27:mood==='placed'?.45:mood==='blocked'?.58:resting;
  for(const eye of d.eyeParts){
    eye.scale.x=mood==='held'?1.08:mood==='blocked'?.91:1;
    eye.scale.z=opening*blink;
  }
}
