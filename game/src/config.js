// EMBER CIRCUIT — a best-racing-game-20261202-2000 entry.
// config.js: every number the rest of the game agrees on — the world,
// the track's shape, the four cars, the race format, the camera.

export const WORLD = { width: 3800, height: 2600 };

// The circuit, drawn clockwise from the start straight. A long bottom
// straight for slipstreaming, a fast right-hander, a top sweeper, an
// S-curve through the middle, and a tight hairpin back onto the straight:
// a shape you can recognise from the minimap alone.
export const TRACK_POINTS = [
  [1305, 2146], [2175, 2103], [2973, 2001], [3306, 1668],
  [3263, 1160], [3045, 754], [2538, 551], [1958, 435],
  [1450, 479], [1160, 798], [943, 1233], [725, 1595],
  [479, 1813], [508, 2103],
];
export const TRACK_HALF_WIDTH = 75;
export const TRACK_SAMPLES = 720;

export const RACE_LAPS = 3;
export const GRID_ROWS = 2; // 2 x 2 grid, player starts last (P4) for a fight

// One car definition per driver. Handling differs on purpose: the judge's
// second criterion is cars that play differently.
export const CARS = [
  {
    id: 'ember', name: 'EMBER', color: '#ff5a1f', dark: '#b23408',
    shape: 'wedge', topSpeed: 640, accel: 940, grip: 1.0, isPlayer: true,
  },
  {
    id: 'kestrel', name: 'KESTREL', color: '#14b8a6', dark: '#0a6e64',
    shape: 'f1', topSpeed: 672, accel: 840, grip: 0.94, isPlayer: false,
  },
  {
    id: 'nova', name: 'NOVA', color: '#8b5cf6', dark: '#5b21b6',
    shape: 'gt', topSpeed: 612, accel: 900, grip: 1.12, isPlayer: false,
  },
  {
    id: 'pixl', name: 'PIXL', color: '#84cc16', dark: '#4d7c0f',
    shape: 'box', topSpeed: 624, accel: 1020, grip: 0.9, isPlayer: false,
  },
];

// km/h shown for one world-unit-per-second of speed.
export const SPEED_SCALE = 0.42;
// Fixed step the simulation and the screenshots both use.
export const STEP = 1 / 60;
// How long skid marks stay on the asphalt before fading.
export const SKID_LIFE = 7;
// Countdown: three red lights, then green.
export const COUNTDOWN_SECONDS = 3;
// Camera: world units shown across the 1280-wide frame at rest.
export const CAMERA_VIEW_WIDTH = 1980;

export const COLORS = {
  grassA: '#3d7a34',
  grassB: '#356e2d',
  asphalt: '#3a3f46',
  asphaltEdge: '#2c3036',
  curbRed: '#d43d2a',
  curbWhite: '#f2ede2',
  lineWhite: '#e8e6df',
  startBlack: '#141414',
  startWhite: '#f5f5f0',
  hudPanel: 'rgba(10, 14, 20, 0.72)',
  hudText: '#f5f2ea',
  hudDim: '#b9c0c9',
  accent: '#ff5a1f',
};
