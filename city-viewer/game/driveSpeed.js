const CAR_CRUISE_SPEED = 10;
const BIKE_CRUISE_SPEED = 4.5;
const CRUISE_DECELERATION = 3;

export function limitCruiseSpeed(speed, previousSpeed, dt, kind) {
  const target = kind === 'bike' ? BIKE_CRUISE_SPEED : CAR_CRUISE_SPEED;
  const limit = Math.max(target, previousSpeed - CRUISE_DECELERATION * dt);
  return Math.min(speed, limit);
}
