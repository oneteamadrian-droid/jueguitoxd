/**
 * 4-Bus WebAudio Mixer & Voice Limiter:
 * - Bus 1 (`danger`, Prio 1, NEVER ducked/filtered): T1/T2/T3 telegraphs, <=2 HP heartbeat, empty-chalice cue.
 * - Bus 2 (`player`, Prio 2): Perfect Parry (bell + sub-bass), thermal vent, MP cycle, shots/melee
 *   with deterministic ±6% pitch variance and max 4 simultaneous voices/group (oldest voice-stealing).
 * - Bus 3 (`ambient`, Prio 3): footsteps/minor hits/particles; ducked -5 dB during T2/T3 or <=2 HP.
 * - Bus 4 (`music`, Prio 4): ducked -6 dB (300 ms) on Peak Moment; bed path duck/LPF managed by `CommercialAudioMixBus`.
 */
import { COMMERCIAL_MIX_POLICY, type CommercialAudioMixBus } from '../../audio/audioMixBus';
import type { TelegraphTier } from '../../core/enemyVerbTypes';
import { playFilteredSfx, playImpactCrunch, playNoiseBurst, playTone, type AudioBusContext } from './audioUtils';

export type AudioBusId = 'danger' | 'player' | 'ambient' | 'music';

export const AUDIO_BUS_PRIORITY: Readonly<Record<AudioBusId, 1 | 2 | 3 | 4>> = {
  danger: 1,
  player: 2,
  ambient: 3,
  music: 4,
};

export const MIXER_POLICY = {
  maxVoicesPerGroup: 4,
  playerPitchVariance: 0.06,
  ambientDuckDb: -5,
  musicDuckDb: -6,
  musicDuckMs: 300,
  dangerDuckHoldSec: 0.65,
  lowHpMusicLpfHz: COMMERCIAL_MIX_POLICY.lowHpLpfHz,
  normalMusicLpfHz: 18000,
  heartbeatIntervalSec: 1.1,
} as const;

export interface MixerDuckState {
  readonly lowHp: boolean;
  readonly dangerTier: 'none' | TelegraphTier;
  readonly musicDuckRemainingMs: number;
}

export interface MixerBusGains {
  readonly danger: number;
  readonly player: number;
  readonly ambient: number;
  readonly music: number;
  readonly musicLpfHz: number;
}

/** Converts decibels to linear WebAudio gain factor. */
export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Pure deterministic evaluator for 4-bus ducking gains and low-HP music LPF.
 * `danger` (Prio 1) is strictly never ducked (always 1.0).
 */
export function evaluateMixerBusGains(state: MixerDuckState): MixerBusGains {
  const duckAmbient = state.lowHp || state.dangerTier === 'T2' || state.dangerTier === 'T3';
  const duckMusic = state.musicDuckRemainingMs > 0;
  return {
    danger: 1,
    player: 1,
    ambient: duckAmbient ? dbToGain(MIXER_POLICY.ambientDuckDb) : 1,
    music: duckMusic ? dbToGain(MIXER_POLICY.musicDuckDb) : 1,
    musicLpfHz: state.lowHp ? MIXER_POLICY.lowHpMusicLpfHz : MIXER_POLICY.normalMusicLpfHz,
  };
}

/**
 * Pure deterministic pitch variance multiplier in [1 - spread, 1 + spread] (default ±6%)
 * derived from a monotonic counter (strictly deterministic).
 */
export function computeDeterministicPitchFactor(
  counter: number,
  spread: number = MIXER_POLICY.playerPitchVariance,
): number {
  const safeSpread = Number.isFinite(spread) ? Math.max(0, Math.min(0.25, spread)) : MIXER_POLICY.playerPitchVariance;
  const idx = ((Math.trunc(counter) * 2654435761) >>> 0) % 1000;
  const unit = (idx / 999) * 2 - 1;
  return +(1 + unit * safeSpread).toFixed(4);
}

export interface VoiceHandle {
  readonly id: number;
  readonly expiresAtMs: number;
  readonly stop?: () => void;
}

/**
 * Per-group voice pool cap (max 4 simultaneous voices) with oldest voice-stealing.
 * Pure & headless-safe: works with real WebAudio stop callbacks or plain test IDs.
 */
export class VoicePoolLimiter {
  private readonly maxPerGroup: number;
  private readonly groups = new Map<string, VoiceHandle[]>();
  private nextId = 1;

  constructor(maxPerGroup: number = MIXER_POLICY.maxVoicesPerGroup) {
    this.maxPerGroup = Math.max(1, maxPerGroup);
  }

  public acquire(
    group: string,
    nowMs: number,
    durationMs: number,
    stop?: () => void,
  ): { readonly id: number; readonly stolenId: number | null; readonly activeCount: number } {
    let list = this.groups.get(group);
    if (!list) {
      list = [];
      this.groups.set(group, list);
    }
    // Prune expired voices first
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].expiresAtMs <= nowMs) {
        list.splice(i, 1);
      }
    }
    let stolenId: number | null = null;
    while (list.length >= this.maxPerGroup) {
      const oldest = list.shift();
      if (oldest) {
        stolenId = oldest.id;
        try {
          oldest.stop?.();
        } catch {
          // Ignore already-stopped AudioScheduledSourceNode errors.
        }
      }
    }
    const id = this.nextId++;
    list.push({ id, expiresAtMs: nowMs + Math.max(10, durationMs), stop });
    return { id, stolenId, activeCount: list.length };
  }

  public activeCount(group: string, nowMs: number): number {
    const list = this.groups.get(group);
    if (!list) return 0;
    let count = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].expiresAtMs > nowMs) count += 1;
    }
    return count;
  }

  /** Immediately stops and clears every active voice registered in `group`. */
  public stopGroup(group: string): number {
    const list = this.groups.get(group);
    if (!list || list.length === 0) return 0;
    let stopped = 0;
    for (const voice of list) {
      stopped += 1;
      try {
        voice.stop?.();
      } catch {
        // Ignore already-stopped AudioScheduledSourceNode errors.
      }
    }
    this.groups.delete(group);
    return stopped;
  }

  public clear(): void {
    this.groups.clear();
  }
}

export interface AudioGraphNodes {
  readonly dangerGain: GainNode;
  readonly playerGain: GainNode;
  readonly ambientGain: GainNode;
  readonly ambienceBus: GainNode;
  readonly musicGain: GainNode;
  readonly delaySend: GainNode;
  readonly masterGain: GainNode;
}

/** Builds the 4-bus WebAudio graph wired into `CommercialAudioMixBus` (master limiter + bed duck/LPF). */
export function createFourBusAudioGraph(
  ctx: AudioContext,
  mixBus: CommercialAudioMixBus,
  initialMasterGain: number,
  initialMusicGain: number,
): AudioGraphNodes {
  const masterGain = ctx.createGain();
  masterGain.gain.value = initialMasterGain;
  masterGain.connect(ctx.destination);

  const busNodes = mixBus.attach(ctx, masterGain);

  const dangerGain = ctx.createGain();
  dangerGain.gain.value = 1.0;

  const playerGain = ctx.createGain();
  playerGain.gain.value = 1.0;

  const ambientGain = ctx.createGain();
  ambientGain.gain.value = 1.0;

  const musicGain = ctx.createGain();
  musicGain.gain.value = initialMusicGain;

  const delaySend = ctx.createGain();
  delaySend.gain.value = 0.22;
  const delayNode = ctx.createDelay(0.6);
  delayNode.delayTime.value = 0.24;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 1950;
  const delayFeedback = ctx.createGain();
  delayFeedback.gain.value = 0.34;

  delaySend.connect(delayNode);
  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(busNodes.sfxBus);

  dangerGain.connect(busNodes.sfxBus);
  playerGain.connect(busNodes.sfxBus);
  ambientGain.connect(busNodes.sfxBus);
  musicGain.connect(busNodes.musicBus);

  return {
    dangerGain,
    playerGain,
    ambientGain,
    ambienceBus: busNodes.ambienceBus,
    musicGain,
    delaySend,
    masterGain,
  };
}

/** Prio 1 (`danger` bus): Low-HP (<= 2 HP) heartbeat lub-dub SFX (never ducked). */
export function playLowHpHeartbeatSfx(bus: AudioBusContext): void {
  playTone(bus, 62, 0.14, 'sine', 0.14, 42);
  setTimeout(() => {
    playTone(bus, 52, 0.16, 'sine', 0.11, 36);
  }, 155);
}

/** Prio 2 (`player` bus): Perfect Parry resonant bell harmonics + tactile sub-bass drop. */
export function playPerfectParrySfx(bus: AudioBusContext, pitchMult = 1): void {
  // Sub-bass impact anchor
  playTone(bus, 96 * pitchMult, 0.24, 'sine', 0.18, 40);
  // Metallic bronze-steel bell harmonics
  playTone(bus, 1318.5 * pitchMult, 0.24, 'sine', 0.13, 1760 * pitchMult, true);
  playTone(bus, 1975.5 * pitchMult, 0.22, 'triangle', 0.085, 2637 * pitchMult, true);
  playImpactCrunch(bus, 0.095, 2700 * pitchMult);
}

/** Prio 2 (`player` bus): Overheat / thermal vent hiss + resonant drop. */
export function playThermalVentSfx(bus: AudioBusContext, pitchMult = 1): void {
  playNoiseBurst(bus, 0.2, 0.085, 2100 * pitchMult, 'bandpass', 1.8, true);
  playFilteredSfx(bus, 440 * pitchMult, 0.18, 'sawtooth', 0.08, 1600, 140 * pitchMult, 'lowpass', 2.0);
}

/** Prio 2 (`player` bus): MP cycle crisp crystalline recharge chime. */
export function playMpCycleSfx(bus: AudioBusContext, pitchMult = 1): void {
  playTone(bus, 523.25 * pitchMult, 0.1, 'triangle', 0.075, 783.99 * pitchMult, true);
  playTone(bus, 1046.5 * pitchMult, 0.12, 'sine', 0.06, 1318.5 * pitchMult, true);
}
