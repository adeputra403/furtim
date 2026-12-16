// FOOTSTEP_TICK = 190Hz — procedural WebAudio: guard footsteps you can locate by ear, alarm stings, loot chimes
export function makeAudio() {
  let ctx = null;
  const ensure = () => {
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  const tone = (freq, dur, gain, type = 'sine', slide = 0) => {
    const c = ensure(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start(); o.stop(c.currentTime + dur);
  };
  return {
    unlock: ensure,
    footstep(dist) { tone(190, 0.05, Math.max(0.004, 0.05 - dist / 9000), 'triangle'); },
    step() { tone(140, 0.04, 0.012, 'triangle'); },
    suspicious() { tone(520, 0.12, 0.05, 'square'); },
    alert() { tone(880, 0.3, 0.08, 'sawtooth', -420); setTimeout(() => tone(880, 0.3, 0.06, 'sawtooth', -420), 160); },
    stone() { tone(1200, 0.06, 0.04, 'square'); },
    smoke() { tone(300, 0.25, 0.03, 'sine', -180); },
    loot() { tone(784, 0.1, 0.05); setTimeout(() => tone(1175, 0.16, 0.05), 90); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 0.05), i * 110)); },
    caught() { tone(220, 0.5, 0.08, 'sawtooth', -140); },
  };
}
