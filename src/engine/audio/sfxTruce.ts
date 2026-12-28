/** Procedural sounds of the truce: the Tide breathing as one, its dry drums and Yhara humming. No delay in any of them. */
import type { TruceDrum } from '../../data/truceScore';
import { SeededRng } from '../SeededRng';
import { playMusicNoise, playMusicTone, type AudioBusContext } from './audioUtils';

/** Strictly cosmetic noise-offset PRNG; never shared with simulation RNG. */
const sahriBreathRng = new SeededRng('sahri-breath-fx');

const SILENCE = 0.0005;
const BREATH_Q = 2.6;
const LEAD_PEAK = 0.05;
const CHOIR_PEAK = 0.036;
/** Every throat is a little different. */
const VOICE_PITCH: readonly number[] = [1, 0.94, 1.07, 0.89];

interface BreathNote {
  readonly sec: number;
  readonly fromHz: number;
  readonly toHz: number;
  /** Share of its length at which it is loudest. */
  readonly peakAt: number;
}

const BREATH_NOTES: readonly [BreathNote, BreathNote] = [
  { sec: 1.2, fromHz: 520, toHz: 760, peakAt: 0.7 },
  { sec: 1.8, fromHz: 760, toHz: 430, peakAt: 0.25 },
];

/** One note of the breath: 0 goes in and 1 comes out. It keeps its own panner, so no shot can move it. */
export function playSahriBreathSfx(
  bus: AudioBusContext,
  note: 0 | 1,
  voice: number,
  pan: number,
  gainScale = 1,
): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const { sec, fromHz, toHz, peakAt } = BREATH_NOTES[note];
  const pitch = VOICE_PITCH[voice % VOICE_PITCH.length] ?? 1;
  const peak = Math.max(SILENCE * 2, (voice === 0 ? LEAD_PEAK : CHOIR_PEAK) * Math.max(0.05, gainScale));
  const now = ctx.currentTime;
  const end = now + sec;

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  // The shared noise is shorter than the second note.
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = BREATH_Q;
  filter.frequency.setValueAtTime(fromHz * pitch, now);
  filter.frequency.linearRampToValueAtTime(toHz * pitch, end);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(SILENCE, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + sec * peakAt);
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);

  const nodes: AudioNode[] = [src, filter, gain];
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    nodes.push(panner);
  }
  nodes.forEach((node, i) => node.connect(nodes[i + 1] ?? sfxGain));
  src.onended = () => {
    for (const node of nodes) node.disconnect();
  };

  registerVoice?.(sec, () => src.stop());
  src.start(now, sahriBreathRng.next() * noiseBuffer.duration);
  src.stop(end);
}

/** A single dry stroke. The pair of knocks belongs to the dead (`sfxCorpses.ts`). */
export function playTruceDrumSfx(bus: AudioBusContext, kind: TruceDrum): void {
  if (bus.muted || bus.musicMuted) return;
  if (kind === 'low') {
    playMusicTone(bus, 70, 0.26, 'sine', 0.16, 46, 260, false);
    playMusicTone(bus, 196, 0.05, 'triangle', 0.05, 120, 900, false);
    return;
  }
  playMusicNoise(bus, 0.02, 0.035, 2600, false);
  playMusicTone(bus, 640, 0.025, 'triangle', 0.03, 420, 2200, false);
}

/** Somebody humming low with her mouth closed. */
export function playYharaNoteSfx(bus: AudioBusContext, hz: number, sec: number, volume: number): void {
  const { ctx, musicGain, muted, musicMuted } = bus;
  if (muted || musicMuted || !ctx || !musicGain || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const end = now + sec;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(700, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.14);
  gain.gain.setValueAtTime(volume, now + sec * 0.65);
  gain.gain.exponentialRampToValueAtTime(0.0006, end);
  filter.connect(gain);
  gain.connect(musicGain);

  const voices = [
    { type: 'triangle', hz, level: 1 },
    { type: 'sine', hz: hz * 2, level: 0.35 },
  ] as const;
  for (const voice of voices) {
    const osc = ctx.createOscillator();
    const level = ctx.createGain();
    osc.type = voice.type;
    osc.frequency.setValueAtTime(voice.hz, now);
    level.gain.value = voice.level;
    osc.connect(level);
    level.connect(filter);
    osc.start(now);
    osc.stop(end + 0.01);
  }
}
