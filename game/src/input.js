// input.js: keyboard and mouse, nothing else. The game reads keys as a
// set held down right now; the main loop turns that into throttle,
// brake and steering, and the title and results screens answer clicks
// and Enter. R restarts from anywhere, M mutes, P pauses.

export function createInput(canvas) {
  const keys = new Set();
  const clicks = [];
  let onFirstGesture = null;

  function gesture() {
    if (onFirstGesture) {
      const fn = onFirstGesture;
      onFirstGesture = null;
      fn();
    }
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) gesture();
    keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  canvas.addEventListener('pointerdown', (e) => {
    gesture();
    const rect = canvas.getBoundingClientRect();
    clicks.push({
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    });
  });
  window.addEventListener('blur', () => keys.clear());

  return {
    keys,
    // One-shot helpers: did the player press this since the last frame?
    pressed(code) {
      return keys.has(code);
    },
    takeClicks() {
      const out = clicks.splice(0, clicks.length);
      return out;
    },
    // Called once, on the first key or click, to unlock audio.
    onFirstGesture(fn) {
      onFirstGesture = fn;
    },
    // The driving input for this frame, from the keys held now.
    drive() {
      const up = keys.has('ArrowUp') || keys.has('w');
      const down = keys.has('ArrowDown') || keys.has('s');
      const left = keys.has('ArrowLeft') || keys.has('a');
      const right = keys.has('ArrowRight') || keys.has('d');
      return {
        throttle: up ? 1 : 0,
        brake: down ? 1 : 0,
        steer: (left ? -1 : 0) + (right ? 1 : 0),
        handbrake: keys.has(' '),
      };
    },
  };
}
