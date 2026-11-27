import { limitCruiseSpeed } from './driveSpeed.js';
import { limitTurnRate } from './steering.js';

export const ROUTE_WIDTH = 7.4;
export const MAX_ROUTE_POINTS = 64;
const SAMPLE_SPACING = 1.4;
const CLEARANCE = 6.5;
const ROOF_CLEARANCE = 1.8;
const MAX_LENGTH = 12000;
const MIN_WAYPOINT_SPACING = 4;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const mix = (a, b, t) => a + (b - a) * t;
const distanceXZ = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]);
const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function validRoutePoints(points) {
  return Array.isArray(points) && points.length <= MAX_ROUTE_POINTS && points.every(point =>
    Array.isArray(point) && point.length === 3 && point.every(n => Number.isFinite(n) && Math.abs(n) <= 6000));
}

function tangent(points, index) {
  const before = points[index - 1], p = points[index], after = points[index + 1];
  const inLength = before ? distanceXZ(before, p) : 0;
  const outLength = after ? distanceXZ(p, after) : 0;
  const scale = inLength && outLength ? Math.min(inLength, outLength) : inLength || outLength;
  const x = (before ? (p[0] - before[0]) / inLength : 0) + (after ? (after[0] - p[0]) / outLength : 0);
  const z = (before ? (p[2] - before[2]) / inLength : 0) + (after ? (after[2] - p[2]) / outLength : 0);
  const length = Math.hypot(x, z) || 1;
  return [x / length * scale, z / length * scale];
}

function smoothSamples(points) {
  const tangents = points.map((_, index) => tangent(points, index));
  const samples = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const count = Math.ceil(distanceXZ(a, b) / SAMPLE_SPACING * 1.5);
    for (let j = 0; j < count; j++) {
      const t = j / count, blend = t * t * (3 - 2 * t);
      const from = t * (1 - t) ** 2, to = t * t * (t - 1);
      samples.push([
        mix(a[0], b[0], blend) + from * tangents[i][0] + to * tangents[i + 1][0],
        mix(a[1], b[1], blend),
        mix(a[2], b[2], blend) + from * tangents[i][1] + to * tangents[i + 1][1],
      ]);
    }
  }
  samples.push(points.at(-1).slice());
  return samples;
}

function sectionOverlaps(samples, distances) {
  const grid = new Map(), pairs = [];
  const reach = ROUTE_WIDTH + 0.6;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const cellX = Math.floor(p[0] / reach), cellZ = Math.floor(p[2] / reach);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const candidates = grid.get(`${cellX + dx},${cellZ + dz}`);
      if (!candidates) continue;
      for (const previous of candidates) {
        if (distances[i] - distances[previous] < ROUTE_WIDTH * 2.6) continue;
        if (distanceXZ(samples[previous], p) <= reach) pairs.push([previous, i]);
        if (pairs.length > 250000) throw new Error('routeClearance');
      }
    }
    const key = `${cellX},${cellZ}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  }
  return pairs;
}

function separateSections(samples, distances) {
  const pairs = sectionOverlaps(samples, distances);
  const last = samples.length - 1;
  // Pre-existing overpasses already have clearance. Keep later sections above
  // earlier ones wherever the original elevations would meet.
  const conflicts = pairs.map(([previous, later]) =>
    Math.abs(samples[previous][1] - samples[later][1]) < CLEARANCE);
  let raised = false;
  for (let pass = 0; pass < 4; pass++) {
    let adjusted = false;
    for (let pair = 0; pair < pairs.length; pair++) {
      const [previous, later] = pairs[pair];
      const difference = samples[later][1] - samples[previous][1];
      if (!conflicts[pair] && Math.abs(difference) >= CLEARANCE) continue;
      const lift = samples[previous][1] + CLEARANCE + 0.15 - samples[later][1];
      if (lift <= 0.01) continue;
      if (later === last) throw new Error('routeEndCrossing');
      conflicts[pair] = true;
      adjusted = raised = true;
      const center = distances[later];
      const spread = Math.max(20, lift * 5);
      const before = Math.min(spread, center - distances[previous] - ROUTE_WIDTH, center);
      const after = Math.min(spread, distances[last] - center);
      for (let i = later; i > 0 && center - distances[i] < before; i--) {
        samples[i][1] += lift * 0.5 * (1 + Math.cos(Math.PI * (center - distances[i]) / before));
      }
      for (let i = later + 1; i < last && distances[i] - center < after; i++) {
        samples[i][1] += lift * 0.5 * (1 + Math.cos(Math.PI * (distances[i] - center) / after));
      }
    }
    if (!adjusted) break;
  }
  if (pairs.some(([a, b]) => Math.abs(samples[a][1] - samples[b][1]) < CLEARANCE - 0.01)) {
    throw new Error('routeClearance');
  }
  return raised;
}

function raiseAboveRoofs(samples, distances, roofAt) {
  if (!roofAt) return false;
  const last = samples.length - 1;
  const lifts = new Float64Array(samples.length);
  const half = ROUTE_WIDTH / 2;
  let raised = false;
  for (let i = 0; i <= last; i++) {
    const [x, y, z] = samples[i];
    const previous = samples[Math.max(0, i - 1)], next = samples[Math.min(last, i + 1)];
    const yaw = Math.atan2(next[0] - previous[0], next[2] - previous[2]);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    let roof = 0;
    for (let lateral = -4; lateral <= 4; lateral++) {
      const offset = lateral * half / 4;
      roof = Math.max(roof, roofAt(x + rx * offset, z + rz * offset));
    }
    if (!roof || roof + ROOF_CLEARANCE <= y) continue;
    const lift = roof + ROOF_CLEARANCE - y;
    const center = distances[i];
    if (i === 0 || i === last || Math.min(center, distances[last] - center) < lift * 0.65) {
      throw new Error('tourGroundBlocked');
    }
    const spread = clamp(lift * 3.6, 18, 180);
    const before = Math.min(center, spread), after = Math.min(distances[last] - center, spread);
    const ramp = (index, distance, radius) => {
      const liftAt = lift * 0.5 * (1 + Math.cos(Math.PI * distance / radius));
      lifts[index] = Math.max(lifts[index], liftAt);
    };
    for (let j = i; j > 0 && center - distances[j] < before; j--) ramp(j, center - distances[j], before);
    for (let j = i + 1; j < last && distances[j] - center < after; j++) ramp(j, distances[j] - center, after);
    raised = true;
  }
  // Round the joins between adjacent ramp profiles while preserving their clearance.
  const minimum = lifts.slice();
  for (let pass = 0; pass < 3; pass++) {
    const previous = lifts.slice();
    for (let i = 1; i < last; i++) lifts[i] = Math.max(minimum[i],
      previous[i - 1] * 0.25 + previous[i] * 0.5 + previous[i + 1] * 0.25);
  }
  samples.forEach((point, i) => { point[1] += lifts[i]; });
  return raised;
}

export function buildTourRoute(waypoints, groundAt, roofAt, floorAt) {
  if (!validRoutePoints(waypoints) || waypoints.length < 2) throw new Error('routeNeedPoints');
  const points = waypoints.map(p => p.slice());
  if(floorAt)for(const point of points)point[1]=Math.max(point[1],floorAt(point[0],point[2]));
  for (const endpoint of [points[0], points.at(-1)]) endpoint[1] = groundAt(endpoint[0], endpoint[2]);
  let planLength = 0;
  for (let i = 1; i < points.length; i++) {
    const distance = distanceXZ(points[i - 1], points[i]);
    if (distance < MIN_WAYPOINT_SPACING) throw new Error('routePointsTooClose');
    planLength += distance;
  }
  if (planLength > MAX_LENGTH) throw new Error('routeTooLong');
  const samples = smoothSamples(points);
  // Previously saved ground waypoints remain usable when an actual bridge
  // deck is raised; the road cannot dip through its supporting surface.
  if(floorAt)for(const point of samples)point[1]=Math.max(point[1],floorAt(point[0],point[2]));
  const lengths = [0];
  for (let i = 1; i < samples.length; i++) lengths.push(lengths.at(-1) + distanceXZ(samples[i - 1], samples[i]));
  const raisedForRoofs = raiseAboveRoofs(samples, lengths, roofAt);
  const raised = separateSections(samples, lengths);
  const distances = [0], directions = [];
  for (let i = 0; i < samples.length; i++) {
    const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)];
    directions.push(Math.atan2(b[0] - a[0], b[2] - a[2]));
    if (i > 0) distances.push(distances.at(-1) + Math.hypot(
      distanceXZ(samples[i - 1], samples[i]), samples[i][1] - samples[i - 1][1]));
  }
  return { points, samples, distances, directions, length: distances.at(-1), raised, raisedForRoofs };
}

export function sampleTourRoute(route, distance) {
  const d = clamp(distance, 0, route.length);
  let left = 0, right = route.samples.length - 1;
  while (right - left > 1) {
    const middle = (left + right) >> 1;
    if (route.distances[middle] <= d) left = middle;
    else right = middle;
  }
  const a = route.samples[left], b = route.samples[right];
  const t = (d - route.distances[left]) / Math.max(1e-6, route.distances[right] - route.distances[left]);
  const yaw = route.directions[left] + angleDelta(route.directions[left], route.directions[right]) * t;
  return {
    x: mix(a[0], b[0], t), y: mix(a[1], b[1], t), z: mix(a[2], b[2], t), yaw,
    pitch: -Math.atan2(b[1] - a[1], distanceXZ(a, b)),
  };
}

export function createTourDrive(route, distance = 0, offset = 0, direction = 1) {
  return { route, distance: clamp(distance, 0, route.length), offset: clamp(offset, -2, 2), direction, speed: 0, heading: 0, wall: 0, automatic: false };
}

export function matchTourEntrance(route, pose, spec) {
  const speed = pose.vx * Math.sin(pose.yaw) + pose.vz * Math.cos(pose.yaw);
  if (speed <= 0.2) return null;
  for (const direction of [1, -1]) {
    const end = direction > 0 ? 0 : route.length;
    const [x, y, z] = direction > 0 ? route.samples[0] : route.samples.at(-1);
    const dx = pose.x - x, dz = pose.z - z;
    if (Math.hypot(dx, dz) > 6 || Math.abs(pose.ground - y) > 1.6) continue;
    const tangent = direction > 0 ? route.directions[0] : route.directions.at(-1);
    const progress = direction * (dx * Math.sin(tangent) + dz * Math.cos(tangent));
    if (progress < 0 || progress > Math.min(3, route.length * 0.5)) continue;
    const distance = end + direction * progress;
    const mouth = sampleTourRoute(route, distance);
    const heading = angleDelta(mouth.yaw + (direction < 0 ? Math.PI : 0), pose.yaw);
    const offset = (mouth.x - pose.x) * Math.cos(mouth.yaw) + (pose.z - mouth.z) * Math.sin(mouth.yaw);
    if (Math.abs(pose.ground - mouth.y) > 0.65 || Math.abs(heading) > 0.55) continue;
    const extent = Math.abs(Math.cos(heading)) * spec.width / 2 + Math.abs(Math.sin(heading)) * spec.length / 2;
    if (Math.abs(offset) <= ROUTE_WIDTH / 2 - extent - 0.12) return { distance, direction, offset, heading, speed };
  }
  return null;
}

export function stepTourDrive(state, dt, input, spec, canLeaveSide) {
  const { route, direction } = state;
  const current = sampleTourRoute(route, state.distance);
  const remaining = direction > 0 ? route.length - state.distance : state.distance;
  if (input.forward || input.accelerate || input.reverse || input.steer || input.handbrake || input.drift) state.automatic = false;
  if (state.automatic) {
    const curve = Math.abs(angleDelta(current.yaw, sampleTourRoute(route, state.distance + direction * 12).yaw));
    const target = Math.min(10 / (1 + curve * 1.25), Math.sqrt(5 * remaining));
    state.speed += clamp(target - state.speed, -4 * dt, 3.5 * dt);
    const ease = 1 - Math.exp(-dt * 5);
    state.heading *= 1 - ease;
    state.offset *= 1 - ease;
  } else {
    const priorSpeed = state.speed;
    if (input.reverse) state.speed -= (state.speed > 0.3 ? 15 : 3.6) * dt;
    else if (input.forward || input.accelerate) state.speed += spec.acc * (1 - Math.max(0, state.speed) / spec.max) * dt;
    else state.speed -= Math.sign(state.speed) * Math.min(Math.abs(state.speed), 2.5 * dt);
    if (input.handbrake) state.speed -= Math.sign(state.speed) * Math.min(Math.abs(state.speed), 9 * dt);
    state.speed = clamp(state.speed, -spec.rev, spec.max);
    if (input.forward && !input.accelerate && !input.reverse) state.speed = limitCruiseSpeed(state.speed, priorSpeed, dt, 'car');
    const drifting = input.drift && state.speed >= 3.5;
    const speedFactor = clamp(state.speed / 5, -1, 1);
    const turn = input.steer * speedFactor * (drifting ? 2.5 : 1.8);
    state.heading = clamp(state.heading + limitTurnRate(turn, state.speed, spec.length, drifting) * dt, -1.18, 1.18);
  }
  const forward = direction * (state.automatic ? state.speed : state.speed * Math.cos(state.heading));
  const nextDistance = state.distance + forward * dt;
  state.distance = clamp(nextDistance, 0, route.length);
  const end = forward < 0 && nextDistance <= 0 ? 'start' : forward > 0 && nextDistance >= route.length ? 'finish' : null;
  if (end && !state.automatic) {
    // Keep route control while obstructed, so reverse and steering still work.
    // Releasing an overlapping pose would make the ordinary sweep reject every move.
    if (canLeaveSide && !canLeaveSide(state,state.offset)) {
      state.speed = 0;
      return { wall: 0, finished: false, blockedExit: true };
    }
    return { wall: 0, finished: false, exit: end };
  }
  let wall = 0;
  if (!state.automatic) {
    const nextOffset = state.offset - Math.sin(state.heading) * state.speed * direction * dt;
    const extent = Math.abs(Math.cos(state.heading)) * spec.width / 2 + Math.abs(Math.sin(state.heading)) * spec.length / 2;
    const limit = Math.max(0.15, ROUTE_WIDTH / 2 - extent - 0.12);
    state.offset = clamp(nextOffset, -limit, limit);
    if (state.offset !== nextOffset) {
      if (canLeaveSide?.(state, nextOffset)) {
        state.offset = nextOffset;
        return { wall: 0, finished: false, exit: 'side' };
      }
      wall = Math.sign(nextOffset);
      if (wall !== state.wall) state.speed *= 0.87;
      state.heading = mix(state.heading, wall * direction * Math.sign(state.speed || 1) * 0.25, 0.85);
    } else if (!input.steer) {
      state.heading *= Math.exp(-dt * 2.2);
    }
  }
  state.wall = wall;
  const finished = state.distance === (direction > 0 ? route.length : 0) && forward * direction >= 0;
  if (finished) { state.speed = 0; state.automatic = false; }
  return { wall, finished };
}
