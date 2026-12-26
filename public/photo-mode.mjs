import * as THREE from 'three';

// A separate camera orbit keeps the walking direction and game zoom intact.
export class GroupPhoto {
  constructor(view,id){
    this.id=id;
    this.yaw=view.yaw;
    this.pitch=.11;
    this.zoom=1;
    this.bounds=new THREE.Box3();
    this.point=new THREE.Vector3();
    this.subjects=[];
    this.view=view;
  }
  frame(players,look,eye){
    const {models,camera}=this.view,lead=models.get(this.id);
    if(!lead)return;
    // Fourteen metres includes the full row of six spawn positions.
    const p=lead.root.position,range=14;
    this.bounds.makeEmpty();
    this.subjects.length=0;
    for(const player of players){
      const model=models.get(player.id),pos=model.root.position;
      if(p.distanceToSquared(pos)>range*range)continue;
      this.bounds.expandByPoint(pos);
      this.bounds.expandByPoint(this.point.set(pos.x,pos.y+2.7,pos.z));
      this.subjects.push({model,player});
    }
    this.bounds.getCenter(look);
    const sy=Math.sin(this.yaw),cy=Math.cos(this.yaw),cp=Math.cos(this.pitch),sp=Math.sin(this.pitch);
    const tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
    let radius=4.75;
    for(const {model} of this.subjects){
      const dx=model.root.position.x-look.x,dz=model.root.position.z-look.z;
      const width=Math.abs(dx*cy-dz*sy)+1;
      const depth=dx*sy+dz*cy;
      const height=1.82+Math.abs(model.root.position.y+1.35-look.y)+Math.abs(depth*sp);
      radius=Math.max(radius,depth*cp+Math.max(width/camera.aspect,height)/tan);
    }
    eye.set(sy*cp,sp,cy*cp).multiplyScalar(radius*this.zoom).add(look);
  }
  pose(){
    // Turn only the local render of standing visitors, leaving network poses untouched.
    const eye=this.view.camera.position;
    for(const {model,player} of this.subjects){
      if(player.action!=='stand'||model.tilted||player.onBoat||player.moving)continue;
      const p=model.root.position;
      model.root.rotation.y=Math.atan2(eye.x-p.x,eye.z-p.z);
    }
  }
  restore(){
    for(const {model} of this.subjects)if(!model.tilted)model.root.rotation.y=model.yaw;
  }
}

// Read the WebGL canvas immediately after rendering, before the browser
// discards the frame. The game never needs preserveDrawingBuffer.
export function createPhotoControls(view,{enter,reset,toast}){
  const el=id=>document.getElementById(id);
  const dialog=el('photo-preview'),image=el('photo-image'),save=el('photo-save');
  let url=null,session=null,pending=false;
  function clearPreview(){
    dialog.close();
    if(url)URL.revokeObjectURL(url);
    image.removeAttribute('src');save.removeAttribute('href');url=null;
  }
  function start(id){
    if(session||!view?.ready||!id||document.querySelector('dialog[open]'))return;
    enter();
    session=view.photo=new GroupPhoto(view,id);
    view.cameraNeedsSnap=true;
    document.body.classList.add('photo-active','photo-hint');
    view.canvas.focus({preventScroll:true});
  }
  function finish(){
    if(!session)return;
    clearPreview();
    view.afterPhotoFrame=null;session=view.photo=null;pending=false;view.cameraNeedsSnap=true;
    document.body.classList.remove('photo-active','photo-hint');
    reset();
    view.canvas.focus({preventScroll:true});
  }
  function shoot(){
    if(!session||pending||dialog.open)return;
    pending=true;
    document.body.classList.remove('photo-hint');
    const shot=session;
    view.afterPhotoFrame=()=>{
      if(session!==shot)return;
      const done=blob=>{
        if(session!==shot)return;
        pending=false;
        if(!blob){finish();toast('Chưa lưu được ảnh. Bạn thử lại nhé.');return;}
        url=URL.createObjectURL(blob);
        image.src=save.href=url;
        save.download='Chua-Online-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png';
        dialog.showModal();
      };
      try{view.canvas.toBlob(done,'image/png');}catch{done(null);}
    };
  }
  el('photo-retake').onclick=()=>{clearPreview();view.canvas.focus({preventScroll:true});};
  el('photo-exit').onclick=finish;
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
  return {start,finish,shoot,get active(){return !!session;}};
}
