import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CAT_LOOKS} from './cat-looks.mjs';

// Appearance is independent of puzzle cells, placement and preferences.
const palettes=Object.fromEntries(Object.entries(CAT_LOOKS).map(([id,look])=>[id,look.palette]));
const mats=new Map(),cache=new Map();
const unitSphere=new THREE.SphereGeometry(1,24,16);
const furMaterial=new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.30,depthWrite:false});
function furBump(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d'),r=rng(807);
  ctx.fillStyle='#888';ctx.fillRect(0,0,256,256);
  for(let i=0;i<11000;i++){const x=r()*256,y=r()*256;ctx.strokeStyle=i%2?'#a7a7a7':'#696969';ctx.lineWidth=.55;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(r()-.5)*2,y+1+r()*3);ctx.stroke();}
  const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);return t;
}
const bodyMaterial=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.97,sheen:1,sheenRoughness:.8,sheenColor:new THREE.Color('#f1e5d2'),bumpMap:furBump(),bumpScale:.018});
function material(color,roughness=.9){
  const key=color+roughness;if(!mats.has(key))mats.set(key,new THREE.MeshStandardMaterial({color,roughness}));return mats.get(key);
}
const ink=material('#3e3633'),white=material('#fff9ee',.25),pink=material('#d8a29b');
function rng(seed){let n=seed;return()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};}
function coat(id,x,y,z,face=false){
  const p=palettes[id],look=CAT_LOOKS[id];let color=p.base;
  if(look.coat==='tabby'||look.coat==='ginger'){
    const bands=Math.sin(x*10.7+Math.sin(z*6)*1.5+Math.sin(y*9)*.7);
    if(bands>.5&&(!face||z<-.04||Math.abs(x)>.27))color=p.dark;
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
  const pos=geometry.attributes.position,colors=new Float32Array(pos.count*3);
  for(let i=0;i<pos.count;i++){const c=coat(id,pos.getX(i),pos.getY(i),pos.getZ(i),face);c.toArray(colors,i*3);}
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));return geometry;
}
function ellipse(parent,mat,x,y,z,sx,sy,sz){
  const mesh=new THREE.Mesh(unitSphere,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function stroke(parent,points,mat,radius=.01){
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,20,radius,7,false),mat);mesh.castShadow=true;parent.add(mesh);return mesh;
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
function bodyGeometry(shape,cells,id){
  const key=id+shape;if(cache.has(key))return cache.get(key);
  const maxX=Math.max(...cells.map(c=>c[0]));let geo;
  if(shape==='O4'){
    geo=new THREE.SphereGeometry(1,48,30);geo.scale(.94,.54,.93);geo.translate(.5,.48,.5);
  }else if(shape.startsWith('I')){
    const curve=new THREE.LineCurve3(new THREE.Vector3(0,0,0),new THREE.Vector3(maxX,0,0));
    const tube=new THREE.TubeGeometry(curve,maxX*24,.445,30,false),a=new THREE.SphereGeometry(.445,30,20),b=a.clone();b.translate(maxX,0,0);
    geo=mergeGeometries([tube,a,b]);tube.dispose();a.dispose();b.dispose();geo.scale(1,.91,1);geo.translate(0,.41,0);
  }else{
    const curve=new THREE.CatmullRomCurve3(cells.map(([x,z])=>new THREE.Vector3(x,.4,z)),false,'centripetal');
    const tube=new THREE.TubeGeometry(curve,64,.437,30,false);const a=new THREE.SphereGeometry(.437,30,20),b=a.clone();
    a.translate(cells[0][0],.4,cells[0][1]);b.translate(cells.at(-1)[0],.4,cells.at(-1)[1]);
    geo=mergeGeometries([tube,a,b]);tube.dispose();a.dispose();b.dispose();
  }
  paint(geo,id);cache.set(key,geo);return geo;
}
function furOn(parent,geo,id,count,face=false,long=false,offset=null,part='body'){
  const key='fur:'+id+':'+(face?'face':part)+':'+long;let fur=cache.get(key);
  if(!fur){
    const pos=geo.attributes.position,norm=geo.attributes.normal,indices=geo.index,triangles=(indices?.count??pos.count)/3;
    const r=rng(id.charCodeAt(0)*547+(face?1:0)),vertices=[],colors=[];
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3(),v=new THREE.Vector3();
    for(let i=0;i<count;i++){
      const t=Math.floor(r()*triangles)*3,ix=[0,1,2].map(j=>indices?indices.getX(t+j):t+j);
      let u=r(),w=r();if(u+w>1){u=1-u;w=1-w;}
      a.fromBufferAttribute(pos,ix[0]);b.fromBufferAttribute(pos,ix[1]);c.fromBufferAttribute(pos,ix[2]);
      v.copy(a).multiplyScalar(1-u-w).addScaledVector(b,u).addScaledVector(c,w);
      n.fromBufferAttribute(norm,ix[0]).multiplyScalar(1-u-w);a.fromBufferAttribute(norm,ix[1]);b.fromBufferAttribute(norm,ix[2]);n.addScaledVector(a,u).addScaledVector(b,w).normalize();
      if(n.y<-.15)continue;
      const len=(long?.045:.016)+r()*(long?.045:.022),col=coat(id,v.x,v.y,v.z,face);
      vertices.push(v.x,v.y,v.z,v.x+n.x*len+.014,v.y+n.y*len,v.z+n.z*len+.012);
      col.multiplyScalar(1.02+r()*.06);col.toArray(colors,colors.length);col.toArray(colors,colors.length);
    }
    fur=new THREE.BufferGeometry();fur.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));fur.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));cache.set(key,fur);
  }
  const strands=new THREE.LineSegments(fur,furMaterial);if(offset)strands.position.copy(offset);parent.add(strands);
}
function ear(parent,id,side,x,z){
  const p=palettes[id],look=CAT_LOOKS[id],outer=['blue','solid-white','ginger'].includes(look.coat)?p.base:look.coat==='calico'?(side<0?p.orange:p.dark):p.dark;
  const shape=new THREE.Shape();shape.moveTo(-.145,0);shape.quadraticCurveTo(-.17,.08,-.07,id==='H'?.22:.31);shape.quadraticCurveTo(-.045,id==='H'?.27:.35,0,id==='H'?.24:.32);shape.lineTo(.16,.015);shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:.055,bevelEnabled:true,bevelSegments:3,bevelSize:.025,bevelThickness:.025,curveSegments:7});
  const mesh=new THREE.Mesh(geo,material(outer));mesh.position.set(x+side*.27,.78,z-.22);mesh.rotation.set(-Math.PI/3,side*.1,-side*.16);mesh.castShadow=true;parent.add(mesh);
  const earScale=id==='G'?1.12:id==='H'?.82:1;mesh.scale.setScalar(earScale);
  const inside=new THREE.Mesh(new THREE.ShapeGeometry(shape),pink);inside.position.copy(mesh.position);inside.position.y+=.072;inside.position.z+=.018;inside.scale.set(.61,.68,.61);inside.rotation.copy(mesh.rotation);parent.add(inside);
  inside.scale.multiplyScalar(earScale);
}
function face(parent,id,hx,hz){
  const p=palettes[id],look=CAT_LOOKS[id],head=new THREE.Group();head.position.set(hx,0,hz);parent.add(head);
  const round=look.face==='round'||look.face==='flat-round',long=look.fur==='long';
  const geo=new THREE.SphereGeometry(1,40,26);geo.scale(id==='H'?.49:round?.47:id==='G'?.375:.415,id==='H'?.32:round?.37:.34,.405);paint(geo,id,true);
  const skull=new THREE.Mesh(geo,bodyMaterial);skull.position.y=.64;skull.castShadow=true;skull.receiveShadow=true;head.add(skull);
  furOn(head,geo,id,long?1250:850,true,long,new THREE.Vector3(0,.64,0));
  for(const side of[-1,1]){
    ear(head,id,side,0,0);
    const muzzle=look.coat==='point'?new THREE.Color(p.dark).lerp(new THREE.Color(p.light),.25).getStyle():p.light,cheekMat=material(muzzle);
    ellipse(head,cheekMat,side*.115,.855,.235,id==='H'?.18:.155,.13,id==='H'?.14:.17);
    ellipse(head,material(look.coat==='point'?p.dark:round?p.base:p.light),side*.23,.14,.33,.15,.105,.18);
    for(let i=0;i<2;i++)stroke(head,[[side*(.20+i*.047),.222,.37],[side*(.20+i*.047),.23,.42]],material(p.dark),.0035);
  }
  const eyeParts=[];
  for(const side of[-1,1]){
    const eye=new THREE.Group();eye.position.set(side*.177,.995,.072);head.add(eye);
    if(id==='H')stroke(eye,[[-.085,0,-.012],[0,.016,.025],[.085,0,-.012]],ink,.014);
    else{
      ellipse(eye,material('#3b3631',.6),0,0,0,.102,.028,.087);
      ellipse(eye,material(p.eye,.22),0,.021,.002,.083,.019,.072);
      ellipse(eye,material('#24282a',.2),0,.039,.008,id==='A'?.024:.038,.012,.057);
      ellipse(eye,white,-.028,.05,-.02,.018,.009,.018);
      ellipse(eye,white,.024,.048,.028,.007,.006,.008);
      stroke(head,[[side*.29,.987,.04],[side*.20,1.032,-.014],[side*.085,1.005,.027]],material(p.dark),.014);
    }
    eyeParts.push(eye);
    const whisker=material('#e9e0ce');
    for(let j=0;j<3;j++)stroke(head,[[side*.20,.88,.23],[side*.34,.87,.20+j*.07],[side*.48,.835,.16+j*.10]],whisker,.004);
    ellipse(head,material(p.nose),side*.26,.90,.19,.053,.012,.025);
  }
  const noseShape=new THREE.Shape();noseShape.moveTo(-.055,0);noseShape.quadraticCurveTo(0,.025,.055,0);noseShape.lineTo(0,-.052);noseShape.closePath();
  const nose=new THREE.Mesh(new THREE.ShapeGeometry(noseShape),material(p.nose));nose.rotation.x=-Math.PI/2;nose.position.set(0,.99,.23);head.add(nose);
  stroke(head,[[0,.97,.255],[0,.953,.29],[-.045,.929,.31],[-.075,.924,.285]],ink,.007);
  stroke(head,[[0,.97,.255],[0,.953,.29],[.045,.929,.31],[.075,.924,.285]],ink,.007);
  if(id==='A'||id==='F'){
    const stripe=material(p.dark);
    stroke(head,[[-.13,.943,-.14],[-.08,.967,-.19],[0,.974,-.14],[.08,.967,-.19],[.13,.943,-.14]],stripe,.015);
    for(const side of[-1,1])for(let i=0;i<2;i++)stroke(head,[[side*.30,.85,.08+i*.075],[side*.36,.86,.03+i*.06],[side*.38,.82,-.025+i*.06]],stripe,.013);
  }
  if(long)for(let i=0;i<9;i++){
    const a=i/8*Math.PI;const puff=ellipse(head,material(p.light),Math.cos(a)*.34,.43,Math.sin(a)*.28+.10,.15,.21,.14);puff.rotation.z=Math.cos(a)*.3;
  }
  return{head,eyeParts};
}
export function makeCat(config,id){
  const cat=config.cats[id],cells=config.shapes[cat.shape],p=palettes[id],look=CAT_LOOKS[id],long=look.fur==='long';
  const root=new THREE.Group(),inner=new THREE.Group();root.add(inner);
  const geo=bodyGeometry(cat.shape,cells,id),body=new THREE.Mesh(geo,bodyMaterial);body.castShadow=true;body.receiveShadow=true;inner.add(body);
  furOn(inner,geo,id,long?4200:2600,false,long);
  const maxX=Math.max(...cells.map(c=>c[0]));let hx=0,hz=0;
  if(cat.shape==='O4'){hx=.37;hz=.96;}
  const {head,eyeParts}=face(inner,id,hx,hz);
  if(cat.shape==='O4')head.position.y=.24;
  const tail=new THREE.Group();inner.add(tail);const tailMat=material(id==='E'||look.coat==='point'?p.dark:p.base);
  let points;
  if(cat.shape==='O4')points=[[1.12,.69,.07],[1.30,.68,.38],[1.26,.68,.93],[1.02,.69,1.22],[.87,.71,1.06]];
  else if(cat.shape.startsWith('L')){const[x,z]=cells.at(-1);points=[[x-.20,.56,z+.12],[x+.07,.62,z+.27],[x+.28,.62,z+.10],[x+.18,.63,z-.09]];}
  else points=[[maxX-.25,.68,-.13],[maxX+.15,.62,-.08],[maxX+.20,.62,.23],[maxX-.10,.65,.28],[maxX-.40,.67,.17]];
  const tailMesh=stroke(tail,points,tailMat,long?.145:.105);
  if(id==='H')furOn(tail,tailMesh.geometry,id,850,false,true,null,'tail');
  if(id==='A'||id==='F'){
    const curve=new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a)));
    for(const t of[.3,.48,.67,.86]){
      const pos=curve.getPoint(t),ring=new THREE.Mesh(new THREE.TorusGeometry(.106,.025,7,16),material(p.dark));ring.position.copy(pos);ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),curve.getTangent(t));tail.add(ring);
    }
  }
  compact(head);compact(tail);
  root.traverse(o=>{o.userData.catId=id;});
  root.userData={id,breed:look.breed,coat:look.coat,fur:look.fur,face:look.face,inner,head,tail,eyeParts,rotation:0,baseHeight:.26,bounce:0,seed:id.charCodeAt(0),targetX:0,targetZ:0};return root;
}
export function disposeCat(model){
  const shared=new Set([unitSphere,...cache.values()]);model.traverse(o=>{if(o.geometry&&!shared.has(o.geometry))o.geometry.dispose();});
}
