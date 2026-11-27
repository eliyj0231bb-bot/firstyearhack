const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const bridgeModule = import('../js/bridge-layout.js');
const road = (x,kind='car',w=9.4,layer=2) => ({pts:[[x,0],[x,100]],kind,w,bridge:true,layer});

test('one bridge has outer parapets, not barriers between its carriageways and footways', async () => {
  const { createBridgeBoundary } = await bridgeModule;
  const west=road(-3),east=road(3),walk=road(11,'foot',3);
  const exposed=createBridgeBoundary([west,east,walk]);
  assert.equal(exposed(west,4.7,50,0,1),false);
  assert.equal(exposed(east,-4.7,50,0,1),false);
  assert.equal(exposed(east,10.7,50,0,1),false);
  assert.equal(exposed(walk,8.9,50,0,1),false);
  assert.equal(exposed(west,-10.7,50,0,1),true);
  assert.equal(exposed(walk,13.1,50,0,1),true);
});

test('coincident edges keep one railing and separate bridge levels retain their boundaries', async () => {
  const { createBridgeBoundary,bridgeHalfWidth } = await bridgeModule;
  const first=road(0),duplicate=road(0),upper=road(0,'car',18,3);
  const exposed=createBridgeBoundary([first,duplicate,upper]);
  const edge=bridgeHalfWidth(first);
  assert.equal(exposed(first,edge,50,0,1),true);
  assert.equal(exposed(duplicate,edge,50,0,1),false);
  assert.equal(exposed(upper,bridgeHalfWidth(upper),50,0,1),true);
  const foot=road(30,'foot',3);
  assert.equal(createBridgeBoundary([first,foot])(foot,32.1,50,0,1),true);
});

test('Waterloo Bridge map records no longer put a parapet through either carriageway', async () => {
  const { createBridgeBoundary,bridgeHalfWidth } = await bridgeModule;
  const context={window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../city-data.js'),'utf8'),context);
  const city=context.window.CITY;
  const roads=city.roads.filter(r=>r.b&&city.names[r.n]==='Waterloo Bridge').map(r=>{
    const type=city.hw[r.t],kind=['primary','service'].includes(type)?'car':'foot';
    const w=kind==='car'?Math.max(12.5*.75,(r.l||1)*3.1+1):3;
    const pts=[];for(let i=0;i<r.p.length;i+=2)pts.push([r.p[i]/10,r.p[i+1]/10]);
    return {pts,kind,w,bridge:true,layer:r.ly||0};
  });
  const exposed=createBridgeBoundary(roads);
  let obsolete=0,outer=0;
  for(const r of roads)for(let i=1;i<r.pts.length;i++){
    const [ax,az]=r.pts[i-1],[bx,bz]=r.pts[i],len=Math.hypot(bx-ax,bz-az);
    if(!len)continue;
    const tx=(bx-ax)/len,tz=(bz-az)/len;
    for(let along=0;along<len;along+=3){
      const x=ax+tx*along,z=az+tz*along;
      if(z<340||z>480)continue;
      for(const side of [-1,1]){
        const ex=x-tz*side*bridgeHalfWidth(r),ez=z+tx*side*bridgeHalfWidth(r);
        if(exposed(r,ex,ez,tx,tz))outer++;else obsolete++;
        for(const motor of roads.filter(o=>o.kind==='car'))for(let j=1;j<motor.pts.length;j++){
          const [cx,cz]=motor.pts[j-1],[dx,dz]=motor.pts[j];
          const vx=dx-cx,vz=dz-cz,l2=vx*vx+vz*vz;
          const t=((ex-cx)*vx+(ez-cz)*vz)/l2;
          if(t<0||t>1)continue;
          if(Math.hypot(ex-cx-vx*t,ez-cz-vz*t)<motor.w/2-1)assert.equal(exposed(r,ex,ez,tx,tz),false);
        }
      }
    }
  }
  assert.ok(obsolete>100&&outer>30,'internal barriers removed while outer boundaries remain');
});

test('the raised Waterloo deck clears the BFI footprint and ramps continuously back to ground', async () => {
  const {createWaterlooElevation}=await bridgeModule;
  const main={...road(0),name:'Waterloo Bridge',pts:[[0,100],[0,720]]};
  const elevation=createWaterlooElevation([main]);
  assert.equal(elevation.heightAt(0,100),0);
  assert.equal(elevation.heightAt(0,720),0);
  assert.equal(elevation.heightAt(0,480),8.5);
  assert.equal(elevation.heightAt(40,480),0);
  for(let z=100;z<720;z++)assert.ok(Math.abs(elevation.heightAt(0,z+1)-elevation.heightAt(0,z))<.14);
});

test('a merging approach on the same bridge cannot leave a diagonal barrier across the road', async () => {
  const {createBridgeBoundary}=await bridgeModule;
  const main={...road(0),name:'Waterloo Bridge',raisedBridge:true};
  const merge={...road(0),name:'Waterloo Bridge',raisedBridge:true,pts:[[-25,25],[25,75]]};
  const exposed=createBridgeBoundary([main,merge]);
  assert.equal(exposed(main,7.7,57.7,0,1),false);
  assert.equal(exposed(main,7.7,10,0,1),true);
});
