// ai.js: the rival drivers — and the autopilot that drives the player's
// car in the screenshot scenes. Each one chases a point up the road,
// brakes for the corner it can see coming, and keeps a lane of its own
// so the pack spreads across the track instead of single-filing.
//
// The target speed comes from the curvature ahead: slow for the hairpin,
// flat out down the straight. Rubber-banding keeps the field close for
// a whole race: a car far behind the leader gains a little, a car far
// ahead gives a little back.

import { curvatureAhead } from './track.js';

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

// How fast this corner lets you go: v = sqrt(a / curvature), the speed
// where the road's sideways grip just holds the car. A hairpin reads
// near 170, a sweeper reads flat out.
function cornerSpeed(curvature) {
  return Math.max(165, Math.min(660, Math.sqrt(600 / Math.max(curvature, 0.00001))));
}

export function driveAI(car, track, race, rng) {
  const n = track.count;
  const stepLen = track.length / n;
  // Look ahead further the faster we go.
  const speed = Math.abs(car.speed);
  const lookUnits = 130 + speed * 0.42;
  const lookSamples = Math.max(6, Math.round(lookUnits / stepLen));
  const ahead = track.points[(car.trackIndex + lookSamples) % n];
  // Each car holds its own lane across the road.
  const lane = car.laneOffset ?? 0;
  const tx = ahead.x + ahead.nx * lane;
  const ty = ahead.y + ahead.ny * lane;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  const steer = Math.max(-1, Math.min(1, angleDiff(car.angle, wantAngle) * 2.1));

  // Brake for the worst corner in the next stretch of road.
  const curve = curvatureAhead(track, car.trackIndex, lookUnits + 130);
  let target = cornerSpeed(curve) * car.def.grip;
  // Rubber-band: stay within a few car lengths of the pack.
  const leader = race.leaderProgress;
  if (leader !== undefined) {
    const gap = leader - car.progress;
    if (gap > 500) target *= 1.07;
    else if (gap < -500) target *= 0.95;
  }
  // A little human wobble so the four lines never sit on top of each other.
  target *= 1 + (car.wobble ?? 0) * 0.02;

  let throttle = 0;
  let brake = 0;
  if (speed < target) throttle = 1;
  else if (speed > target + 26) brake = 1;
  else throttle = 0.35;

  // If the nose points away from the road, stop digging the hole: back
  // off, steer back, and rejoin instead of spinning in the grass.
  const facing = Math.cos(angleDiff(car.angle, Math.atan2(track.points[car.trackIndex].ty, track.points[car.trackIndex].tx)));
  if (facing < 0.3 && speed < 90) {
    return { throttle: 0, brake: 0, steer: Math.sign(angleDiff(car.angle, wantAngle)) || 1, handbrake: false };
  }
  void rng;
  return { throttle, brake, steer, handbrake: false };
}
