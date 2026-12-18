// audio.js — every sound synthesised with WebAudio: card slides, trick
// chimes, lantern bells, watery damage thuds and a slow title drone.
// No audio files, no network. Starts on first user gesture.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export const isMuted = () => muted;
export function toggleMute() { muted = !muted; return muted; }

function tone({ freq = 440, end = null, type = 'sine', dur = 0.25, gain = 0.12, delay = 0 }) {
  if (!ensureAudio() || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseSwish(dur = 0.18, gain = 0.06, delay = 0) {
  if (!ensureAudio() || muted) return;
  const t0 = ctx.currentTime + delay;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(900, t0);
  filter.frequency.exponentialRampToValueAtTime(2600, t0 + dur);
  const amp = ctx.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  deal() { noiseSwish(0.14, 0.05); },
  play() { noiseSwish(0.2, 0.09); tone({ freq: 210, end: 140, type: 'triangle', dur: 0.14, gain: 0.07, delay: 0.05 }); },
  flip() { noiseSwish(0.12, 0.07); tone({ freq: 660, type: 'triangle', dur: 0.1, gain: 0.05, delay: 0.04 }); },
  winTrick() {
    tone({ freq: 523, type: 'triangle', dur: 0.3, gain: 0.1 });
    tone({ freq: 784, type: 'triangle', dur: 0.42, gain: 0.1, delay: 0.09 });
  },
  loseTrick() {
    tone({ freq: 196, end: 98, type: 'sawtooth', dur: 0.45, gain: 0.055 });
    tone({ freq: 98, end: 65, type: 'sine', dur: 0.5, gain: 0.12, delay: 0.05 });
  },
  lantern() {
    tone({ freq: 1318, type: 'sine', dur: 0.7, gain: 0.09 });
    tone({ freq: 1975, type: 'sine', dur: 0.9, gain: 0.06, delay: 0.08 });
  },
  surge() { tone({ freq: 220, end: 880, type: 'sawtooth', dur: 0.35, gain: 0.05 }); noiseSwish(0.3, 0.05); },
  peek() { tone({ freq: 880, end: 1320, type: 'sine', dur: 0.3, gain: 0.06 }); },
  swap() { noiseSwish(0.16, 0.07); noiseSwish(0.16, 0.07, 0.14); },
  illegal() { tone({ freq: 140, type: 'square', dur: 0.12, gain: 0.045 }); },
  banner() {
    tone({ freq: 392, type: 'triangle', dur: 0.5, gain: 0.09 });
    tone({ freq: 587, type: 'triangle', dur: 0.6, gain: 0.09, delay: 0.14 });
  },
  winMatch() {
    [523, 659, 784, 1046].forEach((f, i) =>
      tone({ freq: f, type: 'triangle', dur: 0.8, gain: 0.11, delay: i * 0.16 }));
    tone({ freq: 1568, type: 'sine', dur: 1.4, gain: 0.07, delay: 0.7 });
  },
  loseMatch() {
    [392, 330, 262, 196].forEach((f, i) =>
      tone({ freq: f, end: f * 0.94, type: 'triangle', dur: 0.9, gain: 0.1, delay: i * 0.24 }));
  },
};
