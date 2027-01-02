/** Scenes of the Citadel that are seen in the room. What each one leaves is in `docs/archive/ENTREGA_ESCENAS.md`. */
import { ELEMENTAL_LIGHT_HEX } from '../visualPalette';
import type { SquadAllyId } from '../squadAllies';
import type { StageDef, StageRole, StageSpot, StageStep } from './stageTypes';

const COLD = ELEMENTAL_LIGHT_HEX.frost;
const GLASS = ELEMENTAL_LIGHT_HEX.void;
const AWAY = 0;
const TO_TRES = Math.PI;

/** Two rows of the cloister. Those who lie there died a while ago. */
const CLOISTER_BEDS: Readonly<Record<string, StageSpot>> = {
  bed1: { x: -44, y: -78 }, bed2: { x: 52, y: -84 }, bed3: { x: 148, y: -78 },
  bed4: { x: 20, y: 78 }, bed5: { x: 116, y: 84 }, bed6: { x: 212, y: 74 },
};
const beds = (act: number): Record<string, Partial<StageSpot>> => Object.fromEntries(Object.keys(CLOISTER_BEDS).map((id) => [id, { act }]));

/** Whoever you lost at the gate, standing in front of it and thanking you for what did not happen. */
const wrongMemory = (id: SquadAllyId): StageDef => ({
  kind: 'framing', place: 'wrong_gate', roles: { gate: { as: 'gate' }, friend: { as: id } },
  shots: {
    waiting: { camera: [70, -20, 1], cast: { gate: { x: 104, y: -26 }, friend: { x: 92, y: 0, face: AWAY, seen: 0 } } },
    there: { blend: 1.6, camera: [76, -18, 1.35], dark: 0.45, sound: 'whisper', lights: { gate: { x: 100, y: -50, r: 210, hex: GLASS, a: 0.9 } }, cast: { friend: { seen: 1, face: TO_TRES } } },
    thanks: { blend: 1.2, camera: [60, -14, 1.5], dark: 0.55, cast: { friend: { x: 74 } } },
    gone: { blend: 1.6, dark: 0.3, lights: { gate: { a: 0.3 } }, cast: { friend: { seen: 0, x: 92, face: AWAY } } },
  },
  script: [{ wait: 2, shot: 'there' }, { say: 'last', shot: 'thanks', hold: 1.2 }, { wait: 2, shot: 'gone' }],
  rest: 'gone',
});

const NERA_ROLES: Readonly<Record<string, StageRole>> = { gate: { as: 'gate' }, tape: { as: 'tape' }, nera: { as: 'nera' } };
const neraWaits: Readonly<Record<string, StageSpot>> = { gate: { x: 116, y: -24 }, tape: { x: 52, y: 12, act: 1 }, nera: { x: 78, y: 0, face: AWAY, pose: 'kneel' } };
const neraLight = { lamp: { x: 84, y: -34, r: 220, hex: COLD, a: 0.85 } };
/** She has measured that door more times than she remembers. What you choose is what happens to the tape. */
const neraEnds = (shot: StageDef['shots'][string], script: readonly StageStep[]): StageDef => ({
  kind: 'framing', place: 'nera_gate', roles: NERA_ROLES, byRadio: ['orin'],
  shots: {
    waiting: { camera: [70, -8, 1], cast: { ...neraWaits, nera: { ...neraWaits.nera, pose: 'idle', face: TO_TRES } } },
    looks: { blend: 1.1, camera: [70, -12, 1.4], dark: 0.5, lights: neraLight },
    ends: shot,
  },
  script, rest: 'ends',
});

export const ACT3_STAGES: Readonly<Record<string, StageDef>> = {
  /** She says «mi mesa» and every covered hand goes to the neck: what you do when you wake up. */
  mara_confession: {
    kind: 'cinematic', place: 'cloister_beds', tres: [-58, 6],
    roles: {
      ...Object.fromEntries(Object.keys(CLOISTER_BEDS).map((id, variant) => [id, { as: 'bed' as const, variant }])),
      lamp: { as: 'table_lamp' }, mara: { as: 'mara' },
    },
    shots: {
      waiting: { camera: [60, 0, 1], cast: { ...CLOISTER_BEDS, lamp: { x: 158, y: -8, act: 1 }, mara: { x: 96, y: 0, face: AWAY } } },
      watch: { blend: 1.6, camera: [54, 0, 1.4], dark: 0.42, lights: { lamp: { x: 158, y: -34, r: 210, a: 1 } }, cast: { mara: { x: 88, face: TO_TRES } } },
      voice: { blend: 2, camera: [92, 0, 1.24], dark: 0.55, cast: { mara: { x: 100, face: AWAY } } },
      hands: { blend: 0.55, camera: [86, 0, 1.34], dark: 0.64, audio: 'silence', sound: 'exhale', cast: beds(1),
        lights: { back: { x: 52, y: -92, r: 190, hex: COLD, a: 0.6 }, front: { x: 116, y: 70, r: 190, hex: COLD, a: 0.6 } } },
      truth: { blend: 1.4, camera: [40, -6, 1.85], dark: 0.68, lights: { lamp: { a: 0.9 }, back: { a: 0.45 }, front: { a: 0.45 } }, cast: { mara: { x: 62, face: TO_TRES } } },
      after: { blend: 1.8, camera: [86, 0, 1.2], dark: 0.4, cast: { ...beds(0), mara: { x: 236, y: 2, seen: 0 } } },
    },
    script: [
      { wait: 1.2, shot: 'watch' },
      { say: 0 },
      { say: 1, shot: 'voice' },
      { say: 2 },
      { wait: 2.4, shot: 'hands' },
      { say: 'last', shot: 'truth', hold: 0.8 },
      { wait: 1.8, shot: 'after' },
    ],
    rest: 'after',
  },

  wrong_memory_ilsa: wrongMemory('ilsa'),
  wrong_memory_teo: wrongMemory('teo'),

  /** He talks to nobody. He lifts the lantern and there is somebody. */
  anhel_joins: {
    kind: 'cinematic', place: 'anhel_bench', tres: [-60, 10], names: { echo: 'Un hombre sin sombrero' },
    roles: { hat: { as: 'hat_echo' }, anhel: { as: 'anhel' } },
    shots: {
      waiting: { camera: [70, 0, 1], cast: { anhel: { x: 60, y: 0, face: AWAY, pose: 'rest', act: 0 }, hat: { x: 138, y: -6, face: TO_TRES, seen: 0 } } },
      talks: { blend: 1.8, camera: [66, -6, 1.35], dark: 0.6 },
      lantern: { blend: 1.1, camera: [94, -8, 1.5], dark: 0.68, audio: 'silence', sound: 'lamp_on', lights: { lantern: { x: 74, y: -30, r: 230, a: 1 } }, cast: { anhel: { act: 1 }, hat: { seen: 0.85 } } },
      greets: { blend: 1.3, camera: [34, -6, 1.5], dark: 0.6, cast: { anhel: { face: TO_TRES } } },
      faces: { blend: 1.5, camera: [98, -8, 1.65], dark: 0.72, cast: { anhel: { face: AWAY } } },
      stands: { blend: 1.3, camera: [40, -6, 1.35], dark: 0.45, sound: 'exhale', cast: { anhel: { pose: 'idle', face: TO_TRES, x: 46 }, hat: { seen: 0 } } },
    },
    script: [
      { wait: 1, shot: 'talks' }, { say: 0 },
      { wait: 1.6, shot: 'lantern' }, { say: 1, hold: 0.6 },
      { say: 2, shot: 'greets' }, { say: 3, shot: 'faces', hold: 1 },
      { wait: 1.2, shot: 'stands' }, { say: 'last', hold: 0.6 },
    ],
  },

  /** The one who lowers the weapon first is her. */
  veyra_parley: {
    kind: 'framing', place: 'veyra_cloister', roles: { veyra: { as: 'veyra' } },
    shots: {
      waiting: { camera: [90, 0, 1], cast: { veyra: { x: 126, y: 0, face: TO_TRES, pose: 'charge' } } },
      aims: { blend: 1, camera: [70, -6, 1.2], dark: 0.35, lights: { cord: { x: 126, y: -30, r: 190, hex: COLD, a: 0.8 } } },
      lowers: { blend: 0.9, camera: [80, -6, 1.35], sound: 'metal', cast: { veyra: { pose: 'idle', act: 1 } } },
      leaves: { blend: 1.8, dark: 0.15, lights: { cord: { a: 0 } }, cast: { veyra: { x: 210, act: 1, face: AWAY, seen: 0 } } },
    },
    script: [{ say: 0, shot: 'aims' }, { wait: 0.9, shot: 'lowers' }, { say: 'middle' }, { say: 'last', hold: 0.5 }, { wait: 1.6, shot: 'leaves' }],
  },

  /** Your shape is not in the glass: it stands at your side and looks where you look. */
  first_echo_mirror: {
    kind: 'cinematic', place: 'empty_mirror', tres: [-30, 16],
    roles: { glass: { as: 'glass', variant: 1 }, echo: { as: 'tres_echo' } },
    shots: {
      waiting: { camera: [50, -10, 1], cast: { glass: { x: 92, y: -6 }, echo: { x: -34, y: -28, face: AWAY, seen: 0 } } },
      nobody: { blend: 1.8, camera: [56, -16, 1.45], dark: 0.55, lights: { glass: { x: 92, y: -44, r: 210, hex: COLD, a: 0.9 } } },
      beside: { blend: 1.6, camera: [14, -12, 1.55], dark: 0.66, audio: 'silence', sound: 'exhale', lights: { glass: { a: 0.7 } }, cast: { echo: { seen: 0.9 } } },
      asked: { blend: 1.8, camera: [0, -12, 1.95], dark: 0.78, lights: { glass: { a: 0.45 } } },
      turns: { blend: 0.8, cast: { echo: { face: Math.PI / 2 } } },
      gone: { blend: 1.8, camera: [56, -16, 1.4], dark: 0.5, lights: { glass: { a: 0.9 } }, cast: { echo: { seen: 0 } } },
    },
    script: [
      { wait: 2.4, shot: 'nobody' }, { wait: 1.6, shot: 'beside' }, { say: 0, hold: 0.6 }, { say: 1 },
      {
        ask: 'Dos golpes: sí. Callar también contesta', sec: 9, shot: 'asked',
        yes: [{ wait: 1, shot: 'turns' }, { say: 0, hold: 0.5 }, { wait: 1.4, shot: 'gone' }, { say: 'last', hold: 1.2 }],
        no: [{ say: 0, hold: 0.5 }, { wait: 1.4, shot: 'gone' }, { say: 'last', hold: 1.2 }],
      },
    ],
    rest: 'gone',
  },

  nera_opens: {
    kind: 'framing', place: 'nera_gate', roles: NERA_ROLES, byRadio: ['orin'],
    shots: {
      waiting: { camera: [70, -8, 1], cast: neraWaits },
      measures: { blend: 1.3, camera: [74, -12, 1.35], dark: 0.45, lights: neraLight },
      up: { blend: 0.8, cast: { nera: { pose: 'idle' } } },
      asks: { blend: 1, camera: [56, -12, 1.5], dark: 0.55, cast: { nera: { face: TO_TRES } } },
    },
    script: [{ wait: 0.8, shot: 'measures' }, { say: 0 }, { say: 1, shot: 'up' }, { say: 2, shot: 'asks' }, { say: 'last', hold: 0.6 }],
    rest: 'asks',
  },
  nera_delivered: neraEnds(
    { blend: 1.8, sound: 'whisper', dark: 0.35, lights: { lamp: { a: 0 } }, cast: { tape: { act: 0, seen: 0 }, nera: { x: 6, y: 8, seen: 0 } } },
    [{ say: 0, shot: 'looks' }, { wait: 2, shot: 'ends' }, { say: 'last', hold: 0.6 }],
  ),
  nera_rested: neraEnds(
    { blend: 2.2, sound: 'exhale', dark: 0.4, lights: { lamp: { a: 0.4 } }, cast: { nera: { seen: 0 } } },
    [{ say: 0, shot: 'looks' }, { say: 'middle' }, { say: 'last', hold: 0.5 }, { wait: 2.2, shot: 'ends' }],
  ),
  nera_severed: neraEnds(
    { blend: 0.5, sound: 'lamp_off', dark: 0.82, lights: { lamp: { a: 0.12 } }, cast: { nera: { face: AWAY } } },
    [{ say: 0, shot: 'looks' }, { wait: 1.4, shot: 'ends' }, { say: 'last', hold: 1 }],
  ),

  /** There was nobody inside. Every pane shows the same table and two chairs. */
  sovereign_falls: {
    kind: 'framing', place: 'sovereign', byRadio: ['mara'],
    roles: Object.fromEntries([0, 1, 2, 3, 4].map((variant) => [`glass${variant + 1}`, { as: 'glass' as const, variant }])),
    shots: {
      breaks: { camera: [0, -30, 1], cast: Object.fromEntries(([[-120, -4], [-62, -28], [0, -36], [62, -28], [120, -4]] as const).map(([x, y], i) => [`glass${i + 1}`, { x, y, seen: 0 }])) },
      panes: { blend: 0.9, wave: 0.35, camera: [0, -44, 1.15], dark: 0.5, audio: 'silence', sound: 'metal', lights: { table: { x: 0, y: -60, r: 260, hex: COLD, a: 0.7 } }, cast: Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`glass${i}`, { seen: 1 }])) },
      table: { blend: 1.4, wave: 0.25, camera: [0, -50, 1.35], dark: 0.62, cast: Object.fromEntries([1, 2, 3, 4, 5].map((i) => [`glass${i}`, { act: 1 }])) },
    },
    script: [{ wait: 2.6, shot: 'panes' }, { wait: 2.8, shot: 'table' }, { say: 'last', hold: 1.4 }],
    rest: 'table',
  },
};
