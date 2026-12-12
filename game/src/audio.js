// Lantern Labyrinth — generated sound, no audio files. Every effect is a
// short WebAudio oscillator envelope, created on the first user gesture.

let context = null;

export function ensureAudio() {
  if (typeof window === 'undefined') return null;
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, start, duration, type = 'sine', volume = 0.12) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export function playEvent(event, soundOn = true) {
  if (!soundOn) return;
  if (event === 'step') tone(220 + Math.random() * 40, 0, 0.07, 'triangle', 0.035);
  else if (event === 'bump') tone(92, 0, 0.16, 'square', 0.07);
  else if (event === 'shard') {
    tone(880, 0, 0.18, 'sine', 0.12);
    tone(1318, 0.09, 0.24, 'sine', 0.1);
  } else if (event === 'locked') {
    tone(196, 0, 0.2, 'triangle', 0.1);
    tone(147, 0.14, 0.26, 'triangle', 0.1);
  } else if (event === 'hint') tone(659, 0, 0.3, 'sine', 0.08);
  else if (event === 'won') {
    [523, 659, 784, 1046].forEach((freq, i) => tone(freq, i * 0.13, 0.42, 'triangle', 0.12));
  }
}
