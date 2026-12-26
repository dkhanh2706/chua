const {test,expect}=require('@playwright/test');
const {io}=require('socket.io-client');
const {inspectPlayer}=require('./helpers/incense');

async function join(page){
  await page.goto('/');
  await page.locator('#next-button').click();
  await page.locator('#name').fill('Mai');
  await page.locator('#join-button').click();
  await expect(page.locator('#game')).toBeVisible({timeout:15000});
  await inspectPlayer(page);
}

test('sunset, light rain, fireflies and a two-person PNG on a landscape phone',async({browser,baseURL})=>{
  test.setTimeout(65000);
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:844,height:390}});
  const page=await ctx.newPage();
  const guest=io(baseURL,{autoConnect:false,transports:['websocket']});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  const tap=id=>page.locator('#'+id).tap({timeout:5000});
  try{
    await join(page);
    guest.once('connect',()=>guest.emit('join',{name:'An',character:1}));
    guest.connect();
    await expect.poll(()=>page.evaluate(()=>incenseQA.view.models.size)).toBe(2);
    await tap('settings-toggle');await tap('sunset');await tap('rain');
    await expect(page.locator('#canvas')).toHaveAttribute('data-time-of-day','sunset');
    await expect.poll(()=>page.evaluate(()=>incenseQA.view.cycle.sunset.value)).toBeGreaterThan(.95);
    expect(await page.evaluate(()=>incenseQA.view.weather.rain.visible)).toBe(true);
    await tap('photo-mode');
    await expect.poll(()=>page.evaluate(()=>incenseQA.view.photo.subjects.length)).toBe(2);
    await expect(page.locator('#game button:visible,.topbar button:visible')).toHaveCount(0);
    await expect(page.locator('#joystick')).toBeHidden();
    expect(await page.evaluate(()=>[...incenseQA.view.models.values()].every(m=>!m.label.visible))).toBe(true);
    const point=()=>page.evaluate(()=>[incenseQA.me.x,incenseQA.me.y]);
    const before=await point();
    await page.touchscreen.tap(420,184);
    await expect(page.locator('#photo-preview')).toBeVisible();
    const info=await page.locator('#photo-image').evaluate(async img=>{
      await img.decode();
      const c=document.createElement('canvas');c.width=32;c.height=24;
      const g=c.getContext('2d');g.drawImage(img,0,0,32,24);
      const pixels=g.getImageData(0,0,32,24).data;
      const data=await (await fetch(img.src)).blob();
      return {width:img.naturalWidth,height:img.naturalHeight,colors:new Set(pixels).size,type:data.type};
    });
    expect(info).toMatchObject({width:844,height:390,type:'image/png'});
    expect(info.colors).toBeGreaterThan(60);
    const downloaded=page.waitForEvent('download');await tap('photo-save');
    const png=await downloaded;
    expect(png.suggestedFilename()).toMatch(/^Chua-Online-.*\.png$/);
    expect(await png.failure()).toBeNull();
    await tap('photo-retake');await expect(page.locator('#photo-preview')).toBeHidden();
    await page.touchscreen.tap(394,171);await tap('photo-exit');
    await expect(page.locator('#joystick')).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>[...incenseQA.view.models.values()].every(m=>m.label.visible))).toBe(true);
    expect(await point()).toEqual(before);
    await tap('settings-toggle');await tap('time-of-day');
    await expect.poll(()=>page.evaluate(()=>incenseQA.view.weather.fireflies.visible)).toBe(true);
    await page.reload();
    await expect(page.locator('#rain')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('#time-of-day')).toHaveAttribute('aria-pressed','true');
    expect(errors).toEqual([]);
  }finally{guest.disconnect();await ctx.close();}
});

test('desktop photo controls, orbit, keyboard, shelter and restoration',async({page})=>{
  test.setTimeout(45000);
  await page.setViewportSize({width:1280,height:760});
  await join(page);
  await page.locator('#rain').click();
  await expect.poll(()=>page.evaluate(()=>incenseQA.view.weather.rain.visible)).toBe(true);
  await page.locator('#photo-mode').click();
  await page.mouse.move(700,300);await page.mouse.down();
  await page.mouse.move(500,300,{steps:5});await page.mouse.up();
  await expect(page.locator('#photo-preview')).toBeHidden();
  expect(await page.evaluate(()=>incenseQA.view.photo.yaw)).toBeGreaterThan(.5);
  await page.keyboard.press('Space');
  await expect(page.locator('#photo-preview')).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.locator('#photo-mode')).toBeVisible();
  await page.keyboard.press('p');await expect(page.locator('#photo-mode')).toBeHidden();
  await page.keyboard.press('Escape');await expect(page.locator('#photo-mode')).toBeVisible();
  expect(await page.evaluate(()=>incenseQA.view.yaw)).toBe(0);
  await page.evaluate(()=>Object.assign(incenseQA.me,{x:500,y:245}));
  await expect(page.locator('#canvas')).toHaveAttribute('data-location','hall');
  await expect.poll(()=>page.evaluate(()=>incenseQA.view.weather.rain.visible)).toBe(false);
  await page.locator('#rain').click();
  await expect(page.locator('#rain')).toHaveAttribute('aria-pressed','false');
});
