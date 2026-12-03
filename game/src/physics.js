// physics.js: one car, one step. Arcade, not simulation: the velocity is
// split into forward and sideways parts every step, the road grips the
// sideways part hard and the grass barely does, and steering hard at speed
// slides the tail out on purpose — that slide is the drift the game is
// about, and it writes the skid marks.

import { STEP } from './config.js';
import { nearestOnTrack } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 22;
const BRAKE = 1500;
const REVERSE_TOP = 190;
const STEER_RATE = 2.7; // radians per second at full lock, low speed
const DRIFT_SLIP = 0.42; // sideways grip left while handbraking / sliding

export function createCar(def, x, y, angle) {
  return {
    def,
    x, y, angle,
    vx: 0, vy: 0,
    steer: 0, // smoothed steering, -1..1, for the front wheels' drawing
    speed: 0, // forward speed, signed
    lateralSpeed: 0,
    slipping: false,
    offTrack: false,
    scraping: false,
    trackIndex: 0,
    trackDist: 0,
    lateral: 0,
    progress: 0, // unwrapped distance along the lap, from the start line
    gatesPassed: 0,
    lap: 1,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lastLapMs: null,
    bestLapMs: null,
  };
}

// One fixed step. `input` is { throttle 0..1, brake 0..1, steer -1..1,
// handbrake bool }. `track` is the built track. Returns nothing; the car
// carries its flags for the renderer and the sound.
export function stepCar(car, input, track, dt = STEP) {
  const def = car.def;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  // Split velocity into forward and sideways parts.
  let forward = car.vx * fx + car.vy * fy;
  let sideways = -car.vx * fy + car.vy * fx;

  const onGrass = Math.abs(car.lateral) > track.halfWidth;
  car.offTrack = onGrass;
  const grip = def.grip * (onGrass ? 0.55 : 1);
  const wantDrift = input.handbrake || (Math.abs(input.steer) > 0.85 && Math.abs(forward) > 320);
  car.slipping = wantDrift && Math.abs(forward) > 200;

  // Engine and brake along the nose.
  if (input.throttle > 0) forward += def.accel * input.throttle * dt * (onGrass ? 0.55 : 1);
  if (input.brake > 0) {
    if (forward > 20) forward -= BRAKE * input.brake * dt;
    else forward -= def.accel * 0.55 * input.brake * dt; // reverse
  }
  // Drag and rolling resistance, worse off the road.
  const drag = onGrass ? 0.0016 : 0.00045;
  forward -= forward * drag * Math.abs(forward) * dt * 60 * 0.016;
  forward -= forward * (onGrass ? 0.55 : 0.12) * dt;
  const top = def.topSpeed * (onGrass ? 0.62 : 1);
  if (forward > top) forward = top;
  if (forward < -REVERSE_TOP) forward = -REVERSE_TOP;

  // Steering: the nose turns faster the slower you go, and barely at a
  // standstill. A slide keeps the nose turning while the tail steps out.
  const steerAuthority = Math.min(1, Math.abs(forward) / 140) * (forward < 0 ? -1 : 1);
  const targetSteer = input.steer * steerAuthority;
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 9);
  const slideFactor = car.slipping ? 1.35 : 1;
  car.angle += car.steer * STEER_RATE * slideFactor * dt * Math.min(1, Math.abs(forward) / 260 + 0.25);

  // Sideways grip: the road eats lateral speed, a drift only half does.
  const gripRate = car.slipping ? 3.2 * grip : 11 * grip;
  sideways -= sideways * Math.min(1, gripRate * dt);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * forward - nfy * sideways;
  car.vy = nfy * forward + nfx * sideways;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = forward;
  car.lateralSpeed = sideways;

  // Where am I on the circuit? Keep the hint moving so the search window
  // follows the car around the loop instead of jumping across it.
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  const prevIndex = car.trackIndex;
  car.trackIndex = near.index;
  car.trackDist = near.dist;
  car.lateral = near.lateral;

  // Unwrap the sample index into a lap distance that only ever grows
  // while the car goes the right way round.
  let delta = near.index - prevIndex;
  const n = track.count;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  if (Math.abs(delta) < n / 4) car.progress += delta * (track.length / n);

  // The wall: past the grass verge the car scrapes back onto the road.
  const wallAt = track.halfWidth + 26;
  car.scraping = false;
  if (Math.abs(car.lateral) > wallAt) {
    const p = track.points[near.index];
    const over = Math.abs(car.lateral) - wallAt;
    const side = car.lateral > 0 ? 1 : -1;
    car.x -= p.nx * side * over;
    car.y -= p.ny * side * over;
    const outward = car.vx * p.nx * side + car.vy * p.ny * side;
    if (outward > 0) {
      car.vx -= p.nx * side * outward * 1.4;
      car.vy -= p.ny * side * outward * 1.4;
    }
    car.vx *= 0.86;
    car.vy *= 0.86;
    car.scraping = true;
    const fixed = nearestOnTrack(track, car.x, car.y, car.trackIndex);
    car.lateral = fixed.lateral;
  }
}

// Two cars that meet push apart and trade a little speed, so the pack
// fights instead of ghosting through each other.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = CAR_LENGTH * 0.82;
  if (d >= min || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const imp = -rel * 0.4;
    a.vx -= nx * imp;
    a.vy -= ny * imp;
    b.vx += nx * imp;
    b.vy += ny * imp;
  }
}
