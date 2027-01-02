/**
 * The line: whoever stands at your side without walking with you (`docs/archive/ENTREGA_DEPOSITO.md`). Soldiers of the
 * Tide, of the Pact and of the Vigil in the queue of the furnace, under the fallen roof of Act 3 and in the Deposito.
 * Pure static data: the rules run in `systems/lineSoldiers.ts`.
 */
export const LINE_KINDS = [
  'orillero', 'acompasador', 'mudo', 'pacto', 'nueve', 'vigilia',
  'kael', 'yhara', 'ithe', 'veyra', 'ilsa', 'teo', 'brun',
] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export type LineSide = 'marea' | 'pacto' | 'vigilia';

export interface LineKindDef {
  readonly side: LineSide;
  readonly radius: number;
  /** Only somebody you know by name has one over the head. */
  readonly callsign?: string;
  /** Who speaks when they say something (`storyLinePlayer.ts`). */
  readonly speaker?: string;
  /** The nine do not breathe, and nobody can get them up again. */
  readonly isDead?: true;
}

export const LINE_KIND_MAP: Readonly<Record<LineKind, LineKindDef>> = {
  orillero: { side: 'marea', radius: 16 },
  acompasador: { side: 'marea', radius: 17 },
  mudo: { side: 'marea', radius: 16 },
  pacto: { side: 'pacto', radius: 14 },
  nueve: { side: 'pacto', radius: 14, isDead: true },
  vigilia: { side: 'vigilia', radius: 14 },
  kael: { side: 'pacto', radius: 15, callsign: 'KAEL', speaker: 'kael' },
  yhara: { side: 'marea', radius: 15, callsign: 'YHARA', speaker: 'yhara' },
  ithe: { side: 'marea', radius: 16, callsign: 'ITHE' },
  veyra: { side: 'vigilia', radius: 15, callsign: 'VEYRA', speaker: 'veyra' },
  ilsa: { side: 'pacto', radius: 14, callsign: 'ILSA', speaker: 'ilsa' },
  teo: { side: 'pacto', radius: 14, callsign: 'TEO', speaker: 'teo' },
  brun: { side: 'pacto', radius: 14, callsign: 'BRUN', speaker: 'brun' },
};

export const isLineKind = (v: unknown): v is LineKind => typeof v === 'string' && v in LINE_KIND_MAP;

export const LINE_RULES = {
  walkPx: 96,
  runPx: 190,
  pathEverySec: 0.6,
  lostSec: 3,
  /** They shoot little and badly: what they give you is that somebody else is being shot at. */
  shotEverySec: 2.6,
  shotRangePx: 430,
  shotDamage: 12,
  hitsOneOf: 3,
  tracerSec: 0.09,
  /** A player's round this close to somebody of the line was for them. */
  struckPx: 18,
  fadeSec: 0.6,
} as const;

/** What stands or lies on the floor with them. */
export const LINE_PROP_KINDS = ['fire_mouth', 'body', 'rubble', 'place', 'tower', 'crate', 'lantern'] as const;
export type LinePropKind = (typeof LINE_PROP_KINDS)[number];
/** Whose cloth a body wears. */
export type LineCloth = 'sahri' | 'pact';
