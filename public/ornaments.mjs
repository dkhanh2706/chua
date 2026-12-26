import * as THREE from 'three';

// A single draw per shape and finish, scoped to one building or grove for culling.
const cube=new THREE.BoxGeometry(),round=new THREE.SphereGeometry(1,12,8);
const column=new THREE.CylinderGeometry(1,1,1,12),up=new THREE.Vector3(0,1,0);
export class Details {
  constructor(parent){
    this.parent=parent;
    this.batches=new Map();
    this.dummy=new THREE.Object3D();
  }
  put(shape,color,x,y,z,w,h,d,rotation=0,finish='matte'){
    const key=shape.uuid+finish;
    if(!this.batches.has(key))this.batches.set(key,{shape,finish,rows:[]});
    const o=this.dummy;
    o.position.set(x,y,z);o.scale.set(w,h,d);
    if(rotation?.isQuaternion)o.quaternion.copy(rotation);
    else if(Array.isArray(rotation))o.rotation.set(...rotation);
    else o.rotation.set(0,rotation,0);
    o.updateMatrix();
    this.batches.get(key).rows.push([o.matrix.clone(),new THREE.Color(color)]);
  }
  box(...args){this.put(cube,...args);}
  oval(...args){this.put(round,...args);}
  post(color,x,y,z,r,h){this.put(column,color,x,y,z,r,h,r);}
  beam(color,a,b,width,depth=width){
    const delta=b.clone().sub(a),mid=a.clone().lerp(b,.5);
    this.put(cube,color,mid.x,mid.y,mid.z,width,delta.length()+width*.25,depth,
      new THREE.Quaternion().setFromUnitVectors(up,delta.normalize()));
  }
  finish(){
    for(const {shape,finish,rows} of this.batches.values()){
      const mat=new THREE.MeshStandardMaterial({roughness:.84});
      if(finish==='silk'){mat.emissive.set('#ff4712');mat.userData.nightEmission=1.65;}
      if(finish==='paper'){mat.emissive.set('#ffaf42');mat.userData.nightEmission=1.35;}
      const mesh=new THREE.InstancedMesh(shape,mat,rows.length);
      rows.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
      mesh.castShadow=finish==='matte';mesh.receiveShadow=true;mesh.computeBoundingSphere();
      this.parent.add(mesh);
    }
    this.batches.clear();
  }
}

export function lantern(d,x,y,z,size=1,drop=.48){
  const center=y-drop-.65*size;
  d.post('#633323',x,y-drop/2,z,.034*size,drop);
  d.oval('#fb4828',x,center,z,.58*size,.68*size,.58*size,0,'silk');
  for(const s of [-1,1]){
    d.post('#692b20',x,center+s*.63*size,z,.31*size,.16*size);
    d.post('#ffc761',x,center+s*.55*size,z,.375*size,.055*size);
  }
  d.post('#f8ad34',x,center-.96*size,z,.08*size,.55*size);
  d.oval('#e54320',x,center-.86*size,z,.125*size,.13*size,.125*size);
}

export function plaque(parent,text,x,y,z,width,height){
  if(typeof document==='undefined')return;
  const c=document.createElement('canvas');c.width=1024;c.height=256;
  const ctx=c.getContext('2d');
  ctx.fillStyle='#103835';ctx.fillRect(0,0,c.width,c.height);
  ctx.strokeStyle='#e5b967';
  for(const [pad,line] of [[8,10],[24,3]]){
    ctx.lineWidth=line;ctx.strokeRect(pad,pad,1024-2*pad,256-2*pad);
  }
  for(const u of [60,964])for(const v of [60,196]){
    ctx.beginPath();ctx.arc(u,v,36,0,Math.PI*2);ctx.stroke();
  }
  ctx.font='bold 134px Georgia, serif';ctx.textAlign='center';ctx.letterSpacing='10px';
  ctx.fillStyle='#ffdf8b';ctx.fillText(text,512,183,805);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const material=new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:'#fff0d9',emissiveIntensity:.52});
  const board=new THREE.Mesh(new THREE.PlaneGeometry(width,height),material);
  board.position.set(x,y,z);board.name='temple-name';parent.add(board);
}
