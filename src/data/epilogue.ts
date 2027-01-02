/**
 * Plates of the epilogue (`docs/lore/ACTS.md`, "Epílogos"): one per person, only the ones that apply, in this order.
 * What the player did is inside the drawing; the text is only what is written or said there.
 */
import type { EndingLine } from './endings';

export const PLATE_IDS = [
  'relief_sugar', 'relief_night', 'count_wall',
  'ilsa_alive', 'ilsa_rested', 'ilsa_unrested', 'teo_alive', 'teo_rested', 'nadir', 'nadir_lost', 'anhel', 'anhel_lost', 'orin_rested', 'orin_delivered', 'kael_dry', 'kael_rain',
  'korvus_spoon', 'korvus_marks', 'vex_contract', 'seren_gone', 'veyra_cups', 'veyra_cord', 'nine', 'amarra_lamps', 'amarra_oil', 'amarra_dark', 'mara_six', 'mara_seven',
] as const;
export type PlateId = (typeof PLATE_IDS)[number];

export interface PlateDef {
  /** Whose plate it is. */
  readonly who: string;
  /** Something written in the drawing or said in it. */
  readonly text?: string;
  readonly sec: number;
}

const PLATE_SEC = 7;
const plate = (who: string, text?: string, sec = PLATE_SEC): PlateDef => ({ who, sec, ...(text ? { text } : {}) });

export const PLATES: Readonly<Record<PlateId, PlateDef>> = {
  relief_sugar: plate('', undefined, 60),
  relief_night: plate('', undefined, 13),
  count_wall: plate('', undefined, 90),
  ilsa_alive: plate('Ilsa', 'Se le sigue quemando.'),
  ilsa_rested: plate('Ilsa y Mila'),
  ilsa_unrested: plate('Ilsa'),
  teo_alive: plate('Teo', 'Se aceptan chistes. Se corrigen.'),
  teo_rested: plate('Teo'),
  nadir: plate('Nadir'),
  nadir_lost: plate('Nadir'),
  anhel: plate('Hermano Anhel'),
  anhel_lost: plate('Hermano Anhel'),
  orin_rested: plate('Orin'),
  orin_delivered: plate('Orin'),
  kael_dry: plate('Kael'),
  kael_rain: plate('Kael'),
  korvus_spoon: plate('Korvus'),
  korvus_marks: plate('Korvus'),
  vex_contract: plate('Vex y Seren'),
  seren_gone: plate('Seren'),
  veyra_cups: plate('Veyra e Ishune'),
  veyra_cord: plate('Veyra'),
  nine: plate('Kilómetro nueve', '¿Es usted el relevo?'),
  amarra_lamps: plate('Amarra'),
  amarra_oil: plate('Amarra'),
  amarra_dark: plate('Amarra'),
  mara_six: plate('Mara'),
  mara_seven: plate('Mara'),
};

const say = (speaker: string, text: string, pauseAfterSec: number): EndingLine => ({ speaker, text, pauseAfterSec });
export const PLATE_SCENES = {
  sugar: { who: say('mara', '¿Quién ha vuelto?', 3.4), prompt: 'Buscar el azúcar', good: say('echo', 'Está bueno.', 3.2) },
  wall: { ask: say('mara', '¿A quién quieres que recordemos?', 4) },
} as const;

export const isPlateId = (id: string): id is PlateId => (PLATE_IDS as readonly string[]).includes(id);

export const EPILOGUE_SPOKEN_LINES: readonly string[] = [PLATE_SCENES.sugar.who.text, PLATE_SCENES.sugar.good.text, PLATE_SCENES.wall.ask.text];
export const EPILOGUE_ALL_TEXTS: readonly string[] = [
  ...EPILOGUE_SPOKEN_LINES, PLATE_SCENES.sugar.prompt, ...Object.values(PLATES).flatMap((p) => (p.text ? [p.who, p.text] : p.who ? [p.who] : [])),
];
