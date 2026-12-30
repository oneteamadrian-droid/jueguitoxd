/**
 * Act 1 Climax Static Data & Serializable Runtime Types:
 * Antesala ORDEN 9, Reactive 3-Phase Centinela de Hierro, Dual Ending & Military Silence.
 * Calm low military command voice only for Montes ([S]); never ALL-CAPS speech.
 * Pure static data catalog (zero DOM, zero simulation runtime imports).
 */
import type { EchoNameId } from './echoNames';

export const ANTESALA_SECTOR_ID = 'bastion_b4_antesala_monolito' as const;
export const NUCLEO_SECTOR_ID = 'bastion_b4_nucleo_monolito' as const;
/** LDtk ids of the Act 1 finale. */
export const CENTINELA_ZONE_ID = 'bz_b4_centinela' as const;
export const ORDER_9_NODE_ID = 'bastion_b4_orden_9' as const;
export const MONTES_CONSOLE_NODE_ID = 'bastion_b4_consola_montes' as const;
export const RETURN_AMARRA_NODE_ID = 'bastion_b4_return_amarra' as const;

export const ORDER_9_PLAQUE_TEXT =
  'ORDEN 9. Que no pase nadie. Vigente hasta que yo la retire. — Cap. E. Montes';

export type CentinelaSpeaker = 'montes' | 'kael' | 'lia' | 'ilsa' | 'teo' | 'brun';
export type CentinelaBreath = 'R' | 'S';

export interface MontesDialogueBeat {
  readonly speaker: 'kael' | 'montes';
  readonly breath: CentinelaBreath;
  readonly text: string;
  readonly pauseAfterSec: number;
}

export const CENTINELA_RELIEF_EXCHANGE: readonly MontesDialogueBeat[] = [
  { speaker: 'kael', breath: 'R', text: 'Capitana Montes. Aquí el relevo.', pauseAfterSec: 2.0 },
  { speaker: 'kael', breath: 'R', text: 'Llegamos tarde.', pauseAfterSec: 0.9 },
  { speaker: 'montes', breath: 'S', text: 'Novedades.', pauseAfterSec: 0.9 },
  { speaker: 'kael', breath: 'R', text: 'Ninguna, mi capitana. Ya amaneció.', pauseAfterSec: 1.0 },
  { speaker: 'montes', breath: 'S', text: 'Puerta entregada.', pauseAfterSec: 1.2 },
];

export const CENTINELA_FINISH_EXCHANGE: readonly MontesDialogueBeat[] = [
  { speaker: 'montes', breath: 'S', text: 'Que no pase nadie. Que no pase... ¿Quién queda dentro?', pauseAfterSec: 1.8 },
  { speaker: 'kael', breath: 'R', text: '...Objetivo abatido. Son las cinco y doce.', pauseAfterSec: 1.0 },
];

export const ACT1_MONTES_SPOKEN_LINES: readonly string[] = [
  ...CENTINELA_RELIEF_EXCHANGE.map((b) => b.text),
  ...CENTINELA_FINISH_EXCHANGE.map((b) => b.text),
];

export const ACT1_MONTES_RULES = {
  plaqueReachPx: 64,
  plaqueHoldSec: 0.8,
  plaqueVisibleSec: 6.5,
  reliefRangePx: 140,
  reliefHoldSec: 1.5,
  thresholdGraceSec: 0.5,
  wallLengthKm: 9,
  wallLampCount: 18,
} as const;

export const CENTINELA_PHASE1_ENTRY_LINE = 'Aquí puerta. Que no pase nadie.';
export const CENTINELA_PHASE1_ATTACK_CUES = ['Atrás.', 'Identifíquese.', 'No conozco esa voz.'] as const;

export const CENTINELA_PHASE2_LINES = {
  liaFinishedLia: 'Ábreme. Ya vienen.',
  liaFinishedMontes: 'No.',
  sacrificedIlsa: 'Cierra ya.',
  sacrificedTeo: '¿Sigues ahí?',
  preservedIlsa: 'Esa no soy yo.',
  preservedTeo: 'Ese no soy yo, jefe.',
  batteries: 'Baterías. Baterías, contesten.',
  brunLure: 'Date prisa.',
} as const;

export const CENTINELA_GARRISON_ROLL_CALL_IDS: readonly EchoNameId[] = [
  'rosa_uran',
  'tomas_beltran',
  'lia_estevez',
  'nuria_paz',
  'elias_moncada',
  'sami_orta',
  'vera_lund',
];

export const CENTINELA_FINAL_ROLL_CALL_LINE = 'Tres.';
export const CENTINELA_MISSING_CALL_SUFFIX = 'Falta.';

export const CENTINELA_SPOKEN_LINES: readonly string[] = [
  CENTINELA_PHASE1_ENTRY_LINE,
  ...CENTINELA_PHASE1_ATTACK_CUES,
  ...Object.values(CENTINELA_PHASE2_LINES),
  CENTINELA_FINAL_ROLL_CALL_LINE,
  CENTINELA_MISSING_CALL_SUFFIX,
];

export const CENTINELA_NARRATIVE_RULES = {
  liaRestedPunishSec: 3.0,
  allyGuardBreakPunishSec: 1.8,
  tresTwoTapPunishSec: 2.0,
  tresReplyWindowSec: 4.5,
  phase2BeatIntervalSec: 2.6,
  teoChargeDurationSec: 3.6,
  teoChargeTickIntervalSec: 0.45,
  teoChargeCount: 3,
  teoChargeRadiusPx: 68,
  ilsaWallDurationSec: 12.0,
  ilsaWallWidthPx: 34,
  lungeSpeedMult: 4.2,
  lungeDurationSec: 0.42,
} as const;

export interface Order9PlaqueState {
  x: number;
  y: number;
  examined: boolean;
  holdSec: number;
  text: string;
}

export interface CentinelaDefeatThresholdState {
  bossId: number;
  canRelieve: boolean;
  graceRemainingSec: number;
  reliefHoldSec: number;
  reliefRequiredSec: number;
  heldThisTick: boolean;
  anchorX: number;
  anchorY: number;
}

export interface MontesActiveExchangeState {
  ending: 'relieved' | 'finished';
  beatIndex: number;
  beatTimerSec: number;
  completed: boolean;
}

export interface Act1MontesRuntimeState {
  antechamberHushActive: boolean;
  plaque: Order9PlaqueState | null;
  plaqueVisibleTimer: number;
  defeatThreshold: CentinelaDefeatThresholdState | null;
  climaxOutcome: 'relieved' | 'finished' | null;
  activeExchange: MontesActiveExchangeState | null;
  emittedExchangeLines: MontesDialogueBeat[];
  wallLampsExtinguished: boolean;
  militarySilenceActive: boolean;
  suppressSirens: boolean;
  suppressRadioChatter: boolean;
  suppressNoiseSpawns: boolean;
  windOnlyAmbience: boolean;
}

export interface CentinelaVoiceCue {
  readonly speaker: CentinelaSpeaker;
  readonly breath: CentinelaBreath;
  readonly text: string;
  readonly phase: 1 | 2 | 3;
  readonly pauseSec?: number;
  readonly factId?: string;
}

export interface CentinelaTickingCharge {
  id: number;
  x: number;
  y: number;
  radius: number;
  remainingSec: number;
  maxSec: number;
  tickAccumSec: number;
  tickCount: number;
  explodes: false;
}

export interface CentinelaArenaWall {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  remainingSec: number;
}

export type CentinelaPhase2BeatId =
  | 'lia_finished'
  | 'lia_rested'
  | 'gate_sacrificed_ilsa'
  | 'gate_sacrificed_teo'
  | 'gate_preserved'
  | 'gate_batteries'
  | 'brun_lure';

export interface CentinelaPhase2Beat {
  id: CentinelaPhase2BeatId;
  executed: boolean;
}

export interface CentinelaNarrativeState {
  bossId: number;
  entryLineSpoken: boolean;
  phase1CueIndex: number;
  phase2Initialized: boolean;
  phase2Queue: CentinelaPhase2Beat[];
  phase2BeatCooldownSec: number;
  punishWindowSec: number;
  punishReason: 'lia_silence' | 'ally_guard_break' | 'tres_two_tap' | null;
  crossfireDisabled: boolean;
  allyGuardBrokenOnce: boolean;
  arenaWalls: CentinelaArenaWall[];
  tickingCharges: CentinelaTickingCharge[];
  phase3Initialized: boolean;
  rollCallQueue: string[];
  rollCallIndex: number;
  rollCallFinalCalled: boolean;
  tresReplyWindowSec: number;
  tresReplied: boolean;
  emittedCues: CentinelaVoiceCue[];
  lastCue: CentinelaVoiceCue | null;
  lastCueTimerSec: number;
}
