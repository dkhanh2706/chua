const express = require('express');
const http = require('node:http');
const path = require('node:path');
const { randomUUID, timingSafeEqual } = require('node:crypto');
const { Server } = require('socket.io');
const { validPosition,canWalkBetween,groundHeight,SOFA_SEATS,SOFA_REACH, URN, WORLD,WALK_BOUNDS,canSailBetween,nearestBerth,BERTHS,BOARD_RANGE,DOCK_RANGE,FLAGPOLE } = require('./public/world');
const AvatarConfig = require('./public/avatar-config');
const {ROOM_CAPACITY}=require('./public/world');
const {INCENSE_SHOP,INCENSE_PACKS,nearIncenseShop}=require('./public/incense-shop');
const {BROOM_RACKS,LEAF_PATCHES,PICKUP_RANGE,SWEEP_RANGE,SWEEP_DURATION,LEAF_RESPAWN,HIT_RANGE,HIT_DURATION,HIT_CONTACT,HIT_COOLDOWN,KNOCKDOWN_DURATION,KNOCKDOWN_GRACE,ZAP_RANGE,ZAP_COOLDOWN,ZAP_DURATION,ZAP_COST}=require('./public/sweeping');

function createTemple(options = {}) {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 4096 });
  const players = new Map();
  const swingTimers=new Set();
  const incense = new Map();
  const messages = [];
  const leafPatches=new Map(LEAF_PATCHES.map(p=>[p.id,{...p,availableAt:0}]));
  const password = options.password ?? process.env.ROOM_PASSWORD;
  const adminCode = options.adminCode ?? process.env.ADMIN_CODE ?? 'adminhdk';
  const now = options.now || Date.now;
  const startedAt = now();
  const visitHistory = [];
  const MAX_HISTORY = 200;
  const isValidAdminCode = input => {
    if (typeof input !== 'string' || !adminCode) return false;
    const a = Buffer.from(input);
    const b = Buffer.from(adminCode);
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const adminSnapshot = () => ({
    online: [...players.values()].map(p => ({ id: p.id, name: p.name, character: p.character, action: p.action, blessings: p.blessings, incenseSticks: p.incenseSticks, joinedAt: p.joinedAt })),
    history: visitHistory.slice().reverse(),
    capacity: ROOM_CAPACITY,
    startedAt
  });
  const notifyAdmin = () => io.to('admin').emit('admin-state', adminSnapshot());
  const ttl = options.incenseTTL || 300000;
  let dirty = false;
  // One shared yacht. crew[0] steers; an empty yacht rests at a berth.
  const boat={x:BERTHS[0].x,y:BERTHS[0].y,crew:[]};
  const publicBoat=()=>({x:boat.x,y:boat.y,crew:[...boat.crew]});
  const moor=index=>{boat.x=BERTHS[index].x;boat.y=BERTHS[index].y;};
  const leaveCrew=id=>{boat.crew=boat.crew.filter(member=>member!==id);if(!boat.crew.length)moor(nearestBerth(boat.x,boat.y));};
  const publicPlayer = p => ({ id: p.id, name: p.name, character: p.character, color: p.color, avatar: p.avatar, x: p.x, y: p.y, action: p.action,sofaSeatId:p.sofaSeatId,hasBroom:p.hasBroom,hasStunGun:p.hasStunGun,onBoat:p.onBoat,blessings:p.blessings,incenseSticks:p.incenseSticks });
  const publicIncense = i => ({ id: i.id, owner: i.owner, slot: i.slot, ttl: Math.max(0, i.expiresAt - now()) });
  const publicPatch=p=>({id:p.id,x:p.x,y:p.y,tree:p.tree,readyIn:Math.max(0,p.availableAt-now())});
  app.disable('x-powered-by');
  app.get('/api/status', (_, res) => res.json({ online: players.size, capacity: ROOM_CAPACITY, passwordRequired: !!password }));
  app.get('/admin', (_, res) => { res.setHeader('X-Robots-Tag', 'noindex'); res.sendFile(path.join(__dirname, 'public/admin.html')); });
  app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three/build')));
  app.use('/picture', express.static(path.join(__dirname, 'picture'), { index: false, dotfiles: 'deny' }));
  app.use(express.static(path.join(__dirname, 'public')));

  io.on('connection', socket => {
    let lastMove = 0;
    let lastChat = -Infinity;
    socket.on('admin-auth', input => {
      const code = typeof input === 'string' ? input : input?.code;
      if (!isValidAdminCode(code)) return socket.emit('admin-error', 'bad-code');
      socket.join('admin');
      socket.emit('admin-state', adminSnapshot());
    });
    socket.on('admin-leave', () => { socket.leave('admin'); });
    socket.on('join', input => {
      if (players.has(socket.id)) return;
      if (!input || typeof input !== 'object' || typeof input.name !== 'string' || !Number.isInteger(input.character) || input.character < 0 || input.character > 1) return socket.emit('join-error', 'bad-input');
      const name = Array.from(input.name.normalize('NFC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim()).slice(0, 14).join('');
      if (!name) return socket.emit('join-error', 'bad-input');
      if (password && input.password !== password) return socket.emit('join-error', 'bad-password');
      if (players.size >= ROOM_CAPACITY) return socket.emit('join-error', 'full');
      const occupied = new Set([...players.values()].map(p => p.spawn));
      const spawn = Array.from({length:ROOM_CAPACITY},(_,i)=>i).find(n => !occupied.has(n));
      const code=AvatarConfig.characterCode(input.characterCode);
      if(code&&!AvatarConfig.specialCharacter(code))return socket.emit('join-error','bad-character-code');
      const avatar = AvatarConfig.withCharacterCode(AvatarConfig.normalize(input.avatar, input.character, input.color),code);
      const joinedAt = now();
      const p = { id: socket.id, name, character: avatar.gender === 'female' ? 1 : 0, color: avatar.colors.shirt, avatar, x: 450 + spawn * 25, y: 605, action: 'stand',sofaSeatId:null,onBoat:false, bowUntil: 0, spawn,hasBroom:false,hasStunGun:false,lastZap:-Infinity,blessings:0,incenseSticks:0,sweepUntil:0,lastHit:-Infinity,downUntil:-Infinity, joinedAt };
      players.set(socket.id, p);
      visitHistory.push({ id: p.id, name: p.name, character: p.character, joinedAt, leftAt: null });
      if (visitHistory.length > MAX_HISTORY) visitHistory.shift();
      socket.join('temple');
      socket.emit('joined', { boat:publicBoat(),id: p.id, players: [...players.values()].map(publicPlayer), incense: [...incense.values()].map(publicIncense),leaves:[...leafPatches.values()].map(publicPatch) });
      socket.to('temple').emit('player-joined', publicPlayer(p));
      socket.emit('chat-history',messages);
      io.emit('presence', { online: players.size, capacity: ROOM_CAPACITY });
      notifyAdmin();
      dirty = true;
    });
    socket.on('chat-send', input => {
      const p=players.get(socket.id);
      if(!p||typeof input!=='string')return;
      const text=input.normalize('NFC').replace(/[\p{C}]/gu,' ').replace(/\s+/g,' ').trim();
      if(!text||Array.from(text).length>300)return socket.emit('chat-error','invalid');
      const time=now();
      if(time-lastChat<800)return socket.emit('chat-error','rate-limit');
      lastChat=time;
      const message={id:randomUUID(),playerId:p.id,name:p.name,text,time};
      messages.push(message);if(messages.length>50)messages.shift();
      io.to('temple').emit('chat-message',message);
    });
    socket.on('move', input => {
      const p = players.get(socket.id);
      const time = now();
      if (!p || !input || typeof input.x !== 'number' || typeof input.y !== 'number' || !Number.isFinite(input.x) || !Number.isFinite(input.y) || time - lastMove < 35) return;
      if (p.bowUntil > time || p.sweepUntil > time || p.sofaSeatId || p.onBoat && boat.crew[0] !== p.id) return;
      const x = Math.max(WALK_BOUNDS.left, Math.min(WALK_BOUNDS.right, input.x));
      const y = Math.max(WALK_BOUNDS.rear, Math.min(WALK_BOUNDS.front, input.y));
      if (p.onBoat ? !canSailBetween(p.x,p.y,x,y) : !validPosition(x, y)||!canWalkBetween(p.x,p.y,x,y)) return;
      const maxDistance = 230 * Math.min((time - (lastMove || time - 50)) / 1000, 1) + 14;
      if (Math.hypot(x - p.x, y - p.y) > maxDistance) return;
      lastMove = time;
      p.x = x; p.y = y; p.action = 'stand'; dirty = true;
      if (p.onBoat) { boat.x = x; boat.y = y; for (const id of boat.crew) Object.assign(players.get(id), { x, y }); }
    });
    socket.on('action', action => {
      const p = players.get(socket.id);
      if (!p || p.onBoat || !['stand', 'sit', 'bow', 'salute'].includes(action) || p.bowUntil > now() || p.sweepUntil > now()) return;
      if(p.sofaSeatId){
        if(action!=='stand')return;
        const seat=SOFA_SEATS.find(s=>s.id===p.sofaSeatId);p.x=seat.approachX;p.y=seat.approachY;p.sofaSeatId=null;p.action='stand';p.bowUntil=now()+500;
        io.to('temple').emit('sofa-changed',{id:p.id,x:p.x,y:p.y,sofaSeatId:null,action:'stand'});dirty=true;return;
      }
      if (action === 'salute' && Math.hypot(p.x - FLAGPOLE.x, p.y - FLAGPOLE.y) > FLAGPOLE.reach) return;
      p.action = action;
      p.bowUntil = action === 'bow' ? now() + 1500 : 0;
      dirty = true;
    });
    socket.on('boat',input=>{
      const p=players.get(socket.id);if(!p||typeof input?.board!=='boolean')return;
      const fail=code=>socket.emit('boat-error',code),time=now();
      if(p.action!=='stand'||p.sofaSeatId||p.bowUntil>time||p.sweepUntil>time||p.downUntil>time||p.onBoat===input.board)return fail('busy');
      if(input.board){
        if(Math.hypot(p.x-boat.x,p.y-boat.y)>BOARD_RANGE)return fail('far');
        boat.crew.push(p.id);p.x=boat.x;p.y=boat.y;
      }else{
        const index=nearestBerth(boat.x,boat.y),berth=BERTHS[index];
        if(Math.hypot(boat.x-berth.x,boat.y-berth.y)>DOCK_RANGE)return fail('far');
        moor(index);leaveCrew(p.id);p.x=berth.land.x;p.y=berth.land.y;
        for(const id of boat.crew)Object.assign(players.get(id),{x:boat.x,y:boat.y});
      }
      p.onBoat=input.board;
      io.to('temple').emit('boat-changed',{boat:publicBoat(),id:p.id,x:p.x,y:p.y,onBoat:p.onBoat});dirty=true;
    });
    socket.on('sit-sofa',input=>{
      const p=players.get(socket.id);if(!p)return;
      const fail=code=>socket.emit('sofa-error',code),seat=SOFA_SEATS.find(s=>s.id===input?.seatId),time=now();
      if(!seat)return fail('invalid');
      if(p.sofaSeatId||p.action!=='stand'||p.bowUntil>time||p.sweepUntil>time)return fail('busy');
      if(Math.hypot(p.x-seat.approachX,p.y-seat.approachY)>SOFA_REACH||!canWalkBetween(p.x,p.y,seat.approachX,seat.approachY))return fail('far');
      if([...players.values()].some(other=>other.sofaSeatId===seat.id))return fail('occupied');
      p.x=seat.x;p.y=seat.y;p.sofaSeatId=seat.id;p.action='sit';p.bowUntil=time+500;
      io.to('temple').emit('sofa-changed',{id:p.id,x:p.x,y:p.y,sofaSeatId:seat.id,action:'sit'});dirty=true;
    });
    socket.on('buy-incense',input=>{
      const p=players.get(socket.id);if(!p)return;
      const fail=code=>socket.emit('incense-shop-error',code),time=now();
      const pack=INCENSE_PACKS.find(pack=>pack.id===input?.packId);
      if(!pack)return fail('invalid');
      if(p.action!=='stand'||p.sofaSeatId||p.bowUntil>time||p.sweepUntil>time)return fail('busy');
      if(!nearIncenseShop(p)||!canWalkBetween(p.x,p.y,INCENSE_SHOP.approachX,INCENSE_SHOP.approachY))return fail('far');
      if(p.blessings<pack.cost)return fail('blessings');
      // Debit and grant together, using only the server's pack and balance.
      p.blessings-=pack.cost;p.incenseSticks+=pack.sticks;
      io.to('temple').emit('incense-purchased',{id:p.id,packId:pack.id,sticks:pack.sticks,cost:pack.cost,blessings:p.blessings,incenseSticks:p.incenseSticks});
    });
    socket.on('plant-incense', () => {
      const p = players.get(socket.id);
      if (!p) return;
      const time=now(),fail = code => socket.emit('incense-error', code);
      if(p.bowUntil>time||p.sweepUntil>time||p.sofaSeatId)return fail('busy');
      if (Math.hypot(p.x - URN.x, p.y - URN.y) > 80) return fail('far');
      if ([...incense.values()].filter(i => i.owner === p.id).length >= 3) return fail('limit');
      if (incense.size >= 12) return fail('full');
      if(p.incenseSticks<1)return fail('no-incense');
      const slots = new Set([...incense.values()].map(i => i.slot));
      const item = { id: randomUUID(), owner: p.id, slot: Array.from({ length: 12 }, (_, i) => i).find(i => !slots.has(i)), expiresAt: now() + ttl };
      incense.set(item.id, item);p.incenseSticks--;p.action = 'bow'; p.bowUntil = time + 1500;
      io.to('temple').emit('incense-added', {...publicIncense(item),remainingSticks:p.incenseSticks}); dirty = true;
    });
    socket.on('broom',input=>{
      const p=players.get(socket.id);if(!p)return;
      const rack=BROOM_RACKS.find(r=>r.id===input?.rackId);
      if(typeof input?.take!=='boolean'||!rack||Math.hypot(p.x-rack.x,p.y-rack.y)>PICKUP_RANGE)return socket.emit('sweep-error','rack');
      if(p.bowUntil>now()||p.sweepUntil>now()||p.action!=='stand')return socket.emit('sweep-error','busy');
      p.hasBroom=input.take;io.to('temple').emit('broom-changed',{id:p.id,hasBroom:p.hasBroom});
      // Hands are full with one tool at a time.
      if(p.hasBroom&&p.hasStunGun){p.hasStunGun=false;io.to('temple').emit('stungun-changed',{id:p.id,hasStunGun:false});}
    });
    socket.on('stungun',input=>{
      const p=players.get(socket.id);if(!p)return;
      if(typeof input?.take!=='boolean')return;
      if(p.bowUntil>now()||p.sweepUntil>now()||p.downUntil>now()||p.action!=='stand')return socket.emit('zap-error','busy');
      p.hasStunGun=input.take;io.to('temple').emit('stungun-changed',{id:p.id,hasStunGun:p.hasStunGun});
      if(p.hasStunGun&&p.hasBroom){p.hasBroom=false;io.to('temple').emit('broom-changed',{id:p.id,hasBroom:false});}
    });
    socket.on('zap',input=>{
      const p=players.get(socket.id);if(!p)return;
      const time=now(),fail=code=>socket.emit('zap-error',code);
      if(!p.hasStunGun)return fail('gun');
      if(p.action!=='stand'||p.bowUntil>time||p.sweepUntil>time||p.downUntil>time)return fail('busy');
      if(time-p.lastZap<ZAP_COOLDOWN)return fail('cooldown');
      const target=typeof input?.targetId==='string'?players.get(input.targetId):null;
      if(!target||target.id===p.id)return fail('far');
      if(target.downUntil+KNOCKDOWN_GRACE>time)return fail('down');
      const dx=target.x-p.x,dy=target.y-p.y;
      if(Math.hypot(dx,dy)>ZAP_RANGE)return fail('far');
      for(let i=0;i<=10;i++){
        const t=i/10,x=p.x+dx*t,y=p.y+dy*t;
        if(!validPosition(x,y)||Math.abs(groundHeight(x,y)-groundHeight(p.x,p.y))>.55)return fail('far');
      }
      p.lastZap=time;p.blessings-=ZAP_COST;
      const heading=Math.atan2(dx,dy);
      // Anyone not settled on a bench drops: no moving, acting, zapping or swinging until they are up again.
      const knockdown=target.sofaSeatId?0:ZAP_DURATION;
      if(knockdown){target.downUntil=time+knockdown;target.bowUntil=Math.max(target.bowUntil,target.downUntil);target.action='stand';dirty=true;}
      io.to('temple').emit('zap-hit',{id:p.id,targetId:target.id,blessings:p.blessings,heading,knockdown,shock:ZAP_DURATION});
    });
    socket.on('sweep',input=>{
      const p=players.get(socket.id);if(!p)return;
      const fail=code=>socket.emit('sweep-error',code),time=now();
      if(!p.hasBroom)return fail('broom');
      if(p.bowUntil>time||p.sweepUntil>time||p.action!=='stand')return fail('busy');
      const patch=typeof input?.patchId==='string'?leafPatches.get(input.patchId):null;
      if(!patch||patch.availableAt>time)return fail('empty');
      if(Math.hypot(p.x-patch.x,p.y-patch.y)>SWEEP_RANGE)return fail('far');
      // Consume once before broadcasting: two players cannot score on the same leaves.
      patch.availableAt=time+LEAF_RESPAWN;p.blessings++;p.sweepUntil=time+SWEEP_DURATION;
      io.to('temple').emit('swept',{id:p.id,blessings:p.blessings,patch:publicPatch(patch)});
    });
    socket.on('broom-hit',input=>{
      const p=players.get(socket.id);if(!p)return;
      const time=now(),fail=code=>socket.emit('hit-error',code);
      if(!p.hasBroom)return fail('broom');
      if(p.onBoat||p.action!=='stand'||p.bowUntil>time||p.sweepUntil>time)return fail('busy');
      if(time-p.lastHit<HIT_COOLDOWN)return fail('cooldown');
      if(typeof input?.heading!=='number'||!Number.isFinite(input.heading))return fail('direction');
      const heading=((input.heading%(Math.PI*2))+Math.PI*2)%(Math.PI*2);
      p.lastHit=time;p.sweepUntil=time+HIT_DURATION;
      io.to('temple').emit('broom-swing',{id:p.id,heading,duration:HIT_DURATION});
      // Resolve contact at the forward part of the swing, so another player can dodge.
      const timer=setTimeout(()=>{
        swingTimers.delete(timer);if(players.get(p.id)!==p)return;
        const contact=now();
        // Knocked over mid-swing: the blow never lands.
        let target=null,nearest=p.downUntil>contact?-1:HIT_RANGE;
        for(const other of players.values()){
          if(other.id===p.id||other.downUntil+KNOCKDOWN_GRACE>contact)continue;
          const dx=other.x-p.x,dy=other.y-p.y,distance=Math.hypot(dx,dy);
          if(distance>nearest||dx*Math.sin(heading)+dy*Math.cos(heading)<distance*Math.SQRT1_2)continue;
          let clear=true;
          for(let i=0;i<=10;i++){
            const t=i/10,x=p.x+dx*t,y=p.y+dy*t;
            if(!validPosition(x,y)||Math.abs(groundHeight(x,y)-groundHeight(p.x,p.y))>.55){clear=false;break;}
          }
          if(clear){target=other;nearest=distance;}
        }
        if(target)p.blessings-=1;
        // Anyone not settled on a bench falls over: no moving, acting or swinging until they are up.
        const knockdown=target&&!target.sofaSeatId?KNOCKDOWN_DURATION:0;
        if(knockdown){target.downUntil=contact+knockdown;target.bowUntil=Math.max(target.bowUntil,target.downUntil);target.action='stand';dirty=true;}
        io.to('temple').emit('broom-hit',{id:p.id,targetId:target?.id??null,blessings:p.blessings,heading,knockdown});
      },HIT_CONTACT);
      swingTimers.add(timer);
    });
    socket.on('disconnect', () => {
      const gone=players.get(socket.id);
      if (!players.delete(socket.id)) return;
      for (let i = visitHistory.length - 1; i >= 0; i--) {
        if (visitHistory[i].id === socket.id && visitHistory[i].leftAt === null) { visitHistory[i].leftAt = now(); break; }
      }
      // The next passenger takes the helm; an abandoned yacht returns to the closest pier.
      if(gone.onBoat){leaveCrew(socket.id);io.to('temple').emit('boat-changed',{boat:publicBoat()});}
      io.to('temple').emit('player-left', { id: socket.id });
      if (!players.size){incense.clear();messages.length=0;for(const p of leafPatches.values())p.availableAt=0;moor(0);}
      io.emit('presence', { online: players.size, capacity: ROOM_CAPACITY });
      notifyAdmin();
      dirty = true;
    });
  });
  const stateTimer = setInterval(() => {
    for (const p of players.values()) if (p.action === 'bow' && now() >= p.bowUntil) { p.action = 'stand'; dirty = true; }
    if (!dirty) return;
    // Appearance is sent on joining; moving packets stay small on mobile data.
    io.to('temple').emit('state', [...players.values()].map(({id,x,y,action,sofaSeatId}) => ({id,x,y,action,sofaSeatId}))); dirty = false;
  }, 50);
  const incenseTimer = setInterval(() => {
    for (const [id, i] of incense) if (now() >= i.expiresAt) { incense.delete(id); io.to('temple').emit('incense-removed', { id }); }
  }, 1000);
  server.on('close', () => { clearInterval(stateTimer); clearInterval(incenseTimer);for(const timer of swingTimers)clearTimeout(timer); });
  return { app, server, io, players, incense, leafPatches, visitHistory };
}
if (require.main === module) {
  const { server } = createTemple();
  const port = process.env.PORT || 3000;
  server.listen(port, '0.0.0.0', () => console.log(`Chùa Online đang mở tại http://localhost:${port}`));
}
module.exports = { createTemple };
