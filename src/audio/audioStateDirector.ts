/**
 * 6-State Reactive Audio Director (`audioStateDirector.ts`):
 * - Pure headless state machine for all 6 canonical music/audio states
 *   (`exploration`, `squad`, `horde`, `terror`, `refuge`, `loss`) from SENSACION.md.
 * - Strict 2-silences-per-act budget (`MAX_SILENCES_PER_ACT = 2`).
 * - Memoria del Barro 2-second rolling combat echo ring buffer captured on death
 *   and consumed once by Mara's bedside radio upon waking.
 */

export type AudioMusicState = 'exploration' | 'squad' | 'horde' | 'terror' | 'refuge' | 'loss';
export const AUDIO_MUSIC_STATES: readonly AudioMusicState[] = ['exploration', 'squad', 'horde', 'terror', 'refuge', 'loss'];

export type AudioActId = 'act_1_bastion' | 'act_2_crucible' | 'act_3_veil' | 'act_4_ashes' | 'act_5_throne';
export const AUDIO_ACT_IDS: readonly AudioActId[] = ['act_1_bastion', 'act_2_crucible', 'act_3_veil', 'act_4_ashes', 'act_5_throne'];

export const DEFAULT_AUDIO_ACT_ID: AudioActId = 'act_1_bastion';
export const MAX_SILENCES_PER_ACT = 2;
export const COMBAT_ECHO_WINDOW_MS = 2000;
export const COMBAT_ECHO_MAX_EVENTS = 64;
export const DEFAULT_SAHRI_BREATH_BPM = 84;
export const MIN_SAHRI_BREATH_BPM = 44;
export const MAX_SAHRI_BREATH_BPM = 180;

export type TerrorWithdrawalStage = 0 | 1 | 2 | 3;
export const TERROR_STAGE_THRESHOLDS_SEC: readonly [number, number, number] = [2.0, 4.0, 6.5];

export interface RefugeActMotif {
  readonly actId: AudioActId;
  readonly label: string;
  readonly chordHz: readonly [number, number, number, number];
  readonly tempoBpm: number;
  readonly filterHz: number;
}

export const REFUGE_ACT_MOTIFS: Readonly<Record<AudioActId, RefugeActMotif>> = {
  act_1_bastion: { actId: 'act_1_bastion', label: 'bastion_lamp', chordHz: [146.83, 220.0, 261.63, 329.63], tempoBpm: 66, filterHz: 780 },
  act_2_crucible: { actId: 'act_2_crucible', label: 'crucible_hearth', chordHz: [130.81, 196.0, 246.94, 293.66], tempoBpm: 62, filterHz: 720 },
  act_3_veil: { actId: 'act_3_veil', label: 'veil_glass', chordHz: [164.81, 246.94, 311.13, 369.99], tempoBpm: 60, filterHz: 940 },
  act_4_ashes: { actId: 'act_4_ashes', label: 'ashes_ember', chordHz: [116.54, 174.61, 220.0, 261.63], tempoBpm: 58, filterHz: 680 },
  act_5_throne: { actId: 'act_5_throne', label: 'throne_hearth', chordHz: [174.61, 220.0, 261.63, 329.63], tempoBpm: 64, filterHz: 1020 },
};

export interface MusicLayerGains {
  readonly exploration: number;
  readonly combat: number;
  readonly climax: number;
  readonly refuge: number;
  readonly ambienceBed: number;
}

export interface AudioDirectorSnapshot {
  readonly state: AudioMusicState;
  readonly actId: AudioActId;
  readonly layers: MusicLayerGains;
  readonly fadeSec: number;
  readonly hardCut: boolean;
  readonly sahriBpm: number;
  readonly squadBeatMs: number;
  readonly terrorStage: TerrorWithdrawalStage;
  readonly refugeMotif: RefugeActMotif;
  readonly leaveFootstepsAndBreath: boolean;
  readonly silenceActive: boolean;
}

export type CombatEchoEventKind = 'shot' | 'step' | 'impact' | 'radio_crackle' | 'breath';

export interface CombatEchoEvent {
  readonly kind: CombatEchoEventKind;
  readonly timestampMs: number;
  readonly intensity: number;
}

export interface DeathRadioEchoEvent {
  readonly kind: CombatEchoEventKind;
  readonly offsetMs: number;
  readonly intensity: number;
}

export interface DeathRadioEchoClip {
  readonly capturedAtMs: number;
  readonly durationMs: number;
  readonly events: readonly DeathRadioEchoEvent[];
}

const TERROR_LAYER_CURVES: Readonly<Record<TerrorWithdrawalStage, MusicLayerGains>> = {
  0: { exploration: 0.5, combat: 0.45, climax: 0, refuge: 0, ambienceBed: 0.72 },
  1: { exploration: 0.36, combat: 0.14, climax: 0, refuge: 0, ambienceBed: 0.62 },
  2: { exploration: 0.16, combat: 0, climax: 0, refuge: 0, ambienceBed: 0.48 },
  3: { exploration: 0.04, combat: 0, climax: 0, refuge: 0, ambienceBed: 0.32 },
};

const STATE_BASE_MIX: Readonly<
  Record<Exclude<AudioMusicState, 'loss' | 'terror'>, { layers: MusicLayerGains; fadeSec: number }>
> = {
  exploration: { layers: { exploration: 0.42, combat: 0, climax: 0, refuge: 0, ambienceBed: 0.9 }, fadeSec: 0.9 },
  squad: { layers: { exploration: 0.25, combat: 0.85, climax: 0, refuge: 0, ambienceBed: 0.55 }, fadeSec: 0.5 },
  horde: { layers: { exploration: 0.45, combat: 1, climax: 1, refuge: 0, ambienceBed: 0.5 }, fadeSec: 0.6 },
  refuge: { layers: { exploration: 0.18, combat: 0, climax: 0, refuge: 0.85, ambienceBed: 0.45 }, fadeSec: 1.1 },
};

export function isAudioMusicState(value: string): value is AudioMusicState {
  return (
    value === 'exploration' || value === 'squad' || value === 'horde' ||
    value === 'terror' || value === 'refuge' || value === 'loss'
  );
}

export function normalizeAudioActId(actId?: string): AudioActId {
  return (AUDIO_ACT_IDS as readonly string[]).includes(actId ?? '')
    ? (actId as AudioActId)
    : DEFAULT_AUDIO_ACT_ID;
}

export function resolveRefugeActMotif(actId?: string): RefugeActMotif {
  return REFUGE_ACT_MOTIFS[normalizeAudioActId(actId)];
}

export function clampSahriBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_SAHRI_BREATH_BPM;
  return Math.max(MIN_SAHRI_BREATH_BPM, Math.min(MAX_SAHRI_BREATH_BPM, Math.round(bpm)));
}

function resolveTerrorStageFromElapsed(elapsedSec: number): TerrorWithdrawalStage {
  if (elapsedSec >= TERROR_STAGE_THRESHOLDS_SEC[2]) return 3;
  if (elapsedSec >= TERROR_STAGE_THRESHOLDS_SEC[1]) return 2;
  if (elapsedSec >= TERROR_STAGE_THRESHOLDS_SEC[0]) return 1;
  return 0;
}

export function resolveDirectorSnapshot(params: {
  readonly state: AudioMusicState;
  readonly actId: AudioActId;
  readonly sahriBpm: number;
  readonly terrorStage: TerrorWithdrawalStage;
  readonly silenceActive: boolean;
}): AudioDirectorSnapshot {
  const bpm = clampSahriBpm(params.sahriBpm);
  const base = {
    state: params.state,
    actId: params.actId,
    sahriBpm: bpm,
    squadBeatMs: Math.round(60000 / bpm),
    terrorStage: params.state === 'terror' ? params.terrorStage : (0 as TerrorWithdrawalStage),
    refugeMotif: REFUGE_ACT_MOTIFS[params.actId],
  };

  if (params.state === 'loss') {
    return { ...base, layers: { exploration: 0, combat: 0, climax: 0, refuge: 0, ambienceBed: 0 }, fadeSec: 0, hardCut: true, leaveFootstepsAndBreath: false, silenceActive: true };
  }
  if (params.silenceActive) {
    return { ...base, layers: { exploration: 0, combat: 0, climax: 0, refuge: 0, ambienceBed: 0.14 }, fadeSec: 0.04, hardCut: true, leaveFootstepsAndBreath: true, silenceActive: true };
  }
  if (params.state === 'terror') {
    return { ...base, layers: TERROR_LAYER_CURVES[params.terrorStage], fadeSec: 1.2, hardCut: false, leaveFootstepsAndBreath: true, silenceActive: false };
  }
  const mix = STATE_BASE_MIX[params.state];
  return { ...base, layers: mix.layers, fadeSec: mix.fadeSec, hardCut: false, leaveFootstepsAndBreath: false, silenceActive: false };
}

export class AudioStateDirector {
  private state: AudioMusicState = 'exploration';
  private actId: AudioActId = DEFAULT_AUDIO_ACT_ID;
  private sahriBpm = DEFAULT_SAHRI_BREATH_BPM;
  private terrorElapsedSec = 0;
  private terrorStage: TerrorWithdrawalStage = 0;
  private silenceActive = false;

  private readonly silenceReasonsByAct = new Map<string, string[]>();
  private readonly combatEchoBuffer: CombatEchoEvent[] = [];
  private pendingDeathRadioEcho: DeathRadioEchoClip | null = null;

  public get currentState(): AudioMusicState { return this.state; }
  public get currentActId(): AudioActId { return this.actId; }
  public get currentSahriBpm(): number { return this.sahriBpm; }

  public setState(next: AudioMusicState, actId?: AudioActId | string): AudioDirectorSnapshot {
    if (actId !== undefined) this.actId = normalizeAudioActId(actId);
    if (next !== this.state) {
      this.terrorElapsedSec = 0;
      this.terrorStage = 0;
    }
    this.state = next;
    this.silenceActive = next === 'loss';
    return this.getSnapshot();
  }

  public setSahriBreathCadence(bpm: number): AudioDirectorSnapshot {
    this.sahriBpm = clampSahriBpm(bpm);
    return this.getSnapshot();
  }

  public setTerrorStage(stage: TerrorWithdrawalStage): AudioDirectorSnapshot {
    this.terrorStage = stage;
    this.terrorElapsedSec = stage === 0 ? 0 : TERROR_STAGE_THRESHOLDS_SEC[stage - 1];
    return this.getSnapshot();
  }

  public advanceTerrorWithdrawal(dtSec: number): AudioDirectorSnapshot {
    if (this.state === 'terror' && Number.isFinite(dtSec) && dtSec > 0) {
      this.terrorElapsedSec += dtSec;
      this.terrorStage = resolveTerrorStageFromElapsed(this.terrorElapsedSec);
    }
    return this.getSnapshot();
  }

  public clearSilence(): AudioDirectorSnapshot {
    this.silenceActive = this.state === 'loss';
    return this.getSnapshot();
  }

  public getSnapshot(): AudioDirectorSnapshot {
    return resolveDirectorSnapshot({
      state: this.state,
      actId: this.actId,
      sahriBpm: this.sahriBpm,
      terrorStage: this.terrorStage,
      silenceActive: this.silenceActive,
    });
  }

  private resolveSilenceActKey(actId: string): string {
    const trimmed = actId.trim();
    return trimmed.length > 0 ? trimmed : this.actId;
  }

  public tryConsumeActSilence(actId: string, reason: string): boolean {
    const key = this.resolveSilenceActKey(actId);
    const used = this.silenceReasonsByAct.get(key) ?? [];
    if (used.length >= MAX_SILENCES_PER_ACT) return false;
    used.push(reason.trim() || 'unspecified');
    this.silenceReasonsByAct.set(key, used);
    this.silenceActive = true;
    return true;
  }

  public getRemainingActSilences(actId: string): number {
    const used = this.silenceReasonsByAct.get(this.resolveSilenceActKey(actId))?.length ?? 0;
    return Math.max(0, MAX_SILENCES_PER_ACT - used);
  }

  public getConsumedSilenceReasons(actId: string): readonly string[] {
    return [...(this.silenceReasonsByAct.get(this.resolveSilenceActKey(actId)) ?? [])];
  }

  public resetActSilenceBudget(actId?: string): void {
    if (actId === undefined) this.silenceReasonsByAct.clear();
    else this.silenceReasonsByAct.delete(this.resolveSilenceActKey(actId));
    if (this.state !== 'loss') this.silenceActive = false;
  }

  private pruneCombatEchoBuffer(nowMs: number): void {
    const cutoff = nowMs - COMBAT_ECHO_WINDOW_MS;
    let writeIdx = 0;
    for (let i = 0; i < this.combatEchoBuffer.length; i++) {
      const ev = this.combatEchoBuffer[i];
      if (ev.timestampMs >= cutoff && ev.timestampMs <= nowMs) {
        this.combatEchoBuffer[writeIdx++] = ev;
      }
    }
    this.combatEchoBuffer.length = writeIdx;
  }

  public recordCombatEchoEvent(kind: CombatEchoEventKind, nowMs: number, intensity = 0.7): void {
    if (!Number.isFinite(nowMs)) return;
    const clampedIntensity = Number.isFinite(intensity) ? Math.max(0.05, Math.min(1, intensity)) : 0.7;
    this.pruneCombatEchoBuffer(nowMs);
    this.combatEchoBuffer.push({ kind, timestampMs: nowMs, intensity: clampedIntensity });
    if (this.combatEchoBuffer.length > COMBAT_ECHO_MAX_EVENTS) {
      this.combatEchoBuffer.splice(0, this.combatEchoBuffer.length - COMBAT_ECHO_MAX_EVENTS);
    }
  }

  public getBufferedCombatEchoEvents(nowMs?: number): readonly CombatEchoEvent[] {
    if (nowMs !== undefined && Number.isFinite(nowMs)) this.pruneCombatEchoBuffer(nowMs);
    return [...this.combatEchoBuffer];
  }

  public captureDeathRadioEcho(nowMs: number): DeathRadioEchoClip {
    const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
    this.pruneCombatEchoBuffer(safeNow);
    const windowFloor = safeNow - COMBAT_ECHO_WINDOW_MS;
    const firstTs = this.combatEchoBuffer.length > 0
      ? Math.max(windowFloor, this.combatEchoBuffer[0].timestampMs)
      : safeNow;

    const events: DeathRadioEchoEvent[] = this.combatEchoBuffer.map((ev) => ({
      kind: ev.kind,
      offsetMs: Math.max(0, Math.min(COMBAT_ECHO_WINDOW_MS, Math.round(ev.timestampMs - firstTs))),
      intensity: ev.intensity,
    }));

    const durationMs = events.length > 0
      ? Math.min(COMBAT_ECHO_WINDOW_MS, Math.max(250, Math.round(safeNow - firstTs)))
      : 0;

    const clip: DeathRadioEchoClip = { capturedAtMs: safeNow, durationMs, events };
    this.pendingDeathRadioEcho = clip;
    return clip;
  }

  public hasPendingDeathRadioEcho(): boolean { return this.pendingDeathRadioEcho !== null; }

  public consumeDeathRadioEcho(): DeathRadioEchoClip | null {
    const clip = this.pendingDeathRadioEcho;
    this.pendingDeathRadioEcho = null;
    return clip;
  }
}
