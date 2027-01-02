/** Scenes of the Citadel that are seen in the room. What each one leaves is in `docs/archive/ENTREGA_ESCENAS.md`. */
import { ELEMENTAL_LIGHT_HEX } from '../visualPalette';
import type { StageDef, StageSpot } from './stageTypes';

const COLD = ELEMENTAL_LIGHT_HEX.frost;
const AWAY = 0;
const TO_TRES = Math.PI;

/** Two rows of the cloister. Those who lie there died a while ago. */
const CLOISTER_BEDS: Readonly<Record<string, StageSpot>> = {
  bed1: { x: -44, y: -78 }, bed2: { x: 52, y: -84 }, bed3: { x: 148, y: -78 },
  bed4: { x: 20, y: 78 }, bed5: { x: 116, y: 84 }, bed6: { x: 212, y: 74 },
};
const beds = (act: number): Record<string, Partial<StageSpot>> => Object.fromEntries(Object.keys(CLOISTER_BEDS).map((id) => [id, { act }]));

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
        lights: { back: { x: 52, y: -92, r: 190, hex: COLD, a: 0.95 }, front: { x: 116, y: 70, r: 190, hex: COLD, a: 0.95 } } },
      truth: { blend: 1.4, camera: [40, -6, 1.85], dark: 0.68, lights: { lamp: { a: 0.9 }, back: { a: 0.6 }, front: { a: 0.6 } }, cast: { mara: { x: 62, face: TO_TRES } } },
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
};
