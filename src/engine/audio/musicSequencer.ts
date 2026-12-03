import type { BiomeId } from '../../core/types';
import {
  playMusicNoise,
  playMusicPad,
  playMusicTone,
  type AudioBusContext,
} from './audioUtils';
import {
  BIOME_MUSIC_PROFILES,
  TITLE_CHIME_STEPS,
  computeMusicStepMs,
  type MusicMode,
} from './musicProfiles';

/**
 * Adaptive procedural background soundtrack sequencer across Title,
 * Exploration/Sanctuary, Biome Combat, Boss Fight, Phase 2 Overdrive, and Paused states.
 */
export class MusicSequencer {
  private timer: number | null = null;
  private step = 0;
  private currentStepMs = 122;
  private musicMode: MusicMode = 'title';
  private musicBiome: BiomeId = 'tech';
  private bossPhaseLevel: 1 | 2 | 3 = 1;

  constructor(private readonly bus: AudioBusContext) {}

  public get mode(): MusicMode {
    return this.musicMode;
  }

  public get biome(): BiomeId {
    return this.musicBiome;
  }

  public get isBossMusicPlaying(): boolean {
    return this.musicMode === 'boss' && this.timer !== null;
  }

  public setBossPhase2(phaseOrFlag: boolean | 1 | 2 | 3): void {
    this.bossPhaseLevel =
      typeof phaseOrFlag === 'boolean' ? (phaseOrFlag ? 2 : 1) : phaseOrFlag >= 3 ? 3 : phaseOrFlag === 2 ? 2 : 1;
  }

  public setState(mode: MusicMode, biome: BiomeId, bossIntensity: boolean | 1 | 2 | 3 = false): boolean {
    const level: 1 | 2 | 3 =
      typeof bossIntensity === 'boolean' ? (bossIntensity ? 2 : 1) : bossIntensity >= 3 ? 3 : bossIntensity === 2 ? 2 : 1;
    const nextStepMs = computeMusicStepMs(mode, biome, level);
    const tempoChanged = Math.abs(nextStepMs - this.currentStepMs) >= 4;
    this.musicMode = mode;
    this.musicBiome = biome;
    this.bossPhaseLevel = level;
    this.currentStepMs = nextStepMs;
    return tempoChanged;
  }

  public syncTimerAfterStateChange(tempoChanged: boolean): void {
    if (this.timer !== null && tempoChanged) {
      this.restartInterval();
    } else {
      this.ensureRunning();
    }
  }

  public ensureRunning(): void {
    if (typeof window === 'undefined') return;
    if (this.timer !== null) return;
    this.restartInterval();
  }

  public restartInterval(): void {
    if (typeof window === 'undefined') return;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
    }
    this.timer = window.setInterval(() => {
      this.triggerStep();
    }, this.currentStepMs);
  }

  public stop(): void {
    if (this.timer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private triggerStep(): void {
    if (this.bus.muted || this.bus.musicMuted || !this.bus.ctx || this.bus.ctx.state !== 'running') return;
    const step = this.step % 32;
    const barStep = step % 16;
    this.step += 1;

    const profile = BIOME_MUSIC_PROFILES[this.musicBiome] ?? BIOME_MUSIC_PROFILES.tech;
    const scale = profile.scale;
    const root = scale[0];

    if (this.musicMode === 'paused') {
      // Soft atmospheric pad hold only
      if (step === 0 || step === 16) {
        playMusicPad(this.bus, root, 2.2, 0.036, 460);
      }
      return;
    }

    if (this.musicMode === 'title') {
      // Halo CE-inspired atmospheric space/obsidian choir pad + resonant crystalline chimes
      if (step === 0) {
        playMusicPad(this.bus, root, 2.6, 0.048, 620);
        playMusicPad(this.bus, scale[4], 2.5, 0.036, 760);
      } else if (step === 16) {
        playMusicPad(this.bus, scale[2], 2.6, 0.044, 680);
        playMusicPad(this.bus, scale[5], 2.4, 0.032, 820);
      }
      // Subtle slow heartbeat sub-pulse
      if (barStep === 0 || barStep === 8) {
        playMusicTone(this.bus, root * 0.5, 0.32, 'sine', 0.055, root * 0.48, 220, false);
      }
      // Sparse ethereal chime notes sent to spatial delay
      if (TITLE_CHIME_STEPS[step] !== undefined) {
        const note = scale[TITLE_CHIME_STEPS[step] % scale.length] * 2;
        playMusicTone(this.bus, note, 0.55, 'sine', 0.028, undefined, 2600, true);
      }
      return;
    }

    if (this.musicMode === 'explore') {
      // Sanctuary / Room Cleared: brooding biome pad + sparse hypnotic bass + atmospheric pulse
      if (step === 0 || step === 16) {
        const chordShift = step === 16 ? 2 : 0;
        const [p0, p1] = profile.padIndices;
        playMusicPad(this.bus, scale[(p0 + chordShift) % scale.length], 2.1, 0.045, 580);
        playMusicPad(this.bus, scale[(p1 + chordShift) % scale.length], 2.1, 0.032, 740);
      }
      if (barStep % 4 === 0) {
        const bassIdx = profile.bassPattern[barStep] % scale.length;
        playMusicTone(this.bus, scale[bassIdx] * 0.5, 0.24, 'triangle', 0.05, undefined, 360, false);
      }
      if (barStep === 2 || barStep === 10 || barStep === 14) {
        const note = scale[profile.arpPattern[barStep] % scale.length] * 2;
        playMusicTone(this.bus, note, 0.28, 'sine', 0.022, undefined, 1900, true);
      }
      return;
    }

    if (this.musicMode === 'combat') {
      // Full biome-adaptive procedural combat soundtrack!
      // 1. Kick drum
      if (barStep % 4 === 0 || (step >= 16 && barStep === 14)) {
        playMusicTone(this.bus, 124, 0.11, 'sine', 0.115, 38, 320, false);
      }
      // 2. Crisp tactical snare on beats 4 & 12
      if (barStep === 4 || barStep === 12) {
        playMusicNoise(this.bus, 0.08, 0.048, 1500, true);
        playMusicTone(this.bus, 205, 0.055, 'triangle', 0.044, 92, 900, false);
      }
      // 3. Textured hi-hat groove
      if (barStep % 2 === 1 || barStep === 14) {
        playMusicNoise(this.bus, 0.024, barStep % 4 === 3 ? 0.022 : 0.013, 5600, false);
      }
      // 4. Driving biome bassline
      const bassIdx = profile.bassPattern[barStep] % scale.length;
      const bassOct = step >= 16 && barStep >= 12 ? 0.5 : 0.5;
      playMusicTone(
        this.bus,
        scale[bassIdx] * bassOct,
        0.115,
        profile.bassWave,
        0.056,
        undefined,
        profile.filterBase + (barStep % 4 === 0 ? 180 : 0),
        false,
      );
      // 5. Melodic biome lead motif (alternates octave on 2nd bar for phrasing)
      if (barStep % 2 === 0 || barStep === 11 || barStep === 15) {
        const arpIdx = profile.arpPattern[barStep] % scale.length;
        const mult = step >= 16 && barStep % 4 === 0 ? 2 : 1.5;
        playMusicTone(
          this.bus,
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
      if (step === 0 || step === 16) {
        const [p0, p1] = profile.padIndices;
        playMusicPad(this.bus, scale[p0], 1.7, 0.036, 780);
        playMusicPad(this.bus, scale[p1] * 1.5, 1.7, 0.024, 940);
      }
      return;
    }

    // BOSS MODE (+ Phase 2 Overdrive + Phase 3 Climax)
    const p2 = this.bossPhaseLevel >= 2;
    const p3 = this.bossPhaseLevel >= 3;
    // 1. Heavy double-kick
    if (barStep % 4 === 0 || barStep === 14 || (p2 && (barStep === 6 || barStep === 10)) || (p3 && barStep === 2)) {
      playMusicTone(this.bus, p3 ? 152 : 140, 0.11, 'sine', 0.135, 34, 340, false);
    }
    // 2. Industrial metallic snare
    if (barStep === 4 || barStep === 12 || (p3 && barStep === 15)) {
      playMusicNoise(this.bus, 0.095, 0.064, 1300, true);
      playMusicTone(this.bus, 225, 0.065, 'triangle', 0.055, 88, 1100, false);
    }
    // 3. Relentless 16th hi-hats in Phase 2/3
    if (barStep % 2 === 1 || p2) {
      playMusicNoise(this.bus, 0.026, barStep % 4 === 2 ? 0.026 : 0.015, p3 ? 6200 : 5200, false);
    }
    // 4. Aggressive pulsing octave bassline
    const bassIdx = profile.bassPattern[barStep] % scale.length;
    const bassFreq = scale[bassIdx] * (p2 && barStep % 2 === 1 ? 1.0 : 0.5);
    playMusicTone(this.bus, bassFreq, 0.095, 'sawtooth', 0.062, undefined, p3 ? 1180 : p2 ? 980 : 640, false);
    // 5. Boss lead arpeggio
    if (barStep % 2 === 0 || p2) {
      const mult = p3 && barStep % 4 === 0 ? 3 : p2 ? 2 : 1.5;
      const noteFreq = scale[profile.arpPattern[barStep] % scale.length] * mult;
      playMusicTone(
        this.bus,
        noteFreq,
        0.095,
        'square',
        p3 ? 0.036 : p2 ? 0.032 : 0.025,
        undefined,
        p3 ? 2350 : 1950,
        barStep % 4 === 0,
      );
    }
    // 6. Dramatic brass bar chord
    if (barStep === 0 || (p3 && barStep === 8)) {
      playMusicPad(this.bus, root * 2, 0.85, 0.036, 1180);
      playMusicPad(this.bus, scale[4] * 1.5, 0.85, 0.028, 1320);
    }
  }
}
