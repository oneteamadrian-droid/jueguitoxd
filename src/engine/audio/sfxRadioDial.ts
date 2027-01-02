/** The radio of Tres while it is up: the open channel, the breath of whoever is on it, and their words, syllable by syllable. */
import type { RadioVoice } from '../../data/radioVoices';
import type { DialCue } from '../../systems/radioDial';
import { SeededRng } from '../SeededRng';
import { playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';
import { buildRadioKnockSteps, playRadioSyllable } from './sfxRadioComms';

const SILENCE = 0.0005;
/** Only for what is heard. */
const rng = new SeededRng('radio-dial-sfx');
const STATIC_PEAK = 0.05;
const BREATH_PEAK = 0.052;

/** The living take air differently each time, also inside each breath. What the Rift copied is one recording. */
function playDialBreath(bus: AudioBusContext, voice: RadioVoice, sec: number, clarity: number, copied: boolean): void {
  const { ctx, sfxGain, noiseBuffer, muted, registerVoice } = bus;
  if (muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') return;
  const vary = copied ? 0.5 : rng.next();
  const now = ctx.currentTime;
  const end = now + sec;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.6;
  const low = 700 + (voice.pitchHz || 180) * 1.6 + vary * 120;
  const gain = ctx.createGain();
  const peak = Math.max(SILENCE * 2, BREATH_PEAK * clarity * (0.8 + vary * 0.4));
  gain.gain.setValueAtTime(SILENCE, now);
  band.frequency.setValueAtTime(low, now);
  if (voice.breath === 'sahri' && !copied) {
    // Long and double: the second one goes down.
    const half = now + sec * 0.5;
    gain.gain.exponentialRampToValueAtTime(peak, now + sec * 0.32);
    gain.gain.exponentialRampToValueAtTime(SILENCE * 4, half);
    gain.gain.exponentialRampToValueAtTime(peak * 0.8, now + sec * 0.66);
    band.frequency.linearRampToValueAtTime(low * 1.45, half);
    band.frequency.linearRampToValueAtTime(low * 0.8, end);
  } else {
    gain.gain.exponentialRampToValueAtTime(peak, now + sec * (0.6 + vary * 0.25));
    band.frequency.linearRampToValueAtTime(low * 1.38, end);
  }
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);
  src.connect(band).connect(gain).connect(sfxGain);
  src.onended = () => { src.disconnect(); band.disconnect(); gain.disconnect(); };
  registerVoice?.(sec, () => src.stop());
  src.start(now, (copied ? 0.3 : rng.next()) * noiseBuffer.duration);
  src.stop(end);
}

function playDialSyllable(bus: AudioBusContext, voice: RadioVoice, clarity: number): void {
  const pitch = voice.pitchHz * (0.92 + rng.next() * 0.2);
  // Smaller throats, higher formants.
  const throat = Math.min(1.32, Math.max(0.9, 0.62 + voice.pitchHz / 290));
  playRadioSyllable(bus, {
    voiceSpeaker: 'teo', f0StartHz: pitch, f0EndHz: pitch * (0.88 + rng.next() * 0.2), durationMs: 80 + rng.next() * 90,
    f1Hz: Math.round((420 + rng.next() * 260) * throat), f2Hz: Math.round((1050 + rng.next() * 640) * throat),
    formantQ: 4.4, sawMix: 0.52, gritLevel: 0.12 + (1 - clarity) * 0.3, drive: 1.9 + (1 - clarity),
    gain: 0.058 * (0.15 + clarity * 0.85), flutterHz: 0, flutterDepthHz: 0, noiseOffsetRatio: rng.next(),
  });
}

export function playDialCue(bus: AudioBusContext, cue: DialCue): void {
  if (cue.kind === 'raise') playNoiseBurst(bus, 0.05, 0.05, 1500, 'bandpass', 2.2);
  else if (cue.kind === 'lower') playNoiseBurst(bus, 0.035, 0.04, 1100, 'bandpass', 2.4);
  else if (cue.kind === 'breath') playDialBreath(bus, cue.voice, cue.sec, cue.clarity, cue.copied);
  else if (cue.kind === 'syllable') playDialSyllable(bus, cue.voice, cue.clarity);
  else if (cue.kind === 'scratch') playNoiseBurst(bus, 0.07 + rng.next() * 0.05, 0.05 * cue.clarity, 3100 + rng.next() * 900, 'bandpass', 3);
  else buildRadioKnockSteps('live')[0].play(bus);
}

export type RadioSetEnd = 'broken' | 'trap' | 'rested' | 'freed';

/** What becomes of the set of one of the dead, or of who was calling. */
export function playRadioSetEnd(bus: AudioBusContext, end: RadioSetEnd): void {
  if (end === 'broken') {
    playNoiseBurst(bus, 0.06, 0.12, 2300, 'bandpass', 1.4);
    playTone(bus, 1400, 0.16, 'square', 0.02, 180);
    playNoiseBurst(bus, 0.32, 0.05, 900, 'bandpass', 0.8);
  } else if (end === 'trap') {
    // Cut in the middle of a word, and then the floor.
    playNoiseBurst(bus, 0.018, 0.13, 1700, 'bandpass', 2.4);
    playTone(bus, 58, 0.7, 'sine', 0.12, 41);
    playNoiseBurst(bus, 0.5, 0.05, 210, 'lowpass', 0.9);
  } else if (end === 'rested') {
    playNoiseBurst(bus, 0.9, 0.045, 760, 'bandpass', 1.2);
    playTone(bus, 196, 1.1, 'sine', 0.03, 147);
  } else {
    playNoiseBurst(bus, 0.12, 0.08, 520, 'lowpass', 1);
    playNoiseBurst(bus, 0.3, 0.04, 980, 'bandpass', 1.5);
  }
}

/** The empty channel. One loop, only while there is something to hear. */
export class RadioStatic {
  private src: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private band: BiquadFilterNode | null = null;
  private level = 0;

  public set(bus: AudioBusContext, level: number): void {
    const { ctx, sfxGain, noiseBuffer, muted } = bus;
    if (level <= 0.004 || muted || !ctx || !sfxGain || !noiseBuffer || ctx.state !== 'running') {
      this.stop();
      return;
    }
    if (!this.src) {
      this.src = ctx.createBufferSource();
      this.src.buffer = noiseBuffer;
      this.src.loop = true;
      this.band = ctx.createBiquadFilter();
      this.band.type = 'bandpass';
      this.band.Q.value = 0.8;
      this.gain = ctx.createGain();
      this.gain.gain.value = SILENCE;
      this.src.connect(this.band).connect(this.gain).connect(sfxGain);
      this.src.start(0, rng.next() * noiseBuffer.duration);
    }
    if (level === this.level) return;
    this.level = level;
    this.gain?.gain.setTargetAtTime(STATIC_PEAK * level, ctx.currentTime, 0.05);
    // Turning towards somebody closes the noise before their voice opens.
    this.band?.frequency.setTargetAtTime(1000 + level * 1100, ctx.currentTime, 0.08);
  }

  public stop(): void {
    if (!this.src) return;
    this.src.stop();
    for (const node of [this.src, this.band, this.gain]) node?.disconnect();
    this.src = this.band = this.gain = null;
    this.level = 0;
  }
}
