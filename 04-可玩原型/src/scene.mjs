import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {orientedShape} from './logic.mjs';
import {boundary,IllustratedCats,spritePose} from './illustrated-cats.mjs';
export {boundary};

const reactionLength={selected:.82,content:1.12,unhappy:.86};
const MAT_TOP=.225;
const faceNod={selected:-.06,held:-.08,content:.09,unhappy:-.10};
function sunStamp(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const ctx=canvas.getContext('2d');
  ctx.translate(48,48);ctx.lineCap='round';ctx.lineWidth=6;
  ctx.strokeStyle='#ae702d';ctx.fillStyle='#f2b248';
  ctx.beginPath();ctx.arc(0,0,21,0,2*Math.PI);ctx.fill();ctx.stroke();
  for(let i=0;i<8;i++){
    ctx.rotate(Math.PI/4);ctx.beginPath();ctx.moveTo(0,33);ctx.lineTo(0,41);ctx.stroke();
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  return map;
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
function lighting(scene){
  scene.add(new THREE.HemisphereLight('#fff4dc','#bdc7a5',.95));
  const sun=new THREE.DirectionalLight('#fff0ce',2.5);sun.position.set(-3,8,-5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-7;sun.shadow.camera.right=7;sun.shadow.camera.top=7;sun.shadow.camera.bottom=-7;sun.shadow.normalBias=.035;sun.shadow.bias=-.0003;sun.shadow.radius=5;scene.add(sun);
  const fill=new THREE.DirectionalLight('#e7f4ea',.4);fill.position.set(4,5,3);scene.add(fill);
}
export class CatScene{
  constructor(canvas,config,atlas){
    this.canvas=canvas;this.config=config;this.scene=new THREE.Scene();this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
    this.art=new IllustratedCats(config,atlas);this.placements={};
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,window.matchMedia('(pointer:coarse)').matches?1.5:2));this.renderer.setClearColor(0x000000,0);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap;this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=true;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.0;
    this.camera=new THREE.OrthographicCamera(-4,4,4,-4,.1,50);this.camera.position.set(0,15,4.2);this.camera.up.set(0,0,-1);this.camera.lookAt(0,0,0);
    lighting(this.scene);this.sunStamp=sunStamp();
    // Show the approved scene art beneath the canvas while keeping real 3D contact shadows.
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(50,50),new THREE.ShadowMaterial({color:'#50351d',opacity:.24,depthWrite:false}));floor.rotation.x=-Math.PI/2;floor.position.y=-.07;floor.receiveShadow=true;this.scene.add(floor);
    this.boardGroup=new THREE.Group();this.scene.add(this.boardGroup);this.catModels=new Map();this.previewGroup=new THREE.Group();this.scene.add(this.previewGroup);this.selectionGroup=new THREE.Group();this.scene.add(this.selectionGroup);
    this.raycaster=new THREE.Raycaster();this.plane=new THREE.Plane(new THREE.Vector3(0,1,0),-MAT_TOP);this.thumbnails=new Map();this.selected=null;this.dragging=null;this.reducedMotion=false;
    this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);
  }
  setLevel(level){
    this.level=level;this.clearGroup(this.boardGroup);this.clearGroup(this.selectionGroup);this.selectionKey='';
    for(const model of this.catModels.values()){this.scene.remove(model);this.art.disposeModel(model);}this.catModels.clear();
    const cells=level.availableCells.map(([x,z])=>[x-(level.width-1)/2,z-(level.height-1)/2]);
    const mat=extruded(shapeFromLoop(boundary(cells)), '#9daf90',.12,.12);mat.position.y=-.09;this.boardGroup.add(mat);
    const sunSet=new Set(level.sunCells.map(c=>c.join(','))),stitchPoints=[],matrix=new THREE.Matrix4();
    const tiles=new THREE.InstancedMesh(new RoundedBoxGeometry(.967,.055,.967,3,.045),new THREE.MeshStandardMaterial({roughness:1}),level.availableCells.length);tiles.receiveShadow=true;this.boardGroup.add(tiles);
    const sunDisks=new THREE.InstancedMesh(new THREE.PlaneGeometry(.36,.36),new THREE.MeshBasicMaterial({map:this.sunStamp,transparent:true,opacity:.74,toneMapped:false,depthWrite:false}),level.sunCells.length);this.boardGroup.add(sunDisks);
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
    for(const id of level.catIds){const model=this.art.makeModel(id);model.visible=false;this.catModels.set(id,model);this.scene.add(model);}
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
    const p=this.worldForCell(x,z).setY(MAT_TOP).project(this.camera),r=this.canvas.getBoundingClientRect();return{x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
  }
  hitCat(clientX,clientY){
    const {x,z}=this.screenToWorld(clientX,clientY);
    const col=Math.round(x+(this.level.width-1)/2),row=Math.round(z+(this.level.height-1)/2);
    for(const[id,pose]of Object.entries(this.placements)){
      const shape=orientedShape(this.config.shapes[this.config.cats[id].shape],pose.rotation);
      if(shape.some(([a,b])=>a+pose.x===col&&b+pose.y===row))return id;
    }
    return null;
  }
  orient(model,rotation,held){
    const d=model.userData,{x,y,angle}=spritePose(d.painting,rotation);
    d.inner.rotation.y=-angle;d.inner.position.set(x,0,y);d.rotation=rotation;
    // Transparent layers are sorted by distance unless given an explicit
    // order. Keep stitches under the whole cat and the held cat above others.
    d.layers.forEach((mesh,i)=>{mesh.renderOrder=(held?6:1)+i;});
  }
  sync(placements,selected,dragging=null){
    this.selected=selected;this.dragging=dragging;this.placements=placements;
    for(const[id,model]of this.catModels){
      const p=id===dragging?.id?dragging.pose:placements[id],wasVisible=model.visible;model.visible=Boolean(p);
      if(!p)continue;this.orient(model,p.rotation,id===dragging?.id);const pos=this.worldForCell(p.x,p.y);
      model.userData.targetX=pos.x;model.userData.targetZ=pos.z;
      if(id!==dragging?.id||!model.userData.wasDragged){model.position.x=pos.x;model.position.z=pos.z;}
      model.userData.wasDragged=id===dragging?.id;model.userData.baseHeight=id===dragging?.id ? .72 : .255;
      if(!wasVisible)model.userData.displayHeight=model.userData.baseHeight;
    }
    const pose=placements[selected],selectionKey=selected+JSON.stringify(pose)+Boolean(dragging);
    if(selectionKey!==this.selectionKey){
      this.selectionKey=selectionKey;this.clearGroup(this.selectionGroup);
      if(pose&&!dragging){
        const shape=orientedShape(this.config.shapes[this.config.cats[selected].shape],pose.rotation).map(([x,z])=>[x+pose.x,z+pose.y]);
        const outline=boundary(shape).map(([x,z])=>{const p=this.worldForCell(x,z);return new THREE.Vector3(p.x,.32,p.z);});outline.push(outline[0]);
        const border=new THREE.Line(new THREE.BufferGeometry().setFromPoints(outline),new THREE.LineBasicMaterial({color:'#3b997a',depthTest:false,transparent:true,opacity:.9}));border.renderOrder=5;this.selectionGroup.add(border);
      }
    }
  }
  bounce(id){const model=this.catModels.get(id);if(model)model.userData.landingAge=0;}
  reject(id){const model=this.catModels.get(id);if(model)model.userData.rejectAge=0;}
  react(id,kind){
    const model=this.catModels.get(id);
    if(model)model.userData.reaction=kind?{kind,age:0}:null;
  }
  preview(cells,status='valid'){
    const key=JSON.stringify([cells,status]);if(key===this.previewKey)return;this.previewKey=key;
    this.clearGroup(this.previewGroup);if(!cells)return;
    const color=status==='invalid'?'#c26b52':status==='hint'?'#d0a34f':'#509e87';
    for(const[x,z]of cells){
      const p=this.worldForCell(x,z);
      const tile=new THREE.Mesh(new RoundedBoxGeometry(.93,.026,.93,2,.04),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.33,depthWrite:false}));tile.renderOrder=4;tile.position.set(p.x,.242,p.z);this.previewGroup.add(tile);
      const linePts=[[-.43,-.43],[.43,-.43],[.43,.43],[-.43,.43],[-.43,-.43]].map(([u,v])=>new THREE.Vector3(p.x+u,.26,p.z+v));
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts),new THREE.LineBasicMaterial({color,transparent:true,opacity:.9}));
      line.renderOrder=5;this.previewGroup.add(line);
    }
  }
  render(time){
    const dt=Math.min(.1,Math.max(0,time-(this.lastTime??time-1/30))),follow=1-Math.exp(-24*dt);this.lastTime=time;
    for(const[id,model]of this.catModels){
      const d=model.userData,held=id===this.dragging?.id;
      if(this.resting)d.reaction=null;
      if(d.reaction){
        d.reaction.age+=dt;
        if(d.reaction.age>=reactionLength[d.reaction.kind])d.reaction=null;
      }
      if(!model.visible&&!d.reaction){this.art.poseFace(d,null,0);continue;}
      const reaction=d.reaction,expression=this.resting?'sleep':held?'held':reaction?.kind;
      const strength=this.resting?1:held?.86+Math.sin(time*9)*.12:reaction?Math.max(0,Math.min(1,reaction.age/.09,(reactionLength[expression]-reaction.age)/.23)):0;
      const expressive=this.reducedMotion&&expression?1:strength;
      this.art.poseFace(d,expression,expressive);
      d.landingAge=Math.min(1,d.landingAge+dt);d.rejectAge=Math.min(1,d.rejectAge+dt);
      const landing=this.reducedMotion||held||this.resting?0:Math.exp(-d.landingAge*10)*Math.sin(d.landingAge*22);
      const recoil=this.reducedMotion||held?0:Math.sin(d.rejectAge*42)*Math.exp(-d.rejectAge*15)*.045;
      const tilt=held?Math.sin(time*4)*.04:expression==='selected'?d.painting.info.tilt:expression==='unhappy'?-.075:0;
      d.tilt=this.reducedMotion?0:tilt*strength;
      const nod=this.reducedMotion?0:landing*.045+(faceNod[expression]??0)*strength;
      d.head.rotation.set(nod,-d.inner.rotation.y-d.painting.headTurn-d.tilt,0,'YXZ');
      if(!model.visible)continue;
      if(held){model.position.x=THREE.MathUtils.lerp(model.position.x,d.targetX,follow);model.position.z=THREE.MathUtils.lerp(model.position.z,d.targetZ,follow);}
      else{model.position.x=d.targetX+recoil;model.position.z=d.targetZ;}
      d.displayHeight=this.reducedMotion?d.baseHeight:THREE.MathUtils.lerp(d.displayHeight??d.baseHeight,d.baseHeight,follow);
      const breathing=this.reducedMotion?0:Math.sin(time*1.8+d.seed)*.011;
      model.position.y=d.displayHeight+Math.max(0,-landing)*.06;
      model.scale.y=1+breathing-landing*.19-(held&&!this.reducedMotion?.025:0);
      model.scale.x=1+landing*.062+breathing*.26;
      model.scale.z=1+landing*.049+breathing*.53;
      model.rotation.z=held&&!this.reducedMotion?Math.sin(time*7)*.010:0;
      d.tail.rotation.y=this.reducedMotion?0:Math.sin(time*(held?2.5:1.1)+d.seed)*(held?.055:.018);
    }
    this.renderer.render(this.scene,this.camera);
  }
  thumbnail(id,rotation=0,portrait=false,kind='neutral'){
    const cacheKey=id+':'+rotation+':'+portrait+':'+kind;if(this.thumbnails.has(cacheKey))return this.thumbnails.get(cacheKey);
    const canvas=document.createElement('canvas');
    this.sizeThumbnail(canvas,id,rotation,portrait);
    this.art.drawThumbnail(canvas,id,rotation,kind,0,portrait);
    const uri=canvas.toDataURL('image/png');this.thumbnails.set(cacheKey,uri);return uri;
  }
  sizeThumbnail(canvas,id,rotation,portrait=false){
    const {width,height}=spritePose(this.art.painting(id),rotation);
    const ratio=portrait?1:Math.min(2.25,Math.max(1,width/height));
    const w=portrait?192:Math.round(192*ratio);
    if(canvas.width!==w||canvas.height!==192){canvas.width=w;canvas.height=192;}
  }
  drawTrayReaction(id,rotation,canvas){
    const cat=this.catModels.get(id);
    if(!cat||cat.visible||!cat.userData.reaction)return false;
    this.sizeThumbnail(canvas,id,rotation);
    const {faceState,tilt}=cat.userData;
    this.art.drawThumbnail(canvas,id,rotation,faceState,tilt);
    return true;
  }
}

