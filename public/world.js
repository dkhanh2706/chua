(function (root) {
  const {insideIncenseShop}=typeof module!=='undefined'&&module.exports?require('./incense-shop'):root.TempleIncense;
  const WORLD = { width: 1000, height: 700 };
  // Covers both islands and the water the boat may roam.
  const WALK_BOUNDS={left:-900,right:1900,rear:-1300,front:5600};
  const COAST={left:-56.6,right:56.6,sandStart:-43,front:44.6,waterY:-2.6,cliffX:24};
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  function coastShoreZ(x){
    x=Math.max(COAST.left,Math.min(COAST.right,x));
    const bay=-72+4*Math.sin((x+39)*.055)+1.5*Math.sin(x*.15)+25*(1-smooth(-55,-40,x));
    return bay*(1-smooth(16,30,x))-88*smooth(16,30,x);
  }
  function coastProgress(x,z){
    const start=COAST.sandStart-27*smooth(18,28,x),shore=coastShoreZ(x);
    const sideWidth=20+2*Math.sin(z*.05)+1.5*Math.sin(z*.13);
    const side=Math.max(0,(Math.abs(x)-COAST.right)/sideWidth);
    const rear=Math.max(0,(start-z)/(start-shore));
    const frontShore=66+2.8*Math.sin(x*.055)+1.2*Math.sin(x*.13);
    const front=Math.max(0,(z-COAST.front)/(frontShore-COAST.front));
    return Math.hypot(side,Math.max(rear,front));
  }
  function coastHeight(x,z){
    const t=coastProgress(x,z);
    return COAST.waterY*smooth(0,1,t)-Math.max(0,t-1)*3;
  }
  // The second island and both piers are in 3D metres, like COAST.
  const ISLAND={x:0,z:285,flat:52,shore:64};
  // A smaller grass island further back, reached by the golden bridge from the first one.
  const ISLAND2={x:30,z:412,flat:38,shore:50};
  const ISLANDS=[ISLAND,ISLAND2];
  // The deck bows sideways by `bow` and rises to `top` at mid-span.
  const BRIDGE={x:30,z0:326,z1:376,half:2.6,bow:9,top:4.6};
  const bridgeT=z=>(z-BRIDGE.z0)/(BRIDGE.z1-BRIDGE.z0);
  function bridgeX(z){return BRIDGE.x+BRIDGE.bow*Math.sin(Math.PI*bridgeT(z));}
  function bridgeDeck(z){return .08+BRIDGE.top*Math.sin(Math.PI*Math.max(0,Math.min(1,bridgeT(z))))**2;}
  // Giant hands under the bridge; x,z mark the deck above each palm.
  const HANDS=[.3,.7].map(t=>{const z=BRIDGE.z0+t*(BRIDGE.z1-BRIDGE.z0);return{x:bridgeX(z),z};});
  // The stone path from the bridge to the round court in front of the pagoda pond.
  const PATH=[[30.4,375.4],[27.8,380],[26.6,385],[27.2,390.5],[29.2,396],[30,402.6]];
  // The mausoleum faces the pier; its footprint covers the steps, flower beds and side trees.
  const MAUSOLEUM={front:278,halfWidth:24,z0:271.5,z1:308};
  // One Pillar Pagoda stands in its square pond on the back island (metres).
  const PAGODA={x:30,z:423,half:12.6,pond:12,bank:14.6,water:-.55,scale:1.9};
  // The flagpole stands in a small square in front of the mausoleum (game units).
  const FLAGPOLE={x:500,y:2870,radius:36,reach:90};
  const DOCK_Y=-1.7,DOCK_HALF=3.8,DOCKS=[{id:'temple',x:0,z0:56.5,z1:82},{id:'island',x:0,z0:210,z1:235}];
  const toGame=(x,z)=>({x:x*10+500,y:z*10+350});
  // One berth beside the sea end of each pier, bow to open water; `land` is where people step off.
  const BERTHS=[[DOCK_HALF+3.2,77,0,77],[DOCK_HALF+3.2,212,Math.PI,215]].map(([x,z,heading,landZ])=>({...toGame(x,z),heading,land:toGame(0,landZ)}));
  // Yacht seats in metres from its centre (+z is the bow). The first one is the helm.
  const BOAT_SEATS=[{x:0,z:1.5,heading:0},...[-.6,-2.5].flatMap(z=>[-1,1].map(side=>({x:side*1.85,z,heading:-side*Math.PI/2}))),{x:0,z:-4.5,heading:0}];
  // Boarding is from the jetty; parking accepts a wider approach and then snaps into the bay.
  const BOARD_RANGE=120,DOCK_RANGE=180,BOAT_SPEED=140;
  // Balustrade on the rim of the mausoleum court; angles run from +z towards +x. Gaps: pier, footbridge.
  const COURT_RAIL={radius:50.8,gaps:[{angle:Math.PI,half:.115},{angle:Math.atan2(BRIDGE.x-ISLAND.x,BRIDGE.z0-ISLAND.z),half:.09}]};
  function nearCourtRail(x,z){
    const dx=x-ISLAND.x,dz=z-ISLAND.z;if(Math.abs(Math.hypot(dx,dz)-COURT_RAIL.radius)>.6)return false;
    const a=Math.atan2(dx,dz);return COURT_RAIL.gaps.every(g=>Math.abs(Math.atan2(Math.sin(a-g.angle),Math.cos(a-g.angle)))>g.half-.01);
  }
  function islandProgress(x,z){return Math.min(...ISLANDS.map(i=>Math.max(0,(Math.hypot(x-i.x,z-i.z)-i.flat)/(i.shore-i.flat))));}
  // Nearest point of the curved centre line: z along the bridge and distance to the side.
  function bridgeSpot(x,z){
    if(z<BRIDGE.z0-16||z>BRIDGE.z1+16||x<BRIDGE.x-16||x>BRIDGE.x+BRIDGE.bow+16)return null;
    let c=z,slope=0;
    for(let i=0;i<5;i++){slope=BRIDGE.bow*Math.PI/(BRIDGE.z1-BRIDGE.z0)*Math.cos(Math.PI*bridgeT(c));c+=((x-bridgeX(c))*slope+z-c)/(1+slope*slope);}
    return{z:c,side:Math.hypot(x-bridgeX(c),z-c)};
  }
  function bridgeAt(x,z,margin=0){const s=bridgeSpot(x,z);return !!s&&s.side<=BRIDGE.half+margin&&s.z>=BRIDGE.z0-margin&&s.z<=BRIDGE.z1+margin;}
  // Rails along the raised deck, and the hands with their rocks, are solid.
  function nearBridgeRail(x,z){
    const s=bridgeSpot(x,z);if(!s||s.z<BRIDGE.z0||s.z>BRIDGE.z1||s.side<=BRIDGE.half)return false;
    return s.side<BRIDGE.half+.9||HANDS.some(h=>Math.hypot(x-h.x+3,z-h.z)<9);
  }
  function islandHeight(x,z){const t=islandProgress(x,z);return COAST.waterY*smooth(0,1,t)-Math.max(0,t-1)*3;}
  function dockAt(x,z,margin=0){return DOCKS.find(d=>Math.abs(x-d.x)<=DOCK_HALF+margin&&z>=d.z0-margin&&z<=d.z1+margin)||null;}
  function sailable(x,y){
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<WALK_BOUNDS.left||x>WALK_BOUNDS.right||y<WALK_BOUNDS.rear||y>WALK_BOUNDS.front)return false;
    const wx=(x-500)/10,wz=(y-350)/10;
    // Margins keep the 13 m hull off the sand, the piers and the lighthouse rocks.
    // shortcut: only the centre is tested, so a hull turned across a pier end can overlap it; check hull points if that shows.
    const pier=DOCKS.some(d=>Math.abs(wx-d.x)<=DOCK_HALF+3&&wz>=d.z0-6.5&&wz<=d.z1+6.5);
    return coastProgress(wx,wz)>1.3&&ISLANDS.every(i=>Math.hypot(wx-i.x,wz-i.z)>i.shore+6)&&!bridgeAt(wx,wz,10)&&!pier&&Math.hypot(wx+50,wz+113)>12;
  }
  function canSailBetween(ax,ay,bx,by){const steps=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/4));for(let i=0;i<=steps;i++){const t=i/steps;if(!sailable(ax+(bx-ax)*t,ay+(by-ay)*t))return false;}return true;}
  function nearestBerth(x,y){return BERTHS.reduce((best,b,i)=>Math.hypot(x-b.x,y-b.y)<Math.hypot(x-BERTHS[best].x,y-BERTHS[best].y)?i:best,0);}
  function onCoast(x,y){const wx=(x-500)/10,wz=(y-350)/10;return wz<COAST.sandStart||wz>COAST.front||wx<COAST.left||wx>COAST.right;}
  function gardenWallSegments(){
    const river=(riverX(790)-500)/10,radius=4.8;
    const rear=[[56,-70],[28,-70],...[25,21,18].map(x=>[x,COAST.sandStart-27*smooth(18,28,x)]),[-56,-43]];
    return [[[-56,-43],[-56,44]],[[-56,44],[-14,44]],[[-14,44],[-11,39]],[[11,39],[14,44]],[[14,44],[river-radius,44]],[[river+radius,44],[56,44]],[[56,44],[56,-70]],...rear.slice(1).map((p,i)=>[rear[i],p])];
  }
  const GARDEN_WALLS=gardenWallSegments();
  function nearGardenWall(x,z){
    return GARDEN_WALLS.some(([a,b])=>{
      const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
      return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)<.9;
    });
  }
  // Trunks and planting beds in metres. Both simulation and renderer use these centres.
  const GROVES={
    temple:[[-13,8,7,1],[13,8,7,1],[19,11,6,0],[-16,33,8,2],[19,36,9,0],
      [-51,35,7,0],[-37,37,9,1],[-50,13,10,0],[-51,-8,9,1],[-48,-29,12,0],
      [-36,-25,11,0],[-26,-32,9,1],[-14,-38,11,0],[2,-38,9,0],[17,-36,12,1],
      [38,-16,9,1],[47,-8,12,0],[39,3,7,0],[48,12,10,1],[38,22,8,0],[49,32,11,0],
      [38,37,7,1]],
    memorial:[-1,1].flatMap(s=>[[s*27,278,9,0],[s*30,285,12,0],[s*28,293,10,0],
      [s*25,299,8,0],[s*18,311,12,0],[s*7,317,10,0],[s*37,280,7,0],[s*34,269,8,0]]),
    pagoda:[-1,1].flatMap(s=>[[30+s*19,417,10,1],[30+s*24,425,12,0],[30+s*16,438,10,0],
      [30+s*7,442,11,1],[30+s*19,405,8,0],[30+s*14.5,396,8,1],[30+s*13,387,7,0]])
  };
  const ROOM_CAPACITY=6;
  const URN = { x: 500, y: 180 };
  const COLORS = ['#a46e46', '#7d8b65', '#b17a7c', '#778c9e', '#b69a56'];
  const SOFA_SEAT_HEIGHT=1.6,SOFA_SCALE_Y=1,SOFA_REACH=32;
  const SOFA_LAYOUT=[-9,9].flatMap(x=>[-11,-16,-6].map(z=>({id:`sofa-${x}-${z}`,x:x*10+500,y:z*10+350,halfWidth:33,halfDepth:15})));
  const SOFA_SEATS=SOFA_LAYOUT.flatMap(sofa=>[-1,0,1].map(slot=>({id:`${sofa.id}-${slot}`,sofaId:sofa.id,x:sofa.x+slot*16.9,y:sofa.y-6.5,approachX:sofa.x+slot*16.9,approachY:sofa.y-28,heading:Math.PI})));
  const WATCH_BENCHES=[275,325].map((y,row)=>({id:`watch-bench-${row}`,x:204,y,halfWidth:37,halfDepth:10}));
  const WATCH_SEATS=WATCH_BENCHES.flatMap(bench=>[-1,0,1].map(slot=>({id:`${bench.id}-${slot}`,sofaId:bench.id,x:bench.x+slot*24,y:bench.y,approachX:bench.x+slot*24,approachY:bench.y+25,heading:0,height:.95,watching:true})));
  SOFA_SEATS.push(...WATCH_SEATS);
  const HALL={x:500,y:220,radius:185,floor:1.2,ceiling:14.1,entryAngle:Math.PI/8};
  const HALL_COLUMNS=Array.from({length:24},(_,i)=>(i+.5)*Math.PI/12).filter(a=>Math.min(a,Math.PI*2-a)>=HALL.entryAngle-.001).map(a=>({x:HALL.x+Math.sin(a)*182.5,y:HALL.y+Math.cos(a)*182.5,radius:7}));
  const entryHalf=Math.sin(HALL.entryAngle)*HALL.radius*.8;
  const HALL_ENTRY={y:HALL.y+Math.cos(HALL.entryAngle)*HALL.radius,left:HALL.x-entryHalf,right:HALL.x+entryHalf,clearance:6,halfDepth:7};
  function insideHall(x,y){return Math.hypot(x-HALL.x,y-HALL.y)<HALL.radius-4&&y<HALL_ENTRY.y;}
  function sofaAt(x,y){return [...SOFA_LAYOUT,...WATCH_BENCHES].find(s=>Math.abs(x-s.x)<s.halfWidth&&Math.abs(y-s.y)<s.halfDepth)||null;}
  function sofaSeatAt(x,y){const sofa=sofaAt(x,y);if(!sofa)return null;return SOFA_SEATS.filter(s=>s.sofaId===sofa.id).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];}
  // An equilateral triangle centred in the pond; the complete leaf stays over water.
  const LOTUS_SEATS = [{x:262,y:451},{x:175,y:401},{x:175,y:501}].map((p,id)=>({...p,id,radius:23}));
  const POND_STEPS = [{x:292,y:451},{x:312,y:451},{x:332,y:451},{x:352,y:451},{x:175,y:374},{x:175,y:354},{x:175,y:528},{x:175,y:548}].map(p=>({...p,radius:12}));
  function lotusAt(x,y){return LOTUS_SEATS.find(p=>Math.hypot(x-p.x,y-p.y)<=p.radius)||null;}
  function pondStepAt(x,y){return POND_STEPS.find(p=>Math.hypot(x-p.x,y-p.y)<=p.radius)||null;}
  function lotusHeight(id,time=0){return .34+Math.sin(time*.85+id*.9)*.025;}
  function riverX(y) { return 784 + Math.sin(y / 130) * 36; }
  function bridgeHeight(x,y){
    const t=(x-riverX(505))/66;
    if(Math.abs(t)>1||y<=475||y>=535)return 0;
    return .02+1.08*(1-t*t)**2;
  }
  function validPosition(x, y) {
    if (!Number.isFinite(x)||!Number.isFinite(y)||x<WALK_BOUNDS.left||x>WALK_BOUNDS.right||y<WALK_BOUNDS.rear||y>WALK_BOUNDS.front) return false;
    if(insideIncenseShop(x,y))return false;
    const wx=(x-500)/10,wz=(y-350)/10;
    if(Math.abs(wx)<MAUSOLEUM.halfWidth&&wz>MAUSOLEUM.z0&&wz<MAUSOLEUM.z1)return false;
    if(Math.abs(wx-PAGODA.x)<PAGODA.half&&Math.abs(wz-PAGODA.z)<PAGODA.half)return false;
    if(Math.hypot(x-FLAGPOLE.x,y-FLAGPOLE.y)<FLAGPOLE.radius)return false;
    const grove=wz>370?GROVES.pagoda:wz>220?GROVES.memorial:GROVES.temple;
    if(grove.some(([tx,tz])=>Math.abs(wx-tx)<1.6&&(wx-tx)**2+(wz-tz)**2<2.56))return false;
    if(nearCourtRail(wx,wz)||nearBridgeRail(wx,wz))return false;
    if(dockAt(wx,wz)||bridgeAt(wx,wz)||islandProgress(wx,wz)<=.99)return true;
    if(coastProgress(wx,wz)>.99||nearGardenWall(wx,wz))return false;
    if(wz< -22.5&&wz> -79&&wx>COAST.cliffX&&wx<57)return false;
    // Circular walls and a flat, open doorway share the same architectural plan.
    const entry=HALL_ENTRY;
    const dx=x-HALL.x,dy=y-HALL.y,distance=Math.hypot(dx,dy),angle=Math.abs(Math.atan2(dx,dy));
    if(Math.abs(distance-HALL.radius)<8&&angle>HALL.entryAngle-.025)return false;
    if(Math.abs(y-entry.y)<entry.halfDepth&&Math.abs(dx)<Math.sin(HALL.entryAngle)*HALL.radius+8&&(x<entry.left+entry.clearance||x>entry.right-entry.clearance))return false;
    if (y > 95 && y < 160 && x > 438 && x < 562) return false;
    if(Math.abs(y-86)<8&&Math.abs(x-500)<86)return false;
    if(sofaAt(x,y)||HALL_COLUMNS.some(c=>Math.hypot(x-c.x,y-c.y)<c.radius))return false;
    if (((x - 204) / 134) ** 2 + ((y - 451) / 86) ** 2 < 1 && !lotusAt(x,y) && !pondStepAt(x,y)) return false;
    if (wz>=-24&&wz<=44.4&&Math.abs(x - riverX(y)) < 36 && !(y > 480 && y < 530)) return false;
    if(Math.abs(x-riverX(505))<66&&Math.abs(y-505)>25&&Math.abs(y-505)<32)return false;
    if (Math.hypot(x - URN.x, y - URN.y) < 30) return false;
    return true;
  }
  function canWalkBetween(ax,ay,bx,by){const steps=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)/4));for(let i=0;i<=steps;i++){const t=i/steps;if(!validPosition(ax+(bx-ax)*t,ay+(by-ay)*t))return false;}return true;}
  function groundHeight(x, y, time=0) {
    if(onCoast(x,y)){const wx=(x-500)/10,wz=(y-350)/10,h=Math.max(coastHeight(wx,wz),islandHeight(wx,wz));if(bridgeAt(wx,wz))return Math.max(h,bridgeDeck(bridgeSpot(wx,wz).z));return dockAt(wx,wz)?Math.max(h,DOCK_Y):h;}
    const lotus=lotusAt(x,y);if(lotus)return lotusHeight(lotus.id,time);
    if(pondStepAt(x,y))return .29;
    if(Math.hypot(x-HALL.x,y-HALL.y)<HALL.radius+2&&y<=HALL_ENTRY.y)return HALL.floor;
    if(Math.abs(x-HALL.x)<entryHalf+10&&y>=HALL_ENTRY.y&&y<HALL_ENTRY.y+45)return HALL.floor*Math.min(1,Math.max(0,(HALL_ENTRY.y+45-y)/34));
    if (Math.abs(x - riverX(505)) <= 66 && y > 475 && y < 535) return bridgeHeight(x,y);
    return 0;
  }
  const api = { GROVES,FLAGPOLE,PAGODA,ISLAND,ISLAND2,ISLANDS,BRIDGE,HANDS,bridgeX,bridgeDeck,bridgeAt,PATH,COURT_RAIL,MAUSOLEUM,DOCKS,DOCK_Y,DOCK_HALF,BERTHS,BOAT_SEATS,BOARD_RANGE,DOCK_RANGE,BOAT_SPEED,islandHeight,islandProgress,dockAt,sailable,canSailBetween,nearestBerth,WORLD,WALK_BOUNDS,COAST,coastShoreZ,coastProgress,coastHeight,onCoast,gardenWallSegments,ROOM_CAPACITY,WATCH_BENCHES,WATCH_SEATS, URN, COLORS, HALL,insideHall,SOFA_LAYOUT,SOFA_SEATS,SOFA_SEAT_HEIGHT,SOFA_SCALE_Y,SOFA_REACH,HALL_COLUMNS,HALL_ENTRY,sofaAt,sofaSeatAt,canWalkBetween,LOTUS_SEATS,POND_STEPS,lotusAt,pondStepAt,lotusHeight,riverX, bridgeHeight,validPosition, groundHeight };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
