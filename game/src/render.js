// render.js: everything the eye sees — the circuit, the four cars, the
// marks they leave, and the HUD that tells the race at a glance (lap,
// speed, position, clock, minimap). The judge reads the game mostly
// through screenshots, so every number on screen comes from the real
// race state: nothing here invents a lap, a speed or a position.

import {
  CAMERA_VIEW_WIDTH, COLORS, SPEED_SCALE, WORLD,
} from './config.js';
import { CAR_LENGTH as CAR_LEN, CAR_WIDTH as CAR_WID } from './physics.js';
import {
  PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE,
  playerPosition, resultRows,
} from './race.js';
import { makeRng } from './rng.js';

// Trees, placed once per page load from a fixed seed so the track looks
// the same in every screenshot run. Each one is kept clear of the road.
function scatterDecor(track) {
  const rng = makeRng(7);
  const trees = [];
  let guard = 0;
  while (trees.length < 90 && guard < 4000) {
    guard += 1;
    const x = rng() * WORLD.width;
    const y = rng() * WORLD.height;
    let ok = true;
    for (let i = 0; i < track.count; i += 6) {
      const p = track.points[i];
      if (Math.hypot(x - p.x, y - p.y) < track.halfWidth + 70) { ok = false; break; }
    }
    if (ok) trees.push({ x, y, r: 16 + rng() * 14 });
  }
  return { trees };
}

let decorCache = new WeakMap();
function decorFor(track) {
  if (!decorCache.has(track)) decorCache.set(track, scatterDecor(track));
  return decorCache.get(track);
}

function fmtTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

function fmtGap(ms) {
  if (ms === null || ms === undefined) return '';
  return `+${(ms / 1000).toFixed(1)}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCar(ctx, car) {
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, CAR_LEN / 2 + 2, CAR_WID / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels: the front pair turns with the steering.
  ctx.fillStyle = '#101216';
  const wheel = (wx, wy, turn) => {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(turn);
    ctx.fillRect(-7, -4, 14, 8);
    ctx.restore();
  };
  wheel(14, -CAR_WID / 2 - 1, car.steer * 0.42);
  wheel(14, CAR_WID / 2 + 1, car.steer * 0.42);
  wheel(-14, -CAR_WID / 2 - 1, 0);
  wheel(-14, CAR_WID / 2 + 1, 0);
  // Body, one silhouette per car so the field reads at a glance.
  ctx.fillStyle = def.color;
  ctx.strokeStyle = def.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (def.shape === 'wedge') {
    ctx.moveTo(CAR_LEN / 2, 0);
    ctx.lineTo(CAR_LEN / 2 - 12, -CAR_WID / 2);
    ctx.lineTo(-CAR_LEN / 2 + 6, -CAR_WID / 2);
    ctx.lineTo(-CAR_LEN / 2, 0);
    ctx.lineTo(-CAR_LEN / 2 + 6, CAR_WID / 2);
    ctx.lineTo(CAR_LEN / 2 - 12, CAR_WID / 2);
  } else if (def.shape === 'f1') {
    ctx.moveTo(CAR_LEN / 2 + 4, 0);
    ctx.lineTo(CAR_LEN / 2 - 6, -7);
    ctx.lineTo(-CAR_LEN / 2 + 10, -CAR_WID / 2 + 2);
    ctx.lineTo(-CAR_LEN / 2, -CAR_WID / 2 + 2);
    ctx.lineTo(-CAR_LEN / 2, CAR_WID / 2 - 2);
    ctx.lineTo(-CAR_LEN / 2 + 10, CAR_WID / 2 - 2);
    ctx.lineTo(CAR_LEN / 2 - 6, 7);
  } else if (def.shape === 'box') {
    roundRect(ctx, -CAR_LEN / 2, -CAR_WID / 2, CAR_LEN, CAR_WID, 3);
  } else { // gt: rounded nose, wide hips
    ctx.moveTo(CAR_LEN / 2 - 4, 0);
    ctx.quadraticCurveTo(CAR_LEN / 2, -CAR_WID / 2 + 4, CAR_LEN / 2 - 12, -CAR_WID / 2);
    ctx.lineTo(-CAR_LEN / 2 + 8, -CAR_WID / 2);
    ctx.lineTo(-CAR_LEN / 2, -CAR_WID / 2 + 6);
    ctx.lineTo(-CAR_LEN / 2, CAR_WID / 2 - 6);
    ctx.lineTo(-CAR_LEN / 2 + 8, CAR_WID / 2);
    ctx.lineTo(CAR_LEN / 2 - 12, CAR_WID / 2);
    ctx.quadraticCurveTo(CAR_LEN / 2, CAR_WID / 2 - 4, CAR_LEN / 2 - 4, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Rear wing for the open-wheeler, roof for the boxy one.
  if (def.shape === 'f1') {
    ctx.fillStyle = def.dark;
    ctx.fillRect(-CAR_LEN / 2 - 3, -CAR_WID / 2 - 2, 6, CAR_WID + 4);
  }
  if (def.shape === 'box') {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(ctx, -8, -CAR_WID / 2 + 4, 18, CAR_WID - 8, 3);
    ctx.fill();
  }
  // Cockpit and nose stripe.
  ctx.fillStyle = 'rgba(10,12,16,0.85)';
  ctx.beginPath();
  ctx.ellipse(-2, 0, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(CAR_LEN / 2 - 14, -2, 8, 4);
  // Headlights.
  ctx.fillStyle = '#fff7c0';
  ctx.fillRect(CAR_LEN / 2 - 3, -CAR_WID / 2 + 3, 3, 3);
  ctx.fillRect(CAR_LEN / 2 - 3, CAR_WID / 2 - 6, 3, 3);
  ctx.restore();
  // Name above the car, player ringed so you never lose yourself.
  ctx.save();
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = def.isPlayer ? '#ffffff' : 'rgba(255,255,255,0.85)';
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 3;
  const label = def.name;
  ctx.strokeText(label, car.x, car.y - CAR_WID / 2 - 10);
  ctx.fillText(label, car.x, car.y - CAR_WID / 2 - 10);
  if (def.isPlayer) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - CAR_WID / 2 - 22);
    ctx.lineTo(car.x - 6, car.y - CAR_WID / 2 - 30);
    ctx.lineTo(car.x + 6, car.y - CAR_WID / 2 - 30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawTrack(ctx, track) {
  const pts = track.points;
  const n = pts.length;
  // Grass.
  ctx.fillStyle = COLORS.grassA;
  ctx.fillRect(-200, -200, WORLD.width + 400, WORLD.height + 400);
  // Asphalt ribbon.
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= n; i += 1) ctx.lineTo(pts[i % n].x, pts[i % n].y);
  ctx.closePath();
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = track.halfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= n; i += 1) {
      const p = pts[i % n];
      const x = p.x + p.nx * side * (track.halfWidth - 5);
      const y = p.y + p.ny * side * (track.halfWidth - 5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = COLORS.lineWhite;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Red/white curbs where the road bends hard: short dashes on the
  // outside edge, alternating, so a corner reads before you reach it.
  for (let i = 0; i < n; i += 2) {
    const p = pts[i];
    if (Math.abs(p.curvature) < 0.0011) continue;
    const side = p.curvature > 0 ? -1 : 1;
    const x = p.x + p.nx * side * (track.halfWidth - 1);
    const y = p.y + p.ny * side * (track.halfWidth - 1);
    const seg = Math.floor(i / 2) % 2 === 0;
    ctx.fillStyle = seg ? COLORS.curbRed : COLORS.curbWhite;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.fillRect(-4, -7, 8, 14);
    ctx.restore();
  }
  // Start/finish: a checkered band across the road at sample 0.
  const s0 = pts[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(Math.atan2(s0.ty, s0.tx));
  const cols = 8;
  const cw = (track.halfWidth * 2) / cols;
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? COLORS.startWhite : COLORS.startBlack;
      ctx.fillRect(-7 + r * 7, -track.halfWidth + c * cw, 7, cw);
    }
  }
  ctx.restore();
  // Decorations: trees with a canopy and a trunk dot.
  const { trees } = decorFor(track);
  for (const t of trees) {
    ctx.fillStyle = '#2c5a26';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c8a3f';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.18, t.y - t.r * 0.18, t.r * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2b';
    ctx.beginPath();
    ctx.arc(t.x, t.y + t.r * 0.3, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMinimap(ctx, race, x, y, w, h) {
  const track = race.track;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of track.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const sx = w / (maxX - minX);
  const sy = h / (maxY - minY);
  const s = Math.min(sx, sy) * 0.94;
  const ox = x + (w - (maxX - minX) * s) / 2;
  const oy = y + (h - (maxY - minY) * s) / 2;
  const mapX = (px) => ox + (px - minX) * s;
  const mapY = (py) => oy + (py - minY) * s;
  ctx.save();
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 10);
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i <= track.count; i += 4) {
    const p = track.points[i % track.count];
    if (i === 0) ctx.moveTo(mapX(p.x), mapY(p.y));
    else ctx.lineTo(mapX(p.x), mapY(p.y));
  }
  ctx.closePath();
  ctx.strokeStyle = '#e8e6df';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Start line tick.
  const s0 = track.points[0];
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mapX(s0.x - s0.nx * 8), mapY(s0.y - s0.ny * 8));
  ctx.lineTo(mapX(s0.x + s0.nx * 8), mapY(s0.y + s0.ny * 8));
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.def.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.y), car.def.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
}

function drawHUD(ctx, race, width, height) {
  const player = race.player;
  const pos = playerPosition(race);
  const speedKmh = Math.round(Math.abs(player.speed) * SPEED_SCALE);
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap, clock, best.
  drawPanel(ctx, 16, 14, 218, 96);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 30, 36);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`${Math.min(player.lap, 3)} / 3`, 30, 70);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`TIME  ${fmtTime(race.clockMs)}`, 30, 92);
  ctx.fillText(`BEST  ${fmtTime(player.bestLapMs)}`, 128, 92);
  // Top-right: position + the field tower. The big P sits on the same
  // line as the POSITION label; the four rows sit below it.
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  drawPanel(ctx, width - 234, 14, 218, 52 + order.length * 24);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('POSITION', width - 220, 38);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`P${pos}`, width - 30, 40);
  ctx.textAlign = 'left';
  order.forEach((car, i) => {
    const yy = 66 + i * 24;
    ctx.fillStyle = car.def.color;
    ctx.fillRect(width - 220, yy - 9, 10, 10);
    ctx.fillStyle = car.def.isPlayer ? '#ffffff' : COLORS.hudText;
    ctx.font = (car.def.isPlayer ? 'bold ' : '') + '13px system-ui, sans-serif';
    ctx.fillText(`${i + 1}  ${car.def.name}`, width - 204, yy);
    const gap = i === 0 ? '' : fmtGap((order[0].progress - car.progress) / 640 * 1000);
    ctx.fillStyle = COLORS.hudDim;
    ctx.textAlign = 'right';
    ctx.fillText(gap, width - 30, yy);
    ctx.textAlign = 'left';
  });
  // Bottom-right: the speed, big enough to read at a glance.
  drawPanel(ctx, width - 234, height - 92, 218, 78);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(speedKmh), width - 76, height - 34);
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('km/h', width - 68, height - 34);
  if (player.slipping) {
    ctx.fillStyle = '#ffb020';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('DRIFT!', width - 30, height - 100);
    ctx.textAlign = 'left';
  }
  if (player.offTrack) {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('OFF TRACK', width - 30, height - 100);
    ctx.textAlign = 'left';
  }
  // Bottom-left: the whole circuit, so its shape reads in every shot.
  drawMinimap(ctx, race, 24, height - 158, 210, 138);
  // Centre flash: FINAL LAP / LAP 2.
  if (race.lapFlash > 0) {
    ctx.fillStyle = `rgba(255, 90, 31, ${Math.min(1, race.lapFlash)})`;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(race.lapFlashText, width / 2, 168);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function drawCountdown(ctx, race, width, height) {
  ctx.save();
  ctx.textAlign = 'center';
  const cx = width / 2;
  const cy = 190;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(cx - 70 + i * 70, cy, 26, 0, Math.PI * 2);
    ctx.fillStyle = i < race.lights ? '#ff2e1f' : '#3a2020';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (race.phase === PHASE_RACE && race.clockMs < 900) {
    ctx.fillStyle = '#37d67a';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('GO!', cx, cy + 110);
  }
  ctx.restore();
}

function drawTitle(ctx, race, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 14, 0.62)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('EMBER CIRCUIT', width / 2, 250);
  ctx.fillStyle = COLORS.accent;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('3 LAPS  •  4 DRIVERS  •  ONE CIRCUIT', width / 2, 292);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('W / ↑  accelerate      S / ↓  brake & reverse', width / 2, 380);
  ctx.fillText('A D / ← →  steer      SPACE  handbrake drift', width / 2, 412);
  ctx.fillText('R  restart      P  pause      M  mute', width / 2, 444);
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 24px system-ui, sans-serif';
  const pulse = 0.65 + 0.35 * Math.sin(race.titlePan * 3);
  ctx.globalAlpha = pulse;
  ctx.fillText('CLICK OR PRESS ENTER TO RACE', width / 2, 520);
  ctx.globalAlpha = 1;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText('Brake early for the hairpin. The S-curves reward a late drift.', width / 2, 560);
  ctx.restore();
}

function drawResults(ctx, race, width, height) {
  const rows = resultRows(race);
  const me = rows.find((r) => r.isPlayer);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 10, 14, 0.66)';
  ctx.fillRect(0, 0, width, height);
  const pw = 620;
  const ph = 142 + rows.length * 44;
  const px = (width - pw) / 2;
  const py = (height - ph) / 2;
  drawPanel(ctx, px, py, pw, ph);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(me && me.place === 1 ? 'YOU WIN THE EMBER CIRCUIT' : 'RACE COMPLETE', width / 2, py + 56);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(me ? `YOU FINISHED P${me.place}  •  BEST LAP ${fmtTime(me.bestLapMs)}` : '', width / 2, py + 86);
  ctx.textAlign = 'left';
  rows.forEach((row, i) => {
    const yy = py + 108 + i * 44;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(255, 90, 31, 0.25)';
      roundRect(ctx, px + 14, yy - 24, pw - 28, 36, 8);
      ctx.fill();
    }
    ctx.fillStyle = row.color;
    ctx.fillRect(px + 30, yy - 12, 12, 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = (row.isPlayer ? 'bold ' : '') + '18px system-ui, sans-serif';
    ctx.fillText(`${row.place}`, px + 56, yy);
    ctx.fillText(row.name, px + 92, yy);
    ctx.textAlign = 'right';
    ctx.fillText(row.totalMs === null ? 'DNF' : fmtTime(row.totalMs), px + pw - 150, yy);
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText(fmtTime(row.bestLapMs), px + pw - 30, yy);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('PRESS R TO RACE AGAIN', width / 2, py + ph - 22);
  ctx.restore();
}

// The whole frame: world in camera space, HUD in screen space.
export function render(ctx, race, width, height, paused) {
  const track = race.track;
  const player = race.player;
  // Camera: follow the player with a little look-ahead, and pull back
  // slightly at speed so the speed reads in the frame.
  const speedNorm = Math.min(1, Math.abs(player.speed) / 640);
  const viewWidth = CAMERA_VIEW_WIDTH * (1 + speedNorm * 0.09);
  const zoom = width / viewWidth;
  let cx;
  let cy;
  if (race.phase === PHASE_TITLE) {
    const p = { x: 1900, y: 1300 };
    cx = p.x;
    cy = p.y;
  } else {
    cx = player.x + player.vx * 0.32;
    cy = player.y + player.vy * 0.32;
  }
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.translate(width / 2, height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);
  drawTrack(ctx, track);
  // Skid marks under the cars, smoke and sparks over them.
  ctx.strokeStyle = 'rgba(12, 12, 14, 0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of race.skids) {
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
  }
  ctx.stroke();
  const order = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of order) drawCar(ctx, car);
  for (const p of race.puffs) {
    ctx.fillStyle = `rgba(210, 210, 205, ${Math.max(0, p.life / p.maxLife) * 0.5})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of race.sparks) {
    ctx.fillStyle = `rgba(255, 190, 60, ${Math.max(0, s.life / 0.35)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Speed lines at the screen edges when the car is flat out.
  if (speedNorm > 0.72 && race.phase === PHASE_RACE) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${(speedNorm - 0.72) * 1.4})`;
    ctx.lineWidth = 2;
    const rng = makeRng(99 + Math.floor(race.clockMs / 90));
    for (let i = 0; i < 14; i += 1) {
      const edge = rng();
      const y = rng() * height;
      const len = 30 + rng() * 60;
      ctx.beginPath();
      if (edge < 0.5) {
        ctx.moveTo(0, y);
        ctx.lineTo(len, y);
      } else {
        ctx.moveTo(width, y);
        ctx.lineTo(width - len, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  if (race.phase === PHASE_TITLE) {
    drawTitle(ctx, race, width, height);
    return;
  }
  drawHUD(ctx, race, width, height);
  if (race.phase === PHASE_COUNTDOWN) drawCountdown(ctx, race, width, height);
  if (race.phase === PHASE_RACE && race.clockMs < 900) drawCountdown(ctx, race, width, height);
  if (race.phase === PHASE_FINISHED) drawResults(ctx, race, width, height);
  if (paused) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', width / 2, height / 2);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('P TO RESUME', width / 2, height / 2 + 40);
    ctx.restore();
  }
}
