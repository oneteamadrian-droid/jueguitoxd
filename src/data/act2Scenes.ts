/**
 * Act 2 ("Crisol Profano") Canonical Spanish Scripts & Serializable Runtime Contracts:
 * Nadir, Korvus confession, Galería Nueve Choir (19 sappers / Rian Aldana), First Echo Act 2,
 * La decisión: El fuego (3 options + Olmedo's 3 brine-well papers), & Berta Olmedo (`sigil_oracle`).
 * Pure static data catalog (imports only types; zero DOM, zero simulation runtime).
 */
import type { StoryFactId } from '../core/narrative/storyFacts';
import type { WeaponId } from '../core/types';

export type Act2BreathTag = 'R' | 'S' | 'C' | 'none';
export type Act2SpeakerId =
  | 'nadir' | 'korvus' | 'coro' | 'teo' | 'mara' | 'echo' | 'orin' | 'olmedo' | 'farewell_voice' | 'narrator';

export interface Act2DialogueLine {
  readonly speaker: Act2SpeakerId;
  readonly breath: Act2BreathTag;
  readonly text: string;
  readonly pauseAfterSec?: number;
}

export type Act2FireChoiceId = 'burning' | 'doused' | 'rekindled';
export type Act2GalleryNineVariant = 'teo_alive' | 'teo_echo' | 'mara_paper';
export type OlmedoPaperId = 'paper_1' | 'paper_2' | 'paper_3';
export type Act2JokePartId = 'joke_a' | 'joke_b' | 'joke_c';
export type OlmedoDodgeDirection = 'left' | 'right' | 'towards' | 'away';

export const OLMEDO_PAPER_IDS: readonly OlmedoPaperId[] = ['paper_1', 'paper_2', 'paper_3'];
export const ACT2_JOKE_PART_IDS: readonly Act2JokePartId[] = ['joke_a', 'joke_b', 'joke_c'];

/** 1. Nadir recruitment on the low catwalk. */
export const NADIR_RECRUITMENT_SCENE = {
  factId: 'act2.nadir.joined' as StoryFactId,
  coverLine: { speaker: 'nadir', breath: 'R', text: 'Fallo una de cada nueve. Llevo ocho.' } as Act2DialogueLine,
  joinLine: { speaker: 'nadir', breath: 'R', text: 'No subo a torres. Todo lo demás, sí.' } as Act2DialogueLine,
  liaRestedLine: { speaker: 'nadir', breath: 'R', text: '¿Qué le dijiste a Lía? ...Ya. Voy contigo.' } as Act2DialogueLine,
  liaFinishedLine: { speaker: 'nadir', breath: 'R', text: 'Ya. No hace falta hablar de la torre.' } as Act2DialogueLine,
} as const;

/** 2. Korvus weapon-voice confession at the open crucible hatch. */
export const KORVUS_CONFESSION_SCENE = {
  promptTimeoutSec: 8.0,
  opening: [
    { speaker: 'korvus', breath: 'R', text: 'Mi maestro decía que el fuego cantaba si le ponías buena escoria.' },
    { speaker: 'narrator', breath: 'none', text: 'Abre la compuerta del crisol. El rumor sube. Una voz pide que cierren la ventana.' },
    { speaker: 'korvus', breath: 'R', text: 'Tu arma lleva a tres. Si quieres te digo sus voces. Los nombres no los sé.' },
  ] as readonly Act2DialogueLine[],
  twoTapYesLine: {
    speaker: 'korvus', breath: 'R',
    text: 'Una tose. Otra cuenta en voz baja. La tercera es la que hace que no se rompa.',
  } as Act2DialogueLine,
  silenceNoLine: { speaker: 'korvus', breath: 'R', text: 'Ya. Yo tampoco quería saberlo.' } as Act2DialogueLine,
  weaponMemoryPrefix: {
    speaker: 'korvus', breath: 'R',
    text: 'El metal también guarda el sitio donde lo usaste. No hace falta que me lo jures.',
  } as Act2DialogueLine,
  weaponMemoryEmptyLine: {
    speaker: 'korvus', breath: 'R',
    text: 'Esta pieza todavía tiene el filo limpio. Aún no ha visto bastante.',
  } as Act2DialogueLine,
} as const;

/** 3. Galería Nueve Choir (19 sappers holding belts) + 3 joke parts + 3 delivery variants. */
export const ACT2_JOKE_PARTS: Readonly<Record<Act2JokePartId, string>> = {
  joke_a: 'En la barra, a navaja: «pide dos vasos».',
  joke_b: 'Lista de Rian: 1. pan. 2. mecha. 3. decirle a Teo que no se empieza por la puerta.',
  joke_c: 'Escrito por dentro del casco: «¿Qué puerta?»',
};

export const GALLERY_NINE_CHOIR_SCENE = {
  sapperCount: 19,
  choirOpening: { speaker: 'coro', breath: 'S', text: 'Uno detrás de otro. Nadie se suelta.' } as Act2DialogueLine,
  teoCall: { speaker: 'teo', breath: 'R', text: 'Rian. Rian, soy yo.' } as Act2DialogueLine,
  choirHold: { speaker: 'coro', breath: 'S', text: 'Nadie se suelta.' } as Act2DialogueLine,
  fullJokeLines: [
    'Entra un zapador en una taberna y pide dos vasos.',
    '—¿Esperas a alguien? —A mi hermano. Viene detrás.',
    '—Pues que pase, la puerta está abierta. —¿Qué puerta?',
  ] as readonly string[],
  maraBadReadingIntro: {
    speaker: 'mara', breath: 'R',
    text: 'Lo apuntó en un papel arrugado. Espera... entra un zapador y pide dos vasos. ¿Qué puerta?',
  } as Act2DialogueLine,
  singleLaughBeat: {
    speaker: 'narrator', breath: 'none',
    text: 'Hay un silencio. Luego, una risa entre diecinueve. La fila se suelta de una en una; la última mano es la de Rian.',
  } as Act2DialogueLine,
  maraRecognition: { speaker: 'mara', breath: 'R', text: 'Rian Aldana. La manta era de los dos.' } as Act2DialogueLine,
  finishLine: { speaker: 'coro', breath: 'S', text: 'Uno detrás de otro. Nadie se suelta.' } as Act2DialogueLine,
} as const;

/** 4. First Echo Act 2 pre-boss encounter (`act2.echo.fed` at 2 answers). */
export const FIRST_ECHO_ACT2_SCENE = {
  repliesRequiredForFed: 2,
  fixedPreBossLine: { speaker: 'echo', breath: 'S', text: 'Caíste en el puente. Yo también estaba.' } as Act2DialogueLine,
  habitProbeLine: { speaker: 'echo', breath: 'S', text: '¿Por qué lo haces siempre por la izquierda?' } as Act2DialogueLine,
  firstReplyAck: { speaker: 'echo', breath: 'S', text: 'Dos golpes. Todavía los das igual.' } as Act2DialogueLine,
  secondReplyFedLine: { speaker: 'echo', breath: 'S', text: 'Ya me acuerdo de cómo suena tu garganta.' } as Act2DialogueLine,
} as const;

/** 5. Olmedo's 3 brine-well papers, Yield Table, and La decisión: El fuego. */
export const OLMEDO_BRINE_WELL_PAPERS: Readonly<Record<OlmedoPaperId, string>> = {
  paper_1: 'Segundo informe, hoja uno: pozo de salmuera a novecientos metros. Calor sin runa.',
  paper_2: 'Segundo informe, hoja dos: rinde un catorce por ciento menos. Tardaría seis años.',
  paper_3: 'Segundo informe, hoja tres: sé que es mucho pedir. Por eso lo pido hoy.',
};

export const ACT2_YIELD_TABLE_TEXT =
  'Tabla de rendimiento previsto. Bastión: trescientos treinta y uno, cuatro décimas de kilómetro, rendimiento muy alto.';

export interface Act2FireOptionDef {
  readonly id: Act2FireChoiceId;
  readonly factId: StoryFactId;
  readonly label: string;
  readonly summary: string;
  readonly korvusLine: Act2DialogueLine;
  readonly opensLastGuardEnding: boolean;
  readonly darkAmarraStreets: number;
  readonly strongerWhisperingWeapons: boolean;
}

export const ACT2_FIRE_DECISION_OPTIONS: Readonly<Record<Act2FireChoiceId, Act2FireOptionDef>> = {
  burning: {
    id: 'burning',
    factId: 'act2.forge.burning',
    label: 'Mantenerlo',
    summary: 'El horno sigue ardiendo. Armas más fuertes; las voces no salen del crisol.',
    korvusLine: { speaker: 'korvus', breath: 'R', text: 'Está bien templado. No preguntes con qué.' },
    opensLastGuardEnding: false,
    darkAmarraStreets: 0,
    strongerWhisperingWeapons: true,
  },
  doused: {
    id: 'doused',
    factId: 'act2.forge.doused',
    label: 'Apagarlo',
    summary: 'Amarra raciona la luz y tres calles quedan a oscuras. Korvus trabaja en frío, sin susurros.',
    korvusLine: { speaker: 'korvus', breath: 'R', text: 'En frío tarda el triple y sale feo. Es lo mejor que he hecho.' },
    opensLastGuardEnding: false,
    darkAmarraStreets: 3,
    strongerWhisperingWeapons: false,
  },
  rekindled: {
    id: 'rekindled',
    factId: 'act2.forge.rekindled',
    label: 'Cambiar la fuente',
    summary: 'El pozo de salmuera sustituye las runas sin apagar la forja. Abre La Última Guardia.',
    korvusLine: { speaker: 'korvus', breath: 'R', text: 'Un catorce por ciento menos de calor. Ni una voz dentro.' },
    opensLastGuardEnding: true,
    darkAmarraStreets: 0,
    strongerWhisperingWeapons: false,
  },
};

/** 6. Berta Olmedo (`sigil_oracle`) calm low lines, Recognize vs Finish & 60s radio farewell chorus. */
export const OLMEDO_PHASE1_ENTRY_LINE = 'Ya sé por dónde vas a esquivar. Perdona.';

export const OLMEDO_PHASE1_HABIT_LINES: Readonly<Record<OlmedoDodgeDirection, string>> = {
  left: 'Izquierda. Siempre izquierda.',
  right: 'Derecha. Siempre derecha.',
  towards: 'Cierras distancia antes de mirar el suelo.',
  away: 'Retrocedes siempre el mismo paso.',
};

export const OLMEDO_PHASE2_LINES: readonly string[] = [
  'Once páginas. En la nueve lo digo claro.',
  'Siete a cuatro. Conté dos veces.',
];

export const OLMEDO_PHASE3_LINES: readonly string[] = [
  'Lo sabía. Lo sabía y me fui a cenar.',
  'Había pescado.',
];

export const OLMEDO_HABIT_BROKEN_LINES: readonly string[] = [
  'Eso no estaba en la medida.',
  'Cambias el paso. Bien.',
];

export const OLMEDO_RECOGNIZE_EXCHANGE: readonly Act2DialogueLine[] = [
  { speaker: 'orin', breath: 'R', text: 'Ingeniera, tengo aquí su segundo informe. El del pozo.', pauseAfterSec: 1.6 },
  { speaker: 'olmedo', breath: 'S', text: '¿Cuánto tardaron en leerlo?', pauseAfterSec: 1.2 },
  { speaker: 'orin', breath: 'R', text: 'Veintinueve años.', pauseAfterSec: 1.2 },
  { speaker: 'olmedo', breath: 'S', text: 'Entonces no estaba mal hecho.', pauseAfterSec: 1.4 },
];

export const OLMEDO_FINISH_LINE: Act2DialogueLine = {
  speaker: 'olmedo', breath: 'S', text: 'No importa. Ya sabía cómo acababa.', pauseAfterSec: 1.4,
};

export interface OlmedoRadioFarewellLine {
  readonly id: string;
  readonly text: string;
  readonly addressedToPlayer: false;
}

export const OLMEDO_RADIO_FAREWELL_CHORUS: readonly OlmedoRadioFarewellLine[] = [
  { id: 'fw_coat', text: 'Dile a Marcos que el abrigo quedó en el baúl.', addressedToPlayer: false },
  { id: 'fw_window', text: 'No cierres la ventana, que huele a sal.', addressedToPlayer: false },
  { id: 'fw_bridge', text: 'Llegué al puente, mamá. Ya no hace frío.', addressedToPlayer: false },
  { id: 'fw_key', text: 'La llave del taller está debajo del yunque.', addressedToPlayer: false },
  { id: 'fw_shift', text: 'Duerme, pequeña. Ya pasó el turno.', addressedToPlayer: false },
  { id: 'fw_breakfast', text: 'Perdona por salir sin desayunar.', addressedToPlayer: false },
  { id: 'fw_lamp', text: 'Apaga la lámpara de la cocina. Ya es de día.', addressedToPlayer: false },
  { id: 'fw_chair', text: 'Te dejo la silla buena, hermano.', addressedToPlayer: false },
];

export const OLMEDO_NARRATIVE_RULES = {
  habitWindowSize: 6,
  predictionLeadPx: 128,
  predictionWindowSec: 2.2,
  habitBrokenPunishSec: 2.2,
  habitBrokenCooldownSec: 3.4,
  predictiveRuneRadiusPx: 62,
  predictiveRuneDurationSec: 1.05,
  recognizeRangePx: 140,
  recognizeHoldSec: 1.5,
  thresholdGraceSec: 0.5,
  radioFarewellDurationSec: 60.0,
  radioFarewellIntervalSec: 7.5,
} as const;

export interface Act2StoryRuntimeState {
  nadirRecruited: boolean;
  korvusPromptActive: boolean;
  korvusPromptTimerSec: number;
  korvusOutcome: 'two_tap_yes' | 'silence_no' | null;
  korvusWeaponId: WeaponId | null;
  jokePartsFound: Act2JokePartId[];
  galleryNineOutcome: 'rested' | 'finished' | null;
  galleryNineVariant: Act2GalleryNineVariant | null;
  olmedoPapersFound: OlmedoPaperId[];
  yieldTableFound: boolean;
  weaponUpgradedInAct2: boolean;
  brineWellDefended: boolean;
  fireDecision: Act2FireChoiceId | null;
  firstEchoLineSpoken: boolean;
  echoRepliesInAct2: number;
  emittedLines: Act2DialogueLine[];
}

export interface OlmedoVoiceCue {
  readonly speaker: 'olmedo' | 'orin' | 'farewell_voice';
  readonly breath: 'R' | 'S';
  readonly text: string;
  readonly phase: 1 | 2 | 3 | 'habit_broken' | 'ending' | 'farewell';
  readonly pauseSec?: number;
}

export interface OlmedoDefeatThresholdState {
  bossId: number;
  canRecognize: boolean;
  graceRemainingSec: number;
  recognizeHoldSec: number;
  recognizeRequiredSec: number;
  heldThisTick: boolean;
  anchorX: number;
  anchorY: number;
}

export interface OlmedoActiveExchangeState {
  ending: 'rested' | 'finished';
  beatIndex: number;
  beatTimerSec: number;
  completed: boolean;
}

export interface OlmedoNarrativeState {
  bossId: number;
  entryLineSpoken: boolean;
  phaseCueIndex: Record<1 | 2 | 3, number>;
  recentDodges: OlmedoDodgeDirection[];
  seededHabitDirection: OlmedoDodgeDirection | null;
  predictedDirection: OlmedoDodgeDirection | null;
  predictionActiveSec: number;
  lastPredictedX: number;
  lastPredictedY: number;
  habitBrokenCount: number;
  habitBrokenCooldownSec: number;
  punishWindowSec: number;
  lastPlayerDashTimer: number;
  lateralSampleAccumSec: number;
  defeatThreshold: OlmedoDefeatThresholdState | null;
  climaxOutcome: 'rested' | 'finished' | null;
  activeExchange: OlmedoActiveExchangeState | null;
  radioFarewellRemainingSec: number;
  radioFarewellNextBeatSec: number;
  radioFarewellIndex: number;
  emittedCues: OlmedoVoiceCue[];
  lastCue: OlmedoVoiceCue | null;
  lastCueTimerSec: number;
}

/** Flat lists for `src/data/canonText.test.ts` mechanical validation. */
export const OLMEDO_BOSS_SPOKEN_LINES: readonly string[] = [
  OLMEDO_PHASE1_ENTRY_LINE,
  ...Object.values(OLMEDO_PHASE1_HABIT_LINES),
  ...OLMEDO_PHASE2_LINES,
  ...OLMEDO_PHASE3_LINES,
  ...OLMEDO_HABIT_BROKEN_LINES,
  ...OLMEDO_RECOGNIZE_EXCHANGE.filter((b) => b.speaker === 'olmedo').map((b) => b.text),
  OLMEDO_FINISH_LINE.text,
];

export const ACT2_SCENES_SPOKEN_LINES: readonly string[] = [
  NADIR_RECRUITMENT_SCENE.coverLine.text,
  NADIR_RECRUITMENT_SCENE.joinLine.text,
  NADIR_RECRUITMENT_SCENE.liaRestedLine.text,
  NADIR_RECRUITMENT_SCENE.liaFinishedLine.text,
  ...KORVUS_CONFESSION_SCENE.opening.filter((b) => b.speaker !== 'narrator').map((b) => b.text),
  KORVUS_CONFESSION_SCENE.twoTapYesLine.text,
  KORVUS_CONFESSION_SCENE.silenceNoLine.text,
  KORVUS_CONFESSION_SCENE.weaponMemoryPrefix.text,
  KORVUS_CONFESSION_SCENE.weaponMemoryEmptyLine.text,
  GALLERY_NINE_CHOIR_SCENE.choirOpening.text,
  GALLERY_NINE_CHOIR_SCENE.teoCall.text,
  GALLERY_NINE_CHOIR_SCENE.choirHold.text,
  ...GALLERY_NINE_CHOIR_SCENE.fullJokeLines,
  GALLERY_NINE_CHOIR_SCENE.maraBadReadingIntro.text,
  GALLERY_NINE_CHOIR_SCENE.maraRecognition.text,
  GALLERY_NINE_CHOIR_SCENE.finishLine.text,
  FIRST_ECHO_ACT2_SCENE.fixedPreBossLine.text,
  FIRST_ECHO_ACT2_SCENE.habitProbeLine.text,
  FIRST_ECHO_ACT2_SCENE.firstReplyAck.text,
  FIRST_ECHO_ACT2_SCENE.secondReplyFedLine.text,
  ...Object.values(ACT2_FIRE_DECISION_OPTIONS).map((o) => o.korvusLine.text),
  ...OLMEDO_RECOGNIZE_EXCHANGE.map((b) => b.text),
  ...OLMEDO_RADIO_FAREWELL_CHORUS.map((l) => l.text),
  ...OLMEDO_BOSS_SPOKEN_LINES,
];

export const ACT2_SCENES_ALL_TEXTS: readonly string[] = [
  ...ACT2_SCENES_SPOKEN_LINES,
  ...KORVUS_CONFESSION_SCENE.opening.filter((b) => b.speaker === 'narrator').map((b) => b.text),
  ...Object.values(ACT2_JOKE_PARTS),
  GALLERY_NINE_CHOIR_SCENE.singleLaughBeat.text,
  ...Object.values(OLMEDO_BRINE_WELL_PAPERS),
  ACT2_YIELD_TABLE_TEXT,
  ...Object.values(ACT2_FIRE_DECISION_OPTIONS).flatMap((o) => [o.label, o.summary]),
];
