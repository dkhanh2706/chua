const test=require('node:test'),assert=require('node:assert/strict');

test('static batching joins small unnamed meshes in place and leaves named ones alone',async()=>{
  const THREE=await import('three'),{batchStatic}=await import('../public/static-batch.mjs');
  const root=new THREE.Group(),box=new THREE.BoxGeometry(1,1,1),paint=color=>new THREE.MeshStandardMaterial({color});
  root.position.set(50,0,0);
  const red=new THREE.Mesh(box,paint('#ff0000'));red.position.x=-3;
  const blue=new THREE.InstancedMesh(box,paint('#0000ff'),2);blue.setMatrixAt(0,new THREE.Matrix4().makeTranslation(3,0,0));blue.setMatrixAt(1,new THREE.Matrix4().makeTranslation(5,0,0));
  const door=new THREE.Mesh(box,paint('#ffffff'));door.name='door';root.add(red,blue,door);
  batchStatic(root);
  assert.deepEqual(root.children.map(o=>o.name),['door','static-batch']);
  const {geometry}=root.children[1];geometry.computeBoundingBox();
  assert.equal(geometry.index.count,box.index.count*3);
  assert.deepEqual([geometry.boundingBox.min.x,geometry.boundingBox.max.x],[-3.5,5.5]);
  assert.deepEqual([...geometry.attributes.color.array.slice(0,3)],[1,0,0]);
  assert.deepEqual([...geometry.attributes.color.array.slice(-3)],[0,0,1]);
});
