// audio.js: every sound the game makes, synthesized with WebAudio — no
// audio files, nothing to download. An engine hum that follows the
// speed, tyre noise when the tail slides, beeps for the start lights,
// a chime for a lap and a little fanfare at the finish.
//
// Nothing here runs until the player first presses a key or clicks:
// browsers block sound before a gesture, and the headless screenshot
// runs never get one, so every method guards a missing context.

export function createAudio() {
  const audio = {
    ctx: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    engineFilter: null,
    skidGain: null,
    skidSource: null,
    muted: false,
    started: false,
  };

  function ensure() {
    if (audio.ctx) return true;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audio.ctx = new Ctx();
      const ctx = audio.ctx;
      // Engine: two detuned saws through a lowpass, gain follows speed.
      audio.engineOsc = ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc2 = ctx.createOscillator();
      audio.engineOsc2.type = 'square';
      audio.engineFilter = ctx.createBiquadFilter();
      audio.engineFilter.type = 'lowpass';
      audio.engineFilter.frequency.value = 700;
      audio.engineGain = ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(audio.engineFilter);
      audio.engineOsc2.connect(audio.engineFilter);
      audio.engineFilter.connect(audio.engineGain);
      audio.engineGain.connect(ctx.destination);
      audio.engineOsc.start();
      audio.engineOsc2.start();
      // Skid: looped noise through a bandpass, gain follows the slide.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      audio.skidSource = ctx.createBufferSource();
      audio.skidSource.buffer = buf;
      audio.skidSource.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      band.Q.value = 0.8;
      audio.skidGain = ctx.createGain();
      audio.skidGain.gain.value = 0;
      audio.skidSource.connect(band);
      band.connect(audio.skidGain);
      audio.skidGain.connect(ctx.destination);
      audio.skidSource.start();
      audio.started = true;
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, at, dur, type = 'sine', vol = 0.2) {
    if (!ensure() || audio.muted) return;
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + at);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    // Call on the first key or click: unlocks the context.
    unlock() {
      if (ensure() && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    },
    // Every frame while racing: speedNorm 0..1, slipping bool.
    engine(speedNorm, slipping) {
      if (!audio.started || audio.muted) return;
      const t = audio.ctx.currentTime;
      const rpm = 55 + speedNorm * 165;
      audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
      audio.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.05);
      audio.engineFilter.frequency.setTargetAtTime(500 + speedNorm * 1600, t, 0.08);
      audio.engineGain.gain.setTargetAtTime(0.045 + speedNorm * 0.05, t, 0.08);
      audio.skidGain.gain.setTargetAtTime(slipping ? 0.06 : 0, t, 0.05);
    },
    engineOff() {
      if (!audio.started) return;
      const t = audio.ctx.currentTime;
      audio.engineGain.gain.setTargetAtTime(0, t, 0.1);
      audio.skidGain.gain.setTargetAtTime(0, t, 0.1);
    },
    beep(final) {
      tone(final ? 1320 : 880, 0, final ? 0.5 : 0.16, 'sine', 0.22);
    },
    lapChime() {
      tone(1046, 0, 0.14, 'sine', 0.18);
      tone(1318, 0.1, 0.2, 'sine', 0.18);
    },
    scrape() {
      tone(220, 0, 0.08, 'sawtooth', 0.06);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.32, 'triangle', 0.2));
    },
    toggleMute() {
      audio.muted = !audio.muted;
      if (audio.muted) this.engineOff();
      return audio.muted;
    },
  };
}
