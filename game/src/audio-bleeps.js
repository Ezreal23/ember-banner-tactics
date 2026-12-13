// Ember Banner — tiny WebAudio bleeps, no audio assets.
// The context is created lazily on the first user gesture, and every
// sound is a short oscillator envelope: steps, a bowstring, a hit thud,
// a heal chime, the victory horn.
(function () {
  const EB = (globalThis.EB = globalThis.EB || {});
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (ctx) return ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t0 = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    amp.gain.setValueAtTime(gain || 0.08, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  EB.sounds = {
    unlock() { ensureContext(); },
    toggleMute() { muted = !muted; return muted; },
    select() { tone(660, 0.07, 'triangle', 0.05); },
    step() { tone(180, 0.05, 'triangle', 0.03, 140); },
    swing() { tone(900, 0.12, 'sawtooth', 0.03, 300); },
    bow() { tone(1200, 0.1, 'triangle', 0.05, 500); },
    hit() { tone(140, 0.16, 'square', 0.09, 70); },
    crit() { tone(200, 0.22, 'square', 0.1, 60); tone(880, 0.18, 'triangle', 0.06, 1320, 0.03); },
    miss() { tone(500, 0.14, 'sine', 0.04, 900); },
    heal() { tone(523, 0.16, 'sine', 0.06); tone(784, 0.22, 'sine', 0.06, null, 0.1); },
    nova() { tone(90, 0.4, 'sawtooth', 0.1, 40); tone(300, 0.3, 'triangle', 0.07, 80, 0.02); },
    fall() { tone(320, 0.35, 'triangle', 0.07, 80); },
    turn() { tone(440, 0.09, 'triangle', 0.05); tone(587, 0.12, 'triangle', 0.05, null, 0.08); },
    victory() {
      [392, 523, 659, 784].forEach((f, i) => tone(f, 0.32, 'triangle', 0.08, null, i * 0.14));
    },
    defeat() {
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.08, null, i * 0.16));
    },
  };
})();
