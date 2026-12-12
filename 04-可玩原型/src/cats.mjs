import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CAT_FEATURES,CAT_LOOKS} from './cat-looks.mjs';
import {coatMaterial} from './cat-coat.mjs';

// Appearance is independent of puzzle cells, placement and preferences.
const palettes=Object.fromEntries(Object.entries(CAT_LOOKS).map(([id,look])=>[id,look.palette]));
const mats=new Map(),cache=new Map();
const unitSphere=new THREE.SphereGeometry(1,16,12);
const furMaterial=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.83,depthWrite:false});
const whiskerMaterial=new THREE.LineBasicMaterial({color:'#f8ede4',transparent:true,opacity:.62});
const eyeMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.28});
function furBump(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),r=rng(807);
  ctx.fillStyle='#888';ctx.fillRect(0,0,256,256);
  for(let i=0;i<14500;i++){
    const x=r()*256,y=r()*256,length=2+r()*7,sway=Math.sin(x/21+y/19)*2;
    ctx.strokeStyle=i%2?'#9f9f9f':'#727272';ctx.lineWidth=.60;
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x-sway*.4,y+length*.65,x+sway,y+length);ctx.stroke();
  }
  const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);return t;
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
    const bands=Math.sin(x*10.8+Math.abs(z)*6+Math.sin(y*5.8+z*3.2)*.78);
    if(bands>.62&&(!face||z<-.04||Math.abs(x)>.27))color=new THREE.Color(p.base).lerp(new THREE.Color(p.dark),look.coat==='tabby'?.71:.59).getStyle();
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
    if(face){
      const mask=.27+.73*THREE.MathUtils.smoothstep(z,.07,.29)*(1-THREE.MathUtils.smoothstep(Math.abs(x),.23,.37));
      color=new THREE.Color(p.base).lerp(new THREE.Color(p.dark),mask).getStyle();
    }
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
function cushionBody(){
  const geo=new THREE.SphereGeometry(1,44,28),positions=geo.attributes.position;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i),angle=Math.atan2(z,x),radius=Math.hypot(x,z);
    const side=component=>Math.sign(component)*Math.abs(component)**.78;
    const tuck=.09*Math.exp(-((x+.13)**2+(z-.59)**2)/.26)*Math.max(0,y);
    positions.setXYZ(i,.5+.91*radius*side(Math.cos(angle)),.38+y*(y>0?.50:.34)-tuck,.5+.91*radius*side(Math.sin(angle)));
  }
  return geo;
}

function sleepingBody(cells,id){
  // Bend the spine within the occupied cells, then sweep closed cross sections along it.
  const path=new THREE.CurvePath(),points=cells.map(([x,z])=>new THREE.Vector3(x,0,z));
  let start=points[0];
  for(let i=1;i<points.length-1;i++){
    const corner=points[i],before=corner.clone().lerp(points[i-1],.34),after=corner.clone().lerp(points[i+1],.34);
    path.add(new THREE.LineCurve3(start,before));
    path.add(new THREE.QuadraticBezierCurve3(before,corner,after));
    start=after;
  }
  path.add(new THREE.LineCurve3(start,points.at(-1)));
  const length=path.getLength(),cap=.42,radial=32,sections=Math.ceil((length+cap*2)*20);
  const positions=[],uvs=[],indices=[],plush=CAT_LOOKS[id].fur==='long';
  const bend=cells.every(([,z])=>z===0)?({E:.08,F:-.06}[id]??-.07):0;
  for(let i=0;i<=sections;i++){
    const distance=(length+cap*2)*i/sections-cap,t=THREE.MathUtils.clamp(distance/length,0,1),center=path.getPoint(t);
    const tangent=path.getPoint(Math.min(1,t+.001)).sub(path.getPoint(Math.max(0,t-.001))).normalize();
    if(bend){
      center.z+=bend*Math.sin(t*Math.PI)**2;
      tangent.z+=bend*Math.sin(2*Math.PI*t)*Math.PI/length;
      tangent.normalize();
    }
    const extra=distance-t*length;
    center.addScaledVector(tangent,extra);
    const taper=Math.sqrt(Math.max(.00001,1-(extra/cap)**2));
    const shoulder=Math.exp(-(((t-.13)/.23)**2)),haunch=Math.exp(-(((t-.84)/.23)**2));
    const width=(.325+.107*shoulder+.135*haunch+(plush?.015:0))*taper;
    const top=(.365+.09*shoulder+.14*haunch)*taper;
    for(let j=0;j<radial;j++){
      const angle=j/radial*Math.PI*2-Math.PI/2,lateral=Math.cos(angle)*width,vertical=Math.sin(angle);
      positions.push(center.x-tangent.z*lateral,.35+vertical*(vertical>0?top:.318*taper),center.z+tangent.x*lateral);
      uvs.push(i/sections,j/radial);
      if(i===sections)continue;
      const a=i*radial+j,b=i*radial+(j+1)%radial;
      indices.push(a,a+radial,b,b,a+radial,b+radial);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);
  return geo;
}

function bodyGeometry(shape,cells,id){
  const key=id+shape;if(cache.has(key))return cache.get(key);
  const geo=shape==='O4'?cushionBody():sleepingBody(cells,id);
  geo.computeVertexNormals();paint(geo,id);cache.set(key,geo);return geo;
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
      if(n.y<-.20)continue;
      const side=1-Math.max(0,n.y),loft=face?1.15:1;
      const len=loft*((long?.023:.010)+r()**1.6*(long?.083:.043))*(.72+side*.41),col=coat(id,v.x,v.y,v.z,face);
      const curl=Math.sin(v.x*7+v.z*11)*.16;
      const flow=face?new THREE.Vector3(v.x*.94,-.28,v.z*.38):new THREE.Vector3(.38,-.23+n.y*.12,.16+curl);
      flow.addScaledVector(n,-flow.dot(n)).multiplyScalar(long?.235:.115);
      const mid=v.clone().addScaledVector(n,len*.72).addScaledVector(flow,.41),tip=v.clone().addScaledVector(n,len).add(flow);
      vertices.push(v.x,v.y,v.z,mid.x,mid.y,mid.z,mid.x,mid.y,mid.z,tip.x,tip.y,tip.z);
      col.multiplyScalar(1.05+r()*.21);
      for(const alpha of[.50,.30,.30,0])colors.push(col.r,col.g,col.b,alpha);
    }
    fur=new THREE.BufferGeometry();fur.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));fur.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));cache.set(key,fur);
  }
  const strands=new THREE.LineSegments(fur,furMaterial);strands.raycast=()=>{};if(offset)strands.position.copy(offset);parent.add(strands);
}
function ear(parent,id,side,headWidth,headY){
  const p=palettes[id],look=CAT_LOOKS[id];
  const darkened=new THREE.Color(p.dark).lerp(new THREE.Color(p.base),.18).getStyle();
  const outer=['blue','solid-white','ginger'].includes(look.coat)?p.base:look.coat==='calico'?(side<0?p.orange:darkened):darkened;
  const shape=new THREE.Shape();shape.moveTo(-.142,0);shape.bezierCurveTo(-.151,.095,-.11,.216,-.052,.286);shape.quadraticCurveTo(-.019,.326,.021,.281);shape.bezierCurveTo(.08,.23,.139,.11,.144,.011);shape.closePath();
  const group=new THREE.Group();group.position.set(side*headWidth*.60,headY+.275,-.163);
  group.rotation.set(-.95,side*.14,-side*.24);group.scale.setScalar(CAT_FEATURES[id].ears[side<0?0:1]);parent.add(group);
  const geo=new THREE.ExtrudeGeometry(shape,{depth:.05,bevelEnabled:true,bevelSegments:3,bevelSize:.042,bevelThickness:.034,curveSegments:7});
  const mesh=new THREE.Mesh(geo,material(outer));mesh.castShadow=true;group.add(mesh);
  const earTint=new THREE.Color(outer).lerp(new THREE.Color('#e7a49f'),.72).getStyle();
  const inside=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.009,bevelEnabled:true,bevelSegments:2,bevelSize:.017,bevelThickness:.009,curveSegments:7}),material(earTint));
  inside.position.set(0,.025,.081);inside.scale.set(.64,.66,1);group.add(inside);
  if(look.fur==='long')ellipse(group,material(p.light),0,.069,.106,.069,.074,.021).rotation.z=side*.35;
  group.updateMatrix();
  for(const part of [...group.children]){
    part.updateMatrix();
    if(part.geometry===unitSphere)part.geometry=unitSphere.clone();
    part.geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(group.matrix,part.matrix));
    part.position.set(0,0,0);part.rotation.set(0,0,0);part.scale.setScalar(1);parent.add(part);
  }
  parent.remove(group);
}

function cheekRuff(head,id,rx,headY){
  const features=CAT_FEATURES[id],long=CAT_LOOKS[id].fur==='long',tufts=[];
  const rows=long?[[.78,-.05,.21,.19,.135,.16],[.81,-.14,.13,.17,.13,.17],[.66,-.21,.26,.17,.18,.20],[.46,-.22,.34,.15,.14,.17]]:[[.83,-.07,.16,.130,.105,.145],[.81,-.14,.10,.108,.10,.14]];
  for(const side of[-1,1])for(const[x,y,z,w,h,d]of rows){
    const tuft=new THREE.SphereGeometry(1,15,10),vertices=tuft.attributes.position;
    for(let i=0;i<vertices.count;i++){
      const tx=vertices.getX(i),ty=vertices.getY(i),tz=vertices.getZ(i),taper=.90-side*tx*.24;
      vertices.setXYZ(i,tx*w*features.cheek,ty*h*taper,tz*d*taper);
    }
    tuft.rotateZ(-side*.40);tuft.rotateY(-side*.20);
    tuft.translate(side*x*rx,y,z);
    tufts.push(tuft);
  }
  const geometry=mergeGeometries(tufts);tufts.forEach(tuft=>tuft.dispose());
  geometry.computeVertexNormals();paint(geometry,id,true);
  const fluff=new THREE.Group();head.add(fluff);
  const offset=new THREE.Vector3(0,headY,0),mesh=new THREE.Mesh(geometry,coatMaterial(id,true,bumpTexture));
  mesh.position.copy(offset);mesh.receiveShadow=true;mesh.raycast=()=>{};fluff.add(mesh);
  furOn(fluff,geometry,id,long?1700:650,true,long,offset,'ruff');
}

const restingLips={
  quiet:[.069,1.035,.035,0],grin:[.079,1.032,.109,0],shy:[.052,1.020,.054,0],wink:[.091,1.037,.105,.031],
  gentle:[.080,1.025,.085,0],beam:[.103,1.052,.166,0],curious:[.029,1.035,.057,-.008],sleepy:[.050,1.006,.060,0],
};

function face(parent,id,hx,hz){
  const p=palettes[id],look=CAT_LOOKS[id],head=new THREE.Group();head.position.set(hx,0,hz);parent.add(head);
  const features=CAT_FEATURES[id],long=look.fur==='long',headY=.68;
  const [rx,ry,rz]=features.head;
  const geo=new THREE.SphereGeometry(1,40,26);geo.scale(rx,ry,rz);paint(geo,id,true);
  const skull=new THREE.Mesh(geo,coatMaterial(id,true,bumpTexture));skull.position.y=headY;skull.castShadow=true;skull.receiveShadow=true;head.add(skull);
  furOn(head,geo,id,long?2200:1430,true,long,new THREE.Vector3(0,headY,0),'head');
  cheekRuff(head,id,rx,headY);
  const surface=(x,angle,lift=0)=>{
    const span=Math.sqrt(1-(x/rx)**2),y=ry*Math.cos(angle)*span,z=rz*Math.sin(angle)*span;
    const normal=new THREE.Vector3(x/(rx*rx),y/(ry*ry),z/(rz*rz)).normalize();
    return{point:new THREE.Vector3(x,headY+y,z).addScaledVector(normal,lift),normal};
  };
  const muzzle=new THREE.Color(look.coat==='point'?p.dark:p.light).lerp(new THREE.Color('#f9dfca'),look.coat==='point'?.19:.16).getStyle();
  const ears=new THREE.Group();head.add(ears);
  for(const side of[-1,1]){
    ear(ears,id,side,rx,headY);
    const m=surface(side*.062,1.045,.001);
    const cheek=ellipse(head,material(muzzle),m.point.x,m.point.y,m.point.z,.105,.026,.086);
    cheek.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),m.normal);
    if(id==='C'||id==='D'||id==='F'){
      const blush=surface(side*rx*.70,.83,.006),color=new THREE.Color(p.light).lerp(new THREE.Color('#d99395'),.36).getStyle();
      ellipse(head,material(color),blush.point.x,blush.point.y,blush.point.z,.052,.012,.035).quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),blush.normal);
    }
  }
  compact(ears);
  const eyeParts=[];
  const whiskers=[];
  for(const[index,side]of[-1,1].entries()){
    const [w,h]=features.eyes,asym=id==='G'&&side===1?.05:0;
    const e=surface(side*rx*.44,.57-asym,.014),eye=new THREE.Group();
    eye.position.copy(e.point);eye.rotation.x=Math.atan2(e.normal.z,e.normal.y);head.add(eye);
    const globe=new THREE.Group();eye.add(globe);
    const coffee=material(id==='G'||id==='A'?'#211d1b':'#352728',.52);
    ellipse(globe,coffee,0,0,0,w,.027,h);
    ellipse(globe,material(p.eye,.31),0,.018,.006,w*.80,.016,h*.81);
    ellipse(globe,material('#221b1b',.20),side*.009,.028,.001,w*(id==='A'?.43:.61),.012,h*.74);
    ellipse(globe,white,-w*.29,.036,-h*.31,w*.216,.010,h*.22);
    ellipse(globe,white,w*.26,.034,h*.25,w*.102,.006,h*.103);
    compactEye(globe);
    const curve=id==='H'?-.026:.037;
    const lid=stroke(eye,[[-w*.88,.020,0],[-w*.43,.029,-curve*.80],[0,.032,-curve],[w*.46,.029,-curve*.71],[w*.90,.018,.003]],coffee,.012);
    const browRise=id==='G'&&side===1?.24:id==='B'?.28:id==='D'&&side===1?.29:.33;
    if(id==='A'||id==='B'||id==='D'||id==='G'){
      const tone=new THREE.Color(p.base).lerp(new THREE.Color(p.dark),.55).getStyle();
      stroke(head,[[-.058,browRise+.035],[0,browRise],[.060,browRise+.046]].map(([x,a])=>surface(side*rx*.44+x,a,.010).point.toArray()),material(tone),.008);
    }
    eye.userData={globe,lid,rest:features.rest[index]};eyeParts.push(eye);
    for(let j=0;j<3;j++){
      const a=[side*.15,headY+.182,.353],b=[side*rx*.74,headY+.17,.314+j*.040],c=[side*(rx+.06),headY+.125,.278+j*.079];
      whiskers.push(...a,...b,...b,...c);
    }
  }
  const whiskerGeometry=new THREE.BufferGeometry();whiskerGeometry.setAttribute('position',new THREE.Float32BufferAttribute(whiskers,3));
  const whiskerLines=new THREE.LineSegments(whiskerGeometry,whiskerMaterial);whiskerLines.raycast=()=>{};head.add(whiskerLines);
  const noseShape=new THREE.Shape();noseShape.moveTo(-.040,.005);noseShape.bezierCurveTo(-.033,.025,.031,.025,.040,.005);noseShape.quadraticCurveTo(.040,-.009,0,-.032);noseShape.quadraticCurveTo(-.040,-.010,-.040,.005);noseShape.closePath();
  const nosePoint=surface(0,id==='H'?.87:.91,.031);
  const nose=new THREE.Mesh(new THREE.ExtrudeGeometry(noseShape,{depth:.009,bevelEnabled:true,bevelSegments:2,bevelSize:.006,bevelThickness:.005}),material(p.nose,.46));nose.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),nosePoint.normal);nose.position.copy(nosePoint.point);head.add(nose);
  const mouths={neutral:new THREE.Group(),open:new THREE.Group(),smile:new THREE.Group(),frown:new THREE.Group()};
  head.add(...Object.values(mouths));
  const [lipWidth,lipCenter,lipCurve,lipSkew]=restingLips[features.lip];
  for(const side of[-1,1]){
    stroke(mouths.neutral,[[0,.992],[side*lipWidth*.38,lipCenter+lipCurve*.7],[side*lipWidth,lipCenter-lipSkew*side]].map(([x,a])=>surface(x,a,.039).point.toArray()),ink,id==='A'?.007:.010);
    stroke(mouths.smile,[[0,1.01],[side*lipWidth*.43,1.122],[side*lipWidth*.83,1.102],[side*(lipWidth+.035),1.041-lipSkew*side]].map(([x,a])=>surface(x,a,.045).point.toArray()),ink,.011);
  }
  if(id==='B'||id==='G'){
    const gap=surface(0,1.059,.042),width=id==='B'?.049:.029;
    ellipse(mouths.neutral,ink,gap.point.x,gap.point.y,gap.point.z,width,.016,.034).quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),gap.normal);
  }
  const frownWidth=.061+lipWidth*.38,frownDepth=.07+lipCurve*.28;
  stroke(mouths.frown,[[-frownWidth,1.06+frownDepth],[-frownWidth*.55,1.087],[0,1.056],[frownWidth*.60,1.087],[frownWidth,1.06+frownDepth-lipSkew]].map(([x,a])=>surface(x,a,.049).point.toArray()),ink,.012);
  const opening=surface(0,1.081,.047);
  mouths.open.position.copy(opening.point);
  mouths.open.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),opening.normal);
  ellipse(mouths.open,ink,0,0,0,.077,.024,.088);
  ellipse(mouths.open,pink,0,.020,.032,.040,.008,.025);
  for(const[key,mouth]of Object.entries(mouths)){
    compact(mouth);
    mouth.visible=key==='neutral';
    mouth.traverse(part=>{part.castShadow=false;});
  }
  // Animate the head around its center rather than around the floor.
  for(const child of head.children)child.position.y-=headY;
  head.position.y=headY;
  return{head,eyeParts,mouths};
}

const facialPoses={
  selected:{eye:1.13,squint:0,mouth:'open',opening:1},
  held:{eye:1.27,squint:-.09,mouth:'open',opening:.52},
  content:{eye:.14,squint:-.11,mouth:'smile'},
  unhappy:{eye:.46,squint:.30,mouth:'frown'},
};

export function poseCatFace(cat,expression,strength,blink=1){
  const {id,eyeParts,mouths}=cat.userData,features=CAT_FEATURES[id],pose=facialPoses[expression];
  const greeting=expression==='selected',eyeTarget=greeting?features.greeting.eyes:pose?.eye;
  for(const[index,eye]of eyeParts.entries()){
    const {globe,lid,rest}=eye.userData,resting=rest*blink;
    const openness=resting+(pose?(eyeTarget-resting)*strength:0);
    eye.scale.z=Math.max(.08,openness);
    eye.rotation.y=(index===0?-1:1)*(features.slope+(pose?pose.squint*strength:0));
    globe.visible=openness>.36;
    lid.visible=!globe.visible;
    lid.scale.z=1/Math.max(.25,eye.scale.z);
  }
  const mouth=pose&&strength>.12?pose.mouth:'neutral';
  for(const[key,part]of Object.entries(mouths))part.visible=key===mouth;
  if(mouth==='open'){
    mouths.open.scale.x=(.75+.25*strength)*features.greeting.width;
    mouths.open.scale.z=Math.max(.2,pose.opening*strength)*features.greeting.height;
  }
}

export function makeCat(config,id){
  const cat=config.cats[id],cells=config.shapes[cat.shape],p=palettes[id],look=CAT_LOOKS[id],long=look.fur==='long';
  const root=new THREE.Group(),inner=new THREE.Group();root.add(inner);
  const geo=bodyGeometry(cat.shape,cells,id),body=new THREE.Mesh(geo,coatMaterial(id,false,bumpTexture));body.castShadow=true;body.receiveShadow=true;inner.add(body);
  furOn(inner,geo,id,long?5400:3700,false,long);
  const maxX=Math.max(...cells.map(c=>c[0]));let hx=0,hz=0;
  if(cat.shape==='O4'){hx=.45;hz=.86;}
  const {head,eyeParts,mouths}=face(inner,id,hx,hz);
  if(cat.shape==='O4')head.position.y+=.19;
  const paws=new THREE.Group();inner.add(paws);
  const pawTone=material(look.coat==='point'?p.dark:['blue','ginger'].includes(look.coat)?p.base:p.light);
  const toeTone=material(new THREE.Color(pawTone.color).lerp(new THREE.Color(p.dark),.31).getStyle());
  for(const side of[-1,1]){
    const x=hx+side*.192,z=hz+.294;
    ellipse(paws,pawTone,x,.174,z,.144,.132,.163).rotation.y=side*.16;
    for(const dx of[-.025,.033])stroke(paws,[[x+dx,.269,z+.083],[x+dx,.254,z+.111],[x+dx,.236,z+.132]],toeTone,.004);
  }
  compact(paws);paws.children.forEach(part=>{part.raycast=()=>{};});
  const tail=new THREE.Group();inner.add(tail);const tailMat=material(id==='E'||look.coat==='point'?p.dark:p.base);
  let points;
  if(cat.shape==='O4')points=[[1.12,.69,.07],[1.30,.68,.38],[1.26,.68,.93],[1.02,.69,1.22],[.87,.71,1.06]];
  else if(cat.shape.startsWith('L')){const[x,z]=cells.at(-1);points=[[x-.20,.56,z+.12],[x+.07,.62,z+.27],[x+.28,.62,z+.10],[x+.18,.63,z-.09]];}
  else points=[[maxX-.25,.68,-.13],[maxX+.15,.62,-.08],[maxX+.20,.62,.23],[maxX-.10,.65,.28],[maxX-.40,.67,.17]];
  const curve=new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a)));
  const radius=long?.173:cat.shape==='O4'?.145:.126,tailGeo=new THREE.TubeGeometry(curve,32,radius,10,false),tailPos=tailGeo.attributes.position;
  const coatCoords=new Float32Array(tailPos.count*3);
  for(let i=0;i<tailPos.count;i++){
    const t=Math.floor(i/11)/32,center=curve.getPointAt(t),factor=long?.89+.20*Math.sin(t*Math.PI)-.38*t**4:1-.54*t**4;
    const point=new THREE.Vector3().fromBufferAttribute(tailPos,i).sub(center).multiplyScalar(factor).add(center);
    tailPos.setXYZ(i,point.x,point.y,point.z);coatCoords.set([t*1.75,.4,0],i*3);
  }
  tailGeo.computeVertexNormals();
  const striped=id==='A'||id==='F';
  if(striped)tailGeo.setAttribute('coatPosition',new THREE.BufferAttribute(coatCoords,3));
  const tailMesh=new THREE.Mesh(tailGeo,striped?coatMaterial(id,false,bumpTexture):tailMat);tailMesh.castShadow=true;tailMesh.receiveShadow=true;tail.add(tailMesh);
  const tailRoot=curve.getPoint(0);ellipse(tail,tailMat,tailRoot.x,tailRoot.y,tailRoot.z,radius,radius,radius);
  const tip=curve.getPoint(1),tipRadius=radius*(long?.51:.46);ellipse(tail,tailMat,tip.x,tip.y,tip.z,tipRadius,tipRadius,tipRadius);
  furOn(tail,tailGeo,id,long?1550:690,false,long,null,'tail');
  compact(head);compact(tail);
  for(const child of tail.children)child.position.sub(tailRoot);
  tail.position.copy(tailRoot);
  root.traverse(o=>{o.userData.catId=id;});
  root.userData={id,breed:look.breed,coat:look.coat,fur:look.fur,face:look.face,inner,head,tail,eyeParts,mouths,rotation:0,baseHeight:.255,landingAge:1,rejectAge:1,reaction:null,seed:id.charCodeAt(0),targetX:0,targetZ:0};
  poseCatFace(root,undefined,0);
  return root;
}
export function disposeCat(model){
  const shared=new Set([unitSphere,...cache.values()]);model.traverse(o=>{if(o.geometry&&!shared.has(o.geometry))o.geometry.dispose();});
}
