/**
 * The five endings (`docs/lore/ACTS.md`, "Los cinco finales"): what each one needs, what the room offers for it and
 * everything that is said. The offers never say the name of an ending, only what the hands do.
 */
import type { StoryFactId } from '../core/narrative/storyFacts';

export const ENDING_IDS = ['table', 'silence', 'relief', 'lastwatch', 'count'] as const;
export type EndingId = (typeof ENDING_IDS)[number];

export const ENDING_FACTS = [
  'end.table.taken', 'end.silence.chosen', 'end.relief.echo_wakes', 'end.relief.echo_stays', 'end.lastwatch.held', 'end.count.finished',
] as const satisfies readonly StoryFactId[];
export type EndingFactId = (typeof ENDING_FACTS)[number];

export const ENDING_ROOM_ID = 'trono_l5_la_mesa';
export const ENDING_VOSS_ZONE = 'tr_l5_ilyan_voss';
export const ENDING_CELL_PX = 64;

/** Kept in the marks of the region: guests and loaded games see the same things on offer. */
export const ENDING_MARKS = { open: 'fin:sala', relief: 'fin:relevo', lastwatch: 'fin:puerta', count: 'fin:lista' } as const;

/** Places of La Mesa that are floor in every plan of the room. */
export const ENDING_SPOTS = {
  chair: { x: 800, y: 752 },
  pendulum: { x: 960, y: 452 },
  echo: { x: 1344, y: 960 },
  list: { x: 1120, y: 752 },
  wheel: { x: 236, y: 520 },
  door: { x: 118, y: 640 },
  voss: { x: 1272, y: 652 },
} as const;

/** The long table, in cells of the room. It is whole again when it is time to choose. */
export const ENDING_TABLE = { col: 11, row: 9, cols: 8, rows: 2 } as const;

/** One lamp per colony that is left. */
export const COLONY_LAMPS: readonly { readonly x: number; readonly y: number }[] = [
  { x: 416, y: 160 }, { x: 1312, y: 150 }, { x: 1632, y: 560 }, { x: 1632, y: 1088 }, { x: 736, y: 1168 }, { x: 352, y: 1136 }, { x: 160, y: 860 },
];

export const ENDING_OFFERS = {
  table: 'Una silla apartada',
  silence: 'El péndulo',
  reliefWakes: 'Quedarte en su sitio',
  reliefStays: 'Dejar que se quede',
  lastwatch: 'Cerrar la puerta a mano',
  count: 'Leer la lista de Brun',
} as const;

export interface EndingLine {
  readonly speaker: string;
  readonly text: string;
  readonly pauseAfterSec?: number;
}
const say = (speaker: string, text: string, pauseAfterSec?: number): EndingLine => ({ speaker, text, ...(pauseAfterSec ? { pauseAfterSec } : {}) });

export const ENDING_OPENING = {
  room: say('narrator', 'La mesa vuelve a estar puesta.'),
  squad: say('narrator', 'Los tuyos han llegado hasta la puerta.'),
  list: say('narrator', 'Brun ha abierto la lista entre los platos.'),
} as const;

// ---------------------------------------------------------------- the table

export const TABLE_ENDING = {
  salt: say('ilsa', '¿Me pasas la sal?'),
  /** Well told, for once. Each lap leaves out what everybody already knows. */
  joke: [
    [
      say('teo', 'Entra un zapador en una taberna y pide dos vasos.', 2.6), say('teo', '¿Esperas a alguien? A mi hermano. Viene detrás.', 2.6),
      say('teo', 'Pues que pase, la puerta está abierta.', 2.4), say('teo', '¿Qué puerta?', 2.6),
    ],
    [say('teo', 'Entra un zapador en una taberna y pide dos vasos.', 2.4), say('teo', '¿Qué puerta?', 2.4)],
    [say('teo', '¿Qué puerta?', 2.4)],
  ],
  prompt: 'Pasar la sal',
  back: say('narrator', 'La puerta da a la mesa.'),
  last: say('voss', '¿Ves? No falta nadie.', 5),
} as const;

// ---------------------------------------------------------------- the pendulum

export interface Farewell extends EndingLine {
  /** Who has to be alive for it. Left out: a voice of the net that nobody laid to rest. */
  readonly alive?: string;
  readonly route?: 'la_linea' | 'la_orilla' | 'el_umbral';
}
/** Every one of them is cut in the middle of a word. The route speaks first. */
export const FAREWELLS: readonly Farewell[] = [
  { ...say('kael', 'Número. Contesten todos. Núme'), route: 'la_linea' },
  { ...say('yhara', 'Mi gente respira contigo. Una. Do'), route: 'la_orilla' },
  { ...say('echo', 'No tengas miedo. Yo ya sé cómo se apa'), route: 'el_umbral' },
  { ...say('ilsa', 'Dile a Mila que la silla está en la venta'), alive: 'ilsa' },
  { ...say('teo', 'Esta vez me lo sé entero. Entra un zapa'), alive: 'teo' },
  { ...say('nadir', 'Sigo en la torre. No me he movi'), alive: 'nadir' },
  { ...say('anhel', 'Doscientos once. Doscientos do'), alive: 'anhel' },
  { ...say('leal', 'Los filtros aguantan. Dígales que aguan'), alive: 'leal' },
  say('net', '¿Oyes? Esta noche la radio está encendi'),
  say('net', 'No me quites las botas, que me due'),
  say('net', 'Guárdame el azúcar. Mañana te lo devuel'),
];

export const SILENCE_ENDING = {
  prompts: ['Agarrar el péndulo', 'Agarrarlo otra vez', 'No soltarlo'],
  dark: say('narrator', 'La red se ha callado. Lo que late ahora es solo tuyo.', 4),
  last: say('mara', 'Si me oyes, contesta.', 5),
  /** How long nobody answers. */
  waitSec: 15,
} as const;

// ---------------------------------------------------------------- the one who stays

export const RELIEF_ENDING = {
  wakes: {
    start: [say('echo', 'Siete. Llaman de una en una.'), say('echo', 'Dos golpes. Con eso saben que hay alguien.')],
    kael: [say('kael', 'Ese puesto es mío. Llevo años escuchando lluvia.', 3), say('echo', 'No, comandante. Usted cuenta a los que vuelven.', 3.2)],
    /** `{name}` is the one written in the locker. */
    knows: [say('echo', '{name}.', 2.6), say('echo', 'Me lo sé desde antes que tú.', 3)],
    half: say('echo', 'Escuchan mejor si no respiras fuerte.'),
    sit: 'Sentarte en su sitio',
    leave: [say('echo', '¿Y si no sé qué hacer con ella?', 2.8), say('narrator', 'Le señalas la puerta.', 2.6)],
  },
  stays: {
    start: [say('echo', 'Yo contesto. Tú apaga la luz de los que ya duermen.', 3.4)],
    kael: [say('kael', 'Puedo quedarme yo. Conozco el ruido.', 3), say('echo', 'Entonces ¿quién pasa lista?', 3)],
    knows: [say('echo', '{name}. Así te llamas. Ya no hace falta que lo guarde yo.', 3.8)],
    half: say('echo', 'No mires cómo se hace. Luego no se olvida.'),
    last: say('echo', 'Vete. Te toca la mañana a ti.', 4.5),
    door: 'Salir',
  },
  answer: 'Contestar',
  dim: 'Bajar la lámpara',
} as const;

// ---------------------------------------------------------------- the door

export const LAST_WATCH = {
  start: [say('kael', 'Se cierra desde dentro. Once minutos.', 3), say('kael', 'Tres en la puerta. Nadie solo.', 2.6)],
  shore: say('yhara', 'Mis soldados sostienen la izquierda. Hoy no hay dos orillas.', 3.4),
  minutes: { 4: say('kael', 'Quedan siete.'), 8: say('kael', 'Quedan tres. No aflojen.') } as Readonly<Record<number, EndingLine>>,
  wheel: 'Girar el torno',
  lift: 'Levantar',
  down: say('narrator', 'Han caído en la puerta. Levántalos.', 2.4),
  /** Said by whoever goes out to close the last bolt when nobody has died yet. */
  bolt: say('narrator', 'La puerta cierra. El último cerrojo está por fuera.', 3.4),
  volunteer: {
    nadir: say('nadir', 'Este puesto sí lo guardo hasta que me releven.', 4),
    leal: say('leal', 'Tres veces me fui. Esta me quedo.', 4),
    anhel: say('anhel', 'Apunten mi nombre. El doscientos doce sigue libre.', 4),
    ilsa: say('ilsa', 'Siéntate, que ya cierro yo.', 4),
    teo: say('teo', '¿Qué puerta? Esta. La cierro yo.', 4),
  } as Readonly<Record<string, EndingLine>>,
  shut: say('narrator', 'Los ecos se apagan. Nadie dice cómo se llamaban.', 4),
  number: say('kael', 'Número.', 3),
  answers: {
    ilsa: say('ilsa', 'Uno.', 2.6), teo: say('teo', 'Dos.', 2.6), nadir: say('nadir', 'Cinco.', 2.6), anhel: say('anhel', 'Seis.', 2.6), leal: say('leal', 'Siete.', 2.6),
  } as Readonly<Record<string, EndingLine>>,
  knock: 'Dos golpes',
  /** He waits for the dead as long as he would for the living. */
  waitSec: 3.6,
} as const;

export const LAST_WATCH_RULES = {
  /** Eleven minutes, in seconds of the scene. */
  lengthSec: 96,
  minutes: 11,
  guardHp: 9,
  liftedHp: 5,
  bleedSec: 11,
  liftSec: 1.4,
  liftReachPx: 74,
  shotEverySec: 0.85,
  shotRangePx: 620,
  shotDamage: 26,
  tracerSec: 0.09,
  squeezeSec: 1.15,
  squeezeReachPx: 16,
  /** With nobody at the wheel the door still moves, but slowly. */
  idleTurn: 0.55,
  wheelTurn: 1.5,
  wheelReachPx: 86,
  maxAlive: 10,
  maxDead: 3,
  /** What it costs whoever drags you out when you should have fallen. */
  dragCost: 4,
  /** By minute of the closing: who comes through the door and what gets up at its sides. */
  waves: [
    { minute: 0.2, door: ['feinter', 'swarmer', 'swarmer'], floor: 0 },
    { minute: 1.4, door: ['lancer', 'swarmer'], floor: 2 },
    { minute: 2.8, door: ['feinter', 'feinter', 'zigzag'], floor: 1 },
    { minute: 4.2, door: ['bulwark', 'swarmer', 'swarmer'], floor: 2 },
    { minute: 5.6, door: ['lancer', 'feinter'], floor: 3 },
    { minute: 7, door: ['zigzag', 'zigzag', 'feinter'], floor: 2 },
    { minute: 8.4, door: ['bulwark', 'lancer', 'swarmer'], floor: 2 },
    { minute: 9.7, door: ['feinter', 'feinter', 'swarmer', 'swarmer'], floor: 3 },
  ],
} as const;

// ---------------------------------------------------------------- the list

export const COUNT_ENDING = {
  start: [say('brun', 'Léelos despacio. Cada uno esperó lo suyo.', 3.2)],
  read: 'Leer su nombre',
  knock: 'Dos golpes',
  /** Every so many names, the turn is yours. */
  yourTurnEvery: 4,
  nameSec: 1.35,
  vossAsks: [
    say('voss', 'Se están yendo. Qué raro. No me he enfadado.', 3.4), say('voss', '¿Me... me lees los míos?', 3),
    say('voss', 'No los recuerdo bien. Eran... eran catorce.', 3.6),
  ],
  marga: say('voss', 'Marga. Estaba en la puerta.', 4),
  alone: say('voss', 'Qué tranquilo está esto.', 5.5),
  number: say('kael', 'Número.', 2.8),
  oneLine: (who: string): EndingLine => say(who, 'Uno.', 2.6),
  twoLine: (who: string): EndingLine => say(who, 'Dos.', 2.6),
  four: say('echo', '...Cuatro.', 3),
  /** As long as the one of the first roll call. */
  silenceSec: 4,
  fourPresent: say('kael', 'Cuatro. Presente.', 3),
  present: say('echo', 'Presente.', 3.4),
} as const;

/** The section of Voss. Marga is the last one because she never came in. */
export const VOSS_SECTION: readonly string[] = [
  'Tadeo Lind', 'Bruna Alcázar', 'Iker Montal', 'Olga Brandt', 'Saúl Peral', 'Nico Dávalos', 'Emilia Coto', 'Jacobo Ruán', 'Lena Frías',
  'Matías Orozco', 'Petra Vidal', 'Andrés Leiva', 'Sofía Tello', 'Marga Soler',
];

/** Read only by whoever came along the shore. */
export const SAHRI_NAMES: readonly string[] = ['Teru', 'Tesh'];

export const COUNT_NEEDS = { names: 18 } as const;

const spokenOf = (v: unknown): EndingLine[] => {
  if (v === null || typeof v !== 'object') return [];
  if ('speaker' in v && 'text' in v) return [v as EndingLine];
  return Object.values(v).flatMap(spokenOf);
};
/** Flat lists for `canonText.test.ts`. */
const everything: readonly EndingLine[] = [ENDING_OPENING, TABLE_ENDING, FAREWELLS, SILENCE_ENDING, RELIEF_ENDING, LAST_WATCH, COUNT_ENDING].flatMap(spokenOf);
export const ENDINGS_SPOKEN_LINES: readonly string[] = everything.filter((l) => l.speaker !== 'narrator').map((l) => l.text);
export const ENDINGS_ALL_TEXTS: readonly string[] = [
  ...everything.map((l) => l.text), ...Object.values(ENDING_OFFERS), TABLE_ENDING.prompt, ...SILENCE_ENDING.prompts,
  RELIEF_ENDING.answer, RELIEF_ENDING.dim, RELIEF_ENDING.wakes.sit, RELIEF_ENDING.stays.door, LAST_WATCH.wheel, LAST_WATCH.lift, LAST_WATCH.knock, COUNT_ENDING.read,
];
