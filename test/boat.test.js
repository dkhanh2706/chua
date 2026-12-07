const {test}=require('node:test');
const assert=require('node:assert/strict');
const world=require('../public/world');
const {createTemple}=require('../server');
const {io}=require('socket.io-client');

test('both piers are walkable from shore and a clear channel joins the two berths',async()=>{
  const {findWalkingRoute}=await import('../public/navigation.mjs');
  const {BERTHS,MAUSOLEUM,validPosition,sailable,canSailBetween,WALK_BOUNDS}=world;
  assert.ok(findWalkingRoute(500,780,BERTHS[0].land.x,BERTHS[0].land.y,validPosition,WALK_BOUNDS),'gate to temple pier');
  assert.ok(findWalkingRoute(BERTHS[1].land.x,BERTHS[1].land.y,500,(world.MAUSOLEUM.z0-5)*10+350,validPosition,WALK_BOUNDS),'island pier to island centre');
  assert.ok(canSailBetween(BERTHS[0].x,BERTHS[0].y,BERTHS[1].x,BERTHS[1].y));
  for(const b of BERTHS){assert.ok(sailable(b.x,b.y));assert.ok(validPosition(b.land.x,b.land.y));assert.equal(validPosition(b.x,b.y),false);}
  assert.equal(sailable(500,350),false);assert.equal(sailable(500,world.ISLAND.z*10+350),false);
  assert.equal(validPosition(500,MAUSOLEUM.front*10+400),false,'nobody walks through the mausoleum');
  assert.equal(validPosition(world.PAGODA.x*10+500,world.PAGODA.z*10+350),false,'nobody walks into the pagoda pond');
  assert.ok(validPosition(world.PAGODA.x*10+500,(world.PAGODA.z-world.PAGODA.half-2)*10+350),'the lane in front of the pagoda is open');
  const far=world.PATH[world.PATH.length-1];
  assert.ok(findWalkingRoute(BERTHS[1].land.x,BERTHS[1].land.y,far[0]*10+500,far[1]*10+350,validPosition,WALK_BOUNDS),'footbridge leads to the back island');
  assert.ok(world.groundHeight(world.bridgeX(351)*10+500,351*10+350)>4,'the bridge deck is above the water');
  for(const side of [-1,1])assert.equal(world.canWalkBetween(world.bridgeX(332)*10+500,332*10+350,(world.bridgeX(332)+side*6)*10+500,332*10+350),false,'nobody steps through the bridge rail');
  for(let z=world.BRIDGE.z0+1;z<world.BRIDGE.z1;z++)assert.ok(validPosition(world.bridgeX(z)*10+500,z*10+350),'the whole deck is walkable');
  assert.equal(validPosition(500+world.COURT_RAIL.radius*10,world.ISLAND.z*10+350),false,'the court balustrade is solid');
  assert.equal(validPosition(500+(world.bridgeX(351)+world.BRIDGE.half+3)*10,351*10+350),false,'no walking on the open strait');
});

test('server: six board one yacht, only the captain steers, the helm passes on and an empty yacht moors',async t=>{
  let now=10000;const temple=createTemple({now:()=>now});await new Promise(r=>temple.server.listen(0,'127.0.0.1',r));
  const sockets=[];t.after(async()=>{sockets.forEach(s=>s.disconnect());await new Promise(r=>temple.io.close(r));});
  const next=(s,name)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error(name)),2000);s.once(name,d=>{clearTimeout(timer);resolve(d);});});
  const wait=()=>new Promise(r=>setTimeout(r,80));
  for(let i=0;i<6;i++){const s=io(`http://127.0.0.1:${temple.server.address().port}`,{transports:['websocket'],forceNew:true});sockets.push(s);await next(s,'connect');const j=next(s,'joined');s.emit('join',{name:'P'+i,character:0});await j;}
  const [a,b]=sockets,people=sockets.map(s=>temple.players.get(s.id)),[pa,pb]=people;
  const ask=async(s,board,event)=>{const r=next(s,event),data=(s.emit('boat',{board}),await r);await wait();return data;};
  assert.equal(await ask(a,true,'boat-error'),'far');
  const [home,away]=world.BERTHS;assert.equal(world.BOAT_SEATS.length,6);
  for(const [i,s] of sockets.entries()){Object.assign(people[i],home.land);assert.equal((await ask(s,true,'boat-changed')).boat.crew.length,i+1);}
  assert.equal(await ask(a,true,'boat-error'),'busy');
  now+=250;b.emit('move',{x:home.x,y:home.y+20});await wait();assert.equal(pb.y,home.y,'guests cannot steer');
  let checked=false;
  for(let y=home.y;y<away.y;){
    y=Math.min(away.y,y+20);now+=250;const state=next(a,'state');a.emit('move',{x:home.x,y});await state;assert.equal(pa.y,y);
    assert.ok(people.every(p=>p.y===y),'everyone travels with the hull');
    if(!checked&&y>home.y+300){checked=true;assert.equal(await ask(b,false,'boat-error'),'far','cannot step off mid-sea');}
  }
  now+=250;a.emit('move',{x:home.x-42,y:away.y});a.emit('action','sit');await wait();
  assert.equal(pa.x,home.x,'the yacht cannot drive through the pier');assert.equal(pa.action,'stand');
  const left=await ask(a,false,'boat-changed');assert.equal(left.boat.crew[0],b.id,'the next guest takes the helm');
  assert.deepEqual({x:pa.x,y:pa.y},away.land);
  now+=250;b.emit('move',{x:home.x,y:away.y-20});await wait();assert.equal(pb.y,away.y-20);
  for(const s of sockets.slice(2))await ask(s,false,'boat-changed');
  assert.equal(pb.y,away.y,'stepping off nearby parks the yacht in its bay');
  const gone=next(a,'boat-changed');b.disconnect();
  assert.deepEqual((await gone).boat,{x:away.x,y:away.y,crew:[]},'an empty yacht snaps to the nearest pier');
});

test('server: saluting is only accepted beside the flagpole and walking ends it',async t=>{
  let now=10000;const temple=createTemple({now:()=>now});await new Promise(r=>temple.server.listen(0,'127.0.0.1',r));
  const s=io(`http://127.0.0.1:${temple.server.address().port}`,{transports:['websocket'],forceNew:true});
  t.after(async()=>{s.disconnect();await new Promise(r=>temple.io.close(r));});
  const wait=()=>new Promise(r=>setTimeout(r,80));
  await new Promise(r=>{s.once('joined',r);s.once('connect',()=>s.emit('join',{name:'Co',character:0}));});
  const p=temple.players.get(s.id),{FLAGPOLE,validPosition}=world;
  s.emit('action','salute');await wait();assert.equal(p.action,'stand','too far from the flag');
  assert.equal(validPosition(FLAGPOLE.x,FLAGPOLE.y),false,'the pole is solid');
  Object.assign(p,{x:FLAGPOLE.x,y:FLAGPOLE.y-50});
  s.emit('action','salute');await wait();assert.equal(p.action,'salute');
  now+=250;s.emit('move',{x:p.x,y:p.y-10});await wait();assert.equal(p.action,'stand');
});
