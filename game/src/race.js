// race.js: the race itself — the grid, the countdown lights, the laps,
// the positions, the clock, the results, and the marks the cars leave
// on the road (skids, smoke, sparks). Physics lives in physics.js, the
// driving in ai.js; this file decides what a lap means and who is where.

import { CARS, COUNTDOWN_SECONDS, RACE_LAPS, SKID_LIFE, STEP } from './config.js';
import { makeRng } from './rng.js';
import { collideCars, createCar, stepCar } from './physics.js';
import { driveAI } from './ai.js';
import { pointAt } from './track.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

export function createRace(track, seed = 20261203) {
  const rng = makeRng(seed);
  const race = {
    track,
    cars: [],
    phase: PHASE_TITLE,
    countdown: COUNTDOWN_SECONDS,
    lights: 0, // red lights lit, 0..3
    clockMs: 0,
    lapFlash: 0, // seconds left showing FINAL LAP / LAP 2
    lapFlashText: '',
    results: null, // [{ car, totalMs, bestLapMs }] once the player finishes
    skids: [], // { x1, y1, x2, y2, life }
    puffs: [], // { x, y, r, life, maxLife }
    sparks: [], // { x, y, vx, vy, life }
    leaderProgress: 0,
    rng,
    player: null,
    titlePan: 0,
  };
  gridCars(race);
  return race;
}

// Put the four cars on the grid: two rows behind the start line, the
// player last so the race starts as a fight through the field.
function gridCars(race) {
  const { track } = race;
  const stepLen = track.length / track.count;
  race.cars = [];
  const order = [CARS[1], CARS[2], CARS[3], CARS[0]]; // rivals first, player last
  order.forEach((def, i) => {
    const row = Math.floor(i / 2); // 0 = front row
    const col = i % 2;
    const behind = 60 + row * 62;
    const sample = track.points[(track.count - Math.round(behind / stepLen)) % track.count];
    const side = col === 0 ? -38 : 38;
    const x = sample.x + sample.nx * side;
    const y = sample.y + sample.ny * side;
    const car = createCar(def, x, y, Math.atan2(sample.ty, sample.tx));
    car.trackIndex = (track.count - Math.round(behind / stepLen)) % track.count;
    car.laneOffset = side * 0.9;
    car.wobble = race.rng() * 2 - 1;
    car.progress = -behind;
    race.cars.push(car);
    if (def.isPlayer) race.player = car;
  });
  race.leaderProgress = Math.max(...race.cars.map((c) => c.progress));
}

export function startCountdown(race) {
  gridCars(race);
  race.phase = PHASE_COUNTDOWN;
  race.countdown = COUNTDOWN_SECONDS;
  race.lights = 0;
  race.clockMs = 0;
  race.results = null;
  race.skids = [];
  race.puffs = [];
  race.sparks = [];
  race.lapFlash = 0;
}

// Crossed a gate? Crossed the line with every gate passed? Advance the
// lap, stamp the time, and tell the caller what happened.
function checkLapProgress(race, car, nowMs) {
  const gates = race.track.gates;
  const lapLen = race.track.length;
  const lapStart = (car.lap - 1) * lapLen;
  const inLap = car.progress - lapStart;
  const gateDist = [0.25, 0.5, 0.75].map((f) => f * lapLen);
  while (car.gatesPassed < 3 && inLap >= gateDist[car.gatesPassed]) {
    car.gatesPassed += 1;
  }
  if (car.gatesPassed === 3 && inLap >= lapLen) {
    const lapMs = nowMs - car.lapStart;
    car.lastLapMs = lapMs;
    if (car.bestLapMs === null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    car.lap += 1;
    car.gatesPassed = 0;
    car.lapStart = nowMs;
    if (car.lap > RACE_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = nowMs;
    }
    return 'lap';
  }
  return null;
}

function standings(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function playerPosition(race) {
  return standings(race).indexOf(race.player) + 1;
}

function spawnSkids(race, car, dt) {
  if (!car.slipping && !car.scraping) return;
  const rear = 16;
  const bx = car.x - Math.cos(car.angle) * rear;
  const by = car.y - Math.sin(car.angle) * rear;
  const px = -Math.sin(car.angle);
  const py = Math.cos(car.angle);
  for (const side of [-8, 8]) {
    const x = bx + px * side;
    const y = by + py * side;
    race.skids.push({ x1: x, y1: y, x2: x + car.vx * dt, y2: y + car.vy * dt, life: SKID_LIFE });
  }
  if (race.skids.length > 900) race.skids.splice(0, race.skids.length - 900);
  if (car.slipping && race.rng() < 0.6) {
    race.puffs.push({
      x: bx + (race.rng() - 0.5) * 14, y: by + (race.rng() - 0.5) * 14,
      r: 5 + race.rng() * 5, life: 0.7, maxLife: 0.7,
    });
  }
  if (car.scraping && race.rng() < 0.8) {
    race.sparks.push({
      x: car.x + (race.rng() - 0.5) * 20, y: car.y + (race.rng() - 0.5) * 20,
      vx: (race.rng() - 0.5) * 260, vy: (race.rng() - 0.5) * 260, life: 0.35,
    });
  }
}

function ageFx(race, dt) {
  for (const s of race.skids) s.life -= dt;
  race.skids = race.skids.filter((s) => s.life > 0);
  for (const p of race.puffs) {
    p.life -= dt;
    p.r += 26 * dt;
  }
  race.puffs = race.puffs.filter((p) => p.life > 0);
  for (const s of race.sparks) {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  race.sparks = race.sparks.filter((s) => s.life > 0);
  if (race.lapFlash > 0) race.lapFlash -= dt;
}

// One fixed step of the race. `playerInput` drives the player's car;
// `events` collects sounds and flashes for the main loop: beeps, chimes,
// the fanfare. Returns the events of this step.
export function stepRace(race, playerInput, dt = STEP) {
  const events = [];
  if (race.phase === PHASE_TITLE) {
    race.titlePan += dt;
    return events;
  }
  if (race.phase === PHASE_COUNTDOWN) {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    // One more red light each second: 1, 2, 3, then green.
    race.lights = Math.max(0, Math.min(3, 3 - Math.ceil(race.countdown) + 1));
    if (Math.ceil(race.countdown) !== before && race.countdown > 0) events.push('beep');
    if (race.countdown <= 0) {
      race.phase = PHASE_RACE;
      race.clockMs = 0;
      for (const car of race.cars) car.lapStart = 0;
      events.push('go');
    }
    return events;
  }
  if (race.phase !== PHASE_RACE) {
    ageFx(race, dt);
    return events;
  }
  race.clockMs += dt * 1000;
  const nowMs = race.clockMs;

  for (const car of race.cars) {
    if (car.finished) continue;
    const input = car.def.isPlayer
      ? playerInput
      : driveAI(car, race.track, race, race.rng);
    const wasSlipping = car.slipping;
    stepCar(car, input, race.track, dt);
    spawnSkids(race, car, dt);
    if (car.scraping && !wasSlipping) events.push('scrape');
    const lapEvent = checkLapProgress(race, car, nowMs);
    if (lapEvent === 'lap' && car.def.isPlayer) {
      if (car.lap > RACE_LAPS) events.push('fanfare');
      else {
        events.push('chime');
        race.lapFlashText = car.lap === RACE_LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
        race.lapFlash = 2.2;
      }
    }
  }
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) collideCars(race.cars[i], race.cars[j]);
  }
  race.leaderProgress = Math.max(...race.cars.map((c) => c.progress));
  ageFx(race, dt);

  if (race.player.finished && !race.results) {
    const order = standings(race);
    race.results = order.map((car) => ({
      car,
      totalMs: car.finished ? car.finishTime : null,
      bestLapMs: car.bestLapMs,
    }));
    race.phase = PHASE_FINISHED;
    events.push('fanfare');
  }
  return events;
}

// Restart the whole race from the grid.
export function restartRace(race) {
  startCountdown(race);
}

// What the results screen shows, in finishing order.
export function resultRows(race) {
  if (!race.results) return [];
  return race.results.map((row, i) => ({
    place: i + 1,
    name: row.car.def.name,
    color: row.car.def.color,
    totalMs: row.totalMs,
    bestLapMs: row.bestLapMs,
    isPlayer: row.car.def.isPlayer,
  }));
}

// The point on the circuit the title screen's camera drifts over.
export function titleCameraPoint(race) {
  const t = race.titlePan * 0.05;
  const p = pointAt(race.track, t * race.track.length);
  return { x: p.x, y: p.y };
}
