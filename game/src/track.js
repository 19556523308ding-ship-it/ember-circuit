// track.js: the circuit as a sampled centreline. Control points go through
// a closed Catmull-Rom spline, then the loop is sampled into even steps so
// every later question — where am I, how far along, how sharp is the road
// ahead — is a table lookup instead of geometry.

import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the closed spline into TRACK_SAMPLES evenly spaced points.
function sampleCentreline() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  const per = 24; // spline steps per control segment before resampling
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k += 1) raw.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  // Resample by arc length so neighbours are evenly spaced.
  const cum = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[cum.length - 1];
  const step = total / TRACK_SAMPLES;
  const out = [];
  let j = 0;
  for (let i = 0; i < TRACK_SAMPLES; i += 1) {
    const target = i * step;
    while (j < cum.length - 2 && cum[j + 1] < target) j += 1;
    const a = raw[j % raw.length];
    const b = raw[(j + 1) % raw.length];
    const seg = cum[j + 1] - cum[j] || 1;
    const f = (target - cum[j]) / seg;
    out.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dist: target });
  }
  return { points: out, length: total };
}

export function buildTrack() {
  const { points, length } = sampleCentreline();
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    points[i].tx = tx;
    points[i].ty = ty;
    points[i].nx = -ty;
    points[i].ny = tx;
  }
  // Curvature ahead: the angle change over a short window, per unit length.
  const window = 12;
  for (let i = 0; i < n; i += 1) {
    const a = points[(i - window + n) % n];
    const b = points[(i + window) % n];
    const angA = Math.atan2(a.ty, a.tx);
    const angB = Math.atan2(b.ty, b.tx);
    let d = angB - angA;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    points[i].curvature = d / (window * 2 * (length / n));
  }
  return {
    points,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    count: n,
    // Gates a car must pass, in order, before a lap counts: quarter marks.
    gates: [0.25, 0.5, 0.75].map((f) => Math.floor(f * n)),
    startIndex: 0,
  };
}

// The centreline point at a distance s along the lap (wraps).
export function pointAt(track, s) {
  const n = track.count;
  const stepLen = track.length / n;
  const wrapped = ((s % track.length) + track.length) % track.length;
  return track.points[Math.floor(wrapped / stepLen) % n];
}

// Nearest centreline sample to (x, y), searching a window around a hint
// index so a car never snaps to the far side of the loop. Returns the
// sample index, the signed lateral offset (positive = left of travel)
// and the distance along the lap.
export function nearestOnTrack(track, x, y, hint) {
  const n = track.count;
  const span = 48;
  let best = -1;
  let bestD2 = Infinity;
  for (let k = -span; k <= span; k += 1) {
    const i = ((hint + k) % n + n) % n;
    const p = track.points[i];
    const dx = x - p.x;
    const dy = y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const p = track.points[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, lateral, dist: p.dist };
}

// How sharp the road is a distance ahead of sample i (0 = straight).
// The AI brakes on this number; the renderer colours curbs by it.
export function curvatureAhead(track, index, aheadUnits) {
  const stepLen = track.length / track.count;
  const ahead = Math.round(aheadUnits / stepLen);
  let worst = 0;
  for (let k = 0; k <= ahead; k += 8) {
    const c = Math.abs(track.points[(index + k) % track.count].curvature);
    if (c > worst) worst = c;
  }
  return worst;
}
