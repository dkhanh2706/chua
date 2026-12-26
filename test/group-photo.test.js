const {test}=require('node:test');
const assert=require('node:assert/strict');

test('six friends fit in a landscape photo and return to their original poses',async()=>{
  const {GroupPhoto}=await import('../public/photo-mode.mjs');
  const {Object3D,PerspectiveCamera,Vector3}=await import('three');
  const camera=new PerspectiveCamera(47,844/390,.2,2800),models=new Map();
  const players=Array.from({length:6},(_,id)=>{
    const root=new Object3D();
    root.position.set(-5+2.5*id,0,25.5);
    root.rotation.y=Math.PI;
    models.set(id,{root,yaw:Math.PI});
    return {id,action:'stand'};
  });
  const photo=new GroupPhoto({camera,models,yaw:0},0);
  const look=new Vector3();
  photo.frame(players,look,camera.position);
  camera.lookAt(look);camera.updateMatrixWorld();
  assert.equal(photo.subjects.length,6);
  photo.pose();
  for(const {root} of models.values()){
    assert.ok(Math.abs(root.rotation.y)<Math.PI/2);
    for(const y of [0,2.7]){
      const p=root.position.clone().setY(y).project(camera);
      assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1);
    }
  }
  photo.restore();
  for(const {root} of models.values())assert.equal(root.rotation.y,Math.PI);
  models.get(5).root.position.z+=40;
  photo.frame(players,look,camera.position);
  assert.equal(photo.subjects.length,5);
});
