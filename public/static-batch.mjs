import * as THREE from 'three';

const MAPS=['normalMap','roughnessMap','metalnessMap','alphaMap','emissiveMap','bumpMap','displacementMap','aoMap','lightMap'];
// Big meshes gain nothing from merging and keep their own culling and camera collision.
const MAX_VERTICES=2500;

function batchKey(o){
  const m=o.material,g=o.geometry;
  if(!o.isMesh||o.isSkinnedMesh||o.name||o.children.length||!o.visible||o.userData.roof||!m?.isMeshStandardMaterial||m.transparent||m.polygonOffset||!g.attributes.normal||g.morphAttributes.position)return null;
  if(Object.hasOwn(m,'onBeforeCompile')||MAPS.some(name=>m[name])||m.map&&!g.attributes.uv||g.attributes.position.count*(o.isInstancedMesh?o.count:1)>MAX_VERTICES)return null;
  return[m.map?.uuid,m.emissive.getHex(),m.emissiveIntensity,m.roughness.toFixed(1),m.metalness.toFixed(1),m.side,m.flatShading,o.castShadow,o.receiveShadow,JSON.stringify(m.userData)].join('|');
}

function merge(anchor,meshes){
  const position=[],normal=[],uv=[],color=[],index=[],first=meshes[0].material,inverse=anchor.matrixWorld.clone().invert();
  const v=new THREE.Vector3(),c=new THREE.Color(),tint=new THREE.Color(),matrix=new THREE.Matrix4(),local=new THREE.Matrix4(),normals=new THREE.Matrix3();
  for(const o of meshes){
    const {position:p,normal:n,uv:t,color:paint}=o.geometry.attributes,order=o.geometry.index;
    for(let k=0;k<(o.isInstancedMesh?o.count:1);k++){
      matrix.multiplyMatrices(inverse,o.matrixWorld);if(o.isInstancedMesh){o.getMatrixAt(k,local);matrix.multiply(local);}
      normals.getNormalMatrix(matrix);const start=position.length/3,flip=matrix.determinant()<0;
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(matrix);position.push(v.x,v.y,v.z);
        v.fromBufferAttribute(n,i).applyMatrix3(normals).normalize();normal.push(v.x,v.y,v.z);
        if(first.map)uv.push(t.getX(i),t.getY(i));
        c.copy(o.material.color);if(o.instanceColor)c.multiply(tint.fromBufferAttribute(o.instanceColor,k));if(o.material.vertexColors&&paint)c.multiply(tint.fromBufferAttribute(paint,i));
        color.push(c.r,c.g,c.b);
      }
      const count=order?order.count:p.count,at=i=>start+(order?order.getX(i):i);
      for(let i=0;i<count;i+=3)index.push(at(i),at(i+(flip?2:1)),at(i+(flip?1:2)));
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  if(first.map)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  const material=first.clone();material.color.set('#ffffff');material.vertexColors=true;
  const batch=new THREE.Mesh(geometry,material);batch.name='static-batch';batch.castShadow=meshes[0].castShadow;batch.receiveShadow=meshes[0].receiveShadow;anchor.add(batch);
  for(const o of meshes){o.removeFromParent();if(o.isInstancedMesh)o.dispose();}
}

// Phones: join the small still meshes under each named group into one mesh per look, with colours baked in.
// Named meshes and named groups stay, so anything looked up or animated by name keeps working.
export function batchStatic(root){
  root.updateWorldMatrix(true,true);
  const groups=new Map();
  const visit=(o,anchor)=>{
    if(!o.visible)return;
    const key=batchKey(o);
    if(key){if(!groups.has(anchor))groups.set(anchor,new Map());const looks=groups.get(anchor);if(!looks.has(key))looks.set(key,[]);looks.get(key).push(o);}
    const next=o.name&&!o.isMesh?o:anchor;for(const child of o.children)visit(child,next);
  };
  visit(root,root);
  for(const [anchor,looks] of groups)for(const meshes of looks.values())if(meshes.length>1)merge(anchor,meshes);
}
