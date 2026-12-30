/**
 * Act 3 ("Ciudadela del Velo") Canonical Spanish Scripts & Serializable Runtime Contracts:
 * Rehearsed conversation, Wrong-Memory room (inverts Act 1 Compuerta), Anhel recruitment,
 * Mara's confession (Julio Ferrán / 9 minutes / Levantado origin), First Echo Mirror
 * (silhouette beside you, stops lying), Seren & Vex list, Veyra parley, La decisión: Nera,
 * & Reactive Soberano de Vidrio (`glass_sovereign`, the only boss with nobody inside).
 * Pure static data catalog (imports only types; zero DOM, zero simulation runtime).
 */
import type { StoryFactId } from '../core/narrative/storyFacts';
import type { WeaponId } from '../core/types';

export type Act3BreathTag = 'R' | 'R_largo' | 'S' | 'C' | 'none';
export type Act3SpeakerId =
  | 'kael' | 'orin' | 'anhel' | 'echo' | 'mara' | 'seren' | 'vex' | 'veyra' | 'nera' | 'ally' | 'sovereign' | 'narrator';

export interface Act3DialogueLine {
  readonly speaker: Act3SpeakerId;
  readonly breath: Act3BreathTag;
  readonly text: string;
  readonly pauseAfterSec?: number;
}

export type Act3NeraChoiceId = 'delivered' | 'rested' | 'severed';
export type Act3ListCopyId = 'seren' | 'vex';
export type Act3WrongMemoryKind = 'inverted_sacrificed' | 'inverted_preserved' | 'inverted_batteries' | 'inverted_default';
export type SovereignDirection = 'left' | 'right' | 'towards' | 'away';

export const ACT3_LIST_COPY_IDS: readonly Act3ListCopyId[] = ['seren', 'vex'];

/** 1. La conversación adelantada (rehearsal «primero» vs live 3 rooms later «antes»). */
export const REHEARSED_CONVERSATION_SCENE = {
  rehearsalKeyword: 'primero',
  liveKeyword: 'antes',
  rehearsal: [
    { speaker: 'kael', breath: 'C', text: 'No la lleve. Hable con Orin primero.' },
    { speaker: 'orin', breath: 'C', text: 'No le has preguntado a ella.' },
    { speaker: 'narrator', breath: 'none', text: 'Silencio. Dos golpes de micrófono que no has dado.' },
  ] as readonly Act3DialogueLine[],
  live: [
    { speaker: 'kael', breath: 'R', text: 'No la lleve. Hable antes con Orin.' },
    { speaker: 'orin', breath: 'R', text: 'No le has preguntado a ella.' },
    { speaker: 'narrator', breath: 'none', text: 'Una palabra distinta. Fue un ensayo, no una profecía.' },
  ] as readonly Act3DialogueLine[],
} as const;

/** 2. Salas que te recuerdan mal (inverts Act 1 Compuerta decision). */
export const WRONG_MEMORY_ROOM_LINES: Readonly<Record<Act3WrongMemoryKind, readonly Act3DialogueLine[]>> = {
  inverted_sacrificed: [
    { speaker: 'narrator', breath: 'none', text: 'El muro del Bastión aparece sellado antes de tiempo. La sala recuerda el cierre que nunca diste.' },
    { speaker: 'ally', breath: 'C', text: 'Gracias por cerrar la compuerta a tiempo. Si aguantas un minuto más, no sale nadie.' },
  ],
  inverted_preserved: [
    { speaker: 'narrator', breath: 'none', text: 'La compuerta del Bastión aparece abierta de par en par. La sala recuerda un rescate que no ocurrió.' },
    { speaker: 'ally', breath: 'C', text: 'Gracias por aguantar la compuerta. Salimos todos sin dejar a nadie detrás.' },
  ],
  inverted_batteries: [
    { speaker: 'narrator', breath: 'none', text: 'Las baterías del muro siguen encendidas e intactas. La sala borró el apagón.' },
    { speaker: 'ally', breath: 'C', text: 'Gracias por no tocar las baterías. El fuego automático nos cubrió hasta la puerta.' },
  ],
  inverted_default: [
    { speaker: 'narrator', breath: 'none', text: 'La sala reconstruye una compuerta que recuerda al revés.' },
    { speaker: 'ally', breath: 'C', text: 'Gracias por volver atrás a abrirnos. Nadie se quedó fuera.' },
  ],
};

/** 3. Hermano Anhel recruitment (lantern + talking to an echo about hats -> `act3.anhel.joined`). */
export const ANHEL_RECRUITMENT_SCENE = {
  factId: 'act3.anhel.joined' as StoryFactId,
  opening: [
    { speaker: 'narrator', breath: 'none', text: 'Un hombre de abrigo largo, sentado con un farol de aceite, conversa con un eco sobre sombreros.' },
    { speaker: 'anhel', breath: 'R', text: 'Los de ala ancha quitan la lluvia, pero no dejan oír. Yo prefiero pasar frío.' },
    { speaker: 'echo', breath: 'S', text: 'El mío era gris. De fieltro.' },
    { speaker: 'anhel', breath: 'R', text: 'Buenas noches. O días. Aquí abajo soy optimista con las dos cosas.' },
    { speaker: 'anhel', breath: 'R', text: 'El farol no espanta nada. Solo hace que se vean la cara.' },
  ] as readonly Act3DialogueLine[],
  joinLine: {
    speaker: 'anhel', breath: 'R',
    text: 'Doscientos once, Irune Sáez. Doscientos doce... Doscientos trece, Oto Lamas. Voy contigo.',
  } as Act3DialogueLine,
} as const;

/** 4. Mara's Confession: Julio Ferrán (9 minutes), Tres succeeded, Rift repeats it wrong on corpses. */
export const MARA_CONFESSION_SCENE = {
  factId: 'act3.mara.confessed' as StoryFactId,
  julioSurvivalMinutes: 9,
  lines: [
    { speaker: 'mara', breath: 'R', text: 'Se llamaba Julio Ferrán. Duró nueve minutos. Lo sabía cuando lo hice contigo.' },
    { speaker: 'mara', breath: 'R', text: 'En el último minuto habló con la voz de otra persona. Le prometí no volver a hacerlo.' },
    { speaker: 'mara', breath: 'R', text: 'Contigo funcionó. La Grieta grabó la operación entera en mi mesa.' },
    { speaker: 'mara', breath: 'R', text: 'No hay contagio. La Grieta repite lo que hice contigo sobre cada cadáver cercano, y lo repite mal.' },
  ] as readonly Act3DialogueLine[],
} as const;

/** 5. First Echo Mirror (silhouette beside you, not facing you; first time it stops lying). */
export const FIRST_ECHO_MIRROR_SCENE = {
  factId: 'act3.echo.revealed' as StoryFactId,
  promptTimeoutSec: 9.0,
  firstRoomFedLine: {
    speaker: 'echo', breath: 'C',
    text: 'Tus pasos llegan medio segundo antes. Ya hablo con tu voz desde la primera sala.',
  } as Act3DialogueLine,
  opening: [
    { speaker: 'narrator', breath: 'none', text: 'Un espejo sin reflejo. Tu silueta aparece a tu lado, no enfrente.' },
    { speaker: 'echo', breath: 'C', text: 'Tú despertaste. Yo no.' },
    { speaker: 'echo', breath: 'C', text: 'Me acuerdo del muro. De la mano que solté para empujar a aquella persona. ¿Tú también?' },
  ] as readonly Act3DialogueLine[],
  answeredLine: { speaker: 'echo', breath: 'C', text: 'Bien. Entonces fue verdad.' } as Act3DialogueLine,
  silenceLine: {
    speaker: 'echo', breath: 'C',
    text: 'Claro. Mara te dijo que no contestaras. A mí también me lo dijo.',
  } as Act3DialogueLine,
  closingLine: { speaker: 'echo', breath: 'C', text: 'Dije cuatro. Nadie me contó.' } as Act3DialogueLine,
} as const;

/** 6. La lista: two copies, two handwritings (Seren & Vex) -> `act3.seren.told` / `act3.seren.shielded`. */
export const ACT3_LIST_COPIES: Readonly<Record<Act3ListCopyId, string>> = {
  seren: 'Copia de trabajo, letra de Seren: lista de la Tregua de los Nombres, anotada para avisar a las familias.',
  vex: 'Doble fondo del Tablón, letra de Vex: la misma lista, copiada a los veintidós años para identificar cuerpos.',
};

export const SEREN_VEX_LIST_SCENE = {
  vexPromptLine: { speaker: 'vex', breath: 'R', text: 'Copié una lista con muy buena letra. Decide tú quién debe saberlo.' } as Act3DialogueLine,
  toldFactId: 'act3.seren.told' as StoryFactId,
  shieldedFactId: 'act3.seren.shielded' as StoryFactId,
  toldLine: { speaker: 'seren', breath: 'R', text: 'Eran nombres para enterrar. Hicieron un mapa. Hoy no abro el archivo.' } as Act3DialogueLine,
  shieldedLine: { speaker: 'vex', breath: 'R', text: 'Se queda en el doble fondo. Algún día dará con la copia sin ayuda.' } as Act3DialogueLine,
} as const;

/** 7. Veyra parley in the Claustro del Silencio (`act3.veyra.parley`). */
export const VEYRA_PARLEY_SCENE = {
  factId: 'act3.veyra.parley' as StoryFactId,
  opening: [
    { speaker: 'veyra', breath: 'R_largo', text: 'Avisé dos veces antes de cruzar el Claustro. Hoy no busco combate.' },
    { speaker: 'veyra', breath: 'R_largo', text: 'Busco un nombre sahri perdido en el archivo. Si ya dejaste descansar a alguien, seguimos cada cual por su lado.' },
  ] as readonly Act3DialogueLine[],
  parleyGrantedLine: { speaker: 'veyra', breath: 'R_largo', text: 'Te vi reconocer a uno. Hoy no te disparo. Mañana ya veremos.' } as Act3DialogueLine,
  parleyDeniedLine: { speaker: 'veyra', breath: 'R_largo', text: 'Todavía no has dejado descansar a nadie. Baja el arma y pasa rápido.' } as Act3DialogueLine,
} as const;

/** 8. La decisión: Nera in the Cúpula del Velo. */
export const NERA_ENCOUNTER_OPENING: readonly Act3DialogueLine[] = [
  { speaker: 'nera', breath: 'S', text: '¿Vienes a medir? Ya está medida.' },
  { speaker: 'orin', breath: 'R', text: 'Nera. Soy yo.' },
  { speaker: 'nera', breath: 'S', text: 'Llévame al Trono. Allí nadie se cae.' },
  { speaker: 'orin', breath: 'R', text: '...Eso no es suyo. Ella nunca pedía que la llevaran.' },
];

export interface Act3NeraOptionDef {
  readonly id: Act3NeraChoiceId;
  readonly factId: StoryFactId;
  readonly label: string;
  readonly summary: string;
  readonly architectGainsVoice: boolean;
  readonly orinSleepsLoses3amWarning: boolean;
  readonly orinSafeAndDry: boolean;
  readonly lines: readonly Act3DialogueLine[];
}

export const ACT3_NERA_DECISION_OPTIONS: Readonly<Record<Act3NeraChoiceId, Act3NeraOptionDef>> = {
  delivered: {
    id: 'delivered',
    factId: 'act3.nera.delivered',
    label: 'Llevarla',
    summary: 'El Arquitecto gana una voz. Orin canta bajito mientras la guarda en su canal.',
    architectGainsVoice: true,
    orinSleepsLoses3amWarning: false,
    orinSafeAndDry: false,
    lines: [
      { speaker: 'nera', breath: 'S', text: 'Gracias. La cinta no pesa nada.' },
      { speaker: 'orin', breath: 'R', text: 'La llevo en mi canal. Que no se pierda la señal.' },
    ],
  },
  rested: {
    id: 'rested',
    factId: 'act3.nera.rested',
    label: 'Reconocerla',
    summary: 'Orin dice en voz alta que la primera medida estaba bien. Por fin duerme; pierdes su aviso de las tres.',
    architectGainsVoice: false,
    orinSleepsLoses3amWarning: true,
    orinSafeAndDry: false,
    lines: [
      { speaker: 'orin', breath: 'R', text: 'Te pedí una medida más. La primera estaba bien.' },
      { speaker: 'nera', breath: 'S', text: 'Ya lo sabía. Por eso me reía.' },
      { speaker: 'nera', breath: 'S', text: 'El norte lo torciste tú. Estabas estornudando.' },
    ],
  },
  severed: {
    id: 'severed',
    factId: 'act3.nera.severed',
    label: 'Cortar su acceso',
    summary: 'Nera se queda sin nadie que le conteste. Orin queda a salvo, seco y exacto.',
    architectGainsVoice: false,
    orinSleepsLoses3amWarning: false,
    orinSafeAndDry: true,
    lines: [
      { speaker: 'orin', breath: 'R', text: 'Cierra el acceso. Anota la hora y sigue adelante.' },
      { speaker: 'nera', breath: 'S', text: '¿Orin? La puerta sigue abierta. ¿Me oyes?' },
    ],
  },
};

/** 9. Soberano de Vidrio (`glass_sovereign`) calm [C] lines, blank plate rejection, & Mara defeat line. */
export const SOVEREIGN_PHASE1_OPPOSITE_LINES = {
  wouldHaveClosed: 'Yo habría cerrado antes.',
  wouldHaveHeld: 'Yo habría aguantado.',
} as const;

export const SOVEREIGN_PHASE2_LINES: readonly string[] = [
  'Los salvé a todos. Mira.',
  'Están todos quietos en el vidrio. Ninguno falta.',
];

export const SOVEREIGN_PHASE3_LINES: readonly string[] = [
  'Nunca me tembló la mano.',
  'Repites el mismo paso. Por eso no pasas.',
];

export const SOVEREIGN_ROUTINE_BLOCK_LINES: readonly string[] = ['Ya hiciste eso antes.', 'Te conozco el brazo.'];
export const SOVEREIGN_ROUTINE_BROKEN_LINES: readonly string[] = ['Ese gesto no estaba.', 'Eso no lo ensayamos.'];

export const SOVEREIGN_BLANK_PLATE_EXCHANGE: readonly Act3DialogueLine[] = [
  { speaker: 'narrator', breath: 'none', text: 'La placa sale en blanco. No hay nadie dentro.' },
  { speaker: 'echo', breath: 'C', text: 'Ese no soy yo. Tampoco tú.' },
];

export const SOVEREIGN_DEFEAT_EXCHANGE: readonly Act3DialogueLine[] = [
  { speaker: 'narrator', breath: 'none', text: 'Todos los cristales muestran la misma sala vacía, con una mesa y dos sillas.' },
  { speaker: 'mara', breath: 'R', text: '¿Quién ha vuelto?' },
];

export const SOVEREIGN_NARRATIVE_RULES = {
  habitWindowSize: 6,
  routineRepeatsToArmPhase12: 2,
  routineRepeatsToArmPhase3: 1,
  shatterWindowSec: 2.4,
  shatterCooldownSec: 3.0,
  routineCounterSpeedPx: 360,
  recognizeAttemptRangePx: 145,
  recognizeAttemptCooldownSec: 1.5,
} as const;

export interface Act3StoryRuntimeState {
  firstRoomEchoChecked: boolean;
  firstRoomEchoSpoken: boolean;
  rehearsedHeard: boolean;
  rehearsedLiveHeard: boolean;
  wrongMemoryTriggered: boolean;
  wrongMemoryKind: Act3WrongMemoryKind | null;
  anhelRecruited: boolean;
  maraConfessed: boolean;
  echoMirrorActive: boolean;
  echoMirrorTimerSec: number;
  echoMirrorOutcome: 'answer' | 'silence' | null;
  listCopiesFound: Act3ListCopyId[];
  serenVexOutcome: 'told' | 'shielded' | null;
  veyraEncountered: boolean;
  veyraParleyGranted: boolean;
  neraEncounterStarted: boolean;
  neraDecision: Act3NeraChoiceId | null;
  emittedLines: Act3DialogueLine[];
}

export interface SovereignVoiceCue {
  readonly speaker: 'sovereign' | 'echo' | 'mara';
  readonly breath: 'C' | 'R';
  readonly text: string;
  readonly phase: 1 | 2 | 3 | 'routine_block' | 'routine_broken' | 'blank_plate' | 'defeat';
  readonly pauseSec?: number;
}

export interface SovereignNarrativeState {
  bossId: number;
  entryLineSpoken: boolean;
  phase1Line: string;
  /** What it says when you had already met in Acts 1 or 2. */
  metLine: string | null;
  phaseCueIndex: Record<1 | 2 | 3, number>;
  seededHabitDirection: SovereignDirection | null;
  mirroredWeaponId: WeaponId | null;
  mirroredDirection: SovereignDirection | null;
  recentStrikeWeapons: WeaponId[];
  recentStrikeDirections: SovereignDirection[];
  recentDodges: SovereignDirection[];
  consecutiveRoutineStrikes: number;
  routineBlockActive: boolean;
  routineBlocksCount: number;
  routineBrokenCount: number;
  shatterWindowSec: number;
  shatterCooldownSec: number;
  mirrorsShowFullSquad: boolean;
  mirrorsShowEmptyRoom: boolean;
  recognitionAttempted: boolean;
  blankPlateShown: boolean;
  recognizeAttemptCooldownSec: number;
  defeated: boolean;
  lastPlayerDashTimer: number;
  lateralSampleAccumSec: number;
  emittedCues: SovereignVoiceCue[];
  lastCue: SovereignVoiceCue | null;
  lastCueTimerSec: number;
}

/** Flat lists for `src/data/canonText.test.ts` mechanical validation. */
export const SOVEREIGN_BOSS_SPOKEN_LINES: readonly string[] = [
  SOVEREIGN_PHASE1_OPPOSITE_LINES.wouldHaveClosed,
  SOVEREIGN_PHASE1_OPPOSITE_LINES.wouldHaveHeld,
  ...SOVEREIGN_PHASE2_LINES,
  ...SOVEREIGN_PHASE3_LINES,
  ...SOVEREIGN_ROUTINE_BLOCK_LINES,
  ...SOVEREIGN_ROUTINE_BROKEN_LINES,
];

const spokenOnly = (lines: readonly Act3DialogueLine[]): string[] =>
  lines.filter((l) => l.speaker !== 'narrator').map((l) => l.text);
const narratorOnly = (lines: readonly Act3DialogueLine[]): string[] =>
  lines.filter((l) => l.speaker === 'narrator').map((l) => l.text);

export const ACT3_SCENES_SPOKEN_LINES: readonly string[] = [
  ...spokenOnly(REHEARSED_CONVERSATION_SCENE.rehearsal),
  ...spokenOnly(REHEARSED_CONVERSATION_SCENE.live),
  ...Object.values(WRONG_MEMORY_ROOM_LINES).flatMap(spokenOnly),
  ...spokenOnly(ANHEL_RECRUITMENT_SCENE.opening),
  ANHEL_RECRUITMENT_SCENE.joinLine.text,
  ...MARA_CONFESSION_SCENE.lines.map((l) => l.text),
  FIRST_ECHO_MIRROR_SCENE.firstRoomFedLine.text,
  ...spokenOnly(FIRST_ECHO_MIRROR_SCENE.opening),
  FIRST_ECHO_MIRROR_SCENE.answeredLine.text,
  FIRST_ECHO_MIRROR_SCENE.silenceLine.text,
  FIRST_ECHO_MIRROR_SCENE.closingLine.text,
  SEREN_VEX_LIST_SCENE.vexPromptLine.text,
  SEREN_VEX_LIST_SCENE.toldLine.text,
  SEREN_VEX_LIST_SCENE.shieldedLine.text,
  ...VEYRA_PARLEY_SCENE.opening.map((l) => l.text),
  VEYRA_PARLEY_SCENE.parleyGrantedLine.text,
  VEYRA_PARLEY_SCENE.parleyDeniedLine.text,
  ...NERA_ENCOUNTER_OPENING.map((l) => l.text),
  ...Object.values(ACT3_NERA_DECISION_OPTIONS).flatMap((o) => o.lines.map((l) => l.text)),
  ...spokenOnly(SOVEREIGN_BLANK_PLATE_EXCHANGE),
  ...spokenOnly(SOVEREIGN_DEFEAT_EXCHANGE),
  ...SOVEREIGN_BOSS_SPOKEN_LINES,
];

export const ACT3_SCENES_ALL_TEXTS: readonly string[] = [
  ...ACT3_SCENES_SPOKEN_LINES,
  ...narratorOnly(REHEARSED_CONVERSATION_SCENE.rehearsal),
  ...narratorOnly(REHEARSED_CONVERSATION_SCENE.live),
  ...Object.values(WRONG_MEMORY_ROOM_LINES).flatMap(narratorOnly),
  ...narratorOnly(ANHEL_RECRUITMENT_SCENE.opening),
  ...narratorOnly(FIRST_ECHO_MIRROR_SCENE.opening),
  ...Object.values(ACT3_LIST_COPIES),
  ...Object.values(ACT3_NERA_DECISION_OPTIONS).flatMap((o) => [o.label, o.summary]),
  ...narratorOnly(SOVEREIGN_BLANK_PLATE_EXCHANGE),
  ...narratorOnly(SOVEREIGN_DEFEAT_EXCHANGE),
];
