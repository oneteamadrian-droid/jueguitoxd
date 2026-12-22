/**
 * Commercial Master Audio Mix Bus (`audioMixBus.ts`):
 * - Shared `DynamicsCompressorNode` master limiter (`-14 dB`, knee `12`, ratio `6`, `4ms`/`140ms`)
 *   preventing clipping during frantic multi-explosion combat.
 * - Sidechain-style impact ducking (`medium`: `-5 dB`, `90ms`; `heavy`: `-9 dB`, `140ms`)
 *   applied ONLY to the bed path (`musicBus` + `ambienceBus`) so combat SFX stay punchy.
 * - Low-HP tension low-pass filter (`~1800 Hz`) + restrained sub pulse applied ONLY to the bed
 *   path — `sfxBus` (enemy telegraphs, projectiles, parries) is NEVER filtered.
 * - Self-contained, headless-safe (no throws when `AudioContext` is absent), zero simulation mutation.
 */

export const COMMERCIAL_MIX_POLICY = {
  limiter: {
    threshold: -14,
    knee: 12,
    ratio: 6,
    attack: 0.004,
    release: 0.14,
  },
  duckAttackSec: 0.012,
  duckHoldSec: 0.02,
  duckMinIntervalMs: 45,
  duck: {
    medium: { depthDb: -5, recoverSec: 0.09 },
    heavy: { depthDb: -9, recoverSec: 0.14 },
  },
  lowHpLpfHz: 1800,
  openLpfHz: 20000,
  lpfQ: 0.707,
  lpfSweepTau: 0.18,
  tensionPulseHz: 46,
  tensionPulseLfoHz: 0.25,
  tensionPulseGain: 0.018,
} as const;

export type ImpactDuckIntensity = 'medium' | 'heavy';

export interface ImpactDuckEnvelope {
  readonly depthDb: number;
  readonly gain: number;
  readonly attackSec: number;
  readonly recoverSec: number;
}

export interface CommercialMixBusNodes {
  readonly sfxBus: GainNode;
  readonly musicBus: GainNode;
  readonly ambienceBus: GainNode;
  readonly limiter: DynamicsCompressorNode;
}

/** Pure helper computing linear gain and envelope timing for a sidechain impact duck. */
export function resolveImpactDuckEnvelope(intensity: ImpactDuckIntensity): ImpactDuckEnvelope {
  const spec = COMMERCIAL_MIX_POLICY.duck[intensity];
  return {
    depthDb: spec.depthDb,
    gain: Math.pow(10, spec.depthDb / 20),
    attackSec: COMMERCIAL_MIX_POLICY.duckAttackSec,
    recoverSec: spec.recoverSec,
  };
}

let activeMixBus: CommercialAudioMixBus | null = null;

/**
 * Web Audio master bus graph:
 * - `sfxBus` -> `limiter` -> `output` (unfiltered, unducked)
 * - `musicBus` + `ambienceBus` -> `bedDuck` -> `bedTensionLpf` -> `limiter` -> `output`
 */
export class CommercialAudioMixBus {
  private ctx: AudioContext | null = null;
  private nodes: CommercialMixBusNodes | null = null;
  private masterVolumeGain: GainNode | null = null;
  private bedDuck: GainNode | null = null;
  private bedTensionLpf: BiquadFilterNode | null = null;
  private pulseOsc: OscillatorNode | null = null;
  private pulseLfo: OscillatorNode | null = null;
  private pulseVca: GainNode | null = null;
  private pulseLfoDepth: GainNode | null = null;
  private tensionActive = false;
  private lastDuckTimeSec = -1;
  private masterVol = 0.85;
  private musicVol = 0.75;
  private sfxVol = 0.9;

  public get masterVolume(): number {
    return this.masterVol;
  }

  public get musicVolume(): number {
    return this.musicVol;
  }

  public get sfxVolume(): number {
    return this.sfxVol;
  }

  public setMasterVolume(volume: number): number {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : this.masterVol;
    this.masterVol = clamped;
    if (this.ctx && this.masterVolumeGain) {
      try {
        this.masterVolumeGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
      } catch {
        this.masterVolumeGain.gain.value = clamped;
      }
    }
    return this.masterVol;
  }

  public setMusicVolume(volume: number): number {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : this.musicVol;
    this.musicVol = clamped;
    if (this.ctx && this.nodes?.musicBus) {
      try {
        this.nodes.musicBus.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
      } catch {
        this.nodes.musicBus.gain.value = clamped;
      }
    }
    return this.musicVol;
  }

  public setSfxVolume(volume: number): number {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : this.sfxVol;
    this.sfxVol = clamped;
    if (this.ctx && this.nodes?.sfxBus) {
      try {
        this.nodes.sfxBus.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
      } catch {
        this.nodes.sfxBus.gain.value = clamped;
      }
    }
    return this.sfxVol;
  }

  public get sfxBus(): GainNode | null {
    return this.nodes?.sfxBus ?? null;
  }

  public get musicBus(): GainNode | null {
    return this.nodes?.musicBus ?? null;
  }

  public get ambienceBus(): GainNode | null {
    return this.nodes?.ambienceBus ?? null;
  }

  public get isTensionActive(): boolean {
    return this.tensionActive;
  }

  public attach(ctx: AudioContext, output: AudioNode): CommercialMixBusNodes {
    if (this.nodes) return this.nodes;
    this.ctx = ctx;

    const masterVolumeGain = ctx.createGain();
    masterVolumeGain.gain.value = this.masterVol;
    masterVolumeGain.connect(output);

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = COMMERCIAL_MIX_POLICY.limiter.threshold;
    limiter.knee.value = COMMERCIAL_MIX_POLICY.limiter.knee;
    limiter.ratio.value = COMMERCIAL_MIX_POLICY.limiter.ratio;
    limiter.attack.value = COMMERCIAL_MIX_POLICY.limiter.attack;
    limiter.release.value = COMMERCIAL_MIX_POLICY.limiter.release;
    limiter.connect(masterVolumeGain);

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = this.sfxVol;
    sfxBus.connect(limiter);

    const bedDuck = ctx.createGain();
    bedDuck.gain.value = 1;

    const bedTensionLpf = ctx.createBiquadFilter();
    bedTensionLpf.type = 'lowpass';
    bedTensionLpf.Q.value = COMMERCIAL_MIX_POLICY.lpfQ;
    bedTensionLpf.frequency.value = COMMERCIAL_MIX_POLICY.openLpfHz;

    bedDuck.connect(bedTensionLpf);
    bedTensionLpf.connect(limiter);

    const musicBus = ctx.createGain();
    musicBus.gain.value = this.musicVol;
    musicBus.connect(bedDuck);

    const ambienceBus = ctx.createGain();
    ambienceBus.gain.value = this.sfxVol;
    ambienceBus.connect(bedDuck);

    // Restrained low-HP sub pulse routed through bedDuck (never onto sfxBus)
    const pulseOsc = ctx.createOscillator();
    pulseOsc.type = 'sine';
    pulseOsc.frequency.value = COMMERCIAL_MIX_POLICY.tensionPulseHz;

    const pulseVca = ctx.createGain();
    pulseVca.gain.value = 0;

    const pulseLfo = ctx.createOscillator();
    pulseLfo.type = 'sine';
    pulseLfo.frequency.value = COMMERCIAL_MIX_POLICY.tensionPulseLfoHz;

    const pulseLfoDepth = ctx.createGain();
    pulseLfoDepth.gain.value = 0;

    pulseLfo.connect(pulseLfoDepth);
    pulseLfoDepth.connect(pulseVca.gain);
    pulseOsc.connect(pulseVca);
    pulseVca.connect(bedDuck);

    pulseOsc.start();
    pulseLfo.start();

    this.masterVolumeGain = masterVolumeGain;
    this.bedDuck = bedDuck;
    this.bedTensionLpf = bedTensionLpf;
    this.pulseOsc = pulseOsc;
    this.pulseLfo = pulseLfo;
    this.pulseVca = pulseVca;
    this.pulseLfoDepth = pulseLfoDepth;
    this.nodes = { sfxBus, musicBus, ambienceBus, limiter };
    this.tensionActive = false;
    this.lastDuckTimeSec = -1;
    activeMixBus = this;
    return this.nodes;
  }

  public triggerImpactDuck(intensity: ImpactDuckIntensity): void {
    const ctx = this.ctx;
    const bedDuck = this.bedDuck;
    if (!ctx || !bedDuck) return;
    const now = ctx.currentTime;
    const minIntervalSec = COMMERCIAL_MIX_POLICY.duckMinIntervalMs / 1000;
    if (this.lastDuckTimeSec >= 0 && now - this.lastDuckTimeSec < minIntervalSec) return;
    this.lastDuckTimeSec = now;

    const env = resolveImpactDuckEnvelope(intensity);
    const g = bedDuck.gain;
    try {
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(env.gain, now + env.attackSec);
      g.setTargetAtTime(1, now + env.attackSec + COMMERCIAL_MIX_POLICY.duckHoldSec, env.recoverSec / 3);
    } catch {
      // Ignore Web Audio automation edge errors on closing contexts.
    }
  }

  public setLowHpMixTension(active: boolean): void {
    if (this.tensionActive === active) return;
    this.tensionActive = active;
    const ctx = this.ctx;
    if (!ctx || !this.bedTensionLpf) return;
    const now = ctx.currentTime;
    const targetHz = active ? COMMERCIAL_MIX_POLICY.lowHpLpfHz : COMMERCIAL_MIX_POLICY.openLpfHz;
    const targetPulse = active ? COMMERCIAL_MIX_POLICY.tensionPulseGain : 0;
    try {
      this.bedTensionLpf.frequency.setTargetAtTime(targetHz, now, COMMERCIAL_MIX_POLICY.lpfSweepTau);
      this.pulseVca?.gain.setTargetAtTime(targetPulse, now, 0.3);
      this.pulseLfoDepth?.gain.setTargetAtTime(targetPulse, now, 0.3);
    } catch {
      // Ignore Web Audio automation edge errors on closing contexts.
    }
  }

  public dispose(): void {
    const stopSafe = (osc: OscillatorNode | null) => {
      if (!osc) return;
      try { osc.stop(); } catch { /* already stopped */ }
      try { osc.disconnect(); } catch { /* ignore */ }
    };
    const disconnectSafe = (node: AudioNode | null | undefined) => {
      if (!node) return;
      try { node.disconnect(); } catch { /* ignore */ }
    };
    stopSafe(this.pulseOsc);
    stopSafe(this.pulseLfo);
    disconnectSafe(this.pulseVca);
    disconnectSafe(this.pulseLfoDepth);
    disconnectSafe(this.nodes?.musicBus);
    disconnectSafe(this.nodes?.ambienceBus);
    disconnectSafe(this.nodes?.sfxBus);
    disconnectSafe(this.bedDuck);
    disconnectSafe(this.bedTensionLpf);
    disconnectSafe(this.nodes?.limiter);
    disconnectSafe(this.masterVolumeGain);

    if (activeMixBus === this) activeMixBus = null;
    this.ctx = null;
    this.nodes = null;
    this.masterVolumeGain = null;
    this.bedDuck = null;
    this.bedTensionLpf = null;
    this.pulseOsc = null;
    this.pulseLfo = null;
    this.pulseVca = null;
    this.pulseLfoDepth = null;
    this.tensionActive = false;
    this.lastDuckTimeSec = -1;
  }
}

/** Module-level helper delegating to the active mix bus (safe no-op in headless/Node). */
export function triggerImpactDuck(intensity: ImpactDuckIntensity): void {
  activeMixBus?.triggerImpactDuck(intensity);
}

/** Module-level helper delegating to the active mix bus (safe no-op in headless/Node). */
export function setLowHpMixTension(active: boolean): void {
  activeMixBus?.setLowHpMixTension(active);
}
