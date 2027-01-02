/**
 * What the rooms of the connected maps are made of. A theme is a place of the story (the wall, the foundry, the glass
 * citadel, the Salinar, the house at the end); a room picks its theme, its own floors and how they are laid out
 * (`regionRooms.ts`). The distance to the front decides the material: `docs/design/DIRECCION.md`.
 */
import { ACT1_LAMP_AMBER_HEX, PROP_GLOW_HEX, type TILE_HEX } from './visualPalette';

export type TileKind = keyof typeof TILE_HEX;
/** How the floors of a room are laid out, always from its real doors. */
export type FloorPlan = 'cross' | 'plaza' | 'nave' | 'halves' | 'bands' | 'ring';
export type WallEdge = 'bags' | 'pipes' | 'needles' | 'corn' | 'cornice' | 'stones' | 'wire' | 'ribs';
export type PitKind = 'trench' | 'melt' | 'flood' | 'frostvoid' | 'night';
export type CoverSet = 'war' | 'foundry' | 'stone' | 'glass' | 'road' | 'home' | 'table' | 'front' | 'hospital' | 'port' | 'ancient';
/** Light of the lamps of each place: what the floor gets is what the lamp gives. */
export const LAMP_LIGHT_HEX: Readonly<Record<CoverSet, string>> = {
  war: ACT1_LAMP_AMBER_HEX, foundry: PROP_GLOW_HEX.flame, stone: PROP_GLOW_HEX.flameCore, glass: PROP_GLOW_HEX.rune, road: ACT1_LAMP_AMBER_HEX, home: PROP_GLOW_HEX.flameCore, table: PROP_GLOW_HEX.flameCore,
  front: PROP_GLOW_HEX.flameCore, hospital: PROP_GLOW_HEX.flameCore, port: ACT1_LAMP_AMBER_HEX, ancient: PROP_GLOW_HEX.flameCore,
};
export type WallDecorKind =
  | 'window' | 'pipe' | 'sign' | 'vent' | 'furnace' | 'gauge' | 'chain' | 'grille' | 'moss' | 'needles' | 'frost_window'
  | 'boards' | 'wire' | 'home_window' | 'portrait' | 'shelf' | 'clock' | 'hatch' | 'junction' | 'triage' | 'porthole' | 'niche';
export type LitterKind =
  | 'shells' | 'bags' | 'tarp' | 'rubble' | 'scrap' | 'ingots' | 'stones' | 'reeds' | 'shards' | 'drift' | 'suitcase' | 'wheel'
  | 'husks' | 'shoes' | 'letters' | 'plates' | 'toy' | 'belts' | 'bandages' | 'nets';
export type FloorMarkKind = 'rails' | 'crater' | 'drain' | 'cables' | 'ruts' | 'footprints' | 'rows' | 'rug' | 'number' | 'inlay';

export interface FloorMark {
  readonly kind: FloorMarkKind;
  /** In cells: where it starts, and where it ends when it is a line. */
  readonly at: readonly [number, number];
  readonly to?: readonly [number, number];
  readonly text?: string;
}

export interface RegionTheme {
  readonly ground: TileKind;
  readonly path: TileKind;
  readonly patches: readonly TileKind[];
  readonly top: TileKind;
  readonly face: TileKind;
  readonly trim: TileKind;
  readonly bridge: TileKind;
  readonly edge: WallEdge;
  readonly pit: PitKind;
  readonly cover: CoverSet;
  readonly decor: readonly WallDecorKind[];
  readonly litter: readonly LitterKind[];
}

export type RoomSide = 'n' | 'e' | 's' | 'w';
/** The war moved and left one place inside another: a ward in a hull, a bunker in a school. */
export interface Breach {
  readonly theme: RegionTheme;
  readonly side: RoomSide;
  /** Share of the room it takes, 0 to 1. */
  readonly reach: number;
}

export interface RoomLook extends RegionTheme {
  readonly plan: FloorPlan;
  readonly marks: readonly FloorMark[];
  /** Another place that got into this one. */
  readonly breach?: Breach;
  /** Words painted on the north wall. */
  readonly sign?: string;
  /** Optional rationale when non-civil rooms use domestic materials (wood/cobble/brick). */
  readonly materialReason?: string;
}

const THEMES = {
  // The line: concrete, mud and patched sheet metal
  bastion: {
    ground: 'concrete', path: 'corrugated', patches: ['mud', 'plate'], top: 'roof', face: 'concrete', trim: 'concrete', bridge: 'plate',
    edge: 'bags', pit: 'trench', cover: 'war', decor: ['window', 'pipe', 'vent', 'junction'], litter: ['shells', 'bags', 'tarp', 'rubble'],
  },
  // As far as the Pact got: the best it had, broken
  vanguard: {
    ground: 'armor', path: 'plate', patches: ['concrete', 'mud'], top: 'roof', face: 'bulkhead', trim: 'armor', bridge: 'plate',
    edge: 'wire', pit: 'trench', cover: 'front', decor: ['hatch', 'junction', 'vent'], litter: ['belts', 'shells', 'scrap', 'belts'],
  },
  hospital: {
    ground: 'tile', path: 'concrete', patches: ['tile', 'mud'], top: 'roof', face: 'tilewall', trim: 'concrete', bridge: 'plate',
    edge: 'pipes', pit: 'trench', cover: 'hospital', decor: ['triage', 'window', 'pipe', 'triage'], litter: ['bandages', 'letters', 'bandages', 'shoes'],
  },
  // What the sea left when it went
  port: {
    ground: 'seabed', path: 'plate', patches: ['mud', 'hull'], top: 'hull', face: 'hull', trim: 'ironwall', bridge: 'plate',
    edge: 'pipes', pit: 'flood', cover: 'port', decor: ['porthole', 'chain', 'hatch', 'porthole'], litter: ['nets', 'scrap', 'stones', 'nets'],
  },
  // Where people live: the only place with wood of its own
  civil: {
    ground: 'parquet', path: 'tile', patches: ['ash', 'parquet'], top: 'roof', face: 'wallpaper', trim: 'plank', bridge: 'plank',
    edge: 'cornice', pit: 'trench', cover: 'home', decor: ['boards', 'portrait', 'shelf', 'clock'], litter: ['toy', 'plates', 'shoes', 'letters', 'rubble'],
  },
  // Under everything else. It has no lights and it still moves
  ancient: {
    ground: 'basalt', path: 'basalt', patches: ['ash', 'basalt'], top: 'basalt', face: 'bone', trim: 'basalt', bridge: 'basalt',
    edge: 'ribs', pit: 'night', cover: 'ancient', decor: ['niche'], litter: ['stones', 'rubble'],
  },
  foundry: {
    ground: 'firebrick', path: 'plate', patches: ['slag', 'plate'], top: 'roof', face: 'ironwall', trim: 'plate', bridge: 'plate',
    edge: 'pipes', pit: 'melt', cover: 'foundry', decor: ['furnace', 'gauge', 'chain', 'pipe'], litter: ['scrap', 'ingots', 'rubble'],
  },
  aqueduct: {
    ground: 'ashlar', path: 'concrete', patches: ['mud', 'ashlar'], top: 'ashlar', face: 'ashlar', trim: 'concrete', bridge: 'plate',
    edge: 'stones', pit: 'flood', cover: 'stone', decor: ['grille', 'moss', 'moss', 'pipe'], litter: ['stones', 'reeds', 'rubble'],
  },
  citadel: {
    ground: 'frost', path: 'pane', patches: ['frost', 'shard'], top: 'shard', face: 'shard', trim: 'frost', bridge: 'pane',
    edge: 'needles', pit: 'frostvoid', cover: 'glass', decor: ['needles', 'frost_window', 'needles'], litter: ['shards', 'drift', 'drift'],
  },
  salinar: {
    ground: 'furrow', path: 'asphalt', patches: ['ash', 'mud'], top: 'corn', face: 'stalks', trim: 'mud', bridge: 'corrugated',
    edge: 'corn', pit: 'trench', cover: 'road', decor: ['wire', 'boards'], litter: ['suitcase', 'wheel', 'husks', 'husks', 'shoes'],
  },
  works: {
    ground: 'asphalt', path: 'plate', patches: ['ash', 'mud'], top: 'roof', face: 'corrugated', trim: 'concrete', bridge: 'plate',
    edge: 'pipes', pit: 'flood', cover: 'road', decor: ['pipe', 'boards', 'gauge', 'window'], litter: ['scrap', 'husks', 'rubble', 'shoes'],
  },
  house: {
    ground: 'parquet', path: 'carpet', patches: ['marble', 'parquet'], top: 'roof', face: 'wallpaper', trim: 'plank', bridge: 'marble',
    edge: 'cornice', pit: 'night', cover: 'home', decor: ['home_window', 'portrait', 'shelf', 'home_window', 'clock'], litter: ['letters', 'plates', 'toy'],
  },
} as const satisfies Readonly<Record<string, RegionTheme>>;

export type ThemeId = keyof typeof THEMES;
/** `place:side:percent of the room`. */
export type BreachText = `${ThemeId}:${RoomSide}:${number}`;
type Own = Partial<Omit<RoomLook, 'plan'>>;

export const makeLook = (theme: ThemeId, plan: FloorPlan, own: Own = {}): RoomLook => ({ marks: [], ...THEMES[theme], plan, ...own });
export const floorMark = (kind: FloorMarkKind, at: readonly [number, number], to?: readonly [number, number], text?: string): FloorMark => ({ kind, at, ...(to && { to }), ...(text && { text }) });

export function parseBreach(text: BreachText): Breach {
  const [theme, side, percent] = text.split(':') as [ThemeId, RoomSide, string];
  return { theme: THEMES[theme], side, reach: Number(percent) / 100 };
}
