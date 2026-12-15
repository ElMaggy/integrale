import { useSettings } from '../state/settingsStore';

import type { SoundName } from '../state/presenter';
export type { SoundName };

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(ac: AudioContext, freq: number, start: number, duration: number, gain: number, type: OscillatorType = 'sine') {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, ac.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ac.currentTime + start + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + duration);
  osc.connect(g).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + duration + 0.02);
}

function noise(ac: AudioContext, start: number, duration: number, gain: number, cutoff: number) {
  const length = Math.floor(ac.sampleRate * duration);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = cutoff;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(ac.currentTime + start);
}

/** Spielt einen kurzen, im Browser erzeugten Ton (keine Audiodateien nötig). */
export function playSound(name: SoundName): void {
  const { sound, volume } = useSettings.getState();
  if (!sound || volume <= 0) return;
  const ac = audio();
  if (!ac) return;
  const v = volume;
  switch (name) {
    case 'card':
      noise(ac, 0, 0.07, 0.25 * v, 2500);
      break;
    case 'chips':
      tone(ac, 2400, 0, 0.05, 0.12 * v, 'triangle');
      tone(ac, 3100, 0.05, 0.05, 0.1 * v, 'triangle');
      tone(ac, 2700, 0.1, 0.06, 0.08 * v, 'triangle');
      break;
    case 'check':
      tone(ac, 160, 0, 0.08, 0.35 * v);
      tone(ac, 150, 0.11, 0.08, 0.3 * v);
      break;
    case 'fold':
      noise(ac, 0, 0.12, 0.12 * v, 900);
      break;
    case 'turn':
      tone(ac, 880, 0, 0.18, 0.18 * v);
      tone(ac, 1175, 0.09, 0.25, 0.15 * v);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(ac, f, i * 0.09, 0.3, 0.16 * v));
      break;
  }
}
