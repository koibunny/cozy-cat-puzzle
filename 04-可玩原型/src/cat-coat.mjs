import * as THREE from 'three';
import {CAT_LOOKS} from './cat-looks.mjs';

const materials=new Map();
const types={tabby:1,ginger:2,cow:3,calico:4,bicolor:5,point:6};
const coatShader=`
uniform vec3 catBase,catLight,catDark,catOrange;
uniform float catCoatType,catFace;
varying vec3 vCatCoatPosition;
vec3 catCoat(vec3 p){
  vec3 color=catBase;
  float x=p.x,y=p.y,z=p.z;
  if(catCoatType>0.5 && catCoatType<2.5){
    float bands=sin(x*12.6+abs(z)*3.5+sin(y*7.0)*0.5);
    float stripes=smoothstep(0.58,0.88,bands);
    stripes*=0.68+0.32*smoothstep(-0.6,0.7,sin(x*4.3+z*10.0));
    if(catFace>0.5){
      stripes*=max(1.0-smoothstep(-0.07,0.01,z),smoothstep(0.24,0.30,abs(x)));
    }
    float strength=catCoatType<1.5?0.88:0.70;
    color=mix(catBase,catDark,stripes*strength);
    if(catFace>0.5)color=mix(color,catLight,smoothstep(0.15,0.23,z)*(1.0-smoothstep(0.20,0.28,abs(x))));
  }else if(catCoatType>2.5 && catCoatType<3.5){
    float spot=sin(x*3.8+0.8)+cos(z*4.1-x*0.7)+sin(y*6.0)*0.35;
    float mask=smoothstep(0.20,0.58,spot);
    if(catFace>0.5)mask=(1.0-smoothstep(0.07,0.13,z))*smoothstep(0.03+max(0.0,z)*0.5,0.08+max(0.0,z)*0.5,abs(x));
    color=mix(catBase,catDark,mask);
  }else if(catCoatType>3.5 && catCoatType<4.5){
    float patchField=sin(x*3.6+z*1.8)+cos(z*4.7-y*2.0);
    color=mix(catBase,catOrange,1.0-smoothstep(-0.45,-0.08,patchField));
    color=mix(color,catDark,smoothstep(0.48,0.80,patchField));
    if(catFace>0.5){
      color=mix(catBase,catOrange,1.0-smoothstep(-0.15,-0.06,x));
      color=mix(color,catDark,smoothstep(0.07,0.14,x)*(1.0-smoothstep(0.12,0.18,z)));
    }
  }else if(catCoatType>4.5 && catCoatType<5.5){
    if(catFace>0.5){
      float edge=0.06+max(0.0,z)*0.8;
      color=mix(catLight,catDark,(1.0-smoothstep(0.12,0.18,z))*smoothstep(edge-0.025,edge+0.025,abs(x)));
    }else color=mix(catBase,catDark,clamp((x-1.55)*0.5,0.0,0.65));
  }else if(catCoatType>5.5){
    float mask=max((1.0-smoothstep(0.18,0.26,y))*0.65,max(0.0,1.0-length(p.xz)/0.66)*0.8);
    color=mix(catBase,catDark,catFace>0.5?1.0:mask);
  }
  float axis=mix(z,x,catFace);
  float drift=sin(x*7.0+y*5.2)*0.9;
  float fine=sin(axis*137.0+drift+y*58.0);
  float soft=sin(axis*62.0+sin(x*31.0-y*12.0)*1.7+z*14.0);
  return max(vec3(0.0),color*(1.0+fine*0.013+soft*0.021));
}`;

// Fragment coloring keeps stripes and patches smooth at every mesh resolution.
// coatPosition survives geometry batching so head markings stay in head space.
export function coatMaterial(id,face,bumpMap){
  const key=id+':'+face;
  if(materials.has(key))return materials.get(key);
  const look=CAT_LOOKS[id],p=look.palette;
  const mat=new THREE.MeshPhysicalMaterial({color:'#ffffff',roughness:.81,sheen:.34,sheenRoughness:.73,sheenColor:p.light,bumpMap,bumpScale:.012});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{
      catBase:{value:new THREE.Color(p.base)},catLight:{value:new THREE.Color(p.light)},
      catDark:{value:new THREE.Color(p.dark)},catOrange:{value:new THREE.Color(p.orange??p.base)},
      catCoatType:{value:types[look.coat]??0},catFace:{value:face?1:0}
    });
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 coatPosition;\nvarying vec3 vCatCoatPosition;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCatCoatPosition=coatPosition;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+coatShader)
      .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=catCoat(vCatCoatPosition);');
  };
  mat.customProgramCacheKey=()=> 'cozy-cat-coat-v5';
  materials.set(key,mat);return mat;
}
