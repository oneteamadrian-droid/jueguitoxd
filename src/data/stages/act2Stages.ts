/** Scenes of the Crucible that are seen in the room. What each one leaves is in `docs/archive/ENTREGA_ESCENAS.md`. */
import { ELEMENTAL_LIGHT_HEX, PROP_GLOW_HEX } from '../visualPalette';
import type { StageDef, StageRole, StageSpot } from './stageTypes';

const AWAY = 0;
const TO_TRES = Math.PI;
const COLD = ELEMENTAL_LIGHT_HEX.frost;
const FIRE = PROP_GLOW_HEX.flame;

/** Nine of the nineteen: the rest of the row goes on into the dark. The first is Rian. */
const ROW = Array.from({ length: 9 }, (_, i) => `sapper${i + 1}`);
const ROW_ROLES: Record<string, StageRole> = Object.fromEntries(ROW.map((id, i) => [id, { as: 'sapper', variant: i % 4 }]));
const rowSpot = (i: number): StageSpot => ({ x: 62 + i * 31, y: -14 - (i % 2) * 5, face: TO_TRES });
const row = (ids: readonly string[]): Record<string, StageSpot> => Object.fromEntries(ids.map((id) => [id, rowSpot(ROW.indexOf(id))]));
const FROM_TAIL = [...ROW].reverse();
const LEFT = FROM_TAIL.slice(0, -1);

/** The eleven pages of the second report, as they fall. */
const PAGES = ([[-52, 30], [-18, 44], [26, 38], [58, 22], [72, -12], [44, -40], [8, -50], [-34, -42], [-66, -14], [-76, 14], [36, 8]] as const)
  .map(([x, y], i) => ({ id: `page${i + 1}`, x, y }));
const PAGE_ROLES: Record<string, StageRole> = Object.fromEntries(PAGES.map(({ id }, variant) => [id, { as: 'paper', variant }]));
const pagesAt = (k: number): Record<string, StageSpot> => Object.fromEntries(PAGES.map(({ id, x, y }) => [id, { x: x * k, y: y * k - (1 - k) * 20, seen: k }]));

const nineLine = { kind: 'cinematic', place: 'gallery_nine', roles: ROW_ROLES, byRadio: ['teo', 'mara'] } as const;

/** The mouth of the furnace after the decision. `variant` is the fire it ends with: as it was, none, or brine. */
function fireStage(variant: 0 | 1 | 2, light: { hex: string; a: number }, dark: number, sound: 'metal' | 'lamps_die' | 'sluice'): StageDef {
  return {
    kind: 'framing', place: 'furnace_mouth', roles: { forge: { as: 'furnace', variant } }, byRadio: ['korvus'],
    shots: {
      waiting: { camera: [70, -10, 1], cast: { forge: { x: 96, y: -6 } } },
      mouth: { blend: 1, camera: [70, -14, 1.35], dark: 0.3, lights: { mouth: { x: 74, y: -26, r: 230, hex: FIRE, a: 1 } } },
      after: { blend: 1.3, dark, sound, lights: { mouth: light }, cast: { forge: { act: 1 } } },
    },
    script: [{ wait: 1.1, shot: 'mouth' }, { wait: 1.6, shot: 'after' }, { say: 'last', hold: 1 }],
    rest: 'after',
  };
}

export const ACT2_STAGES: Readonly<Record<string, StageDef>> = {
  /** She talks with her eye on the sight. She only gets up to say that she is coming. */
  nadir_joins: {
    kind: 'framing', place: 'nadir_post', roles: { nadir: { as: 'nadir' } },
    shots: {
      waiting: { camera: [60, 0, 1], cast: { nadir: { x: 74, y: 0, face: AWAY, pose: 'kneel', act: 1 } } },
      aim: { blend: 1.3, camera: [66, -6, 1.3], dark: 0.3 },
      up: { blend: 0.6, cast: { nadir: { pose: 'idle', act: 0, face: TO_TRES } } },
    },
    script: [{ wait: 0.8, shot: 'aim' }, { say: 0 }, { say: 'middle' }, { wait: 1, shot: 'up' }, { say: 'last', hold: 0.3 }],
  },

  /** He opens the hatch and all the light of the room comes from under it. */
  korvus_confesses: {
    kind: 'cinematic', place: 'crucible', tres: [-46, 8],
    roles: { hatch: { as: 'hatch' }, korvus: { as: 'korvus' }, ember1: { as: 'ember' }, ember2: { as: 'ember' }, ember3: { as: 'ember' } },
    shots: {
      waiting: {
        camera: [56, 0, 1],
        cast: { hatch: { x: 132, y: 12 }, korvus: { x: 78, y: 0, face: AWAY }, ember1: { x: -30, y: 10, seen: 0 }, ember2: { x: -20, y: 2, seen: 0 }, ember3: { x: -12, y: 12, seen: 0 } },
      },
      song: { blend: 1.6, camera: [62, 0, 1.3], dark: 0.3 },
      open: { blend: 0.9, camera: [92, 0, 1.5], dark: 0.66, sound: 'hatch', lights: { below: { x: 132, y: 0, r: 260, hex: FIRE, a: 1 } }, cast: { hatch: { act: 1 } } },
      voices: { blend: 1.4, camera: [30, 0, 1.6], dark: 0.72, sound: 'whisper', cast: { korvus: { face: TO_TRES } } },
      asked: { blend: 1, camera: [10, 0, 1.8], dark: 0.8, audio: 'silence' },
      embers: {
        blend: 1.1, wave: 0.9, camera: [0, -14, 1.9], lights: { voice1: { x: -30, y: -56, r: 40, hex: FIRE, a: 0.7 }, voice2: { x: -20, y: -46, r: 40, hex: FIRE, a: 0.7 }, voice3: { x: -12, y: -60, r: 40, hex: FIRE, a: 0.7 } },
        cast: { ember1: { seen: 1, act: 0.9 }, ember2: { seen: 1, act: 0.6 }, ember3: { seen: 1, act: 1 } },
      },
      shut: { blend: 1.2, camera: [92, 0, 1.3], dark: 0.4, sound: 'metal', lights: { below: { a: 0 }, voice1: { a: 0 }, voice2: { a: 0 }, voice3: { a: 0 } }, cast: { hatch: { act: 0 }, korvus: { face: AWAY }, ember1: { seen: 0 }, ember2: { seen: 0 }, ember3: { seen: 0 } } },
    },
    script: [
      { wait: 0.8, shot: 'song' }, { say: 0 },
      { wait: 2, shot: 'open' },
      { say: 1, shot: 'voices' }, { say: 2 },
      {
        ask: 'Dos golpes: sí. Callar también contesta', sec: 8, shot: 'asked',
        yes: [{ wait: 1.2, shot: 'embers' }, { say: 'last', hold: 1.2 }, { wait: 1.4, shot: 'shut' }],
        no: [{ say: 'last', hold: 0.6 }, { wait: 1.4, shot: 'shut' }],
      },
    ],
    rest: 'shut',
  },

  /** They let go one by one. The last hand is Rian's. */
  gallery_nine_joke: {
    ...nineLine, tres: [-34, 6],
    shots: {
      waiting: { camera: [110, -10, 1], cast: row([...LEFT, ROW[0]]) },
      hold: { blend: 1.8, camera: [120, -10, 1.18], dark: 0.55, lights: { lamp: { x: 74, y: -40, r: 210, hex: COLD, a: 0.8 }, far: { x: 230, y: -40, r: 180, hex: COLD, a: 0.45 } } },
      joke: { blend: 3, camera: [60, -10, 1.45], dark: 0.64, lights: { far: { a: 0.35 } } },
      hush: { blend: 1.2, camera: [150, -10, 1.2], dark: 0.74, audio: 'silence' },
      let_go: { blend: 0.9, wave: 0.42, sound: 'exhale', lights: { far: { a: 0.15 } }, cast: Object.fromEntries(LEFT.map((id) => [id, { face: AWAY, seen: 0, x: rowSpot(ROW.indexOf(id)).x + 18 }])) },
      rian: { blend: 1.4, camera: [44, -12, 1.9], dark: 0.8 },
      gone: { blend: 1.8, dark: 0.6, lights: { lamp: { a: 0.3 }, far: { a: 0 } }, cast: { [ROW[0]]: { seen: 0 } } },
    },
    script: [
      { wait: 1, shot: 'hold' }, { say: 0 }, { say: 'middle', shot: 'joke' },
      { wait: 1.8, shot: 'hush' }, { wait: 4.6, shot: 'let_go' },
      { say: 'last', shot: 'rian', hold: 0.8 }, { wait: 2, shot: 'gone' },
    ],
  },

  /** The same row. It goes out from the tail, and nobody let go. */
  gallery_nine_finish: {
    ...nineLine, kind: 'framing',
    shots: {
      waiting: { camera: [110, -10, 1], cast: row(FROM_TAIL) },
      hold: { blend: 1, camera: [130, -10, 1.2], dark: 0.4, lights: { lamp: { x: 74, y: -40, r: 210, hex: COLD, a: 0.8 } } },
      out: { blend: 0.35, wave: 0.34, dark: 0.66, sound: 'metal', lights: { lamp: { a: 0.3 } }, cast: Object.fromEntries(FROM_TAIL.map((id) => [id, { seen: 0 }])) },
    },
    script: [{ say: 'last', shot: 'hold', hold: 0.4 }, { wait: 4, shot: 'out' }],
  },

  fire_burning: fireStage(0, { hex: FIRE, a: 1 }, 0.35, 'metal'),
  fire_doused: fireStage(1, { hex: FIRE, a: 0 }, 0.5, 'lamps_die'),
  fire_rekindled: fireStage(2, { hex: PROP_GLOW_HEX.brine, a: 0.9 }, 0.4, 'sluice'),

  /** She sits down among her pages. She had not done it in twenty-nine years. */
  olmedo_rests: {
    kind: 'cinematic', place: 'olmedo', tres: [-112, 14], byRadio: ['orin'],
    roles: { ...PAGE_ROLES, olmedo: { as: 'olmedo' } },
    shots: {
      stands: { camera: [-30, -10, 1], cast: { ...pagesAt(0), olmedo: { x: 0, y: 0, face: TO_TRES } } },
      report: { blend: 1.6, camera: [-34, -14, 1.25], dark: 0.45, audio: 'silence', lights: { lamp: { x: 0, y: -30, r: 230, a: 0.9 } } },
      pages: { blend: 1.1, wave: 0.14, camera: [-12, -10, 1.4], sound: 'page', dark: 0.55, cast: pagesAt(1) },
      sits: { blend: 1.6, camera: [-6, -10, 1.6], dark: 0.66, sound: 'exhale', cast: { olmedo: { pose: 'kneel' } } },
      rests: { blend: 2.4, camera: [0, -10, 1.35], dark: 0.5, lights: { lamp: { a: 0.35 } }, cast: { olmedo: { seen: 0 } } },
    },
    script: [
      { say: 0, shot: 'report' }, { say: 1 }, { say: 2, shot: 'pages', hold: 1 },
      { wait: 2.2, shot: 'sits' }, { say: 'last', hold: 1.2 }, { wait: 2.6, shot: 'rests' },
    ],
    rest: 'rests',
  },
  /** Nobody asks for the pages. */
  olmedo_finished: {
    kind: 'framing', place: 'olmedo', roles: { ...PAGE_ROLES, olmedo: { as: 'olmedo' } },
    shots: {
      falls: { camera: [0, -10, 1], cast: { ...pagesAt(0), olmedo: { x: 0, y: 0, face: AWAY, pose: 'kneel' } } },
      pages: { blend: 1.1, wave: 0.1, camera: [0, -10, 1.3], dark: 0.5, sound: 'page', lights: { lamp: { x: 0, y: -30, r: 200, hex: COLD, a: 0.6 } }, cast: pagesAt(1) },
      gone: { blend: 1.6, cast: { olmedo: { seen: 0 } } },
    },
    script: [{ say: 'last', shot: 'pages', hold: 0.6 }, { wait: 1.8, shot: 'gone' }],
    rest: 'gone',
  },
};
