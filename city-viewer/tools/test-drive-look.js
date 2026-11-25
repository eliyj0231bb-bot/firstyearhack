const { test } = require('node:test');
const assert = require('node:assert/strict');

test('mouse drag updates camera offsets and holds them before the idle timeout', async () => {
  const { LookOrbit } = await import('../game/lookOrbit.js');
  const look = new LookOrbit();
  look.drag(100, 30);
  assert.ok(look.yaw < 0);
  assert.ok(look.pitch > 0);
  const { yaw, pitch } = look;
  look.update(1 / 60);
  assert.equal(look.yaw, yaw);
  assert.equal(look.pitch, pitch);
});

test('mouse inactivity eases the camera yaw and pitch back to center', async () => {
  const { LookOrbit, LOOK_IDLE } = await import('../game/lookOrbit.js');
  const look = new LookOrbit();
  look.drag(-120, 50);
  const { yaw } = look;
  look.update(LOOK_IDLE - 1 / 60);
  assert.equal(look.yaw, yaw);
  look.update(1 / 60);
  assert.ok(look.yaw > 0 && look.yaw < yaw);
  for (let i = 0; i < 100; i++) look.update(1 / 60);
  assert.ok(Math.abs(look.yaw) < 0.01);
  assert.ok(Math.abs(look.pitch) < 0.01);
});

test('steering assist follows a recent camera offset and turning preserves the idle timer', async () => {
  const { LookOrbit, LOOK_IDLE } = await import('../game/lookOrbit.js');
  const { viewSteering } = await import('../game/steering.js');
  const look = new LookOrbit();
  assert.equal(viewSteering(look), 0);
  look.rotate(0.6, 0.1);
  look.update(0.2);
  assert.ok(viewSteering(look) > 0.5);
  look.followTurn(0.4);
  assert.ok(viewSteering(look) > 0 && viewSteering(look) < 0.3);
  assert.equal(look.idle, 0.2);
  look.update(LOOK_IDLE);
  assert.equal(viewSteering(look), 0);
});

test('drift raises the driving turn limit, while speed and vehicle length lower it', async () => {
  const { canDrift, limitTurnRate } = await import('../game/steering.js');
  assert.equal(canDrift(true, 'car', 4), true);
  assert.equal(canDrift(true, 'bike', 6), false);
  assert.equal(canDrift(true, 'car', -5), false);
  assert.equal(canDrift(true, 'car', 2), false);
  assert.equal(canDrift(false, 'car', 10), false);
  const regular = limitTurnRate(4, 8, 4.55, false);
  const drifting = limitTurnRate(4, 8, 4.55, true);
  assert.ok(regular <= 1.12);
  assert.ok(drifting > regular * 1.5);
  assert.ok(limitTurnRate(4, 30, 4.55, false) < regular);
  assert.ok(limitTurnRate(4, 8, 11.4, false) < regular);
  assert.equal(limitTurnRate(-4, 8, 4.55, false), -regular);
  assert.equal(limitTurnRate(0.2, 8, 4.55, false), 0.2);
});

test('cruise permits acceleration up to the target and eases down from boost speed', async () => {
  const { limitCruiseSpeed } = await import('../game/driveSpeed.js');
  assert.equal(limitCruiseSpeed(5.2, 5, 0.1, 'car'), 5.2);
  assert.equal(limitCruiseSpeed(10.2, 10, 0.1, 'car'), 10);
  assert.equal(limitCruiseSpeed(4.7, 4.5, 0.1, 'bike'), 4.5);
  assert.equal(limitCruiseSpeed(13, 12, 0.1, 'car'), 11.7);
  assert.equal(limitCruiseSpeed(10.2, 10.1, 0.1, 'car'), 10);
});
