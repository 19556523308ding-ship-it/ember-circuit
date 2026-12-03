// shots.js: the four screenshot scenes behind ?shot=cover|start|drift|
// finish. Each one plays the real race forward from the grid with the
// same physics and the same AI that drives the rivals — the player's car
// is autopiloted too, so the frame is what a real race looks like —
// then freezes it. The same seed always gives the same frame, and every
// number on screen (lap, speed, position, time) comes from that race,
// so a screenshot can never show a lap the car did not drive.
//
// Scenes:
//   start  — the grid under the third red light, engines held.
//   cover  — mid-race, lap 2, the pack fighting through the S-curves.
//   drift  — the player sliding through the hairpin, smoke and skid.
//   finish — the player across the line, results on screen.

import { STEP } from './config.js';
import { driveAI } from './ai.js';
import { PHASE_COUNTDOWN, PHASE_RACE, startCountdown, stepRace } from './race.js';

const SAMPLE = STEP;

// Run the race forward for `seconds` of simulated time, autopiloting the
// player's car exactly like a rival. Stops early when `stopWhen` says so.
function simulate(race, seconds, stopWhen) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const input = driveAI(race.player, race.track, race, race.rng);
    stepRace(race, input, SAMPLE);
    if (stopWhen && stopWhen(race)) return true;
  }
  return false;
}

// Where the S-curves run: the middle of lap 2, the pack still together.
function inSCurves(race) {
  const p = race.player;
  const lapLen = race.track.length;
  const inLap = p.progress - (p.lap - 1) * lapLen;
  return p.lap === 2 && inLap > 0.3 * lapLen && inLap < 0.7 * lapLen;
}

// The hairpin entry: the last stretch of lap 1, the tight left at the
// bottom of the loop.
function atHairpin(race) {
  const p = race.player;
  const lapLen = race.track.length;
  const inLap = p.progress - (p.lap - 1) * lapLen;
  return p.lap === 1 && inLap > 0.86 * lapLen && inLap < 0.97 * lapLen;
}

// Stage one scene on a fresh race and return the phase the renderer
// should draw. The caller paints one frame and sets __shotReady.
export function stageShot(name, race) {
  startCountdown(race);
  // Skip the lights: jump straight to green.
  race.phase = PHASE_RACE;
  race.clockMs = 0;
  for (const car of race.cars) car.lapStart = 0;

  if (name === 'start') {
    // Back on the grid, third light lit, about to go.
    startCountdown(race);
    race.countdown = 0.4;
    race.lights = 3;
    race.phase = PHASE_COUNTDOWN;
    return { phase: PHASE_COUNTDOWN };
  }
  if (name === 'drift') {
    // Race to the hairpin, then a short handbrake slide through it: long
    // enough for smoke and skid marks, short enough to stay on the road.
    simulate(race, 90, atHairpin);
    for (let i = 0; i < 12; i += 1) {
      stepRace(race, { throttle: 0.65, brake: 0, steer: -1, handbrake: true }, SAMPLE);
    }
    return { phase: PHASE_RACE };
  }
  if (name === 'finish') {
    simulate(race, 400, () => race.player.finished);
    return { phase: race.phase };
  }
  // cover: race on until lap 2 in the S-curves.
  simulate(race, 200, inSCurves);
  return { phase: PHASE_RACE };
}
