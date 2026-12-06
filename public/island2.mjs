import * as THREE from 'three';
import {seededRandom} from './garden-layout.mjs';
import {paint,instances,lampGlass} from './stone-court.mjs';

const box=new THREE.BoxGeometry(1,1,1);
const pathDistance=(x,z)=>Math.min(...window.PATH.slice(1).map(([bx,bz],i)=>{
  const [ax,az]=window.PATH[i],dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-ax-dx*t,z-az-dz*t);
}));

// Timber footbridge with red rails over the strait between the islands.
export function buildBridge(){
  const {BRIDGE}=window,g=new THREE.Group(),length=BRIDGE.z1-BRIDGE.z0,mid=(BRIDGE.z0+BRIDGE.z1)/2,top=BRIDGE.y,w=BRIDGE.half*2;
  g.name='island-footbridge';
  const planks=Math.floor(length/.5),water=window.COAST.waterY;
  instances(g,box,paint('#a98a64'),Array.from({length:planks},(_,i)=>[BRIDGE.x,top-.08,BRIDGE.z0+(i+.5)*length/planks,w,.16,length/planks-.04]));
  const red=paint('#8d2f26'),rails=[],posts=[],piles=[];
  for(const side of [-1,1]){
    const x=BRIDGE.x+side*(BRIDGE.half-.1);
    rails.push([x,top+.95,mid,.12,.1,length],[x,top+.5,mid,.08,.08,length],[BRIDGE.x+side*BRIDGE.half,top-.25,mid,.3,.3,length]);
    for(let z=BRIDGE.z0+1;z<=BRIDGE.z1;z+=3){posts.push([x,top+.55,z,.16,1.1,.16]);piles.push([x,(water+top)/2-.4,z,.34,top-water+.8,.34]);}
  }
  instances(g,box,red,rails);instances(g,box,red,posts);
  instances(g,new THREE.CylinderGeometry(.5,.5,1,10),paint('#5d4632'),piles);
  // Stone lanterns at both ends.
  const lantern=paint('#cfc9bb'),glow=lampGlass();
  for(const z of [BRIDGE.z0-.8,BRIDGE.z1+.8])for(const side of [-1,1]){
    const x=BRIDGE.x+side*(BRIDGE.half+.5);
    instances(g,box,lantern,[[x,.5,z,.5,1,.5],[x,1.35,z,.8,.12,.8]]);instances(g,box,glow,[[x,1.1,z,.4,.4,.4]]);
  }
  return g;
}

// Flat ribbon along the PATH polyline: pale paving with a darker kerb.
export function buildPath(){
  const g=new THREE.Group();g.name='stone-path';
  const ribbon=(width,y,color)=>{
    const pts=window.PATH,pos=[],idx=[];
    pts.forEach(([x,z],i)=>{
      const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),nx=-dz/l*width/2,nz=dx/l*width/2;
      pos.push(x+nx,y,z+nz,x-nx,y,z-nz);
      if(i)idx.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i);
    });
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,paint(color,{side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));mesh.receiveShadow=true;g.add(mesh);
  };
  ribbon(4.2,.03,'#8f8672');ribbon(3.4,.04,'#d8cdb6');
  // Round plaza and lanterns at the far end.
  const [px,pz]=window.PATH[window.PATH.length-1];
  const disc=(r,y,color)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.08,40),paint(color));m.position.set(px,y,pz);m.receiveShadow=true;g.add(m);};
  disc(8,.03,'#8f8672');disc(7.3,.07,'#d8cdb6');disc(2.2,.11,'#a65d50');disc(1.4,.15,'#e8e2d4');
  const stone=paint('#cfc9bb'),glow=lampGlass();
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3+.5,x=px+Math.sin(a)*6.3,z=pz+Math.cos(a)*6.3;
    instances(g,box,stone,[[x,.5,z,.5,1,.5],[x,1.4,z,.9,.14,.9]]);instances(g,box,glow,[[x,1.1,z,.42,.4,.42]]);
    instances(g,box,stone,[[px+Math.sin(a+.5)*5.2,.3,pz+Math.cos(a+.5)*5.2,1.6,.3,.5,a+.5]]);
  }
  return g;
}

// Lawn, flowers, spreading trees and areca palms around the pagoda pond.
export function buildGrassland(){
  const g=new THREE.Group(),random=seededRandom(77),island=window.ISLAND2,pond=window.PAGODA;g.name='island-grassland';
  const [px,pz]=window.PATH[window.PATH.length-1];
  const ok=(x,z,margin)=>pathDistance(x,z)>2.4+margin&&Math.hypot(x-px,z-pz)>8.3+margin&&Math.max(Math.abs(x-pond.x),Math.abs(z-pond.z))>pond.bank+margin*.6;
  const spots=(count,min,max,margin,apart=0)=>{
    const out=[];
    for(let n=0;out.length<count&&n<count*60;n++){
      const a=random()*Math.PI*2,r=Math.sqrt(min*min+random()*(max*max-min*min)),x=island.x+Math.sin(a)*r,z=island.z+Math.cos(a)*r;
      if(ok(x,z,margin)&&out.every(p=>Math.hypot(p[0]-x,p[1]-z)>apart))out.push([x,z,window.islandHeight(x,z)]);
    }
    return out;
  };
  const tint=(mesh,colors)=>{const list=colors.map(c=>new THREE.Color(c));for(let i=0;i<mesh.count;i++)mesh.setColorAt(i,list[Math.floor(random()*list.length)]);};
  tint(instances(g,new THREE.ConeGeometry(.09,.5,4).translate(0,.25,0),paint('#ffffff'),spots(900,0,island.flat+5,.2).map(([x,z,y])=>[x,y-.03,z,1+random(),.5+random()*.7,1+random()]),false),['#5f9a46','#74ad55','#4f8a3c','#86b862']);
  tint(instances(g,new THREE.IcosahedronGeometry(.11,0),paint('#ffffff'),spots(260,0,island.flat+2,.4).map(([x,z,y])=>[x,y+.3,z]),false),['#f6d22c','#ffffff','#e98fb0','#b99be8']);
  // Leaves are one instanced mesh over darker solid cores, so full crowns stay cheap.
  const trunks=[],cores=[],leaves=[];
  const crown=(x,y,z,rx,ry,count)=>{
    cores.push([x,y,z,rx*.82,ry*.8,rx*.82]);
    for(let i=0;i<count;i++){
      const a=random()*Math.PI*2,u=random()*1.7-.7,r=Math.sqrt(Math.max(0,1-u*u)),k=.85+random()*.25,s=.75+random()*.5;
      leaves.push([x+Math.cos(a)*r*rx*k,y+u*ry*k,z+Math.sin(a)*r*rx*k,.42*s,.15*s,.28*s,random()*6]);
    }
  };
  for(const [x,z,y] of spots(34,12,island.flat+3,2.4,4)){
    const h=1.9+random()*1.5;trunks.push([x,y+h/2,z,.26,h+.4,.26]);
    crown(x,y+h+1.7,z,2.5,2.1,150);
    for(let i=0;i<3;i++){const a=i*2.1+random();crown(x+Math.cos(a)*1.7,y+h+.5+random()*.7,z+Math.sin(a)*1.7,1.6,1.05,70);}
  }
  for(const [x,z,y] of spots(44,10,island.flat+2,1.1,2.5))crown(x,y+.4,z,.85+random()*.4,.6,26);
  const fronds=[],shafts=[];
  for(const [x,z,y] of spots(9,16,island.flat+2,1.4,5)){
    const h=8+random()*2.5;trunks.push([x,y+h/2,z,.13,h,.13]);shafts.push([x,y+h+.4,z,.17,1.2,.17]);
    for(let i=0;i<10;i++)fronds.push([x,y+h+.9,z,1,.8+random()*.5,1,i/10*Math.PI*2+random()*.3]);
  }
  instances(g,new THREE.CylinderGeometry(.8,1,1,8),paint('#7d6a52'),trunks);instances(g,new THREE.CylinderGeometry(.6,1,1,8),paint('#7fae4a'),shafts);
  instances(g,new THREE.IcosahedronGeometry(1,1),paint('#2f6429'),cores);
  tint(instances(g,new THREE.OctahedronGeometry(1,0),paint('#ffffff'),leaves,false),['#3f7f33','#54963c','#6cae45','#86c152']);
  const frond=new THREE.PlaneGeometry(2.8,.75,8,2).rotateX(-Math.PI/2).translate(1.4,0,0),p=frond.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i)/2.8,z=p.getZ(i);p.setY(i,Math.sin(x*2.6)*1.1-x*x*1.2-Math.abs(z)*.7);p.setZ(i,z*Math.sin(Math.min(1,x*1.02+.08)*Math.PI*.96));}
  frond.computeVertexNormals();instances(g,frond,paint('#6fa83c',{side:THREE.DoubleSide}),fronds);
  return g;
}
