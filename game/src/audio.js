// Sunset Circuit sounds: everything is synthesized live with WebAudio, so the
// game ships no audio files at all. Engine hum follows speed, the countdown
// beeps, skids hiss, and the finish plays a little fanfare.
export function createSoundEngine() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let enabled = true;
  let muted = false;

  function ensureContext() {
    if (ctx) return ctx;
    try {
      const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
      ctx = new AudioContextClass();
      // Engine: a sawtooth plus a low square, pitched by speed.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const sub = ctx.createOscillator();
      sub.type = 'square';
      sub.frequency.value = 28;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.4;
      engineOsc.connect(engineGain);
      sub.connect(subGain);
      subGain.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      sub.start();
      engineOsc._sub = sub;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function beep(frequency, duration, type = 'sine', volume = 0.25, when = 0) {
    if (!enabled || muted) return;
    const c = ensureContext();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, c.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + when + duration);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(c.currentTime + when);
      osc.stop(c.currentTime + when + duration + 0.02);
    } catch {
      // Headless or blocked audio: the game plays on silently.
    }
  }

  return {
    unlock() {
      ensureContext();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (engineGain && ctx) engineGain.gain.value = value ? 0 : 0.05;
    },
    toggleMuted() {
      this.setMuted(!muted);
      return muted;
    },
    // Called every frame while racing: engine pitch follows speed.
    updateEngine(speed, topSpeed, racing) {
      if (!enabled || muted || !ctx || !engineOsc) return;
      try {
        const ratio = Math.min(1, speed / topSpeed);
        const target = racing ? 0.045 + ratio * 0.05 : 0;
        engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        engineOsc.frequency.setTargetAtTime(55 + ratio * 165, ctx.currentTime, 0.08);
        engineOsc._sub.frequency.setTargetAtTime(28 + ratio * 80, ctx.currentTime, 0.08);
      } catch {
        // Ignore audio hiccups mid-race.
      }
    },
    countdownBeep(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.2);
    },
    skid() {
      if (!enabled || muted) return;
      const c = ensureContext();
      if (!c) return;
      try {
        const length = Math.floor(c.sampleRate * 0.25);
        const buffer = c.createBuffer(1, length, c.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
        const noise = c.createBufferSource();
        noise.buffer = buffer;
        const filter = c.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 900;
        const gain = c.createGain();
        gain.gain.value = 0.12;
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(c.destination);
        noise.start();
      } catch {
        // Silent on failure.
      }
    },
    lapChime() {
      beep(660, 0.12, 'sine', 0.22);
      beep(880, 0.18, 'sine', 0.22, 0.12);
    },
    finishFanfare() {
      [523, 659, 784, 1047].forEach((freq, i) => beep(freq, 0.28, 'triangle', 0.25, i * 0.16));
    },
  };
}
