const {test,expect}=require('@playwright/test');
const {io}=require('socket.io-client');
const {createTemple}=require('../server');
const {inspectPlayer}=require('./helpers/incense');
const {FLAGPOLE,BERTHS,BRIDGE,bridgeX,URN,WATCH_SEATS}=require('../public/world');
const {INCENSE_SHOP}=require('../public/incense-shop');

test.use({viewport:{width:844,height:390},hasTouch:true,isMobile:true});

async function enter(page,url){
  await page.goto(url);
  await page.locator('#next-button').tap();
  await page.locator('#name').fill('An');
  await page.locator('#join-button').tap();
  await expect(page.locator('#game')).toBeVisible({timeout:15000});
  await inspectPlayer(page);
}

// Tap with a real touch sequence at the centre. Check the hit target, not only its bounds.
async function tap(page,selector){
  const el=page.locator(selector);
  await expect(el).toBeEnabled();
  await expect(el).toBeInViewport({ratio:1});
  expect(await el.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),selector).toBe(true);
  await el.tap({timeout:5000});
}

test('landscape touch controls, simultaneous joystick, camera, chat and settings',async({page})=>{
  test.setTimeout(105000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{
    configurable:true,value:{writeText:async value=>{window.copied=value;}}
  }));
  await page.goto('/');
  const press=selector=>tap(page,selector);
  for(const gender of ['female','male']){
    const selector='[data-gender='+gender+']';
    await press(selector);
    await expect(page.locator(selector)).toHaveAttribute('aria-pressed','true');
  }
  await press('#rotate-left');await expect(page.locator('#rotation-value')).toHaveText('315°');
  await press('#rotate-right');await expect(page.locator('#rotation-value')).toHaveText('0°');
  for(const action of ['walk','sit','bow','incense','idle']){
    const selector='[data-preview-action='+action+']';
    await press(selector);
    await expect(page.locator(selector)).toHaveAttribute('aria-pressed','true');
  }
  for(const tab of ['hair','skin','accessories','shoes','pants','shirt']){
    await page.locator('#tab-'+tab).tap();
    await expect(page.locator('#tab-'+tab)).toHaveAttribute('aria-selected','true');
  }
  for(const swatch of await page.locator('.color-presets button').all()){
    await swatch.tap();await expect(swatch).toHaveAttribute('aria-pressed','true');
  }
  for(const back of ['#entry-back','#edit-character']){
    await page.locator('#next-button').tap();await page.locator(back).tap();
    await expect(page.locator('#entry-dialog')).toBeHidden();
  }
  await enter(page,'/');
  const camera=()=>page.evaluate(()=>incenseQA.view.zoom);
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const center=async(selector,id)=>{
    const box=await page.locator(selector).boundingBox();
    return {x:box.x+box.width/2,y:box.y+box.height/2,id};
  };
  const stick=await center('#joystick',1),audio=await center('#sound',2);
  const muted=await page.locator('#sound').getAttribute('aria-pressed');
  const initial=await page.evaluate(()=>incenseQA.me.y);
  await touch('touchStart',stick);
  stick.y-=36;await touch('touchMove',stick);
  try{
    await expect.poll(()=>page.evaluate(()=>incenseQA.me.y)).toBeLessThan(initial-1);
    await touch('touchStart',stick,audio);
    await touch('touchEnd',audio);
    await expect(page.locator('#sound')).not.toHaveAttribute('aria-pressed',muted);
    const finger={x:380,y:185,id:3};await touch('touchStart',stick,finger);
    finger.x+=55;await touch('touchMove',stick,finger);
    await expect.poll(()=>page.evaluate(()=>Math.abs(incenseQA.view.yaw))).toBeGreaterThan(.1);
  }finally{await touch('touchEnd');await cdp.detach();}
  for(const state of [muted,String(muted!=='true'),muted]){
    await press('#sound');
    await expect(page.locator('#sound')).toHaveAttribute('aria-pressed',state);
  }
  await press('#sit');await expect(page.locator('#sit-label')).toHaveText('Đứng dậy');
  await press('#sit');await expect(page.locator('#sit-label')).toHaveText('Ngồi thiền');
  await press('#bow');await expect(page.locator('#sit')).toBeDisabled();await expect(page.locator('#sit')).toBeEnabled();
  await press('#settings-toggle');
  for(const mode of ['follow','panorama','overhead']){
    await press('#camera-'+mode);await expect(page.locator('#canvas')).toHaveAttribute('data-camera-mode',mode);
  }
  await press('#camera-in');expect(await camera()).toBeLessThan(1);
  await press('#camera-out');expect(await camera()).toBeGreaterThan(1);
  await press('#camera-reset');expect(await camera()).toBe(1);
  for(const mode of ['night','day']){
    await press('#time-of-day');await expect(page.locator('#canvas')).toHaveAttribute('data-time-of-day',mode);
  }
  await press('#share-link');await expect.poll(()=>page.evaluate(()=>window.copied)).toBe(page.url());
  await press('#settings-toggle');await press('#help');
  await page.locator('#help-dialog .dialog-close').tap();
  await press('#settings-toggle');await press('#help');await page.locator('#help-dialog .primary').tap();
  await press('#chat-toggle');await page.locator('#chat-input').fill('Bình an');
  await press('#chat-send');await expect(page.locator('.chat-message.mine').last()).toContainText('Bình an');
  await press('#chat-close');await expect(page.locator('#joystick')).toBeVisible();
  await press('#leave');await expect(page.locator('#welcome')).toBeVisible();
  expect(errors).toEqual([]);
});

test('landscape contextual actions use the server at each destination',async({page})=>{
  test.setTimeout(110000);
  // An isolated room lets the test seed location and balances without changing the public game.
  const room=createTemple(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await new Promise(resolve=>room.server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+room.server.address().port;
  const guest=io(url,{autoConnect:false,transports:['websocket']});
  const press=selector=>tap(page,selector);
  try{
    await enter(page,url);
    const me=room.players.get(await page.evaluate(()=>incenseQA.me.id));
    const place=async(x,y,extra={})=>{
      await expect(page.locator('#sit')).toBeEnabled();
      const data={x,y,...extra};
      Object.assign(me,data);
      await page.evaluate(data=>Object.assign(incenseQA.me,data),data);
    };
    await new Promise((resolve,reject)=>{
      guest.once('connect_error',reject);
      const timeout=setTimeout(()=>reject(new Error('Guest connection timed out')),5000);
      guest.once('join-error',code=>reject(new Error(code)));
      guest.once('connect',()=>guest.emit('join',{name:'Bạn',character:0}));
      guest.once('joined',()=>{clearTimeout(timeout);resolve();});guest.connect();
    });
    await press('#stungun-toggle');await press('#zap-hit');
    await expect.poll(()=>me.blessings).toBe(-2);
    await press('#stungun-toggle');await expect.poll(()=>me.hasStunGun).toBe(false);
    guest.disconnect();
    await place(380,605,{blessings:8});
    await press('#broom-pickup');await expect.poll(()=>me.hasBroom).toBe(true);
    await press('#broom-hit');await expect.poll(()=>me.lastHit).toBeGreaterThan(0);
    await expect(page.locator('#broom-pickup')).toBeEnabled();
    await place(301,615);await press('#sweep-leaves');await expect.poll(()=>me.blessings).toBe(9);
    await expect(page.locator('#sweep-leaves')).toBeDisabled();
    await place(380,605);await press('#broom-pickup');await expect.poll(()=>me.hasBroom).toBe(false);
    await place(INCENSE_SHOP.approachX,INCENSE_SHOP.approachY);
    await press('#open-incense-shop');
    for(const [id,total] of [['single',1],['triple',4],['bundle',10]]){
      await press('[data-incense-pack='+id+']');await expect.poll(()=>me.incenseSticks).toBe(total);
    }
    await press('[data-close="incense-shop-dialog"]');await press('#incense-guide');
    await press('[data-close="incense-shop-dialog"]');
    await place(URN.x,URN.y+53);await press('#incense');await expect.poll(()=>room.incense.size).toBe(1);
    await expect(page.locator('#incense-stock')).toHaveText('9');
    await place(WATCH_SEATS[1].approachX,WATCH_SEATS[1].approachY);
    await expect(page.locator('#sit-label')).toHaveText('Ngắm pháo hoa');
    await press('#sit');await expect.poll(()=>me.sofaSeatId).toBe(WATCH_SEATS[1].id);
    await expect(page.locator('#canvas')).toHaveAttribute('data-watching-fireworks','true');
    await press('#sit');await expect.poll(()=>me.sofaSeatId).toBeNull();
    await place(BERTHS[0].land.x,BERTHS[0].land.y);
    await press('#boat-toggle');await expect.poll(()=>me.onBoat).toBe(true);
    await expect(page.locator('#boat-toggle')).toHaveText('Lên bờ');
    await press('#boat-toggle');await expect.poll(()=>me.onBoat).toBe(false);
    await place(FLAGPOLE.x,FLAGPOLE.y-60);
    await press('#salute');await expect.poll(()=>me.action).toBe('salute');
    await press('#salute');await expect.poll(()=>me.action).toBe('stand');
    const middle=(BRIDGE.z0+BRIDGE.z1)/2;
    await place(500+bridgeX(middle)*10,350+middle*10);
    await expect.poll(()=>page.evaluate(()=>incenseQA.view.atBridge)).toBe(true);
    await press('#settings-toggle');await press('#camera-panorama');
    await expect.poll(()=>page.evaluate(()=>incenseQA.view.camera.position.x)).toBeLessThan(BRIDGE.x-20);
    await press('#camera-overhead');await press('#settings-toggle');
    room.io.sockets.sockets.get(me.id).disconnect();
    await press('#rejoin');await expect(page.locator('#connection-dialog')).toBeHidden();
    room.io.sockets.sockets.get([...room.players.keys()][0]).disconnect();
    await press('#back-home');await expect(page.locator('#welcome')).toBeVisible();
    expect(errors).toEqual([]);
  }finally{
    guest.disconnect();
    await page.close();
    await new Promise(resolve=>room.io.close(resolve));
  }
});

test('small landscape phone can select the last colour and send with the keyboard open',async({page})=>{
  test.setTimeout(45000);
  await page.setViewportSize({width:568,height:320});
  await page.goto('/');
  await page.locator('#tab-shoes').tap();
  const swatch=page.locator('.color-presets button').last();
  await swatch.tap();await expect(swatch).toHaveAttribute('aria-pressed','true');
  await tap(page,'#next-button');
  await page.locator('#name').fill('Mai');
  await tap(page,'#join-button');
  await expect(page.locator('#game')).toBeVisible({timeout:15000});
  await tap(page,'#chat-toggle');
  await page.locator('#chat-input').fill('Chào cả nhà');
  // Model the visible area left above a software keyboard.
  await page.evaluate(()=>{
    Object.defineProperty(visualViewport,'height',{configurable:true,value:154});
    visualViewport.dispatchEvent(new Event('resize'));
  });
  for(const selector of ['#chat-input','#chat-send','#chat-close']){
    const box=await page.locator(selector).boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y+box.height).toBeLessThanOrEqual(154);
  }
  await tap(page,'#chat-send');
  await expect(page.locator('.chat-message.mine').last()).toContainText('Chào cả nhà');
  await tap(page,'#chat-close');
  await expect(page.locator('#joystick')).toBeVisible();
});
