import type { BiomeId } from '../../core/types';
import type { AdaptiveMusicLayers } from '../../audio/adaptiveMusicLayers';
import {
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

  constructor(
    private readonly bus: AudioBusContext,
    private readonly layers: AdaptiveMusicLayers,
  ) {}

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
    if (this.musicMode === 'scene') return;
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

    this.layers.scheduleStep(step, profile, this.musicMode === 'boss' ? this.bossPhaseLevel : 0);
  }
}
