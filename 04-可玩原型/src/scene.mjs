import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {orientedShape} from './logic.mjs';
import {makeCat,disposeCat} from './cats.mjs';
const sphereGeometry=new THREE.SphereGeometry(1,24,16);
function random(seed){let s=seed;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function ellipse(parent,material,x,y,z,sx,sy,sz){
  const mesh=new THREE.Mesh(sphereGeometry,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
export function boundary(cells){
  const available=new Set(cells.map(c=>c.join(','))),edges=[];
  for(const[x,y]of cells){
    if(!available.has([x,y-1].join(',')))edges.push([[x-.5,y-.5],[x+.5,y-.5]]);
    if(!available.has([x+1,y].join(',')))edges.push([[x+.5,y-.5],[x+.5,y+.5]]);
    if(!available.has([x,y+1].join(',')))edges.push([[x+.5,y+.5],[x-.5,y+.5]]);
    if(!available.has([x-1,y].join(',')))edges.push([[x-.5,y+.5],[x-.5,y-.5]]);
  }
  const map=new Map(edges.map(edge=>[edge[0].join(','),edge[1]])),loop=[edges[0][0]];let current=edges[0][1];
  while(current.join(',')!==loop[0].join(',')&&loop.length<100){loop.push(current);current=map.get(current.join(','));}
  return loop.filter((p,i)=>{const a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length];return(a[0]-p[0])*(b[1]-p[1])!==(a[1]-p[1])*(b[0]-p[0]);});
}
function shapeFromLoop(loop,radius=.11){
  const shape=new THREE.Shape(),points=loop.map(([x,z])=>new THREE.Vector2(x,-z));
  for(let i=0;i<points.length;i++){
    const p=points[i],prev=points[(i+points.length-1)%points.length],next=points[(i+1)%points.length];
    const before=p.clone().lerp(prev,Math.min(radius/p.distanceTo(prev),.3)),after=p.clone().lerp(next,Math.min(radius/p.distanceTo(next),.3));
    if(i===0)shape.moveTo(before.x,before.y);else shape.lineTo(before.x,before.y);
    shape.quadraticCurveTo(p.x,p.y,after.x,after.y);
  }
  shape.closePath();return shape;
}
function extruded(shape,color,depth,bevel){
  const geo=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:true,bevelSegments:4,bevelSize:bevel,bevelThickness:bevel,curveSegments:10});
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:1}));mesh.rotation.x=-Math.PI/2;mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
function woodTexture(){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=1024;const ctx=canvas.getContext('2d'),r=random(941);
  ctx.fillStyle='#d8bb94';ctx.fillRect(0,0,512,1024);
  for(let i=0;i<5;i++){ctx.fillStyle=['#d7b88e','#dec39d','#e1c6a4','#dabe96','#d6b78e'][i];ctx.fillRect(i*103,0,101,1024);ctx.fillStyle='#ac8a6029';ctx.fillRect(i*103,0,1,1024);}
  for(let i=0;i<1500;i++){const x=r()*512,y=r()*1024;ctx.strokeStyle=i%2?'#ffffff15':'#8263400a';ctx.lineWidth=r()+.2;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+5,y+30,x-4,y+70,x+2,y+120);ctx.stroke();}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(3,2);return texture;
}
function lighting(scene,shadows=true){
  scene.add(new THREE.HemisphereLight('#fff4dc','#bdc7a5',.95));
  const sun=new THREE.DirectionalLight('#fff0ce',2.5);sun.position.set(-3,8,-5);sun.castShadow=shadows;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-7;sun.shadow.camera.right=7;sun.shadow.camera.top=7;sun.shadow.camera.bottom=-7;sun.shadow.normalBias=.035;sun.shadow.bias=-.0003;sun.shadow.radius=5;scene.add(sun);
  const fill=new THREE.DirectionalLight('#e7f4ea',.4);fill.position.set(4,5,3);scene.add(fill);
}
export class CatScene{
  constructor(canvas,config){
    this.canvas=canvas;this.config=config;this.scene=new THREE.Scene();this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,window.matchMedia('(pointer:coarse)').matches?1.5:2));this.renderer.setClearColor('#dec6a4');this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=true;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.0;
    this.camera=new THREE.OrthographicCamera(-4,4,4,-4,.1,50);this.camera.position.set(0,15,4.2);this.camera.up.set(0,0,-1);this.camera.lookAt(0,0,0);
    lighting(this.scene);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(50,50),new THREE.MeshStandardMaterial({map:woodTexture(),roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=-.07;floor.receiveShadow=true;this.scene.add(floor);
    this.boardGroup=new THREE.Group();this.scene.add(this.boardGroup);this.catModels=new Map();this.previewGroup=new THREE.Group();this.scene.add(this.previewGroup);this.selectionGroup=new THREE.Group();this.scene.add(this.selectionGroup);
    this.raycaster=new THREE.Raycaster();this.plane=new THREE.Plane(new THREE.Vector3(0,1,0),0);this.thumbnails=new Map();this.selected=null;this.dragging=null;this.reducedMotion=false;
    this.makeDecorations();
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);
  }
  makeDecorations(){
    const plant=new THREE.Group();const pot=new THREE.Mesh(new THREE.CylinderGeometry(.32,.25,.43,32),new THREE.MeshStandardMaterial({color:'#f2e8cd',roughness:1}));pot.position.y=.16;pot.castShadow=true;plant.add(pot);
    const leafMat=new THREE.MeshStandardMaterial({color:'#778f59',roughness:.95});
    for(let i=0;i<6;i++){const a=i*Math.PI/3,leaf=ellipse(plant,leafMat,Math.cos(a)*.28,.54+Math.sin(a)*.03,Math.sin(a)*.28,.17,.06,.35);leaf.rotation.y=-a+.4;leaf.rotation.z=.3;}
    plant.position.set(-3.05,0,-2.55);this.scene.add(plant);
    const cushion=new THREE.Mesh(new RoundedBoxGeometry(1.2,.26,1.0,5,.15),new THREE.MeshStandardMaterial({color:'#aebc9d',roughness:1}));cushion.position.set(3.05,.1,-2.5);cushion.rotation.y=.3;cushion.castShadow=true;this.scene.add(cushion);
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=256;const ctx=shadowCanvas.getContext('2d');ctx.clearRect(0,0,256,256);ctx.fillStyle='#8c704e';ctx.fillRect(0,0,256,11);ctx.fillRect(0,70,256,7);ctx.fillRect(0,145,256,7);ctx.fillRect(0,220,256,8);ctx.fillRect(0,0,10,256);ctx.fillRect(110,0,8,256);ctx.fillRect(245,0,10,256);
    const windowShadow=new THREE.Mesh(new THREE.PlaneGeometry(8,7),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,opacity:.13,depthWrite:false}));windowShadow.rotation.x=-Math.PI/2;windowShadow.rotation.z=.3;windowShadow.position.set(-1,-.052,-1);this.scene.add(windowShadow);
  }
  setLevel(level){
    this.level=level;this.clearGroup(this.boardGroup);this.clearGroup(this.selectionGroup);this.selectionKey='';
    for(const model of this.catModels.values()){this.scene.remove(model);disposeCat(model);}this.catModels.clear();
    const cells=level.availableCells.map(([x,z])=>[x-(level.width-1)/2,z-(level.height-1)/2]);
    const mat=extruded(shapeFromLoop(boundary(cells)), '#9daf90',.12,.12);mat.position.y=-.09;this.boardGroup.add(mat);
    const sunSet=new Set(level.sunCells.map(c=>c.join(','))),stitchPoints=[],matrix=new THREE.Matrix4();
    const tiles=new THREE.InstancedMesh(new RoundedBoxGeometry(.967,.055,.967,3,.045),new THREE.MeshStandardMaterial({roughness:1}),level.availableCells.length);tiles.receiveShadow=true;this.boardGroup.add(tiles);
    const sunDisks=new THREE.InstancedMesh(new THREE.CircleGeometry(.115,20),new THREE.MeshBasicMaterial({color:'#e5be68',transparent:true,opacity:.35,depthWrite:false}),level.sunCells.length);this.boardGroup.add(sunDisks);
    let index=0,sunIndex=0;
    for(const[x,z]of level.availableCells){
      const pos=this.worldForCell(x,z),sun=sunSet.has([x,z].join(','));
      tiles.setMatrixAt(index,matrix.makeTranslation(pos.x,.19,pos.z));tiles.setColorAt(index++,new THREE.Color(sun?'#ead5a3':'#eee3ca'));
      const corners=[[-.47,-.47],[.47,-.47],[.47,.47],[-.47,.47]];
      for(let edge=0;edge<4;edge++)for(const[u,v]of[corners[edge],corners[(edge+1)%4]])stitchPoints.push(new THREE.Vector3(pos.x+u,.225,pos.z+v));
      if(sun){matrix.makeRotationX(-Math.PI/2);matrix.setPosition(pos.x,.23,pos.z);sunDisks.setMatrixAt(sunIndex++,matrix);}
    }
    tiles.instanceMatrix.needsUpdate=true;tiles.instanceColor.needsUpdate=true;sunDisks.instanceMatrix.needsUpdate=true;
    const stitches=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(stitchPoints),new THREE.LineDashedMaterial({color:'#aeb294',dashSize:.055,gapSize:.045,transparent:true,opacity:.5}));stitches.computeLineDistances();this.boardGroup.add(stitches);
    for(const id of level.catIds){const model=makeCat(this.config,id);model.visible=false;this.catModels.set(id,model);this.scene.add(model);}
    this.renderer.shadowMap.needsUpdate=true;
    this.resize();
  }
  clearGroup(group){while(group.children.length){const o=group.children[0];group.remove(o);o.traverse?.(c=>{if(c.isInstancedMesh)c.dispose();c.geometry?.dispose();if(c.material){if(Array.isArray(c.material))c.material.forEach(m=>m.dispose());else c.material.dispose();}});}}
  worldForCell(x,z){return new THREE.Vector3(x-(this.level.width-1)/2,0,z-(this.level.height-1)/2);}
  resize(){
    const rect=this.canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
    this.renderer.setSize(rect.width,rect.height,false);const aspect=rect.width/rect.height,level=this.level??{width:4,height:4};
    const height=Math.max(level.height+.65,(level.width+.75)/aspect),width=height*aspect;
    this.camera.left=-width/2;this.camera.right=width/2;this.camera.top=height/2;this.camera.bottom=-height/2;this.camera.updateProjectionMatrix();
  }
  screenToWorld(clientX,clientY){
    const r=this.canvas.getBoundingClientRect(),p=new THREE.Vector2((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1);
    this.raycaster.setFromCamera(p,this.camera);return this.raycaster.ray.intersectPlane(this.plane,new THREE.Vector3());
  }
  screenForCell(x,z){
    const p=this.worldForCell(x,z).project(this.camera),r=this.canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
  }
  hitCat(clientX,clientY){
    const r=this.canvas.getBoundingClientRect();this.raycaster.setFromCamera(new THREE.Vector2((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1),this.camera);
    const hit=this.raycaster.intersectObjects([...this.catModels.values()].filter(o=>o.visible),true)[0];return hit?.object.userData.catId??null;
  }
  orient(model,rotation){
    const id=model.userData.id,base=this.config.shapes[this.config.cats[id].shape];let raw=base;
    for(let i=0;i<rotation/90;i++)raw=raw.map(([x,z])=>[-z,x]);
    const minX=Math.min(...raw.map(c=>c[0])),minZ=Math.min(...raw.map(c=>c[1]));
    const inner=model.userData.inner;inner.rotation.y=-rotation*Math.PI/180;inner.position.set(-minX,0,-minZ);model.userData.rotation=rotation;
  }
  sync(placements,selected,dragging=null){
    this.selected=selected;this.dragging=dragging;
    const shadowKey=JSON.stringify([placements,dragging?.id,dragging?.pose]);
    if(shadowKey!==this.shadowKey){this.shadowKey=shadowKey;this.renderer.shadowMap.needsUpdate=true;}
    for(const[id,model]of this.catModels){
      const p=id===dragging?.id?dragging.pose:placements[id],wasVisible=model.visible;model.visible=Boolean(p);
      if(!p)continue;this.orient(model,p.rotation);const pos=this.worldForCell(p.x,p.y);
      model.userData.targetX=pos.x;model.userData.targetZ=pos.z;
      if(id!==dragging?.id||!model.userData.wasDragged){model.position.x=pos.x;model.position.z=pos.z;}
      model.userData.wasDragged=id===dragging?.id;model.userData.baseHeight=id===dragging?.id ? .72 : .255;
      if(!wasVisible)model.userData.displayHeight=model.userData.baseHeight;
      model.renderOrder=id===dragging?.id?2:0;
    }
    const pose=placements[selected],selectionKey=selected+JSON.stringify(pose)+Boolean(dragging);
    if(selectionKey!==this.selectionKey){
      this.selectionKey=selectionKey;this.clearGroup(this.selectionGroup);
      if(pose&&!dragging){
        const shape=orientedShape(this.config.shapes[this.config.cats[selected].shape],pose.rotation).map(([x,z])=>[x+pose.x,z+pose.y]);
        const outline=boundary(shape).map(([x,z])=>{const p=this.worldForCell(x,z);return new THREE.Vector3(p.x,.32,p.z);});outline.push(outline[0]);
        const border=new THREE.Line(new THREE.BufferGeometry().setFromPoints(outline),new THREE.LineBasicMaterial({color:'#3b997a',depthTest:false,transparent:true,opacity:.9}));border.renderOrder=3;this.selectionGroup.add(border);
      }
    }
  }
  bounce(id){const model=this.catModels.get(id);if(model)model.userData.landingAge=0;}
  reject(id){const model=this.catModels.get(id);if(model)model.userData.rejectAge=0;}
  preview(cells,status='valid'){
    const key=JSON.stringify([cells,status]);if(key===this.previewKey)return;this.previewKey=key;
    this.clearGroup(this.previewGroup);if(!cells)return;
    const color=status==='invalid'?'#c26b52':status==='hint'?'#d0a34f':'#509e87';
    for(const[x,z]of cells){
      const p=this.worldForCell(x,z);
      const tile=new THREE.Mesh(new RoundedBoxGeometry(.93,.026,.93,2,.04),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.33,depthWrite:false}));tile.position.set(p.x,.242,p.z);this.previewGroup.add(tile);
      const linePts=[[-.43,-.43],[.43,-.43],[.43,.43],[-.43,.43],[-.43,-.43]].map(([u,v])=>new THREE.Vector3(p.x+u,.26,p.z+v));
      this.previewGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts),new THREE.LineBasicMaterial({color,transparent:true,opacity:.9})));
    }
  }
  render(time){
    const dt=Math.min(.1,Math.max(0,time-(this.lastTime??time-1/30))),follow=1-Math.exp(-24*dt);this.lastTime=time;
    let landingShadow=false;
    for(const[id,model]of this.catModels){
      if(!model.visible)continue;const d=model.userData,held=id===this.dragging?.id;
      d.landingAge=Math.min(1,d.landingAge+dt);d.rejectAge=Math.min(1,d.rejectAge+dt);
      const landing=this.reducedMotion||held?0:Math.exp(-d.landingAge*10)*Math.sin(d.landingAge*22);
      const recoil=this.reducedMotion||held?0:Math.sin(d.rejectAge*42)*Math.exp(-d.rejectAge*15)*.045;
      if(held){model.position.x=THREE.MathUtils.lerp(model.position.x,d.targetX,follow);model.position.z=THREE.MathUtils.lerp(model.position.z,d.targetZ,follow);}
      else{model.position.x=d.targetX+recoil;model.position.z=d.targetZ;}
      d.displayHeight=this.reducedMotion?d.baseHeight:THREE.MathUtils.lerp(d.displayHeight??d.baseHeight,d.baseHeight,follow);
      const breathing=this.reducedMotion?0:Math.sin(time*1.8+d.seed)*.008;
      model.position.y=d.displayHeight+Math.max(0,-landing)*.06;
      model.scale.y=1+breathing-landing*.12-(held&&!this.reducedMotion?.025:0);model.scale.x=model.scale.z=1+landing*.045;
      model.rotation.z=held&&!this.reducedMotion?Math.sin(time*7)*.010:0;
      const cycle=(time+d.seed*.53)%(4.4+d.seed%3*.6),close=cycle<.22?Math.sin(cycle/.22*Math.PI)**2:0;
      const blink=this.reducedMotion||id==='H'?1:1-close*.88;
      for(const eye of d.eyeParts)eye.scale.z=blink;
      d.tail.rotation.y=this.reducedMotion?0:Math.sin(time*(held?2.5:1.1)+d.seed)*(held?.055:.018);
      d.head.rotation.z=held&&!this.reducedMotion?Math.sin(time*4)*.025:0;d.head.rotation.x=this.reducedMotion?0:landing*.045;
      if(d.landingAge<.65&&!this.reducedMotion)landingShadow=true;
    }
    // Refresh the shadow while landing so it settles on the cushion as well.
    if(landingShadow)this.renderer.shadowMap.needsUpdate=true;
    this.renderer.render(this.scene,this.camera);
  }
  thumbnail(id,rotation=0){
    const cacheKey=id+':'+rotation;if(this.thumbnails.has(cacheKey))return this.thumbnails.get(cacheKey);
    if(!this.thumbRenderer){this.thumbRenderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});this.thumbRenderer.setSize(360,240);this.thumbRenderer.setPixelRatio(1);this.thumbRenderer.outputColorSpace=THREE.SRGBColorSpace;this.thumbRenderer.toneMapping=THREE.ACESFilmicToneMapping;this.thumbRenderer.toneMappingExposure=1.05;}
    const scene=new THREE.Scene();lighting(scene,false);const cat=makeCat(this.config,id);this.orient(cat,rotation);scene.add(cat);
    const shape=orientedShape(this.config.shapes[this.config.cats[id].shape],rotation),w=Math.max(...shape.map(c=>c[0]))+1,h=Math.max(...shape.map(c=>c[1]))+1;
    const viewW=Math.max(w+.55,(h+.65)*1.5),viewH=viewW/1.5,camera=new THREE.OrthographicCamera(-viewW/2,viewW/2,viewH/2,-viewH/2,.1,20);
    cat.position.set(-(w-1)/2,0,-(h-1)/2);
    camera.position.set(0,10,4);camera.up.set(0,0,-1);camera.lookAt(0,.2,0);
    this.thumbRenderer.setClearColor('#fffaf0',0);this.thumbRenderer.render(scene,camera);const uri=this.thumbRenderer.domElement.toDataURL('image/png');this.thumbnails.set(cacheKey,uri);disposeCat(cat);return uri;
  }
}

