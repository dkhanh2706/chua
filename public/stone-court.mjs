import * as THREE from 'three';
import {seededRandom} from './garden-layout.mjs';
import {addLightPool} from './night-lights.mjs';

export const paint=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.85,...extra});
export const lampGlass=()=>{const m=paint('#fff0cc',{emissive:'#ffcf7a',emissiveIntensity:0,roughness:.4});m.userData.nightEmission=1.8;return m;};
const box=new THREE.BoxGeometry(1,1,1),dummy=new THREE.Object3D();
// One InstancedMesh from [x,y,z,sx,sy,sz,rotY] rows.
export function instances(parent,geometry,material,rows,shadow=true){
  const mesh=new THREE.InstancedMesh(geometry,material,rows.length);
  rows.forEach(([x,y,z,sx=1,sy=1,sz=1,ry=0],i)=>{dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(0,ry,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.computeBoundingSphere();parent.add(mesh);return mesh;
}
export function pixels(w,h,color){
  const data=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set([...color(x,y),255],(y*w+x)*4);
  const t=new THREE.DataTexture(data,w,h);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;
  t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t;
}

// White stone balustrade with green glazed lattice panels along a list of [x,z] points.
export function balustrade(parent,points,y=0,height=.95){
  const lattice=pixels(64,32,(x,y)=>{const u=x%16-7.5,v=y%16-7.5,d=Math.abs(u)+Math.abs(v);return d<3||Math.abs(d-7.5)<1.6?[62,122,92]:[196,205,186];});
  const white=[],panels=[],caps=[];
  points.forEach(([x,z],i)=>{
    white.push([x,y+height*.55,z,.32,height*1.1,.32]);caps.push([x,y+height*1.18,z,.2,.26,.2]);
    if(!i)return;
    const [ax,az]=points[i-1],length=Math.hypot(x-ax,z-az),mx=(x+ax)/2,mz=(z+az)/2,ry=Math.atan2(-(z-az),x-ax);
    white.push([mx,y+height*.12,mz,length,height*.24,.28,ry],[mx,y+height*.92,mz,length,height*.14,.3,ry]);
    panels.push([mx,y+height*.55,mz,length-.3,height*.6,.12,ry]);
  });
  const stone=paint('#e9e6da');
  instances(parent,box,stone,white);instances(parent,new THREE.SphereGeometry(1,10,8),stone,caps);instances(parent,box,paint('#ffffff',{map:lattice}),panels);
}

// Granite court over the whole flat top of the mausoleum island. Inlays are thin layers with a depth offset.
export function buildStoneCourt(flagMap){
  const {ISLAND,FLAGPOLE,COURT_RAIL}=window,g=new THREE.Group(),random=seededRandom(1945);g.name='mausoleum-court';
  const tones=Array.from({length:16},()=>random()*22);
  const slabs=band=>pixels(256,256,(x,y)=>{
    const edge=Math.min(x,y,255-x,255-y),joint=x%64<1||y%64<1;
    const v=(joint?168:222+tones[(x>>6)+(y>>6)*4])+random()*11-(band&&edge<11?52:0);
    return[v,v,v];
  });
  const field=slabs(true),plain=slabs(false);
  const lay=(shapes,color,layer,map=plain)=>{
    const geometry=new THREE.ShapeGeometry(shapes,72);geometry.rotateX(-Math.PI/2);
    const uv=geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/8+.5,uv.getY(i)/8);
    const mesh=new THREE.Mesh(geometry,paint(color,{map,roughness:.72,polygonOffset:layer>0,polygonOffsetFactor:-layer,polygonOffsetUnits:-layer*4}));
    mesh.position.y=.01+layer*.004;mesh.receiveShadow=true;g.add(mesh);return mesh;
  };
  const circle=(x,z,r,hole=0)=>{const s=new THREE.Shape().absarc(x,-z,r,0,Math.PI*2);if(hole)s.holes.push(new THREE.Path().absarc(x,-z,hole,0,Math.PI*2,true));return s;};
  const polygon=points=>new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
  const rect=(x0,z0,x1,z1,inset=0)=>{
    const s=polygon([[x0,z0],[x1,z0],[x1,z1],[x0,z1]]);
    if(inset)s.holes.push(polygon([[x0+inset,z0+inset],[x1-inset,z0+inset],[x1-inset,z1-inset],[x0+inset,z1-inset]]));
    return s;
  };
  const polar=(cx,cz,r,a)=>[cx+Math.sin(a)*r,cz+Math.cos(a)*r];
  const cream='#f2eadb',red='#a5483c',dark='#6f7474',bronze='#e3bd74';

  lay(circle(ISLAND.x,ISLAND.z,ISLAND.flat),'#ddd6c8',0,field);
  lay([circle(ISLAND.x,ISLAND.z,ISLAND.flat,49.4)],red,1);lay([circle(ISLAND.x,ISLAND.z,49.1,48.7)],dark,1);
  // Processional way around the mausoleum, linked to the pier and the footbridge.
  lay([rect(-33.5,265.5,33.5,316.5,6),rect(27,314,33,327)],dark,1);
  lay([rect(-33,266,33,316,5),rect(27.5,315,32.5,327)],cream,2);
  lay([rect(-5.5,234,5.5,273)],dark,3);lay([rect(-5,234,5,273)],cream,4);lay([rect(-3.2,234,3.2,273)],red,5);
  // Bronze-drum medallion around the flagpole.
  const fx=(FLAGPOLE.x-500)/10,fz=(FLAGPOLE.y-350)/10,turn=Math.PI*2;
  lay([circle(fx,fz,13)],dark,6);lay([circle(fx,fz,12.6)],red,7);
  lay([
    circle(fx,fz,12.1,11.8),circle(fx,fz,10.1,9.85),circle(fx,fz,8.3,8),
    ...Array.from({length:36},(_,i)=>circle(...polar(fx,fz,10.95,i/36*turn),.5,.25)),
    ...Array.from({length:42},(_,i)=>polygon([polar(fx,fz,8.5,(i-.42)/42*turn),polar(fx,fz,8.5,(i+.42)/42*turn),polar(fx,fz,9.6,i/42*turn)])),
    polygon(Array.from({length:28},(_,i)=>polar(fx,fz,i%2?4.4:7.6,i/28*turn))),
  ],bronze,8);
  // Lotus rosettes fill the open corners.
  const rosettes=[[-25,253],[25,253],[0,325]];
  const petals=(x,z,r,count,shift)=>Array.from({length:count},(_,i)=>{
    const a=(i+shift)/count*turn,[tx,tz]=polar(x,z,r,a),[lx,lz]=polar(x,z,r*.62,a-.95*Math.PI/count),[rx,rz]=polar(x,z,r*.62,a+.95*Math.PI/count);
    const s=new THREE.Shape();s.moveTo(x,-z);s.quadraticCurveTo(lx,-lz,tx,-tz);s.quadraticCurveTo(rx,-rz,x,-z);return s;
  });
  lay(rosettes.map(([x,z])=>circle(x,z,6.2)),dark,1);lay(rosettes.map(([x,z])=>circle(x,z,5.8)),cream,2);
  lay(rosettes.flatMap(([x,z])=>petals(x,z,5.4,12,.5)),'#d58f86',3);lay(rosettes.flatMap(([x,z])=>petals(x,z,4.1,12,0)),red,4);lay(rosettes.map(([x,z])=>circle(x,z,1.1)),bronze,5);

  // Balustrade on the rim, open at the pier and at the footbridge.
  const first=COURT_RAIL.gaps[0],second=COURT_RAIL.gaps[1];
  for(const [from,to] of [[first.angle+first.half,second.angle+turn-second.half],[second.angle+second.half,first.angle-first.half]]){
    const span=to-from,n=Math.round(span*COURT_RAIL.radius/2.6);
    balustrade(g,Array.from({length:n+1},(_,i)=>polar(ISLAND.x,ISLAND.z,COURT_RAIL.radius,from+span*i/n)));
  }

  // Lamps and national flags alternate just inside the rim.
  const stone=[],poles=[],globes=[],flagPoles=[],flags=[];
  for(let i=0;i<24;i++){
    const a=(i+.5)/24*turn,[x,z]=polar(ISLAND.x,ISLAND.z,47,a);
    if(COURT_RAIL.gaps.some(gap=>Math.abs(Math.atan2(Math.sin(a-gap.angle),Math.cos(a-gap.angle)))<gap.half+.04))continue;
    stone.push([x,.3,z,.8,.6,.8,a]);
    if(i%2){
      poles.push([x,2.3,z,.09,3.6,.09],[x,3.7,z,1.5,.08,.08,a]);
      for(const [side,y] of [[-.7,3.95],[0,4.35],[.7,3.95]])globes.push([x+Math.cos(a)*side,y,z-Math.sin(a)*side,.25,.25,.25]);
      addLightPool(g,x,.07,z,4.5);
    }else{flagPoles.push([x,3.3,z,.06,5.6,.06]);flags.push([x-.95,5.3,z,1.8,1.2,1]);}
  }
  const post=new THREE.CylinderGeometry(1,1,1,10);
  instances(g,box,paint('#e9e6da'),stone);instances(g,box,paint('#4d5a55',{metalness:.4}),poles);instances(g,post,paint('#dfe4e6',{metalness:.5,roughness:.35}),flagPoles);
  instances(g,new THREE.SphereGeometry(1,14,10),lampGlass(),globes,false);
  const cloth=new THREE.PlaneGeometry(1,1,10,1),p=cloth.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getX(i)*7)*.1);cloth.computeVertexNormals();
  instances(g,cloth,paint('#ffffff',{map:flagMap,side:THREE.DoubleSide}),flags);
  return g;
}
