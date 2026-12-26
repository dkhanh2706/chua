import * as THREE from 'three';
import {Details} from './ornaments.mjs';
import {seededRandom} from './garden-layout.mjs';

const palettes=[
  ['#155248','#25735a','#58934f','#98bd59'],
  ['#a23f52','#da5864','#fa9293','#ffd4b5'],
  ['#9a3328','#de5426','#f38834','#ffc050']
];
const bark='#68402e',bud=new THREE.IcosahedronGeometry(1,0);
const foliage=new THREE.IcosahedronGeometry(1,1);
const p=foliage.attributes.position;
for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const r=1+.12*Math.cos(17*x+4*y)*Math.sin(z*9+y*3);
  p.setXYZ(i,x*r,y*r,z*r);
}
foliage.computeVertexNormals();

function tree(d,[x,z,h,type],random,light){
  const colors=palettes[type],twist=random()*6.28;
  const base=new THREE.Vector3(x,.12,z),knee=base.clone().add(new THREE.Vector3(.28,h*.36,-.16));
  const top=base.clone().add(new THREE.Vector3(-.22,h*.84,.16));
  d.beam(bark,base,knee,h*.067);d.beam(bark,knee,top,h*.045);
  const count=type?8:6;
  for(let i=0;i<=count;i++){
    const a=i*2.4+twist,t=i/count,r=i===count?0:h*(.34-t*.19);
    const branch=knee.clone().lerp(top,t*.84);
    const tip=new THREE.Vector3(x+Math.sin(a)*r,(type?.62:.51)*h+t*h*(type?.36:.48),z+Math.cos(a)*r);
    d.beam(bark,branch,tip,.21);
    const w=h*(.23+random()*.09)*(1-.28*t),height=w*(type?.83:.45);
    d.put(foliage,colors[i%2],tip.x,tip.y,tip.z,w,height,w*.81,a);
    for(let j=0;j<(light?4:5);j++){
      const b=j*(light?Math.PI/2:1.257)+a;
      d.put(light?bud:foliage,colors[1+((i+j)%2)],tip.x+w*.52*Math.cos(b),tip.y+height*(.42+random()*.27),
        tip.z+w*.58*Math.sin(b),w*.63,height*.77,w*.62,b);
    }
    for(let j=0;j<(light?5:10);j++){
      const b=j*2.4+a,rad=w*random();
      d.put(bud,colors[2+j%2],tip.x+Math.sin(b)*rad,tip.y+height*(1.28-.63*(rad/w)**2),
        tip.z+Math.cos(b)*rad,w*.22,height*.25,w*.25,b);
    }
  }
  d.post('#b8ab8f',x,.18,z,1.51,.42);
  d.post('#41675d',x,.4,z,1.4,.14);
  for(let j=0;j<16;j++){
    const a=j*2.4,r=.65+random()*.68,u=x+r*Math.cos(a),v=z+r*Math.sin(a);
    d.put(bud,j%2?'#477a43':'#779d44',u,.47,v,.53,.28+random()*.24,.47,a);
    d.put(bud,j%2?'#ffd773':'#fff0e0',u,.8,v,.15,.14,.15);
  }
}

export function buildGroves(parent,plots,name,light=false){
  const root=new THREE.Group();root.name=name+'-groves';parent.add(root);
  const random=seededRandom(1798);
  // Split the instances in patches so the far side costs nothing behind the camera.
  for(let i=0;i<plots.length;i+=4){
    const d=new Details(root);
    for(const spec of plots.slice(i,i+4))tree(d,spec,random,light);
    d.finish();
  }
  return root;
}

export function flowerBorder(d,x,z,length,angle,seed,colors){
  const random=seededRandom(seed),s=Math.sin(angle),c=Math.cos(angle);
  d.box('#476346',x,.23,z,length,.4,.86,angle);
  for(let j=0;j<length*5;j++){
    const u=random()*length,v=random()*.8-.4,h=.43+random()*.24;
    const px=x+(u-length/2)*c+v*s,pz=z-(u-length/2)*s+v*c;
    d.put(bud,j%2?'#5d8b42':'#99b346',px,.4,pz,.29,h*.54,.25,u);
    d.put(bud,colors[j%colors.length],px,h+.12,pz,.19,.15,.17,u);
  }
}
