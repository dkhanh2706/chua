import * as THREE from 'three';
import {Details,lantern,plaque} from './ornaments.mjs';

const jade='#14645e',rose='#9c2822',gold='#ecb661',wood='#542527',stone='#dbd4bd';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);

// An inlaid stone compass in the court and a woven lotus runner inside.
function lotusInlay(parent,x,y,z,size,runner){
  if(typeof document==='undefined')return;
  const c=document.createElement('canvas');c.width=768;c.height=runner?2048:768;
  const g=c.getContext('2d');
  if(runner){
    g.fillStyle='#902823';g.fillRect(0,0,c.width,c.height);
    for(const [margin,w] of [[15,9],[39,4],[80,3]]){
      g.lineWidth=w;g.strokeStyle=gold;g.strokeRect(margin,margin,768-2*margin,c.height-2*margin);
    }
    for(const x of [60,708])for(let i=0;i<48;i++){
      g.save();g.translate(x,86+40*i);g.rotate(Math.PI/4);
      g.fillStyle=gold;g.fillRect(-7,-7,14,14);g.restore();
    }
  }
  for(const cy of runner?[424,1024,1624]:[384]){
    g.save();g.translate(384,cy);if(runner)g.scale(.68,.68);
    g.strokeStyle=runner?'#ebbc6a':'#e9d8ab';
    for(const [r,w,fill] of [[380,7,runner?rose:'#536d6a'],[354,3,null],[310,6,null],[287,3,null]]){
      g.beginPath();g.arc(0,0,r,0,2*Math.PI);
      if(fill){g.fillStyle=fill;g.fill();}
      g.lineWidth=w;g.stroke();
    }
    for(let i=0;i<48;i++){
      g.rotate(Math.PI/24);
      g.beginPath();g.moveTo(0,316);g.lineTo(9,332);g.lineTo(0,348);g.lineTo(-9,332);
      g.closePath();g.fillStyle='#dca457';g.fill();
    }
    for(const [count,r,fill] of [[16,276,runner?'#c65b36':'#73978a'],[8,193,runner?'#a13726':'#b97647'],[8,122,'#edc478']]){
      g.rotate(Math.PI/count);
      for(let j=0;j<count;j++){
        g.rotate(2*Math.PI/count);g.beginPath();g.moveTo(0,0);
        g.bezierCurveTo(r*.09,r*.35,r*.36,r*.55,0,r);
        g.bezierCurveTo(-r*.36,r*.55,-r*.09,r*.35,0,0);
        g.fillStyle=fill;g.fill();g.lineWidth=4;g.stroke();
      }
    }
    g.beginPath();g.arc(0,0,39,0,2*Math.PI);g.fillStyle='#c78236';g.fill();g.stroke();
    g.restore();
  }
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(size,size*c.height/c.width),new THREE.MeshStandardMaterial({
    map,alphaTest:.5,roughness:.87,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  }));
  plane.position.set(x,y,z);plane.name=runner?'lotus-runner':'lotus-inlay';plane.rotation.x=-Math.PI/2;
  plane.receiveShadow=true;parent.add(plane);
}

export function buildTempleDecor(root,z,half){
  const front=new Details(root);
  for(const [y,w,h,depth,color] of [[9.3,14.6,.38,1,rose],[9.6,15.2,.16,1.2,gold],[9.84,14.3,.28,.82,jade],[12.44,14.5,.25,1.16,gold],[12.9,15.1,.58,1.24,wood],[13.4,15.6,.3,1.4,jade]]){
    front.box(color,0,y,z+.45,w,h,depth);
  }
  for(const side of [-1,1]){
    const x=side*(half+.49);
    front.post('#c8351d',x,5.64,z+.59,.417,8.29);
    for(const [y,r,h,color] of [[1.51,.66,.62,stone],[1.93,.53,.22,gold],[2.22,.45,.13,gold],[8.5,.46,.13,gold],[8.93,.53,.36,jade],[9.22,.66,.14,gold]]){
      front.post(color,x,y,z+.59,r,h);
    }
    for(let j=0;j<4;j++){
      front.box(j%2?gold:jade,x,9.72+j*.35,z+.76,1.34+.48*j,.28,1.2+j*.21);
    }
    for(let i=0;i<6;i++){
      const y=.1+i*.1,stepZ=z+4.1-i*.68;
      front.box('#8c8c7f',side*(half+1.13),y+.12,stepZ,.44,.4+i*.2,.7);
      front.box(stone,side*(half+1.13),y*2+.27,stepZ,.56,.14,.73);
      front.box('#a1947d',0,y*2-.065,stepZ+.397,half*2+.96,.055,.028);
    }
    front.beam(stone,V(side*(half+1.13),.96,z+4.4),V(side*(half+1.13),1.96,z+.34),.27);
    for(const [dx,drop] of [[4.73,1.34],[6.8,.55]])lantern(front,side*dx,9.72,z+1.35,1.12,drop);
    for(let i=0;i<3;i++){
      const u=side*(4.35+i*.76);
      front.box(jade,u,11.18,z+.34,.62,2.1,.24);
      front.box(gold,u,11.18,z+.56,.46,.46,.16,[0,0,Math.PI/4]);
    }
    for(let i=0;i<3;i++)front.box(i===1?gold:jade,side*(6.92+i*.2),.028,19.48,.19,.016,21.9);
  }
  front.box(wood,0,11.2,z+.47,8.25,2.47,.7);
  plaque(root,'AN NHIÊN',0,11.2,z+.83,7.98,2.22);
  front.finish();
  lotusInlay(root,0,.042,18,12.4,false);
  lotusInlay(root,0,1.215,-5.45,6.65,true);

  const altar=new Details(root);
  for(const s of [-1,1]){
    for(let j=0;j<9;j++)altar.box(j%2?gold:rose,s*(.42+j*.9),6,-26.05,.13,8.6,.15);
    for(const x of [1.05,5.36,7.5])lantern(altar,s*x,13.72,-21.1,.8+x*.058,x===7.5?5.2:3.45);
    if(s===1)for(const y of [1.65,2.33,2.46])altar.box(gold,0,y,-19.76,12.08,.068,.09);
    for(let j=0;j<5;j++)altar.box(gold,s*(.53+j*1.11),1.99,-19.83,.28,.28,.09,[0,0,Math.PI/4]);
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8;
      altar.oval('#d7953a',s*3.15+Math.sin(a)*2.13,4.965+Math.cos(a)*2.13,-23.7,.38,.81,.08,[0,0,-a]);
    }
  }
  for(const [y,w] of [[9.4,17.1],[9.7,17.7],[10.16,18.2]])altar.box(y===9.7?rose:gold,0,y,-25.9,w,.23,.78);
  altar.finish();
}
