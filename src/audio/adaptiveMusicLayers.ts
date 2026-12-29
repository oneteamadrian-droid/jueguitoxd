/**
 * 3-Layer Adaptive Combat Music (`adaptiveMusicLayers.ts`):
 * - Synchronized `exploration`, `combat`, and `climax` layers routed into `musicGain`.
 * - Smooth `0.8s` linear gain crossfades between tiers driven by live combat state.
 * - Strictly honors music mute/volume via delegated `AudioBusContext`; safe headless no-op.
 */
import {
  playMusicNoise,
  playMusicPad,
  playMusicTone,
  type AudioBusContext,
} from '../engine/audio/audioUtils';
import type { BiomeMusicProfile } from '../engine/audio/musicProfiles';
import type { AudioDirectorSnapshot, AudioMusicState } from './audioStateDirector';

export type AdaptiveMusicTier = 'exploration' | 'combat' | 'climax';

export const ADAPTIVE_MUSIC_FADE_SEC = 0.8;
export const LOW_HP_CLIMAX_THRESHOLD = 2;
export const RIFT_PRESSURE_CLIMAX_THRESHOLD = 4;

export interface AdaptiveMusicTierInput {
  readonly inHub: boolean;
  readonly hostiles: number;
  readonly bossActive: boolean;
  readonly localHp: number;
  readonly riftPressure?: number;
}

/** Pure resolver mapping live room/combat state to the active adaptive music tier. */
export function resolveAdaptiveMusicTier(input: AdaptiveMusicTierInput): AdaptiveMusicTier {
  if (input.inHub) return 'exploration';
  if (input.bossActive) return 'climax';
  if (!Number.isFinite(input.hostiles) || input.hostiles <= 0) return 'exploration';
  if (input.localHp > 0 && input.localHp <= LOW_HP_CLIMAX_THRESHOLD) return 'climax';
  if ((input.riftPressure ?? 0) >= RIFT_PRESSURE_CLIMAX_THRESHOLD) return 'climax';
  return 'combat';
}

export const ADAPTIVE_LAYER_TARGETS: Readonly<
  Record<AdaptiveMusicTier, Readonly<Record<AdaptiveMusicTier, number>>>
> = {
  exploration: { exploration: 1, combat: 0, climax: 0 },
  combat: { exploration: 0.55, combat: 1, climax: 0 },
  climax: { exploration: 0.35, combat: 1, climax: 1 },
};

const TIERS: readonly AdaptiveMusicTier[] = ['exploration', 'combat', 'climax'];

function makeLayerBus(baseBus: AudioBusContext, getGain: () => GainNode | null): AudioBusContext {
  return {
    get ctx() { return baseBus.ctx; },
    get sfxGain() { return baseBus.sfxGain; },
    get musicGain() { return getGain(); },
    get delaySend() { return baseBus.delaySend; },
    get noiseBuffer() { return baseBus.noiseBuffer; },
    get muted() { return baseBus.muted; },
    get musicMuted() { return baseBus.musicMuted; },
    get pitchScale() { return baseBus.pitchScale; },
    registerVoice: (dur, stop) => baseBus.registerVoice?.(dur, stop),
  };
}

export class AdaptiveMusicLayers {
  private ctx: AudioContext | null = null;
  private activeTier: AdaptiveMusicTier = 'exploration';
  private directorSnapshot: AudioDirectorSnapshot | null = null;
  private readonly gains: Record<AdaptiveMusicTier, GainNode | null> = {
    exploration: null,
    combat: null,
    climax: null,
  };
  private refugeGain: GainNode | null = null;
  private readonly fadeEndSec: Record<AdaptiveMusicTier, number> = {
    exploration: 0,
    combat: 0,
    climax: 0,
  };
  private refugeFadeEndSec = 0;
  private lastSquadPulseSec = -1;
  private squadPulseIndex = 0;
  private readonly layerBuses: Record<AdaptiveMusicTier, AudioBusContext>;
  private readonly refugeBus: AudioBusContext;

  constructor(baseBus: AudioBusContext) {
    this.layerBuses = {
      exploration: makeLayerBus(baseBus, () => this.gains.exploration),
      combat: makeLayerBus(baseBus, () => this.gains.combat),
      climax: makeLayerBus(baseBus, () => this.gains.climax),
    };
    this.refugeBus = makeLayerBus(baseBus, () => this.refugeGain);
  }

  public get tier(): AdaptiveMusicTier {
    return this.activeTier;
  }

  public get musicState(): AudioMusicState | null {
    return this.directorSnapshot?.state ?? null;
  }

  public get currentDirectorSnapshot(): AudioDirectorSnapshot | null {
    return this.directorSnapshot;
  }

  public attach(ctx: AudioContext, musicGain: GainNode): void {
    if (this.ctx === ctx && this.gains.exploration) return;
    this.dispose();
    this.ctx = ctx;

    const snap = this.directorSnapshot;
    const initialTargets = snap ? snap.layers : ADAPTIVE_LAYER_TARGETS[this.activeTier];
    for (let i = 0; i < TIERS.length; i++) {
      const id = TIERS[i];
      const g = ctx.createGain();
      g.gain.value = initialTargets[id];
      g.connect(musicGain);
      this.gains[id] = g;
      this.fadeEndSec[id] = 0;
    }

    const rg = ctx.createGain();
    rg.gain.value = snap ? snap.layers.refuge : 0;
    rg.connect(musicGain);
    this.refugeGain = rg;
    this.refugeFadeEndSec = 0;
  }

  public setTier(next: AdaptiveMusicTier): void {
    if (this.activeTier === next) return;
    this.activeTier = next;
    if (this.directorSnapshot !== null) return;
    this.rampGains(ADAPTIVE_LAYER_TARGETS[next], 0, ADAPTIVE_MUSIC_FADE_SEC, false);
  }

  /** Applies a 6-state director snapshot (handles Sahri squad BPM, terror withdrawal, refuge motifs, and loss hard-cut). */
  public applyDirectorSnapshot(snapshot: AudioDirectorSnapshot): void {
    this.directorSnapshot = snapshot;
    this.activeTier =
      snapshot.state === 'horde'
        ? 'climax'
        : snapshot.state === 'squad'
          ? 'combat'
          : 'exploration';
    if (snapshot.state !== 'squad') {
      this.lastSquadPulseSec = -1;
      this.squadPulseIndex = 0;
    }
    this.rampGains(snapshot.layers, snapshot.layers.refuge, snapshot.fadeSec, snapshot.hardCut);
  }

  /** Returns gain control to legacy 3-tier `setTier` transitions. */
  public clearDirectorOverride(): void {
    this.directorSnapshot = null;
    this.lastSquadPulseSec = -1;
    this.squadPulseIndex = 0;
    this.rampGains(ADAPTIVE_LAYER_TARGETS[this.activeTier], 0, ADAPTIVE_MUSIC_FADE_SEC, false);
  }

  private rampGains(
    targets: Readonly<Record<AdaptiveMusicTier, number>>,
    refugeTarget: number,
    fadeSec: number,
    hardCut: boolean,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const dur = hardCut ? 0 : Math.max(0.02, fadeSec);
    for (let i = 0; i < TIERS.length; i++) {
      const id = TIERS[i];
      const node = this.gains[id];
      if (!node) continue;
      this.applyGainRamp(node.gain, targets[id], now, dur, hardCut);
      this.fadeEndSec[id] = hardCut ? 0 : now + dur;
    }
    if (this.refugeGain) {
      this.applyGainRamp(this.refugeGain.gain, refugeTarget, now, dur, hardCut);
      this.refugeFadeEndSec = hardCut ? 0 : now + dur;
    }
  }

  private applyGainRamp(
    param: AudioParam,
    target: number,
    now: number,
    dur: number,
    hardCut: boolean,
  ): void {
    try {
      param.cancelScheduledValues(now);
      if (hardCut) {
        param.setValueAtTime(target, now);
      } else {
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(target, now + dur);
      }
    } catch {
      // Ignore automation edge errors on closing contexts.
    }
  }

  public isLayerAudible(layer: AdaptiveMusicTier): boolean {
    if (this.directorSnapshot?.hardCut || this.directorSnapshot?.silenceActive) return false;
    const target = this.directorSnapshot
      ? this.directorSnapshot.layers[layer]
      : ADAPTIVE_LAYER_TARGETS[this.activeTier][layer];
    if (target > 0.001) return true;
    const ctx = this.ctx;
    return Boolean(ctx && ctx.currentTime < this.fadeEndSec[layer]);
  }

  public isRefugeAudible(): boolean {
    if (this.directorSnapshot?.hardCut || this.directorSnapshot?.silenceActive) return false;
    if ((this.directorSnapshot?.layers.refuge ?? 0) > 0.001) return true;
    const ctx = this.ctx;
    return Boolean(ctx && ctx.currentTime < this.refugeFadeEndSec);
  }

  public scheduleStep(
    step: number,
    profile: BiomeMusicProfile,
    bossLevel: 0 | 1 | 2 | 3,
  ): void {
    if (!this.ctx || !this.gains.exploration) return;
    const snap = this.directorSnapshot;
    if (snap && (snap.hardCut || snap.state === 'loss' || snap.silenceActive)) return;

    const s = step % 32;
    const barStep = s % 16;
    const scale = profile.scale;
    const root = scale[0];

    if (snap && this.isRefugeAudible()) {
      this.scheduleRefugeMotifStep(s, barStep, snap);
    }

    if (snap && snap.state === 'squad') {
      this.scheduleSquadDryPercussion(snap);
      if (this.isLayerAudible('exploration') && (s === 0 || s === 16)) {
        playMusicPad(this.layerBuses.exploration, root, 1.8, 0.028, 420);
      }
      return;
    }

    const isTerror = snap?.state === 'terror';
    if (this.isLayerAudible('exploration')) {
      const bus = this.layerBuses.exploration;
      const cutoffScale = isTerror ? 0.58 : 1;
      // Sanctuary / Room Cleared: brooding biome pad + sparse hypnotic bass + atmospheric pulse
      if (s === 0 || s === 16) {
        const chordShift = s === 16 ? 2 : 0;
        const [p0, p1] = profile.padIndices;
        playMusicPad(bus, scale[(p0 + chordShift) % scale.length], 2.1, 0.045, 580 * cutoffScale);
        playMusicPad(bus, scale[(p1 + chordShift) % scale.length], 2.1, 0.032, 740 * cutoffScale);
      }
      if (barStep === 0 || barStep === 8) {
        playMusicTone(bus, root * 0.5, 0.4, 'sine', 0.04, root * 0.48, 200 * cutoffScale, false);
      }
      if (!isTerror && barStep % 4 === 0) {
        const bassIdx = profile.bassPattern[barStep] % scale.length;
        playMusicTone(bus, scale[bassIdx] * 0.5, 0.24, 'triangle', 0.05, undefined, 360, false);
      }
      if (!isTerror && (barStep === 2 || barStep === 10 || barStep === 14)) {
        const note = scale[profile.arpPattern[barStep] % scale.length] * 2;
        playMusicTone(bus, note, 0.28, 'sine', 0.022, undefined, 1900, true);
      }
    }

    if (this.isLayerAudible('combat')) {
      const bus = this.layerBuses.combat;
      // 1. Kick drum
      if (barStep % 4 === 0 || (s >= 16 && barStep === 14)) {
        playMusicTone(bus, 124, 0.11, 'sine', 0.115, 38, 320, false);
      }
      // 2. Crisp tactical snare on beats 4 & 12
      if (barStep === 4 || barStep === 12) {
        playMusicNoise(bus, 0.08, 0.048, 1500, true);
        playMusicTone(bus, 205, 0.055, 'triangle', 0.044, 92, 900, false);
      }
      // 3. Textured hi-hat groove
      if (barStep % 2 === 1 || barStep === 14) {
        playMusicNoise(bus, 0.024, barStep % 4 === 3 ? 0.022 : 0.013, 5600, false);
      }
      // 4. Driving biome bassline
      const bassIdx = profile.bassPattern[barStep] % scale.length;
      playMusicTone(
        bus,
        scale[bassIdx] * 0.5,
        0.115,
        profile.bassWave,
        0.056,
        undefined,
        profile.filterBase + (barStep % 4 === 0 ? 180 : 0),
        false,
      );
      // 5. Melodic biome lead motif
      if (barStep % 2 === 0 || barStep === 11 || barStep === 15) {
        const arpIdx = profile.arpPattern[barStep] % scale.length;
        const mult = s >= 16 && barStep % 4 === 0 ? 2 : 1.5;
        playMusicTone(
          bus,
          scale[arpIdx] * mult,
          0.11,
          profile.leadWave,
          0.024,
          undefined,
          1750,
          barStep % 4 === 0,
        );
      }
      // 6. Atmospheric pad swell on bar downbeats
      if (s === 0 || s === 16) {
        const [p0, p1] = profile.padIndices;
        playMusicPad(bus, scale[p0], 1.7, 0.036, 780);
        playMusicPad(bus, scale[p1] * 1.5, 1.7, 0.024, 940);
      }
    }

    if (this.isLayerAudible('climax')) {
      const bus = this.layerBuses.climax;
      const effectiveBoss = snap?.state === 'horde' ? Math.max(bossLevel, 2) : bossLevel;
      const p2 = effectiveBoss >= 2;
      const p3 = effectiveBoss >= 3;
      // Upper tense arpeggio
      if (barStep % 2 === 0 || p2) {
        const mult = barStep % 4 === 0 ? 3 : 2;
        const noteFreq = scale[profile.arpPattern[barStep] % scale.length] * mult;
        playMusicTone(bus, noteFreq, 0.095, 'square', p3 ? 0.026 : 0.018, undefined, 2400, barStep % 4 === 0);
      }
      // Dramatic brass-synth bar swell
      if (s === 0 || s === 16) {
        playMusicPad(bus, root * 2, 1.6, 0.04, 1400);
        playMusicPad(bus, scale[4] * 2, 1.6, 0.03, 1600);
      }
      if (p2) {
        if (barStep === 6 || barStep === 10) {
          playMusicTone(bus, 140, 0.11, 'sine', 0.12, 34, 340, false);
        }
        playMusicNoise(bus, 0.026, 0.015, 5600, false);
      }
      if (p3) {
        if (barStep === 2) {
          playMusicTone(bus, 152, 0.11, 'sine', 0.135, 34, 340, false);
        }
        if (barStep === 15) {
          playMusicNoise(bus, 0.095, 0.064, 1300, true);
          playMusicTone(bus, 225, 0.065, 'triangle', 0.055, 88, 1100, false);
        }
      }
    }
  }

  /** Dry percussion locked to the Sahri squad breathing BPM (`squad` state). */
  private scheduleSquadDryPercussion(snap: AudioDirectorSnapshot): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const pulseSec = (60 / Math.max(44, snap.sahriBpm)) * 0.5;
    const now = ctx.currentTime;
    if (this.lastSquadPulseSec >= 0 && now - this.lastSquadPulseSec < pulseSec * 0.85) return;
    this.lastSquadPulseSec = now;

    const bus = this.layerBuses.combat;
    const phase = this.squadPulseIndex % 4;
    this.squadPulseIndex += 1;

    if (phase === 0) {
      // Heavy dry skin thud on first breath beat
      playMusicTone(bus, 108, 0.085, 'sine', 0.12, 42, 260, false);
    } else if (phase === 1) {
      // Paired double-breath dry rim tick
      playMusicNoise(bus, 0.032, 0.048, 2200, false);
      playMusicTone(bus, 310, 0.035, 'triangle', 0.04, 140, 900, false);
    } else if (phase === 2) {
      // Muted marching tom
      playMusicTone(bus, 146, 0.07, 'triangle', 0.072, 74, 420, false);
    } else {
      // Crisp stick click closing the cadence
      playMusicNoise(bus, 0.022, 0.036, 3600, false);
    }
  }

  /** Warm, safe act-specific refuge chord motif (`refuge` state). */
  private scheduleRefugeMotifStep(s: number, barStep: number, snap: AudioDirectorSnapshot): void {
    const motif = snap.refugeMotif;
    const bus = this.refugeBus;
    const [n0, n1, n2, n3] = motif.chordHz;
    if (s === 0) {
      playMusicPad(bus, n0, 2.5, 0.048, motif.filterHz);
      playMusicPad(bus, n1, 2.5, 0.036, motif.filterHz * 1.1);
    } else if (s === 16) {
      playMusicPad(bus, n1, 2.5, 0.042, motif.filterHz);
      playMusicPad(bus, n2, 2.5, 0.034, motif.filterHz * 1.15);
    }
    if (barStep === 0 || barStep === 6 || barStep === 12) {
      const pick = barStep === 0 ? n0 : barStep === 6 ? n2 : n3;
      playMusicTone(bus, pick * 2, 0.42, 'sine', 0.022, undefined, motif.filterHz * 1.6, true);
    }
  }

  public dispose(): void {
    for (let i = 0; i < TIERS.length; i++) {
      const id = TIERS[i];
      try { this.gains[id]?.disconnect(); } catch { /* ignore */ }
      this.gains[id] = null;
      this.fadeEndSec[id] = 0;
    }
    try { this.refugeGain?.disconnect(); } catch { /* ignore */ }
    this.refugeGain = null;
    this.refugeFadeEndSec = 0;
    this.lastSquadPulseSec = -1;
    this.squadPulseIndex = 0;
    this.ctx = null;
  }
}
