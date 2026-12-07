import * as THREE from 'three';
import {seededRandom} from './garden-layout.mjs';
import {paint,pixels,instances,lampGlass} from './stone-court.mjs';

const V=(x,y,z)=>new THREE.Vector3(x,y,z),UP=V(0,1,0),box=new THREE.BoxGeometry(1,1,1);

// Naive surface nets: one smooth mesh around every point where field(x,y,z)<0.
function surface(field,[x0,y0,z0],[x1,y1,z1],step){
  const nx=Math.ceil((x1-x0)/step)+1,ny=Math.ceil((y1-y0)/step)+1,nz=Math.ceil((z1-z0)/step)+1,stride=[1,nx,nx*ny];
  const values=new Float32Array(nx*ny*nz),vertex=new Int32Array(values.length),position=[],index=[];
  for(let k=0,n=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)values[n++]=field(x0+i*step,y0+j*step,z0+k*step);
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const n=i+j*nx+k*nx*ny;let count=0,sx=0,sy=0,sz=0;
    for(let c=0;c<8;c++)for(let axis=0;axis<3;axis++){
      if(c>>axis&1)continue;
      const d=c|1<<axis,at=q=>values[n+(q&1)+(q>>1&1)*nx+(q>>2)*nx*ny],a=at(c),b=at(d);if(a<0===b<0)continue;
      const t=a/(a-b);count++;sx+=(c&1)+(axis===0?t:0);sy+=(c>>1&1)+(axis===1?t:0);sz+=(c>>2)+(axis===2?t:0);
    }
    if(!count)continue;
    vertex[n]=position.length/3;position.push(x0+(i+sx/count)*step,y0+(j+sy/count)*step,z0+(k+sz/count)*step);
    const cell=[i,j,k];
    for(let axis=0;axis<3;axis++){
      const u=(axis+1)%3,v=(axis+2)%3;if(!cell[u]||!cell[v]||values[n]<0===values[n+stride[axis]]<0)continue;
      const a=vertex[n],b=vertex[n-stride[u]],c=vertex[n-stride[u]-stride[v]],d=vertex[n-stride[v]];
      if(values[n]<0)index.push(a,b,c,a,c,d);else index.push(a,c,b,a,d,c);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();return g;
}

// A cupped hand. Local x points to the outside of the bend, y=0 is the walking surface above the palm, z runs along the bridge.
function handGeometry(){
  const bone=(x,y,z,[ax,ay,az,ar],[bx,by,bz,br])=>{
    const dx=bx-ax,dy=by-ay,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy+(z-az)*dz)/(dx*dx+dy*dy+dz*dz)));
    return Math.hypot(x-ax-dx*t,y-ay-dy*t,z-az-dz*t)-ar-(br-ar)*t;
  };
  const blend=(a,b,k)=>{const h=Math.max(0,k-Math.abs(a-b))/k;return Math.min(a,b)-h*h*k/4;};
  const chain=(x,y,z,points,k)=>{let d=1e9;for(let i=1;i<points.length;i++)d=blend(d,bone(x,y,z,points[i-1],points[i]),k);return d;};
  const fingers=[[-2.75,.94],[-.85,1.06],[1.05,1],[2.8,.8]].map(([z,l])=>[[3.3,-2.5,z,1.02],[5.05,-.7,z*1.1,.92],[5.5,1.7*l,z*1.13,.9],[4.9,4.3*l,z*1.08,.7]]);
  const palm=fingers.map(([knuckle])=>[[-3.6,-3.7,knuckle[2]*.45,1.35],knuckle]);
  const arm=[[-3.4,-3.8,.1,1.75],[-6.4,-5,.3,1.75],[-10.5,-7,.6,2.2]],thumb=[[-2.6,-3.4,-1.2,1.4],[-4.9,-1.6,-2.3,1.2],[-5.15,1,-2.9,1],[-4.5,3.5,-3.2,.8]];
  return surface((x,y,z)=>{
    let hand=1e9,tips=1e9;
    for(const p of palm)hand=blend(hand,bone(x,y,z,p[0],p[1]),.8);
    for(const f of fingers)tips=Math.min(tips,chain(x,y,z,f,.3));
    hand=blend(blend(hand,chain(x,y,z,arm,.8),1.2),chain(x,y,z,thumb,.4),.8);
    return blend(hand,tips,.6)+.05*Math.sin(x*2.1+z)*Math.sin(y*2.4)*Math.sin(z*1.9+y);
  },[-12,-8.5,-5],[7,6,5],.24);
}

// Weathered pale stone with moss and hairline cracks, drawn in the hand's own space.
function handMaterial(){
  const m=paint('#ffffff',{roughness:.95});
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vStone;').replace('#include <begin_vertex>','#include <begin_vertex>\nvStone=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vStone;
      float stoneHash(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float stoneNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(mix(stoneHash(i),stoneHash(i+vec3(1,0,0)),f.x),mix(stoneHash(i+vec3(0,1,0)),stoneHash(i+vec3(1,1,0)),f.x),f.y),
          mix(mix(stoneHash(i+vec3(0,0,1)),stoneHash(i+vec3(1,0,1)),f.x),mix(stoneHash(i+vec3(0,1,1)),stoneHash(i+vec3(1)),f.x),f.y),f.z);}`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 sp=vStone+20.;float broad=stoneNoise(sp*.8),fine=stoneNoise(sp*3.1),grit=stoneNoise(sp*11.);
        vec3 stone=mix(vec3(.30,.34,.37),vec3(.66,.70,.72),smoothstep(.2,.7,broad*.6+fine*.4));
        float moss=smoothstep(.53,.62,broad*.5+fine*.35+grit*.15-clamp(vStone.y,-5.,5.)*.018);
        stone=mix(stone,vec3(.10,.125,.05),moss*.8);
        stone*=1.-.2*(1.-smoothstep(.0,.025,abs(stoneNoise(sp*1.3+7.)-.5)));
        diffuseColor.rgb*=stone*(.86+grit*.28);`);
  };
  return m;
}

// Cầu Vàng: a curved gold-railed deck carried by two giant stone hands.
export function buildBridge(){
  const {BRIDGE,HANDS,COAST,bridgeX,bridgeDeck}=window,g=new THREE.Group(),random=seededRandom(2018),edge=BRIDGE.half+.2;g.name='golden-bridge';
  const frame=z=>{const along=V(bridgeX(z+.05)-bridgeX(z-.05),0,.1).normalize();return{at:V(bridgeX(z),bridgeDeck(z),z),along,out:V(along.z,0,-along.x)};};
  const on=(z,side,y)=>{const f=frame(z);return f.at.addScaledVector(f.out,side).setY(f.at.y+y);};
  const from=BRIDGE.z0-.1,to=BRIDGE.z1+.1,rows=96;
  // Sweep a [side,y] outline along the bridge; each facet keeps its own flat normal.
  const sweep=(outline,material)=>{
    const position=[],uv=[],index=[];
    for(let j=1;j<outline.length;j++)for(let i=0;i<=rows;i++){
      const z=from+(to-from)*i/rows,n=position.length/3;
      for(const [side,y] of [outline[j-1],outline[j]]){position.push(...on(z,side,y).toArray());uv.push(side,i/rows*54);}
      if(i<rows)index.push(n,n+2,n+1,n+1,n+2,n+3);
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
  };
  const gold=(color,extra={})=>paint(color,{metalness:.3,roughness:.36,emissive:'#8a5c08',emissiveIntensity:.35,side:THREE.DoubleSide,...extra});
  const planks=pixels(64,128,(x,y)=>{const board=y>>5,v=(y%32<3?78:142+board*7)+random()*14;return[v,v*.83,v*.78];});
  sweep([[-edge,0],[edge,0]],paint('#ffffff',{map:planks,side:THREE.DoubleSide}));
  const slats=pixels(32,64,(x,y)=>{const bar=(y+x)%16<9,v=bar?255:150;return[v,v,v];});
  for(const s of [-1,1]){
    sweep([[s*edge,-.02],[s*(edge+.62),-.22]],gold('#e3b23f',{map:slats}));
    sweep([[s*(edge+.62),-.22],[s*(edge+.62),-.36],[s*(edge-.5),-.86]],gold('#cf9a2c'));
    sweep([[s*(edge-.5),-.86],[0,-.95]],gold('#a87a22'));
  }
  // Rails lean outwards; a warm strip under the handrail lights the way at night.
  const square=(s,x,y,r)=>[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r],[x-r,y-r]].map(([a,b])=>[s*a,b]),bright=gold('#f0c14b'),glow=lampGlass();
  const bars=[],bar=(a,b,w)=>{const d=b.clone().sub(a),m=new THREE.Matrix4().lookAt(b,a,Math.abs(d.y)>d.length()*.99?V(1,0,0):UP);bars.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),new THREE.Quaternion().setFromRotationMatrix(m),V(w,w,d.length())));};
  const lean=y=>edge+y*.2;
  for(const s of [-1,1]){
    sweep(square(s,lean(1.1),1.1,.07),bright);sweep(square(s,lean(1)-.04,.97,.05),glow);
    for(const y of [.2,.42,.64,.86])sweep(square(s,lean(y),y,.018),bright);
    for(let i=0;i<=108;i++){const z=BRIDGE.z0+i/108*(BRIDGE.z1-BRIDGE.z0);bar(on(z,s*edge,-.05),on(z,s*lean(1.1),1.1),i%6?.04:.1);}
  }
  const posts=new THREE.InstancedMesh(box,bright,bars.length);bars.forEach((m,i)=>posts.setMatrixAt(i,m));posts.castShadow=true;posts.computeBoundingSphere();g.add(posts);
  // One slim green column with gold branches carries the crown of the arch.
  const mid=(BRIDGE.z0+BRIDGE.z1)/2,foot=on(mid,0,-3),height=foot.y-COAST.waterY+1.5,column=new THREE.Mesh(new THREE.CylinderGeometry(.38,.46,height,16),paint('#1f5a43'));
  column.position.copy(foot).y-=height/2;g.add(column);
  for(const side of [-1.9,1.9])for(const along of [-2.4,2.4]){const branch=new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(foot.clone().setY(foot.y-.2),on(mid+along,side,-.85)),1,.11,8),bright);g.add(branch);}

  const hand=handGeometry(),stone=handMaterial(),rock=new THREE.IcosahedronGeometry(1,1),p=rock.attributes.position;
  for(let i=0;i<p.count;i++){const v=V().fromBufferAttribute(p,i),k=.86+.16*Math.sin(v.x*5+v.y*3)*Math.cos(v.z*4-v.y*2);p.setXYZ(i,v.x*k,v.y*k,v.z*k);}
  rock.computeVertexNormals();
  HANDS.forEach(({z},n)=>{
    const f=frame(z),group=new THREE.Group();group.name=`stone-hand-${n}`;group.position.copy(f.at);group.rotation.y=Math.atan2(f.along.x,f.along.z);g.add(group);
    const mesh=new THREE.Mesh(hand,stone);mesh.castShadow=mesh.receiveShadow=true;if(n)mesh.scale.z=-1;group.add(mesh);
    const sea=COAST.waterY-f.at.y,rocks=[];
    for(let i=0;i<20;i++){const a=i*2.4,r=1.6+random()*2.4,s=.8+random()*.9;rocks.push([-9.2+Math.cos(a)*r,sea+.1+random()*.7,Math.sin(a)*r*1.15,s*1.25,s,s*1.1,random()*6]);}
    instances(group,rock,paint('#8d8e88',{flatShading:true}),rocks);
  });
  return g;
}
