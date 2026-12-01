export type VoiceSessionStatus = 'idle' | 'connecting' | 'connected' | 'error';

export interface VoiceClientCallbacks {
  onStatusChange: (status: VoiceSessionStatus, errorMessage?: string | null) => void;
  onSpeakingChange: (speaking: boolean) => void;
  onTranscript: (speaker: 'user' | 'orion', text: string) => void;
  onMicLevel?: (level: number) => void;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(byteLength / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

/**
 * Browser client for real-time voice conversations bridged via /api/live -> gemini-3.8-live.
 * Captures 16kHz PCM mic audio and schedules 24kHz PCM model output gaplessly with nextStartTime.
 */
export class LiveVoiceClient {
  private ws: WebSocket | null = null;
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private activeOutputSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private micMuted = false;
  private isSpeaking = false;
  private status: VoiceSessionStatus = 'idle';
  private readonly callbacks: VoiceClientCallbacks;

  constructor(callbacks: VoiceClientCallbacks) {
    this.callbacks = callbacks;
  }

  public getStatus(): VoiceSessionStatus {
    return this.status;
  }

  public isMicMuted(): boolean {
    return this.micMuted;
  }

  public setMicMuted(muted: boolean): void {
    this.micMuted = muted;
  }

  public async connect(initialContext?: string): Promise<void> {
    if (this.status === 'connecting' || this.status === 'connected') return;
    this.setStatus('connecting', null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Tu navegador no permite acceso al micrófono en este contexto.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      this.mediaStream = stream;

      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) {
        throw new Error('Web Audio API no disponible en este navegador.');
      }

      // Live API requires 16kHz input PCM and outputs 24kHz PCM
      this.inputCtx = new AC({ sampleRate: 16000 });
      this.outputCtx = new AC({ sampleRate: 24000 });
      await this.inputCtx.resume().catch(() => {});
      await this.outputCtx.resume().catch(() => {});
      this.nextStartTime = this.outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live`);
      this.ws = ws;

      ws.onopen = () => {
        this.startMicCapture();
        if (initialContext) {
          this.sendContext(initialContext);
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            ready?: boolean;
            audio?: string;
            interrupted?: boolean;
            inputTranscript?: string;
            outputTranscript?: string;
            error?: string;
            closed?: boolean;
          };

          if (msg.ready) {
            this.setStatus('connected', null);
          }
          if (msg.error) {
            this.setStatus('error', msg.error);
            this.cleanupAudioAndSocket(false);
            return;
          }
          if (msg.interrupted) {
            this.clearOutputQueue();
          }
          if (msg.inputTranscript) {
            this.callbacks.onTranscript('user', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            this.callbacks.onTranscript('orion', msg.outputTranscript);
          }
          if (msg.audio) {
            this.schedulePcm24kChunk(msg.audio);
          }
          if (msg.closed && this.status === 'connected') {
            this.disconnect();
          }
        } catch {
          // Ignore invalid JSON
        }
      };

      ws.onerror = () => {
        if (this.status !== 'error') {
          this.setStatus('error', 'No se pudo establecer conexión con la Radio Táctica.');
        }
        this.cleanupAudioAndSocket(false);
      };

      ws.onclose = () => {
        if (this.status === 'connected' || this.status === 'connecting') {
          this.setStatus('idle', null);
        }
        this.cleanupAudioAndSocket(false);
      };
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo activar el micrófono para la Radio Táctica.';
      this.setStatus('error', msg);
      this.cleanupAudioAndSocket(false);
    }
  }

  public sendContext(contextText: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ context: contextText }));
  }

  public disconnect(): void {
    this.cleanupAudioAndSocket(true);
    this.setStatus('idle', null);
  }

  private startMicCapture(): void {
    if (!this.inputCtx || !this.mediaStream) return;
    const source = this.inputCtx.createMediaStreamSource(this.mediaStream);
    const processor = this.inputCtx.createScriptProcessor(4096, 1, 1);

    // Keep processor alive with silent sink so mic never echoes back into speakers
    const silentGain = this.inputCtx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (event) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (this.micMuted) {
        this.callbacks.onMicLevel?.(0);
        return;
      }
      const samples = event.inputBuffer.getChannelData(0);
      let sumSq = 0;
      for (let i = 0; i < samples.length; i += 4) {
        sumSq += samples[i] * samples[i];
      }
      const rms = Math.sqrt(sumSq / Math.max(1, samples.length / 4));
      this.callbacks.onMicLevel?.(Math.min(1, rms * 5.5));

      const base64 = float32ToPcm16Base64(samples);
      this.ws.send(JSON.stringify({ audio: base64 }));
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(this.inputCtx.destination);
    this.sourceNode = source;
    this.processor = processor;
  }

  private schedulePcm24kChunk(base64: string): void {
    if (!this.outputCtx) return;
    if (this.outputCtx.state === 'suspended') {
      this.outputCtx.resume().catch(() => {});
    }

    const float32 = pcm16Base64ToFloat32(base64);
    if (float32.length === 0) return;

    const audioBuffer = this.outputCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const src = this.outputCtx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(this.outputCtx.destination);

    const now = this.outputCtx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeOutputSources.add(src);
    this.updateSpeaking(true);

    src.onended = () => {
      this.activeOutputSources.delete(src);
      if (this.activeOutputSources.size === 0) {
        this.updateSpeaking(false);
      }
    };

    src.start(startAt);
  }

  private clearOutputQueue(): void {
    for (const src of this.activeOutputSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    this.activeOutputSources.clear();
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    }
    this.updateSpeaking(false);
  }

  private updateSpeaking(speaking: boolean): void {
    if (this.isSpeaking !== speaking) {
      this.isSpeaking = speaking;
      this.callbacks.onSpeakingChange(speaking);
    }
  }

  private setStatus(next: VoiceSessionStatus, errorMessage: string | null): void {
    this.status = next;
    this.callbacks.onStatusChange(next, errorMessage);
  }

  private cleanupAudioAndSocket(closeSocket: boolean): void {
    this.clearOutputQueue();
    if (this.processor) {
      this.processor.onaudioprocess = null;
      try {
        this.processor.disconnect();
      } catch {
        // Ignore
      }
      this.processor = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
    if (closeSocket && this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
    }
    this.ws = null;
    this.callbacks.onMicLevel?.(0);
  }
}
