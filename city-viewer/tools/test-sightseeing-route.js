const { test } = require('node:test');
const assert = require('node:assert/strict');

const ground = () => 0.2;
const car = { length: 4.55, width: 2.25, max: 36, rev: 9, acc: 8.5 };
const manual = { forward: false, accelerate: false, reverse: false, steer: 0, handbrake: false, drift: false };

test('route preserves ordered air points and snaps the start and finish to their surfaces', async () => {
  const { buildTourRoute, sampleTourRoute } = await import('../game/sightseeingRoute.js');
  const waypoints = [[0, 42, 0], [0, 60, 80], [25, 25, 150], [50, 12, 210]];
  const route = buildTourRoute(waypoints, (x, z) => z === 0 ? 2 : 5);
  assert.equal(sampleTourRoute(route, 0).y, 2);
  assert.equal(sampleTourRoute(route, route.length).y, 5);
  assert.ok(route.samples.some(([x, y, z]) => x === 0 && y === 60 && z === 80));
  assert.ok(route.samples.some(([x, y, z]) => x === 25 && y === 25 && z === 150));
  assert.ok(route.length > 210);
  assert.equal(waypoints[0][1], 42);
  assert.ok(route.distances.every((d, i) => i === 0 || d > route.distances[i - 1]));
});

test('later sections rise at a self crossing while both ground endpoints are preserved', async () => {
  const { buildTourRoute } = await import('../game/sightseeingRoute.js');
  const route = buildTourRoute([[-65, 0, -60], [65, 0, 60], [75, 0, -60], [-65, 0, 60]], ground);
  assert.equal(route.samples[0][1], 0.2);
  assert.equal(route.samples.at(-1)[1], 0.2);
  assert.ok(route.raised);
  let checked = 0;
  for (let i = 0; i < route.samples.length; i++) {
    for (let j = i + 1; j < route.samples.length; j++) {
      if (route.distances[j] - route.distances[i] < 30) continue;
      const [ax, ay, az] = route.samples[i], [bx, by, bz] = route.samples[j];
      if (Math.hypot(ax - bx, az - bz) > 6.5) continue;
      assert.ok(by - ay >= 6.48);
      checked++;
    }
  }
  assert.ok(checked > 5);
});

test('too-close points and overlapping ground endpoints get actionable errors', async () => {
  const { buildTourRoute } = await import('../game/sightseeingRoute.js');
  assert.throws(() => buildTourRoute([[0, 0, 0], [0, 50, 0]], ground), /routePointsTooClose/);
  assert.throws(() => buildTourRoute([[0, 0, 0], [0, 20, 70], [60, 20, 70], [0, 0, 0]], ground), /routeEndCrossing/);
});

test('roof ramps clear a building at the edge of the lane and keep both ends on the ground', async () => {
  const { buildTourRoute } = await import('../game/sightseeingRoute.js');
  const roof = (x, z) => x < -2 && x > -4 && z > 74 && z < 95 ? 22 : 0;
  const route = buildTourRoute([[0, 0, 0], [0, 0, 170]], ground, roof);
  assert.equal(route.raisedForRoofs, true);
  assert.equal(route.samples[0][1], 0.2);
  assert.equal(route.samples.at(-1)[1], 0.2);
  const overRoof = route.samples.filter(([, , z]) => z > 74 && z < 95);
  assert.ok(overRoof.length > 10 && overRoof.every(([, y]) => y >= 23.8));
  assert.ok(route.samples.some(([, y, z]) => z > 40 && z < 70 && y > 2 && y < 23.8));
  assert.throws(() => buildTourRoute([[0, 0, 0], [0, 0, 100]], ground, (x, z) => z < 2 ? 10 : 0), /tourGroundBlocked/);
});

test('a side-wall collision retains forward motion and redirects the vehicle inward', async () => {
  const { buildTourRoute, createTourDrive, stepTourDrive } = await import('../game/sightseeingRoute.js');
  const route = buildTourRoute([[0, 0, 0], [0, 0, 240]], ground);
  const drive = createTourDrive(route, 10, -1.7);
  drive.speed = 8;
  drive.heading = 0.5;
  const start = drive.distance;
  const result = stepTourDrive(drive, 0.05, { ...manual, forward: true, steer: 1 }, car);
  assert.equal(result.wall, -1);
  assert.ok(drive.speed > 6 && drive.speed < 8);
  assert.ok(drive.heading < 0);
  assert.ok(drive.distance > start);
  for (let i = 0; i < 180; i++) stepTourDrive(drive, 1 / 60, { ...manual, forward: true, steer: 1 }, car);
  assert.ok(drive.distance > start + 14);
  assert.ok(drive.speed > 0);
});

test('only moving vehicles aligned with either ground entrance transfer to the route', async () => {
  const { buildTourRoute, matchTourEntrance, sampleTourRoute } = await import('../game/sightseeingRoute.js');
  const route = buildTourRoute([[0, 0, 0], [0, 18, 80], [30, 0, 160]], ground);
  const carPose = { x: -0.8, z: -12, ground: 0.2, yaw: 0, vx: 0, vz: 7 };
  assert.equal(matchTourEntrance(route, carPose, car), null);
  const crossing = { ...carPose, z: 0.3 };
  const entry = matchTourEntrance(route, crossing, car);
  assert.equal(entry.direction, 1);
  assert.equal(entry.speed, 7);
  assert.ok(Math.abs(entry.offset - 0.8) < 0.03);
  for (const rejected of [{ vz: 0 }, { vz: -7 }, { ground: 1.3 }, { z: 6 }, { x: 3.2 }, { yaw: 1.3 }]) {
    assert.equal(matchTourEntrance(route, { ...crossing, ...rejected }, car), null);
  }
  const end = sampleTourRoute(route, route.length - 0.3);
  const yaw = end.yaw + Math.PI;
  const returnEntry = matchTourEntrance(route, { x: end.x, z: end.z, ground: end.y, yaw, vx: 7 * Math.sin(yaw), vz: 7 * Math.cos(yaw) }, car);
  assert.equal(returnEntry.direction, -1);
  assert.ok(returnEntry.distance > route.length - 1);
});

test('manual driving retains speed when leaving either end or a ground-level side', async () => {
  const { buildTourRoute, createTourDrive, stepTourDrive } = await import('../game/sightseeingRoute.js');
  const route = buildTourRoute([[0, 0, 0], [0, 0, 80]], ground);
  for (const [distance, direction, end] of [[79.8, 1, 'finish'], [0.2, -1, 'start']]) {
    const drive = createTourDrive(route, distance, 0, direction);
    drive.speed = 8;
    const motion = stepTourDrive(drive, 0.05, manual, car);
    assert.equal(motion.exit, end);
    assert.ok(drive.speed > 7);
  }
  const side = createTourDrive(route, 15, -1.6);
  side.heading = 0.65;
  side.speed = 8;
  const motion = stepTourDrive(side, 0.05, manual, car, () => true);
  assert.equal(motion.exit, 'side');
  assert.ok(side.speed > 7);
});

test('automatic cruise follows the track and stops at the endpoint or when the driver takes over', async () => {
  const { buildTourRoute, createTourDrive, stepTourDrive } = await import('../game/sightseeingRoute.js');
  const route = buildTourRoute([[0, 0, 0], [35, 14, 50], [80, 0, 85]], ground);
  const drive = createTourDrive(route, 0, 1);
  drive.automatic = true;
  for (let i = 0; i < 2200 && drive.automatic; i++) stepTourDrive(drive, 1 / 60, manual, car);
  assert.equal(drive.distance, route.length);
  assert.equal(drive.speed, 0);
  assert.equal(drive.automatic, false);
  assert.ok(Math.abs(drive.offset) < 0.01);
  const interrupted = createTourDrive(route, 10);
  interrupted.automatic = true;
  stepTourDrive(interrupted, 1 / 60, { ...manual, reverse: true }, car);
  assert.equal(interrupted.automatic, false);
  const returning = createTourDrive(route, route.length, 0, -1);
  returning.automatic = true;
  let result;
  for (let i = 0; i < 2200 && returning.automatic; i++) result = stepTourDrive(returning, 1 / 60, manual, car);
  assert.equal(returning.distance, 0);
  assert.equal(returning.speed, 0);
  assert.equal(result.finished, true);
});

test('an obstructed route exit retains control so the driver can reverse and retry', async () => {
  const { buildTourRoute, createTourDrive, stepTourDrive } = await import('../game/sightseeingRoute.js');
  const route=buildTourRoute([[0,0,0],[0,0,80]],ground);
  for(const direction of [1,-1]){
    const state=createTourDrive(route,direction>0?79.9:.1,0,direction);
    state.speed=8;
    const blocked=stepTourDrive(state,.05,{...manual,forward:true},car,()=>false);
    assert.equal(blocked.exit,undefined);
    assert.equal(blocked.blockedExit,true);
    assert.equal(state.speed,0);
    const endpoint=state.distance;
    for(let i=0;i<60;i++)stepTourDrive(state,1/60,{...manual,reverse:true},car,()=>false);
    assert.ok((endpoint-state.distance)*direction>1);
    state.distance=direction>0?79.9:.1;state.speed=8;
    assert.equal(stepTourDrive(state,.05,manual,car,()=>true).exit,direction>0?'finish':'start');
  }
});

test('old ground waypoints adapt to an elevated bridge without dipping below the deck', async () => {
  const {buildTourRoute}=await import('../game/sightseeingRoute.js');
  const saved=[[0,0,0],[0,.1,20],[0,32,80],[0,.1,160],[0,0,180]];
  const original=JSON.stringify(saved);
  const route=buildTourRoute(saved,()=>8.5,undefined,()=>8.5);
  assert.ok(route.samples.every(point=>point[1]>=8.5));
  assert.equal(route.points[1][1],8.5);
  assert.equal(JSON.stringify(saved),original);
});
