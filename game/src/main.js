// main.js: the wiring. Build the track, start the race, run the fixed
// step loop, and turn key presses and clicks into race actions. In
// screenshot mode (?shot=...) it stages one scene, paints one frame and
// stops — the frame is the screenshot, and __shotReady tells the
// screenshot script it is painted.

import { STEP } from './config.js';
import { buildTrack } from './track.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import {
  PHASE_RACE, PHASE_TITLE,
  createRace, restartRace, startCountdown, stepRace,
} from './race.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 20261203);

function fitCanvas() {
  canvas.width = 1280;
  canvas.height = 720;
}
fitCanvas();

const track = buildTrack();
const race = createRace(track, seed);
const audio = createAudio();
const input = createInput(canvas);
input.onFirstGesture(() => audio.unlock());

let paused = false;
let last = performance.now();
let acc = 0;

function playEvents(events) {
  for (const e of events) {
    if (e === 'beep') audio.beep(false);
    else if (e === 'go') audio.beep(true);
    else if (e === 'chime') audio.lapChime();
    else if (e === 'scrape') audio.scrape();
    else if (e === 'fanfare') audio.fanfare();
  }
}

function handleKeys() {
  if (input.pressed('p') || input.pressed('P')) {
    if (race.phase === PHASE_RACE || paused) {
      paused = !paused;
      input.keys.delete('p');
      input.keys.delete('P');
    }
  }
  if (input.pressed('m') || input.pressed('M')) {
    audio.toggleMute();
    input.keys.delete('m');
    input.keys.delete('M');
  }
  if (input.pressed('r') || input.pressed('R')) {
    if (race.phase !== PHASE_TITLE) {
      restartRace(race);
      paused = false;
    }
    input.keys.delete('r');
    input.keys.delete('R');
  }
  if (race.phase === PHASE_TITLE && (input.pressed('Enter') || input.pressed(' '))) {
    startCountdown(race);
    input.keys.delete('Enter');
    input.keys.delete(' ');
  }
}

function handleClicks() {
  const clicks = input.takeClicks();
  if (clicks.length === 0) return;
  if (race.phase === PHASE_TITLE) {
    startCountdown(race);
    return;
  }
  if (race.phase === PHASE_FINISHED) {
    restartRace(race);
  }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleKeys();
  handleClicks();
  if (!paused) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      const events = stepRace(race, input.drive(), STEP);
      playEvents(events);
    }
  }
  if (race.phase === PHASE_RACE && !paused) {
    const speedNorm = Math.min(1, Math.abs(race.player.speed) / 640);
    audio.engine(speedNorm, race.player.slipping);
  } else {
    audio.engineOff();
  }
  render(ctx, race, canvas.width, canvas.height, paused);
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot mode: stage the scene, paint it once, and stop. No
  // input, no audio, no animation loop — the frame is deterministic.
  stageShot(shotName, race);
  render(ctx, race, canvas.width, canvas.height, false);
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
