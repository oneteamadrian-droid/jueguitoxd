import type { BiomeId, EnemyArchetype, HazardKind, TelegraphTier, WeaponId } from '../core/types';
import { createWhiteNoiseBuffer, type AudioBusContext } from './audio/audioUtils';
import { computeTargetMusicGain, type MusicMode } from './audio/musicProfiles';
import { MusicSequencer } from './audio/musicSequencer';
import {
  playBossIntroStingerSfx,
  playBossPhaseChangeSfx,
  playDefeatSfx,
  playElementalReactionSfx,
  playEnemyAttackSfx,
  playExplosionSfx,
  playFeintSfx,
  playGashaponSpinSfx,
  playKillSfx,
  playPickupSfx,
  playRelicPickupSfx,
  playRerollSfx,
  playRoomClearSfx,
  playShieldBreakSfx,
  playSynergyActivatedSfx,
  playTelegraphSfx,
} from './audio/sfxCombatEnv';
import {
  playCatalystProcSfx,
  playChaliceDryClickSfx,
  playPeakMomentStingerSfx,
} from './audio/sfxSynergy';
import {
  playChannelInterruptSfx,
  playShieldClangSfx,
  playUnifiedTelegraphTierSfx,
} from './audio/sfxTelegraphs';
import {
  playAbilityPulseSfx,
  playDashSfx,
  playExoticWeaponShotSfx,
  playFlickShotSfx,
  playHitSfx,
  playLowManaSfx,
  playMeleeSlashSfx,
  playPlasmaZapSfx,
  playPlayerHurtSfx,
  playRocketLaunchSfx,
  playShotgunBlastSfx,
  playSniperShotSfx,
  playTrackTickSfx,
  playWeaponSwitchSfx,
} from './audio/sfxWeapons';

export type { MusicMode };

/**
 * Rich procedural Web Audio engine with:
 * - Master compressor + spatial feedback delay bus for warm, cohesive mix
 * - Adaptive multi-layer background music across Title, Exploration/Sanctuary,
 *   Biome Combat, Boss Fight, and Phase 2 Overdrive
 * - Cyclic & randomized multi-layered weapon firing sounds (5 weapons + melee parry)
 * - Distinct archetype-specific enemy telegraphs, attacks, feints, and KO signatures
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = false;
  private lastTrackTickMs = 0;
  private shotVariationIdx = 0;

  private readonly bus: AudioBusContext;
  private readonly sequencer: MusicSequencer;

  constructor() {
    const getEngine = () => this;
    this.bus = {
      get ctx() {
        return getEngine().ctx;
      },
      get sfxGain() {
        return getEngine().sfxGain;
      },
      get musicGain() {
        return getEngine().musicGain;
      },
      get delaySend() {
        return getEngine().delaySend;
      },
      get noiseBuffer() {
        return getEngine().noiseBuffer;
      },
      get muted() {
        return getEngine().muted;
      },
      get musicMuted() {
        return getEngine().musicMuted;
      },
    };
    this.sequencer = new MusicSequencer(this.bus);
  }

  public get isMuted(): boolean {
    return this.muted;
  }

  public get isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public get isBossMusicPlaying(): boolean {
    return this.sequencer.isBossMusicPlaying;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.initAudioGraph(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.sequencer.ensureRunning();
    this.syncBusGains();
  }

  private initAudioGraph(ctx: AudioContext): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.16;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.92;

    const sfx = ctx.createGain();
    sfx.gain.value = 1.0;

    const music = ctx.createGain();
    music.gain.value = this.computeTargetMusicGain();

    // Lush subtle stereo-like slapback/space echo for atmospheric immersion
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
    delayFilter.connect(compressor);

    sfx.connect(compressor);
    music.connect(compressor);
    compressor.connect(master);
    master.connect(ctx.destination);

    this.masterGain = master;
    this.sfxGain = sfx;
    this.musicGain = music;
    this.delaySend = delaySend;
    this.noiseBuffer = createWhiteNoiseBuffer(ctx);
  }

  private computeTargetMusicGain(): number {
    return computeTargetMusicGain(
      this.sequencer.mode,
      this.muted,
      this.musicMuted,
    );
  }

  private syncBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.92, now, 0.03);

    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(this.computeTargetMusicGain(), now, 0.14);
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncBusGains();
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    this.syncBusGains();
  }

  public toggleMusicMute(): boolean {
    this.musicMuted = !this.musicMuted;
    this.syncBusGains();
    return this.musicMuted;
  }

  public setMusicState(mode: MusicMode, biome: BiomeId, bossIntensity: boolean | 1 | 2 | 3 = false): void {
    const tempoChanged = this.sequencer.setState(mode, biome, bossIntensity);
    this.syncBusGains();
    this.sequencer.syncTimerAfterStateChange(tempoChanged);
  }

  // Backward-compatible boss helpers
  public startBossMusic(biome: BiomeId, phaseOrFlag: boolean | 1 | 2 | 3 = false): void {
    this.setMusicState('boss', biome, phaseOrFlag);
  }

  public setBossMusicIntensity(phaseOrFlag: boolean | 1 | 2 | 3): void {
    if (this.sequencer.mode === 'boss') {
      this.setMusicState('boss', this.sequencer.biome, phaseOrFlag);
    } else {
      this.sequencer.setBossPhase2(phaseOrFlag);
    }
  }

  public stopBossMusic(): void {
    if (this.sequencer.mode === 'boss') {
      this.setMusicState('explore', this.sequencer.biome, false);
    }
  }

  public stopAllMusic(): void {
    this.sequencer.stop();
  }

  public playFlickShot(): void {
    const variant = this.shotVariationIdx++ % 3;
    playFlickShotSfx(this.bus, variant);
  }

  public playShotgunBlast(): void {
    playShotgunBlastSfx(this.bus);
  }

  public playSniperShot(): void {
    playSniperShotSfx(this.bus);
  }

  public playPlasmaZap(): void {
    const variant = this.shotVariationIdx++ % 3;
    playPlasmaZapSfx(this.bus, variant);
  }

  public playRocketLaunch(): void {
    playRocketLaunchSfx(this.bus);
  }

  public playExoticWeaponShot(weapon: WeaponId): void {
    if (weapon === 'beam_laser' || weapon === 'prism_matrix') {
      const now = performance.now();
      if (now - this.lastTrackTickMs < 95) return;
      this.lastTrackTickMs = now;
    }
    playExoticWeaponShotSfx(this.bus, weapon);
  }

  public playMeleeSlash(hitCount: number, deflected = 0): void {
    playMeleeSlashSfx(this.bus, hitCount, deflected);
  }

  public playAbilityPulse(): void {
    playAbilityPulseSfx(this.bus);
  }

  public playElementalReaction(): void {
    playElementalReactionSfx(this.bus);
  }

  public playGashaponSpin(outcome: 'jackpot' | 'consumable' | 'junk' | 'explode'): void {
    playGashaponSpinSfx(this.bus, outcome);
  }

  public playReroll(): void {
    playRerollSfx(this.bus);
  }

  public playBossIntroStinger(): void {
    playBossIntroStingerSfx(this.bus);
  }

  public playBossPhaseChange(): void {
    playBossPhaseChangeSfx(this.bus);
  }

  public playExplosion(kind: HazardKind | 'rocket'): void {
    playExplosionSfx(this.bus, kind);
  }

  public playShieldBreak(): void {
    playShieldBreakSfx(this.bus);
  }

  public playWeaponSwitch(): void {
    playWeaponSwitchSfx(this.bus);
  }

  public playLowMana(): void {
    playLowManaSfx(this.bus);
  }

  public playTrackTick(combo: number): void {
    const now = performance.now();
    if (now - this.lastTrackTickMs < 80) return;
    this.lastTrackTickMs = now;
    playTrackTickSfx(this.bus, combo);
  }

  public playHit(combo: number, isReflexCrit: boolean): void {
    playHitSfx(this.bus, combo, isReflexCrit);
  }

  public playFeint(archetype: EnemyArchetype = 'feinter'): void {
    playFeintSfx(this.bus, archetype);
  }

  public playTelegraph(archetype: EnemyArchetype = 'feinter', isHeavy = false): void {
    playTelegraphSfx(this.bus, archetype, isHeavy);
  }

  public playUnifiedTelegraph(tier: TelegraphTier, lockIn = false): void {
    playUnifiedTelegraphTierSfx(this.bus, tier, lockIn);
  }

  public playShieldClang(): void {
    playShieldClangSfx(this.bus);
  }

  public playChannelInterrupt(): void {
    playChannelInterruptSfx(this.bus);
  }

  public playEnemyAttack(archetype: EnemyArchetype, variant?: string): void {
    playEnemyAttackSfx(this.bus, archetype, variant);
  }

  public playKill(isBoss = false, archetype: EnemyArchetype = 'feinter', isElite = false): void {
    playKillSfx(this.bus, isBoss, archetype, isElite);
  }

  public playDash(): void {
    playDashSfx(this.bus);
  }

  public playPlayerHurt(): void {
    playPlayerHurtSfx(this.bus);
  }

  public playPickup(kind: 'vitality' | 'shard' | 'mana' = 'shard'): void {
    playPickupSfx(this.bus, kind);
  }

  public playRoomClear(): void {
    playRoomClearSfx(this.bus);
  }

  public playRelicPickup(isRareOrHigher = false): void {
    playRelicPickupSfx(this.bus, isRareOrHigher);
  }

  public playSynergyActivated(): void {
    playSynergyActivatedSfx(this.bus);
  }

  public playPeakMomentStinger(toneSeed = 0, lowHp = false): void {
    playPeakMomentStingerSfx(this.bus, toneSeed, lowHp);
  }

  public playCatalystProc(lowHp = false): void {
    playCatalystProcSfx(this.bus, lowHp);
  }

  public playChaliceDryClick(): void {
    playChaliceDryClickSfx(this.bus);
  }

  public playDefeat(): void {
    playDefeatSfx(this.bus);
  }
}
