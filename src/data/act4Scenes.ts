/**
 * Act 4 ("Territorio de las Cenizas") Canonical Spanish Scripts & Serializable Runtime Contracts:
 * Kael at the third post, Los tres avisos del primer eco (all 3 true -> believed vs ignored),
 * El Mariscal de Ceniza Goran Leal (alive, 58, deserted 3 armies), Kilómetro Nueve confession,
 * La decisión: Los Nueve (Ciro Vela + all 8 true memories + relieved/enlisted/deceived),
 * Serafín de Ceniza Ada Rivas (`cinder_seraph`, calm 3-phase duel, Phase 3 silence + open-mic breath),
 * Recognize vs Finish, & La última orden (`act4.kael.unheard` + Anhel).
 * Pure static data catalog (imports only types; zero DOM, zero simulation runtime).
 */
import type { StoryFactId } from '../core/narrative/storyFacts';

export type Act4BreathTag = 'R' | 'S' | 'C' | 'none';
export type Act4SpeakerId =
  | 'kael' | 'echo' | 'leal' | 'ciro_vela' | 'watch_soldier' | 'ada' | 'anhel' | 'narrator';

export interface Act4DialogueLine {
  readonly speaker: Act4SpeakerId;
  readonly breath: Act4BreathTag;
  readonly text: string;
  readonly pauseAfterSec?: number;
}

export type Act4EchoWarningId = 'refinery_valve2' | 'marshal_bad_hand' | 'fake_kael_voice';
export type Act4WarningDecision = 'believe' | 'ignore';
export type Act4WatchChoiceId = 'relieved' | 'enlisted' | 'deceived';
export type Act4WatchSoldierId =
  | 'ciro_vela' | 'ines_abarca' | 'dov_salcedo' | 'marta_quiroga'
  | 'pavel_rios' | 'lucio_amaya' | 'noor_castell' | 'julian_pena';

export const ACT4_ECHO_WARNING_IDS: readonly Act4EchoWarningId[] = [
  'refinery_valve2', 'marshal_bad_hand', 'fake_kael_voice',
];

export const LOS_NUEVE_SOLDIER_IDS: readonly Act4WatchSoldierId[] = [
  'ciro_vela', 'ines_abarca', 'dov_salcedo', 'marta_quiroga',
  'pavel_rios', 'lucio_amaya', 'noor_castell', 'julian_pena',
];

/** 1. Kael walks down to the third post. */
export const KAEL_THIRD_POST_ENTRY_LINE: Act4DialogueLine = {
  speaker: 'kael', breath: 'R', text: 'Hasta aquí llegué la última vez.',
};

/** 2. Los tres avisos del primer eco (all 3 true; >=2 believed -> `act4.echo.believed`, <2 -> `act4.echo.ignored`). */
export interface Act4EchoWarningDef {
  readonly id: Act4EchoWarningId;
  readonly isTrue: true;
  readonly warningLine: Act4DialogueLine;
  readonly believedSummary: string;
  readonly ignoredSummary: string;
  readonly believedLine: Act4DialogueLine;
  readonly ignoredLine: Act4DialogueLine;
}

export const ACT4_ECHO_WARNINGS: Readonly<Record<Act4EchoWarningId, Act4EchoWarningDef>> = {
  refinery_valve2: {
    id: 'refinery_valve2', isTrue: true,
    warningLine: { speaker: 'echo', breath: 'C', text: 'La refinería canta en la segunda válvula. No entres por ahí.' },
    believedSummary: 'Rodeas el Coro de la Matriarca.',
    ignoredSummary: 'Entras en mitad de su canto.',
    believedLine: { speaker: 'narrator', breath: 'none', text: 'Rodeas la segunda válvula mientras el canto de la refinería retumba detrás del muro.' },
    ignoredLine: { speaker: 'narrator', breath: 'none', text: 'Cruzas la segunda válvula y entras en mitad del Coro de la Matriarca.' },
  },
  marshal_bad_hand: {
    id: 'marshal_bad_hand', isTrue: true,
    warningLine: { speaker: 'echo', breath: 'C', text: 'El Mariscal no va a disparar primero. Tiene la mano mala.' },
    believedSummary: 'Puedes hablar con él.',
    ignoredSummary: 'Pelea.',
    believedLine: { speaker: 'narrator', breath: 'none', text: 'Bajas el arma al entrar al control. El Mariscal sostiene el fusil con la izquierda y no dispara.' },
    ignoredLine: { speaker: 'narrator', breath: 'none', text: 'Entras apuntando; el Mariscal responde desde el parapeto sin dar tregua.' },
  },
  fake_kael_voice: {
    id: 'fake_kael_voice', isTrue: true,
    warningLine: { speaker: 'echo', breath: 'C', text: 'Esa no es la voz de Kael. Respira igual que yo.' },
    believedSummary: 'Evitas una emboscada de Portavoces.',
    ignoredSummary: 'Pierdes a un soldado de línea.',
    believedLine: { speaker: 'narrator', breath: 'none', text: 'Cortas el canal. La voz sigue un rato, hablándole a otra persona. Volverás a oírla.' },
    ignoredLine: { speaker: 'narrator', breath: 'none', text: 'Dejas el canal abierto. La voz de Kael da la posición del cráter, tranquila, y espera respuesta.' },
  },
};

export const ACT4_ECHO_RADIO_EXPLANATION: Act4DialogueLine = {
  speaker: 'echo', breath: 'C',
  text: 'La radio de las Cenizas está llena de ecos que hablan entre sí. Solo escucho.',
};

export const ACT4_ECHO_BELIEVE_THRESHOLD = 2;

/** 3. El Mariscal de Ceniza: Goran Leal (58, alive, deserted 3 armies, buys filters with toll). */
export const GORAN_LEAL_SCENE = {
  name: 'Goran Leal',
  age: 58,
  isLiving: true,
  desertedArmies: ['Pacto', 'Marea', 'Guardianes'] as readonly string[],
  sparedFactId: 'act4.leal.spared' as StoryFactId,
  parleyOpening: [
    { speaker: 'leal', breath: 'R', text: 'He desertado tres veces y siempre por lo mismo: me pidieron que contara a los muertos por lo que rendían.' },
    { speaker: 'leal', breath: 'R', text: 'Cobro peaje a los que huyen y con eso compro filtros para los que no pueden pagarlo.' },
  ] as readonly Act4DialogueLine[],
  sparedLine: { speaker: 'leal', breath: 'R', text: 'Entonces seguimos en paz. Cuando subas al Trono, los filtros estarán donde hagan falta.' } as Act4DialogueLine,
  fightLine: { speaker: 'leal', breath: 'R', text: 'Otro uniforme más pidiendo cuentas. Con la mano mala todavía me alcanza.' } as Act4DialogueLine,
} as const;

/** 4. Escena: el kilómetro nueve (Kael under the third post, unprompted -> `act4.kael.confessed`). */
export const KM9_CONFESSION_SCENE = {
  factId: 'act4.kael.confessed' as StoryFactId,
  lines: [
    { speaker: 'kael', breath: 'R', text: 'En el Bastión llegamos a las cinco y doce. Salimos a las once.' },
    { speaker: 'kael', breath: 'R', text: 'Son seis horas de camino para cuarenta minutos. Pregunté dos veces.' },
    { speaker: 'kael', breath: 'R', text: 'Rivas quería ir a pie. Le dije que las órdenes eran esperar.' },
    { speaker: 'kael', breath: 'R', text: 'Cuatro años después le dije que volvía al amanecer. Y me creyó. Eso es lo que no... Eso es todo.' },
    { speaker: 'kael', breath: 'R', text: 'Hubo otra cosa. Yo había prohibido la radio. Desde la puerta preguntaron si venía el relevo.' },
    { speaker: 'kael', breath: 'R', text: 'Alguien de mi columna contestó. Dos golpes. Nunca quise saber quién fue.' },
  ] as readonly Act4DialogueLine[],
  sharedFactId: 'act4.kael.shared' as StoryFactId,
  /** Tres says that it was him. Silence writes nothing. */
  sharedLines: [
    { speaker: 'kael', breath: 'R', text: 'Entonces éramos dos en esa llamada.' },
    { speaker: 'kael', breath: 'R', text: 'Usted contestó lo que cualquiera quería oír. El que no llegó a tiempo fui yo.' },
  ] as readonly Act4DialogueLine[],
  silenceLines: [
    { speaker: 'kael', breath: 'R', text: 'Ya. No hace falta que conteste.' },
  ] as readonly Act4DialogueLine[],
} as const;

/** 5. La decisión: Los Nueve (8 formed soldiers + 1 empty spot for Ada Rivas at the depot). */
export interface Act4WatchSoldierDef {
  readonly id: Act4WatchSoldierId;
  readonly name: string;
  readonly trueMemory: string;
}

export const LOS_NUEVE_OPENING: readonly Act4DialogueLine[] = [
  { speaker: 'narrator', breath: 'none', text: 'Ocho soldados formados y un hueco para el sargento, que está en el depósito. Los cascos llevan tres años bajo la lluvia y siguen rectos.' },
  { speaker: 'ciro_vela', breath: 'S', text: '¿Es usted el relevo?' },
];

export const LOS_NUEVE_SOLDIERS: Readonly<Record<Act4WatchSoldierId, Act4WatchSoldierDef>> = {
  ciro_vela: { id: 'ciro_vela', name: 'Ciro Vela', trueMemory: 'Llevabas las cartas de los demás para que no se mojaran.' },
  ines_abarca: { id: 'ines_abarca', name: 'Inés Abarca', trueMemory: 'Le pusiste nombre a la ametralladora: Paciencia.' },
  dov_salcedo: { id: 'dov_salcedo', name: 'Dov Salcedo', trueMemory: 'Dormías de pie y lo negabas.' },
  marta_quiroga: { id: 'marta_quiroga', name: 'Marta Quiroga', trueMemory: 'Contabas los niños que pasaban. Eran doscientos seis.' },
  pavel_rios: { id: 'pavel_rios', name: 'Pavel Ríos', trueMemory: 'Pediste perdón a la vaca.' },
  lucio_amaya: { id: 'lucio_amaya', name: 'Lucio Amaya', trueMemory: 'No sabías nadar en un mundo sin mar, y te daba vergüenza.' },
  noor_castell: { id: 'noor_castell', name: 'Noor Castell', trueMemory: 'Cambiaste tu turno para ver la lluvia.' },
  julian_pena: { id: 'julian_pena', name: 'Julián Peña', trueMemory: 'Era tu primer día.' },
};

export interface Act4WatchOptionDef {
  readonly id: Act4WatchChoiceId;
  readonly factId: StoryFactId;
  readonly label: string;
  readonly summary: string;
  readonly requiresAllEightMemories: boolean;
  readonly armyAtThrone: boolean;
  readonly kaelRefusesEyeContact: boolean;
  readonly anhelLanternUnlit: boolean;
  readonly lines: readonly Act4DialogueLine[];
}

export const ACT4_WATCH_DECISION_OPTIONS: Readonly<Record<Act4WatchChoiceId, Act4WatchOptionDef>> = {
  relieved: {
    id: 'relieved', factId: 'act4.watch.relieved', label: 'Relevarlos uno a uno',
    summary: 'Nueve nombres en el Muro. No estarán al final; Kael se quita el auricular.',
    requiresAllEightMemories: true, armyAtThrone: false, kaelRefusesEyeContact: false, anhelLanternUnlit: true,
    lines: [
      { speaker: 'narrator', breath: 'none', text: 'Pronuncias cada nombre con su recuerdo bajo la lluvia. Ocho cascos descansan en fila.' },
      { speaker: 'anhel', breath: 'R', text: 'Podemos recordar sin verlos.' },
    ],
  },
  enlisted: {
    id: 'enlisted', factId: 'act4.watch.enlisted', label: 'Alistarlos',
    summary: 'Un ejército en el Trono. Kael vuelve a mandarlos y no te mira.',
    requiresAllEightMemories: false, armyAtThrone: true, kaelRefusesEyeContact: true, anhelLanternUnlit: false,
    lines: [
      { speaker: 'watch_soldier', breath: 'S', text: '¿Cuánto falta?' },
      { speaker: 'narrator', breath: 'none', text: 'Kael vuelve a darles formación sin levantar la vista hacia ti.' },
    ],
  },
  deceived: {
    id: 'deceived', factId: 'act4.watch.deceived', label: 'Mentirles',
    summary: 'Paz breve. Siguen montando guardia bajo la lluvia.',
    requiresAllEightMemories: false, armyAtThrone: false, kaelRefusesEyeContact: false, anhelLanternUnlit: false,
    lines: [
      { speaker: 'kael', breath: 'R', text: 'El relevo viene de camino.' },
      { speaker: 'narrator', breath: 'none', text: 'Enderezan los fusiles en silencio y siguen montando guardia.' },
    ],
  },
};

/** 6. Serafín de Ceniza: Ada Rivas (`cinder_seraph`) — calm duel without rage, Phase 3 zero music + Kael breath. */
export const ADA_PHASE1_LINES: readonly string[] = [
  '¿Quién vive?',
  'Más cerca. No lo oigo por la lluvia.',
];

export const ADA_PHASE2_LINES: readonly string[] = [
  'Escuadra en su puesto. Falta usted.',
  'Dijo al amanecer.',
];

export const ADA_PHASE3_QUESTION_LINE = '¿Por qué tardó tanto?';

export const ADA_RECOGNIZE_EXCHANGE: readonly Act4DialogueLine[] = [
  { speaker: 'kael', breath: 'R', text: 'Porque salieron por la otra carretera, sargento.', pauseAfterSec: 1.4 },
  { speaker: 'kael', breath: 'R', text: 'Mil ciento cuarenta. Usted los iluminó.', pauseAfterSec: 1.4 },
  { speaker: 'ada', breath: 'S', text: '¿Todos?', pauseAfterSec: 1.1 },
  { speaker: 'kael', breath: 'R', text: 'Conté todos.', pauseAfterSec: 1.2 },
  { speaker: 'ada', breath: 'S', text: 'Entonces no tardó tanto.', pauseAfterSec: 1.5 },
];

export const ADA_FINISH_LINE: Act4DialogueLine = {
  speaker: 'ada', breath: 'S', text: 'Ya viene. Lo oigo. Ya viene.', pauseAfterSec: 1.8,
};

export const ADA_FINISH_SILENCE_NOTE: Act4DialogueLine = {
  speaker: 'narrator', breath: 'none', text: 'Kael no vuelve a hablar en lo que queda de acto.',
};

/** 7. La última orden (`act4.kael.unheard`, requires both `act4.watch.relieved` and `act4.ada.rested`). */
export const LA_ULTIMA_ORDEN_SCENE = {
  factId: 'act4.kael.unheard' as StoryFactId,
  lines: [
    { speaker: 'narrator', breath: 'none', text: 'Kael se quita el auricular y lo deja sobre el poste.' },
    { speaker: 'kael', breath: 'R', text: 'Se acabó. Pueden descansar.', pauseAfterSec: 1.6 },
    { speaker: 'narrator', breath: 'none', text: 'Nadie responde. La lluvia sigue; ya no suena sobre cascos.' },
    { speaker: 'anhel', breath: 'R', text: 'Podemos recordar sin verlos.' },
  ] as readonly Act4DialogueLine[],
  fallbackPlayerCarvesLine: {
    speaker: 'narrator', breath: 'none',
    text: 'Kael no puede dar la orden. Grabas los nueve nombres sobre el poste bajo la lluvia.',
  } as Act4DialogueLine,
} as const;

export const ADA_NARRATIVE_RULES = {
  phase3BreathWaitSec: 1.85,
  thresholdGraceSec: 0.55,
  recognizeHoldSec: 1.5,
  recognizeRangePx: 140,
} as const;

export interface Act4StoryRuntimeState {
  kaelReachedThirdPost: boolean;
  warningDecisions: Partial<Record<Act4EchoWarningId, Act4WarningDecision>>;
  echoExplainedRadio: boolean;
  echoVerdictFact: 'act4.echo.believed' | 'act4.echo.ignored' | null;
  bypassesChoir: boolean;
  unlocksLealParley: boolean;
  avoidsPortavocesAmbush: boolean;
  lostLineSoldier: boolean;
  lealOutcome: 'spared' | 'fought' | null;
  lealFiltersForAct5: boolean;
  kaelConfessedKm9: boolean;
  /** Whether he waits to know who answered that night. */
  km9CallOpen: boolean;
  watchEncounterStarted: boolean;
  collectedMemories: Act4WatchSoldierId[];
  watchDecision: Act4WatchChoiceId | null;
  anhelLanternUnlit: boolean;
  laUltimaOrdenTriggered: boolean;
  playerCarvedNineNames: boolean;
  kaelSilentRemainderOfAct: boolean;
  emittedLines: Act4DialogueLine[];
}

export interface AdaVoiceCue {
  readonly speaker: 'ada' | 'kael' | 'anhel';
  readonly breath: 'R' | 'S';
  readonly text: string;
  readonly phase: 1 | 2 | 3 | 'kael_breath' | 'ending' | 'last_order';
  readonly pauseSec?: number;
}

export interface AdaDefeatThresholdState {
  bossId: number;
  canRecognize: boolean;
  graceRemainingSec: number;
  recognizeHoldSec: number;
  recognizeRequiredSec: number;
  heldThisTick: boolean;
  anchorX: number;
  anchorY: number;
}

export interface AdaActiveExchangeState {
  ending: 'rested' | 'finished';
  beatIndex: number;
  beatTimerSec: number;
  completed: boolean;
}

export interface AdaNarrativeState {
  bossId: number;
  entryLineSpoken: boolean;
  phaseCueIndex: Record<1 | 2 | 3, number>;
  phase3SilenceActive: boolean;
  phase3CycleState: 'inactive' | 'waiting_breath' | 'attack_ready' | 'question_pending';
  phase3BreathWaitSec: number;
  phase3QuestionCycles: number;
  defeatThreshold: AdaDefeatThresholdState | null;
  climaxOutcome: 'rested' | 'finished' | null;
  activeExchange: AdaActiveExchangeState | null;
  laUltimaOrdenTriggered: boolean;
  kaelSilentRemainderOfAct: boolean;
  emittedCues: AdaVoiceCue[];
  lastCue: AdaVoiceCue | null;
  lastCueTimerSec: number;
}

/** Flat lists for `src/data/canonText.test.ts` mechanical validation. */
export const ADA_BOSS_SPOKEN_LINES: readonly string[] = [
  ...ADA_PHASE1_LINES,
  ...ADA_PHASE2_LINES,
  ADA_PHASE3_QUESTION_LINE,
  ...ADA_RECOGNIZE_EXCHANGE.filter((l) => l.speaker === 'ada').map((l) => l.text),
  ADA_FINISH_LINE.text,
];

const spokenOnly = (lines: readonly Act4DialogueLine[]): string[] =>
  lines.filter((l) => l.speaker !== 'narrator').map((l) => l.text);
const narratorOnly = (lines: readonly Act4DialogueLine[]): string[] =>
  lines.filter((l) => l.speaker === 'narrator').map((l) => l.text);

export const ACT4_SCENES_SPOKEN_LINES: readonly string[] = [
  KAEL_THIRD_POST_ENTRY_LINE.text,
  ...Object.values(ACT4_ECHO_WARNINGS).map((w) => w.warningLine.text),
  ACT4_ECHO_RADIO_EXPLANATION.text,
  ...spokenOnly(GORAN_LEAL_SCENE.parleyOpening),
  GORAN_LEAL_SCENE.sparedLine.text,
  GORAN_LEAL_SCENE.fightLine.text,
  ...spokenOnly(KM9_CONFESSION_SCENE.lines),
  ...spokenOnly(KM9_CONFESSION_SCENE.sharedLines),
  ...spokenOnly(KM9_CONFESSION_SCENE.silenceLines),
  ...spokenOnly(LOS_NUEVE_OPENING),
  ...Object.values(LOS_NUEVE_SOLDIERS).map((s) => s.trueMemory),
  ...Object.values(ACT4_WATCH_DECISION_OPTIONS).flatMap((o) => spokenOnly(o.lines)),
  ...spokenOnly(ADA_RECOGNIZE_EXCHANGE),
  ...spokenOnly(LA_ULTIMA_ORDEN_SCENE.lines),
  ...ADA_BOSS_SPOKEN_LINES,
];

export const ACT4_SCENES_ALL_TEXTS: readonly string[] = [
  ...ACT4_SCENES_SPOKEN_LINES,
  ...Object.values(ACT4_ECHO_WARNINGS).flatMap((w) => [
    w.believedSummary, w.ignoredSummary, w.believedLine.text, w.ignoredLine.text,
  ]),
  ...narratorOnly(LOS_NUEVE_OPENING),
  ...Object.values(LOS_NUEVE_SOLDIERS).map((s) => s.name),
  ...Object.values(ACT4_WATCH_DECISION_OPTIONS).flatMap((o) => [o.label, o.summary, ...narratorOnly(o.lines)]),
  ADA_FINISH_SILENCE_NOTE.text,
  ...narratorOnly(LA_ULTIMA_ORDEN_SCENE.lines),
  LA_ULTIMA_ORDEN_SCENE.fallbackPlayerCarvesLine.text,
];
