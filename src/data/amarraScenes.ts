/**
 * Canonical Spanish scenes and environmental barks for Living Amarra (post-Centinela):
 * - «La cama que nadie asignó» (Bed 7, one-time, writes ZERO StoryFactId)
 * - Post-Centinela square & quarter vignettes (bell, laundry, Brun, Ilsa/Mila, Candela, Seren, Reyes, kids)
 * - Name Wall memorial additions (Montes «relevo» pencil note & 3 civilian names on `act1.gate.preserved`)
 * Pure static catalog (imports only types from `core/types` and sibling `data/` modules; zero DOM/simulation).
 */
import type { StoryFactId } from '../core/types';
import type { SquadAllyId } from './squadAllies';

export type AmarraBreathTag = 'R' | 'S' | 'none';

export interface Bed7SceneStep {
  readonly id: string;
  readonly kind: 'examine' | 'audio_cue' | 'radio_echo' | 'mara_line';
  readonly speaker: 'narrator' | 'echo' | 'mara';
  readonly breath: AmarraBreathTag;
  readonly text: string;
  readonly durationMs: number;
  readonly fadeMusicToSilence?: boolean;
  readonly unpluggedRadioOpen?: boolean;
}

export interface Bed7SceneDescriptor {
  readonly variant: 'default' | 'ally_sacrificed';
  readonly title: string;
  readonly examinePrompt: string;
  readonly examineLine: string;
  readonly radioEchoLine: string;
  readonly maraLine: string;
  readonly hasAllyTag: boolean;
  readonly musicFadeToSilence: true;
  readonly somaticFearBeat: 'bed_7';
  readonly writesStoryFact: false;
  readonly steps: readonly Bed7SceneStep[];
}

export const BED7_CANON_LINES = {
  title: 'La cama que nadie asignó',
  examinePrompt: 'Examinar la séptima cama',
  examineLine: 'Está tibia.',
  unpluggedRadioCue: 'La música se apaga. La radio de la mesilla, desenchufada, abre canal.',
  radioEchoLine: 'Llegaste tarde.',
  maraDefaultLine: 'Error de intendencia. Duerme en otra.',
  maraAllySacrificedLine: 'Esa la dejé yo.',
  allyTagDetail: 'Sobre la almohada hay una placa de campaña junto a la manta tibia.',
} as const;

export const BED7_SCENE_DEFAULT: Bed7SceneDescriptor = {
  variant: 'default',
  title: BED7_CANON_LINES.title,
  examinePrompt: BED7_CANON_LINES.examinePrompt,
  examineLine: BED7_CANON_LINES.examineLine,
  radioEchoLine: BED7_CANON_LINES.radioEchoLine,
  maraLine: BED7_CANON_LINES.maraDefaultLine,
  hasAllyTag: false,
  musicFadeToSilence: true,
  somaticFearBeat: 'bed_7',
  writesStoryFact: false,
  steps: [
    {
      id: 'bed7_examine_default',
      kind: 'examine',
      speaker: 'narrator',
      breath: 'none',
      text: BED7_CANON_LINES.examineLine,
      durationMs: 2200,
    },
    {
      id: 'bed7_radio_open_default',
      kind: 'audio_cue',
      speaker: 'narrator',
      breath: 'none',
      text: BED7_CANON_LINES.unpluggedRadioCue,
      durationMs: 1800,
      fadeMusicToSilence: true,
      unpluggedRadioOpen: true,
    },
    {
      id: 'bed7_echo_default',
      kind: 'radio_echo',
      speaker: 'echo',
      breath: 'S',
      text: BED7_CANON_LINES.radioEchoLine,
      durationMs: 2400,
      unpluggedRadioOpen: true,
    },
    {
      id: 'bed7_mara_default',
      kind: 'mara_line',
      speaker: 'mara',
      breath: 'R',
      text: BED7_CANON_LINES.maraDefaultLine,
      durationMs: 3200,
    },
  ],
};

export const BED7_SCENE_ALLY_SACRIFICED: Bed7SceneDescriptor = {
  variant: 'ally_sacrificed',
  title: BED7_CANON_LINES.title,
  examinePrompt: BED7_CANON_LINES.examinePrompt,
  examineLine: BED7_CANON_LINES.examineLine,
  radioEchoLine: BED7_CANON_LINES.radioEchoLine,
  maraLine: BED7_CANON_LINES.maraAllySacrificedLine,
  hasAllyTag: true,
  musicFadeToSilence: true,
  somaticFearBeat: 'bed_7',
  writesStoryFact: false,
  steps: [
    {
      id: 'bed7_examine_ally',
      kind: 'examine',
      speaker: 'narrator',
      breath: 'none',
      text: BED7_CANON_LINES.examineLine,
      durationMs: 2200,
    },
    {
      id: 'bed7_radio_open_ally',
      kind: 'audio_cue',
      speaker: 'narrator',
      breath: 'none',
      text: BED7_CANON_LINES.unpluggedRadioCue,
      durationMs: 1800,
      fadeMusicToSilence: true,
      unpluggedRadioOpen: true,
    },
    {
      id: 'bed7_echo_ally',
      kind: 'radio_echo',
      speaker: 'echo',
      breath: 'S',
      text: BED7_CANON_LINES.radioEchoLine,
      durationMs: 2400,
      unpluggedRadioOpen: true,
    },
    {
      id: 'bed7_mara_ally',
      kind: 'mara_line',
      speaker: 'mara',
      breath: 'R',
      text: BED7_CANON_LINES.maraAllySacrificedLine,
      durationMs: 3200,
    },
  ],
};

export type AmarraVignetteId =
  | 'amarra_bell'
  | 'quarter_lit_laundry'
  | 'quarter_untouched_laundry'
  | 'brun_desk'
  | 'brun_sealed_crate'
  | 'ilsa_postman_letter'
  | 'mila_burnt_bread'
  | 'candela_refuses_greeting'
  | 'candela_open_door'
  | 'seren_two_suitcases'
  | 'reyes_notebook_red_ink'
  | 'kids_helmet_ball'
  | 'kids_helmet_ilsa_cheats';

export interface AmarraVignetteDef {
  readonly id: AmarraVignetteId;
  readonly speaker: string;
  readonly breath: AmarraBreathTag;
  readonly sceneNote: string;
  readonly spokenLine?: string;
  readonly requiresFacts?: readonly StoryFactId[];
  readonly forbidsFacts?: readonly StoryFactId[];
  readonly requiresAllyAlive?: SquadAllyId;
  readonly requiresAllyLost?: SquadAllyId;
}

export const AMARRA_POST_CENTINELA_VIGNETTES: Readonly<Record<AmarraVignetteId, AmarraVignetteDef>> = {
  amarra_bell: {
    id: 'amarra_bell',
    speaker: 'Amarra',
    breath: 'none',
    sceneNote: 'Suena la campana de Amarra una vez. Nadie la había tocado en siete años.',
    requiresFacts: ['act1.boss.defeated'],
  },
  quarter_lit_laundry: {
    id: 'quarter_lit_laundry',
    speaker: 'Barrio de Amarra',
    breath: 'none',
    sceneNote: 'Hay luces en las cubiertas del barrio y ropa tendida moviéndose con el aire.',
  },
  quarter_untouched_laundry: {
    id: 'quarter_untouched_laundry',
    speaker: 'Barrio de Amarra',
    breath: 'none',
    sceneNote: 'La ropa sigue tendida en los alambres y nadie sale a recogerla.',
    requiresFacts: ['act1.gate.preserved'],
  },
  brun_desk: {
    id: 'brun_desk',
    speaker: 'Cabo Brun',
    breath: 'R',
    sceneNote: 'Brun ha montado su mesa junto a la enfermería con el registro abierto.',
    spokenLine: 'Firma aquí. Si no firmas, el rescate no consta.',
    requiresFacts: ['act1.brun.saved'],
  },
  brun_sealed_crate: {
    id: 'brun_sealed_crate',
    speaker: 'Almacén',
    breath: 'none',
    sceneNote: 'Una caja precintada con dos mantas dobladas y el inventario cerrado.',
    requiresFacts: ['act1.brun.lure'],
  },
  ilsa_postman_letter: {
    id: 'ilsa_postman_letter',
    speaker: 'Ilsa',
    breath: 'R',
    sceneNote: 'Ilsa entrega un sobre al cartero de la costa y se queda mirando cómo se va.',
    spokenLine: 'Ya está. Le faltaba menos final del que decía.',
    requiresFacts: ['act1.ilsa.letter.read'],
    requiresAllyAlive: 'ilsa',
  },
  mila_burnt_bread: {
    id: 'mila_burnt_bread',
    speaker: 'Mila',
    breath: 'R',
    sceneNote: 'Una chica con olor a pan quemado pregunta en la plaza por una escudera.',
    spokenLine: '¿Trabajaste con mi madre? Tenía un escudo pesado y una carta casi terminada.',
    requiresAllyLost: 'ilsa',
  },
  candela_refuses_greeting: {
    id: 'candela_refuses_greeting',
    speaker: 'Candela Ruz',
    breath: 'R',
    sceneNote: 'Candela Ruz evita tu mirada al cruzar la plaza y corre el pestillo de su puerta.',
    spokenLine: 'Sigue de largo. Hoy no saludo.',
    requiresFacts: ['act1.gate.preserved'],
  },
  candela_open_door: {
    id: 'candela_open_door',
    speaker: 'Candela Ruz',
    breath: 'R',
    sceneNote: 'Candela Ruz deja su puerta sin pestillo como hace desde el muro.',
    spokenLine: 'Entra si quieres sopa. La puerta no tiene llave.',
    forbidsFacts: ['act1.gate.preserved'],
  },
  seren_two_suitcases: {
    id: 'seren_two_suitcases',
    speaker: 'Archivista Seren',
    breath: 'R',
    sceneNote: 'Seren llega con dos maletas; una pesa mucho y la posa con ambas manos.',
    spokenLine: 'La grande pesa porque guarda voces en cera, no ropa. Prometo no ocupar espacio.',
    requiresFacts: ['act1.boss.defeated'],
  },
  reyes_notebook_red_ink: {
    id: 'reyes_notebook_red_ink',
    speaker: 'Cuaderno de Reyes',
    breath: 'none',
    sceneNote: 'En el cuaderno de Reyes aparece tu primer parte corregido en rojo. Al final pone: «Mejor. Repítelo.»',
    requiresFacts: ['act1.reyes.fallen'],
  },
  kids_helmet_ball: {
    id: 'kids_helmet_ball',
    speaker: 'Plaza de Amarra',
    breath: 'R',
    sceneNote: 'Unos niños juegan a la pelota en la plaza con un casco abollado. Si te acercas, te la pasan.',
    spokenLine: '¡Devuélvela rasa, que por arriba se cuela en la forja!',
  },
  kids_helmet_ilsa_cheats: {
    id: 'kids_helmet_ilsa_cheats',
    speaker: 'Ilsa',
    breath: 'R',
    sceneNote: 'Unos niños juegan a la pelota con un casco. Ilsa mete la bota sin avisar y hace trampas.',
    spokenLine: 'Eso no ha sido falta. El casco ya venía botando hacia mi pie.',
    requiresAllyAlive: 'ilsa',
  },
};

export interface NameWallMontesNote {
  readonly id: 'elvira_montes';
  readonly name: string;
  readonly pencilNote: string;
  readonly recognition: string;
}

export interface NameWallCivilianEntry {
  readonly id: string;
  readonly name: string;
  readonly detail: string;
}

export const MONTES_WALL_PENCIL_ENTRY: NameWallMontesNote = {
  id: 'elvira_montes',
  name: 'Elvira Montes',
  pencilNote: 'relevo',
  recognition: 'La orden era para esa noche. Ya amaneció.',
};

/** Three evacuee civilians who leave a name on the Muro when Tres holds the gate (`act1.gate.preserved`). */
export const AMARRA_CIVILIAN_WALL_NAMES: readonly NameWallCivilianEntry[] = [
  { id: 'elena_corral', name: 'Elena Corral', detail: 'Dejó las llaves colgadas en la casamata tres.' },
  { id: 'mateo_vargas', name: 'Mateo Vargas', detail: 'Alumbró el paso con una linterna de mano.' },
  { id: 'carmen_lago', name: 'Carmen Lago', detail: 'Repartió el último pan antes de la compuerta.' },
];

export const AMARRA_SCENES_SPOKEN_LINES: readonly string[] = [
  BED7_CANON_LINES.radioEchoLine,
  BED7_CANON_LINES.maraDefaultLine,
  BED7_CANON_LINES.maraAllySacrificedLine,
  ...Object.values(AMARRA_POST_CENTINELA_VIGNETTES)
    .map((v) => v.spokenLine)
    .filter((line): line is string => typeof line === 'string'),
];

export const AMARRA_SCENES_ALL_TEXTS: readonly unknown[] = [
  BED7_CANON_LINES,
  BED7_SCENE_DEFAULT,
  BED7_SCENE_ALLY_SACRIFICED,
  AMARRA_POST_CENTINELA_VIGNETTES,
  MONTES_WALL_PENCIL_ENTRY,
  AMARRA_CIVILIAN_WALL_NAMES,
];
