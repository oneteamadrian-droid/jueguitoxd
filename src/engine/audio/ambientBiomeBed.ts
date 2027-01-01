/**
 * Adaptive WebAudio Ambient Biome Bed + Weather Layers + Procedural Biome Reverb:
 * - Routed into `ambienceBus` (Prio 3 bed path), inheriting sidechain ducking and low-HP LPF
 *   from `CommercialAudioMixBus` (family beds attenuated so `BiomeAmbienceEngine` leads).
 * - Procedural bed per sub-biome family: Bastion stone wind, Foundry low furnace hum, Crown/Corrupted deep resonance.
 * - Weather audio layers scaled by active weather particle density: soft drizzle, ember crackle, rift whisper.
 * - One small procedural impulse response per family, generated ONCE at init (zero per-frame allocs, deterministic PRNG),
 *   applied as a light send on the `ambient` bus only.
 * - Stops/silences cleanly on pause/mute and safely no-ops in headless environments.
 */
import type { SubBiomeGradingId, WeatherKind } from '../../systems/atmosphereAndCamera';

export interface AmbientBiomeStateInput {
  readonly active: boolean;
  readonly gradingId: SubBiomeGradingId;
  readonly weatherKind: WeatherKind;
  readonly weatherDensity: number; // 0..1 scaled by active weather particle count
  readonly riftPressure?: number; // 0..5
  /** Under a roof the rain is heard on the sheet above and not on your helmet. */
  readonly sheltered?: boolean;
}

const RAIN_OPEN_HZ = 5200;
const RAIN_ROOF_HZ = 620;

function deterministicNoiseSample(seed: number): number {
  let x = (seed * 0x9e3779b1) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return ((x >>> 0) / 4294967296) * 2 - 1;
}

/** Generates a compact procedural impulse response buffer once at init (deterministic PRNG). */
function buildProceduralImpulse(
  ctx: AudioContext,
  durationSec: number,
  decayPower: number,
  seedOffset: number,
): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1024, Math.floor(rate * durationSec));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decayPower);
      const raw = deterministicNoiseSample(seedOffset + ch * 100003 + i);
      lp = lp * 0.65 + raw * 0.35;
      data[i] = lp * env * 0.42;
    }
  }
  return buffer;
}

export class AmbientBiomeBed {
  private ctx: AudioContext | null = null;
  private initialized = false;
  private running = false;
  private currentFamily: SubBiomeGradingId = 'bastion';

  private bedMaster: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private impulses: Record<SubBiomeGradingId, AudioBuffer> | null = null;

  // Bed voices
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private furnaceGain: GainNode | null = null;
  private crownGain: GainNode | null = null;

  // Weather voices
  private drizzleGain: GainNode | null = null;
  private crackleGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private whisperGain: GainNode | null = null;
  private voltaicGain: GainNode | null = null;

  private readonly activeSources: AudioScheduledSourceNode[] = [];

  public attach(ctx: AudioContext, ambientBus: GainNode, noiseBuffer: AudioBuffer | null): void {
    if (this.initialized || !ctx || !ambientBus) return;
    this.ctx = ctx;
    this.initialized = true;

    const bedMaster = ctx.createGain();
    bedMaster.gain.value = 0.0001;
    bedMaster.connect(ambientBus);
    this.bedMaster = bedMaster;

    // Pre-generate 3 small biome reverb impulses ONCE at init (zero per-frame allocs)
    this.impulses = {
      bastion: buildProceduralImpulse(ctx, 0.72, 2.4, 101),
      foundry: buildProceduralImpulse(ctx, 0.85, 2.1, 202),
      crown: buildProceduralImpulse(ctx, 1.05, 1.8, 303),
      voltaic: buildProceduralImpulse(ctx, 0.92, 2.0, 404),
    };

    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.22;
    const convolver = ctx.createConvolver();
    convolver.buffer = this.impulses.bastion;
    bedMaster.connect(reverbSend);
    reverbSend.connect(convolver);
    convolver.connect(ambientBus);
    this.reverbSend = reverbSend;
    this.convolver = convolver;

    // 1. Bastion stone wind (filtered noise + slow LFO sweep)
    if (noiseBuffer) {
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 2.6;
      const windLfo = ctx.createOscillator();
      windLfo.type = 'sine';
      windLfo.frequency.value = 0.14;
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.value = 115;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windFilter.frequency);
      const windGain = ctx.createGain();
      windGain.gain.value = 0.0001;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(bedMaster);
      windSrc.start();
      windLfo.start();
      this.activeSources.push(windSrc, windLfo);
      this.windGain = windGain;
      this.windFilter = windFilter;

      // 4. Weather layer: soft humid drizzle
      const drizzleSrc = ctx.createBufferSource();
      drizzleSrc.buffer = noiseBuffer;
      drizzleSrc.loop = true;
      const drizzleFilter = ctx.createBiquadFilter();
      drizzleFilter.type = 'bandpass';
      drizzleFilter.frequency.value = 2400;
      drizzleFilter.Q.value = 0.9;
      const drizzleGain = ctx.createGain();
      drizzleGain.gain.value = 0.0001;
      drizzleSrc.connect(drizzleFilter);
      drizzleFilter.connect(drizzleGain);
      drizzleGain.connect(bedMaster);
      drizzleSrc.start();
      this.activeSources.push(drizzleSrc);
      this.drizzleGain = drizzleGain;

      // 4b. The rain of Salinar: wide and close in the open, low and far under a roof
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = RAIN_OPEN_HZ;
      rainFilter.Q.value = 0.4;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(bedMaster);
      rainSrc.start();
      this.activeSources.push(rainSrc);
      this.rainGain = rainGain;
      this.rainFilter = rainFilter;

      // 5. Weather layer: foundry ember crackle (resonant high-Q narrow bandpass with AM)
      const crackleSrc = ctx.createBufferSource();
      crackleSrc.buffer = noiseBuffer;
      crackleSrc.loop = true;
      const crackleFilter = ctx.createBiquadFilter();
      crackleFilter.type = 'bandpass';
      crackleFilter.frequency.value = 3600;
      crackleFilter.Q.value = 4.2;
      const crackleGain = ctx.createGain();
      crackleGain.gain.value = 0.0001;
      crackleSrc.connect(crackleFilter);
      crackleFilter.connect(crackleGain);
      crackleGain.connect(bedMaster);
      crackleSrc.start();
      this.activeSources.push(crackleSrc);
      this.crackleGain = crackleGain;

      // 6. Weather layer: obsidian rift whisper
      const whisperSrc = ctx.createBufferSource();
      whisperSrc.buffer = noiseBuffer;
      whisperSrc.loop = true;
      const whisperFilter = ctx.createBiquadFilter();
      whisperFilter.type = 'bandpass';
      whisperFilter.frequency.value = 980;
      whisperFilter.Q.value = 5.5;
      const whisperGain = ctx.createGain();
      whisperGain.gain.value = 0.0001;
      whisperSrc.connect(whisperFilter);
      whisperFilter.connect(whisperGain);
      whisperGain.connect(bedMaster);
      whisperSrc.start();
      this.activeSources.push(whisperSrc);
      this.whisperGain = whisperGain;
    }

    // 2. Foundry low furnace hum
    const fOsc = ctx.createOscillator();
    fOsc.type = 'sawtooth';
    fOsc.frequency.value = 58;
    const fFilter = ctx.createBiquadFilter();
    fFilter.type = 'lowpass';
    fFilter.frequency.value = 140;
    const fGain = ctx.createGain();
    fGain.gain.value = 0.0001;
    fOsc.connect(fFilter);
    fFilter.connect(fGain);
    fGain.connect(bedMaster);
    fOsc.start();
    this.activeSources.push(fOsc);
    this.furnaceGain = fGain;

    // 3. Crown / Corrupted deep resonance (detuned fifth)
    const cOscA = ctx.createOscillator();
    cOscA.type = 'sine';
    cOscA.frequency.value = 49;
    const cOscB = ctx.createOscillator();
    cOscB.type = 'triangle';
    cOscB.frequency.value = 73.4;
    const cFilter = ctx.createBiquadFilter();
    cFilter.type = 'lowpass';
    cFilter.frequency.value = 210;
    const cGain = ctx.createGain();
    cGain.gain.value = 0.0001;
    cOscA.connect(cFilter);
    cOscB.connect(cFilter);
    cFilter.connect(cGain);
    cGain.connect(bedMaster);
    cOscA.start();
    cOscB.start();
    this.activeSources.push(cOscA, cOscB);
    this.crownGain = cGain;

    // 7. Voltaic storm resonant electric hum (ambient bus Prio 3)
    const vOsc = ctx.createOscillator();
    vOsc.type = 'sawtooth';
    vOsc.frequency.value = 110;
    const vFilter = ctx.createBiquadFilter();
    vFilter.type = 'bandpass';
    vFilter.frequency.value = 640;
    vFilter.Q.value = 3.8;
    const vGain = ctx.createGain();
    vGain.gain.value = 0.0001;
    vOsc.connect(vFilter);
    vFilter.connect(vGain);
    vGain.connect(bedMaster);
    vOsc.start();
    this.activeSources.push(vOsc);
    this.voltaicGain = vGain;
  }

  public update(input: AmbientBiomeStateInput, muted: boolean): void {
    if (!this.ctx || !this.bedMaster) return;
    const now = this.ctx.currentTime;
    const shouldPlay = input.active && !muted;
    this.running = shouldPlay;

    if (this.convolver && this.impulses && this.currentFamily !== input.gradingId) {
      this.currentFamily = input.gradingId;
      this.convolver.buffer = this.impulses[input.gradingId];
    }

    this.bedMaster.gain.setTargetAtTime(shouldPlay ? 1.0 : 0.0001, now, shouldPlay ? 0.18 : 0.06);
    if (!shouldPlay) return;

    const density = Math.max(0, Math.min(1, input.weatherDensity));
    const pressure = Math.max(0, Math.min(5, input.riftPressure ?? 0));

    this.windGain?.gain.setTargetAtTime(input.gradingId === 'bastion' ? 0.022 : 0.004, now, 0.25);
    if (this.windFilter) {
      this.windFilter.frequency.setTargetAtTime(input.gradingId === 'bastion' ? 360 : 260, now, 0.3);
    }
    this.furnaceGain?.gain.setTargetAtTime(input.gradingId === 'foundry' ? 0.026 : 0.0001, now, 0.25);
    this.crownGain?.gain.setTargetAtTime(input.gradingId === 'crown' ? 0.024 + pressure * 0.004 : 0.0001, now, 0.25);

    this.drizzleGain?.gain.setTargetAtTime(input.weatherKind === 'humid_drizzle' ? 0.045 * density : 0.0001, now, 0.2);
    const isRaining = input.weatherKind === 'corrosive_rain';
    this.rainGain?.gain.setTargetAtTime(isRaining ? (input.sheltered ? 0.05 : 0.062) : 0.0001, now, 0.12);
    this.rainFilter?.frequency.setTargetAtTime(input.sheltered ? RAIN_ROOF_HZ : RAIN_OPEN_HZ, now, 0.09);
    this.crackleGain?.gain.setTargetAtTime(input.weatherKind === 'foundry_embers' ? 0.028 * density : 0.0001, now, 0.2);
    this.whisperGain?.gain.setTargetAtTime(input.weatherKind === 'obsidian_ash' ? (0.03 + pressure * 0.005) * density : 0.0001, now, 0.2);
    this.voltaicGain?.gain.setTargetAtTime(
      input.weatherKind === 'voltaic_storm' || input.gradingId === 'voltaic' ? 0.042 * Math.max(0.35, density) : 0.0001,
      now,
      0.2,
    );

    this.reverbSend?.gain.setTargetAtTime(input.gradingId === 'crown' || input.gradingId === 'voltaic' ? 0.28 : 0.2, now, 0.25);
  }

  public stop(): void {
    if (!this.ctx || !this.bedMaster) return;
    this.running = false;
    this.bedMaster.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.04);
  }

  public get isRunning(): boolean {
    return this.running;
  }
}
