// Served only by check-browser.mjs inside the game's module scope.
function bridgeRegressionApproach([startX,,startZ],[airX,,airZ]){
  const bridge=r=>motorRoad(r)&&r.name==='Waterloo Bridge';
  let closest=Infinity,entrance;
  for(const road of ROADS.filter(bridge))for(let i=1;i<road.pts.length;i++){
    const [ax,az]=road.pts[i-1],[bx,bz]=road.pts[i];
    const length=Math.hypot(bx-ax,bz-az);
    if(length<6)continue;
    const count=Math.ceil(length/6);
    for(let j=0;j<count;j++){
      const t=(j+0.5)/count,x=lerp(ax,bx,t),z=lerp(az,bz,t);
      const distance=Math.hypot(x-startX,z-startZ);
      if(distance>=closest)continue;
      let dx=(bx-ax)/length,dz=(bz-az)/length;
      if((airX-x)*dx+(airZ-z)*dz<0){dx=-dx;dz=-dz;}
      if((airX-x)*dx+(airZ-z)*dz<38)continue;
      const yaw=Math.atan2(dx,dz);
      const clear=[-16,-12,-8,-4,0,4,8,12,16,20].every(d=>{
        const px=x+dx*d,pz=z+dz*d;
        const frame=roadFrameFast(px,pz,5,bridge);
        return frame&&frame.d<frame.r.w/2-1.35&&!staticVehicleBlocked(actorBox('car',{x:px,z:pz,yaw}));
      });
      if(clear){closest=distance;entrance={x,z,dx,dz};}
    }
  }
  if(!entrance)throw Error('Bridge regression endpoint missing');
  const {x,z,dx,dz}=entrance,leadX=x+dx*20,leadZ=z+dz*20;
  return [[x,0,z],[leadX,driveGround(leadX,leadZ),leadZ]];
}
function bridgeRegressionPoints(){
  const points=[
    [51.50962,-0.11759,0],[51.50913,-0.1172,32],[51.50843,-0.1181,46],
    [51.50791,-0.11703,27],[51.50744,-0.11605,0],
  ].map(([lat,lon,y],index,array)=>{
    const [x,z]=proj(lat,lon);
    const road=index===0||index===array.length-1?roadFrameFast(x,z,62,r=>r.name==='Waterloo Bridge'):null;
    return [road?.px??x,y,road?.pz??z];
  });
  const start=bridgeRegressionApproach(points[0],points[1]);
  const finish=bridgeRegressionApproach(points.at(-1),points.at(-2));
  points.splice(0,1,...start);
  points.splice(points.length-1,1,...finish.reverse());
  return points;
}
window.checkPresetRoutes = () => {
  const menu=document.getElementById('tour-preset'),load=document.getElementById('tour-load-preset');
  const routes=[];
  for(const preset of TOUR_PRESETS){
    const previous=tourPlan;
    menu.value=preset.id;load.click();
    if(!tourPlan||tourPlan===previous){
      routes.push({id:preset.id,error:tourEditorStatus,ends:[tourDraft?.[0],tourDraft?.at(-1)]});
      continue;
    }
    const route=tourPlan,start=route.samples[0],finish=route.samples.at(-1);
    const cruise=createTourDrive(route);cruise.automatic=true;
    const idle={forward:false,accelerate:false,reverse:false,steer:0,handbrake:false,drift:false};
    let frames=0;
    while(cruise.automatic&&frames++<50000)stepTourDrive(cruise,1/30,idle,CARS.car);
    routes.push({id:preset.id,length:route.length,span:Math.hypot(finish[0]-start[0],finish[2]-start[2]),
      requiredSpan:RAD*4/3,points:route.points.length,
      expectedPoints:preset.stops.length+2,cruiseFinished:cruise.distance===route.length&&!cruise.automatic,
      cruiseFrames:frames,
      startBlocked:staticVehicleBlocked(actorBox('car',{x:start[0],z:start[2],yaw:route.directions[0]})),
      finishBlocked:staticVehicleBlocked(actorBox('car',{x:finish[0],z:finish[2],yaw:route.directions.at(-1)})),
      saved:readBuiltTour()?.length===route.points.length,
      groundStart:Math.abs(start[1]-walkingGround(start[0],start[2]))<0.2,
      groundFinish:Math.abs(finish[1]-walkingGround(finish[0],finish[2]))<0.2});
  }
  return {routes,oldButtonGone:!document.getElementById('tour-example')};
};
window.captureLongRouteQA = () => {
  const menu=document.getElementById('tour-preset');menu.value='thames';
  document.getElementById('tour-load-preset').click();
  if(!tourPlan)throw Error('Long route preview missing');
  tourDrive=null;releaseDrive();setMode('orbit');inMainMenu=false;
  const pose=sampleTourRoute(tourPlan,tourPlan.length*.35);
  camera.position.set(pose.x-Math.sin(pose.yaw)*55,pose.y+68,pose.z-Math.cos(pose.yaw)*55);
  camera.lookAt(pose.x,pose.y,pose.z);controls.target.set(pose.x,pose.y,pose.z);
  setTourDeckEmphasis(tourDeck,1);
  document.getElementById('ui').hidden=true;labelRenderer.domElement.style.display='none';renderScene(0);
  return {length:tourPlan.length,center:[pose.x,pose.y,pose.z],camera:camera.position.toArray()};
};
window.prepareCruiseCheck = () => {
  generateTour(bridgeRegressionPoints(),false);
  if (!tourPlan) throw Error('Example route did not generate');
  setLifeVisibility(false);
  startTourDrive({points:tourPlan.points}, 'car');
  tourDrive.automatic=true;
  let frames=0;
  while(tourDrive.automatic && frames++<12000) updateDrive(1/60);
  return {finished:tourDrive.distance===tourDrive.route.length&&!tourDrive.automatic,
    speed:tourDrive.speed,frames};
};
window.checkDriveBeyondFinish = () => {
  const start={x:DRIVE.x,z:DRIVE.z},keyReceived=key('KeyW');
  let frames=0,distance=0;
  while(distance<=80 && frames++<3600){
    updateDrive(1/60);
    distance=Math.hypot(DRIVE.x-start.x,DRIVE.z-start.z);
  }
  const ahead={x:DRIVE.x+Math.sin(DRIVE.yaw)*.1,z:DRIVE.z+Math.cos(DRIVE.yaw)*.1,yaw:DRIVE.yaw};
  const box=actorBox(DRIVE.kind,ahead),walls=[],circles=[];
  for(let i=0;i<SEGS.n;i+=4)if(driveGround(ahead.x,ahead.z)<=SEG_TOP[i/4]+.15&&CityTraffic.wallOverlap(box,...Array.from(SEGS.a.slice(i,i+4))))walls.push(Array.from(SEGS.a.slice(i,i+4)));
  for(const cell of CIRC_HASH.values())for(let i=0;i<cell.length;i+=3)if(CityTraffic.circleOverlap(box,...cell.slice(i,i+3)))circles.push(cell.slice(i,i+3));
  const traffic=vehicleSpace.hit(box,DRIVE);
  const edge={x:19.34698635819666,z:475.1368746700485};
  const rasterFringe={mask:MB[pix(edge.x,edge.z)],blocked:isBld(edge.x,edge.z),
    footprints:bridgeBuildings.filter(b=>pointInRing(edge.x,edge.z,b.ring)).length};
  return {keyReceived,exited:!tourDrive,distance,frames,speed:Math.hypot(DRIVE.vx,DRIVE.vz),
    ground:DRIVE.ground,building:isBld(DRIVE.x,DRIVE.z),start,ahead,walls,circles,
    rasterFringe,traffic:traffic?{kind:traffic.k,x:traffic.px,z:traffic.pz}:null};
};
window.captureCourtQA = () => {
  const entrance=scene.getObjectByName('Royal Courts of Justice · Strand entrance');
  if(!entrance)throw Error('Court entrance missing');
  tourDrive=null;releaseDrive();setMode('orbit');inMainMenu=true;
  const yaw=entrance.rotation.y, front=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
  const target=entrance.position.clone().add(new THREE.Vector3(0,9,0));
  camera.position.copy(target).addScaledVector(front,33);camera.position.y=17;
  camera.lookAt(target);controls.target.copy(target);hours=14;setLook('london');
  scene.getObjectByName('London botanical trees').visible=false;
  document.getElementById('ui').hidden=true;labelRenderer.domElement.style.display='none';renderScene(0);
  return {name:entrance.name,parts:entrance.children.length,
    triangles:entrance.children.reduce((n,m)=>n+(m.geometry?.index?.count??m.geometry?.attributes?.position?.count??0)/3,0),
    center:entrance.position.toArray()};
};
window.captureBushQA = () => {
  const entrance=scene.getObjectByName('Bush House · Kingsway entrance');
  if(!entrance)throw Error('Bush House entrance missing');
  tourDrive=null;releaseDrive();setMode('orbit');inMainMenu=true;
  const front=new THREE.Vector3(Math.sin(entrance.rotation.y),0,Math.cos(entrance.rotation.y));
  const target=entrance.position.clone().add(new THREE.Vector3(0,10,0));
  camera.position.copy(target).addScaledVector(front,37);camera.position.y=19;
  camera.lookAt(target);controls.target.copy(target);hours=14;setLook('london');
  scene.getObjectByName('London botanical trees').visible=false;
  document.getElementById('ui').hidden=true;labelRenderer.domElement.style.display='none';renderScene(0);
  return {name:entrance.name,parts:entrance.children.length,
    triangles:entrance.children.reduce((n,m)=>n+(m.geometry?.index?.count??m.geometry?.attributes?.position?.count??0)/3,0),
    center:entrance.position.toArray()};
};
window.captureStMaryQA = (view=0) => {
  tourDrive=null;releaseDrive();setMode('orbit');inMainMenu=true;
  const center=new THREE.Vector3(-57.71,24,-76.8),yaw=-0.99;
  const front=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
  const side=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  if(view===0){camera.position.copy(center).addScaledVector(front,66);camera.position.y=36;}
  else{
    center.y=10;
    camera.position.copy(center).addScaledVector(side,view===2?-42:42)
      .addScaledVector(front,10);
    camera.position.y=16;
  }
  camera.lookAt(center);controls.target.copy(center);hours=14;setLook('london');
  scene.getObjectByName('London botanical trees').visible=false;
  document.getElementById('ui').hidden=true;labelRenderer.domElement.style.display='none';renderScene(0);
  const church=scene.getObjectByName('St Mary le Strand · west front');
  const outline=BLD.find(b=>NAMES[b.n]==='St Mary le Strand');
  return {present:!!church,legacyHidden:landmarks.omitted.has(outline),
    footprintBlocked:isBld(-57.71,-76.8),parts:church?.children.length??0,
    triangles:church?.children.reduce((n,m)=>n+(m.geometry?.index?.count??m.geometry?.attributes?.position?.count??0)/3,0)??0,
    camera:camera.position.toArray()};
};
window.captureSomersetQA = (view=0) => {
  tourDrive=null;releaseDrive();setMode('orbit');inMainMenu=true;
  const center=new THREE.Vector3(-104,11,-31),yaw=-2.79;
  if(view===3)center.y=20;
  if(view===4)center.y=13;
  if(view===5)center.y=22;
  const front=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
  const side=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  const [distance,lateral,height]=[[28,0,18],[40,10,23],[47,0,25],[24,0,29],
    [50,0,2.5],[31,0,25]][view];
  camera.position.copy(center).addScaledVector(front,distance).addScaledVector(side,lateral);
  camera.position.y=height;
  camera.lookAt(center);controls.target.copy(center);hours=14;setLook('london');
  scene.getObjectByName('London botanical trees').visible=false;
  document.getElementById('ui').hidden=true;labelRenderer.domElement.style.display='none';renderScene(0);
  const entrance=scene.getObjectByName('Somerset House · Strand entrance');
  const wing=BLD.find(b=>!NAMES[b.n]&&b.ring.length>35&&pointInRing(-104,-20,b.ring));
  const world=(x,z)=>[-104.7+Math.cos(yaw)*x+Math.sin(yaw)*z,
    -33.9-Math.sin(yaw)*x+Math.cos(yaw)*z];
  const westStyled=[-18,-30].every(x=>{
    const [wx,wz]=world(x,-8),block=BLD.find(b=>!NAMES[b.n]&&pointInRing(wx,wz,b.ring));
    return block&&landmarks.styles.get(block)==='somerset';
  });
  return {present:!!entrance,wingStyled:landmarks.styles.get(wing)==='somerset',westStyled,
    wingBays:entrance?.userData.wingBays??0,
    camera:camera.position.toArray(),parts:entrance?.children.length??0,
    triangles:entrance?.children.reduce((n,m)=>n+(m.geometry?.index?.count??m.geometry?.attributes?.position?.count??0)/3,0)??0};
};
window.checkSomersetPassage = () => {
  const passage=landmarks.somersetPassage;
  if(!passage)return {present:false};
  const inwardYaw=-2.79+Math.PI;
  const center=[2,0,-2,-5,-10,-15,-20,-22,-24].map(depth=>{
    const [x,z]=passage.world(0,depth);
    return {depth,building:isBld(x,z),pedHit:collideCircle(x,z,0.32,{}).hit,
      carBlocked:staticVehicleBlocked(actorBox('car',{x,z,yaw:inwardYaw}))};
  });
  const flanks=[-10,10].map(side=>{
    const [x,z]=passage.world(side,-10);
    return {side,building:isBld(x,z)};
  });
  const piers=[-3.2,3.2].map(side=>{
    const [x,z]=passage.world(side,0.3);
    return {side,pedHit:collideCircle(x,z,0.32,{}).hit};
  });
  const arches=[-6.38,0,6.38].map(side=>{
    const [x,z]=passage.world(side,-1);
    return {side,building:isBld(x,z),pedHit:collideCircle(x,z,0.32,{}).hit,
      carBlocked:staticVehicleBlocked(actorBox('car',{x,z,yaw:inwardYaw}))};
  });
  const blindArches=[-25.52,-19.14,-12.76,12.76,19.14,25.52].map(side=>{
    const [x,z]=passage.world(side,-7);
    return {side,building:isBld(x,z),
      carBlocked:staticVehicleBlocked(actorBox('car',{x,z,yaw:inwardYaw}))};
  });
  const aisles=[];
  for(const depth of [-5,-11]){
    const t=Math.max(0,Math.min(1,(-depth-3.6)/16.5));
    const left=-9.05+3.6*t,right=9.05-5.75*t,width=(right-left)/3;
    for(let lane=0;lane<3;lane++){
      const [x,z]=passage.world(left+(lane+0.5)*width,depth);
      aisles.push({depth,lane,building:isBld(x,z),
        carBlocked:staticVehicleBlocked(actorBox('car',{x,z,yaw:inwardYaw}))});
    }
  }
  const innerColumns=[-4.2,-10].flatMap(depth=>{
    const t=Math.max(0,Math.min(1,(-depth-3.6)/16.5));
    const left=-9.05+3.6*t,right=9.05-5.75*t,width=(right-left)/3;
    return [1,2].map(row=>{
      const [x,z]=passage.world(left+row*width,depth-0.30);
      return {depth,row,blocked:collideCircle(x,z,0.20,{}).hit};
    });
  });
  const [startX,startZ]=passage.world(0,3.5);
  releaseDrive();mount('car',{x:startX,z:startZ,yaw:inwardYaw},null);
  kbSource.reset();kbSource.keys.KeyW=true;
  const local=()=>{
    const dx=DRIVE.x+104.7,dz=DRIVE.z+33.9;
    return {side:Math.cos(-2.79)*dx-Math.sin(-2.79)*dz,
      depth:Math.sin(-2.79)*dx+Math.cos(-2.79)*dz};
  };
  let frames=0,maxLateral=0;
  while(frames++<720&&local().depth>-24){
    updateDrive(1/60);
    maxLateral=Math.max(maxLateral,Math.abs(local().side));
  }
  kbSource.reset();
  const drive={frames,end:local(),maxLateral,speed:Math.hypot(DRIVE.vx,DRIVE.vz)};
  releaseDrive();DRIVE.group.visible=false;
  return {present:true,center,flanks,piers,arches,blindArches,aisles,innerColumns,drive};
};
window.captureSomersetInteriorQA = (view=0) => {
  const [x,z]=landmarks.somersetPassage.world(0,-11);
  const yaw=-2.79+Math.PI;
  if(view===1){
    releaseDrive();DRIVE.group.visible=false;
    const [cx,cz]=landmarks.somersetPassage.world(0,-5);
    const [tx,tz]=landmarks.somersetPassage.world(0,-15);
    camera.position.set(cx,1.72,cz);
    camera.lookAt(tx,7.63,tz);
    document.getElementById('ui').hidden=true;
    labelRenderer.domElement.style.display='none';renderScene(0);
    return {camera:camera.position.toArray(),lookingAt:[tx,7.63,tz]};
  }
  if(view===2){
    releaseDrive();DRIVE.group.visible=false;
    const [cx,cz]=landmarks.somersetPassage.world(-1,-7);
    const [tx,tz]=landmarks.somersetPassage.world(-7,-12);
    camera.position.set(cx,1.72,cz);
    camera.lookAt(tx,3.72,tz);
    document.getElementById('ui').hidden=true;
    labelRenderer.domElement.style.display='none';renderScene(0);
    return {camera:camera.position.toArray(),lookingAt:[tx,3.72,tz]};
  }
  releaseDrive();mount('car',{x,z,yaw},null);
  DRIVE.camMode=0;
  updateSightseeingCamera(1/60,CARS.car,0);
  document.getElementById('ui').hidden=true;
  labelRenderer.domElement.style.display='none';renderScene(0);
  return {building:isBld(x,z),carBlocked:staticVehicleBlocked(actorBox('car',{x,z,yaw})),
    camera:camera.position.toArray()};
};
window.checkTourFlow = () => {
  kbSource.reset();
  const click=id=>document.getElementById(id).click();
  generateTour(bridgeRegressionPoints(),false);
  if(!tourPlan)throw Error(document.getElementById('tour-editor-status').textContent);
  const route=tourPlan, surface=tourDeck.userData.deckMaterials[0];
  const ghost=surface.opacity;
  const guideCount=tourDeck.getObjectByName('Sightseeing ground guide')?.children[0].count || 0;
  const start=sampleTourRoute(route,0);
  setLifeVisibility(false);setMode('drive','estate',start);
  const dt=1/60;
  const runs=[];
  for (const kind of ['car','estate','bus']) for (const direction of [1,-1]) {
    const nearEnd=sampleTourRoute(route,direction>0?0:route.length);
    const farEnd=sampleTourRoute(route,direction>0?route.length:0);
    const yaw=nearEnd.yaw+(direction<0?Math.PI:0);
    const fx=Math.sin(yaw),fz=Math.cos(yaw);
    releaseDrive();
    mount(kind,{x:nearEnd.x-fx*8,z:nearEnd.z-fz*8,yaw},null);
    DRIVE.vx=fx*4;DRIVE.vz=fz*4;
    kbSource.keys.KeyW=true;
    let maxHop=0, prev=DRIVE.group.position.clone();
    const step=()=>{
      updateDrive(dt);updateTourVisibility(dt);
      maxHop=Math.max(maxHop,DRIVE.group.position.distanceTo(prev));prev.copy(DRIVE.group.position);
    };
    for(let i=0;i<260&&(!tourDrive||Math.abs(tourDrive.distance-(direction>0?0:route.length))<5);i++)step();
    if(!tourDrive){runs.push({direction,joined:false,pose:[DRIVE.x,DRIVE.z],nearEnd});break;}
    const joined=tourDrive.direction===direction&&tourDrive.speed>4&&DRIVE.kind===kind&&!pauseMenu.open;
    const near=surface.opacity;
    tourDrive.distance=direction>0?route.length-0.4:0.4;
    tourDrive.speed=8;tourDrive.heading=0;tourDrive.offset=0;tourDrive.entry=null;
    applyTourPose(0,true);
    prev.copy(DRIVE.group.position);
    for(let i=0;i<25;i++)step();
    const tangent=farEnd.yaw+(direction<0?Math.PI:0);
    const travelled=(DRIVE.x-farEnd.x)*Math.sin(tangent)+(DRIVE.z-farEnd.z)*Math.cos(tangent);
    const exited=!tourDrive&&mode==='drive'&&DRIVE.kind===kind&&Math.hypot(DRIVE.vx,DRIVE.vz)>4&&travelled>2;
    runs.push({kind,direction,joined,exited,travelled,maxHop,near});
    if(!exited)break;
  }
  kbSource.reset();
  const beforeFade=surface.opacity;
  const parkedPose={x:DRIVE.x,z:DRIVE.z};
  DRIVE.x+=1000;DRIVE.z+=1000;
  for(let i=0;i<100;i++)updateTourVisibility(dt);
  const afterFade=surface.opacity;
  Object.assign(DRIVE,parkedPose,{vx:0,vz:0});
  let bridgeSamples=0;
  for(const road of ROADS.filter(r=>(r.bridge||r.raisedBridge)&&r.kind==='car'&&r.name==='Waterloo Bridge')){
    const {P,T}=densify(road.pts,3);
    for(let i=0;i<P.length;i++){
      const [x,z]=P[i];if(z<340||z>710)continue;
      if(staticVehicleBlocked(actorBox('car',{x,z,yaw:Math.atan2(T[i][0],T[i][1])}))){
        const box=actorBox('car',{x,z,yaw:Math.atan2(T[i][0],T[i][1])}),hits=[];
        for(let j=0;j<SEGS.n;j+=4)if(CityTraffic.wallOverlap(box,...Array.from(SEGS.a.slice(j,j+4))))hits.push({index:j/4,segment:Array.from(SEGS.a.slice(j,j+4))});
        const circles=[];for(const cell of CIRC_HASH.values())for(let j=0;j<cell.length;j+=3)if(CityTraffic.circleOverlap(box,cell[j],cell[j+1],cell[j+2]))circles.push(cell.slice(j,j+3));
        throw Error(JSON.stringify({x,z,road:{pts:road.pts,w:road.w},building:isBld(x,z),water:isWater(x,z),hits,circles,runs}));
      }
      bridgeSamples++;
    }
  }
  if(bridgeSamples<60)throw Error('Insufficient bridge samples');
  startTourDrive({points:route.points,distance:route.length},'car');
  const end=sampleTourRoute(route,route.length),rx=Math.cos(end.yaw),rz=-Math.sin(end.yaw);
  addSegment(end.x-rx*2,end.z-rz*2,end.x+rx*2,end.z+rz*2);
  kbSource.keys.KeyW=true;updateDrive(.05);kbSource.reset();
  const blockedExit=!!tourDrive&&tourDrive.speed===0&&tourDriveStatus===i18n('tourExitBlocked');
  kbSource.keys.KeyS=true;
  for(let i=0;i<90;i++)updateDrive(1/60);
  kbSource.reset();
  const canReverse=!!tourDrive&&route.length-tourDrive.distance>2;
  if(!blockedExit||!canReverse)throw Error('Blocked exit failed to retain reverse control');
  window.captureBridgeQA=()=>{
    tourDrive=null;releaseDrive();setMode('orbit');inMainMenu=true;
    camera.position.set(-5.5,13.8,436.1);camera.lookAt(18,9.5,480);hours=14;setLook('london');
    document.getElementById('ui').hidden=true;labelRenderer.domElement.style.display='none';renderScene(0);
    return {triangles:scene.getObjectByName('Bridge outer parapets').geometry.index.count/3,bridgeSamples,blockedExit,canReverse};
  };
  return {ghost,beforeFade,afterFade,guideCount,runs,bridgeSamples,blockedExit,canReverse,vehicle:DRIVE.kind,pointCount:route.points.length,
    highTransparency:surface.transparent&&!surface.depthWrite&&surface.opacity<0.24,dialogGone:!document.getElementById('tour-entry')};
};
