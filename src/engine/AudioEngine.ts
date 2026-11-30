import type { BiomeId, HazardKind } from '../core/types';

const BOSS_SCALES: Record<BiomeId, number[]> = {
  tech: [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66], // A minor cyber
  lava: [98, 103.83, 123.47, 130.81, 146.83, 155.56, 185, 196], // G Phrygian magma
  ice: [123.47, 138.59, 146.83, 164.81, 185, 220, 246.94, 293.66], // B minor crystalline
  toxic: [103.83, 116.54, 123.47, 138.59, 155.56, 164.81, 196, 207.65], // G# locrian acid
  void: [116.54, 130.81, 138.59, 164.81, 174.61, 207.65, 220, 233.08], // Bb harmonic void
};

/**
 * Procedural Web Audio synthesizer evolved from NEURO-AIM's AudioSys.
 * Zero external asset dependencies; includes weight-scaled weapon/hazard SFX
 * and an exclusive multi-track Boss Fight Soundtrack sequencer.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastTrackTickMs = 0;

  // Boss soundtrack sequencer state
  private bossMusicTimer: number | null = null;
  private bossStep = 0;
  private bossBiome: BiomeId = 'tech';
  private bossPhase2 = false;
  private bossMusicActive = false;

  public get isMuted(): boolean {
    return this.muted;
  }

  public get isBossMusicPlaying(): boolean {
    return this.bossMusicActive;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public startBossMusic(biome: BiomeId, phase2 = false): void {
    this.bossBiome = biome;
    this.bossPhase2 = phase2;
    this.bossMusicActive = true;
    if (typeof window === 'undefined') return;
    if (this.bossMusicTimer !== null) return;

    this.bossStep = 0;
    const stepMs = 108; // ~138 BPM 16th-note grid
    this.bossMusicTimer = window.setInterval(() => {
      if (!this.bossMusicActive) return;
      this.triggerBossMusicStep();
    }, stepMs);
  }

  public setBossMusicIntensity(phase2: boolean): void {
    this.bossPhase2 = phase2;
  }

  public stopBossMusic(): void {
    this.bossMusicActive = false;
    if (this.bossMusicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bossMusicTimer);
      this.bossMusicTimer = null;
    }
  }

  private triggerBossMusicStep(): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const step = this.bossStep % 16;
    this.bossStep += 1;

    const scale = BOSS_SCALES[this.bossBiome] ?? BOSS_SCALES.tech;
    const root = scale[0];

    // 1. Punchy synth kick on beats 0, 4, 8, 12 (+ syncopated 14 in phase 2)
    if (step % 4 === 0 || (this.bossPhase2 && (step === 14 || step === 10))) {
      this.playTone(130, 0.11, 'sine', 0.11, 36);
    }

    // 2. Industrial snare / metallic clap on beats 4 & 12
    if (step === 4 || step === 12) {
      this.playNoiseBurst(0.085, 0.055, 1400);
      this.playTone(210, 0.06, 'triangle', 0.05, 95);
    }

    // 3. Driving off-beat hi-hat
    if (step % 2 === 1 || (this.bossPhase2 && step % 2 === 0)) {
      this.playNoiseBurst(0.028, step % 4 === 2 ? 0.024 : 0.014, 5200);
    }

    // 4. Pulsing dark synthwave bassline
    const bassPattern = [0, 0, 0, 2, 0, 0, 3, 2, 0, 0, 4, 3, 2, 0, 5, 3];
    const bassIdx = bassPattern[step] % scale.length;
    const bassFreq = scale[bassIdx] * (step % 2 === 0 ? 0.5 : 0.5);
    this.playFilteredTone(bassFreq, 0.1, 'sawtooth', 0.052, this.bossPhase2 ? 780 : 520);

    // 5. Boss arpeggio lead motif
    const arpPattern = [0, 2, 4, 7, 4, 2, 5, 3, 0, 4, 6, 7, 5, 4, 2, 1];
    if (step % 2 === 0 || this.bossPhase2) {
      const noteFreq = scale[arpPattern[step] % scale.length] * (this.bossPhase2 ? 2 : 1.5);
      this.playFilteredTone(noteFreq, 0.095, 'square', this.bossPhase2 ? 0.032 : 0.024, 1650);
    }

    // 6. Bar accent chord swell on beat 0
    if (step === 0) {
      this.playFilteredTone(root * 2, 0.36, 'sawtooth', 0.024, 980);
      this.playFilteredTone(scale[4] * 1.5, 0.36, 'triangle', 0.022, 1100);
    }
  }

  private playFilteredTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    cutoffHz: number,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoffHz * 0.35), now + duration);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  private playNoiseBurst(duration: number, volume: number, highpassHz: number): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(highpassHz, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    slideTo?: number,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playFlickShot(): void {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone(620 * jitter, 0.075, 'triangle', 0.09, 190 * jitter);
  }

  public playSniperShot(): void {
    this.playTone(1350, 0.11, 'sawtooth', 0.12, 160);
    this.playTone(320, 0.18, 'triangle', 0.11, 68);
    this.playNoiseBurst(0.07, 0.06, 1800);
  }

  public playRocketLaunch(): void {
    this.playTone(210, 0.19, 'sawtooth', 0.1, 84);
    this.playNoiseBurst(0.14, 0.05, 650);
  }

  public playExplosion(kind: HazardKind | 'rocket'): void {
    if (kind === 'cryo') {
      this.playTone(1180, 0.22, 'sine', 0.11, 340);
      this.playTone(1640, 0.18, 'triangle', 0.08, 720);
      this.playNoiseBurst(0.14, 0.055, 2400);
    } else if (kind === 'poison') {
      this.playTone(340, 0.24, 'sawtooth', 0.085, 120);
      this.playNoiseBurst(0.22, 0.05, 1100);
    } else {
      this.playTone(135, 0.32, 'sawtooth', 0.15, 34);
      this.playTone(88, 0.36, 'sine', 0.14, 28);
      this.playNoiseBurst(0.24, 0.09, 320);
    }
  }

  public playShieldBreak(): void {
    this.playTone(980, 0.12, 'triangle', 0.1, 380);
    this.playTone(1480, 0.16, 'sine', 0.08, 520);
  }

  public playWeaponSwitch(): void {
    this.playTone(460, 0.055, 'triangle', 0.055, 740);
  }

  public playTrackTick(combo: number): void {
    const now = performance.now();
    if (now - this.lastTrackTickMs < 80) return;
    this.lastTrackTickMs = now;
    const pitch = Math.min(900, 340 + combo * 42);
    this.playTone(pitch, 0.04, 'sine', 0.032, pitch * 1.08);
  }

  public playHit(combo: number, isReflexCrit: boolean): void {
    const pitch = Math.min(980, 410 + combo * 30);
    if (isReflexCrit) {
      this.playTone(pitch * 1.2, 0.11, 'triangle', 0.13, pitch * 1.75);
      setTimeout(() => this.playTone(pitch * 1.65, 0.09, 'sine', 0.08, pitch * 2.1), 35);
    } else {
      this.playTone(pitch, 0.08, 'triangle', 0.09, pitch * 1.25);
    }
  }

  public playKill(isBoss = false): void {
    if (isBoss) {
      this.playTone(160, 0.45, 'sawtooth', 0.16, 42);
      this.playNoiseBurst(0.35, 0.11, 280);
      setTimeout(() => this.playTone(523.25, 0.22, 'triangle', 0.12), 140);
      setTimeout(() => this.playTone(783.99, 0.34, 'triangle', 0.13), 260);
      return;
    }
    this.playTone(220, 0.16, 'sawtooth', 0.1, 72);
    this.playTone(540, 0.12, 'triangle', 0.08, 860);
  }

  public playFeint(): void {
    this.playTone(270, 0.065, 'sine', 0.04, 540);
  }

  public playTelegraph(): void {
    this.playTone(320, 0.18, 'sawtooth', 0.045, 720);
  }

  public playDash(): void {
    this.playTone(180, 0.1, 'sine', 0.07, 460);
  }

  public playPlayerHurt(): void {
    this.playTone(145, 0.22, 'sawtooth', 0.14, 52);
  }

  public playPickup(): void {
    this.playTone(580, 0.08, 'sine', 0.065, 920);
  }

  public playRoomClear(): void {
    this.playTone(523.25, 0.14, 'triangle', 0.09);
    setTimeout(() => this.playTone(659.25, 0.14, 'triangle', 0.09), 95);
    setTimeout(() => this.playTone(783.99, 0.26, 'triangle', 0.11), 190);
  }

  public playDefeat(): void {
    this.playTone(310, 0.18, 'sawtooth', 0.1, 210);
    setTimeout(() => this.playTone(205, 0.28, 'sawtooth', 0.11, 95), 140);
  }
}
