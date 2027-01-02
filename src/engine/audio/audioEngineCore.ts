import type { BiomeId, TelegraphTier } from '../../core/types';
import type { ImpactDuckIntensity } from '../../audio/audioMixBus';
import {
  playShellCasingClinkSfx,
  playWallRicochetSfx,
  type FoleyCueKind,
} from '../../audio/combatFoleyAndSpatial';
import {
  CommercialAudioDirector,
  type AudioSceneInput,
} from '../../audio/commercialAudioDirector';
import { AmbientBiomeBed, type AmbientBiomeStateInput } from './ambientBiomeBed';
import {
  computeDeterministicPitchFactor,
  createFourBusAudioGraph,
  evaluateMixerBusGains,
  MIXER_POLICY,
  playLowHpHeartbeatSfx,
  VoicePoolLimiter,
  type AudioBusId,
  type MixerBusGains,
} from './audioMixer';
import { createWhiteNoiseBuffer, type AudioBusContext } from './audioUtils';
import { computeTargetMusicGain, type MusicMode } from './musicProfiles';
import { MusicSequencer } from './musicSequencer';
import {
  ECHO_REST_SILENCE_BED_GAIN,
  ECHO_REST_SILENCE_SEC,
  ECHO_WAVER_AMBIENT_DUCK_GAIN,
  ECHO_WAVER_MUSIC_DUCK_GAIN,
} from './sfxWorldCues';

/**
 * Core audio engine lifecycle, bus routing, dynamic ducking, spatial panning scope,
 * adaptive music tiering, and stereo biome ambience orchestration.
 */
export class AudioEngineCore {
  protected ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dangerGain: GainNode | null = null;
  private playerGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = false;
  protected lastTrackTickMs = 0;
  protected shotVariationIdx = 0;
  private activeSfxBus: Exclude<AudioBusId, 'music'> = 'player';
  private activeVoiceGroup: string | null = null;
  private activePitchScale = 1;
  private spatialPan: number | null = null;
  private spatialTarget: AudioNode | null = null;
  private spatialNode: AudioNode | null = null;

  private lowHpActive = false;
  protected dangerDuckTier: 'none' | TelegraphTier = 'none';
  protected dangerDuckHoldSec = 0;
  private musicDuckRemainingMs = 0;
  private echoWaveringActive = false;
  private echoRestSilenceRemainingSec = 0;
  private heartbeatAccumSec = MIXER_POLICY.heartbeatIntervalSec * 0.85;
  private readonly voiceLimiter = new VoicePoolLimiter(MIXER_POLICY.maxVoicesPerGroup);

  protected readonly bus: AudioBusContext;
  protected readonly director: CommercialAudioDirector;
  private readonly sequencer: MusicSequencer;
  private readonly ambientBed = new AmbientBiomeBed();

  private readonly playQueuedFoley = (kind: FoleyCueKind, worldX: number, variant: number): void => {
    this.atWorldX(worldX, () => {
      this.withBus('ambient', kind === 'casing' ? 'foley_casing' : 'foley_wall', () => {
        if (kind === 'casing') playShellCasingClinkSfx(this.bus, variant);
        else playWallRicochetSfx(this.bus);
      });
    });
  };

  constructor() {
    const getEngine = () => this;
    this.bus = {
      get ctx() { return getEngine().ctx; },
      get sfxGain() {
        const eng = getEngine();
        const base =
          eng.activeSfxBus === 'danger'
            ? eng.dangerGain
            : eng.activeSfxBus === 'ambient'
              ? eng.ambientGain
              : eng.playerGain;
        return eng.resolveSpatialTarget(base);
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
    this.director = new CommercialAudioDirector(this.bus);
    this.sequencer = new MusicSequencer(this.bus, this.director.music);
  }

  private resolveSpatialTarget(base: AudioNode | null): AudioNode | null {
    if (!base || this.spatialPan === null || Math.abs(this.spatialPan) < 0.02) return base;
    if (this.spatialTarget === base && this.spatialNode) return this.spatialNode;
    const panner = this.director.spatial.acquire(base, this.spatialPan);
    this.spatialTarget = base;
    this.spatialNode = panner;
    return panner;
  }

  /** Runs `fn` with positional stereo panning derived from `worldX`. */
  public atWorldX(worldX: number, fn: () => void): void {
    const prevPan = this.spatialPan;
    const prevTarget = this.spatialTarget;
    const prevNode = this.spatialNode;
    this.spatialPan = this.director.panForWorldX(worldX);
    this.spatialTarget = null;
    this.spatialNode = null;
    try {
      fn();
    } finally {
      this.spatialPan = prevPan;
      this.spatialTarget = prevTarget;
      this.spatialNode = prevNode;
    }
  }

  public triggerImpactDuck(intensity: ImpactDuckIntensity): void {
    this.director.mixBus.triggerImpactDuck(intensity);
  }

  public updateAudioScene(input: AudioSceneInput): void {
    this.director.updateScene(input, this.muted, this.musicMuted);
    this.director.drainFoley(this.playQueuedFoley, this.muted);
  }

  public get isMuted(): boolean { return this.muted; }
  public get isMusicMuted(): boolean { return this.musicMuted; }
  public get isBossMusicPlaying(): boolean { return this.sequencer.isBossMusicPlaying; }
  public get masterVolume(): number { return this.director.mixBus.masterVolume; }
  public get musicVolume(): number { return this.director.mixBus.musicVolume; }
  public get sfxVolume(): number { return this.director.mixBus.sfxVolume; }

  public setMasterVolume(volume: number): number {
    return this.director.mixBus.setMasterVolume(volume);
  }

  public setMusicVolume(volume: number): number {
    return this.director.mixBus.setMusicVolume(volume);
  }

  public setSfxVolume(volume: number): number {
    const next = this.director.mixBus.setSfxVolume(volume);
    this.syncBusGains();
    return next;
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
    const nodes = createFourBusAudioGraph(
      ctx,
      this.director.mixBus,
      this.muted ? 0 : 0.92,
      this.computeTargetMusicGain(),
    );
    this.masterGain = nodes.masterGain;
    this.dangerGain = nodes.dangerGain;
    this.playerGain = nodes.playerGain;
    this.ambientGain = nodes.ambientGain;
    this.musicGain = nodes.musicGain;
    this.delaySend = nodes.delaySend;
    this.noiseBuffer = createWhiteNoiseBuffer(ctx);
    this.ambientBed.attach(ctx, nodes.ambienceBus, this.noiseBuffer);
    this.director.attachLayers(ctx, nodes.musicGain, nodes.ambienceBus);
  }

  protected withBus(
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

  protected nextPlayerPitch(): number {
    return computeDeterministicPitchFactor(++this.shotVariationIdx, MIXER_POLICY.playerPitchVariance);
  }

  protected stopVoiceGroup(group: string): void {
    this.voiceLimiter.stopGroup(group);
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

  public triggerEchoRestSilence(durationSec: number = ECHO_REST_SILENCE_SEC): void {
    this.echoRestSilenceRemainingSec = Math.max(this.echoRestSilenceRemainingSec, durationSec);
    this.syncBusGains();
  }

  public clearEchoAudioDuck(): void {
    if (!this.echoWaveringActive && this.echoRestSilenceRemainingSec <= 0) return;
    this.echoWaveringActive = false;
    this.echoRestSilenceRemainingSec = 0;
    this.syncBusGains();
  }

  /** Updates dynamic ducking, low-HP bed LPF tension, and 1.1s danger-bus heartbeat SFX. */
  public updateMixState(
    dtSec: number,
    state: {
      lowHp: boolean;
      activeDangerTier?: 'none' | TelegraphTier;
      echoWavering?: boolean;
      allowEchoSilence?: boolean;
    },
  ): void {
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    const prevLowHp = this.lowHpActive;
    const prevDanger = this.dangerDuckTier;
    const prevMusicDuck = this.musicDuckRemainingMs > 0;
    const prevEchoWaver = this.echoWaveringActive;
    const prevEchoSilence = this.echoRestSilenceRemainingSec > 0;

    this.lowHpActive = state.lowHp;
    this.echoWaveringActive = Boolean(state.echoWavering);
    if (state.allowEchoSilence === false) {
      this.echoRestSilenceRemainingSec = 0;
    } else if (this.echoRestSilenceRemainingSec > 0) {
      this.echoRestSilenceRemainingSec = Math.max(0, this.echoRestSilenceRemainingSec - dt);
    }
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

    if (
      prevLowHp !== this.lowHpActive ||
      prevDanger !== this.dangerDuckTier ||
      prevMusicDuck !== (this.musicDuckRemainingMs > 0) ||
      prevEchoWaver !== this.echoWaveringActive ||
      prevEchoSilence !== (this.echoRestSilenceRemainingSec > 0)
    ) {
      this.syncBusGains();
    }
  }

  public playLowHpHeartbeat(): void {
    this.withBus('danger', 'danger_heartbeat', () => playLowHpHeartbeatSfx(this.bus));
  }

  private computeTargetMusicGain(): number {
    return computeTargetMusicGain(this.sequencer.mode, this.muted, this.musicMuted);
  }

  protected syncBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const mix = this.getCurrentMixGains();
    const echoSilenced = this.echoRestSilenceRemainingSec > 0;
    const echoMusicMult = echoSilenced
      ? ECHO_REST_SILENCE_BED_GAIN
      : this.echoWaveringActive
        ? ECHO_WAVER_MUSIC_DUCK_GAIN
        : 1;
    const echoAmbienceMult = echoSilenced
      ? ECHO_REST_SILENCE_BED_GAIN
      : this.echoWaveringActive
        ? ECHO_WAVER_AMBIENT_DUCK_GAIN
        : 1;
    const bedTau = echoSilenced ? 0.04 : this.echoWaveringActive ? 0.1 : 0.18;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.92, now, 0.03);
    this.dangerGain?.gain.setTargetAtTime(mix.danger, now, 0.02);
    this.ambientGain?.gain.setTargetAtTime(mix.ambient, now, 0.05);
    this.director.mixBus.ambienceBus?.gain.setTargetAtTime(
      mix.ambient * this.director.mixBus.sfxVolume * echoAmbienceMult,
      now,
      bedTau,
    );
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setTargetAtTime(this.computeTargetMusicGain() * mix.music * echoMusicMult, now, bedTau);
    this.director.mixBus.setLowHpMixTension(this.lowHpActive);
    if (this.muted) {
      this.ambientBed.stop();
      this.director.ambience.suspend();
    }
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
    if (mode === 'paused') {
      this.ambientBed.stop();
      this.director.ambience.suspend();
    }
    this.syncBusGains();
    this.sequencer.syncTimerAfterStateChange(tempoChanged);
  }

  /** The song of Amarra, as it sounds after `actsDone` acts. */
  public playHomeMusic(actsDone: number, biome: BiomeId): void {
    this.sequencer.setActsDone(actsDone);
    this.setMusicState('home', biome);
  }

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
    this.director.ambience.suspend();
  }
}
