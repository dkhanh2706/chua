import * as THREE from 'three';

let glowMap;
export function addLightPool(parent,x,y,z,radius=5,stretch=1){
  if(!glowMap){
    const size=64,data=new Uint8Array(size*size*4);
    for(let row=0;row<size;row++)for(let col=0;col<size;col++){
      const r=Math.hypot((col+.5)/size*2-1,(row+.5)/size*2-1),i=(row*size+col)*4;
      data[i]=255;data[i+1]=204;data[i+2]=117;data[i+3]=Math.round(Math.max(0,1-r)**2*150);
    }
    glowMap=new THREE.DataTexture(data,size,size);glowMap.needsUpdate=true;
  }
  const material=new THREE.MeshBasicMaterial({map:glowMap,transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(radius*2,radius*2),material);pool.rotation.x=-Math.PI/2;pool.position.set(x,y,z);pool.scale.y=stretch;pool.userData.nightGlow=.64;pool.name='warm-lamp-pool';parent.add(pool);return pool;
}

export function addNightLight(parent,x,y,z,intensity=100,distance=22){
  const light=new THREE.PointLight('#ffd697',0,distance,2);light.position.set(x,y,z);light.userData.nightLight=intensity;light.name='warm-night-light';parent.add(light);return light;
}

export class DayNightCycle{
  constructor(view){
    this.view=view;this.amount=0;this.mode='day';this.uniform={value:0};this.emitters=[];this.lights=[];this.glows=[];
    this.sunDirection=new THREE.Vector3(-.44,.46,-1);this.sunset={value:0};this.rain={value:0};this.raining=false;
    this.discColor=new THREE.Color('#fffed6');this.duskSky=new THREE.Color('#f69b82');this.duskSun=new THREE.Color('#ff9551');
    this.duskAmbient=new THREE.Color('#ffd7ce');this.duskGround=new THREE.Color('#b07483');
    this.overcast=new THREE.Color('#869fb2');
    this.daySky=new THREE.Color('#f2dfc1');this.nightSky=new THREE.Color('#2a4766');
    this.daySun=new THREE.Color('#ffe2b5');this.nightSun=new THREE.Color('#94b7ed');
    this.dayAmbient=new THREE.Color('#e0f1ff');this.nightAmbient=new THREE.Color('#8baee8');this.dayGround=new THREE.Color('#aea693');this.nightGround=new THREE.Color('#263b48');this.moonColor=new THREE.Color('#e2edff');
  }
  collect(){
    this.view.worldRoot.traverse(o=>{
      if(o.userData.nightLight)this.lights.push(o);
      if(o.userData.nightGlow)this.glows.push(o);
      if(o.material?.userData.nightEmission&&!this.emitters.includes(o.material))this.emitters.push(o.material);
    });
  }
  setMode(mode){if(!['day','night','sunset'].includes(mode))return;this.mode=mode;this.view.canvas.dataset.timeOfDay=mode;}
  update(dt,inside){
    const v=this.view;this.amount=THREE.MathUtils.damp(this.amount,this.mode==='night'||this.forcedNight?1:0,3,dt);const n=this.amount;this.uniform.value=n;
    const s=this.sunset.value=THREE.MathUtils.damp(this.sunset.value,this.mode==='sunset'&&!this.forcedNight?1:0,3,dt);
    const rain=this.rain.value=THREE.MathUtils.damp(this.rain.value,this.raining?1:0,2.5,dt);
    this.sunDirection.y=.46-.333*s;
    const lamps=Math.min(1,n+s*.63);
    v.scene.background.copy(this.daySky).lerp(this.duskSky,s).lerp(this.nightSky,n).lerp(this.overcast,rain*(.36-.27*n));v.scene.fog.color.copy(v.scene.background);
    v.daylight.color.copy(this.dayAmbient).lerp(this.duskAmbient,s).lerp(this.nightAmbient,n);v.daylight.groundColor.copy(this.dayGround).lerp(this.duskGround,s).lerp(this.nightGround,n);
    v.daylight.intensity=THREE.MathUtils.damp(v.daylight.intensity,inside?THREE.MathUtils.lerp(v.mobile?1.15:.48,v.mobile?.85:.36,n):THREE.MathUtils.lerp(1.8-.43*s,v.photo?1.58:v.mobile?.9:.73,n),3,dt);
    v.sunlight.color.copy(this.daySun).lerp(this.duskSun,s).lerp(this.nightSun,n);v.sunlight.intensity=THREE.MathUtils.damp(v.sunlight.intensity,inside?THREE.MathUtils.lerp(.55,.18,n):THREE.MathUtils.lerp(2.2-.5*s,.38,n)*(1.-rain*.46),3,dt);
    v.renderer.toneMappingExposure=THREE.MathUtils.damp(v.renderer.toneMappingExposure,inside?.92:THREE.MathUtils.lerp(1.02,1.14,n),3,dt);
    for(const light of this.lights){light.visible=lamps>.005;light.intensity=light.userData.nightLight*lamps;}
    for(const glow of this.glows){glow.visible=lamps>.005;glow.material.opacity=glow.userData.nightGlow*lamps;}
    for(const material of this.emitters)material.emissiveIntensity=material.userData.nightEmission*lamps;
    if(v.skyDisc){const scale=v.skyDisc.userData.distanceScale||1;v.skyDisc.position.copy(v.camera.position).addScaledVector(this.sunDirection,1050);
      v.skyDisc.material.color.copy(this.discColor).lerp(this.moonColor,n).lerp(this.overcast,rain*.8);v.skyDisc.scale.set((7-3*n)*scale,(7-3*n)*scale,(3-1.5*n)*scale);}
    if(v.stars)v.stars.material.opacity=n*.85;
  }
}
