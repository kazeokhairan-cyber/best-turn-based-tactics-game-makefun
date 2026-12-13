// audio.js — all sound is synthesized with WebAudio: UI clicks, footsteps, bow twangs,
// ember whooshes, healing chimes, victory fanfare. No audio files, no network.
let ctx = null, muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator(), gain = a.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.1, filterFreq = 1200, delay = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const filter = a.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = filterFreq;
  const gain = a.createGain(); gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(a.destination);
  src.start(t);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.08),
  move: () => { noise(0.08, 0.05, 700); noise(0.08, 0.05, 600, 0.11); },
  sword: () => { noise(0.14, 0.14, 3200); tone(220, 0.12, 'square', 0.05, 90); },
  bow: () => { tone(900, 0.16, 'sawtooth', 0.04, 300); noise(0.1, 0.06, 2400, 0.03); },
  ember: () => { noise(0.35, 0.16, 900); tone(140, 0.35, 'sawtooth', 0.06, 60); },
  heal: () => { tone(523, 0.18, 'sine', 0.1); tone(659, 0.18, 'sine', 0.1, null, 0.1); tone(784, 0.28, 'sine', 0.1, null, 0.2); },
  miss: () => tone(500, 0.14, 'sine', 0.06, 240),
  hurt: () => tone(180, 0.14, 'square', 0.07, 110),
  death: () => { tone(320, 0.4, 'triangle', 0.12, 70); noise(0.3, 0.08, 500); },
  crit: () => { tone(1180, 0.16, 'square', 0.08, 700); noise(0.18, 0.16, 3600); },
  turn: () => tone(440, 0.1, 'triangle', 0.07),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.12, null, i * 0.15)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, null, i * 0.2)),
};
