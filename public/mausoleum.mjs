import {Details} from './ornaments.mjs';
import {flowerBorder} from './groves.mjs';
import * as THREE from 'three';
import {seededRandom} from './garden-layout.mjs';

// Measured straight off a front photograph: 36 px = 1 m, ground at py 1030, axis at px 800.
const X=px=>(px-800)/36,Y=py=>(1030-py)/36;

// One stone block with a mortar edge and speckles; the material colour tints it.
function stoneTexture(){
  const w=64,h=64,data=new Uint8Array(w*h*4),random=seededRandom(1975);
  let patch=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(x%8===0)patch=random()*30;
    const value=x<1||y<1?170:214+patch*.45+random()*26+5*Math.sin((x+y)*.27),i=(y*w+x)*4;
    data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,w,h);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
  return texture;
}

// Box with whole stone blocks on every face, whatever its size.
function stoneBox(w,h,d){
  const geometry=new THREE.BoxGeometry(w,h,d),uv=geometry.attributes.uv;
  [[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]].forEach(([a,b],face)=>{
    for(let i=face*4;i<face*4+4;i++)uv.setXY(i,uv.getX(i)*Math.max(1,Math.round(a/2.2)),uv.getY(i)*Math.max(1,Math.round(b/1.25)));
  });
  return geometry;
}

function lettering(){
  const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=176;
  const c=canvas.getContext('2d');c.fillStyle='#651f17';c.textAlign='center';c.textBaseline='middle';
  c.font='800 53px Arial, sans-serif';c.letterSpacing='8px';c.fillText('CHỦ TỊCH',720,40);
  c.font='800 93px Arial, sans-serif';c.letterSpacing='6px';c.fillText('HỒ - CHÍ - MINH',720,119,915);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
  return texture;
}

export function buildMausoleum(parent){
  const {front}=window.MAUSOLEUM,random=seededRandom(1890);
  const root=new THREE.Group();root.name='ho-chi-minh-mausoleum';root.position.set(0,0,front);root.rotation.y=Math.PI;parent.add(root);
  const walls=new THREE.Group();walls.name='mausoleum-walls';root.add(walls);
  const map=stoneTexture(),materials=new Map();
  const paint=(color,stone=false)=>{
    const key=color+stone;
    // The front faces away from the sun, so a little self-light stands in for the open sky.
    if(!materials.has(key))materials.set(key,new THREE.MeshStandardMaterial({color,map:stone?map:null,emissive:color,emissiveMap:stone?map:null,emissiveIntensity:stone?.19:.21,roughness:stone?.7:.85}));
    return materials.get(key);
  };
  const add=(group,geometry,material,x,y,z,sx=1,sy=1,sz=1)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  // A stone slab described by its outline in the photo and its front and back depth.
  const slab=(color,left,right,top,bottom,near,far)=>{
    const m=add(walls,stoneBox(X(right)-X(left),Y(top)-Y(bottom),near-far),paint(color,true),(X(left)+X(right))/2,(Y(top)+Y(bottom))/2,(near+far)/2);
    m.castShadow=true;return m;
  };
  const dark='#829292',darker='#566264',light='#ede8dc',red='#975048';

  // Three stepped granite tiers, the lowest split around the doorway.
  slab(dark,110,632,695,970,0,-28);slab(dark,977,1495,695,970,0,-28);slab(dark,632,977,695,806,0,-28);
  slab('#4a302d',632,977,806,970,-3,-28);
  for(const [left,right] of [[632,690],[919,977]])slab(darker,left,right,806,968,-2.4,-3);
  for(const [left,right] of [[130,255],[1358,1480]])slab('#2f3837',left,right,892,968,.04,-.2);
  slab('#8d9c98',105,1500,688,697,.25,-28.2);
  slab(dark,232,1371,635,690,-2,-26);slab(dark,366,1238,592,637,-3.5,-24.5);

  // Colonnade around a red granite core.
  slab(red,485,1117,285,592,-7.5,-20.5);
  slab('#34403e',440,1160,285,592,-9.5,-18.5);
  for(const [left,right] of [[433,486],[581,620],[715,753],[849,888],[983,1022],[1117,1169]]){
    slab(light,left,right,285,592,-5,-6.5);slab(light,left,right,285,592,-21.5,-23);
  }
  for(const [left,right] of [[433,475],[1127,1169]])for(const z of [-9,-12.8,-16.6])slab(light,left,right,285,592,z,z-1.4);

  // Flared roof carrying the name.
  slab(light,420,1182,268,286,-4.6,-23.4);
  const flare=stoneBox(X(1214)-X(388),Y(180)-Y(268),21.6),p=flare.attributes.position;
  for(let i=0;i<p.count;i++)if(p.getY(i)<0){p.setX(i,p.getX(i)*(758/826));p.setZ(i,p.getZ(i)*(18.8/21.6));}
  flare.computeVertexNormals();
  add(walls,flare,paint('#d4d6ce',true),X(801),(Y(180)+Y(268))/2,-14).castShadow=true;
  slab('#a9b7ae',471,1132,168,181,-4,-24);slab('#d4d6ce',561,1040,143,170,-5,-23);
  if(typeof document!=='undefined'){
    const tilt=Math.atan2(1.4,Y(180)-Y(268));
    const name=add(root,new THREE.PlaneGeometry(20,Math.hypot(1.4,Y(180)-Y(268))),new THREE.MeshBasicMaterial({map:lettering(),transparent:true,depthWrite:false,toneMapped:false}),0,(Y(180)+Y(268))/2,-3.83);
    name.rotation.x=tilt;name.name='mausoleum-lettering';
  }

  // Platform, front steps and wooden doors.
  slab('#3d4745',110,1495,968,1030,1.6,-.1);
  for(let i=0;i<5;i++)slab(i%2?'#566260':'#788481',580,1038,980+i*10,1030,2.1+i*.5,1.5);
  const box=new THREE.BoxGeometry(1,1,1),ball=new THREE.IcosahedronGeometry(1,0),post=new THREE.CylinderGeometry(1,1,1,10);
  for(const side of [-1,1]){
    add(root,box,paint('#8e4a24'),X(805)+side*1.22,(Y(828)+Y(968))/2,-2.85,2.36,Y(828)-Y(968),.25);
    for(const y of [Y(865),Y(935)])add(root,box,paint('#6d3417'),X(805)+side*1.22,y,-2.7,1.5,1.5,.1);
    add(root,ball,paint('#d4aa52'),X(805)+side*.25,Y(900),-2.65,.1,.1,.1);
  }

  const detail=new Details(root);
  // Broad stone cornices, recessed vents and bronze door surrounds.
  for(const [y,w,z,t] of [[1.72,38.5,1.62,.18],[9.32,39,.3,.24],[10.94,32.1,-1.85,.16],[12.15,24.7,-3.45,.2],[20.65,21.6,-4.65,.18],[23.65,23.3,-3.13,.16]]){
    detail.box('#b0bcb7',0,y,z,w,t,.46);
    detail.box('#414e51',0,y-t*.78,z-.04,w,t*.48,.42);
  }
  for(const px of [459.5,600.5,734,868.5,1002.5,1143]){
    const x=X(px),width=px===459.5||px===1143?1.49:1.1;
    for(const y of [12.38,20.43]){
      detail.box('#e3e1d4',x,y,-5.72,width+.28,.38,1.82);
      detail.box('#95a39f',x,y+(y<15?.22:-.22),-5.72,width+.14,.07,1.66);
    }
    detail.box('#fff1da',x-width*.38,16.44,-4.982,.09,7.66,.046);
    detail.box('#ffdf99',x,12.63,-4.9,width*.77,.1,.18,0,'paper');
  }
  for(const s of [-1,1]){
    for(let i=0;i<11;i++)detail.box('#7a8986',s*16.98,1.96+.17*i,.1,3.42,.075,.13);
    detail.box('#384748',s*5.05,3.92,.05,.48,4.78,.21);
    detail.box('#a38252',s*3.19,3.89,-2.55,.092,4.08,.12);
    for(const y of [2.64,4.57]){
      for(const edge of [-1,1]){
        detail.box('#bb8345',X(805)+s*1.22+edge*.88,y,-2.617,.063,1.76,.05);
        detail.box('#bb8345',X(805)+s*1.22,y+edge*.85,-2.617,1.8,.059,.05);
      }
    }
    for(let j=0;j<5;j++){
      const y=Y(980+j*10),z=2.1+j*.5;
      detail.box('#d9d9cd',s*3.31,y,z-.06,6.35,.06,.13);
      detail.box('#a2aca9',s*6.82,y/2+.12,z-.22,.55,y+.24,.53);
    }
    flowerBorder(detail,s*12.9,5.56,12.3,0,s+152,['#ec3028','#ff6952','#f6be35']);
    detail.box('#c2c9bf',s*12.9,.16,6.09,12.62,.32,.15);
    for(let j=0;j<7;j++)detail.box('#f8c379',s*(5.7+2*j),1.88,1.65,.42,.12,.16,0,'paper');
  }
  detail.box('#324143',0,6.45,.13,10.6,.31,.46);
  detail.box('#b59a6d',0,6.25,.13,10.6,.085,.35);
  detail.box('#fff3cf',0,6.1,-1.58,7.95,.08,.2,0,'paper');
  detail.finish();

  // Honour guards in white.
  for(const [px,py,z] of [[718,968,.7],[886,968,.7],[110,975,1]]){
    const x=X(px),y=Y(py),white=paint('#f4f5ef'),skin=paint('#d9ab85');
    for(const side of [-1,1]){
      add(root,box,white,x+side*.14,y+.55,z,.2,1.1,.24);add(root,box,paint('#232826'),x+side*.14,y+.06,z+.07,.22,.12,.38);
      add(root,box,white,x+side*.43,y+1.47,z,.15,.82,.19);
    }
    add(root,box,white,x,y+1.5,z,.64,.82,.34);add(root,box,paint('#b3342c'),x,y+1.13,z,.66,.08,.36);
    add(root,new THREE.SphereGeometry(1,12,8),skin,x,y+2.12,z,.22,.25,.22);add(root,box,paint('#5f3629'),x,y+2.26,z+.14,.45,.065,.31);add(root,post,white,x,y+2.37,z,.27,.14,.27);
  }

  // Wreaths with red sashes, and white flower urns beside the doors.
  const ring=new THREE.TorusGeometry(1,.24,8,24);
  for(const px of [545,590,1013]){
    const x=X(px),y=Y(920);
    add(root,ring,paint('#35602f'),x,y,.9,.68,.93,.8);add(root,ring,paint('#f1c62d'),x,y,1,.36,.57,.8);
    add(root,box,paint('#c3261f'),x,y,1.25,1.45,.24,.08).rotation.z=.75;
    for(const side of [-1,1])add(root,post,paint('#c9ccc6'),x+side*.35,Y(955),.7,.04,1.1,.04).rotation.z=side*.25;
  }
  const scatter=(count,material,size,place)=>{
    const mesh=new THREE.InstancedMesh(ball,material,count),dummy=new THREE.Object3D();
    for(let i=0;i<count;i++){
      dummy.position.set(...place());dummy.rotation.set(random()*3,random()*3,random()*3);
      dummy.scale.set(...size).multiplyScalar(.7+random()*.6);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.computeBoundingSphere();root.add(mesh);return mesh;
  };
  const dome=(x,y,z,rx,ry,rz)=>()=>{
    const a=random()*Math.PI*2,u=random()*2-1,r=Math.sqrt(1-u*u)*(.75+random()*.25);
    return[x+Math.cos(a)*r*rx,y+u*ry,z+Math.sin(a)*r*rz];
  };
  for(const px of [660,947]){
    add(root,new THREE.CylinderGeometry(.62,.35,.85,16),paint('#7c3226'),X(px),Y(968)+.43,1);
    scatter(60,paint('#3f7137'),[.22,.14,.22],dome(X(px),Y(942),1,1.15,.35,.7));
    scatter(70,paint('#fbf8e8'),[.14,.13,.14],dome(X(px),Y(932),1,1,.45,.65));
  }

  // Yellow flower beds either side of the steps.
  for(const [left,right] of [[120,580],[1035,1500]]){
    const x=(X(left)+X(right))/2,width=X(right)-X(left);
    add(root,box,paint('#74332b'),x,.22,4.2,width,.44,2.2);add(root,box,paint('#376631'),x,.58,4.2,width-.15,.35,2);
    const spread=(y,rise)=>()=>[x+(random()-.5)*(width-.4),y+random()*rise,3.3+random()*1.8];
    scatter(120,paint('#4a7d35'),[.3,.12,.22],spread(.55,.2));
    scatter(250,paint('#f6d22c'),[.18,.13,.17],spread(.82,.3));
  }

  // Clipped bonsai in white porcelain tubs.
  for(const [px,py,z] of [[345,980,1.1],[1262,980,1.1],[55,1030,5.6],[1558,1030,5.6]]){
    const x=X(px),y=Y(py);
    add(root,box,paint('#eef0ea'),x,y+.62,z,2.4,1.24,1.25);
    for(const trim of [.16,1.1])add(root,box,paint('#43605c'),x,y+trim,z,2.46,.09,1.31);
    add(root,box,paint('#43605c'),x,y+.62,z+.64,.9,.25,.04);
    add(root,post,paint('#5d4632'),x,y+2.4,z,.17,2.4,.17).rotation.z=px<800?-.07:.07;
    for(const [dx,dy,rx] of [[0,4,.9],[-.75,3.05,.85],[.8,2.75,.9],[-.45,2.05,1],[.5,1.7,.75]])scatter(48,paint('#5c8a3c'),[.2,.12,.2],dome(x+dx,y+dy,z,rx,rx*.38,rx*.7));
  }
  return root;
}

// Red flag with a five-pointed yellow star, drawn as pixels so it needs no canvas.
export function flagTexture(){
  const w=192,h=128,data=new Uint8Array(w*h*4);
  const star=Array.from({length:10},(_,i)=>{const a=i*Math.PI/5,r=i%2?15:39;return[96+Math.sin(a)*r,64+Math.cos(a)*r];});
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let inside=false;
    for(let i=0,j=9;i<10;j=i++){const [ax,ay]=star[i],[bx,by]=star[j];if(ay>y!==by>y&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;}
    data.set(inside?[255,222,40,255]:[214,24,24,255],(y*w+x)*4);
  }
  const texture=new THREE.DataTexture(data,w,h);texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=texture.minFilter=THREE.LinearFilter;texture.needsUpdate=true;
  return texture;
}

export function buildFlagSquare(parent){
  const {FLAGPOLE}=window,random=seededRandom(209);
  const root=new THREE.Group();root.name='flag-square';root.position.set((FLAGPOLE.x-500)/10,0,(FLAGPOLE.y-350)/10);parent.add(root);
  const paint=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.85,...extra});
  const stone=paint('#a65d50'),edge=paint('#e8e2d4'),steel=paint('#dfe4e6',{metalness:.5,roughness:.35});
  const add=(geometry,material,x,y,z,sx=1,sy=1,sz=1)=>{const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.receiveShadow=true;root.add(mesh);return mesh;};
  // The bronze-drum paving around this base belongs to the stone court.
  const round=(radius,height,material,y)=>add(new THREE.CylinderGeometry(radius,radius,height,32),material,0,y,0);
  round(3.4,.3,edge,.15);round(2.6,.35,stone,.47);round(1.5,.35,edge,.8);
  const flowers=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.14,0),paint('#f6d22c'),120),dummy=new THREE.Object3D();
  for(let i=0;i<flowers.count;i++){const a=i/flowers.count*Math.PI*2,r=2.8+random()*.35;dummy.position.set(Math.sin(a)*r,.38+random()*.12,Math.cos(a)*r);dummy.updateMatrix();flowers.setMatrixAt(i,dummy.matrix);}
  flowers.computeBoundingSphere();root.add(flowers);
  add(new THREE.CylinderGeometry(.09,.17,17,12),steel,0,9.4,0).castShadow=true;
  add(new THREE.SphereGeometry(.26,12,8),paint('#e0b93f',{metalness:.5,roughness:.35}),0,18.05,0);
  const cloth=new THREE.PlaneGeometry(5.4,3.6,24,8);cloth.translate(-2.75,0,0);
  const map=flagTexture();
  const flag=add(cloth,paint('#ffffff',{map,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.35,side:THREE.DoubleSide}),0,16,0);flag.name='national-flag';
  const position=cloth.attributes.position,rest=position.array.slice();
  return{root,flag,wave(time){
    for(let i=0;i<position.count;i++){const x=rest[i*3],loose=-x/5.45;position.setZ(i,Math.sin(x*1.5+time*4)*.38*loose);position.setY(i,rest[i*3+1]-loose*loose*.28);}
    position.needsUpdate=true;cloth.computeVertexNormals();
  }};
}
