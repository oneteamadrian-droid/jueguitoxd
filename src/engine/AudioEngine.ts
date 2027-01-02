import type { BiomeId, EnemyArchetype, HazardKind, PickupKind, TelegraphTier, WeaponId } from '../core/types';
import { getPickupCalibre } from '../data/ammoTable';
import type { RadioSpeakerId } from '../data/radioCommsCatalog';
import type { TruceDrum } from '../data/truceScore';
import {
  AudioStateDirector,
  isAudioMusicState,
  type AudioActId,
  type AudioDirectorSnapshot,
  type AudioMusicState,
  type CombatEchoEventKind,
  type DeathRadioEchoClip,
  type TerrorWithdrawalStage,
} from '../audio/audioStateDirector';
import {
  createConcreteImpulseBuffer,
  playAmarraBell as playAmarraBellSynth,
  playBreathCue as playBreathCueSynth,
  playDoorAmbienceCue as playDoorAmbienceCueSynth,
  playMedkitChannelCue as playMedkitChannelCueSynth,
  playMuffledDeathRadioEcho,
  playReversedRainPulse as playReversedRainPulseSynth,
  type BreathCueKind,
  type DoorAmbienceCueKind,
} from '../audio/bastionAudioSynth';
import {
  playComboChainChimeSfx,
  playHeavyParryRingSfx,
  playTelegraphLockTickSfx,
} from '../audio/combatFoleyAndSpatial';
import { AudioEngineCore } from './audio/audioEngineCore';
import { MIXER_POLICY, playMpCycleSfx, playPerfectParrySfx, playThermalVentSfx, type AudioBusId } from './audio/audioMixer';
import type { MusicMode } from './audio/musicProfiles';
import {
  playBossIntroStingerSfx,
  playBossPhaseChangeSfx,
  playCatalystProcSfx,
  playChaliceDryClickSfx,
  playChannelInterruptSfx,
  playDefeatSfx,
  playElementalReactionSfx,
  playEnemyAttackSfx,
  playExplosionSfx,
  playFeintSfx,
  playGashaponSpinSfx,
  playKillSfx,
  playPeakMomentStingerSfx,
  playPickupSfx,
  playRelicPickupSfx,
  playRerollSfx,
  playRoomClearSfx,
  playShieldBreakSfx,
  playShieldClangSfx,
  playSynergyActivatedSfx,
  playTelegraphSfx,
  playUnifiedTelegraphTierSfx,
} from './audio/sfxCombatEnv';
import {
  buildRadioBreathStep,
  buildRadioCommSteps,
  buildRadioKnockSteps,
  RADIO_MUSIC_DUCK_MS,
  type RadioKnockMode,
} from './audio/sfxRadioComms';
import { playEndingSfx, type EndingSound } from './audio/sfxEndings';
import { playPlaceSfx, type PlaceSound } from './audio/sfxPlaces';
import { playDialCue, playRadioSetEnd, RadioStatic, type RadioSetEnd } from './audio/sfxRadioDial';
import type { DialCue } from '../systems/radioDial';
import {
  playBodyWoundSfx,
  playBossPieceSfx,
  playDinnerOverSfx,
  playStatueSetSfx,
  playStretcherLiftSfx,
} from './audio/sfxBreaking';
import type { DescentCueKind } from '../data/descent';
import type { RoomMachineKind } from '../data/roomMachines';
import {
  playCalClapSfx,
  playCorpseCutSfx,
  playCorpseKnockSfx,
  playDescentCueSfx,
  playEchoEtchStrokeSfx,
  playEchoPlatePickupSfx,
  playEchoRestExhaleSfx,
  playEchoReviveSnapSfx,
  playEchoWaverOnsetSfx,
  playJoinedVoicesSfx,
  playLampLeverSfx,
  playLampsDieSfx,
  playLampsReturnSfx,
  playLevantadoKnockSfx,
  playMetalWhisperSfx,
  playOwnBreathSfx,
  playPageTurnSfx,
  playPencilStrokeSfx,
  playRoomMachineSfx,
  playSluiceDropSfx,
  playStalkStepSfx,
  SECOND_KNOCK_MS,
} from './audio/sfxWorldCues';
import { playSahriBreathSfx, playTruceDrumSfx, playYharaNoteSfx } from './audio/sfxTruce';
import { playMareaCombatBreathSfx, type MareaBreathMode } from './audio/sfxMareaBreath';
import {
  playAbilityPulseSfx,
  playAmmoDryClickSfx,
  playAmmoPickupSfx,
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

export type { MusicMode, AudioMusicState, AudioActId, BreathCueKind, DoorAmbienceCueKind, CombatEchoEventKind, DeathRadioEchoClip };

/**
 * Rich procedural Web Audio engine:
 * - Commercial master limiter + sidechain impact ducking + unfiltered SFX bus
 * - Continuous stereo biome/Hub ambience + 3-layer adaptive music (Exploration / Combat / Climax)
 * - Positional stereo panning + rate-limited physical Foley + cyclic multi-layered weapon/enemy SFX
 */
export class AudioEngine extends AudioEngineCore {
  private readonly radioStatic = new RadioStatic();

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
    this.triggerImpactDuck('heavy');
    this.withBus('player', 'player_parry', () => playPerfectParrySfx(this.bus, this.nextPlayerPitch()));
    if (this.director.allowFoley('parry')) {
      this.withBus('player', 'player_parry_ring', () => playHeavyParryRingSfx(this.bus));
    }
  }

  private lastChainChimeMs = -1000;

  /** Escalating pentatonic/harmonic chime on `sfxBus` (pitch step `0..6`, rate-limited `>= 60ms`). */
  public playComboChainChime(kind: 'kill' | 'parry', pitchStep: number): void {
    const now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0;
    if (now - this.lastChainChimeMs < 60) return;
    this.lastChainChimeMs = now;
    this.withBus('player', kind === 'parry' ? 'player_parry_chain' : 'player_kill_chain', () =>
      playComboChainChimeSfx(this.bus, kind, pitchStep),
    );
  }

  public playTelegraphLockTick(): void {
    if (!this.director.allowFoley('telegraph_tick')) return;
    this.withBus('danger', 'danger_lock_tick', () => playTelegraphLockTickSfx(this.bus));
  }

  public playThermalVent(): void { this.withBus('player', 'player_vent', () => playThermalVentSfx(this.bus, this.nextPlayerPitch())); }
  public playMpCycle(): void { this.withBus('player', 'player_mp', () => playMpCycleSfx(this.bus, this.nextPlayerPitch())); }
  public playAbilityPulse(): void { playAbilityPulseSfx(this.bus); }
  public playElementalReaction(): void { playElementalReactionSfx(this.bus); }
  public playGashaponSpin(outcome: 'jackpot' | 'consumable' | 'junk' | 'explode'): void { playGashaponSpinSfx(this.bus, outcome); }
  public playReroll(): void { playRerollSfx(this.bus); }
  public playBossIntroStinger(): void { playBossIntroStingerSfx(this.bus); }
  public playBossPhaseChange(): void { playBossPhaseChangeSfx(this.bus); }
  public playExplosion(kind: HazardKind | 'rocket'): void { this.withBus('player', 'player_explosion', () => playExplosionSfx(this.bus, kind)); }
  public playShieldBreak(): void { playShieldBreakSfx(this.bus); }
  public playWeaponSwitch(): void { playWeaponSwitchSfx(this.bus); }
  public playLowMana(): void { playLowManaSfx(this.bus); }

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
  public playPickup(kind: PickupKind = 'shard'): void {
    if (kind === 'mana') { this.playMpCycle(); return; }
    const calibre = getPickupCalibre(kind);
    if (calibre) { this.withBus('player', 'ammo_pickup', () => playAmmoPickupSfx(this.bus, calibre)); return; }
    this.withBus('ambient', 'ambient_pickup', () => playPickupSfx(this.bus, kind === 'vitality' ? 'vitality' : 'shard'));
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
  private readonly radioTimers = new Set<ReturnType<typeof setTimeout>>();

  private scheduleRadioStep(atMs: number, play: () => void): void {
    if (atMs === 0) {
      play();
      return;
    }
    const timer = setTimeout(() => {
      this.radioTimers.delete(timer);
      play();
    }, atMs);
    this.radioTimers.add(timer);
  }

  /** Cancels pending scheduled radio timers and immediately silences active radio voices. */
  public stopRadioAudio(): void {
    for (const timer of this.radioTimers) clearTimeout(timer);
    this.radioTimers.clear();
    this.stopVoiceGroup('player_radio');
  }

  /** Plays only the speaker's rising inhale without click or voice blips (Echo is silent). */
  public playRadioBreath(speaker: RadioSpeakerId): void {
    const step = buildRadioBreathStep(speaker);
    if (!step) return;
    this.triggerMusicDuck(RADIO_MUSIC_DUCK_MS);
    this.withBus('player', 'player_radio', () => step.play(this.bus));
  }

  /** Radio click, inhale (living only), voice blips and static tail for one transmission. */
  public playRadioComm(speaker: RadioSpeakerId, voiceAs?: RadioSpeakerId): void {
    this.stopRadioAudio();
    this.triggerMusicDuck(RADIO_MUSIC_DUCK_MS);
    for (const step of buildRadioCommSteps(speaker, voiceAs)) {
      this.scheduleRadioStep(step.atMs, () => this.withBus('player', 'player_radio', () => step.play(this.bus)));
    }
  }
  /** Two dry mic knocks from the player, or Echo's muffled ~900 ms playback without breath. */
  public playRadioKnock(mode: RadioKnockMode = 'live'): void {
    for (const step of buildRadioKnockSteps(mode)) {
      this.scheduleRadioStep(step.atMs, () => this.withBus('player', 'player_radio', () => step.play(this.bus)));
    }
  }
  /** The radio of Tres while it is up (`systems/radioDial.ts`). */
  public playRadioDial(cues: readonly DialCue[]): void {
    this.withBus('player', 'player_dial', () => cues.forEach((cue) => playDialCue(this.bus, cue)));
  }
  public setRadioStatic(level: number): void { this.withBus('player', null, () => this.radioStatic.set(this.bus, level)); }
  public playRadioSet(end: RadioSetEnd, worldX: number): void {
    this.atWorldX(worldX, () => this.withBus('ambient', 'radio_set', () => playRadioSetEnd(this.bus, end)));
  }
  public playAmmoDryClick(): void { this.withBus('player', 'ammo_dry', () => playAmmoDryClickSfx(this.bus)); }
  public playChaliceDryClick(): void { this.withBus('danger', 'danger_chalice', () => playChaliceDryClickSfx(this.bus)); }
  public playCorpseKnock(worldX: number): void {
    this.knockTwice(worldX, () => this.withBus('ambient', 'corpse_knock', () => playCorpseKnockSfx(this.bus)));
  }
  public playCorpseCut(): void { this.withBus('player', 'corpse_cut', () => playCorpseCutSfx(this.bus)); }
  public playBossPiece(index = 0): void { this.withBus('player', 'boss_piece', () => playBossPieceSfx(this.bus, index)); }
  public playBodyWound(wound = 1): void { this.withBus('player', 'body_wound', () => playBodyWoundSfx(this.bus, wound)); }
  public playStatueSet(): void { this.withBus('ambient', 'statue_set', () => playStatueSetSfx(this.bus)); }
  public playStretcherLift(): void { this.withBus('ambient', 'stretcher_lift', () => playStretcherLiftSfx(this.bus)); }
  public playEnding(sound: EndingSound, worldX?: number, weight = 1): void {
    const play = (): void => void this.withBus('ambient', `ending_${sound}`, () => playEndingSfx(this.bus, sound, weight));
    if (worldX === undefined) play();
    else this.atWorldX(worldX, play);
  }
  /** No voice group: one cough or one hammer is many voices, and `controllerPlaceSounds` already spaces them out. */
  public playPlace(sound: PlaceSound, worldX: number, gain = 1, seed?: number): void {
    this.atWorldX(worldX, () => this.withBus('ambient', null, () => playPlaceSfx(this.bus, sound, gain, seed)));
  }
  public playDinnerOver(): void { this.withBus('ambient', 'dinner_over', () => playDinnerOverSfx(this.bus)); }
  public playLampLever(worldX: number): void {
    this.atWorldX(worldX, () => this.withBus('ambient', 'lamp_lever', () => playLampLeverSfx(this.bus)));
  }
  public playStalkStep(worldX: number): void {
    this.atWorldX(worldX, () => this.withBus('ambient', 'stalk_step', () => playStalkStepSfx(this.bus)));
  }
  public playSluiceDrop(worldX: number): void {
    this.atWorldX(worldX, () => this.withBus('ambient', 'sluice_drop', () => playSluiceDropSfx(this.bus)));
  }
  public playRoomMachine(kind: RoomMachineKind, step: 'used' | 'acts', worldX: number): void {
    this.atWorldX(worldX, () => this.withBus('ambient', 'room_machine', () => playRoomMachineSfx(this.bus, kind, step)));
  }
  public playCalClap(worldX: number): void {
    this.atWorldX(worldX, () => this.withBus('ambient', 'cal_clap', () => playCalClapSfx(this.bus)));
  }
  public playDescentCue(kind: DescentCueKind, worldX: number): void {
    this.atWorldX(worldX, () => this.withBus('ambient', 'descent', () => playDescentCueSfx(this.bus, kind)));
  }
  public playForgeWhisper(worldX: number): void { this.atWorldX(worldX, () => this.withBus('ambient', 'metal_whisper', () => playMetalWhisperSfx(this.bus))); }
  public playOwnBreath(note: 'in' | 'out', breath: number): void { this.withBus('ambient', 'own_breath', () => playOwnBreathSfx(this.bus, note, breath)); }
  public playLampsDie(): void { this.withBus('ambient', 'lamps_die', () => playLampsDieSfx(this.bus)); }
  public playLampsReturn(): void { this.withBus('ambient', 'lamps_return', () => playLampsReturnSfx(this.bus)); }
  public playLevantadoKnock(worldX: number): void {
    this.knockTwice(worldX, () => this.withBus('ambient', 'levantado_knock', () => playLevantadoKnockSfx(this.bus)));
  }
  /** What is getting up is more than one. `phase` as in `data/infection.ts`. */
  public playLevantadoRise(worldX: number, phase: number): void {
    this.playLevantadoKnock(worldX);
    if (phase > 1) this.withBus('ambient', 'levantado_voices', () => playJoinedVoicesSfx(this.bus, phase));
  }
  /** The second knock sets its bus and its side again: by then the first call has given them back. */
  private knockTwice(worldX: number, knock: () => void): void {
    this.atWorldX(worldX, knock);
    setTimeout(() => this.atWorldX(worldX, knock), SECOND_KNOCK_MS);
  }
  /** Too long for the shared panners of `atWorldX`: the shots of the ring would drag it from side to side. */
  public playSahriBreath(worldX: number, note: 0 | 1, voice: number): void {
    this.withBus('ambient', 'sahri_breath', () => playSahriBreathSfx(this.bus, note, voice, this.director.panForWorldX(worldX)));
  }
  public playMareaBreath(worldX: number, note: 0 | 1, voice: number, mode: MareaBreathMode, isMudo = false): void {
    this.withBus('ambient', isMudo ? 'marea_breath_mudo' : 'marea_breath', () =>
      playMareaCombatBreathSfx(this.bus, note, voice, this.director.panForWorldX(worldX), mode),
    );
  }
  public cutMudoBreath(): void {
    this.stopVoiceGroup('marea_breath_mudo');
  }
  public playTruceDrum(kind: TruceDrum): void { playTruceDrumSfx(this.bus, kind); }
  public playYharaNote(hz: number, sec: number, volume: number): void { playYharaNoteSfx(this.bus, hz, sec, volume); }
  public playEchoPlatePickup(): void { this.withBus('player', 'echo_plate', () => playEchoPlatePickupSfx(this.bus)); }
  public playEchoWaverOnset(): void { this.withBus('player', 'echo_waver', () => playEchoWaverOnsetSfx(this.bus)); }
  public playEchoEtchStroke(progress: number): void { this.withBus('player', 'echo_etch', () => playEchoEtchStrokeSfx(this.bus, progress)); }
  public playPageTurn(): void { this.withBus('player', 'page_turn', () => playPageTurnSfx(this.bus)); }
  public playPencilStroke(): void { this.withBus('player', 'pencil_stroke', () => playPencilStrokeSfx(this.bus)); }
  public playEchoRest(): void {
    this.triggerEchoRestSilence();
    this.withBus('player', 'echo_rest', () => playEchoRestExhaleSfx(this.bus));
  }
  public playEchoRevive(): void {
    this.clearEchoAudioDuck();
    this.withBus('danger', 'echo_revive', () => playEchoReviveSnapSfx(this.bus));
  }
  public playDefeat(): void { this.withBus('danger', 'danger_defeat', () => playDefeatSfx(this.bus)); }

  private readonly stateDirector = new AudioStateDirector();
  private concreteWetInput: GainNode | null = null;
  private concreteWetCtx: AudioContext | null = null;

  private nowMs(explicitMs?: number): number {
    if (explicitMs !== undefined && Number.isFinite(explicitMs)) return explicitMs;
    return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
  }

  private getConcreteWetSend(): AudioNode | null {
    const ctx = this.ctx;
    const sfxBus = this.director.mixBus.sfxBus;
    if (!ctx || !sfxBus || typeof ctx.createConvolver !== 'function') return null;
    if (this.concreteWetCtx === ctx && this.concreteWetInput) return this.concreteWetInput;
    const impulse = createConcreteImpulseBuffer(ctx);
    if (!impulse) return null;
    try {
      const wetIn = ctx.createGain();
      wetIn.gain.value = 0.28;
      const convolver = ctx.createConvolver();
      convolver.buffer = impulse;
      wetIn.connect(convolver);
      convolver.connect(sfxBus);
      this.concreteWetCtx = ctx;
      this.concreteWetInput = wetIn;
      return wetIn;
    } catch { return null; }
  }

  private playBastionCue(
    busId: Exclude<AudioBusId, 'music'>,
    group: string,
    fn: (ctx: AudioContext, dest: AudioNode, now: number) => boolean,
  ): boolean {
    if (this.isMuted || !this.ctx) return false;
    let played = false;
    this.withBus(busId, group, () => {
      if (this.ctx && this.bus.sfxGain) played = fn(this.ctx, this.bus.sfxGain, this.ctx.currentTime);
    });
    return played;
  }

  /** Sets a canonical 6-state reactive music state or a legacy sequencer `MusicMode`. */
  public setMusicState(state: AudioMusicState, actId?: AudioActId | string): void;
  public setMusicState(mode: MusicMode, biome: BiomeId, bossIntensity?: boolean | 1 | 2 | 3): void;
  public setMusicState(
    stateOrMode: AudioMusicState | MusicMode,
    actOrBiome?: AudioActId | BiomeId | string,
    bossIntensity: boolean | 1 | 2 | 3 = false,
  ): void {
    if (isAudioMusicState(stateOrMode)) {
      const snap = this.stateDirector.setState(stateOrMode, actOrBiome);
      this.director.music.applyDirectorSnapshot(snap);
      if (snap.hardCut) {
        if (this.ctx && this.bus.musicGain) {
          const now = this.ctx.currentTime;
          try {
            this.bus.musicGain.gain.cancelScheduledValues(now);
            this.bus.musicGain.gain.setValueAtTime(0, now);
          } catch { /* ignore closing contexts */ }
        }
        this.director.ambience.suspend();
      } else {
        this.syncBusGains();
      }
      return;
    }
    this.director.music.clearDirectorOverride();
    super.setMusicState(stateOrMode, actOrBiome as BiomeId, bossIntensity);
  }

  public getMusicDirectorState(): AudioDirectorSnapshot { return this.stateDirector.getSnapshot(); }
  public getRemainingActSilences(actId: AudioActId | string): number { return this.stateDirector.getRemainingActSilences(actId); }
  public resetActSilenceBudget(actId?: AudioActId | string): void { this.stateDirector.resetActSilenceBudget(actId); }
  public advanceTerrorWithdrawal(dtSec: number): AudioDirectorSnapshot {
    const snap = this.stateDirector.advanceTerrorWithdrawal(dtSec);
    if (snap.state === 'terror') this.director.music.applyDirectorSnapshot(snap);
    return snap;
  }
  public setTerrorWithdrawalStage(stage: TerrorWithdrawalStage): AudioDirectorSnapshot {
    const snap = this.stateDirector.setTerrorStage(stage);
    if (snap.state === 'terror') this.director.music.applyDirectorSnapshot(snap);
    return snap;
  }
  public setSahriBreathCadence(bpm: number): number {
    const snap = this.stateDirector.setSahriBreathCadence(bpm);
    if (this.director.music.musicState !== null) this.director.music.applyDirectorSnapshot(snap);
    return snap.sahriBpm;
  }
  public triggerActSilence(actId: AudioActId | string, reason: string): boolean {
    if (!this.stateDirector.tryConsumeActSilence(actId, reason)) return false;
    this.director.music.applyDirectorSnapshot(this.stateDirector.getSnapshot());
    return true;
  }
  public playAmarraBell(): boolean {
    return this.playBastionCue('ambient', 'amarra_bell', (ctx, dest, now) => {
      const ok = playAmarraBellSynth(ctx, dest, now);
      const wet = ok ? this.getConcreteWetSend() : null;
      if (wet) playAmarraBellSynth(ctx, wet, now + 0.008);
      return ok;
    });
  }
  public playReversedRainPulse(intensity = 0.7): boolean {
    return this.playBastionCue('ambient', 'reversed_rain_pulse', (ctx, dest, now) => playReversedRainPulseSynth(ctx, dest, now, intensity));
  }
  public playBreathCue(kind: BreathCueKind): boolean {
    const busId: Exclude<AudioBusId, 'music'> = kind === 'sahri_double' ? 'ambient' : 'player';
    return this.playBastionCue(busId, `breath_${kind}`, (ctx, dest, now) => playBreathCueSynth(ctx, dest, now, kind));
  }
  public recordCombatEchoEvent(kind: CombatEchoEventKind, intensity = 0.7, nowMs?: number): void {
    this.stateDirector.recordCombatEchoEvent(kind, this.nowMs(nowMs), intensity);
  }
  public captureDeathRadioEcho(nowMs?: number): DeathRadioEchoClip {
    return this.stateDirector.captureDeathRadioEcho(this.nowMs(nowMs));
  }
  public playDeathRadioEcho(): boolean {
    const clip = this.stateDirector.consumeDeathRadioEcho();
    if (!clip) return false;
    this.triggerMusicDuck(Math.max(1200, clip.durationMs + 400));
    return this.playBastionCue('player', 'player_radio', (ctx, dest, now) => playMuffledDeathRadioEcho(ctx, dest, now, clip));
  }
  public playMedkitChannelCue(): boolean {
    return this.playBastionCue('player', 'medkit_channel', playMedkitChannelCueSynth);
  }
  public playDoorAmbienceCue(kind: DoorAmbienceCueKind): boolean {
    return this.playBastionCue('ambient', `door_${kind}`, (ctx, dest, now) => playDoorAmbienceCueSynth(ctx, dest, now, kind));
  }
}
