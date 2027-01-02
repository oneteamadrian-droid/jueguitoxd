/** Scenes of the Ashes that are seen in the room. What each one leaves is in `docs/archive/ENTREGA_ESCENAS.md`. */
import { ELEMENTAL_LIGHT_HEX, PROP_GLOW_HEX } from '../visualPalette';
import type { StageDef, StageRole, StageShot, StageSpot, StageStep } from './stageTypes';

const AWAY = 0;
const TO_TRES = Math.PI;
const FRONT = Math.PI / 2;
const COLD = ELEMENTAL_LIGHT_HEX.frost;
const FIRE = PROP_GLOW_HEX.flame;

/** Eight of them and a gap in the middle for the sergeant, who is at the depot. */
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7] as const;
const soldier = (i: number): string => `watch${i + 1}`;
const helmet = (i: number): string => `helmet${i + 1}`;
const inRow = (i: number): number => 54 + (i < 4 ? i : i + 1) * 34;
const each = (spot: (i: number) => Partial<StageSpot>, name = soldier): Record<string, Partial<StageSpot>> => Object.fromEntries(EIGHT.map((i) => [name(i), spot(i)]));
const WATCH_ROLES: Record<string, StageRole> = Object.fromEntries(EIGHT.map((i) => [soldier(i), { as: 'watch', variant: i }]));
const FORMED = each((i) => ({ x: inRow(i), y: 0, face: FRONT, pose: 'idle', act: 1 }));
/** The hole of the sergeant. */
export const ROW_MIDDLE = inRow(4) - 34;
const moon = (a: number): StageShot['lights'] => ({ near: { x: inRow(1), y: -40, r: 230, hex: COLD, a }, far: { x: inRow(6), y: -40, r: 230, hex: COLD, a } });

/** A name, what was true of them, and a helmet on the ground. */
const relief = (i: number): readonly StageStep[] => [{ say: i, shot: `hears${i + 1}` }, { wait: 1.3, shot: `rests${i + 1}` }];
const RELIEF_SHOTS: Record<string, StageShot> = Object.fromEntries(EIGHT.flatMap((i): [string, StageShot][] => [
  [`hears${i + 1}`, { blend: 1.1, camera: [inRow(i) - 8, -8, 1.5], cast: { [soldier(i)]: { face: TO_TRES } } }],
  [`rests${i + 1}`, { blend: 1, sound: 'exhale', cast: { [soldier(i)]: { seen: 0 }, [helmet(i)]: { seen: 1 } } }],
]));

/** Her lamps, one by one. `act` is how many of them are out. */
const ADA_ROLES: Record<string, StageRole> = { ada: { as: 'ada' }, kael: { as: 'kael' } };
const ADA_SHOTS: Record<string, StageShot> = {
  falls: { camera: [-40, -20, 1], cast: { ada: { x: 0, y: 0, face: TO_TRES, act: 0 }, kael: { x: -190, y: -10, face: AWAY, seen: 0 } } },
  comes: { blend: 2, camera: [-60, -24, 1.15], dark: 0.4, audio: 'silence', lights: { lamps: { x: 0, y: -60, r: 300, hex: FIRE, a: 0.9 } }, cast: { kael: { x: -78, seen: 1 } } },
  answers: { blend: 1.4, camera: [-46, -24, 1.35], dark: 0.5 },
  lamps1: { blend: 1.6, camera: [-20, -40, 1.45], dark: 0.58, sound: 'lamp_off', lights: { lamps: { a: 0.6 } }, cast: { ada: { act: 0.5 } } },
  lamps2: { blend: 1.8, dark: 0.66, sound: 'lamp_off', lights: { lamps: { a: 0.3 } }, cast: { ada: { act: 0.9, pose: 'kneel' } } },
  last_lamp: { blend: 1.6, camera: [-30, -30, 1.3], dark: 0.74, sound: 'lamps_die', lights: { lamps: { a: 0.1 } }, cast: { ada: { act: 1 } } },
  gone: { blend: 2, camera: [-40, -14, 1.3], dark: 0.55, sound: 'exhale', lights: { lamps: { a: 0 }, rain: { x: -40, y: -40, r: 230, hex: COLD, a: 0.7 } }, cast: { ada: { seen: 0 } } },
};
const ADA_SCRIPT: readonly StageStep[] = [
  { wait: 2.2, shot: 'comes' }, { say: 0 }, { say: 1, shot: 'answers' },
  { say: 2, shot: 'lamps1', hold: 0.6 }, { say: 3 }, { wait: 1.8, shot: 'lamps2' },
  { say: 4, hold: 0.8 }, { wait: 2.2, shot: 'last_lamp' }, { wait: 2, shot: 'gone' },
];

export const ACT4_STAGES: Readonly<Record<string, StageDef>> = {
  /** He stops in front of the post as if it were a door. */
  third_post: {
    kind: 'framing', place: 'third_post', roles: { kael: { as: 'kael' } },
    shots: {
      waiting: { camera: [50, 0, 1], cast: { kael: { x: 28, y: 4, face: AWAY } } },
      stops: { blend: 1.4, camera: [58, -8, 1.35], dark: 0.35, lights: { lamp: { x: 84, y: -34, r: 220, a: 0.8 } } },
      stays: { blend: 1.4, dark: 0.2 },
    },
    script: [{ wait: 2, shot: 'stops' }, { say: 'last', hold: 1 }, { wait: 1.2, shot: 'stays' }],
    rest: 'stays',
  },

  /** The rifle is in his bad hand. To talk, he leaves it on the ground. */
  leal_parley: {
    kind: 'framing', place: 'leal_post', roles: { rifle: { as: 'rifle' }, leal: { as: 'goran_leal' } },
    shots: {
      waiting: { camera: [70, 0, 1], cast: { rifle: { x: 62, y: 16, seen: 0 }, leal: { x: 88, y: 0, face: TO_TRES } } },
      lays: { blend: 0.9, camera: [68, -4, 1.35], dark: 0.35, sound: 'metal', lights: { lamp: { x: 88, y: -34, r: 210, hex: FIRE, a: 0.8 } }, cast: { leal: { pose: 'kneel', act: 1 }, rifle: { seen: 1 } } },
      up: { blend: 0.8, camera: [64, -6, 1.45], dark: 0.42, cast: { leal: { pose: 'idle' } } },
    },
    script: [{ wait: 1, shot: 'lays' }, { say: 0, shot: 'up' }, { say: 'middle' }, { say: 'last', hold: 0.5 }],
  },

  /** He tells it to the road. He turns round once. */
  km9_confession: {
    kind: 'cinematic', place: 'km9', tres: [-44, 10], roles: { post: { as: 'post' }, kael: { as: 'kael' } },
    shots: {
      waiting: { camera: [60, 0, 1], cast: { post: { x: 96, y: -14 }, kael: { x: 56, y: 0, face: AWAY } } },
      road: { blend: 2, camera: [64, -6, 1.3], dark: 0.45, lights: { rain: { x: 70, y: -40, r: 230, hex: COLD, a: 0.75 } } },
      hours: { blend: 3, camera: [72, -8, 1.5], dark: 0.56 },
      dawn: { blend: 1.6, camera: [56, -8, 1.7], dark: 0.66, audio: 'silence' },
      call: { blend: 1.6, camera: [50, -6, 1.45], dark: 0.6 },
      turns: { blend: 1, camera: [14, -6, 1.75], dark: 0.74, cast: { kael: { face: TO_TRES } } },
      shares: { blend: 1.6, camera: [4, -4, 1.6], dark: 0.62, sound: 'exhale', cast: { kael: { x: 4, y: 2 } } },
      back: { blend: 1.4, camera: [60, -6, 1.3], dark: 0.45, cast: { kael: { x: 56, y: 0, face: AWAY } } },
    },
    script: [
      { wait: 1.6, shot: 'road' }, { say: 0 }, { say: 1, shot: 'hours' }, { say: 2 },
      { wait: 1.2, shot: 'dawn' }, { say: 3, hold: 1 },
      { wait: 1.4, shot: 'call' }, { say: 4 }, { say: 5 },
      {
        ask: 'Dos golpes: era yo. Callar también contesta', sec: 10, shot: 'turns',
        yes: [{ wait: 1.8, shot: 'shares' }, { say: 0, hold: 0.6 }, { say: 'last', hold: 1.2 }, { wait: 1.4, shot: 'back' }],
        no: [{ wait: 1.2, shot: 'back' }, { say: 'last', hold: 1 }],
      },
    ],
    rest: 'back',
  },

  nine_open: {
    kind: 'framing', place: 'nine_row', roles: WATCH_ROLES,
    shots: {
      waiting: { camera: [ROW_MIDDLE, 0, 1], cast: FORMED },
      formed: { blend: 1.8, camera: [ROW_MIDDLE, -8, 1.1], dark: 0.45, sound: 'whisper', lights: moon(0.7) },
      asks: { blend: 1.3, camera: [inRow(0), -8, 1.5], dark: 0.58, cast: { [soldier(0)]: { face: TO_TRES } } },
    },
    script: [{ wait: 3, shot: 'formed' }, { say: 'last', shot: 'asks', hold: 1.4 }],
    rest: 'asks',
  },
  nine_relieved: {
    kind: 'cinematic', place: 'nine_row', tres: [4, 20], narrated: true,
    roles: { ...Object.fromEntries(EIGHT.map((i) => [helmet(i), { as: 'helmet' as const, variant: i }])), ...WATCH_ROLES },
    shots: {
      waiting: { camera: [ROW_MIDDLE, 0, 1], cast: { ...each((i) => ({ x: inRow(i), y: 8, seen: 0 }), helmet), ...FORMED, [soldier(0)]: { ...FORMED[soldier(0)], face: TO_TRES } } },
      formed: { blend: 1.4, camera: [inRow(1), -8, 1.3], dark: 0.55, audio: 'silence', lights: moon(0.7) },
      ...RELIEF_SHOTS,
      helmets: { blend: 2.4, camera: [ROW_MIDDLE, 0, 1.05], dark: 0.5 },
    },
    script: [{ wait: 1.2, shot: 'formed' }, ...EIGHT.flatMap(relief), { wait: 2.6, shot: 'helmets' }, { say: 'last', hold: 1.2 }],
    rest: 'helmets',
  },
  /** They set off and ask how far it is. Kael puts them in step and does not look at you. */
  nine_enlisted: {
    kind: 'framing', place: 'nine_row', roles: { ...WATCH_ROLES, kael: { as: 'kael' } },
    shots: {
      waiting: { camera: [ROW_MIDDLE, 0, 1], cast: { ...FORMED, kael: { x: inRow(4), y: 44, face: AWAY, seen: 0 } } },
      kael: { blend: 1.4, camera: [ROW_MIDDLE, 0, 1.2], dark: 0.4, lights: moon(0.7), cast: { kael: { seen: 1 } } },
      march: { blend: 3.2, wave: 0.16, camera: [ROW_MIDDLE + 60, 0, 1.1], sound: 'metal', cast: { ...each((i) => ({ x: inRow(i) + 130, face: AWAY, seen: 0 })), kael: { x: inRow(4) + 130, seen: 0 } } },
    },
    script: [{ wait: 1.6, shot: 'kael' }, { say: 0 }, { wait: 4.6, shot: 'march' }],
  },
  /** They straighten the rifle and go on waiting. */
  nine_deceived: {
    kind: 'framing', place: 'nine_row', roles: WATCH_ROLES, byRadio: ['kael'],
    shots: {
      waiting: { camera: [ROW_MIDDLE, 0, 1], cast: FORMED },
      hears: { blend: 1.3, camera: [inRow(2), -8, 1.3], dark: 0.45, lights: moon(0.7) },
      straight: { blend: 0.5, wave: 0.14, camera: [ROW_MIDDLE, -8, 1.1], dark: 0.55, sound: 'metal', cast: each(() => ({ act: 0 })) },
      guard: { blend: 1.4, dark: 0.3, lights: moon(0.3) },
    },
    script: [{ say: 0, shot: 'hears', hold: 0.6 }, { wait: 2.6, shot: 'straight' }, { wait: 1.2, shot: 'guard' }],
    rest: 'guard',
  },

  ada_rests: { kind: 'cinematic', place: 'ada', tres: [-112, 26], roles: ADA_ROLES, shots: ADA_SHOTS, script: ADA_SCRIPT },
  /** The nine are at rest too. He takes the earpiece off: there is nobody left to call. */
  ada_last_order: {
    kind: 'cinematic', place: 'ada', tres: [-112, 26], roles: { post: { as: 'post' }, earpiece: { as: 'earpiece' }, ...ADA_ROLES },
    shots: {
      ...ADA_SHOTS,
      falls: { ...ADA_SHOTS.falls, cast: { post: { x: 62, y: -18 }, earpiece: { x: 62, y: -12, seen: 0 }, ...ADA_SHOTS.falls.cast } },
      to_post: { blend: 2.2, camera: [22, -20, 1.4], dark: 0.5, cast: { kael: { x: 36, y: -4 } } },
      hangs: { blend: 0.8, camera: [34, -24, 1.7], dark: 0.62, sound: 'metal', cast: { earpiece: { seen: 1 } } },
      nobody: { blend: 3, camera: [10, -10, 1.1], dark: 0.5, sound: 'exhale', cast: { kael: { face: TO_TRES } } },
    },
    script: [...ADA_SCRIPT, { wait: 2.4, shot: 'to_post' }, { wait: 1.4, shot: 'hangs' }, { say: 5, hold: 1.2 }, { wait: 3.2, shot: 'nobody' }, { say: 'last', hold: 1.2 }],
    rest: 'nobody',
  },
  /** Nobody answers her, and all the lamps go at once. */
  ada_finished: {
    kind: 'framing', place: 'ada', roles: { ada: { as: 'ada' } },
    shots: {
      falls: { camera: [0, -30, 1], cast: { ada: { x: 0, y: 0, face: TO_TRES, pose: 'kneel', act: 0 } } },
      listens: { blend: 1.2, camera: [0, -36, 1.25], dark: 0.5, audio: 'silence', lights: { lamps: { x: 0, y: -60, r: 290, hex: FIRE, a: 0.9 } } },
      dark: { blend: 0.35, dark: 0.8, sound: 'lamps_die', lights: { lamps: { a: 0 } }, cast: { ada: { act: 1 } } },
      gone: { blend: 1.8, dark: 0.5, cast: { ada: { seen: 0 } } },
    },
    script: [{ say: 'last', shot: 'listens', hold: 1 }, { wait: 1.6, shot: 'dark' }, { wait: 1.8, shot: 'gone' }],
  },
};
