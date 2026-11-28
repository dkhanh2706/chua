const {test,expect}=require('@playwright/test');
const {io}=require('socket.io-client');

// A guest who walks from the gate to the temple pier like a real client.
async function guest(index,sockets){
  const socket=io('http://127.0.0.1:3001',{transports:['websocket'],forceNew:true});sockets.push(socket);
  await new Promise(resolve=>socket.once('connect',resolve));
  const me=await new Promise(resolve=>{socket.once('joined',d=>resolve(d.players.find(p=>p.id===d.id)));socket.emit('join',{name:`Khach ${index}`,character:index%2});});
  let {x,y}=me;
  const step=async(tx,ty)=>{while(x!==tx||y!==ty){x+=Math.max(-20,Math.min(20,tx-x));y+=Math.max(-20,Math.min(20,ty-y));socket.emit('move',{x,y});await new Promise(r=>setTimeout(r,150));}};
  await step(500,y);await step(500,1120);await new Promise(r=>setTimeout(r,300));
  return socket;
}

test('six people share the yacht to the second island and step ashore',async({page})=>{
  test.setTimeout(120000);
  const errors=[],sockets=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  try{
    await page.goto('/');await page.locator('#next-button').click();await page.locator('#name').fill('Lai thuyen');await page.locator('#join-button').click();
    await page.evaluate(async()=>{
      const {TempleView}=await import('/scene3d.js');
      await new Promise(resolve=>{const render=TempleView.prototype.render;TempleView.prototype.render=function(...args){render.apply(this,args);TempleView.prototype.render=render;window.boatQA={view:this,me:args[1].find(p=>p.id===args[3])};resolve();};});
    });
    const hold=async(key,predicate)=>{await page.locator('#canvas').focus();await page.keyboard.down(key);try{await expect.poll(()=>page.evaluate(predicate),{timeout:40000,intervals:[100]}).toBe(true);}finally{await page.keyboard.up(key);}await page.waitForTimeout(200);};
    await hold('d',()=>window.boatQA.me.x>=482);
    await hold('s',()=>window.boatQA.me.y>=1100);
    await expect(page.locator('#boat-toggle')).toHaveText('Lên thuyền');
    await page.screenshot({path:'test-results/boat-temple-pier.png'});
    await page.locator('#boat-toggle').click();
    await expect.poll(()=>page.evaluate(()=>window.boatQA.me.onBoat)).toBe(true);
    const guests=await Promise.all([1,2,3,4,5].map(i=>guest(i,sockets)));
    for(const socket of guests)socket.emit('boat',{board:true});
    await expect(page.locator('#broom-hint')).toContainText('6/6');
    await page.waitForTimeout(900);await page.screenshot({path:'test-results/boat-full.png'});
    await hold('w',()=>window.boatQA.me.y>1700);
    await expect(page.locator('#boat-toggle')).toBeDisabled();
    await page.screenshot({path:'test-results/boat-at-sea.png'});
    await hold('w',()=>window.boatQA.me.y>=2420);
    await expect(page.locator('#boat-toggle')).toHaveText('Lên bờ');
    await page.screenshot({path:'test-results/boat-island-pier.png'});
    await page.locator('#boat-toggle').click();
    await expect.poll(()=>page.evaluate(()=>window.boatQA.me.onBoat)).toBe(false);
    expect(await page.evaluate(()=>({x:window.boatQA.me.x,y:window.boatQA.me.y}))).toEqual({x:500,y:2500});
    await page.waitForTimeout(900);await page.screenshot({path:'test-results/mausoleum-arrive.png'});
    await hold('w',()=>window.boatQA.me.y>=2785);
    await expect(page.locator('#salute')).toHaveText('Nghiêm');
    await page.locator('#salute').click();
    await expect.poll(()=>page.evaluate(()=>window.boatQA.me.action)).toBe('salute');
    await expect(page.locator('#salute')).toHaveText('Nghỉ');
    await page.waitForTimeout(900);await page.screenshot({path:'test-results/salute-back.png'});
    await page.evaluate(()=>{const v=window.boatQA.view,draw=v.renderer.render.bind(v.renderer),z=(window.boatQA.me.y-350)/10;window.restore=draw;v.renderer.render=(scene,camera)=>{if(scene===v.scene){camera.position.set(-1.8,2.5,z+4.5);camera.lookAt(0,1.5,z);}draw(scene,camera);};});
    await page.waitForTimeout(400);await page.screenshot({path:'test-results/salute-front.png'});
    await page.evaluate(()=>{window.boatQA.view.renderer.render=window.restore;});
    await page.setViewportSize({width:390,height:844});await page.waitForTimeout(900);await page.screenshot({path:'test-results/salute-phone.png'});
    await page.setViewportSize({width:1280,height:720});
    await page.locator('#salute').click();
    await expect.poll(()=>page.evaluate(()=>window.boatQA.me.action)).toBe('stand');
    await page.waitForTimeout(900);await page.screenshot({path:'test-results/mausoleum-walk.png'});
    await page.evaluate(()=>document.getElementById('camera-panorama').click());await page.waitForTimeout(1200);await page.screenshot({path:'test-results/mausoleum-panorama.png'});
    await page.setViewportSize({width:390,height:844});await page.waitForTimeout(1200);await page.screenshot({path:'test-results/mausoleum-phone.png'});
    await page.evaluate(()=>document.getElementById('camera-overhead').click());await page.waitForTimeout(1200);await page.screenshot({path:'test-results/mausoleum-phone-walk.png'});
    await page.setViewportSize({width:1280,height:720});
    await page.evaluate(()=>{const v=window.boatQA.view,draw=v.renderer.render.bind(v.renderer);v.renderer.render=(scene,camera)=>{if(scene===v.scene){camera.position.set(110,80,160);camera.lookAt(0,-2,175);}draw(scene,camera);};});
    await page.waitForTimeout(400);await page.screenshot({path:'test-results/boat-overview.png'});
    expect(errors).toEqual([]);
  }finally{sockets.forEach(s=>s.disconnect());}
});

test('a guest rides along and takes the helm when the captain leaves',async({page})=>{
  test.setTimeout(120000);
  const errors=[],sockets=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    const captain=await guest(0,sockets);captain.emit('boat',{board:true});
    await page.goto('/');await page.locator('#next-button').click();await page.locator('#name').fill('Hanh khach');await page.locator('#join-button').click();
    await page.evaluate(async()=>{
      const {TempleView}=await import('/scene3d.js');
      await new Promise(resolve=>{const render=TempleView.prototype.render;TempleView.prototype.render=function(...args){render.apply(this,args);TempleView.prototype.render=render;window.boatQA={view:this,me:args[1].find(p=>p.id===args[3])};resolve();};});
    });
    const hold=async(key,predicate)=>{await page.locator('#canvas').focus();await page.keyboard.down(key);try{await expect.poll(()=>page.evaluate(predicate),{timeout:40000,intervals:[100]}).toBe(true);}finally{await page.keyboard.up(key);}await page.waitForTimeout(200);};
    await hold('d',()=>window.boatQA.me.x>=482);await hold('s',()=>window.boatQA.me.y>=1100);
    await page.locator('#boat-toggle').click();
    await expect(page.locator('#broom-hint')).toContainText('2/6');
    for(let y=1140;y<=1400;y+=20){captain.emit('move',{x:570,y});await page.waitForTimeout(150);}
    await expect.poll(()=>page.evaluate(()=>Math.round(window.boatQA.me.y))).toBe(1400);
    await expect(page.locator('#boat-toggle')).toHaveText('Chờ cập bến');
    await page.screenshot({path:'test-results/boat-guest.png'});
    captain.disconnect();
    await expect(page.locator('#boat-toggle')).toHaveText('Lái tới bến');
    await hold('w',()=>window.boatQA.me.y>1500);
    expect(errors).toEqual([]);
  }finally{sockets.forEach(s=>s.disconnect());}
});
