/**
 * What the rooms of the connected maps are made of. A theme is a place of the story (the wall, the foundry, the glass
 * citadel, the Salinar, the house at the end); a room picks its theme, its own floors and how they are laid out.
 */
import { ACT1_LAMP_AMBER_HEX, PROP_GLOW_HEX, type TILE_HEX } from './visualPalette';

export type TileKind = keyof typeof TILE_HEX;
/** How the floors of a room are laid out, always from its real doors. */
export type FloorPlan = 'cross' | 'plaza' | 'nave' | 'halves' | 'bands' | 'ring';
export type WallEdge = 'bags' | 'pipes' | 'needles' | 'corn' | 'cornice' | 'stones';
export type PitKind = 'trench' | 'melt' | 'flood' | 'frostvoid' | 'night';
export type CoverSet = 'war' | 'foundry' | 'stone' | 'glass' | 'road' | 'home' | 'table';
/** Light of the lamps of each place: what the floor gets is what the lamp gives. */
export const LAMP_LIGHT_HEX: Readonly<Record<CoverSet, string>> = {
  war: ACT1_LAMP_AMBER_HEX, foundry: PROP_GLOW_HEX.flame, stone: PROP_GLOW_HEX.flameCore, glass: PROP_GLOW_HEX.rune, road: ACT1_LAMP_AMBER_HEX, home: PROP_GLOW_HEX.flameCore, table: PROP_GLOW_HEX.flameCore,
};
export type WallDecorKind =
  | 'window' | 'pipe' | 'sign' | 'vent' | 'furnace' | 'gauge' | 'chain' | 'grille' | 'moss' | 'needles' | 'frost_window'
  | 'boards' | 'wire' | 'home_window' | 'portrait' | 'shelf' | 'clock';
export type LitterKind =
  | 'shells' | 'bags' | 'tarp' | 'rubble' | 'scrap' | 'ingots' | 'stones' | 'reeds' | 'shards' | 'drift' | 'suitcase' | 'wheel'
  | 'husks' | 'shoes' | 'letters' | 'plates' | 'toy';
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

export interface RoomLook extends RegionTheme {
  readonly plan: FloorPlan;
  readonly marks: readonly FloorMark[];
  /** Words painted on the north wall. */
  readonly sign?: string;
}

const THEMES = {
  bastion: {
    ground: 'cobble', path: 'concrete', patches: ['mud', 'plate'], top: 'roof', face: 'brick', trim: 'concrete', bridge: 'plate',
    edge: 'bags', pit: 'trench', cover: 'war', decor: ['window', 'pipe', 'vent'], litter: ['shells', 'bags', 'tarp', 'rubble'],
  },
  foundry: {
    ground: 'firebrick', path: 'plate', patches: ['slag', 'cobble'], top: 'roof', face: 'ironwall', trim: 'plate', bridge: 'plate',
    edge: 'pipes', pit: 'melt', cover: 'foundry', decor: ['furnace', 'gauge', 'chain', 'pipe'], litter: ['scrap', 'ingots', 'rubble'],
  },
  aqueduct: {
    ground: 'ashlar', path: 'cobble', patches: ['mud', 'ashlar'], top: 'ashlar', face: 'ashlar', trim: 'concrete', bridge: 'plank',
    edge: 'stones', pit: 'flood', cover: 'stone', decor: ['grille', 'moss', 'moss', 'pipe'], litter: ['stones', 'reeds', 'rubble'],
  },
  citadel: {
    ground: 'frost', path: 'pane', patches: ['frost', 'shard'], top: 'shard', face: 'shard', trim: 'frost', bridge: 'pane',
    edge: 'needles', pit: 'frostvoid', cover: 'glass', decor: ['needles', 'frost_window', 'needles'], litter: ['shards', 'drift', 'drift'],
  },
  salinar: {
    ground: 'furrow', path: 'asphalt', patches: ['ash', 'mud'], top: 'corn', face: 'stalks', trim: 'mud', bridge: 'plank',
    edge: 'corn', pit: 'trench', cover: 'road', decor: ['wire', 'boards'], litter: ['suitcase', 'wheel', 'husks', 'husks', 'shoes'],
  },
  works: {
    ground: 'asphalt', path: 'plate', patches: ['ash', 'mud'], top: 'roof', face: 'brick', trim: 'concrete', bridge: 'plate',
    edge: 'pipes', pit: 'flood', cover: 'road', decor: ['pipe', 'boards', 'gauge', 'window'], litter: ['scrap', 'husks', 'rubble', 'shoes'],
  },
  namar: {
    ground: 'parquet', path: 'carpet', patches: ['marble', 'parquet'], top: 'roof', face: 'wallpaper', trim: 'plank', bridge: 'marble',
    edge: 'cornice', pit: 'night', cover: 'home', decor: ['home_window', 'portrait', 'shelf', 'home_window', 'clock'], litter: ['letters', 'plates', 'toy'],
  },
} as const satisfies Readonly<Record<string, RegionTheme>>;

type ThemeId = keyof typeof THEMES;
type Own = Partial<Omit<RoomLook, 'plan'>>;

export const makeLook = (theme: ThemeId, plan: FloorPlan, own: Own = {}): RoomLook => ({ marks: [], ...THEMES[theme], plan, ...own });
export const floorMark = (kind: FloorMarkKind, at: readonly [number, number], to?: readonly [number, number], text?: string): FloorMark => ({ kind, at, ...(to && { to }), ...(text && { text }) });

const ROOMS: Readonly<Record<string, RoomLook>> = {
  // Act 1: the wall
  bastion_r1_casamata_sur: makeLook('bastion', 'halves', { ground: 'concrete', path: 'cobble', patches: ['plank', 'plate'], sign: 'CASAMATA', marks: [floorMark('number', [16, 11], undefined, 'R1'), floorMark('drain', [9, 5]), floorMark('cables', [2, 3], [19, 13])] }),
  bastion_b1_puerta_dique: makeLook('bastion', 'nave', { ground: 'mud', path: 'cobble', patches: ['cobble', 'ash'], sign: 'DIQUE', marks: [floorMark('ruts', [1, 7], [24, 9]), floorMark('footprints', [2, 14], [21, 4]), floorMark('crater', [17, 14])] }),
  bastion_s1_trinchera_norte: makeLook('bastion', 'bands', { ground: 'mud', path: 'plank', patches: ['concrete', 'mud'], sign: 'TRAMO I', marks: [floorMark('crater', [17, 4]), floorMark('crater', [5, 12]), floorMark('cables', [2, 2], [21, 5])] }),
  bastion_b2_patio_municion: makeLook('bastion', 'cross'),
  bastion_s2_conducto_aceite: makeLook('bastion', 'nave', { ground: 'plate', path: 'concrete', patches: ['plate', 'cobble'], decor: ['pipe', 'gauge', 'pipe', 'vent'], edge: 'pipes', sign: 'ACEITE', marks: [floorMark('drain', [6, 11]), floorMark('drain', [17, 5]), floorMark('cables', [2, 13], [21, 10])] }),
  bastion_r2_puesto_relevo: makeLook('bastion', 'plaza', { ground: 'cobble', path: 'plank', patches: ['mud', 'concrete'], sign: 'RELEVO', marks: [floorMark('ruts', [10, 1], [11, 15]), floorMark('number', [4, 12], undefined, 'R2')] }),
  bastion_b3_galeria_pistones: makeLook('bastion', 'cross', { ground: 'plate', path: 'concrete', patches: ['firebrick', 'cobble'], pit: 'melt', edge: 'pipes', decor: ['gauge', 'pipe', 'chain', 'vent'], sign: 'PISTONES', marks: [floorMark('rails', [2, 14], [10, 14]), floorMark('cables', [16, 2], [26, 14])] }),
  bastion_s3_pasarela_compuerta: makeLook('bastion', 'bands', { ground: 'concrete', path: 'plate', patches: ['cobble', 'plate'], decor: ['window', 'gauge', 'vent'], sign: 'COMPUERTA', marks: [floorMark('drain', [6, 11]), floorMark('drain', [18, 5]), floorMark('ruts', [2, 8], [22, 7])] }),
  bastion_b4_antesala_monolito: makeLook('bastion', 'nave', { ground: 'marble', path: 'plate', patches: ['concrete', 'cobble'], face: 'ironwall', decor: ['window', 'vent'], sign: 'ANTESALA', marks: [floorMark('inlay', [11, 8]), floorMark('cables', [2, 13], [20, 3])] }),
  bastion_b4_nucleo_monolito: makeLook('bastion', 'ring', { ground: 'plate', path: 'concrete', patches: ['slag', 'plate'], face: 'ironwall', edge: 'pipes', decor: ['gauge', 'pipe', 'vent'], marks: [floorMark('inlay', [14, 10]), floorMark('cables', [2, 2], [12, 9]), floorMark('cables', [25, 17], [16, 11])] }),
  // Act 2: Namar's foundry under the wall
  outpost_gate: makeLook('foundry', 'plaza', { ground: 'cobble', path: 'firebrick', patches: ['mud', 'plate'], face: 'brick', sign: 'NAMAR', marks: [floorMark('rails', [1, 11], [23, 11])] }),
  ruined_courtyard: makeLook('foundry', 'halves', { ground: 'firebrick', patches: ['mud', 'cobble'], face: 'brick', decor: ['grille', 'pipe', 'boards'], marks: [floorMark('crater', [17, 9]), floorMark('rails', [14, 1], [14, 18]), floorMark('cables', [3, 14], [20, 17])] }),
  sunken_aqueduct: makeLook('aqueduct', 'nave', { marks: [floorMark('drain', [5, 5]), floorMark('drain', [22, 14])] }),
  foundry_watch: makeLook('foundry', 'cross', { ground: 'plate', path: 'firebrick', patches: ['slag', 'plate'], sign: 'COLADA 4', marks: [floorMark('rails', [12, 13], [12, 17]), floorMark('cables', [2, 2], [23, 3])] }),
  slag_crossroads: makeLook('foundry', 'ring', { ground: 'firebrick', path: 'plate', patches: ['slag', 'slag'], marks: [floorMark('rails', [1, 5], [28, 5]), floorMark('crater', [6, 11])] }),
  flooded_catacomb_entry: makeLook('aqueduct', 'cross', { path: 'marble', patches: ['ashlar', 'mud'], decor: ['grille', 'moss', 'portrait'], marks: [floorMark('inlay', [12, 14])] }),
  obsidian_bridge: makeLook('foundry', 'bands', { ground: 'slag', path: 'plate', patches: ['firebrick', 'slag'], decor: ['chain', 'furnace', 'pipe'], marks: [floorMark('cables', [2, 14], [28, 13])] }),
  crucible_sanctum: makeLook('foundry', 'plaza', { ground: 'marble', path: 'firebrick', patches: ['plate', 'slag'], decor: ['furnace', 'chain'], sign: 'CRISOL', marks: [floorMark('inlay', [13, 9]), floorMark('cables', [3, 14], [22, 14])] }),
  architect_forge_arena: makeLook('foundry', 'ring', { ground: 'firebrick', path: 'plate', patches: ['slag', 'plate'], decor: ['furnace', 'gauge', 'furnace', 'chain'], sign: 'HORNADA', marks: [floorMark('rails', [1, 12], [30, 12]), floorMark('inlay', [16, 12])] }),
  // Act 3: glass hanging over the frost
  sanctum_threshold: makeLook('citadel', 'plaza', { marks: [floorMark('inlay', [12, 8])] }),
  capacitor_nave: makeLook('citadel', 'nave', { ground: 'pane', path: 'frost', patches: ['frost', 'shard'], marks: [floorMark('cables', [2, 3], [21, 4])] }),
  phase_cloister: makeLook('citadel', 'ring', { ground: 'frost', path: 'pane', patches: ['shard', 'pane'], marks: [floorMark('inlay', [14, 10])] }),
  relay_overlook: makeLook('citadel', 'cross', { ground: 'frost', path: 'plate', patches: ['pane', 'frost'], marks: [floorMark('footprints', [12, 15], [12, 2])] }),
  static_promenade: makeLook('citadel', 'bands', { ground: 'frost', path: 'pane', patches: ['pane', 'shard'], marks: [floorMark('footprints', [3, 18], [25, 3])] }),
  clockwork_vault_entry: makeLook('citadel', 'plaza', { ground: 'plate', path: 'pane', patches: ['pane', 'frost'], decor: ['clock', 'needles', 'gauge'], marks: [floorMark('inlay', [12, 9])] }),
  resonator_causeway: makeLook('citadel', 'nave', { ground: 'frost', path: 'pane', patches: ['shard', 'frost'], marks: [floorMark('footprints', [4, 13], [24, 14])] }),
  sovereign_spire_arena: makeLook('citadel', 'ring', { ground: 'pane', path: 'frost', patches: ['frost', 'shard'], marks: [floorMark('inlay', [17, 12])] }),
  // Act 4: the Salinar under the rain
  cenizas_r1_tercer_poste: makeLook('salinar', 'cross', { sign: 'SALINAR 9 KM', marks: [floorMark('ruts', [1, 8], [21, 8]), floorMark('rows', [2, 11])] }),
  cenizas_l1_trinchera_caidos: makeLook('salinar', 'bands', { ground: 'mud', path: 'plank', patches: ['ash', 'furrow'], face: 'plank', top: 'mud', edge: 'bags', cover: 'war', decor: ['wire', 'boards'], litter: ['bags', 'shoes', 'letters', 'husks'], marks: [floorMark('crater', [5, 4]), floorMark('crater', [20, 13]), floorMark('crater', [21, 4])] }),
  cenizas_l2_refineria_plagada: makeLook('works', 'halves', { patches: ['mud', 'ash'], sign: 'REFINERÍA', marks: [floorMark('drain', [6, 8]), floorMark('cables', [10, 2], [24, 7]), floorMark('rails', [2, 16], [22, 16])] }),
  cenizas_l3_bastion_ceniza: makeLook('works', 'plaza', { ground: 'ash', path: 'cobble', patches: ['mud', 'asphalt'], edge: 'bags', sign: 'KM 9', marks: [floorMark('crater', [17, 13]), floorMark('ruts', [1, 8], [25, 8])] }),
  cenizas_r2_puesto_lluvia: makeLook('salinar', 'plaza', { ground: 'mud', path: 'plank', patches: ['furrow', 'ash'], marks: [floorMark('ruts', [10, 1], [10, 15]), floorMark('rows', [15, 11])] }),
  cenizas_l4_crater_eclipse: makeLook('salinar', 'ring', { ground: 'ash', path: 'slag', patches: ['furrow', 'mud'], marks: [floorMark('crater', [13, 9]), floorMark('crater', [6, 14]), floorMark('crater', [20, 5])] }),
  cenizas_l5_tribunal: makeLook('works', 'nave', { ground: 'marble', path: 'asphalt', patches: ['ash', 'mud'], face: 'brick', edge: 'cornice', decor: ['boards', 'portrait', 'window'], cover: 'home', litter: ['letters', 'letters', 'rubble', 'shoes'], sign: 'TRIBUNAL', marks: [floorMark('inlay', [13, 12]), floorMark('crater', [5, 14])] }),
  cenizas_l6_deposito: makeLook('works', 'cross', { path: 'asphalt', ground: 'cobble', patches: ['plate', 'ash'], cover: 'war', sign: 'DEPÓSITO', marks: [floorMark('rails', [1, 16], [27, 16]), floorMark('ruts', [13, 1], [13, 19]), floorMark('number', [20, 3], undefined, '9')] }),
  // Act 5: somebody else's house at dinner time
  trono_r1_antesala: makeLook('namar', 'plaza', { marks: [floorMark('rug', [11, 9], [6, 4])] }),
  trono_l1_puente_convergencia: makeLook('namar', 'nave', { ground: 'marble', path: 'carpet', patches: ['parquet', 'marble'], marks: [floorMark('inlay', [13, 13])] }),
  trono_l2_salon_juramentos: makeLook('namar', 'ring', { ground: 'marble', path: 'parquet', patches: ['marble', 'parquet'], marks: [floorMark('rug', [13, 9], [8, 6])] }),
  trono_l3_atrio_vacio: makeLook('namar', 'cross', { ground: 'parquet', path: 'marble', patches: ['parquet', 'marble'], decor: ['clock', 'portrait', 'clock', 'home_window'], marks: [floorMark('inlay', [13, 9])] }),
  trono_l4_umbral_marga: makeLook('namar', 'halves', { ground: 'parquet', path: 'carpet', patches: ['marble', 'parquet'], marks: [floorMark('rug', [7, 6], [6, 4]), floorMark('rug', [19, 6], [6, 4])] }),
  trono_l5_la_mesa: makeLook('namar', 'plaza', { path: 'parquet', ground: 'parquet', patches: ['marble', 'marble'], cover: 'table', litter: ['letters', 'plates'], marks: [floorMark('rug', [14, 10], [16, 9])] }),
  // The way out
  sector_a: makeLook('bastion', 'plaza', { ground: 'mud', path: 'plank', patches: ['cobble', 'ash'], pit: 'flood', marks: [floorMark('ruts', [1, 8], [23, 8])] }),
  sector_b: makeLook('foundry', 'halves', { ground: 'cobble', path: 'firebrick', patches: ['mud', 'slag'], face: 'brick', marks: [floorMark('crater', [20, 10])] }),
  sector_c: makeLook('bastion', 'cross', { ground: 'ashlar', path: 'plank', patches: ['mud', 'cobble'], pit: 'night', cover: 'stone', marks: [floorMark('drain', [4, 9])] }),
};

/** A room without its own entry takes the look of the wall, so a new map is never a bare grid. */
export function getRoomLook(sectorId: string): RoomLook {
  return ROOMS[sectorId] ?? ROOMS.bastion_r2_puesto_relevo;
}

export function hasOwnRoomLook(sectorId: string): boolean {
  return sectorId in ROOMS;
}
