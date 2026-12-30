/**
 * Rooms of the connected maps with a place of their own: ground by zones, tall walls, machinery and things that react
 * to the fight. Everything here is in cells or world px of the LDtk sector with the same id.
 */
export type GroundKind = 'cobble' | 'concrete' | 'mud' | 'plank' | 'plate';

export interface GroundZone {
  readonly kind: GroundKind;
  /** Outline in world px, [x0, y0, x1, y1, ...]. Later zones cover the earlier ones. */
  readonly outline: readonly number[];
}

/** A wagon on rails inside a pit. Parked it is a bridge with its load as cover; a lever sends it to the other stop. */
export interface WagonTrack {
  readonly row: number;
  readonly rows: number;
  readonly cols: number;
  /** Column of the left end of the wagon at each stop. */
  readonly stops: readonly [number, number];
  readonly speedPxPerSec: number;
  readonly levers: readonly { readonly x: number; readonly y: number }[];
}

/** A gantry over the yard. Its two legs are the wall cells `legCells`. */
export interface CraneDef {
  readonly legCells: readonly [readonly [number, number], readonly [number, number]];
  /** Point of the floor under the hook. */
  readonly hook: { readonly x: number; readonly y: number };
}

export type WallDecorKind = 'window' | 'pipe' | 'sign' | 'vent';

export interface YardDef {
  readonly ground: GroundKind;
  readonly zones: readonly GroundZone[];
  readonly wagon: WagonTrack;
  readonly crane: CraneDef;
  readonly barrels: readonly { readonly x: number; readonly y: number }[];
  /** On the face of the wall whose foot is at `row`. */
  readonly wallDecor: readonly { readonly kind: WallDecorKind; readonly col: number; readonly row: number; readonly text?: string }[];
  /** Loose flat things people walk over. */
  readonly litter: readonly { readonly kind: 'shells' | 'bags' | 'tarp' | 'rubble'; readonly x: number; readonly y: number }[];
}

export const PATIO_MUNICION_ID = 'bastion_b2_patio_municion';

export const REGION_YARDS: Readonly<Record<string, YardDef>> = {
  [PATIO_MUNICION_ID]: {
    ground: 'cobble',
    zones: [
      // North: the timber loading dock under the crane
      { kind: 'plank', outline: [512, 58, 1152, 58, 1152, 268, 1050, 282, 620, 282, 512, 262] },
      // The storeroom's own floor, to the west
      { kind: 'concrete', outline: [120, 180, 380, 180, 396, 420, 330, 470, 120, 460] },
      // The battery's platform, to the east
      { kind: 'concrete', outline: [1290, 180, 1560, 180, 1560, 430, 1330, 430, 1284, 380] },
      // Steel around the trench
      { kind: 'plate', outline: [448, 448, 1216, 448, 1216, 704, 448, 704] },
      // South: nobody ever paved it
      { kind: 'mud', outline: [250, 800, 420, 772, 640, 800, 860, 776, 1080, 806, 1300, 768, 1440, 806, 1440, 1110, 250, 1110] },
    ],
    wagon: { row: 8, rows: 2, cols: 3, stops: [9, 14], speedPxPerSec: 150, levers: [{ x: 960, y: 476 }, { x: 704, y: 704 }] },
    crane: { legCells: [[7, 6], [18, 6]], hook: { x: 832, y: 430 } },
    barrels: [
      { x: 560, y: 380 }, { x: 596, y: 398 }, { x: 1010, y: 404 }, { x: 1330, y: 610 }, { x: 1362, y: 632 },
      { x: 330, y: 610 }, { x: 860, y: 806 }, { x: 1290, y: 850 },
    ],
    wallDecor: [
      { kind: 'window', col: 9, row: 0 }, { kind: 'sign', col: 10, row: 0, text: 'MUNICIÓN' }, { kind: 'vent', col: 15, row: 0 }, { kind: 'window', col: 16, row: 0 },
      { kind: 'pipe', col: 8, row: 1 }, { kind: 'pipe', col: 17, row: 1 },
      { kind: 'sign', col: 5, row: 2, text: 'B-2' }, { kind: 'window', col: 20, row: 2 }, { kind: 'vent', col: 3, row: 2 }, { kind: 'sign', col: 22, row: 2, text: 'BATERÍA I' },
      { kind: 'vent', col: 6, row: 3 },
    ],
    litter: [
      { kind: 'rubble', x: 640, y: 190 }, { kind: 'shells', x: 1010, y: 160 }, { kind: 'tarp', x: 1100, y: 238 }, { kind: 'rubble', x: 1470, y: 460 },
      { kind: 'bags', x: 170, y: 700 }, { kind: 'shells', x: 420, y: 250 }, { kind: 'bags', x: 1500, y: 780 }, { kind: 'tarp', x: 420, y: 930 }, { kind: 'shells', x: 1290, y: 930 },
    ],
  },
};
