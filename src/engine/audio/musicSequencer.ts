import type { BiomeId } from '../../core/types';
import type { AdaptiveMusicLayers } from '../../audio/adaptiveMusicLayers';
import {
  playMusicPad,
  type AudioBusContext,
} from './audioUtils';
import { homeThemeFor, playHomeStep, TITLE_THEME } from './homeTheme';
import {
  BIOME_MUSIC_PROFILES,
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
  private currentStepMs = TITLE_THEME.stepMs;
  private musicMode: MusicMode = 'title';
  private musicBiome: BiomeId = 'tech';
  private bossPhaseLevel: 1 | 2 | 3 = 1;
  /** Acts already finished: which state of the song of Amarra is heard. */
  private actsDone = 0;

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
    const nextStepMs =
      mode === 'title' ? TITLE_THEME.stepMs : mode === 'home' ? homeThemeFor(this.actsDone).stepMs : computeMusicStepMs(mode, biome, level);
    // The song starts at its first bar; the rest just goes on.
    if (mode !== this.musicMode && (mode === 'title' || mode === 'home')) this.step = 0;
    const tempoChanged = Math.abs(nextStepMs - this.currentStepMs) >= 4;
    this.musicMode = mode;
    this.musicBiome = biome;
    this.bossPhaseLevel = level;
    this.currentStepMs = nextStepMs;
    return tempoChanged;
  }

  public setActsDone(actsDone: number): void {
    this.actsDone = actsDone;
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
    const step = this.step;
    this.step += 1;
    if (this.musicMode === 'title' || this.musicMode === 'home') {
      playHomeStep(this.bus, this.musicMode === 'title' ? TITLE_THEME : homeThemeFor(this.actsDone), step);
      return;
    }

    const profile = BIOME_MUSIC_PROFILES[this.musicBiome] ?? BIOME_MUSIC_PROFILES.tech;

    if (this.musicMode === 'paused') {
      // Soft atmospheric pad hold only
      if (step % 16 === 0) {
        playMusicPad(this.bus, profile.scale[0], 2.2, 0.036, 460);
      }
      return;
    }

    this.layers.scheduleStep(step, profile, this.musicMode === 'boss' ? this.bossPhaseLevel : 0);
  }
}
