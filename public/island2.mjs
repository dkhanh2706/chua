import {Details} from './ornaments.mjs';
import {flowerBorder} from './groves.mjs';
import * as THREE from 'three';
import {seededRandom} from './garden-layout.mjs';
import {paint,instances,lampGlass} from './stone-court.mjs';

const box=new THREE.BoxGeometry(1,1,1),COURT=5.4;

// Paved ribbon winding over the lawn to a small round court before the pond.
export function buildPath(){
  const g=new THREE.Group(),random=seededRandom(31);g.name='stone-path';
  const curve=new THREE.CatmullRomCurve3(window.PATH.map(([x,z])=>new THREE.Vector3(x,0,z))),points=curve.getPoints(48);
  const ribbon=(width,y,color)=>{
    const pos=[],idx=[];
    points.forEach(({x,z},i)=>{
      const t=curve.getTangent(i/48);
      pos.push(x-t.z*width/2,y,z+t.x*width/2,x+t.z*width/2,y,z-t.x*width/2);
      if(i)idx.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i);
    });
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,paint(color,{side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));mesh.receiveShadow=true;g.add(mesh);
  };
  ribbon(3.7,.03,'#75755f');ribbon(3.1,.04,'#c9c1ab');
  const [px,pz]=window.PATH[window.PATH.length-1];
  const disc=(r,y,color)=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.08,48),paint(color));m.position.set(px,y,pz);m.receiveShadow=true;g.add(m);};
  disc(COURT,.03,'#75755f');disc(COURT-.4,.07,'#c9c1ab');disc(2.3,.09,'#8f8c78');disc(2,.11,'#d9d2be');
  // Lantern pairs: three along the path, one at the court's entrance to the pond.
  const stone=[],glow=[],lantern=(x,z)=>{stone.push([x,.12,z,.62,.24,.62],[x,.5,z,.26,.6,.26],[x,.84,z,.54,.1,.54],[x,1.3,z,.74,.12,.74],[x,1.42,z,.36,.14,.36]);glow.push([x,1.07,z,.36,.36,.36]);};
  for(const t of [.12,.38,.62]){const p=curve.getPoint(t),d=curve.getTangent(t);for(const s of [-2.3,2.3])lantern(p.x+d.z*s,p.z-d.x*s);}
  for(const s of [-1,1]){lantern(px+s*4.1,pz+3.1);lantern(px+s*4.1,pz-3.1);}
  instances(g,box,paint('#aaa999'),stone);instances(g,box,lampGlass(),glow);
  const beds=new Details(g);
  for(let i=1;i<17;i++){
    const a=curve.getPoint((i-1)/20),b=curve.getPoint(i/20),t=b.clone().sub(a),n=t.clone().normalize();
    for(const s of [-3.24,3.24])flowerBorder(beds,(a.x+b.x)/2+n.z*s,(a.z+b.z)/2-n.x*s,
      t.length()+.1,-Math.atan2(t.z,t.x),i*345+s,['#ef8896','#fff5d7','#ffc16d']);
  }
  beds.finish();
  // Mossy kerb stones.
  const rocks=[];for(let i=0;i<=44;i++){const p=curve.getPoint(i/44*.8),d=curve.getTangent(i/44*.8);for(const s of [-1.95,1.95]){const r=.13+random()*.12;rocks.push([p.x+d.z*s,.04,p.z-d.x*s,r*1.4,r,r*1.2,random()*6]);}}
  instances(g,new THREE.IcosahedronGeometry(1,0),paint('#7f8a6b',{flatShading:true}),rocks);
  return g;
}
