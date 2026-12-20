/**
 * Commercial Audio Director (`commercialAudioDirector.ts`):
 * Coordinates the master mix bus, stereo biome ambience engine, 3-layer adaptive music,
 * positional stereo panning pool, rate-limited Foley drain, and page visibility suspend/resume.
 */
import type { BiomeId } from '../core/types';
import type { AudioBusContext } from '../engine/audio/audioUtils';
import { AdaptiveMusicLayers, resolveAdaptiveMusicTier } from './adaptiveMusicLayers';
import { resolveAmbienceProfileId } from './ambienceProfiles';
import { CommercialAudioMixBus } from './audioMixBus';
import { BiomeAmbienceEngine } from './biomeAmbienceEngine';
import {
  computeStereoPan,
  drainFoleyCues,
  FOLEY_MIN_INTERVAL_MS,
  FoleyRateLimiter,
  StereoPannerPool,
  type FoleyCategory,
  type FoleyCueKind,
} from './combatFoleyAndSpatial';

export interface AudioSceneInput {
  readonly dtSec: number;
  readonly active: boolean;
  readonly inHub: boolean;
  readonly biome: BiomeId;
  readonly hostiles: number;
  readonly bossActive: boolean;
  readonly localHp: number;
  readonly riftPressure: number;
  readonly listenerX: number;
  readonly listenerWorldWidth: number;
}

export class CommercialAudioDirector {
  public readonly mixBus = new CommercialAudioMixBus();
  public readonly ambience = new BiomeAmbienceEngine();
  public readonly music: AdaptiveMusicLayers;
  public readonly spatial = new StereoPannerPool();
  private readonly foleyLimiter = new FoleyRateLimiter(FOLEY_MIN_INTERVAL_MS);

  private ctx: AudioContext | null = null;
  private listenerX = 0;
  private listenerWorldWidth = 1280;
  private hidden = false;
  private visibilityBound = false;

  private readonly onVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      this.hidden = true;
      this.ambience.suspend();
      this.ctx?.suspend().catch(() => {});
    } else {
      this.hidden = false;
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  };

  constructor(baseBus: AudioBusContext) {
    this.music = new AdaptiveMusicLayers(baseBus);
  }

  public attachLayers(ctx: AudioContext, musicGain: GainNode, ambienceBus: GainNode): void {
    this.ctx = ctx;
    this.music.attach(ctx, musicGain);
    this.ambience.attach(ctx, ambienceBus);
    this.spatial.attach(ctx);
    this.bindVisibility();
  }

  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    this.hidden = Boolean(document.hidden);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  public updateScene(input: AudioSceneInput, muted: boolean, _musicMuted: boolean): void {
    if (Number.isFinite(input.listenerX)) this.listenerX = input.listenerX;
    if (Number.isFinite(input.listenerWorldWidth) && input.listenerWorldWidth > 0) {
      this.listenerWorldWidth = input.listenerWorldWidth;
    }

    if (input.active) {
      this.music.setTier(
        resolveAdaptiveMusicTier({
          inHub: input.inHub,
          hostiles: input.hostiles,
          bossActive: input.bossActive,
          localHp: input.localHp,
          riftPressure: input.riftPressure,
        }),
      );
    }

    const intensity = Number.isFinite(input.riftPressure)
      ? Math.max(0, Math.min(1, input.riftPressure / 5))
      : 0;
    this.ambience.update({
      active: input.active && !this.hidden,
      muted,
      profile: resolveAmbienceProfileId(input.inHub, input.biome),
      intensity,
    });
  }

  public panForWorldX(worldX: number): number {
    return computeStereoPan(worldX, this.listenerX, this.listenerWorldWidth);
  }

  public allowFoley(category: FoleyCategory): boolean {
    if (!this.ctx) return false;
    return this.foleyLimiter.tryAcquire(category, this.ctx.currentTime * 1000);
  }

  public drainFoley(
    play: (kind: FoleyCueKind, worldX: number, variant: number) => void,
    muted: boolean,
  ): void {
    const canPlay = Boolean(this.ctx && this.ctx.state === 'running' && !muted && !this.hidden);
    drainFoleyCues((kind, worldX, variant) => {
      if (!canPlay) return;
      if (!this.allowFoley(kind)) return;
      play(kind, worldX, variant);
    });
  }

  public dispose(): void {
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.visibilityBound = false;
    }
    this.music.dispose();
    this.ambience.dispose();
    this.spatial.dispose();
    this.mixBus.dispose();
    this.foleyLimiter.reset();
    this.ctx = null;
  }
}
