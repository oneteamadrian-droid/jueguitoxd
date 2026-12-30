/**
 * Act 5 ("El Trono del Fin") Canonical Spanish Scripts & Serializable Runtime Contracts:
 * La antesala, Three Armies, Ishune rescue (`act5.ishune.freed`), Orrem Dal opening the Voz de Paso
 * (nine million answer at once -> begs to close it), Marga Soler guarding the doorway,
 * live-Voss tape (`act5.tape.found`), La Mesa dynamic chairs (every fact + nobody-lost living-friends variant),
 * Ilyan Voss (`abyss_architect`) calm domestic [C] 3-phase dialogue, and El primer eco pide su turno.
 * Pure static data catalog (imports only types; zero DOM, zero simulation runtime).
 */
import type { StoryFactId } from '../core/narrative/storyFacts';

export type Act5BreathTag = 'R' | 'S' | 'C' | 'none';
export type Act5SpeakerId =
  | 'voss' | 'voss_tape' | 'orrem_dal' | 'ishune' | 'marga' | 'echo'
  | 'ilsa' | 'teo' | 'gate_woman' | 'lia' | 'nera' | 'ada' | 'narrator';

export interface Act5DialogueLine {
  readonly speaker: Act5SpeakerId;
  readonly breath: Act5BreathTag;
  readonly text: string;
  readonly pauseAfterSec?: number;
}

export type VossChairAttackKind =
  | 'bulkhead_wall' | 'flank_volley' | 'crowd_ring'
  | 'breach_lance' | 'relay_mortars' | 'watch_barrage';

export type LaMesaLossChairId = 'ilsa' | 'teo' | 'gate_preserved' | 'lia' | 'nera' | 'ada';

export interface LaMesaChairEntry {
  readonly id: string;
  readonly name: string;
  readonly speaker: Act5SpeakerId;
  readonly breath: Act5BreathTag;
  readonly line: string;
  readonly triggerFact?: StoryFactId;
  readonly isLivingNameplate: boolean;
  readonly phase2AttackKind: VossChairAttackKind;
  readonly trueMemoryHint: string;
}

export interface LaMesaChairRoster {
  readonly isNobodyLostVariant: boolean;
  readonly openingLines: readonly Act5DialogueLine[];
  readonly chairs: readonly LaMesaChairEntry[];
}

/** 1. La antesala & Three Armies overview (Sarmiento, Orrem Dal, Veyra). */
export const ACT5_ANTESALA_ARRIVAL_LINES: Readonly<Record<string, string>> = {
  brun: 'Brun despliega la lista en el umbral de la antesala.',
  candela: 'Candela trae pan todavía tibio envuelto en tela.',
  leal: 'Goran Leal descarga las cajas de filtros junto al pasillo.',
  nadir: 'Nadir llega con los setenta aprendices del pozo en fila cerrada.',
  anhel: 'Anhel mantiene el farol bajo, cerca de la puerta.',
};

export const ACT5_THREE_ARMIES_BEAT: readonly Act5DialogueLine[] = [{
  speaker: 'narrator', breath: 'none',
  text: 'Tres ejércitos convergen ante el nodo namar: Sarmiento exige la instalación encendida, Orrem Dal busca abrir la Voz de Paso con Ishune y Veyra intenta cerrárselo todo.',
}];

/** 2. Ishune rescue (`act5.ishune.freed`) or arriving too late. */
export const ISHUNE_RESCUE_SCENE = {
  freedFactId: 'act5.ishune.freed' as StoryFactId,
  freedLines: [
    { speaker: 'ishune', breath: 'R', text: 'Me pidieron que abriera. Les pedí té.' },
    { speaker: 'ishune', breath: 'R', text: 'Todavía llegamos antes de que respondan desde el otro lado.' },
  ] as readonly Act5DialogueLine[],
  missedLines: [
    { speaker: 'narrator', breath: 'none', text: 'Llegas tarde al corredor de la consola. Orrem Dal ya tiene la mano sobre la Voz de Paso.' },
  ] as readonly Act5DialogueLine[],
} as const;

/** 3. Orrem Dal opening the Voz de Paso: nine million answer at once -> begs to close it. */
export const ORREM_DAL_VOZ_DE_PASO_SCENE = {
  openingCall: {
    speaker: 'orrem_dal', breath: 'R', text: 'Llevamos generaciones llamándolos. Contesten.', pauseAfterSec: 1.2,
  } as Act5DialogueLine,
  nineMillionAnswerBeat: {
    speaker: 'narrator', breath: 'none',
    text: 'Contestan. Nueve millones, a la vez. La Voz de Paso vibra como un muro que se parte y Orrem Dal entiende por fin qué fue la Grieta.',
    pauseAfterSec: 1.4,
  } as Act5DialogueLine,
  begToCloseLine: {
    speaker: 'orrem_dal', breath: 'R', text: 'Ciérrenla. Por favor, ciérrenla ahora.', pauseAfterSec: 1.5,
  } as Act5DialogueLine,
} as const;

/** 4. Marga Soler ("La Pretoriana"): Voss's empty chair guarding the doorway because she refuses to enter. */
export const MARGA_SOLER_DOORWAY_SCENE = {
  name: 'Marga Soler',
  roleTitle: 'La Pretoriana',
  scratchedUnderSeat: 'Mi sargento, esto ya lo dije ayer.',
  lines: [
    { speaker: 'narrator', breath: 'none', text: 'La Pretoriana guarda la puerta de la mesa larga. Su silla dentro lleva años vacía porque no quiere entrar.' },
    { speaker: 'marga', breath: 'C', text: 'No entro porque ahí dentro ya contesta él por mí.' },
    { speaker: 'marga', breath: 'C', text: 'Si te llama por tu sitio, reconoce a los sentados antes de que cierren la sala.' },
  ] as readonly Act5DialogueLine[],
} as const;

/** 5. Live-Voss tape (`act5.tape.found`) discovered under the Throne with intact seal. */
export const LIVE_VOSS_TAPE_SCENE = {
  factId: 'act5.tape.found' as StoryFactId,
  discoveryNote: {
    speaker: 'narrator', breath: 'none',
    text: 'Bajo el Trono encuentras una cinta con el precinto intacto: la grabación del sargento Voss antes de grabarse.',
  } as Act5DialogueLine,
  introLine: {
    speaker: 'voss_tape', breath: 'R',
    text: 'Si alguien encuentra esto: soy el sargento Voss y mañana me voy a grabar. Ellos dicen que está bien. Siempre dicen que está bien.',
  } as Act5DialogueLine,
  keyLine: {
    speaker: 'voss_tape', breath: 'R',
    text: 'No te pido que salves a los muertos. Te pido que no hagas lo que yo hice.', pauseAfterSec: 1.3,
  } as Act5DialogueLine,
  vossPhase3Reply: { speaker: 'voss', breath: 'C', text: '...Ese era yo.', pauseAfterSec: 1.5 } as Act5DialogueLine,
} as const;

/** 6. La Mesa opening + dynamic chairs for every loss/fact + nobody-lost variant. */
export const LA_MESA_OPENING_LINES: readonly Act5DialogueLine[] = [
  { speaker: 'voss', breath: 'C', text: 'Pasa. Se está enfriando.' },
  { speaker: 'voss', breath: 'C', text: 'No hace falta que hables. Ya me han dicho que no hablas.' },
];

export const LA_MESA_NOBODY_LOST_LINE: Act5DialogueLine = {
  speaker: 'voss', breath: 'C', text: 'Están todos fuera, esperándote. Vivos. Qué suerte. Haz que se queden así.',
};

export const LA_MESA_NOBODY_LOST_NOTE: Act5DialogueLine = {
  speaker: 'narrator', breath: 'none', text: 'Las sillas de la mesa larga llevan ya escritos los nombres de tus vivos.',
};

export const LA_MESA_LOSS_CHAIR_CATALOG: Readonly<Record<LaMesaLossChairId, LaMesaChairEntry>> = {
  ilsa: {
    id: 'ilsa', name: 'Ilsa', speaker: 'ilsa', breath: 'C', line: 'Siéntate, que ya cierro yo.',
    isLivingNameplate: false, phase2AttackKind: 'bulkhead_wall',
    trueMemoryHint: 'Ilsa tenía harina en las manos y una carta cerrada para Mila.',
  },
  teo: {
    id: 'teo', name: 'Teo', speaker: 'teo', breath: 'C', line: 'Te guardé sitio. Este es de mi hermano. El otro.',
    isLivingNameplate: false, phase2AttackKind: 'flank_volley',
    trueMemoryHint: 'Teo nunca terminaba el chiste del zapador porque reía antes del final.',
  },
  gate_preserved: {
    id: 'gate_preserved', name: 'Una mujer del fondo', speaker: 'gate_woman', breath: 'C',
    line: 'Somos veintitrés. Caben.', triggerFact: 'act1.gate.preserved',
    isLivingNameplate: false, phase2AttackKind: 'crowd_ring',
    trueMemoryHint: 'Veintitrés nombres quedaron detrás de la compuerta abierta.',
  },
  lia: {
    id: 'lia', name: 'Lía', speaker: 'lia', breath: 'C', line: 'Estaba abierto.',
    triggerFact: 'act1.lia.finished', isLivingNameplate: false, phase2AttackKind: 'breach_lance',
    trueMemoryHint: 'Lía dejó el corredor abierto antes de caer en el Bastión.',
  },
  nera: {
    id: 'nera', name: 'Nera', speaker: 'nera', breath: 'C', line: '¿Ves? Nadie se cae.',
    triggerFact: 'act3.nera.delivered', isLivingNameplate: false, phase2AttackKind: 'relay_mortars',
    trueMemoryHint: 'Nera sostenía la red de los nueve minutos desde el repetidor.',
  },
  ada: {
    id: 'ada', name: 'Ada', speaker: 'ada', breath: 'C', line: '¿Ahora sí es la hora?',
    triggerFact: 'act4.watch.enlisted', isLivingNameplate: false, phase2AttackKind: 'watch_barrage',
    trueMemoryHint: 'Ada Rivas mantuvo iluminada la carretera para mil ciento cuarenta personas.',
  },
};

export interface LivingFriendChairSeed {
  readonly id: string;
  readonly name: string;
  readonly line: string;
  readonly phase2AttackKind: VossChairAttackKind;
  readonly trueMemoryHint: string;
}

export const LA_MESA_LIVING_FRIEND_SEEDS: Readonly<Record<string, LivingFriendChairSeed>> = {
  ilsa: {
    id: 'living_ilsa', name: 'Ilsa', line: 'Ilsa tiene plato servido y la silla vacía todavía tibia.',
    phase2AttackKind: 'bulkhead_wall', trueMemoryHint: 'Ilsa sigue viva afuera y no pertenece a esta mesa.',
  },
  teo: {
    id: 'living_teo', name: 'Teo', line: 'El nombre de Teo está tallado en el respaldo junto a un vaso intacto.',
    phase2AttackKind: 'flank_volley', trueMemoryHint: 'Teo sigue afuera con la escuadra y no se sienta aquí.',
  },
  kael: {
    id: 'living_kael', name: 'Kael', line: 'La silla de Kael espera en la cabecera lateral, con el plato listo.',
    phase2AttackKind: 'watch_barrage', trueMemoryHint: 'Kael cuenta los números afuera, donde todavía se respira.',
  },
  brun: {
    id: 'living_brun', name: 'Brun', line: 'La silla lleva el nombre de Brun y un sitio limpio para su lista.',
    phase2AttackKind: 'crowd_ring', trueMemoryHint: 'Brun anota a los vivos en Amarra, no en el Trono.',
  },
  nadir: {
    id: 'living_nadir', name: 'Nadir', line: 'El plato de Nadir espera sin humo junto al borde de la mesa.',
    phase2AttackKind: 'relay_mortars', trueMemoryHint: 'Nadir sacó a los setenta aprendices del pozo.',
  },
  anhel: {
    id: 'living_anhel', name: 'Anhel', line: 'Junto al nombre de Anhel hay una lámpara apagada a propósito.',
    phase2AttackKind: 'breach_lance', trueMemoryHint: 'Anhel puede recordar sin retener a nadie.',
  },
  leal: {
    id: 'living_leal', name: 'Goran Leal', line: 'La silla de Goran Leal tiene una servilleta doblada a la izquierda.',
    phase2AttackKind: 'watch_barrage', trueMemoryHint: 'Goran Leal desertó tres veces para no contar muertos por rendimiento.',
  },
};

/** Who burnt in the square of Puerto Cal, sitting at the same place. */
export const LA_MESA_CAL_CHAIRS: Readonly<Record<'fausta' | 'eladio', LaMesaChairEntry>> = {
  fausta: {
    id: 'cal_fausta', name: 'Fausta Brel', speaker: 'voss', breath: 'C', line: 'Fausta Brel no quiere manta. Dice que ya tuvo calor.',
    triggerFact: 'inter.cal.fausta', isLivingNameplate: false, phase2AttackKind: 'crowd_ring',
    trueMemoryHint: 'Fausta Brel tejía, y escribió en el yeso todo lo que iban quemando.',
  },
  eladio: {
    id: 'cal_eladio', name: 'Eladio Cruz', speaker: 'voss', breath: 'C', line: 'Eladio Cruz ha traído el violín. Aquí sí hay sillas.',
    triggerFact: 'inter.cal.eladio', isLivingNameplate: false, phase2AttackKind: 'watch_barrage',
    trueMemoryHint: 'Eladio Cruz aplazó su función por falta de sillas.',
  },
};

export const DEFAULT_LIVING_SQUAD_KEYS: readonly string[] = ['ilsa', 'teo', 'kael'];

/** 7. Ilyan Voss (`abyss_architect`) calm domestic [C] lines across all 3 phases. */
export const VOSS_PHASE1_LINES: readonly string[] = [
  'Con cuidado. Hay gente comiendo.',
  '¿Tienes frío?',
  'No es una trampa. Las trampas se cierran. Esto está abierto.',
];
export const VOSS_PHASE2_MARGA_LINE = 'Marga, díselo tú. ...Marga dice que te quedes.';
export const VOSS_PHASE2_LINES: readonly string[] = [
  VOSS_PHASE2_MARGA_LINE,
  'Siéntate. Todavía queda sitio en la mesa.',
];
export const VOSS_CHAIR_EMPTIED_LINES: readonly string[] = [
  'Ese plato todavía estaba caliente.',
  'No te levantes todavía. No hemos terminado de cenar.',
];
export const VOSS_PHASE3_LINES: readonly string[] = [
  'Discutían. Todas las noches. Lo arreglé.',
  'No sé qué decían. Hace mucho que no sé qué decían.',
];

/** 8. El primer eco pide su turno (after Voss is defeated, preparing the 5 Endings choice in PR 11). */
export const FIRST_ECHO_TURN_SCENE = {
  openingNote: {
    speaker: 'narrator', breath: 'none', text: 'No hay espejo. El primer eco se sienta a tu lado en el suelo.',
  } as Act5DialogueLine,
  coreLines: [
    { speaker: 'echo', breath: 'C', text: 'No quiero tu cuerpo. Quiero una mañana.', pauseAfterSec: 1.3 },
    { speaker: 'echo', breath: 'C', text: 'Tú has tenido un montón. Casi todas las has pasado abajo conmigo.', pauseAfterSec: 1.4 },
  ] as readonly Act5DialogueLine[],
  believedLine: {
    speaker: 'echo', breath: 'C', text: 'Me creíste dos veces. Nadie me había creído ni una.', pauseAfterSec: 1.5,
  } as Act5DialogueLine,
  ignoredLine: {
    speaker: 'echo', breath: 'C', text: 'Te dije la verdad y no te sirvió. Lo entiendo. Yo tampoco me habría creído.', pauseAfterSec: 1.5,
  } as Act5DialogueLine,
  neutralFallbackLine: {
    speaker: 'echo', breath: 'C', text: 'La mesa está en silencio. Queda decidir qué hacemos con esta mañana.', pauseAfterSec: 1.4,
  } as Act5DialogueLine,
} as const;

export const VOSS_NARRATIVE_RULES = {
  chairOrbitRadiusPx: 175,
  chairRecognizeRangePx: 118,
  chairRecognizeHoldSec: 1.2,
  tapeStaggerSec: 2.2,
  tapeReplyAtRemainingSec: 1.1,
} as const;

/** Serializable runtime state for Act 5 Story beats (`world.runtime.act5Story`). */
export interface Act5StoryRuntimeState {
  antesalaArrivals: string[];
  ishuneOutcome: 'freed' | 'missed' | null;
  orremDalOpenedVozDePaso: boolean;
  orremDalBeggedToClose: boolean;
  margaDoorwayHeard: boolean;
  vossTapeFound: boolean;
  laMesaEntered: boolean;
  laMesaIsNobodyLostVariant: boolean;
  laMesaHeardChairIds: string[];
  firstEchoTurnStarted: boolean;
  firstEchoTurnVerdict: 'believed' | 'ignored' | 'neutral' | null;
  endingsChoiceReady: boolean;
  emittedLines: Act5DialogueLine[];
}

export interface VossVoiceCue {
  readonly speaker: 'voss' | 'voss_tape' | 'echo';
  readonly breath: 'C' | 'R';
  readonly text: string;
  readonly phase: 1 | 2 | 3 | 'chair_emptied' | 'tape' | 'echo_turn';
  readonly pauseSec?: number;
}

export interface VossSeatedChairRuntime {
  readonly chairId: string;
  readonly name: string;
  readonly speaker: Act5SpeakerId;
  readonly line: string;
  readonly phase2AttackKind: VossChairAttackKind;
  readonly isLivingNameplate: boolean;
  x: number;
  y: number;
  summoned: boolean;
  recognized: boolean;
  disabledPermanently: boolean;
  recognizeHoldSec: number;
  heldThisTick: boolean;
}

/** Serializable runtime state for Ilyan Voss (`world.runtime.vossNarrative`). */
export interface VossNarrativeState {
  bossId: number;
  entryLineSpoken: boolean;
  phaseCueIndex: Record<1 | 2 | 3, number>;
  isNobodyLostVariant: boolean;
  chairs: VossSeatedChairRuntime[];
  activeChairCursor: number;
  disabledChairIds: string[];
  chairAttackExecutions: Record<string, number>;
  margaEmptyChairCalled: boolean;
  tapeFoundAtPhase3: boolean;
  tapePlayed: boolean;
  tapeStaggerRemainingSec: number;
  tapeReplySpoken: boolean;
  defeated: boolean;
  firstEchoTurnStarted: boolean;
  emittedCues: VossVoiceCue[];
  lastCue: VossVoiceCue | null;
  lastCueTimerSec: number;
}

/** Flat lists for `src/data/canonText.test.ts` mechanical validation. */
export const VOSS_BOSS_SPOKEN_LINES: readonly string[] = [
  ...LA_MESA_OPENING_LINES.map((l) => l.text),
  LA_MESA_NOBODY_LOST_LINE.text,
  ...VOSS_PHASE1_LINES,
  ...VOSS_PHASE2_LINES,
  ...VOSS_CHAIR_EMPTIED_LINES,
  ...VOSS_PHASE3_LINES,
  LIVE_VOSS_TAPE_SCENE.vossPhase3Reply.text,
];

const spokenOnly = (lines: readonly Act5DialogueLine[]): string[] =>
  lines.filter((l) => l.speaker !== 'narrator').map((l) => l.text);
const narratorOnly = (lines: readonly Act5DialogueLine[]): string[] =>
  lines.filter((l) => l.speaker === 'narrator').map((l) => l.text);

export const ACT5_SCENES_SPOKEN_LINES: readonly string[] = [
  ...spokenOnly(ISHUNE_RESCUE_SCENE.freedLines),
  ORREM_DAL_VOZ_DE_PASO_SCENE.openingCall.text,
  ORREM_DAL_VOZ_DE_PASO_SCENE.begToCloseLine.text,
  ...spokenOnly(MARGA_SOLER_DOORWAY_SCENE.lines),
  MARGA_SOLER_DOORWAY_SCENE.scratchedUnderSeat,
  LIVE_VOSS_TAPE_SCENE.introLine.text,
  LIVE_VOSS_TAPE_SCENE.keyLine.text,
  ...Object.values(LA_MESA_LOSS_CHAIR_CATALOG).map((c) => c.line),
  ...VOSS_BOSS_SPOKEN_LINES,
  ...spokenOnly(FIRST_ECHO_TURN_SCENE.coreLines),
  FIRST_ECHO_TURN_SCENE.believedLine.text,
  FIRST_ECHO_TURN_SCENE.ignoredLine.text,
  FIRST_ECHO_TURN_SCENE.neutralFallbackLine.text,
];

export const ACT5_SCENES_ALL_TEXTS: readonly string[] = [
  ...ACT5_SCENES_SPOKEN_LINES,
  ...Object.values(ACT5_ANTESALA_ARRIVAL_LINES),
  ...narratorOnly(ACT5_THREE_ARMIES_BEAT),
  ...narratorOnly(ISHUNE_RESCUE_SCENE.missedLines),
  ORREM_DAL_VOZ_DE_PASO_SCENE.nineMillionAnswerBeat.text,
  ...narratorOnly(MARGA_SOLER_DOORWAY_SCENE.lines),
  LIVE_VOSS_TAPE_SCENE.discoveryNote.text,
  LA_MESA_NOBODY_LOST_NOTE.text,
  ...Object.values(LA_MESA_LOSS_CHAIR_CATALOG).flatMap((c) => [c.name, c.trueMemoryHint]),
  ...Object.values(LA_MESA_LIVING_FRIEND_SEEDS).flatMap((c) => [c.name, c.line, c.trueMemoryHint]),
  FIRST_ECHO_TURN_SCENE.openingNote.text,
];
