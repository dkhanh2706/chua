import {Details,lantern} from './ornaments.mjs';
import {flowerBorder} from './groves.mjs';
import * as THREE from 'three';
import {seededRandom} from './garden-layout.mjs';
import {paint,pixels,instances,balustrade,lampGlass} from './stone-court.mjs';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const box=new THREE.BoxGeometry(1,1,1);
// The front faces away from the sun, so a little self-light stands in for the open sky.
const shade=color=>({emissive:color,emissiveIntensity:.22});

// Chùa Một Cột, measured off a photograph. Local y=0 is the pond surface, the stair leaves towards -x,
// the ridge runs along z so a white-edged gable faces the footbridge.
function buildShrine(stairEnd,bankY){
  const root=new THREE.Group(),random=seededRandom(1049);root.name='one-pillar-shrine';
  const add=(geometry,material,x=0,y=0,z=0)=>{const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;root.add(m);return m;};
  const tube=(points,radius,material,segments=16)=>add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),segments,radius,6),material);
  const timber=[];
  const beam=(a,b,w,h=w)=>{
    const d=b.clone().sub(a),length=d.length(),m=new THREE.Matrix4().lookAt(b,a,Math.abs(d.y)>length*.99?V(1,0,0):V(0,1,0));
    timber.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),new THREE.Quaternion().setFromRotationMatrix(m),V(w,h,length)));
  };

  // One weathered, whitewashed pillar, greener near the water.
  const plaster=pixels(64,64,(x,y)=>{const stain=Math.max(0,1-y/26)*60+(random()<.12?22:0),v=222+random()*16-stain;return[v-stain*.15,v,v-stain*.5];});
  const white=paint('#ffffff',{map:plaster});
  add(new THREE.CylinderGeometry(.62,.64,4,28),white,0,1,0);

  // Heavy timber frame: eight braces spring from the pillar to the hanging posts.
  const F=3,H=1.85,I=.65;
  for(const s of [-1,1])for(const t of [-1,1])for(const swap of [false,true]){
    const at=(u,y,v)=>swap?V(v,y,u):V(u,y,v);
    const a=at(s*.5,.95,t*.3),b=at(s*1.15,1.42,t*.5),c=at(s*H,2.2,t*I);
    beam(a,b,.17,.24);beam(b,c,.17,.24);
  }
  for(const y of [2.15,2.72])for(const s of [-I,I]){beam(V(-2.1,y,s),V(2.1,y,s),.17,.2);beam(V(s,y+.1,-2.1),V(s,y+.1,2.1),.17,.2);}
  for(const s of [-H,H]){beam(V(-2.1,2.3,s),V(2.1,2.3,s),.14,.2);beam(V(s,2.3,-2.1),V(s,2.3,2.1),.14,.2);}
  const rim=[-H,-I,I,H];
  for(const x of rim)for(const z of rim)if(Math.abs(x)===H||Math.abs(z)===H){const corner=Math.abs(x)===Math.abs(z);beam(V(x,1.85,z),V(x,4.5,z),corner?.24:.17);}
  beam(V(0,F-.08,-2.1),V(0,F-.08,2.1),4.2,.16);
  for(const s of [-H,H]){beam(V(-H,4.4,s),V(H,4.4,s),.16,.22);beam(V(s,4.4,-H),V(s,4.4,H),.16,.22);}
  // Balcony rail, open where the stair arrives.
  const rail=(a,b)=>{
    for(const y of [.12,.5])beam(a.clone().setY(F+y),b.clone().setY(F+y),.07);
    const n=Math.round(a.distanceTo(b)/.17);for(let i=1;i<n;i++){const p=a.clone().lerp(b,i/n);beam(p.clone().setY(F+.1),p.clone().setY(F+.5),.035);}
  };
  rail(V(-H,0,-H),V(H,0,-H));rail(V(-H,0,H),V(H,0,H));rail(V(H,0,-H),V(H,0,H));rail(V(-H,0,-H),V(-H,0,-I));rail(V(-H,0,I),V(-H,0,H));
  // Rafters under the eaves.
  for(let i=-6;i<=6;i++)for(const s of [-1,1]){const u=i*.36;beam(V(u,4.4,s*1.6),V(u,4.04,s*2.65),.07);beam(V(s*1.6,4.4,u),V(s*2.65,4.04,u),.07);}
  const frame=new THREE.InstancedMesh(box,paint('#713622',shade('#713622')),timber.length);
  timber.forEach((m,i)=>frame.setMatrixAt(i,m));frame.castShadow=frame.receiveShadow=true;frame.computeBoundingSphere();root.add(frame);

  // Shrine room with a lit golden altar facing the stair.
  const wood=paint('#903924',shade('#903924')),gold=paint('#d8ab45',{metalness:.35,roughness:.4});
  instances(root,box,wood,[[1.1,3.75,0,.08,1.5,2.28],[0,3.75,-1.1,2.28,1.5,.08],[0,3.75,1.1,2.28,1.5,.08],[-1.1,3.75,-.85,.08,1.5,.55],[-1.1,3.75,.85,.08,1.5,.55],[-1.1,4.38,0,.08,.25,1.2]]);
  instances(root,box,gold,[[.55,3.3,0,.6,.6,1.3],[.8,4,0,.06,.8,.9]]);
  add(new THREE.SphereGeometry(.26,14,10),gold,.5,3.85,0);add(new THREE.SphereGeometry(.14,12,8),gold,.5,4.2,0);

  // Hip-and-gable roof as a height field: concave slopes, corners that sweep out and up.
  const E=2.85,G=1.6,base=4.2,rise=1.95;
  const slope=d=>base+rise*(1-d/E)**1.35;
  const point=(d,s,alongX)=>{
    const w=Math.max(0,(d-G)/(E-G)),corner=Math.abs(s)**5*w*w,out=1+.13*corner,y=slope(d)+corner*.95,u=s*Math.max(d,G)*out;
    return alongX?V(d*out,y,u):V(u,y,d*out);
  };
  const tiles=pixels(64,64,(x,y)=>{
    const row=y>>4,u=(x+(row%2)*8)%16-7.5,v=y%16,edge=v<2+u*u*.09,n=random()*24;
    return edge?[83+n,39+n,26+n]:[182+n+v,81+n+v,47+n];
  });
  const top=paint('#ffffff',{map:tiles,side:THREE.DoubleSide}),under=paint('#5a4030',{side:THREE.DoubleSide,...shade('#5a4030')});
  const sheet=(alongX,sign,end)=>{
    const rows=18,columns=40,position=[],uv=[],index=[];
    for(let i=0;i<=rows;i++)for(let j=0;j<=columns;j++){
      const d=E+(end-E)*i/rows,p=point(d,j/columns*2-1,alongX);if(alongX)p.x*=sign;else p.z*=sign;
      position.push(p.x,p.y,p.z);uv.push((alongX?p.z:p.x)*1.6,(E-d)*2);
      if(i<rows&&j<columns){const a=i*(columns+1)+j,b=a+columns+1;if(alongX===(sign>0))index.push(a,b,a+1,a+1,b,b+1);else index.push(a,a+1,b,a+1,b+1,b);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeVertexNormals();
    add(geometry,top);add(geometry,under,0,-.11,0).castShadow=false;
    const eave=Array.from({length:25},(_,j)=>{const p=point(E,j/12-1,alongX);if(alongX)p.x*=sign;else p.z*=sign;p.y-=.05;return p;});
    tube(eave,.075,paint('#6d4c36'),48);
  };
  for(const sign of [-1,1]){sheet(true,sign,0);sheet(false,sign,G-.3);}
  const mortar=paint('#b58a55'),pale=paint('#efe8d6',shade('#efe8d6'));
  const curl=(p,dx,dz,size)=>tube([p,V(p.x+dx*.22*size,p.y+.2*size,p.z+dz*.22*size),V(p.x+dx*.3*size,p.y+.5*size,p.z+dz*.3*size),V(p.x+dx*.05*size,p.y+.68*size,p.z+dz*.05*size),V(p.x-dx*.1*size,p.y+.5*size,p.z-dz*.1*size)],.055*size,mortar,20);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    tube(Array.from({length:9},(_,i)=>{const p=point(G+(E-G)*i/8,1,true);return V(p.x*sx,p.y+.06,p.z*sz);}),.09,mortar,24);
    const tip=point(E,1,true);tip.set(tip.x*sx,tip.y+.04,tip.z*sz);curl(tip,sx*.7,sz*.7,.6);
    const half=point(2.15,1,true);curl(V(half.x*sx,half.y+.08,half.z*sz),sx*.7,sz*.7,.4);
  }
  for(const sz of [-1,1]){
    // Red timber gable framed by broad white bargeboards.
    const outline=Array.from({length:21},(_,i)=>{const x=(i/10-1)*G;return new THREE.Vector2(x,slope(Math.abs(x))-.04);});
    add(new THREE.ShapeGeometry(new THREE.Shape(outline)),paint('#8a3a2b',{side:THREE.DoubleSide,...shade('#8a3a2b')}),0,0,sz*(G-.28));
    for(const sx of [-1,1])for(let i=0;i<8;i++){
      const a=G*i/8,b=G*(i+1)/8,y0=slope(a),y1=slope(b),m=add(box,pale,sx*(a+b)/2,(y0+y1)/2-.06,sz*(G+.01));
      m.scale.set(Math.hypot(b-a,y1-y0)+.03,.2,.09);m.rotation.z=sx*Math.atan2(y1-y0,b-a);
    }
    const flower=add(new THREE.TorusGeometry(.15,.05,6,16),paint('#efa93e'),0,slope(0)-.75,sz*(G-.24));flower.scale.set(1.5,1,1);
    // Dragons on the ridge face the moon disc.
    const y=slope(0)+.1;
    tube([V(0,y,sz*1.6),V(0,y+.3,sz*1.45),V(0,y+.1,sz*1.15),V(0,y+.3,sz*.85),V(0,y+.12,sz*.62),V(0,y+.42,sz*.42),V(0,y+.36,sz*.26)],.06,mortar,32);
    curl(V(0,y,sz*1.6),0,sz,.5);
  }
  tube([V(0,slope(0)+.04,-G-.05),V(0,slope(0),0),V(0,slope(0)+.04,G+.05)],.12,mortar);
  const moon=add(new THREE.CylinderGeometry(.2,.2,.07,20),gold,0,slope(0)+.4,0);moon.rotation.z=Math.PI/2;

  // Warm paper screens behind dark mullions, brass shoes on the timber posts.
  const detail=new Details(root);
  for(const y of [.35,.9,1.08,1.96]){
    detail.post(y===.9?'#a59e87':'#dad2ba',0,y,0,.68,.095);
  }
  for(const s of [-1,1]){
    for(const x of rim){
      for(const y of [2.93,3.08,4.15])detail.box('#e9af4d',x,y,s*H,.26,.062,.26);
    }
    for(const y of [2.83,3.05,3.54,4.28])detail.box('#a83420',0,y,s*H,4.16,.095,.15);
    for(const x of [-.68,0,.68]){
      detail.box('#fdbc60',x,3.86,s*1.155,.54,.8,.05,0,'paper');
      for(let j=-1;j<=1;j++)detail.box('#73271d',x+j*.13,3.86,s*1.19,.034,.8,.035);
      for(const y of [3.54,3.69,4.09,4.25])detail.box('#63251d',x,y,s*1.2,.58,.04,.05);
    }
    for(const x of [-1.94,1.94])lantern(detail,x,4.16,s*2.38,.315,.12);
  }
  detail.finish();
  // Painted lanterns hang all round the eaves.
  const ball=new THREE.SphereGeometry(1,10,8),colors=['#fa4026','#ffad42','#ff7752','#ffad42'];
  colors.forEach((color,c)=>{
    const m=paint(color,{emissive:color,emissiveIntensity:0});m.userData.nightEmission=.9;const rows=[];
    for(let i=c;i<24;i+=4){const side=i>>>0,u=(side%6-2.5)*.82,face=Math.floor(side/6);const [x,z]=[[u,-2.45],[2.45,u],[-u,2.45],[-2.45,-u]][face];rows.push([x,4.02,z,.115,.155,.115]);}
    instances(root,ball,m,rows,false);
  });

  // Slim stone stair rising from a small landing on the bank; the gate at its foot stays shut.
  const start=-2.1,foot=-5.2,count=13,width=1.1,run=(start-foot)/count,step=(F-bankY)/count,stone=paint('#d8d2c2'),pitch=Math.atan2(F-bankY,start-foot);
  instances(root,box,stone,[...Array.from({length:count},(_,i)=>[foot+run*(i+.5),bankY+step*(i+1)-.05,0,run+.07,.1,width]),[(foot+stairEnd)/2,bankY/2-.3,0,foot-stairEnd,bankY+.6,width+.5],...[-.4,.4].map(z=>[-3.45,.65,z,.16,2.5,.16])]);
  for(const s of [-1,1]){
    const z=s*(width/2+.05),slab=add(box,stone,(start+foot)/2,(F+bankY)/2-.06,z);slab.scale.set(Math.hypot(start-foot,F-bankY)+.1,.26,.1);slab.rotation.z=pitch;
    const hand=add(box,wood,(start+foot)/2,(F+bankY)/2+.56,z);hand.scale.set(Math.hypot(start-foot,F-bankY),.07,.08);hand.rotation.z=pitch;
    instances(root,box,wood,Array.from({length:8},(_,i)=>{const t=i/7;return[foot+(start-foot)*t,bankY+(F-bankY)*t+.28,z,i%7?.04:.1,i%7?.56:.8,i%7?.04:.1];}));
    add(new THREE.SphereGeometry(.09,10,8),gold,foot,bankY+.74,z);
  }
  return root;
}

export function buildOnePillarPagoda(parent){
  const {PAGODA}=window,{pond,bank,water,scale}=PAGODA,root=new THREE.Group(),random=seededRandom(1105);
  root.name='one-pillar-pagoda';root.position.set(PAGODA.x,0,PAGODA.z);parent.add(root);
  const shrine=buildShrine(-pond/scale,-water/scale);shrine.position.y=water;shrine.scale.setScalar(scale);root.add(shrine);
  // A mirrored copy under translucent water is the reflection; the island and the sea are cut away inside the pond.
  const mirror=shrine.clone();mirror.name='pond-reflection';mirror.scale.y=-scale;mirror.traverse(o=>{o.castShadow=o.receiveShadow=false;});root.add(mirror);
  // Open-topped well behind the reflection: leafy green at the banks fading to sky.
  const depth=16,hole=new THREE.BoxGeometry(pond*2,depth,pond*2),colors=[],leafy=new THREE.Color('#328989'),sky=new THREE.Color('#65afca');
  for(let i=0;i<hole.attributes.position.count;i++){const c=hole.attributes.position.getY(i)>0?leafy:sky;colors.push(c.r,c.g,c.b);}
  hole.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));hole.setIndex([...hole.index.array].filter((_,i)=>i<12||i>=18));hole.clearGroups();
  const well=new THREE.Mesh(hole,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.BackSide}));well.position.y=water-depth/2;root.add(well);
  const surface=new THREE.Mesh(new THREE.PlaneGeometry(pond*2,pond*2),paint('#268c8b',{transparent:true,opacity:.43,roughness:.26,depthWrite:false,emissive:'#0d3936'}));surface.rotation.x=-Math.PI/2;surface.position.y=water;surface.receiveShadow=true;root.add(surface);
  // Stone lip, paved bank and the white balustrade, with a closed timber gate at the stair.
  const ring=(inner,outer,y,h,color)=>{const w=outer-inner,m=(inner+outer)/2;instances(root,box,paint(color),[[0,y,-m,outer*2,h,w],[0,y,m,outer*2,h,w],[-m,y,0,w,h,inner*2],[m,y,0,w,h,inner*2]]);};
  ring(pond-.25,pond+.5,-.4,.9,'#cfc9ba');ring(pond+.5,bank,-.16,.4,'#a9a590');
  const r=pond+.2,n=10,side=(ax,az,bx,bz)=>Array.from({length:n},(_,i)=>[ax+(bx-ax)*i/n,az+(bz-az)*i/n]);
  const gate=.95*scale*.75;
  balustrade(root,[[-r,-gate],...Array.from({length:4},(_,i)=>[-r,-gate-(r-gate)*(i+1)/5]),...side(-r,-r,r,-r),...side(r,-r,r,r),...side(r,r,-r,r),...Array.from({length:5},(_,i)=>[-r,r-(r-gate)*i/5]),[-r,gate]],.04);
  const leaf=paint('#7c2f22'),knob=paint('#d8ab45',{metalness:.35,roughness:.4});
  for(const s of [-1,1]){
    const w=gate-.2,z=s*(w/2+.02);
    instances(root,box,leaf,[...[.2,.72,1.2].map(y=>[-r,y,z,.1,.1,w]),...Array.from({length:6},(_,i)=>[-r,.7,s*(.07+i*(w-.1)/5),.07,1.1,.07])]);
    instances(root,new THREE.SphereGeometry(1,10,8),knob,[[-r-.08,.78,s*.14,.07,.07,.07]]);
  }
  // Lotus groups leave the central axis open for the reflected pillar.
  const pads=[],flowers=new Details(root);
  for(let i=0;i<85;i++){
    const sx=i%2?1:-1,sz=i%4<2?1:-1;
    const x=sx*(pond-1-random()**1.5*6),z=sz*(pond-1-random()**1.5*7),s=.36+random()*.55;
    pads.push([x,water+.04+i*.0018,z,s,.028,s,random()*6]);
    if(i%3)continue;
    const y=water+.5+random()*.42;
    flowers.post('#4a8248',x,(water+y)/2,z,.027,y-water);
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3;
      flowers.oval(j%2?'#fb8ead':'#ffd5cd',x+.21*Math.cos(a),y,z+.21*Math.sin(a),.16,.34,.12,[0,-a,-.66,'YXZ']);
    }
    flowers.oval('#ffbf40',x,y+.12,z,.16,.13,.16);
  }
  for(const sign of [-1,1]){
    flowerBorder(flowers,sign*8,-(pond+1.25),6,0,122+sign,['#f6be6a','#fff6cf']);
    flowerBorder(flowers,sign*(pond+1.25),6,8,Math.PI/2,163+sign,['#f4aeaa','#f98288']);
  }
  flowers.finish();
  instances(root,new THREE.CylinderGeometry(1,1,1,14,1,false,.2,5.99),paint('#539060'),pads,false);
  const lamp=[],stone=[];
  for(const x of [-bank+.6,bank-.6])for(const z of [-bank+.6,bank-.6]){stone.push([x,.5,z,.45,1,.45],[x,1.42,z,.8,.14,.8]);lamp.push([x,1.18,z,.36,.36,.36]);}
  instances(root,box,paint('#cfc9bb'),stone);instances(root,box,lampGlass(),lamp);
  return root;
}
