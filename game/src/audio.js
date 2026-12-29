// All sound is synthesised with WebAudio: stone rumble, granite clack,
// broom swish, crowd swell and little UI chimes. No audio files.

let ctx = null;
let master = null;
let muted = false;
let slideNodes = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }
export function isMuted() { return muted; }

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}
function noiseBurst({ dur = 0.2, freq = 1200, q = 1, gain = 0.3, type = 'bandpass', sweepTo = null }) {
  if (!ctx || muted) return;
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(dur);
  const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, ctx.currentTime + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(filter).connect(g).connect(master);
  src.start();
}
function tone(freq, dur, gain = 0.15, type = 'sine', when = 0, glideTo = null) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = freq;
  const t = ctx.currentTime + when;
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + dur + 0.05);
}

export const sfx = {
  click() { tone(660, 0.07, 0.08, 'triangle'); },
  release() { noiseBurst({ dur: 0.35, freq: 500, gain: 0.12, sweepTo: 900 }); },
  clack(force) {
    const f = Math.min(1, force / 320);
    noiseBurst({ dur: 0.09, freq: 2600, q: 6, gain: 0.1 + f * 0.4 });
    tone(190 + f * 120, 0.12, 0.08 + f * 0.16, 'triangle');
  },
  sweepTick() { noiseBurst({ dur: 0.13, freq: 1800, q: 0.7, gain: 0.07, sweepTo: 2600 }); },
  hog() { tone(220, 0.25, 0.12, 'square'); tone(220, 0.25, 0.12, 'square', 0.3); },
  score(good) {
    if (good) { tone(523, 0.22, 0.14, 'triangle'); tone(659, 0.22, 0.14, 'triangle', 0.12); tone(784, 0.4, 0.16, 'triangle', 0.24); }
    else { tone(392, 0.3, 0.12, 'triangle'); tone(330, 0.45, 0.12, 'triangle', 0.18); }
    noiseBurst({ dur: 1.1, freq: 900, q: 0.4, gain: good ? 0.16 : 0.07, type: 'lowpass' }); // crowd
  },
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 0.16, 'triangle', i * 0.16));
    noiseBurst({ dur: 1.8, freq: 1000, q: 0.4, gain: 0.18, type: 'lowpass' });
  },
};

// Continuous rumble while a stone slides; level follows its speed.
export function slideSound(speed, sweeping) {
  if (!ctx || muted) return;
  if (speed <= 6) { stopSlide(); return; }
  if (!slideNodes) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(2); src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(filter).connect(g).connect(master);
    src.start();
    slideNodes = { src, filter, g };
  }
  const level = Math.min(0.22, speed / 1600) * (sweeping ? 1.5 : 1);
  slideNodes.g.gain.setTargetAtTime(level, ctx.currentTime, 0.08);
  slideNodes.filter.frequency.setTargetAtTime(sweeping ? 1500 : 420 + speed, ctx.currentTime, 0.1);
}
export function stopSlide() {
  if (!slideNodes) return;
  const { src, g } = slideNodes;
  g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  setTimeout(() => { try { src.stop(); } catch (e) { /* already stopped */ } }, 250);
  slideNodes = null;
}
