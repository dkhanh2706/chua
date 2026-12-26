import { createPhotoControls } from './photo-mode.mjs';
import { TempleView,drawPortrait } from './scene.js';
import { Customizer } from './customizer.mjs';
import { easeVelocity } from './locomotion.mjs';
import {findWalkingRoute} from './navigation.mjs';
(() => {
  const $=id=>document.getElementById(id);
  const sound=new TempleSound();
  let muted=false;try{muted=localStorage.getItem('temple-muted')==='true';}catch{}
  let socket=null,myId=null,active=false,joining=false;
  let target=null,lastFrame=performance.now(),lastSent=0,lastPosition=null,localBowUntil=0,incensePending=false,sofaPending=false,lastHit=-Infinity,lastZap=-Infinity;
  let boat={x:0,y:0,crew:[]},boatPending=false;
  let toastTimer,pendingJoin,joinTimer,uiTimer=0;
  let unread=0,chatPending=false;
  let purchasePending=null;
  function setChat(open,focus=true){
    $('chat-panel').hidden=!open;$('chat-toggle').setAttribute('aria-expanded',String(open));
    document.body.classList.toggle('chat-open',open);
    if(open){document.body.classList.remove('settings-open');$('settings-toggle').setAttribute('aria-expanded','false');}
    else if(document.activeElement===$('chat-input'))$('chat-input').blur();
    if(open){clearMovement();target=null;unread=0;$('chat-unread').hidden=true;$('chat-messages').scrollTop=$('chat-messages').scrollHeight;if(focus)$('chat-input').focus();}
    else if(focus&&active)$('canvas').focus({preventScroll:true});
  }
  function resetChat(){setChat(false,false);unread=0;chatPending=false;$('chat-unread').hidden=true;$('chat-messages').replaceChildren();$('chat-input').value='';$('chat-error').textContent='';$('chat-send').disabled=false;}
  function appendChat(message,history=false){
    $('chat-empty')?.remove();const log=$('chat-messages'),nearBottom=log.scrollHeight-log.scrollTop-log.clientHeight<48;
    const row=document.createElement('div'),name=document.createElement('strong'),text=document.createElement('p');row.className='chat-message';if(message.playerId===myId)row.classList.add('mine');name.textContent=message.name+(message.playerId===myId?' (bạn)':'');text.textContent=message.text;row.append(name,text);log.append(row);while(log.children.length>50)log.firstElementChild.remove();
    if(nearBottom||history||message.playerId===myId)log.scrollTop=log.scrollHeight;
    if(!history&&message.playerId===myId){chatPending=false;$('chat-send').disabled=false;$('chat-input').value='';$('chat-error').textContent='';}
    if(!history&&$('chat-panel').hidden&&message.playerId!==myId){unread++;$('chat-unread').textContent=unread>99?'99+':String(unread);$('chat-unread').hidden=false;}
  }
  $('chat-toggle').onclick=()=>setChat($('chat-panel').hidden);$('chat-close').onclick=()=>setChat(false);
  $('chat-input').addEventListener('focus',()=>{clearMovement();target=null;});
  $('chat-panel').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();setChat(false);}});
  $('chat-form').onsubmit=e=>{e.preventDefault();const text=$('chat-input').value.trim();if(!active||!socket?.connected||chatPending||!text)return;chatPending=true;$('chat-send').disabled=true;$('chat-error').textContent='';socket.emit('chat-send',text);};
  function fitPhoneViewport(){
    const viewport=window.visualViewport;
    document.documentElement.classList.toggle('keyboard-visible',!!viewport&&window.innerHeight-viewport.height>120);
    document.documentElement.style.setProperty('--visual-height',`${viewport?.height||window.innerHeight}px`);
    document.documentElement.style.setProperty('--visual-offset-top',`${viewport?.offsetTop||0}px`);
    document.documentElement.style.setProperty('--keyboard-inset',`${viewport?Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop):0}px`);
  }
  fitPhoneViewport();window.addEventListener('resize',fitPhoneViewport);
  window.visualViewport?.addEventListener('resize',fitPhoneViewport);
  window.visualViewport?.addEventListener('scroll',fitPhoneViewport);
  const players=new Map(),items=new Map(),keys=new Set(),leafPatches=new Map();
  const {nearestRack,nearestLeaves,SWEEP_DURATION,HIT_DURATION,HIT_COOLDOWN,ZAP_RANGE,ZAP_COOLDOWN,KNOCKDOWN_GRACE}=window.TempleSweeping;
  const {INCENSE_SHOP,INCENSE_PACKS,nearIncenseShop}=window.TempleIncense;
  const joystickInput={x:0,y:0,pointer:null,bounds:null};
  const velocity={x:0,y:0};
  for(const pack of INCENSE_PACKS){
    const button=document.createElement('button');button.type='button';button.className='incense-pack';button.dataset.incensePack=pack.id;
    button.setAttribute('aria-label',`Mua ${pack.name}, ${pack.sticks} cây, giá ${pack.cost} phước`);
    button.innerHTML=`${pack.id==='bundle'?'<span class="pack-saving">Tiết kiệm 1 phước</span>':''}<span class="pack-sticks" aria-hidden="true" style="--middle:${(pack.sticks-1)/2}">${Array.from({length:pack.sticks},(_,i)=>`<i style="--i:${i}"></i>`).join('')}</span><strong class="pack-name">${pack.name}</strong><span class="pack-quantity">${pack.sticks} cây nhang</span><span class="pack-buy">Mua · ${pack.cost} phước</span>`;
    button.onclick=()=>buyIncense(pack.id);$('incense-packs').append(button);
  }
  function canVisitShop(me){return nearIncenseShop(me)&&window.canWalkBetween(me.x,me.y,INCENSE_SHOP.approachX,INCENSE_SHOP.approachY);}
  function updateIncenseUI(me){
    if(!me)return;
    const stock=me.incenseSticks||0,blessings=me.blessings||0;
    $('incense-guide').disabled=performance.now()<localBowUntil;
    if($('incense-stock').textContent!==String(stock))$('incense-stock').textContent=String(stock);
    $('incense-guide').setAttribute('aria-label',`Nhang mang theo: ${stock} cây. Tới xe Bán nhang của Jerry`);
    $('shop-stock').textContent=String(stock);$('shop-blessings').textContent=String(blessings);
    if(!$('incense-shop-dialog').open&&!purchasePending)return;
    const busy=performance.now()<localBowUntil||me.action!=='stand',nearShop=canVisitShop(me);
    for(const pack of INCENSE_PACKS){const button=document.querySelector(`[data-incense-pack="${pack.id}"]`);button.disabled=!!purchasePending||busy||blessings<pack.cost||!nearShop;button.querySelector('.pack-buy').textContent=purchasePending===pack.id?'Đang mua…':`Mua · ${pack.cost} phước`;}
  }
  function openIncenseShop(){
    const me=players.get(myId);if(!active||!me||performance.now()<localBowUntil||me.action!=='stand')return;
    if(!canVisitShop(me)){toast('Lại gần phía trước xe Bán nhang của Jerry nhé.');return;}
    clearMovement();target=null;sendMove(true);setChat(false,false);document.body.classList.remove('settings-open');$('settings-toggle').setAttribute('aria-expanded','false');
    updateIncenseUI(me);$('shop-message').textContent=me.blessings<1?'Bạn chưa đủ phước. Quét lá để tích thêm nhé.':'Jerry chào bạn! Chọn gói nhang để mua.';
    if(!$('incense-shop-dialog').open)$('incense-shop-dialog').showModal();updateIncenseUI(me);
  }
  function buyIncense(packId){
    const me=players.get(myId),pack=INCENSE_PACKS.find(p=>p.id===packId);
    if(!active||!socket?.connected||!me||!pack||purchasePending||!$('incense-shop-dialog').open)return;
    if(!canVisitShop(me)){toast('Lại gần xe để mua nhang nhé.');return;}
    if(me.blessings<pack.cost){$('shop-message').textContent=`Cần ${pack.cost} phước cho gói này. Quét thêm lá rồi ghé Jerry nhé.`;return;}
    purchasePending=pack.id;updateIncenseUI(me);socket.emit('buy-incense',{packId});
  }
  function goToIncenseShop(){
    const me=players.get(myId);if(!active||!me||performance.now()<localBowUntil)return;
    if(me.onBoat||window.islandProgress((me.x-500)/10,(me.y-350)/10)<1){toast('Về sân chùa để mua nhang nhé.');return;}
    if(canVisitShop(me)&&me.action==='stand'){openIncenseShop();return;}
    const exit=window.SOFA_SEATS.find(s=>s.id===me.sofaSeatId),x=INCENSE_SHOP.approachX,y=INCENSE_SHOP.approachY;
    const route=findRoute(exit?.approachX??me.x,exit?.approachY??me.y,x,y);
    if(!route){toast('Tới lối vào bên phải để gặp xe Bán nhang của Jerry nhé.');return;}
    clearMovement();target={x,y,route,incenseShop:true};toast('Đang đi tới xe Bán nhang của Jerry.');
  }
  $('incense-guide').onclick=goToIncenseShop;$('open-incense-shop').onclick=openIncenseShop;
  $('incense-shop-dialog').addEventListener('close',()=>{clearMovement();if(active)$('canvas').focus({preventScroll:true});});
  function clearMovement(immediate=true){keys.clear();joystickInput.x=0;joystickInput.y=0;joystickInput.pointer=null;joystickInput.bounds=null;if(immediate){velocity.x=0;velocity.y=0;}$('joystick').style.setProperty('--jx','0px');$('joystick').style.setProperty('--jy','0px');}
  const gameCanvas=$('canvas'),previewHost=$('preview').parentElement,gameHost=gameCanvas.parentElement;
  $('preview').replaceWith(gameCanvas);
  let view;
  try{view=new TempleView(gameCanvas);}catch(error){$('creator-error').textContent='Thiết bị chưa mở được đồ họa 3D. Hãy bật tăng tốc đồ họa hoặc thử Chrome / Edge mới nhé.';$('next-button').disabled=true;$('join-button').disabled=true;console.error(error);}
  const customizer=new Customizer(view);
  function validCharacterCode(){
    const code=window.AvatarConfig.characterCode($('character-code').value),valid=!code||!!window.AvatarConfig.specialCharacter(code);
    $('character-code').setAttribute('aria-invalid',String(!valid));
    $('creator-error').textContent=valid?'':'Mã nhân vật chưa đúng. Kiểm tra lại hoặc để trống nhé.';
    if(!valid)$('character-code').focus();
    return valid;
  }
  $('next-button').onclick=()=>{if(view?.ready&&validCharacterCode())$('entry-dialog').showModal();};
  $('character-code').addEventListener('input',()=>{$('character-code').removeAttribute('aria-invalid');$('creator-error').textContent='';});
  $('character-code').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();$('next-button').click();}});
  $('entry-back').onclick=$('edit-character').onclick=()=>$('entry-dialog').close();
  $('entry-dialog').addEventListener('cancel',event=>{if(joining)event.preventDefault();});
  $('entry-dialog').addEventListener('close',()=>{if(!active)$('next-button').focus({preventScroll:true});});
  sound.onBird=call=>view?.garden?.sing(call.id,performance.now()/1000+call.delay,call.duration);
  const photos=createPhotoControls(view,{
    enter(){
      setChat(false,false);resetInput();sendMove(true);
      document.body.classList.remove('settings-open');
      $('settings-toggle').setAttribute('aria-expanded','false');
      $('toast').classList.remove('visible');
    },
    reset:resetInput,toast
  });
  $('photo-mode').onclick=()=>{if(active)photos.start(myId);};
  gameCanvas.addEventListener('render-error',()=>{photos.finish();toast('Đồ họa 3D bị gián đoạn. Hãy tải lại trang để vào lại nhé.');});
  gameCanvas.addEventListener('avatar-step',event=>sound.footstep(event.detail.surface));
  function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3500);}
  $('share-link').onclick=async()=>{
    document.body.classList.remove('settings-open');$('settings-toggle').setAttribute('aria-expanded','false');
    const link=new URL('/',location.href).href;
    try{
      if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(link);
      else{const input=document.createElement('textarea');input.value=link;input.style.cssText='position:fixed;top:0;left:-9999px';document.body.append(input);input.select();const copied=document.execCommand('copy');input.remove();if(!copied)throw new Error('copy');}
      toast(['localhost','127.0.0.1','[::1]'].includes(location.hostname)?'Đã sao chép. Để mời bạn, hãy mở bằng IP cùng Wi-Fi hoặc link website công khai.':'Đã sao chép link · Mời bạn vào cùng sân, tối đa 6 người.');
    }catch{toast(`Link mời bạn: ${link}`);}
  };
  function soundUI(){
    $('sound').innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11 5 6 9H3v6h3l5 4V5Z"/>${muted?'<path d="m16 9 6 6m0-6-6 6"/>':'<path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>'}</svg>`;
    $('sound').setAttribute('aria-label',muted?'Bật âm thanh':'Tắt âm thanh');$('sound').setAttribute('aria-pressed',String(!muted));
  }
  async function toggleSound(){muted=!muted;try{localStorage.setItem('temple-muted',String(muted));}catch{}soundUI();await sound.start(!muted);toast(muted?'Âm thanh đã tắt.':'Nhạc nền nhẹ, tiếng nước chỉ nghe khi ở gần.');}
  soundUI();$('sound').onclick=toggleSound;
  $('name').addEventListener('input',()=>{const chars=Array.from($('name').value);if(chars.length>14)$('name').value=chars.slice(0,14).join('');$('name-count').textContent=`${Array.from($('name').value).length} / 14`;$('join-error').textContent='';});
  function presence(n){$('presence-text').textContent=n?`${n} người đang trong sân`:'Sân chùa đang mở';}
  async function status(){try{const res=await fetch('/api/status');if(!res.ok)return;const data=await res.json();presence(data.online);$('password-wrap').hidden=!data.passwordRequired;}catch{}}
  status();const statusTimer=setInterval(()=>{if(!active)status();},15000);
  const errorMessages={'full':'Sân chùa đã đủ 6 người. Bạn ghé lại sau một chút nhé.','bad-password':'Mật khẩu chưa đúng. Bạn thử lại nhé.','bad-input':'Bạn nhập tên và chọn một nhân vật nhé.'};
  function setJoining(value){joining=value;$('join-button').disabled=value;$('entry-back').disabled=value;$('edit-character').disabled=value;$('join-button').firstElementChild.textContent=value?'Đang mở cổng…':'Ghé vào chùa';if(!value)clearTimeout(joinTimer);}
  function connect(){
    if(socket)return;
    socket=io({autoConnect:false,reconnection:true,reconnectionAttempts:5,timeout:8000});
    socket.on('connect',()=>{if(joining&&pendingJoin)socket.emit('join',pendingJoin);});
    socket.on('presence',p=>presence(p.online));
    socket.on('chat-history',messages=>{resetChat();for(const message of messages)appendChat(message,true);if(!messages.length){const p=document.createElement('p');p.id='chat-empty';p.textContent='Gửi một lời chào đến mọi người nhé.';$('chat-messages').append(p);}});
    socket.on('chat-message',message=>appendChat(message));
    socket.on('chat-error',code=>{chatPending=false;$('chat-send').disabled=false;$('chat-error').textContent=code==='rate-limit'?'Bạn gửi hơi nhanh. Chờ một chút rồi gửi lại nhé.':'Tin nhắn cần có từ 1 đến 300 ký tự.';});
    socket.on('joined',data=>{
      myId=data.id;boat=data.boat;boatPending=false;view.boat=boat;players.clear();items.clear();for(const p of data.players)players.set(p.id,{...p,tx:p.x,ty:p.y});for(const item of data.incense)items.set(item.id,{...item,end:performance.now()+item.ttl});
      active=true;setJoining(false);$('entry-dialog').close();target=null;clearMovement();lastPosition=null;localBowUntil=0;incensePending=false;sofaPending=false;lastHit=-Infinity;lastZap=-Infinity;purchasePending=null;$('incense-shop-dialog').close();updateIncenseUI(players.get(myId));
      gameHost.prepend(gameCanvas);document.body.classList.add('playing');view.setActive(true);setCamera('overhead');
      leafPatches.clear();for(const patch of data.leaves||[])leafPatches.set(patch.id,{...patch,readyAt:performance.now()+patch.readyIn});
      view.yardCare.setPatches([...leafPatches.values()]);updateYardUI(players.get(myId),performance.now());
      sound.setGardenSources(view.garden.audioSources);
      sound.setInGame(true);
      refreshActions(players.get(myId),performance.now());
      $('welcome').hidden=true;$('welcome-footer').hidden=true;$('game').hidden=false;$('connection-dialog').close();$('canvas').focus({preventScroll:true});updatePeople();toast(view.mobile?'Kéo cần để đi · Vuốt để nhìn quanh':'Bạn đã về đến. Kéo để ngắm cảnh, WASD để bước đi.');
    });
    socket.on('join-error',code=>{leaveFullscreen();setJoining(false);$('join-error').textContent=errorMessages[code]||'Chưa thể vào sân chùa.';if($('connection-dialog').open){$('connection-dialog').close();showHome();$('join-error').textContent=errorMessages[code]||'Chưa thể vào sân chùa.';}});
    socket.on('player-joined',p=>{players.set(p.id,{...p,tx:p.x,ty:p.y});updatePeople();toast(`${p.name} vừa ghé vào sân chùa.`);});
    socket.on('player-left',p=>{players.delete(p.id);updatePeople();});
    socket.on('boat-changed',data=>{
      const wasCaptain=boat.crew[0]===myId;boat=data.boat;view.boat=boat;
      if(!wasCaptain&&boat.crew[0]===myId&&data.id!==myId){lastPosition=null;toast('Bạn được cầm lái du thuyền.');}
      if(data.onBoat===false)for(const id of data.boat.crew){const q=players.get(id);if(!q)continue;const {x,y}=data.boat;Object.assign(q,{x,y,tx:x,ty:y});if(id===myId){lastPosition={x,y};target=null;velocity.x=0;velocity.y=0;}}
      const p=players.get(data.id);if(!p)return;Object.assign(p,{x:data.x,y:data.y,tx:data.x,ty:data.y,onBoat:data.onBoat,moving:false});
      if(data.id===myId){view.faceVoyage(p.onBoat,window.nearestBerth(data.boat.x,data.boat.y));boatPending=false;target=null;clearMovement();lastPosition={x:p.x,y:p.y};updateYardUI(p,performance.now());toast(!p.onBoat?'Bạn đã lên bờ.':boat.crew[0]===myId?'Bạn cầm lái. Ra khơi rồi ghé sát bến để đậu.':'Đã lên du thuyền. Ngồi ngắm biển nhé.');}
      updatePeople();
    });
    socket.on('boat-error',code=>{boatPending=false;toast({far:'Tới sát thuyền ở bến hơn nhé.'}[code]||'Đợi hoàn thành động tác nhé.');});
    socket.on('sofa-changed',data=>{
      const p=players.get(data.id);if(!p)return;Object.assign(p,{x:data.x,y:data.y,tx:data.x,ty:data.y,action:data.action,sofaSeatId:data.sofaSeatId,ritual:null,moving:false});
      if(data.id===myId){sofaPending=false;if(data.sofaSeatId){target=null;clearMovement();}localBowUntil=performance.now()+500;lastPosition={x:p.x,y:p.y};}
      updatePeople();
    });
    socket.on('sofa-error',code=>{sofaPending=false;toast({occupied:'Chỗ này đã có người ngồi. Bạn chọn đệm bên cạnh nhé.',far:'Tới phía trước ghế để ngồi nhé.',busy:'Đợi hoàn thành động tác rồi ngồi nhé.'}[code]||'Bạn chọn một chỗ trên sofa nhé.');});
    socket.on('state',state=>{let change=false;for(const p of state){const current=players.get(p.id);if(!current)continue;const oldAction=current.action;current.tx=p.x;current.ty=p.y;if(p.id!==myId){current.action=p.action;current.moving=Math.hypot(current.x-p.x,current.y-p.y)>1;}else if(performance.now()>=localBowUntil&&current.action==='bow'&&p.action==='stand')current.action='stand';if(oldAction!==current.action)change=true;}if(change)updatePeople();});
    socket.on('incense-purchased',data=>{
      const p=players.get(data.id);if(!p)return;p.blessings=data.blessings;p.incenseSticks=data.incenseSticks;
      if(data.id===myId){purchasePending=null;updateYardUI(p,performance.now());updateIncenseUI(p);const message=`Đã mua ${data.sticks} cây nhang · −${data.cost} phước. Bạn còn ${data.incenseSticks} cây.`;$('shop-message').textContent=message;toast(message);}
    });
    socket.on('incense-shop-error',code=>{purchasePending=null;const message={invalid:'Gói nhang chưa hợp lệ. Bạn chọn lại nhé.',busy:'Hoàn thành động tác rồi mua nhang nhé.',far:'Lại gần phía trước xe Bán nhang của Jerry nhé.',blessings:'Chưa đủ phước. Quét thêm lá rồi ghé Jerry nhé.'}[code]||'Chưa thể mua nhang.';$('shop-message').textContent=message;updateIncenseUI(players.get(myId));toast(message);});
    socket.on('incense-added',i=>{items.set(i.id,{...i,end:performance.now()+i.ttl});const p=players.get(i.owner);if(p){p.incenseSticks=i.remainingSticks;p.ritual={kind:'incense',start:performance.now(),fromSit:p.action==='sit'};p.action='bow';if(i.owner===myId){incensePending=false;localBowUntil=performance.now()+1500;target=null;clearMovement();updateIncenseUI(p);}sound.bell(Math.hypot((players.get(myId)?.x||500)-URN.x,(players.get(myId)?.y??URN.y)-URN.y));}updatePeople();toast(i.owner===myId?'Một nén hương, một chút lòng thành.':'Một nén hương vừa được thắp.');});
    socket.on('incense-removed',i=>{items.delete(i.id);updatePeople();});
    socket.on('broom-changed',data=>{
      const p=players.get(data.id);if(!p)return;p.hasBroom=data.hasBroom;
      if(data.id===myId){updateYardUI(p,performance.now());toast(p.hasBroom?'Đã lấy chổi. Tới gần đám lá rồi chạm Quét lá.':'Đã trả chổi lên giá.');}
    });
    socket.on('swept',data=>{
      const p=players.get(data.id),now=performance.now();if(!p)return;
      p.blessings=data.blessings;p.sweepStart=now/1000;
      leafPatches.set(data.patch.id,{...data.patch,readyAt:now+data.patch.readyIn});view.yardCare.setPatches([...leafPatches.values()]);
      if(data.id===myId){target=null;clearMovement();localBowUntil=now+SWEEP_DURATION;updateYardUI(p,now);$('blessing-score').animate([{transform:'scale(1.22)',color:'#b09344'},{transform:'scale(1)',color:'#7c7845'}],{duration:500});toast('Sân sạch thêm một chút · +1 điểm phước lành');}
    });
    socket.on('sweep-error',code=>toast({rack:'Tới gần một giá chổi để lấy hoặc trả chổi nhé.',broom:'Bạn cần lấy chổi ở giá trước nhé.',busy:'Đợi hoàn thành động tác rồi quét tiếp nhé.',empty:'Chỗ này đã sạch lá rồi.',far:'Tới gần đám lá hơn để quét nhé.'}[code]||'Chưa thể quét lá.'));
    socket.on('broom-swing',data=>{
      const p=players.get(data.id),now=performance.now();if(!p)return;
      p.hitStart=now/1000;p.hitHeading=data.heading;
      if(data.id===myId){lastHit=now;localBowUntil=now+HIT_DURATION;target=null;clearMovement();updateYardUI(p,now);}
    });
    socket.on('broom-hit',data=>{
      const p=players.get(data.id),other=players.get(data.targetId),now=performance.now();if(!p)return;
      p.blessings=data.blessings;
      if(other){
        other.struckStart=now/1000;other.struckKind='broom';other.shockStart=null;other.fallHeading=data.heading;other.knockdown=(data.knockdown||0)/1000;
        // A knocked-down visitor drops whatever they were doing, including their own swing.
        if(data.knockdown){other.hitStart=null;other.sweepStart=null;other.action='stand';other.ritual=null;other.moving=false;}
      }
      if(data.targetId===myId&&data.knockdown){localBowUntil=Math.max(localBowUntil,now+data.knockdown);target=null;clearMovement();incensePending=false;}
      if(data.id===myId){updateYardUI(p,now);toast(other?`Chổi trúng ${other.name}${data.knockdown?' · Té lăn quay':''} · −1 phước lành`:'Vung chổi hụt · Không mất phước lành');}
      else if(data.targetId===myId)toast(data.knockdown?`${p.name} quật chổi làm bạn té ngã · Nằm nghỉ chút rồi dậy nhé`:`${p.name} vừa đánh chổi · Người đánh mất 1 phước lành`);
      if(other&&data.knockdown)updatePeople();
    });
    socket.on('hit-error',code=>toast({broom:'Bạn cần cầm chổi trước.',busy:'Đợi hoàn thành động tác nhé.',cooldown:'Chờ một chút trước khi vung tiếp.',direction:'Hãy quay về hướng muốn vung chổi.'}[code]||'Chưa thể vung chổi.'));
    socket.on('stungun-changed',data=>{
      const p=players.get(data.id);if(!p)return;p.hasStunGun=data.hasStunGun;
      if(data.id===myId){updateYardUI(p,performance.now());toast(p.hasStunGun?'Đã cầm cây chích điện. Lại gần ai đó rồi bấm Chích.':'Đã cất cây chích điện.');}
    });
    socket.on('zap-hit',data=>{
      const p=players.get(data.id),other=players.get(data.targetId),now=performance.now();if(!p)return;
      p.blessings=data.blessings;p.zapStart=now/1000;p.zapHeading=data.heading;
      if(data.id===myId){lastZap=now;updateYardUI(p,now);}
      if(other){
        other.struckStart=now/1000;other.struckKind='zap';other.fallHeading=data.heading;other.knockdown=(data.knockdown||0)/1000;other.shockStart=now/1000;other.shockDuration=data.shock/1000;
        // A zapped visitor drops whatever they were doing, including their own swing or zap.
        if(data.knockdown){other.hitStart=null;other.zapStart=null;other.sweepStart=null;other.action='stand';other.ritual=null;other.moving=false;}
      }
      if(data.targetId===myId&&data.knockdown){localBowUntil=Math.max(localBowUntil,now+data.knockdown);target=null;clearMovement();incensePending=false;}
      if(data.id===myId)toast(other?`Chích điện trúng ${other.name} · −2 phước lành`:'Chích hụt');
      else if(data.targetId===myId)toast(`${p.name} chích điện bạn · Giật mình nằm 2 giây rồi dậy nhé`);
      if(other&&data.knockdown)updatePeople();
    });
    socket.on('zap-error',code=>toast({gun:'Bạn cần cầm cây chích điện trước.',busy:'Đợi hoàn thành động tác nhé.',cooldown:'Chờ một chút trước khi chích tiếp.',far:'Lại gần người cần chích hơn nhé.',down:'Người này đang nằm, chưa chích được.'}[code]||'Chưa thể chích điện.'));
    socket.on('incense-error',code=>{incensePending=false;toast({far:'Lại gần lư hương trong chính điện nhé.',busy:'Hoàn thành động tác rồi cắm nén tiếp theo nhé.',limit:'Bạn đang có 3 nén hương. Hãy đợi hương tàn.',full:'Lư hương đã đầy. Hãy đợi một chút nhé.','no-incense':'Bạn hết nhang rồi. Quét lá tích phước và mua nhang ở xe của Jerry nhé.'}[code]||'Chưa thể thắp nhang.');});
    socket.on('disconnect',reason=>{photos.finish();sound.setInGame(false);sound.setEnabled(false);incensePending=false;sofaPending=false;purchasePending=null;$('incense-shop-dialog').close();clearMovement();target=null;if(active){active=false;$('connection-dialog').showModal();}if(joining){leaveFullscreen();setJoining(false);$('join-error').textContent='Kết nối bị gián đoạn. Bạn thử vào lại nhé.';}});
    socket.on('connect_error',()=>{if(joining){leaveFullscreen();setJoining(false);$('join-error').textContent='Chưa kết nối được với sân chùa. Bạn thử lại nhé.';}});
  }
  function join(){
    if(joining||!view?.ready)return;
    const name=$('name').value.trim();if(!name){$('name').focus();$('join-error').textContent='Bạn cho mình biết tên trước nhé.';return;}
    if(typeof io==='undefined'){$('join-error').textContent='Chưa tải được kết nối. Bạn tải lại trang nhé.';return;}
    const characterCode=window.AvatarConfig.characterCode($('character-code').value);
    if(characterCode&&!window.AvatarConfig.specialCharacter(characterCode)){$('entry-dialog').close();validCharacterCode();return;}
    pendingJoin={name,character:customizer.gender==='female'?1:0,color:customizer.value.colors.shirt,avatar:customizer.value,characterCode,password:$('password').value};setJoining(true);$('join-error').textContent='';
    sound.start(!muted).catch(()=>{});connect();
    if(socket.connected)socket.emit('join',pendingJoin);else socket.connect();
    joinTimer=setTimeout(()=>{if(!joining)return;leaveFullscreen();setJoining(false);socket.disconnect();$('join-error').textContent='Kết nối hơi lâu. Bạn thử vào lại nhé.';if($('connection-dialog').open){$('connection-dialog').close();showHome();}},12000);
  }
  // Phones play in landscape. Android can lock it (needs fullscreen + a user tap); iOS cannot, so #rotate-prompt asks.
  // Portrait play is blocked for players; this key exists only so e2e specs can drive portrait viewports.
  let portraitOverride=false;
  try{portraitOverride=!!localStorage.getItem('temple-e2e-portrait');}catch{}
  if(portraitOverride)document.documentElement.classList.add('portrait-ok');
  async function goLandscape(){
    if(!matchMedia('(pointer:coarse) and (max-device-width:600px), (pointer:coarse) and (max-device-height:600px)').matches||portraitOverride)return;
    try{
      if(!document.fullscreenElement)await document.documentElement.requestFullscreen?.({navigationUI:'hide'});
      if(active||joining)await screen.orientation?.lock?.('landscape');
    }catch{} // The rotation prompt remains available when the API is unavailable.
  }
  function leaveFullscreen(){try{screen.orientation?.unlock?.();}catch{}if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}
  $('join-form').onsubmit=e=>{e.preventDefault();join();if(joining)goLandscape();};
  function showHome(){photos.finish();resetInput();leaveFullscreen();sound.setInGame(false);active=false;$('incense-shop-dialog').close();myId=null;players.clear();items.clear();clearMovement();target=null;document.body.classList.remove('playing','people-open','settings-open');$('people-toggle').setAttribute('aria-expanded','false');$('settings-toggle').setAttribute('aria-expanded','false');previewHost.prepend(gameCanvas);view?.setActive(false);$('game').hidden=true;$('welcome').hidden=false;$('welcome-footer').hidden=false;$('connection-dialog').close();setJoining(false);if(socket)socket.disconnect();sound.setEnabled(false);status();}
  $('leave').onclick=()=>{resetChat();showHome();};$('back-home').onclick=()=>{resetChat();showHome();};$('rejoin').onclick=()=>{if(joining)return;join();if(joining)goLandscape();};
  $('help').onclick=()=>{document.body.classList.remove('settings-open');$('settings-toggle').setAttribute('aria-expanded','false');$('help-dialog').showModal();clearMovement();target=null;};document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
  function setCamera(mode){view?.setMode(mode);for(const key of ['overhead','panorama','follow'])$('camera-'+key).setAttribute('aria-pressed',String(mode===key));}
  $('camera-overhead').onclick=()=>setCamera('overhead');$('camera-panorama').onclick=()=>setCamera('panorama');$('camera-follow').onclick=()=>setCamera('follow');$('camera-in').onclick=()=>view?.zoomBy(.85);$('camera-out').onclick=()=>view?.zoomBy(1.18);$('camera-reset').onclick=()=>view?.resetCamera();
  $('people-toggle').onclick=()=>{const open=document.body.classList.toggle('people-open');$('people-toggle').setAttribute('aria-expanded',String(open));};
  $('settings-toggle').onclick=()=>{const open=!document.body.classList.contains('settings-open');if(open){setChat(false,false);clearMovement();target=null;}document.body.classList.toggle('settings-open',open);$('settings-toggle').setAttribute('aria-expanded',String(open));};
  function updateTimeUI(){
    const watching=[...players.values()].some(p=>window.WATCH_SEATS.some(s=>s.id===p.sofaSeatId));
    const night=watching||view?.cycle.mode==='night',sunset=!watching&&view?.cycle.mode==='sunset';
    $('time-of-day').disabled=$('sunset').disabled=watching;
    $('time-of-day').setAttribute('aria-pressed',String(night));
    $('time-of-day').textContent=watching?'☾ Pháo hoa':sunset?'☾ Sang đêm':night?'☾ Ban đêm':'☀︎ Ban ngày';
    $('sunset').setAttribute('aria-pressed',String(sunset));
    $('rain').setAttribute('aria-pressed',String(!!view?.cycle.raining));
    document.body.classList.toggle('night-scene',night);
  }
  function changeTime(mode){
    view.setTimeOfDay(mode);updateTimeUI();
    try{localStorage.setItem('temple-time-of-day',mode);}catch{}
  }
  updateTimeUI();
  $('time-of-day').onclick=()=>changeTime(view.cycle.mode==='night'?'day':'night');
  $('sunset').onclick=()=>changeTime(view.cycle.mode==='sunset'?'day':'sunset');
  $('rain').onclick=()=>{
    view.cycle.raining=!view.cycle.raining;updateTimeUI();
    try{localStorage.setItem('temple-rain',String(view.cycle.raining));}catch{}
  };
  const stick=$('joystick');
  function moveStick(e){
    if(joystickInput.pointer!==e.pointerId)return;
    const rect=joystickInput.bounds||stick.getBoundingClientRect(),radius=rect.width*.33;let dx=e.clientX-rect.left-rect.width/2,dy=e.clientY-rect.top-rect.height/2;
    const length=Math.hypot(dx,dy);if(length>radius){dx*=radius/length;dy*=radius/length;}
    joystickInput.x=Math.abs(dx/radius)<.12?0:dx/radius;joystickInput.y=Math.abs(dy/radius)<.12?0:dy/radius;stick.style.setProperty('--jx',dx+'px');stick.style.setProperty('--jy',dy+'px');
  }
  stick.addEventListener('pointerdown',e=>{if(!active||joystickInput.pointer!==null)return;e.preventDefault();joystickInput.pointer=e.pointerId;joystickInput.bounds=stick.getBoundingClientRect();stick.setPointerCapture(e.pointerId);target=null;moveStick(e);});
  stick.addEventListener('pointermove',moveStick);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,e=>{if(joystickInput.pointer===e.pointerId)clearMovement(type!=='pointerup');});
  function updatePeople(){
    updateTimeUI();
    $('online-count').textContent=`${players.size}/6`;$('people-badge').textContent=`${players.size}/6`;$('incense-count').innerHTML=`${items.size} <small>/ 12 nén</small>`;presence(players.size);
    const list=$('players');list.replaceChildren();for(const p of players.values()){const li=document.createElement('li'),c=document.createElement('canvas'),info=document.createElement('div'),name=document.createElement('strong'),state=document.createElement('small');c.width=60;c.height=72;drawPortrait(c,window.AvatarConfig.normalize(p.avatar,p.character,p.color));info.className='player-info';name.textContent=p.name;state.textContent=p.action==='sit'?(p.sofaSeatId?'Đang ngồi sofa':'Đang ngồi thiền'):p.action==='bow'?(p.ritual?.kind==='incense'?'Đang thắp nhang':'Đang cúi lạy'):'Đang thong thả';info.append(name,state);li.append(c,info);if(p.id===myId){const you=document.createElement('span');you.className='you';you.textContent='bạn';li.append(you);}list.append(li);}
  }
  function availableSofaSeats(){return window.SOFA_SEATS.filter(s=>![...players.values()].some(p=>p.sofaSeatId===s.id));}
  function nearbySofaSeat(me){return availableSofaSeats().filter(s=>Math.hypot(me.x-s.approachX,me.y-s.approachY)<=window.SOFA_REACH&&window.canWalkBetween(me.x,me.y,s.approachX,s.approachY)).sort((a,b)=>Math.hypot(me.x-a.approachX,me.y-a.approachY)-Math.hypot(me.x-b.approachX,me.y-b.approachY))[0];}
  function requestSofa(seatId){if(!active||sofaPending||performance.now()<localBowUntil)return;sofaPending=true;sendMove(true);socket.emit('sit-sofa',{seatId});}
  function exitSofaLocally(me){const seat=window.SOFA_SEATS.find(s=>s.id===me.sofaSeatId);if(!seat)return;me.x=seat.approachX;me.y=seat.approachY;me.sofaSeatId=null;}
  function refreshActions(me,now){
    const locked=now<localBowUntil||sofaPending||!!me.onBoat;
    $('sit').disabled=locked;
    $('bow').disabled=locked||!!me.sofaSeatId;
    const seat=nearbySofaSeat(me);
    const label=me.action==='sit'?'Đứng dậy':seat?.watching?'Ngắm pháo hoa':seat?'Ngồi sofa':'Ngồi thiền';
    if($('sit-label').textContent!==label)$('sit-label').textContent=label;
    $('sit').setAttribute('aria-pressed',String(me.action==='sit'));
  }
  function action(type){const me=players.get(myId);if(!active||!me||me.onBoat||sofaPending||performance.now()<localBowUntil)return;if(type==='bow'&&me.sofaSeatId){toast('Đứng dậy khỏi sofa để cúi lạy nhé.');return;}target=null;clearMovement();if(type==='sit')type=me.action==='sit'?'stand':'sit';if(type==='sit'){const seat=nearbySofaSeat(me);if(seat){requestSofa(seat.id);return;}}const fromSit=me.action==='sit';if(type==='stand')exitSofaLocally(me);me.action=type;if(type==='bow'){me.ritual={kind:'bow',start:performance.now(),fromSit};localBowUntil=performance.now()+1500;}else{me.ritual=null;if(fromSit&&type==='stand')localBowUntil=performance.now()+500;}socket.emit('action',type);updatePeople();refreshActions(me,performance.now());}
  const nearFlag=me=>Math.hypot(me.x-window.FLAGPOLE.x,me.y-window.FLAGPOLE.y)<=window.FLAGPOLE.reach;
  // Sending the position first lets the server judge the same spot.
  $('salute').onclick=()=>{const me=players.get(myId);if(!active||!me)return;const attention=me.action==='salute';if(!attention&&(!nearFlag(me)||me.action!=='stand'||performance.now()<localBowUntil))return;target=null;clearMovement();sendMove(true);me.action=attention?'stand':'salute';socket.emit('action',me.action);updatePeople();updateYardUI(me,performance.now());};
  $('sit').onclick=()=>action('sit');$('bow').onclick=()=>action('bow');
  function plant(){if(!active||incensePending)return;const me=players.get(myId);if(!me)return;if(!(me.incenseSticks>0)){toast('Bạn chưa có nhang. Quét lá tích phước rồi mua ở xe Bán nhang của Jerry nhé.');return;}if(Math.hypot(me.x-URN.x,me.y-URN.y)>80){toast('Lại gần lư hương trong chính điện nhé.');return;}if(performance.now()<localBowUntil)return;if([...items.values()].filter(i=>i.owner===myId).length>=3){toast('Bạn đang có 3 nén hương. Hãy đợi hương tàn.');return;}incensePending=true;$('incense').disabled=true;sendMove(true);socket.emit('plant-incense');}
  $('incense').onclick=plant;
  function updateYardUI(me,now){
    if(!me)return;
    const rack=nearestRack(me),patch=nearestLeaves(me,leafPatches.values(),now),busy=now<localBowUntil||me.action!=='stand',shop=canVisitShop(me);
    updateIncenseUI(me);$('open-incense-shop').hidden=!shop;$('open-incense-shop').disabled=!shop||busy;
    const score=String(me.blessings||0);if($('blessing-score').textContent!==score)$('blessing-score').textContent=score;
    const sweeping=me.sweepStart&&now-me.sweepStart*1000<SWEEP_DURATION,canSweep=!!me.hasBroom&&!!patch;
    $('broom-label').textContent=me.hasBroom?'Trả chổi':'Lấy chổi';$('broom-pickup').setAttribute('aria-pressed',String(!!me.hasBroom));$('broom-pickup').hidden=!rack;$('broom-pickup').disabled=!rack||busy;
    $('sweep-leaves').hidden=!canSweep&&!sweeping;$('sweep-leaves').disabled=!canSweep||busy;$('sweep-label').textContent=sweeping?'Đang quét…':'Quét lá';
    $('broom-hit').hidden=!me.hasBroom||!!me.onBoat;$('broom-hit').disabled=!me.hasBroom||busy||now-lastHit<HIT_COOLDOWN;
    $('hit-label').textContent='Var nhau';
    const zapTarget=me.hasStunGun&&!busy?nearestZapTarget(me,now):null;
    $('stungun-toggle').setAttribute('aria-pressed',String(!!me.hasStunGun));$('stungun-toggle').setAttribute('aria-label',me.hasStunGun?'Cất chích điện':'Chích điện');$('stungun-label').textContent=me.hasStunGun?'Cất chích điện':'Chích điện';$('stungun-toggle').disabled=busy;
    $('zap-hit').hidden=!zapTarget;$('zap-hit').disabled=!zapTarget||now-lastZap<ZAP_COOLDOWN;
    const attention=me.action==='salute',showSalute=!me.onBoat&&(attention||nearFlag(me));
    $('salute').hidden=!showSalute;$('salute').disabled=!attention&&(busy||me.action!=='stand');$('salute').textContent=attention?'Nghỉ':'Nghiêm';$('salute').setAttribute('aria-pressed',String(attention));
    const hull=boatSpot(),captain=boat.crew[0]===myId,spot=me.onBoat?hull:me;
    const berth=window.BERTHS[window.nearestBerth(hull.x,hull.y)],atBerth=Math.hypot(hull.x-berth.x,hull.y-berth.y)<=window.DOCK_RANGE;
    const showBoat=!!me.onBoat||Math.hypot(spot.x-hull.x,spot.y-hull.y)<=window.BOARD_RANGE;
    $('boat-toggle').hidden=!showBoat;$('boat-toggle').disabled=busy||boatPending||!!me.onBoat&&!atBerth;
    $('boat-toggle').textContent=!me.onBoat?'Lên thuyền':atBerth?'Lên bờ':captain?'Lái tới bến':'Chờ cập bến';
    document.querySelector('.yard-tools').hidden=!!me.sofaSeatId||!showBoat&&!showSalute&&!shop&&!rack&&!canSweep&&!sweeping&&!me.hasBroom&&!zapTarget;
    $('broom-hint').textContent=showSalute?(attention?'Đang chào cờ · Bấm Nghỉ hoặc bước đi':'Bấm Nghiêm để chào cờ'):showBoat?`${boat.crew.length}/${window.BOAT_SEATS.length} chỗ · ${!me.onBoat?'Bấm Lên thuyền (B)':captain?'Bạn cầm lái · Vào gần khung sáng rồi bấm B':'Lên bờ khi thuyền cập bến'}`:shop?'Jerry bán nhang · Dùng phước quét lá để mua':sweeping?'Dọn sân thêm sạch':me.hasStunGun?'Lại gần ai đó để hiện nút Chích · Trúng người mất 2 phước':me.hasBroom?'G / Var nhau: vung chổi phía trước · Trúng người mới mất 1 phước':canSweep?'Chạm để quét · +1 phước lành':'Chạm để lấy chổi trên giá';
    if(me.hitStart&&now-me.hitStart*1000<HIT_DURATION)$('location-hint').textContent='Đang vung chổi về phía trước…';
    if(me.knockdown&&now/1000-me.struckStart<me.knockdown)$('location-hint').textContent='Bị chổi quật té ngã… đang lồm cồm bò dậy';
    if(sweeping)$('location-hint').textContent='Đang quét lá…';
  }
  // Nearest visitor within arm's reach who is not already lying on the ground.
  function nearestZapTarget(me,now){
    let best=null,distance=ZAP_RANGE;
    for(const other of players.values()){
      if(other.id===me.id)continue;
      if(other.knockdown&&now/1000-other.struckStart<other.knockdown+KNOCKDOWN_GRACE/1000)continue;
      const d=Math.hypot(other.x-me.x,other.y-me.y);if(d<=distance){best=other;distance=d;}
    }
    return best;
  }
  function toggleStunGun(){const me=players.get(myId);if(!active||!me||performance.now()<localBowUntil||me.action!=='stand')return;sendMove(true);socket.emit('stungun',{take:!me.hasStunGun});}
  function zap(){const me=players.get(myId),now=performance.now();if(!active||!me||!me.hasStunGun||me.action!=='stand'||now<localBowUntil||now-lastZap<ZAP_COOLDOWN)return;const other=nearestZapTarget(me,now);if(!other){toast('Lại gần người cần chích hơn nhé.');return;}target=null;clearMovement();sendMove(true);socket.emit('zap',{targetId:other.id});}
  $('stungun-toggle').onclick=toggleStunGun;$('zap-hit').onclick=zap;
  function takeBroom(){const me=players.get(myId);if(!active||!me||performance.now()<localBowUntil)return;const rack=nearestRack(me);if(!rack){toast('Tới giá chổi gần cổng hoặc bên vườn để lấy chổi nhé.');return;}sendMove(true);socket.emit('broom',{rackId:rack.id,take:!me.hasBroom});}
  function sweepLeaves(){const me=players.get(myId);if(!active||!me||performance.now()<localBowUntil)return;if(!me.hasBroom){toast('Tới giá chổi để lấy chổi trước nhé.');return;}const patch=nearestLeaves(me,leafPatches.values(),performance.now());if(!patch){toast('Tới gần đám lá dưới cây để quét nhé.');return;}target=null;clearMovement();sendMove(true);socket.emit('sweep',{patchId:patch.id});}
  function hitBroom(){const me=players.get(myId),now=performance.now();if(!active||!me||!me.hasBroom||me.action!=='stand'||now<localBowUntil||now-lastHit<HIT_COOLDOWN)return;const model=view.models.get(myId);if(!model)return;const heading=model.yaw??model.root.rotation.y;target=null;clearMovement();sendMove(true);socket.emit('broom-hit',{heading});}
  // The yacht is wherever its captain is; empty, it rests where the server left it.
  function boatSpot(){return players.get(boat.crew[0])||boat;}
  function toggleBoat(){const me=players.get(myId);if(!active||!me||boatPending||performance.now()<localBowUntil||me.action!=='stand')return;boatPending=true;target=null;clearMovement();sendMove(true);socket.emit('boat',{board:!me.onBoat});}
  $('boat-toggle').onclick=toggleBoat;
  $('broom-hit').onclick=hitBroom;
  $('broom-pickup').onclick=takeBroom;$('sweep-leaves').onclick=sweepLeaves;
  const movementKeys=['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'];
  document.addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea')||document.querySelector('dialog[open]'))return;
    const key=e.key.toLowerCase();
    if(active&&photos.active){
      if(e.repeat)return;
      if(key==='escape'||key==='p')photos.finish();
      else if(key===' '||key==='enter')photos.shoot();
      else return;
      e.preventDefault();return;
    }
    if(active&&key==='p'&&!e.repeat&&!e.metaKey&&!e.ctrlKey){e.preventDefault();photos.start(myId);return;}
    if(key==='m'&&!e.repeat){e.preventDefault();toggleSound();return;}
    if(!active)return;
    if(movementKeys.includes(key)){e.preventDefault();keys.add(key);target=null;}
    if(e.repeat)return;
    if(key==='escape'&&document.body.classList.contains('settings-open'))$('settings-toggle').click();
    if(key==='v'){e.preventDefault();const modes=['overhead','panorama','follow'];setCamera(modes[(modes.indexOf(view.mode)+1)%modes.length]);}if(key==='r'){e.preventDefault();view.resetCamera();}
    if(key==='e'){e.preventDefault();action('sit');}if(key===' '&&!e.target.closest('button')){e.preventDefault();action('bow');}if(key==='f'){e.preventDefault();plant();}
    if(key==='g'){e.preventDefault();hitBroom();}
    if(key==='b'){e.preventDefault();toggleBoat();}
  });
  document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  const pointers=new Map();let gesture=null,pinchDistance=0;
  gameCanvas.addEventListener('pointerdown',e=>{
    if(!active||pointers.size>=2)return;
    if(document.body.classList.contains('settings-open')){$('settings-toggle').click();return;}
    if(!$('chat-panel').hidden){setChat(false);return;}
    gameCanvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});gesture={x:e.clientX,y:e.clientY,moved:false};if(pointers.size===2){const[a,b]=[...pointers.values()];pinchDistance=Math.hypot(a.x-b.x,a.y-b.y);gesture.moved=true;}});
  gameCanvas.addEventListener('pointermove',e=>{const previous=pointers.get(e.pointerId);if(!active||!previous)return;const dx=e.clientX-previous.x,dy=e.clientY-previous.y;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const[a,b]=[...pointers.values()],distance=Math.hypot(a.x-b.x,a.y-b.y);if(distance>1&&pinchDistance>1)view.zoomBy(pinchDistance/distance);pinchDistance=distance;gesture.moved=true;}else if(gesture&&(gesture.moved||Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>6)){gesture.moved=true;view.orbit(dx,dy);}});
  for(const type of ['pointercancel','lostpointercapture'])gameCanvas.addEventListener(type,e=>{
    if(pointers.delete(e.pointerId)){gesture=null;pinchDistance=0;}
  });
  gameCanvas.addEventListener('pointerup',e=>{pointers.delete(e.pointerId);const tap=gesture&&!gesture.moved&&!pointers.size;gesture=null;if(tap&&joystickInput.pointer===null){if(photos.active)photos.shoot();else walkTo(e.clientX,e.clientY);}});
  gameCanvas.addEventListener('wheel',e=>{if(!active)return;e.preventDefault();view.zoomBy(Math.exp(e.deltaY*.001));},{passive:false});
  gameCanvas.addEventListener('contextmenu',e=>e.preventDefault());
  // Keep native page gestures out of the game; dialogs retain scrolling and inputs.
  const inGameSurface=e=>active&&!e.target?.closest?.('dialog[open],input,textarea,select');
  for(const type of ['contextmenu','selectstart','dblclick'])document.addEventListener(type,e=>{if(inGameSurface(e))e.preventDefault();},{capture:true});
  // A browser can suppress the second finger's click while the first holds the stick.
  // Track each finger separately. Leave forms, scrollable panels and keyboard clicks native.
  const presses=new Map();
  for(const button of document.querySelectorAll('#game button,.topbar button')){
    if(button.closest('form,dialog'))continue;
    button.addEventListener('touchstart',e=>{
      if(!active||button.disabled)return;
      // Own the tap from the start. A multi-touch release may be non-cancelable.
      if(e.cancelable)e.preventDefault();
      for(const t of e.changedTouches)presses.set(t.identifier,{button,x:t.clientX,y:t.clientY});
    },{passive:false});
  }
  document.addEventListener('touchmove',e=>{
    for(const t of e.changedTouches){
      const p=presses.get(t.identifier);
      if(p&&Math.hypot(t.clientX-p.x,t.clientY-p.y)>16)presses.delete(t.identifier);
    }
  },{passive:true});
  document.addEventListener('touchend',e=>{
    for(const t of e.changedTouches){
      const p=presses.get(t.identifier);presses.delete(t.identifier);
      if(!p||!active)continue;
      if(e.cancelable)e.preventDefault();
      if(!p.button.disabled&&p.button.contains(document.elementFromPoint(t.clientX,t.clientY)))p.button.click();
    }
  },{passive:false});
  document.addEventListener('touchcancel',e=>{
    for(const t of e.changedTouches)presses.delete(t.identifier);
  },{passive:true});
  function resetInput(){
    clearMovement();target=null;presses.clear();pointers.clear();gesture=null;pinchDistance=0;
  }
  window.addEventListener('blur',resetInput);
  window.addEventListener('resize',resetInput);
  document.addEventListener('visibilitychange',()=>{resetInput();lastFrame=performance.now();});
  for(const type of ['gesturestart','gesturechange'])document.addEventListener(type,e=>{if(inGameSurface(e))e.preventDefault();},{passive:false});
  function walkTo(clientX,clientY){
    if(!active||performance.now()<localBowUntil)return;
    if(players.get(myId)?.onBoat){toast(boat.crew[0]!==myId?'Bạn đang là khách trên thuyền.':view.mobile?'Kéo cần điều khiển để lái thuyền.':'Dùng WASD hoặc phím mũi tên để lái thuyền.');return;}
    const hit=view.pick(clientX,clientY);if(!hit)return;
    if(hit.incenseShop){goToIncenseShop();return;}
    let {x,y}=hit,sofaSeat=null;
    if(hit.sofaSeatId){const requested=window.SOFA_SEATS.find(s=>s.id===hit.sofaSeatId);sofaSeat=availableSofaSeats().filter(s=>s.sofaId===requested.sofaId).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];if(!sofaSeat){toast('Ghế này đã đủ chỗ. Bạn chọn hàng ghế khác nhé.');return;}x=sofaSeat.approachX;y=sofaSeat.approachY;}
    const lotus=window.lotusAt(x,y);if(lotus){x=lotus.x;y=lotus.y;}
    if(Math.hypot(x-URN.x,y-URN.y)<38){x=URN.x;y=URN.y+53;}
    if(!validPosition(x,y)){toast(window.onCoast(x,y)?'Bạn đi trên bãi cát để ngắm biển nhé.':'Đi trên sân và qua cầu để sang bờ suối nhé.');return;}
    const me=players.get(myId),exit=window.SOFA_SEATS.find(s=>s.id===me.sofaSeatId);const route=findRoute(exit?.approachX??me.x,exit?.approachY??me.y,x,y);if(!route){toast('Chỗ đó hơi xa lối đi. Bạn thử chạm gần hơn nhé.');return;}target={x,y,route,meditate:!!lotus,sofaSeatId:sofaSeat?.id};clearMovement();$('canvas').focus({preventScroll:true});
  }
  // A small navigation grid routes touches around the pond, stream and incense burner.
  function findRoute(sx,sy,ex,ey){
    return findWalkingRoute(sx,sy,ex,ey,validPosition,window.WALK_BOUNDS);
  }
  function sendMove(force=false){const me=players.get(myId);if(!active||!me)return;const now=performance.now();if(!force&&now-lastSent<50)return;if(lastPosition&&lastPosition.x===me.x&&lastPosition.y===me.y)return;socket.emit('move',{x:me.x,y:me.y});lastPosition={x:me.x,y:me.y};lastSent=now;}
  function frame(now){
    const dt=Math.min((now-lastFrame)/1000,.045),t=now/1000;lastFrame=now;
    if(active){
      const me=players.get(myId);
      if(me){
        const wantsMove=keys.size>0||Math.hypot(joystickInput.x,joystickInput.y)>.1||!!target;
        if(me.action==='sit'&&wantsMove&&now>=localBowUntil){exitSofaLocally(me);me.action='stand';me.ritual=null;velocity.x=0;velocity.y=0;localBowUntil=now+500;socket.emit('action','stand');updatePeople();}
        if(me.action==='salute'&&wantsMove){me.action='stand';socket.emit('action','stand');updatePeople();}
        let dx=0,dy=0;
        if(now>=localBowUntil){
          if(keys.has('w')||keys.has('arrowup'))dy--;if(keys.has('s')||keys.has('arrowdown'))dy++;if(keys.has('a')||keys.has('arrowleft'))dx--;if(keys.has('d')||keys.has('arrowright'))dx++;
          dx+=joystickInput.x;dy+=joystickInput.y;
          if(dx||dy){const direction=view.movement(dx,dy);dx=direction.x;dy=direction.y;}
          if(target&&target.route.length){let point=target.route[0],distance=Math.hypot(point.x-me.x,point.y-me.y);while(distance<3&&target.route.length>1){target.route.shift();point=target.route[0];distance=Math.hypot(point.x-me.x,point.y-me.y);}dx=distance>.001?(point.x-me.x)/distance:0;dy=distance>.001?(point.y-me.y)/distance:0;}
        }
        const length=Math.hypot(dx,dy),speed=(me.onBoat?window.BOAT_SPEED:view.mode==='overhead'?100:180)*Math.min(1,length);
        velocity.x=easeVelocity(velocity.x,length?dx/length*speed:0,dt);velocity.y=easeVelocity(velocity.y,length?dy/length*speed:0,dt);
        const passenger=me.onBoat&&boat.crew[0]!==myId;
        if(passenger){const hull=boatSpot();me.x=hull.x;me.y=hull.y;target=null;}
        if(now<localBowUntil||me.action!=='stand'||passenger){velocity.x=0;velocity.y=0;}
        dx=velocity.x*dt;dy=velocity.y*dt;
        const oldX=me.x,oldY=me.y;
        if(target?.route.length===1&&Math.hypot(target.x-me.x,target.y-me.y)<=Math.max(2,Math.hypot(dx,dy))){me.x=target.x;me.y=target.y;const meditate=target.meditate,sofaSeatId=target.sofaSeatId,incenseShop=target.incenseShop;target=null;velocity.x=0;velocity.y=0;if(meditate){sendMove(true);action('sit');}else if(sofaSeatId)requestSofa(sofaSeatId);else if(incenseShop)openIncenseShop();}
        else{const open=me.onBoat?window.sailable:validPosition;if(open(me.x+dx,me.y))me.x+=dx;else velocity.x=0;if(open(me.x,me.y+dy))me.y+=dy;
          else{
            // The golden bridge bends: walking straight into its rail slides along it.
            const along=window.bridgeAt((me.x-500)/10,(me.y-350)/10)&&[-1,1].find(side=>open(me.x+side*Math.abs(dy)*.7,me.y+dy*.7));
            if(along){me.x+=along*Math.abs(dy)*.7;me.y+=dy*.7;}else velocity.y=0;
          }}
        me.moving=!me.onBoat&&Math.hypot(me.x-oldX,me.y-oldY)>.003;if(me.x!==oldX)me.face=me.x>oldX?1:-1;
        if(me.action==='bow'&&now>=localBowUntil){me.action='stand';updatePeople();}
        if(!passenger)sendMove();
        for(const p of players.values())if(p.id!==myId){const dx=p.tx-p.x,dy=p.ty-p.y;p.moving=Math.hypot(dx,dy)>1;p.x+=dx*Math.min(1,dt*13);p.y+=dy*Math.min(1,dt*13);if(Math.abs(dx)>.1)p.face=dx>0?1:-1;}
        sound.update(t,me.x,me.y,view.yaw);
        if(now-uiTimer>150){
          uiTimer=now;
          const near=Math.hypot(me.x-URN.x,me.y-URN.y)<=80,ownIncense=[...items.values()].filter(i=>i.owner===myId).length;
          $('incense').dataset.near=String(near);$('incense').disabled=!(me.incenseSticks>0)||!near||!!me.sofaSeatId||incensePending||now<localBowUntil||ownIncense>=3||items.size>=12;
          refreshActions(me,now);
          $('incense').title=!(me.incenseSticks>0)?'Quét lá tích phước rồi mua nhang ở xe của Jerry':near?`Thắp một nén hương (F) · Còn ${me.incenseSticks} cây`:'Lại gần lư hương trong chính điện';
          const moveHint=view.mobile?'Kéo cần để di chuyển · Vuốt để nhìn quanh':'Kéo để xoay góc nhìn · WASD để đi · Chạm vào sân để bước đi';
          $('location-hint').textContent=now<localBowUntil?(me.action==='bow'?(me.ritual?.kind==='incense'?'Đang dâng hương…':'Đang cúi lạy…'):me.action==='sit'?'Đang ngồi xuống…':me.sweepStart&&now-me.sweepStart*1000<SWEEP_DURATION?'Đang quét lá…':me.hitStart&&now-me.hitStart*1000<HIT_DURATION?'Đang vung chổi…':'Đang đứng dậy…'):window.lotusAt(me.x,me.y)?(me.action==='sit'?'Thả lỏng trên lá sen · Lắng nghe mặt hồ':'Lá sen thiền · Bấm E hoặc Ngồi thiền'):near?(ownIncense>=3?'Bạn đã cắm 3 nén · Đợi hương tàn':!(me.incenseSticks>0)?'Chưa có nhang · Quét lá tích phước rồi ghé xe của Jerry':items.size>=12?'Lư hương đã đầy':incensePending?'Đang chuẩn bị dâng hương…':`Còn ${me.incenseSticks} cây nhang · F / Thắp nhang`):canVisitShop(me)?'Xe Bán nhang của Jerry · Bấm Mua nhang':moveHint;
          const watching=window.WATCH_SEATS.some(s=>s.id===me.sofaSeatId);
          $('location-hint').dataset.contextual=String(near||!!window.lotusAt(me.x,me.y)||watching||now<localBowUntil);
          if(watching)$('location-hint').textContent=view.mobile?'Vuốt trái/phải để nhìn quanh · Đứng dậy để rời ghế':'Kéo chuột trái/phải để nhìn quanh · Đứng dậy để rời ghế';
          if(me.onBoat)$('location-hint').textContent=passenger?'Ngồi ngắm biển · Lên bờ khi thuyền cập bến':view.mobile?'Kéo cần để lái · Tới gần khung sáng rồi bấm Lên bờ':'WASD để lái thuyền · Tới gần khung sáng rồi bấm B, thuyền tự đậu';
          updateYardUI(me,now);
        }
      }
      view?.render(t,[...players.values()],[...items.values()],myId,target);
    }else if(!joining&&!$('entry-dialog').open&&!$('welcome').hidden){view?.renderCreator(window.AvatarConfig.withCharacterCode(customizer.value,$('character-code').value));}
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.addEventListener('pagehide',()=>{clearInterval(statusTimer);socket?.disconnect();});
})();


