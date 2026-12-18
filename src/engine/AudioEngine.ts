import type { BiomeId, EnemyArchetype, HazardKind, TelegraphTier, WeaponId } from '../core/types';
import {
  computeDeterministicPitchFactor,
  createFourBusAudioGraph,
  evaluateMixerBusGains,
  MIXER_POLICY,
  playLowHpHeartbeatSfx,
  playMpCycleSfx,
  playPerfectParrySfx,
  playThermalVentSfx,
  VoicePoolLimiter,
  type AudioBusId,
  type MixerBusGains,
} from './audio/audioMixer';
import { createWhiteNoiseBuffer, type AudioBusContext } from './audio/audioUtils';
import { AmbientBiomeBed, type AmbientBiomeStateInput } from './audio/ambientBiomeBed';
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
  private dangerGain: GainNode | null = null;
  private playerGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicLpf: BiquadFilterNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = false;
  private lastTrackTickMs = 0;
  private shotVariationIdx = 0;
  private activeSfxBus: Exclude<AudioBusId, 'music'> = 'player';
  private activeVoiceGroup: string | null = null;
  private activePitchScale = 1;
  private lowHpActive = false;
  private dangerDuckTier: 'none' | TelegraphTier = 'none';
  private dangerDuckHoldSec = 0;
  private musicDuckRemainingMs = 0;
  private heartbeatAccumSec = MIXER_POLICY.heartbeatIntervalSec * 0.85;
  private readonly voiceLimiter = new VoicePoolLimiter(MIXER_POLICY.maxVoicesPerGroup);

  private readonly bus: AudioBusContext;
  private readonly sequencer: MusicSequencer;
  private readonly ambientBed = new AmbientBiomeBed();

  constructor() {
    const getEngine = () => this;
    this.bus = {
      get ctx() { return getEngine().ctx; },
      get sfxGain() {
        const eng = getEngine();
        if (eng.activeSfxBus === 'danger') return eng.dangerGain;
        if (eng.activeSfxBus === 'ambient') return eng.ambientGain;
        return eng.playerGain;
      },
      get musicGain() { return getEngine().musicGain; },
      get delaySend() { return getEngine().delaySend; },
      get noiseBuffer() { return getEngine().noiseBuffer; },
      get muted() { return getEngine().muted; },
      get musicMuted() { return getEngine().musicMuted; },
      get pitchScale() { return getEngine().activePitchScale; },
      registerVoice: (durationSec, stopFn) => {
        const eng = getEngine();
        if (!eng.activeVoiceGroup || !eng.ctx) return;
        eng.voiceLimiter.acquire(eng.activeVoiceGroup, eng.ctx.currentTime * 1000, durationSec * 1000, stopFn);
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
    const nodes = createFourBusAudioGraph(ctx, this.muted ? 0 : 0.92, this.computeTargetMusicGain());
    this.masterGain = nodes.masterGain;
    this.dangerGain = nodes.dangerGain;
    this.playerGain = nodes.playerGain;
    this.ambientGain = nodes.ambientGain;
    this.musicGain = nodes.musicGain;
    this.musicLpf = nodes.musicLpf;
    this.delaySend = nodes.delaySend;
    this.noiseBuffer = createWhiteNoiseBuffer(ctx);
    this.ambientBed.attach(ctx, nodes.ambientGain, this.noiseBuffer);
  }

  private withBus(
    bus: Exclude<AudioBusId, 'music'>,
    group: string | null,
    fn: () => void,
    pitchScale = 1,
  ): void {
    const prevBus = this.activeSfxBus;
    const prevGroup = this.activeVoiceGroup;
    const prevPitch = this.activePitchScale;
    this.activeSfxBus = bus;
    this.activeVoiceGroup = group;
    this.activePitchScale = pitchScale;
    try {
      fn();
    } finally {
      this.activeSfxBus = prevBus;
      this.activeVoiceGroup = prevGroup;
      this.activePitchScale = prevPitch;
    }
  }

  private nextPlayerPitch(): number {
    return computeDeterministicPitchFactor(++this.shotVariationIdx, MIXER_POLICY.playerPitchVariance);
  }

  public getCurrentMixGains(): MixerBusGains {
    return evaluateMixerBusGains({
      lowHp: this.lowHpActive,
      dangerTier: this.dangerDuckTier,
      musicDuckRemainingMs: this.musicDuckRemainingMs,
    });
  }

  public triggerMusicDuck(durationMs: number = MIXER_POLICY.musicDuckMs): void {
    this.musicDuckRemainingMs = Math.max(this.musicDuckRemainingMs, durationMs);
    this.syncBusGains();
  }

  /** Updates dynamic ducking, low-HP music LPF, and 1.1s danger-bus heartbeat SFX. */
  public updateMixState(dtSec: number, state: { lowHp: boolean; activeDangerTier?: 'none' | TelegraphTier }): void {
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    const prevLowHp = this.lowHpActive;
    const prevDanger = this.dangerDuckTier;
    const prevMusicDuck = this.musicDuckRemainingMs > 0;

    this.lowHpActive = state.lowHp;
    if (state.activeDangerTier && state.activeDangerTier !== 'none') {
      this.dangerDuckTier = state.activeDangerTier;
      this.dangerDuckHoldSec = Math.max(this.dangerDuckHoldSec, 0.25);
    } else if (this.dangerDuckHoldSec > 0) {
      this.dangerDuckHoldSec = Math.max(0, this.dangerDuckHoldSec - dt);
      if (this.dangerDuckHoldSec <= 0) this.dangerDuckTier = 'none';
    }
    if (this.musicDuckRemainingMs > 0) {
      this.musicDuckRemainingMs = Math.max(0, this.musicDuckRemainingMs - dt * 1000);
    }

    if (this.lowHpActive) {
      this.heartbeatAccumSec += dt;
      if (this.heartbeatAccumSec >= MIXER_POLICY.heartbeatIntervalSec) {
        this.heartbeatAccumSec %= MIXER_POLICY.heartbeatIntervalSec;
        this.playLowHpHeartbeat();
      }
    } else {
      this.heartbeatAccumSec = MIXER_POLICY.heartbeatIntervalSec * 0.85;
    }

    if (prevLowHp !== this.lowHpActive || prevDanger !== this.dangerDuckTier || prevMusicDuck !== (this.musicDuckRemainingMs > 0)) {
      this.syncBusGains();
    }
  }

  private computeTargetMusicGain(): number {
    return computeTargetMusicGain(this.sequencer.mode, this.muted, this.musicMuted);
  }

  private syncBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const mix = this.getCurrentMixGains();
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.92, now, 0.03);
    this.dangerGain?.gain.setTargetAtTime(mix.danger, now, 0.02);
    this.ambientGain?.gain.setTargetAtTime(mix.ambient, now, 0.05);
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(this.computeTargetMusicGain() * mix.music, now, 0.06);
    this.musicLpf?.frequency.setTargetAtTime(mix.musicLpfHz, now, 0.09);
    if (this.muted) this.ambientBed.stop();
  }

  public updateAmbientAtmosphere(input: AmbientBiomeStateInput): void {
    this.ambientBed.update(input, this.muted);
  }

  public stopAmbientAtmosphere(): void {
    this.ambientBed.stop();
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
    if (mode === 'paused') this.ambientBed.stop();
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
    this.ambientBed.stop();
  }

  public playFlickShot(): void {
    const pitch = this.nextPlayerPitch();
    this.withBus('player', 'player_shot', () => playFlickShotSfx(this.bus, this.shotVariationIdx % 3), pitch);
  }
  public playShotgunBlast(): void { this.withBus('player', 'player_shot', () => playShotgunBlastSfx(this.bus), this.nextPlayerPitch()); }
  public playSniperShot(): void { this.withBus('player', 'player_shot', () => playSniperShotSfx(this.bus), this.nextPlayerPitch()); }
  public playPlasmaZap(): void {
    const pitch = this.nextPlayerPitch();
    this.withBus('player', 'player_shot', () => playPlasmaZapSfx(this.bus, this.shotVariationIdx % 3), pitch);
  }
  public playRocketLaunch(): void { this.withBus('player', 'player_shot', () => playRocketLaunchSfx(this.bus), this.nextPlayerPitch()); }

  public playExoticWeaponShot(weapon: WeaponId): void {
    if (weapon === 'beam_laser' || weapon === 'prism_matrix') {
      const now = performance.now();
      if (now - this.lastTrackTickMs < 95) return;
      this.lastTrackTickMs = now;
    }
    this.withBus('player', 'player_shot', () => playExoticWeaponShotSfx(this.bus, weapon), this.nextPlayerPitch());
  }

  public playMeleeSlash(hitCount: number, deflected = 0): void {
    this.withBus('player', 'player_melee', () => playMeleeSlashSfx(this.bus, hitCount, 0), this.nextPlayerPitch());
    if (deflected > 0) this.playPerfectParry();
  }

  public playPerfectParry(): void {
    this.triggerMusicDuck(MIXER_POLICY.musicDuckMs);
    this.withBus('player', 'player_parry', () => playPerfectParrySfx(this.bus, this.nextPlayerPitch()));
  }

  public playThermalVent(): void { this.withBus('player', 'player_vent', () => playThermalVentSfx(this.bus, this.nextPlayerPitch())); }
  public playMpCycle(): void { this.withBus('player', 'player_mp', () => playMpCycleSfx(this.bus, this.nextPlayerPitch())); }
  public playLowHpHeartbeat(): void { this.withBus('danger', 'danger_heartbeat', () => playLowHpHeartbeatSfx(this.bus)); }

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
    this.withBus('ambient', 'ambient_tick', () => playTrackTickSfx(this.bus, combo));
  }

  public playHit(combo: number, isReflexCrit: boolean): void {
    const bus: Exclude<AudioBusId, 'music'> = isReflexCrit ? 'player' : 'ambient';
    this.withBus(bus, isReflexCrit ? 'player_crit' : 'ambient_hit', () => playHitSfx(this.bus, combo, isReflexCrit), this.nextPlayerPitch());
  }

  public playFeint(archetype: EnemyArchetype = 'feinter'): void {
    this.withBus('danger', 'danger_telegraph', () => playFeintSfx(this.bus, archetype));
  }

  public playTelegraph(archetype: EnemyArchetype = 'feinter', isHeavy = false): void {
    if (isHeavy) {
      this.dangerDuckTier = 'T2';
      this.dangerDuckHoldSec = Math.max(this.dangerDuckHoldSec, MIXER_POLICY.dangerDuckHoldSec);
      this.syncBusGains();
    }
    this.withBus('danger', 'danger_telegraph', () => playTelegraphSfx(this.bus, archetype, isHeavy));
  }

  public playUnifiedTelegraph(tier: TelegraphTier, lockIn = false): void {
    if (tier === 'T2' || tier === 'T3') {
      this.dangerDuckTier = tier;
      this.dangerDuckHoldSec = Math.max(this.dangerDuckHoldSec, MIXER_POLICY.dangerDuckHoldSec);
      this.syncBusGains();
    }
    this.withBus('danger', 'danger_telegraph', () => playUnifiedTelegraphTierSfx(this.bus, tier, lockIn));
  }

  public playShieldClang(): void { this.withBus('ambient', 'ambient_clang', () => playShieldClangSfx(this.bus)); }
  public playChannelInterrupt(): void { this.withBus('player', 'player_interrupt', () => playChannelInterruptSfx(this.bus)); }
  public playEnemyAttack(archetype: EnemyArchetype, variant?: string): void { this.withBus('ambient', 'ambient_enemy', () => playEnemyAttackSfx(this.bus, archetype, variant)); }
  public playKill(isBoss = false, archetype: EnemyArchetype = 'feinter', isElite = false): void { this.withBus('player', 'player_kill', () => playKillSfx(this.bus, isBoss, archetype, isElite)); }
  public playDash(): void { this.withBus('player', 'player_dash', () => playDashSfx(this.bus), this.nextPlayerPitch()); }
  public playPlayerHurt(): void { this.withBus('danger', 'danger_hurt', () => playPlayerHurtSfx(this.bus)); }
  public playPickup(kind: 'vitality' | 'shard' | 'mana' = 'shard'): void {
    if (kind === 'mana') { this.playMpCycle(); return; }
    this.withBus('ambient', 'ambient_pickup', () => playPickupSfx(this.bus, kind));
  }
  public playRoomClear(): void { this.withBus('player', 'player_clear', () => playRoomClearSfx(this.bus)); }
  public playRelicPickup(isRareOrHigher = false): void { this.withBus('player', 'player_relic', () => playRelicPickupSfx(this.bus, isRareOrHigher)); }
  public playSynergyActivated(): void { this.withBus('player', 'player_synergy', () => playSynergyActivatedSfx(this.bus)); }
  public playPeakMomentStinger(toneSeed = 0, lowHp = false): void {
    this.triggerMusicDuck(MIXER_POLICY.musicDuckMs);
    this.withBus('player', 'player_peak', () => playPeakMomentStingerSfx(this.bus, toneSeed, lowHp));
  }
  public playCatalystProc(lowHp = false): void { this.withBus('player', 'player_catalyst', () => playCatalystProcSfx(this.bus, lowHp)); }
  public playTacticalPing(kind: 'target' | 'danger' | 'assist' = 'target'): void {
    const pitch = kind === 'danger' ? 0.88 : kind === 'assist' ? 1.14 : 1.02;
    this.withBus('player', 'player_ping', () => playMpCycleSfx(this.bus), pitch);
  }
  public playChaliceDryClick(): void { this.withBus('danger', 'danger_chalice', () => playChaliceDryClickSfx(this.bus)); }
  public playDefeat(): void { this.withBus('danger', 'danger_defeat', () => playDefeatSfx(this.bus)); }
}
