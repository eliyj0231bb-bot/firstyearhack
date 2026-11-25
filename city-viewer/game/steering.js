import { LOOK_IDLE } from './lookOrbit.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function viewSteering(look) {
  if (look.idle >= LOOK_IDLE || Math.abs(look.yaw) < 0.025) return 0;
  return clamp(look.yaw * 1.3, -0.9, 0.9);
}

export function canDrift(held, kind, forwardSpeed) {
  return Boolean(held) && kind !== 'bike' && forwardSpeed >= 3.5;
}

// In radians per second. Faster or longer vehicles have less yaw authority.
export function limitTurnRate(rate, speed, length, drifting) {
  const speedFraction = clamp((Math.abs(speed) - 7) / 23, 0, 1);
  const sizeFactor = Math.min(1, 5 / length);
  const limit = (drifting ? 1.92 - 0.70 * speedFraction : 1.12 - 0.47 * speedFraction) * sizeFactor;
  return clamp(rate, -limit, limit);
}
