/**
 * Continuous stereo biome + Hub ambience engine (`biomeAmbienceEngine.ts`).
 * - Synthesizes and caches looping stereo `AudioBuffer`s lazily once per profile.
 * - Crossfades smoothly (`1.2s` equal-power curves) across `hub`, `tech`, `lava`, `ice`, `toxic`, `void`.
 * - Bounds active voices to at most 2 and disconnects retired nodes on `onended` to prevent leaks.
 * - Zero per-frame allocations in steady state; safe no-op when `AudioContext` is absent.
 */
import {
  AMBIENCE_CROSSFADE_SEC,
  AMBIENCE_LOOP_SEC,
  AMBIENCE_MASTER_GAIN,
  AMBIENCE_PROFILE_IDS,
  renderAmbienceTextureChannel,
  resolveAmbienceProfile,
  type AmbienceProfile,
  type AmbienceProfileId,
} from './ambienceProfiles';

export { AMBIENCE_PROFILE_IDS, resolveAmbienceProfile };
export type { AmbienceProfileId };

export interface AmbienceUpdateInput {
  readonly active: boolean;
  readonly muted: boolean;
  readonly profile: AmbienceProfileId;
  readonly intensity: number;
}

interface LiveAmbienceVoice {
  readonly profile: AmbienceProfileId;
  readonly out: GainNode;
  readonly bedGain: GainNode;
  readonly sources: AudioScheduledSourceNode[];
  readonly nodes: AudioNode[];
  retiring: boolean;
}

function buildEqualPowerCurves(samples = 64): { fadeIn: Float32Array<ArrayBuffer>; fadeOut: Float32Array<ArrayBuffer> } {
  const fadeIn = new Float32Array(new ArrayBuffer(samples * 4));
  const fadeOut = new Float32Array(new ArrayBuffer(samples * 4));
  const halfPi = Math.PI * 0.5;
  for (let i = 0; i < samples; i++) {
    const t = i / (samples - 1);
    fadeIn[i] = Math.sin(t * halfPi);
    fadeOut[i] = Math.cos(t * halfPi);
  }
  return { fadeIn, fadeOut };
}

function disconnectVoiceNodes(voice: LiveAmbienceVoice): void {
  for (let i = 0; i < voice.nodes.length; i++) {
    try { voice.nodes[i].disconnect(); } catch { /* ignore */ }
  }
  for (let i = 0; i < voice.sources.length; i++) {
    try { voice.sources[i].disconnect(); } catch { /* ignore */ }
  }
}

export class BiomeAmbienceEngine {
  private ctx: AudioContext | null = null;
  private engineOut: GainNode | null = null;
  private readonly bufferCache = new Map<AmbienceProfileId, AudioBuffer>();
  private readonly voices: LiveAmbienceVoice[] = [];
  private activeVoice: LiveAmbienceVoice | null = null;
  private fadeInCurve: Float32Array<ArrayBuffer> | null = null;
  private fadeOutCurve: Float32Array<ArrayBuffer> | null = null;
  private activeProfile: AmbienceProfileId | null = null;
  private lastIntensity = -1;

  public get currentProfile(): AmbienceProfileId | null {
    return this.activeProfile;
  }

  public get liveVoiceCount(): number {
    return this.voices.length;
  }

  public attach(ctx: AudioContext, destination: AudioNode): void {
    if (this.ctx === ctx && this.engineOut) return;
    this.dispose();
    this.ctx = ctx;

    const engineOut = ctx.createGain();
    engineOut.gain.value = AMBIENCE_MASTER_GAIN;
    engineOut.connect(destination);
    this.engineOut = engineOut;

    const curves = buildEqualPowerCurves(64);
    this.fadeInCurve = curves.fadeIn;
    this.fadeOutCurve = curves.fadeOut;

    // Pre-warm Hub buffer once on unlock for instant zero-hitch sanctuary entry
    this.getOrBuildBuffer(ctx, 'hub');
  }

  private getOrBuildBuffer(ctx: AudioContext, id: AmbienceProfileId): AudioBuffer {
    const cached = this.bufferCache.get(id);
    if (cached) return cached;
    const profile = resolveAmbienceProfile(id);
    const sr = ctx.sampleRate;
    const frames = Math.max(256, Math.floor(sr * AMBIENCE_LOOP_SEC));
    const buffer = ctx.createBuffer(2, frames, sr);
    renderAmbienceTextureChannel(buffer.getChannelData(0), sr, profile, 0);
    renderAmbienceTextureChannel(buffer.getChannelData(1), sr, profile, 1);
    this.bufferCache.set(id, buffer);
    return buffer;
  }

  private createVoice(ctx: AudioContext, engineOut: GainNode, profile: AmbienceProfile): LiveAmbienceVoice {
    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [];
    const canPan = typeof ctx.createStereoPanner === 'function';

    const voiceOut = ctx.createGain();
    voiceOut.gain.value = 0;
    voiceOut.connect(engineOut);
    nodes.push(voiceOut);

    // 1. Stereo texture bed loop + modulated filter
    const bedSrc = ctx.createBufferSource();
    bedSrc.buffer = this.getOrBuildBuffer(ctx, profile.id);
    bedSrc.loop = true;

    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = profile.bedFilter;
    bedFilter.frequency.value = profile.bedFilterHz;
    bedFilter.Q.value = profile.bedFilterQ;

    const bedLfo = ctx.createOscillator();
    bedLfo.type = 'sine';
    bedLfo.frequency.value = profile.bedLfoHz;
    const bedLfoDepth = ctx.createGain();
    bedLfoDepth.gain.value = profile.bedLfoDepthHz;
    bedLfo.connect(bedLfoDepth);
    bedLfoDepth.connect(bedFilter.frequency);

    const bedGain = ctx.createGain();
    bedGain.gain.value = profile.bedGain;

    bedSrc.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(voiceOut);
    sources.push(bedSrc, bedLfo);
    nodes.push(bedFilter, bedLfoDepth, bedGain);

    // 2. Stereo detuned drone pair -> shared lowpass -> droneGain
    const droneLpf = ctx.createBiquadFilter();
    droneLpf.type = 'lowpass';
    droneLpf.Q.value = 0.8;
    droneLpf.frequency.value = profile.droneCutoffHz;

    const droneGain = ctx.createGain();
    droneGain.gain.value = profile.droneGain;
    droneLpf.connect(droneGain);
    droneGain.connect(voiceOut);
    nodes.push(droneLpf, droneGain);

    const oscA = ctx.createOscillator();
    oscA.type = profile.droneWave;
    oscA.frequency.value = profile.droneHz;
    oscA.detune.value = -profile.droneDetuneCents;

    const oscB = ctx.createOscillator();
    oscB.type = profile.droneWave;
    oscB.frequency.value = profile.droneHz;
    oscB.detune.value = profile.droneDetuneCents;

    if (canPan) {
      const panA = ctx.createStereoPanner();
      panA.pan.value = -profile.stereoWidth * 0.8;
      const panB = ctx.createStereoPanner();
      panB.pan.value = profile.stereoWidth * 0.8;
      oscA.connect(panA);
      panA.connect(droneLpf);
      oscB.connect(panB);
      panB.connect(droneLpf);
      nodes.push(panA, panB);
    } else {
      oscA.connect(droneLpf);
      oscB.connect(droneLpf);
    }
    sources.push(oscA, oscB);

    // 3. Sub-octave anchor sine
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = profile.subHz;
    const subGain = ctx.createGain();
    subGain.gain.value = profile.subGain;
    subOsc.connect(subGain);
    subGain.connect(voiceOut);
    sources.push(subOsc);
    nodes.push(subGain);

    // 4. Shimmer/harmonic voice with tremolo and slow auto-pan
    const harmOsc = ctx.createOscillator();
    harmOsc.type = 'sine';
    harmOsc.frequency.value = profile.harmonicHz;
    harmOsc.detune.value = profile.harmonicDetuneCents;

    const harmVca = ctx.createGain();
    harmVca.gain.value = profile.harmonicGain * 0.5;
    const tremLfo = ctx.createOscillator();
    tremLfo.type = 'sine';
    tremLfo.frequency.value = profile.harmonicTremoloHz;
    const tremDepth = ctx.createGain();
    tremDepth.gain.value = profile.harmonicGain * 0.5;
    tremLfo.connect(tremDepth);
    tremDepth.connect(harmVca.gain);
    harmOsc.connect(harmVca);
    sources.push(harmOsc, tremLfo);
    nodes.push(harmVca, tremDepth);

    if (canPan) {
      const harmPan = ctx.createStereoPanner();
      harmPan.pan.value = 0;
      const panLfo = ctx.createOscillator();
      panLfo.type = 'sine';
      panLfo.frequency.value = profile.autoPanHz;
      const panDepth = ctx.createGain();
      panDepth.gain.value = profile.stereoWidth * 0.7;
      panLfo.connect(panDepth);
      panDepth.connect(harmPan.pan);
      harmVca.connect(harmPan);
      harmPan.connect(voiceOut);
      sources.push(panLfo);
      nodes.push(harmPan, panDepth);
    } else {
      harmVca.connect(voiceOut);
    }

    const voice: LiveAmbienceVoice = { profile: profile.id, out: voiceOut, bedGain, sources, nodes, retiring: false };
    bedSrc.onended = () => {
      disconnectVoiceNodes(voice);
      const idx = this.voices.indexOf(voice);
      if (idx >= 0) this.voices.splice(idx, 1);
      if (this.activeVoice === voice) this.activeVoice = null;
    };
    return voice;
  }

  private retireVoice(voice: LiveAmbienceVoice, fadeSec: number, forceFast = false): void {
    if (!this.ctx || voice.retiring && !forceFast) return;
    voice.retiring = true;
    const now = this.ctx.currentTime;
    const g = voice.out.gain;
    const dur = forceFast ? 0.04 : fadeSec;
    const stopAt = now + (forceFast ? 0.05 : fadeSec + 0.05);
    try {
      g.cancelScheduledValues(now);
      const cur = Math.max(0.0001, g.value);
      g.setValueAtTime(cur, now);
      if (!forceFast && this.fadeOutCurve && fadeSec >= 0.5) {
        const scaled = new Float32Array(new ArrayBuffer(this.fadeOutCurve.length * 4));
        for (let i = 0; i < this.fadeOutCurve.length; i++) scaled[i] = this.fadeOutCurve[i] * cur;
        g.setValueCurveAtTime(scaled, now + 0.002, dur);
      } else {
        g.linearRampToValueAtTime(0, now + dur);
      }
    } catch {
      try { g.linearRampToValueAtTime(0, now + dur); } catch { /* ignore */ }
    }
    for (let i = 0; i < voice.sources.length; i++) {
      try { voice.sources[i].stop(stopAt); } catch { /* already stopped */ }
    }
  }

  public update(input: AmbienceUpdateInput): void {
    const ctx = this.ctx;
    const engineOut = this.engineOut;
    if (!ctx || !engineOut) return;

    const shouldPlay = input.active && !input.muted && ctx.state === 'running';
    if (!shouldPlay) {
      if (this.activeProfile !== null) this.suspend();
      return;
    }

    const intensity = Number.isFinite(input.intensity) ? Math.max(0, Math.min(1, input.intensity)) : 0;
    const profile = resolveAmbienceProfile(input.profile);

    if (this.activeProfile !== profile.id) {
      // Enforce max 2 live voices during rapid room switching
      for (let i = this.voices.length - 1; i >= 0; i--) {
        const v = this.voices[i];
        if (v !== this.activeVoice && v.retiring) {
          this.retireVoice(v, 0.04, true);
        }
      }
      if (this.activeVoice) {
        this.retireVoice(this.activeVoice, AMBIENCE_CROSSFADE_SEC);
      }

      const next = this.createVoice(ctx, engineOut, profile);
      const now = ctx.currentTime;
      for (let i = 0; i < next.sources.length; i++) {
        try { next.sources[i].start(now); } catch { /* ignore */ }
      }
      try {
        next.out.gain.cancelScheduledValues(now);
        next.out.gain.setValueAtTime(0, now);
        if (this.fadeInCurve) {
          next.out.gain.setValueCurveAtTime(this.fadeInCurve, now + 0.002, AMBIENCE_CROSSFADE_SEC);
        } else {
          next.out.gain.linearRampToValueAtTime(1, now + AMBIENCE_CROSSFADE_SEC);
        }
      } catch {
        try { next.out.gain.linearRampToValueAtTime(1, now + AMBIENCE_CROSSFADE_SEC); } catch { /* ignore */ }
      }
      this.voices.push(next);
      this.activeVoice = next;
      this.activeProfile = profile.id;
      this.lastIntensity = intensity;
      next.bedGain.gain.setTargetAtTime(profile.bedGain * (1 + 0.35 * intensity), now, 0.6);
      return;
    }

    if (this.activeVoice && Math.abs(intensity - this.lastIntensity) > 0.05) {
      this.lastIntensity = intensity;
      this.activeVoice.bedGain.gain.setTargetAtTime(
        profile.bedGain * (1 + 0.35 * intensity),
        ctx.currentTime,
        0.6,
      );
    }
  }

  public suspend(): void {
    if (this.activeVoice) {
      this.retireVoice(this.activeVoice, 0.25);
      this.activeVoice = null;
    }
    this.activeProfile = null;
    this.lastIntensity = -1;
  }

  public dispose(): void {
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i];
      v.retiring = true;
      for (let j = 0; j < v.sources.length; j++) {
        v.sources[j].onended = null;
        try { v.sources[j].stop(); } catch { /* already stopped */ }
      }
      disconnectVoiceNodes(v);
    }
    this.voices.length = 0;
    this.activeVoice = null;
    this.activeProfile = null;
    this.lastIntensity = -1;
    try { this.engineOut?.disconnect(); } catch { /* ignore */ }
    this.engineOut = null;
    this.bufferCache.clear();
    this.fadeInCurve = null;
    this.fadeOutCurve = null;
    this.ctx = null;
  }
}
