import type { BiomeId, EnemyArchetype, HazardKind } from '../core/types';

export type MusicMode = 'title' | 'explore' | 'combat' | 'boss' | 'paused';

interface BiomeMusicProfile {
  scale: number[];
  bassPattern: number[];
  arpPattern: number[];
  padIndices: [number, number, number];
  bassWave: OscillatorType;
  leadWave: OscillatorType;
  stepMs: number;
  filterBase: number;
}

const BIOME_MUSIC_PROFILES: Record<BiomeId, BiomeMusicProfile> = {
  tech: {
    // A minor cyber-tactical (Halo CE meets synthwave)
    scale: [110, 123.47, 130.81, 146.83, 164.81, 174.61, 196, 220],
    bassPattern: [0, 0, 0, 4, 0, 0, 5, 4, 2, 2, 4, 2, 0, 0, 6, 4],
    arpPattern: [0, 4, 7, 4, 2, 5, 7, 5, 0, 4, 6, 7, 5, 4, 2, 1],
    padIndices: [0, 4, 7],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    stepMs: 122,
    filterBase: 640,
  },
  lava: {
    // G Phrygian industrial magma
    scale: [98, 103.83, 123.47, 130.81, 146.83, 155.56, 185, 196],
    bassPattern: [0, 0, 1, 0, 0, 0, 4, 1, 0, 0, 5, 4, 3, 1, 0, 1],
    arpPattern: [0, 1, 4, 5, 4, 1, 3, 0, 0, 4, 6, 7, 5, 4, 1, 0],
    padIndices: [0, 4, 5],
    bassWave: 'sawtooth',
    leadWave: 'sawtooth',
    stepMs: 116,
    filterBase: 760,
  },
  ice: {
    // B minor crystalline glass
    scale: [123.47, 138.59, 146.83, 164.81, 185, 196, 220, 246.94],
    bassPattern: [0, 0, 2, 0, 4, 0, 2, 0, 5, 5, 4, 2, 0, 2, 6, 4],
    arpPattern: [0, 2, 4, 7, 6, 4, 2, 4, 0, 4, 7, 6, 4, 2, 1, 2],
    padIndices: [0, 2, 4],
    bassWave: 'triangle',
    leadWave: 'sine',
    stepMs: 128,
    filterBase: 920,
  },
  toxic: {
    // G# Locrian acid pulse
    scale: [103.83, 110, 123.47, 138.59, 146.83, 164.81, 185, 207.65],
    bassPattern: [0, 1, 0, 3, 0, 1, 4, 3, 0, 0, 5, 3, 1, 0, 6, 4],
    arpPattern: [0, 3, 4, 6, 3, 1, 4, 3, 0, 4, 6, 7, 4, 3, 1, 0],
    padIndices: [0, 3, 6],
    bassWave: 'square',
    leadWave: 'sawtooth',
    stepMs: 118,
    filterBase: 690,
  },
  void: {
    // Bb harmonic cosmic gothic
    scale: [116.54, 130.81, 138.59, 155.56, 174.61, 185, 220, 233.08],
    bassPattern: [0, 0, 4, 0, 5, 4, 2, 0, 0, 2, 5, 6, 4, 2, 1, 0],
    arpPattern: [0, 4, 5, 7, 6, 4, 2, 5, 0, 2, 6, 7, 5, 4, 2, 0],
    padIndices: [0, 4, 6],
    bassWave: 'sawtooth',
    leadWave: 'triangle',
    stepMs: 124,
    filterBase: 710,
  },
};

/**
 * Rich procedural Web Audio engine with:
 * - Master compressor + spatial feedback delay bus for warm, cohesive mix
 * - Adaptive multi-layer background music across Title, Exploration/Sanctuary,
 *   Biome Combat, Boss Fight, and Phase 2 Overdrive (with smooth voice-comms ducking)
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
  private voiceDucked = false;
  private lastTrackTickMs = 0;
  private shotVariationIdx = 0;

  // Adaptive background soundtrack sequencer state
  private musicTimer: number | null = null;
  private musicStep = 0;
  private currentStepMs = 122;
  private musicMode: MusicMode = 'title';
  private musicBiome: BiomeId = 'tech';
  private bossPhase2 = false;

  public get isMuted(): boolean {
    return this.muted;
  }

  public get isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public get isBossMusicPlaying(): boolean {
    return this.musicMode === 'boss' && this.musicTimer !== null;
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
    this.ensureMusicLoopRunning();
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

    // Pre-build reusable 1.2s white noise buffer to avoid per-shot GC allocations
    const sampleCount = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private computeTargetMusicGain(): number {
    if (this.muted || this.musicMuted) return 0.0001;
    let base = 0.78;
    if (this.musicMode === 'title') base = 0.62;
    else if (this.musicMode === 'explore') base = 0.64;
    else if (this.musicMode === 'paused') base = 0.28;
    else if (this.musicMode === 'boss') base = 0.92;
    if (this.voiceDucked) base *= 0.3;
    return base;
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

  public setMusicDucking(ducked: boolean): void {
    this.voiceDucked = ducked;
    this.syncBusGains();
  }

  public setMusicState(mode: MusicMode, biome: BiomeId, bossPhase2 = false): void {
    const profile = BIOME_MUSIC_PROFILES[biome] ?? BIOME_MUSIC_PROFILES.tech;
    const nextStepMs =
      mode === 'boss'
        ? bossPhase2
          ? 96
          : 106
        : mode === 'combat'
          ? profile.stepMs
          : mode === 'explore'
            ? Math.round(profile.stepMs * 1.24)
            : 155;

    const tempoChanged = Math.abs(nextStepMs - this.currentStepMs) >= 4;
    this.musicMode = mode;
    this.musicBiome = biome;
    this.bossPhase2 = bossPhase2;
    this.currentStepMs = nextStepMs;

    this.syncBusGains();
    if (this.musicTimer !== null && tempoChanged) {
      this.restartMusicInterval();
    } else {
      this.ensureMusicLoopRunning();
    }
  }

  // Backward-compatible boss helpers
  public startBossMusic(biome: BiomeId, phase2 = false): void {
    this.setMusicState('boss', biome, phase2);
  }

  public setBossMusicIntensity(phase2: boolean): void {
    if (this.musicMode === 'boss') {
      this.setMusicState('boss', this.musicBiome, phase2);
    } else {
      this.bossPhase2 = phase2;
    }
  }

  public stopBossMusic(): void {
    if (this.musicMode === 'boss') {
      this.setMusicState('explore', this.musicBiome, false);
    }
  }

  public stopAllMusic(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private ensureMusicLoopRunning(): void {
    if (typeof window === 'undefined') return;
    if (this.musicTimer !== null) return;
    this.restartMusicInterval();
  }

  private restartMusicInterval(): void {
    if (typeof window === 'undefined') return;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
    }
    this.musicTimer = window.setInterval(() => {
      this.triggerMusicStep();
    }, this.currentStepMs);
  }

  private triggerMusicStep(): void {
    if (this.muted || this.musicMuted || !this.ctx || this.ctx.state !== 'running') return;
    const step = this.musicStep % 32;
    const barStep = step % 16;
    this.musicStep += 1;

    const profile = BIOME_MUSIC_PROFILES[this.musicBiome] ?? BIOME_MUSIC_PROFILES.tech;
    const scale = profile.scale;
    const root = scale[0];

    if (this.musicMode === 'paused') {
      // Soft atmospheric pad hold only
      if (step === 0 || step === 16) {
        this.playMusicPad(root, 2.2, 0.036, 460);
      }
      return;
    }

    if (this.musicMode === 'title') {
      // Halo CE-inspired atmospheric space/obsidian choir pad + resonant crystalline chimes
      if (step === 0) {
        this.playMusicPad(root, 2.6, 0.048, 620);
        this.playMusicPad(scale[4], 2.5, 0.036, 760);
      } else if (step === 16) {
        this.playMusicPad(scale[2], 2.6, 0.044, 680);
        this.playMusicPad(scale[5], 2.4, 0.032, 820);
      }
      // Subtle slow heartbeat sub-pulse
      if (barStep === 0 || barStep === 8) {
        this.playMusicTone(root * 0.5, 0.32, 'sine', 0.055, root * 0.48, 220, false);
      }
      // Sparse ethereal chime notes sent to spatial delay
      const chimeSteps: Record<number, number> = { 0: 7, 6: 4, 12: 5, 18: 2, 24: 7, 28: 6 };
      if (chimeSteps[step] !== undefined) {
        const note = scale[chimeSteps[step] % scale.length] * 2;
        this.playMusicTone(note, 0.55, 'sine', 0.028, undefined, 2600, true);
      }
      return;
    }

    if (this.musicMode === 'explore') {
      // Sanctuary / Room Cleared: brooding biome pad + sparse hypnotic bass + atmospheric pulse
      if (step === 0 || step === 16) {
        const chordShift = step === 16 ? 2 : 0;
        const [p0, p1] = profile.padIndices;
        this.playMusicPad(scale[(p0 + chordShift) % scale.length], 2.1, 0.045, 580);
        this.playMusicPad(scale[(p1 + chordShift) % scale.length], 2.1, 0.032, 740);
      }
      if (barStep % 4 === 0) {
        const bassIdx = profile.bassPattern[barStep] % scale.length;
        this.playMusicTone(scale[bassIdx] * 0.5, 0.24, 'triangle', 0.05, undefined, 360, false);
      }
      if (barStep === 2 || barStep === 10 || barStep === 14) {
        const note = scale[profile.arpPattern[barStep] % scale.length] * 2;
        this.playMusicTone(note, 0.28, 'sine', 0.022, undefined, 1900, true);
      }
      return;
    }

    if (this.musicMode === 'combat') {
      // Full biome-adaptive procedural combat soundtrack!
      // 1. Kick drum
      if (barStep % 4 === 0 || (step >= 16 && barStep === 14)) {
        this.playMusicTone(124, 0.11, 'sine', 0.115, 38, 320, false);
      }
      // 2. Crisp tactical snare on beats 4 & 12
      if (barStep === 4 || barStep === 12) {
        this.playMusicNoise(0.08, 0.048, 1500, true);
        this.playMusicTone(205, 0.055, 'triangle', 0.044, 92, 900, false);
      }
      // 3. Textured hi-hat groove
      if (barStep % 2 === 1 || barStep === 14) {
        this.playMusicNoise(0.024, barStep % 4 === 3 ? 0.022 : 0.013, 5600, false);
      }
      // 4. Driving biome bassline
      const bassIdx = profile.bassPattern[barStep] % scale.length;
      const bassOct = step >= 16 && barStep >= 12 ? 0.5 : 0.5;
      this.playMusicTone(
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
        this.playMusicTone(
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
        this.playMusicPad(scale[p0], 1.7, 0.036, 780);
        this.playMusicPad(scale[p1] * 1.5, 1.7, 0.024, 940);
      }
      return;
    }

    // BOSS MODE (+ Phase 2 Overdrive)
    // 1. Heavy double-kick
    if (barStep % 4 === 0 || barStep === 14 || (this.bossPhase2 && (barStep === 6 || barStep === 10))) {
      this.playMusicTone(140, 0.11, 'sine', 0.135, 34, 340, false);
    }
    // 2. Industrial metallic snare
    if (barStep === 4 || barStep === 12) {
      this.playMusicNoise(0.095, 0.064, 1300, true);
      this.playMusicTone(225, 0.065, 'triangle', 0.055, 88, 1100, false);
    }
    // 3. Relentless 16th hi-hats in Phase 2
    if (barStep % 2 === 1 || this.bossPhase2) {
      this.playMusicNoise(0.026, barStep % 4 === 2 ? 0.026 : 0.015, 5200, false);
    }
    // 4. Aggressive pulsing octave bassline
    const bassIdx = profile.bassPattern[barStep] % scale.length;
    const bassFreq = scale[bassIdx] * (this.bossPhase2 && barStep % 2 === 1 ? 1.0 : 0.5);
    this.playMusicTone(bassFreq, 0.095, 'sawtooth', 0.062, undefined, this.bossPhase2 ? 980 : 640, false);
    // 5. Boss lead arpeggio
    if (barStep % 2 === 0 || this.bossPhase2) {
      const noteFreq = scale[profile.arpPattern[barStep] % scale.length] * (this.bossPhase2 ? 2 : 1.5);
      this.playMusicTone(noteFreq, 0.095, 'square', this.bossPhase2 ? 0.032 : 0.025, undefined, 1950, barStep % 4 === 0);
    }
    // 6. Dramatic brass bar chord
    if (barStep === 0) {
      this.playMusicPad(root * 2, 0.85, 0.036, 1180);
      this.playMusicPad(scale[4] * 1.5, 0.85, 0.028, 1320);
    }
  }

  private playMusicPad(freq: number, duration: number, volume: number, cutoffHz: number): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    // Subtle detuned unison pair for wide atmospheric synth pad
    oscA.type = 'sawtooth';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, now);
    oscB.frequency.setValueAtTime(freq * 1.0045, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz * 0.65, now);
    filter.frequency.linearRampToValueAtTime(cutoffHz, now + duration * 0.45);
    filter.frequency.exponentialRampToValueAtTime(Math.max(140, cutoffHz * 0.4), now + duration);

    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.32, duration * 0.28));
    gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    if (this.delaySend) gain.connect(this.delaySend);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + duration + 0.02);
    oscB.stop(now + duration + 0.02);
  }

  private playMusicTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    slideTo: number | undefined,
    cutoffHz: number,
    sendToDelay: boolean,
  ): void {
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), now + duration);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(110, cutoffHz * 0.35), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    if (sendToDelay && this.delaySend) gain.connect(this.delaySend);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playMusicNoise(duration: number, volume: number, highpassHz: number, sendToDelay: boolean): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpassHz, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    if (sendToDelay && this.delaySend) gain.connect(this.delaySend);

    src.start(now, Math.random() * 0.4, duration);
  }

  private playFilteredSfx(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    cutoffHz: number,
    slideTo?: number,
    filterType: BiquadFilterType = 'lowpass',
    q = 1.2,
    sendToDelay = false,
  ): void {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), now + duration);
    }

    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(100, cutoffHz * 0.35), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0007, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    if (sendToDelay && this.delaySend) gain.connect(this.delaySend);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playNoiseBurst(
    duration: number,
    volume: number,
    freqHz: number,
    filterType: BiquadFilterType = 'highpass',
    q = 1.0,
    sendToDelay = false,
  ): void {
    if (this.muted || !this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqHz, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0007, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    if (sendToDelay && this.delaySend) gain.connect(this.delaySend);

    src.start(now, Math.random() * 0.45, duration);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    slideTo?: number,
    sendToDelay = false,
  ): void {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0007, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    if (sendToDelay && this.delaySend) gain.connect(this.delaySend);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  // =========================================================================
  // VARIED MULTI-LAYERED WEAPON FIRING SFX (5 DISTINCT WEAPONS + MELEE PARRY)
  // =========================================================================

  public playFlickShot(): void {
    // Cyclic 3-layer pulse rifle: mechanical bolt snap + kinetic core + crisp chamber hiss
    const variant = this.shotVariationIdx++ % 3;
    const jitter = 0.92 + Math.random() * 0.16;
    const baseFreq = (variant === 0 ? 640 : variant === 1 ? 580 : 695) * jitter;
    const wave: OscillatorType = variant === 1 ? 'sawtooth' : 'triangle';

    // Crisp kinetic transient
    this.playFilteredSfx(baseFreq, 0.072, wave, 0.11, 2800 * jitter, 175 * jitter, 'lowpass', 2.2);
    // Mid-low mechanical punch
    this.playTone(225 * jitter, 0.055, 'sine', 0.085, 72 * jitter);
    // Breech/muzzle air crack
    this.playNoiseBurst(0.032, 0.042, 2400 + variant * 480, 'bandpass', 2.0);
  }

  public playShotgunBlast(): void {
    const jitter = 0.93 + Math.random() * 0.14;
    // Chest-thump sub punch
    this.playTone(135 * jitter, 0.21, 'sine', 0.17, 32);
    // Wide gritty scatter blast
    this.playFilteredSfx(210 * jitter, 0.16, 'sawtooth', 0.14, 1400, 48, 'lowpass', 1.8);
    this.playNoiseBurst(0.15, 0.14, 620 * jitter, 'bandpass', 0.8, true);
    this.playNoiseBurst(0.07, 0.08, 3200, 'highpass', 1.2);
    // Mechanical pump-action rack ("chk-chk") 115ms later!
    setTimeout(() => {
      this.playNoiseBurst(0.038, 0.045, 2900, 'bandpass', 3.4);
      this.playTone(460, 0.032, 'square', 0.025, 310);
    }, 115);
    setTimeout(() => {
      this.playNoiseBurst(0.042, 0.052, 3600, 'bandpass', 4.0);
      this.playTone(540, 0.036, 'triangle', 0.03, 720);
    }, 165);
  }

  public playSniperShot(): void {
    const jitter = 0.96 + Math.random() * 0.08;
    // Supersonic railgun whip crack + spatial echo tail
    this.playFilteredSfx(1920 * jitter, 0.12, 'sawtooth', 0.14, 4600, 140, 'lowpass', 2.6, true);
    // Deep heavy barrel thunder
    this.playTone(260 * jitter, 0.24, 'triangle', 0.14, 52, true);
    this.playNoiseBurst(0.095, 0.11, 1950, 'bandpass', 1.6, true);
    // High-voltage capacitor discharge ring
    setTimeout(() => {
      this.playTone(2400 * jitter, 0.14, 'sine', 0.035, 980, true);
    }, 35);
  }

  public playPlasmaZap(): void {
    const variant = this.shotVariationIdx++ % 3;
    const jitter = 0.91 + Math.random() * 0.18;
    // Resonant sci-fi plasma warble (two sweeping voices)
    this.playFilteredSfx(
      (1180 + variant * 95) * jitter,
      0.13,
      'sawtooth',
      0.095,
      3600,
      290 * jitter,
      'bandpass',
      4.5,
      true,
    );
    this.playTone(520 * jitter, 0.11, 'sine', 0.08, 1420 * jitter);
    this.playNoiseBurst(0.055, 0.05, 3800, 'highpass', 1.5);
  }

  public playRocketLaunch(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    // Heavy pneumatic tube launch thump
    this.playTone(175 * jitter, 0.2, 'sine', 0.15, 48);
    this.playFilteredSfx(240 * jitter, 0.24, 'sawtooth', 0.11, 950, 95, 'lowpass', 1.6);
    // Igniting rocket exhaust whoosh
    this.playNoiseBurst(0.24, 0.095, 780, 'bandpass', 1.4, true);
    setTimeout(() => {
      this.playNoiseBurst(0.16, 0.06, 1450, 'bandpass', 1.8);
    }, 65);
  }

  public playMeleeSlash(hitCount: number, deflected = 0): void {
    const jitter = 0.92 + Math.random() * 0.16;
    // Sweeping energy-steel blade whoosh
    this.playNoiseBurst(0.095, 0.09, 2100 * jitter, 'bandpass', 2.4);
    this.playFilteredSfx(470 * jitter, 0.1, 'triangle', 0.095, 2200, 155 * jitter);
    if (hitCount > 0) {
      // Heavy tactical cleave thud + metallic spark
      this.playTone(165 * jitter, 0.09, 'sine', 0.12, 65);
      this.playTone(680 * jitter, 0.08, 'triangle', 0.09, 980);
    }
    if (deflected > 0) {
      // Crisp resonant Halo/sword parry chime with space echo!
      this.playTone(1318.5, 0.16, 'sine', 0.11, 1760, true);
      this.playTone(1975.5, 0.18, 'triangle', 0.075, 2349, true);
    }
  }

  public playAbilityPulse(): void {
    this.playTone(145, 0.34, 'sine', 0.18, 42, true);
    this.playFilteredSfx(480, 0.28, 'sawtooth', 0.12, 2600, 1280, 'bandpass', 3.0, true);
    this.playNoiseBurst(0.2, 0.09, 1200, 'bandpass', 1.2, true);
  }

  public playElementalReaction(): void {
    this.playFilteredSfx(960, 0.22, 'sawtooth', 0.12, 3400, 210, 'bandpass', 3.2, true);
    this.playTone(1580, 0.26, 'triangle', 0.11, 620, true);
    this.playNoiseBurst(0.2, 0.095, 1650, 'bandpass', 1.6, true);
  }

  public playGashaponSpin(outcome: 'jackpot' | 'consumable' | 'junk' | 'explode'): void {
    this.playTone(440, 0.06, 'square', 0.065, 660);
    if (outcome === 'jackpot') {
      setTimeout(() => this.playTone(587.33, 0.13, 'triangle', 0.11, undefined, true), 70);
      setTimeout(() => this.playTone(880, 0.17, 'triangle', 0.12, undefined, true), 150);
      setTimeout(() => this.playTone(1174.66, 0.32, 'sine', 0.13, undefined, true), 240);
    } else if (outcome === 'consumable') {
      setTimeout(() => this.playTone(620, 0.14, 'sine', 0.1, 920, true), 80);
    } else if (outcome === 'junk') {
      setTimeout(() => this.playTone(230, 0.2, 'sawtooth', 0.075, 118), 80);
    } else {
      this.playExplosion('explosive');
    }
  }

  public playReroll(): void {
    this.playTone(520, 0.07, 'triangle', 0.075, 780);
    setTimeout(() => this.playTone(680, 0.09, 'triangle', 0.068, 980, true), 55);
  }

  public playBossIntroStinger(): void {
    this.playFilteredSfx(92, 0.85, 'sawtooth', 0.19, 860, 36, 'lowpass', 2.2, true);
    this.playTone(138.59, 0.72, 'triangle', 0.13, 46, true);
    this.playNoiseBurst(0.32, 0.1, 360, 'lowpass', 1.0, true);
    setTimeout(() => this.playFilteredSfx(185, 0.55, 'sawtooth', 0.12, 1300, 92, 'lowpass', 2.0, true), 190);
  }

  public playBossPhaseChange(): void {
    this.playTone(110, 0.65, 'sawtooth', 0.18, 44, true);
    this.playTone(220, 0.55, 'square', 0.11, 330, true);
    this.playNoiseBurst(0.35, 0.12, 900, 'bandpass', 1.2, true);
  }

  public playExplosion(kind: HazardKind | 'rocket'): void {
    const jitter = 0.92 + Math.random() * 0.16;
    if (kind === 'crate') {
      this.playTone(185 * jitter, 0.13, 'triangle', 0.11, 72);
      this.playNoiseBurst(0.12, 0.095, 850, 'bandpass', 1.5);
      return;
    }
    if (kind === 'cryo') {
      this.playTone(1240 * jitter, 0.24, 'sine', 0.12, 340, true);
      this.playTone(1720 * jitter, 0.2, 'triangle', 0.09, 760, true);
      this.playNoiseBurst(0.16, 0.07, 2600, 'highpass', 1.8, true);
    } else if (kind === 'poison') {
      this.playFilteredSfx(320 * jitter, 0.28, 'sawtooth', 0.095, 1100, 110, 'bandpass', 3.5);
      this.playNoiseBurst(0.26, 0.065, 1100, 'bandpass', 1.8);
    } else {
      this.playTone(130 * jitter, 0.36, 'sawtooth', 0.16, 32, true);
      this.playTone(86 * jitter, 0.4, 'sine', 0.16, 26, true);
      this.playNoiseBurst(0.28, 0.12, 420, 'lowpass', 1.2, true);
    }
  }

  public playShieldBreak(): void {
    this.playTone(1040, 0.13, 'triangle', 0.11, 360, true);
    this.playTone(1580, 0.18, 'sine', 0.09, 540, true);
    this.playNoiseBurst(0.1, 0.06, 3600, 'highpass', 2.0);
  }

  public playWeaponSwitch(): void {
    this.playNoiseBurst(0.03, 0.035, 3200, 'bandpass', 3.0);
    this.playTone(460, 0.06, 'triangle', 0.065, 760);
  }

  public playLowMana(): void {
    this.playTone(170, 0.09, 'square', 0.05, 120);
  }

  public playTrackTick(combo: number): void {
    const now = performance.now();
    if (now - this.lastTrackTickMs < 80) return;
    this.lastTrackTickMs = now;
    const pitch = Math.min(920, 350 + combo * 42);
    this.playTone(pitch, 0.04, 'sine', 0.032, pitch * 1.08);
  }

  public playHit(combo: number, isReflexCrit: boolean): void {
    const jitter = 0.96 + Math.random() * 0.08;
    const pitch = Math.min(1020, (410 + combo * 30) * jitter);
    if (isReflexCrit) {
      this.playTone(pitch * 1.22, 0.12, 'triangle', 0.14, pitch * 1.8, true);
      setTimeout(() => this.playTone(pitch * 1.7, 0.1, 'sine', 0.09, pitch * 2.15, true), 35);
    } else {
      this.playTone(pitch, 0.075, 'triangle', 0.092, pitch * 1.24);
      this.playNoiseBurst(0.025, 0.03, 2400, 'bandpass', 2.0);
    }
  }

  // =========================================================================
  // DISTINCT ENEMY ARCHETYPE SOUNDS (FEINT, TELEGRAPH, ATTACK, KO)
  // =========================================================================

  public playFeint(archetype: EnemyArchetype = 'feinter'): void {
    const jitter = 0.9 + Math.random() * 0.2;
    if (archetype === 'zigzag') {
      // High-voltage electric zip on every zig-zag cut
      this.playFilteredSfx(760 * jitter, 0.075, 'sawtooth', 0.055, 3200, 1480 * jitter, 'bandpass', 4.0);
      this.playNoiseBurst(0.035, 0.028, 4200, 'highpass', 1.8);
      return;
    }
    // Feinter: agile blade/stalker double chirp
    this.playTone(290 * jitter, 0.065, 'triangle', 0.048, 590 * jitter);
  }

  public playTelegraph(archetype: EnemyArchetype = 'feinter'): void {
    const jitter = 0.94 + Math.random() * 0.12;
    if (archetype === 'sniper') {
      // Rising optical laser lock-on tone
      this.playTone(540 * jitter, 0.24, 'sine', 0.055, 1420 * jitter, true);
      this.playTone(1080 * jitter, 0.18, 'triangle', 0.03, 1880 * jitter);
    } else if (archetype === 'blinker') {
      // Eerie phase-warp inhale shimmer
      this.playFilteredSfx(240 * jitter, 0.26, 'sine', 0.06, 2200, 960 * jitter, 'bandpass', 5.0, true);
      this.playNoiseBurst(0.16, 0.032, 3400, 'bandpass', 3.5);
    } else if (archetype === 'bulwark') {
      // Heavy hydraulic piston charge + low war horn
      this.playFilteredSfx(145 * jitter, 0.28, 'sawtooth', 0.085, 680, 95, 'lowpass', 2.4);
      this.playNoiseBurst(0.14, 0.045, 720, 'bandpass', 2.0);
    } else if (archetype === 'mortar') {
      // Hollow artillery breach load thump
      this.playTone(195 * jitter, 0.16, 'triangle', 0.07, 115);
      this.playTone(340 * jitter, 0.14, 'sine', 0.045, 510);
    } else if (archetype === 'boss') {
      // Ominous low brass boss warning
      this.playFilteredSfx(110 * jitter, 0.36, 'sawtooth', 0.11, 980, 146, 'lowpass', 2.4, true);
      this.playTone(164.81 * jitter, 0.32, 'triangle', 0.075, 220, true);
    } else {
      // Feinter quick sharp hiss-windup
      this.playFilteredSfx(360 * jitter, 0.15, 'sawtooth', 0.05, 1600, 740 * jitter, 'bandpass', 3.0);
    }
  }

  public playEnemyAttack(archetype: EnemyArchetype, variant?: string): void {
    const jitter = 0.92 + Math.random() * 0.16;
    if (archetype === 'sniper') {
      // Piercing enemy rail crack
      this.playFilteredSfx(1420 * jitter, 0.11, 'sawtooth', 0.085, 3400, 260, 'bandpass', 2.8, true);
      this.playNoiseBurst(0.05, 0.055, 2400, 'highpass', 1.4);
    } else if (archetype === 'blinker') {
      // Phase blink warp pop + crystalline scatter
      this.playTone(880 * jitter, 0.12, 'sine', 0.08, 220, true);
      this.playTone(1320 * jitter, 0.09, 'triangle', 0.055, 1860, true);
      this.playNoiseBurst(0.06, 0.045, 3800, 'bandpass', 2.5);
    } else if (archetype === 'bulwark') {
      if (variant === 'wall_slam') {
        this.playTone(95, 0.24, 'sine', 0.14, 34);
        this.playNoiseBurst(0.16, 0.09, 480, 'lowpass', 1.2);
      } else {
        // Armored rush burst
        this.playFilteredSfx(135 * jitter, 0.2, 'sawtooth', 0.095, 760, 56);
        this.playNoiseBurst(0.12, 0.06, 620, 'bandpass', 1.4);
      }
    } else if (archetype === 'mortar') {
      // Artillery lob thump + whistling arc
      this.playTone(160 * jitter, 0.15, 'sine', 0.09, 64);
      this.playTone(720 * jitter, 0.28, 'sine', 0.042, 340, true);
    } else if (archetype === 'zigzag') {
      // Electric dart burst
      this.playFilteredSfx(940 * jitter, 0.08, 'square', 0.065, 2900, 380, 'bandpass', 3.4);
    } else if (archetype === 'boss') {
      if (variant === 'slam') {
        this.playTone(82, 0.34, 'sine', 0.17, 28, true);
        this.playNoiseBurst(0.24, 0.11, 380, 'lowpass', 1.0, true);
      } else if (variant === 'volley') {
        this.playFilteredSfx(540 * jitter, 0.18, 'sawtooth', 0.11, 2200, 180, 'lowpass', 2.2, true);
        this.playNoiseBurst(0.11, 0.07, 1600, 'bandpass', 1.5);
      } else {
        this.playFilteredSfx(320 * jitter, 0.22, 'sawtooth', 0.12, 1800, 110, 'lowpass', 2.0, true);
        this.playTone(145, 0.2, 'triangle', 0.1, 68);
      }
    } else {
      // Feinter dart shot
      this.playFilteredSfx(490 * jitter, 0.08, 'triangle', 0.065, 1900, 210);
      this.playNoiseBurst(0.03, 0.03, 2600, 'highpass', 1.4);
    }
  }

  public playKill(isBoss = false, archetype: EnemyArchetype = 'feinter', isElite = false): void {
    const jitter = 0.92 + Math.random() * 0.16;
    if (isBoss) {
      this.playTone(150, 0.5, 'sawtooth', 0.17, 38, true);
      this.playNoiseBurst(0.38, 0.12, 300, 'lowpass', 1.0, true);
      setTimeout(() => this.playTone(523.25, 0.24, 'triangle', 0.12, undefined, true), 150);
      setTimeout(() => this.playTone(659.25, 0.26, 'triangle', 0.11, undefined, true), 230);
      setTimeout(() => this.playTone(783.99, 0.42, 'sine', 0.13, undefined, true), 310);
      return;
    }

    if (archetype === 'sniper' || archetype === 'blinker') {
      // Crystalline / energy core shatter
      this.playTone(1180 * jitter, 0.14, 'triangle', 0.095, 320, true);
      this.playTone(1640 * jitter, 0.12, 'sine', 0.075, 680, true);
      this.playNoiseBurst(0.1, 0.06, 3600, 'highpass', 1.8);
    } else if (archetype === 'bulwark') {
      // Heavy armored collapse clang + deep thud
      this.playTone(125 * jitter, 0.24, 'sine', 0.14, 38);
      this.playFilteredSfx(290 * jitter, 0.2, 'sawtooth', 0.1, 900, 74);
      this.playNoiseBurst(0.15, 0.08, 1200, 'bandpass', 2.4);
    } else if (archetype === 'swarmer') {
      // Snappy bio-metallic pop
      this.playTone(460 * jitter, 0.09, 'triangle', 0.09, 145);
      this.playTone(740 * jitter, 0.07, 'sine', 0.06, 980);
    } else if (archetype === 'zigzag') {
      // Electric short-circuit fizzle down
      this.playFilteredSfx(920 * jitter, 0.16, 'square', 0.08, 2800, 140, 'bandpass', 3.8);
      this.playNoiseBurst(0.09, 0.055, 3200, 'highpass', 1.6);
    } else if (archetype === 'mortar') {
      // Fuel cell burst
      this.playTone(180 * jitter, 0.2, 'sawtooth', 0.11, 52);
      this.playNoiseBurst(0.14, 0.085, 780, 'bandpass', 1.4);
    } else {
      // Feinter synth slice down + crisp harmonic
      this.playTone(240 * jitter, 0.16, 'sawtooth', 0.1, 74);
      this.playTone(560 * jitter, 0.12, 'triangle', 0.08, 880, true);
    }

    if (isElite) {
      // Extra prestige chime for Elite kills
      setTimeout(() => this.playTone(880, 0.16, 'sine', 0.085, 1174.66, true), 55);
    }
  }

  public playDash(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    // Thruster whoosh + sub pulse
    this.playNoiseBurst(0.11, 0.065, 1650 * jitter, 'bandpass', 2.0);
    this.playTone(185 * jitter, 0.11, 'sine', 0.08, 490 * jitter);
  }

  public playPlayerHurt(): void {
    this.playTone(142, 0.24, 'sawtooth', 0.15, 48);
    this.playNoiseBurst(0.14, 0.09, 820, 'lowpass', 1.2);
  }

  public playPickup(kind: 'vitality' | 'shard' | 'mana' = 'shard'): void {
    const jitter = 0.95 + Math.random() * 0.1;
    if (kind === 'vitality') {
      this.playTone(440, 0.1, 'sine', 0.085, 659.25, true);
      setTimeout(() => this.playTone(659.25, 0.14, 'triangle', 0.085, 880, true), 55);
    } else if (kind === 'mana') {
      this.playTone(740 * jitter, 0.11, 'sine', 0.075, 1240 * jitter, true);
    } else {
      // Crisp metallic gold clink
      this.playTone(1180 * jitter, 0.065, 'triangle', 0.065, 1580 * jitter);
      setTimeout(() => this.playTone(1680 * jitter, 0.075, 'sine', 0.055, 1980 * jitter), 38);
    }
  }

  public playRoomClear(): void {
    this.playTone(523.25, 0.16, 'triangle', 0.095, undefined, true);
    setTimeout(() => this.playTone(659.25, 0.16, 'triangle', 0.095, undefined, true), 95);
    setTimeout(() => this.playTone(783.99, 0.32, 'sine', 0.115, undefined, true), 190);
  }

  public playDefeat(): void {
    this.playTone(310, 0.22, 'sawtooth', 0.11, 200, true);
    setTimeout(() => this.playTone(200, 0.36, 'sawtooth', 0.12, 86, true), 150);
  }
}
