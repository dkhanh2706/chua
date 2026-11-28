import * as THREE from 'three';
import {addLightPool} from './night-lights.mjs';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const paint=(color,roughness=.35,metalness=.05)=>new THREE.MeshStandardMaterial({color,roughness,metalness,side:THREE.DoubleSide});
const glow=color=>{const m=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0,roughness:.4});m.userData.nightEmission=1.8;return m;};
const glass=()=>new THREE.MeshStandardMaterial({color:'#7fb4c4',transparent:true,opacity:.3,roughness:.08,metalness:.3,side:THREE.DoubleSide,depthWrite:false});

function add(parent,geometry,material,x=0,y=0,z=0){
  const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=!material.transparent;mesh.receiveShadow=true;parent.add(mesh);return mesh;
}
function tube(parent,material,points,radius){
  const curve=new THREE.CatmullRomCurve3(points,false,'centripetal');
  return add(parent,new THREE.TubeGeometry(curve,Math.max(8,points.length*5),radius,8),material);
}
// A surface between two lines that share the parameter t in [0,1].
function ribbon(parent,material,steps,from,to){
  const positions=[],indices=[];
  for(let i=0;i<=steps;i++){
    positions.push(...from(i/steps).toArray(),...to(i/steps).toArray());
    if(i<steps){const a=i*2;indices.push(a,a+1,a+2,a+2,a+1,a+3);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
  return add(parent,g,material);
}
// A box with soft corners, seen from above and bevelled on top.
function soft(sx,sy,sz,r=.14){
  const b=Math.min(.06,sy/3),w=sx/2-b,d=sz/2-b,c=Math.min(r,w,d),s=new THREE.Shape();
  s.moveTo(-w+c,-d);s.lineTo(w-c,-d);s.quadraticCurveTo(w,-d,w,-d+c);s.lineTo(w,d-c);s.quadraticCurveTo(w,d,w-c,d);
  s.lineTo(-w+c,d);s.quadraticCurveTo(-w,d,-w,d-c);s.lineTo(-w,-d+c);s.quadraticCurveTo(-w,-d,-w+c,-d);
  const g=new THREE.ExtrudeGeometry(s,{depth:sy-2*b,bevelThickness:b,bevelSize:b,bevelSegments:3,curveSegments:5});
  g.rotateX(-Math.PI/2);g.translate(0,b-sy/2,0);return g;
}
function teakTexture(){
  const size=64,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const seam=x%16===0,shade=seam?.45:1+((x>>4)%2?.05:-.04)+Math.sin(y*.7+x)*.025;
    data.set([196*shade,148*shade,98*shade,255],(y*size+x)*4);
  }
  const map=new THREE.DataTexture(data,size,size);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;return map;
}

const STERN=-6,BOW=7.2;
// Half width of the deck at z metres from the centre.
const beam=z=>z<=1.5?2.85-.15*Math.max(0,(-z-3)/3):2.85*Math.max(0,1-((z-1.5)/(BOW-1.5))**2)**.8;
// Cross section from gunwale to keel: [width factor, height, bow rake].
const SECTION=[[1,1.2,1],[1,.62,.97],[.985,.46,.955],[.93,.2,.92],[.62,-.22,.82],[0,-.4,.74]];
const edge=(side,z,level)=>{const [w,y,rake]=SECTION[level];return V(side*beam(z)*w,y,z>1.5?1.5+(z-1.5)*rake:z);};
const along=(a,b)=>t=>a+(b-a)*t;

// The yacht visitors share: open decks, so the overhead camera sees every seat. +z is the bow.
export function buildYacht(){
  const white=paint('#f7f8f8',.22,.12),graphite=paint('#1f2a33',.3,.35),accent=paint('#19b6c4',.3,.2),chrome=paint('#d7dee2',.22,.8);
  const base=paint('#eceae4',.5),cushion=paint('#2d4752',.85),pad=paint('#d9d3c4',.9),teak=paint('#ffffff',.75),led=glow('#7ff3ff'),pane=glass();
  teak.map=teakTexture();
  const yacht=new THREE.Group();yacht.name='drivable-yacht';
  const length=along(STERN,BOW);
  for(const side of [-1,1]){
    [white,accent,white,graphite,graphite].forEach((material,level)=>ribbon(yacht,material,48,t=>edge(side,length(t),level),t=>edge(side,length(t),level+1)));
    tube(yacht,chrome,Array.from({length:25},(_,i)=>edge(side,length(i/24),0)),.07);
    tube(yacht,led,Array.from({length:25},(_,i)=>edge(side,length(i/24),2).multiply(V(1.012,1,1))),.028);
    // Glass balustrade with a boarding gap amidships.
    for(const [a,b] of [[STERN+.1,-3.3],[1.1,6.5]]){
      const z=along(a,b),at=(t,y)=>V(side*beam(z(t))*.97,y,z(t));
      ribbon(yacht,pane,20,t=>at(t,1.22),t=>at(t,1.72));
      tube(yacht,chrome,Array.from({length:13},(_,i)=>at(i/12,1.75)),.035);
      for(const t of [0,.5,1])tube(yacht,chrome,[at(t,1.15),at(t,1.75)],.03);
    }
  }
  const transom=new THREE.Shape([...SECTION.map((_,i)=>edge(1,STERN,i)),...SECTION.map((_,i)=>edge(-1,STERN,i)).reverse().slice(1)].map(p=>new THREE.Vector2(p.x,p.y)));
  add(yacht,new THREE.ShapeGeometry(transom),white,0,0,STERN);
  // Swim platform and tail lights.
  add(yacht,soft(4.4,.18,.95,.35),white,0,.25,STERN-.4);
  add(yacht,soft(4,.05,.7,.25),teak,0,.37,STERN-.4);
  for(const x of [-1.9,1.9])add(yacht,soft(.55,.1,.06),led,x,.72,STERN-.03);
  const outline=[];
  for(let i=0;i<=40;i++){const z=length(i/40);outline.push(new THREE.Vector2(beam(z)*.99,z));}
  for(let i=39;i>=0;i--){const z=length(i/40);outline.push(new THREE.Vector2(-beam(z)*.99,z));}
  const floor=new THREE.ShapeGeometry(new THREE.Shape(outline));floor.rotateX(Math.PI/2);
  add(yacht,floor,teak,0,.945,0);
  // Passenger loungers sit exactly under the shared seat positions.
  for(const seat of window.BOAT_SEATS.slice(1)){
    const bx=seat.x-Math.sin(seat.heading)*.55,bz=seat.z-Math.cos(seat.heading)*.55,side=Math.abs(Math.sin(seat.heading))>.5;
    add(yacht,soft(side?1:1.6,.34,side?1.6:1,.28),base,seat.x,1.12,seat.z);
    add(yacht,soft(side?.96:1.54,.18,side?1.54:.96,.26),cushion,seat.x,1.37,seat.z);
    add(yacht,soft(side?.24:1.54,.72,side?1.54:.24,.1),cushion,bx,1.76,bz);
    add(yacht,soft(side?.26:1.4,.07,side?1.4:.26,.1),accent,bx,2.15,bz);
  }
  // Streamlined foredeck, sun pads and wraparound windscreen.
  add(yacht,soft(2.9,.55,2.1,.9),white,0,1.22,3.8);
  add(yacht,soft(2.96,.09,2.16,.92),graphite,0,1.15,3.8);
  for(const x of [-.62,.62])add(yacht,soft(1,.14,1.3,.35),pad,x,1.56,4);
  const arc={start:-1.15,length:2.3},screen=(radius,y,t)=>{const a=arc.start+arc.length*t;return V(Math.sin(a)*radius,y,2.2+Math.cos(a)*radius*.85);};
  ribbon(yacht,pane,24,t=>screen(1.62,1.45,t),t=>screen(1.42,2.05,t));
  tube(yacht,chrome,Array.from({length:13},(_,i)=>screen(1.42,2.07,i/12)),.04);
  add(yacht,soft(1,.85,.45,.18),graphite,0,1.38,2.45);
  add(yacht,soft(.6,.05,.25,.08),led,0,1.83,2.4).rotation.x=-.35;
  add(yacht,new THREE.TorusGeometry(.32,.045,8,28),chrome,0,1.78,2.1).rotation.x=-.35;
  // Stern arch with a light bar.
  tube(yacht,white,[V(-2.55,.95,-4.7),V(-2.45,2.2,-5.2),V(-1.7,2.95,-5.5),V(0,3.1,-5.55),V(1.7,2.95,-5.5),V(2.45,2.2,-5.2),V(2.55,.95,-4.7)],.11);
  add(yacht,soft(1.5,.08,.14),led,0,2.97,-5.55);
  add(yacht,new THREE.SphereGeometry(.2,16,8,0,Math.PI*2,0,Math.PI/2),graphite,0,3.18,-5.55);
  for(const [x,color] of [[-1,'#ff5a50'],[1,'#45e08a']])add(yacht,new THREE.SphereGeometry(.09,10,8),glow(color),x*beam(4.6),1.28,4.6);
  // Stern rail and flag.
  tube(yacht,chrome,[V(-2.55,1.75,-5.9),V(2.55,1.75,-5.9)],.035);
  for(const x of [-2.55,-1.1,1.1,2.55])tube(yacht,chrome,[V(x,.95,-5.9),V(x,1.75,-5.9)],.03);
  tube(yacht,chrome,[V(0,.95,-5.9),V(0,3.4,-6.15)],.035);
  add(yacht,new THREE.BoxGeometry(.04,.48,.78),paint('#d8382c',.7),0,3.1,-6.55);
  return yacht;
}

// Wide modern jetties: composite decking, glass balustrade, LED edges and a lit parking bay.
export function buildDocks(){
  const docks=new THREE.Group();docks.name='boat-docks';
  const top=window.DOCK_Y,half=window.DOCK_HALF,wy=window.COAST.waterY;
  const deck=paint('#ffffff',.8,0),white=paint('#f1f3f3',.35,.1),steel=paint('#5b6a73',.35,.6),chrome=paint('#d7dee2',.22,.8),led=glow('#7ff3ff'),lamp=glow('#ffe3ae'),pane=glass();
  const box=new THREE.BoxGeometry(1,1,1),pile=new THREE.CylinderGeometry(.2,.2,1,12),dummy=new THREE.Object3D();
  const instances=(geometry,material,list)=>{
    const mesh=new THREE.InstancedMesh(geometry,material,list.length);
    list.forEach(([x,y,z,sx,sy,sz],i)=>{dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
    mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();docks.add(mesh);return mesh;
  };
  window.DOCKS.forEach((d,index)=>{
    const length=d.z1-d.z0,middle=(d.z0+d.z1)/2,count=Math.floor(length/.6),berth=window.BERTHS[index],bz=(berth.y-350)/10,bx=(berth.x-500)/10;
    const planks=instances(box,deck,Array.from({length:count},(_,i)=>[d.x,top-.07,d.z0+(i+.5)*length/count,half*2-.3,.12,length/count-.035]));
    const tones=['#b99a78','#ad8e6e','#c3a583'].map(c=>new THREE.Color(c));
    for(let i=0;i<count;i++)planks.setColorAt(i,tones[(i*7)%3]);
    const beams=[],strips=[],piles=[],posts=[],caps=[];
    for(const side of [-1,1]){
      const x=d.x+side*half;
      beams.push([x,top-.17,middle,.34,.34,length]);
      strips.push([x+side*.18,top-.12,middle,.03,.07,length]);
      for(let i=0;i<=4;i++)piles.push([x,top-1.75,d.z0+.8+i*(length-1.6)/4,1,2.9,1]);
      // Balustrade only above water, left open beside the parked yacht.
      for(let z=d.z0;z+2.5<=d.z1+.01;z+=2.5){
        const mid=z+1.25,ground=Math.max(window.coastHeight(x,mid),window.islandHeight(x,mid));
        if(ground>top-.2||side>0&&Math.abs(mid-bz)<8)continue;
        const rx=x+side*.1;
        add(docks,new THREE.BoxGeometry(.04,.62,2.3),pane,rx,top+.42,mid);
        posts.push([rx,top+.4,z+.05,.08,.82,.08],[rx,top+.4,z+2.45,.08,.82,.08],[rx,top+.82,mid,.1,.07,2.45]);
      }
      for(let z=d.z0+4;z<d.z1;z+=7){
        const lx=x+side*.05;
        caps.push([lx,top+1.08,z,.22,.12,.22]);posts.push([lx,top+.5,z,.14,1.05,.14]);
        addLightPool(docks,x-side*1.1,top+.012,z,1.8);
      }
    }
    instances(box,white,beams);instances(box,led,strips);instances(pile,steel,piles);instances(box,chrome,posts);instances(box,lamp,caps);
    // The parking bay: a glowing frame on the water, marked by two buoys.
    const bay=new THREE.MeshBasicMaterial({color:'#8ffcff',transparent:true,opacity:.75,depthWrite:false});
    const frame=[];
    for(const z of [-7.6,-5.4,-3.2,3.2,5.4,7.6])frame.push([bx+3.6,wy+.5,bz+z,.18,.06,1.5]);
    for(const z of [-8.4,8.4])frame.push([bx+2.4,wy+.5,bz+z,2.2,.06,.18]);
    instances(box,bay,frame).name='parking-bay';
    for(const z of [-8.4,8.4]){
      add(docks,new THREE.CylinderGeometry(.28,.42,.9,12),paint('#ff7a45',.45),bx+3.8,wy+.55,bz+z);
      add(docks,new THREE.SphereGeometry(.18,12,8),led,bx+3.8,wy+1.15,bz+z);
    }
    // Soft fenders cushion the hull.
    for(const z of [-3.5,0,3.5])add(docks,new THREE.CapsuleGeometry(.12,.5,4,10),steel,d.x+half+.2,top-.4,bz+z);
  });
  return docks;
}
