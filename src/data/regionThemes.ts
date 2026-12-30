/**
 * What the rooms of the connected maps are made of. A theme is a place of the story (the wall, the foundry, the glass
 * citadel, the Salinar, the house at the end); a room picks its theme, its own floors and how they are laid out.
 */
import type { TILE_HEX } from './visualPalette';

export type TileKind = keyof typeof TILE_HEX;
/** How the floors of a room are laid out, always from its real doors. */
export type FloorPlan = 'cross' | 'plaza' | 'nave' | 'halves' | 'bands' | 'ring';
export type WallEdge = 'bags' | 'pipes' | 'needles' | 'corn' | 'cornice' | 'stones';
export type PitKind = 'trench' | 'melt' | 'flood' | 'frostvoid' | 'night';
export type CoverSet = 'war' | 'foundry' | 'stone' | 'glass' | 'road' | 'home' | 'table';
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
    ground: 'frost', path: 'pane', patches: ['frost', 'marble'], top: 'shard', face: 'shard', trim: 'frost', bridge: 'pane',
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

const room = (theme: ThemeId, plan: FloorPlan, own: Own = {}): RoomLook => ({ marks: [], ...THEMES[theme], plan, ...own });
const mark = (kind: FloorMarkKind, at: readonly [number, number], to?: readonly [number, number], text?: string): FloorMark => ({ kind, at, ...(to && { to }), ...(text && { text }) });

const ROOMS: Readonly<Record<string, RoomLook>> = {
  // Act 1: the wall
  bastion_r1_casamata_sur: room('bastion', 'halves', { ground: 'concrete', path: 'cobble', patches: ['plank', 'plate'], sign: 'CASAMATA', marks: [mark('number', [16, 11], undefined, 'R1'), mark('drain', [9, 5]), mark('cables', [2, 3], [19, 13])] }),
  bastion_b1_puerta_dique: room('bastion', 'nave', { ground: 'mud', path: 'cobble', patches: ['cobble', 'ash'], sign: 'DIQUE', marks: [mark('ruts', [1, 7], [24, 9]), mark('footprints', [2, 14], [21, 4]), mark('crater', [17, 14])] }),
  bastion_s1_trinchera_norte: room('bastion', 'bands', { ground: 'mud', path: 'plank', patches: ['concrete', 'mud'], sign: 'TRAMO I', marks: [mark('crater', [17, 4]), mark('crater', [5, 12]), mark('cables', [2, 2], [21, 5])] }),
  bastion_b2_patio_municion: room('bastion', 'cross'),
  bastion_s2_conducto_aceite: room('bastion', 'nave', { ground: 'plate', path: 'concrete', patches: ['plate', 'cobble'], decor: ['pipe', 'gauge', 'pipe', 'vent'], edge: 'pipes', sign: 'ACEITE', marks: [mark('drain', [6, 11]), mark('drain', [17, 5]), mark('cables', [2, 13], [21, 10])] }),
  bastion_r2_puesto_relevo: room('bastion', 'plaza', { ground: 'cobble', path: 'plank', patches: ['mud', 'concrete'], sign: 'RELEVO', marks: [mark('ruts', [10, 1], [11, 15]), mark('number', [4, 12], undefined, 'R2')] }),
  bastion_b3_galeria_pistones: room('bastion', 'cross', { ground: 'plate', path: 'concrete', patches: ['firebrick', 'cobble'], pit: 'melt', edge: 'pipes', decor: ['gauge', 'pipe', 'chain', 'vent'], sign: 'PISTONES', marks: [mark('rails', [2, 14], [10, 14]), mark('cables', [16, 2], [26, 14])] }),
  bastion_s3_pasarela_compuerta: room('bastion', 'bands', { ground: 'concrete', path: 'plate', patches: ['cobble', 'plate'], decor: ['window', 'gauge', 'vent'], sign: 'COMPUERTA', marks: [mark('drain', [6, 11]), mark('drain', [18, 5]), mark('ruts', [2, 8], [22, 7])] }),
  bastion_b4_antesala_monolito: room('bastion', 'nave', { ground: 'marble', path: 'plate', patches: ['concrete', 'cobble'], face: 'ironwall', decor: ['window', 'vent'], sign: 'ORDEN 9', marks: [mark('inlay', [11, 8]), mark('cables', [2, 13], [20, 3])] }),
  bastion_b4_nucleo_monolito: room('bastion', 'ring', { ground: 'plate', path: 'concrete', patches: ['slag', 'plate'], face: 'ironwall', edge: 'pipes', decor: ['gauge', 'pipe', 'vent'], marks: [mark('inlay', [14, 10]), mark('cables', [2, 2], [12, 9]), mark('cables', [25, 17], [16, 11])] }),
  // Act 2: Namar's foundry under the wall
  outpost_gate: room('foundry', 'plaza', { ground: 'cobble', path: 'firebrick', patches: ['mud', 'plate'], face: 'brick', sign: 'NAMAR', marks: [mark('rails', [1, 11], [23, 11])] }),
  ruined_courtyard: room('foundry', 'halves', { ground: 'firebrick', patches: ['mud', 'cobble'], face: 'brick', decor: ['grille', 'pipe', 'boards'], marks: [mark('crater', [17, 9]), mark('rails', [14, 1], [14, 18]), mark('cables', [3, 14], [20, 17])] }),
  sunken_aqueduct: room('aqueduct', 'nave', { marks: [mark('drain', [5, 5]), mark('drain', [22, 14])] }),
  foundry_watch: room('foundry', 'cross', { ground: 'plate', path: 'firebrick', patches: ['slag', 'plate'], sign: 'COLADA 4', marks: [mark('rails', [12, 13], [12, 17]), mark('cables', [2, 2], [23, 3])] }),
  slag_crossroads: room('foundry', 'ring', { ground: 'firebrick', path: 'plate', patches: ['slag', 'slag'], marks: [mark('rails', [1, 5], [28, 5]), mark('crater', [6, 11])] }),
  flooded_catacomb_entry: room('aqueduct', 'cross', { path: 'marble', patches: ['ashlar', 'mud'], decor: ['grille', 'moss', 'portrait'], marks: [mark('inlay', [12, 14])] }),
  obsidian_bridge: room('foundry', 'bands', { ground: 'slag', path: 'plate', patches: ['firebrick', 'slag'], decor: ['chain', 'furnace', 'pipe'], marks: [mark('cables', [2, 14], [28, 13])] }),
  crucible_sanctum: room('foundry', 'plaza', { ground: 'marble', path: 'firebrick', patches: ['plate', 'slag'], decor: ['furnace', 'chain'], sign: 'CRISOL', marks: [mark('inlay', [13, 9]), mark('cables', [3, 14], [22, 14])] }),
  architect_forge_arena: room('foundry', 'ring', { ground: 'firebrick', path: 'plate', patches: ['slag', 'plate'], decor: ['furnace', 'gauge', 'furnace', 'chain'], sign: 'HORNADA', marks: [mark('rails', [1, 12], [30, 12]), mark('inlay', [16, 12])] }),
  // Act 3: glass hanging over the frost
  sanctum_threshold: room('citadel', 'plaza', { marks: [mark('inlay', [12, 8])] }),
  capacitor_nave: room('citadel', 'nave', { ground: 'pane', path: 'frost', patches: ['frost', 'shard'], marks: [mark('cables', [2, 3], [21, 4])] }),
  phase_cloister: room('citadel', 'ring', { ground: 'marble', path: 'pane', patches: ['frost', 'frost'], marks: [mark('inlay', [14, 10])] }),
  relay_overlook: room('citadel', 'cross', { ground: 'frost', path: 'marble', patches: ['pane', 'frost'], marks: [mark('footprints', [12, 15], [12, 2])] }),
  static_promenade: room('citadel', 'bands', { ground: 'frost', path: 'pane', patches: ['pane', 'marble'], marks: [mark('footprints', [3, 18], [25, 3])] }),
  clockwork_vault_entry: room('citadel', 'plaza', { ground: 'marble', path: 'pane', patches: ['plate', 'frost'], decor: ['clock', 'needles', 'gauge'], marks: [mark('inlay', [12, 9])] }),
  resonator_causeway: room('citadel', 'nave', { ground: 'frost', path: 'pane', patches: ['shard', 'frost'], marks: [mark('footprints', [4, 13], [24, 14])] }),
  sovereign_spire_arena: room('citadel', 'ring', { ground: 'pane', path: 'marble', patches: ['frost', 'shard'], marks: [mark('inlay', [17, 12])] }),
  // Act 4: the Salinar under the rain
  cenizas_r1_tercer_poste: room('salinar', 'cross', { sign: 'SALINAR 9 KM', marks: [mark('ruts', [1, 8], [21, 8]), mark('rows', [2, 11])] }),
  cenizas_l1_trinchera_caidos: room('salinar', 'bands', { ground: 'mud', path: 'plank', patches: ['ash', 'furrow'], face: 'plank', top: 'mud', edge: 'bags', cover: 'war', decor: ['wire', 'boards'], litter: ['bags', 'shoes', 'letters', 'husks'], marks: [mark('crater', [5, 4]), mark('crater', [20, 13]), mark('crater', [21, 4])] }),
  cenizas_l2_refineria_plagada: room('works', 'halves', { patches: ['mud', 'ash'], sign: 'REFINERÍA', marks: [mark('drain', [6, 8]), mark('cables', [10, 2], [24, 7]), mark('rails', [2, 16], [22, 16])] }),
  cenizas_l3_bastion_ceniza: room('works', 'plaza', { ground: 'ash', path: 'cobble', patches: ['mud', 'asphalt'], edge: 'bags', sign: 'KM 9', marks: [mark('crater', [17, 13]), mark('ruts', [1, 8], [25, 8])] }),
  cenizas_r2_puesto_lluvia: room('salinar', 'plaza', { ground: 'mud', path: 'plank', patches: ['furrow', 'ash'], marks: [mark('ruts', [10, 1], [10, 15]), mark('rows', [15, 11])] }),
  cenizas_l4_crater_eclipse: room('salinar', 'ring', { ground: 'ash', path: 'slag', patches: ['furrow', 'mud'], marks: [mark('crater', [13, 9]), mark('crater', [6, 14]), mark('crater', [20, 5])] }),
  cenizas_l5_tribunal: room('works', 'nave', { ground: 'marble', path: 'asphalt', patches: ['ash', 'mud'], face: 'brick', edge: 'cornice', decor: ['boards', 'portrait', 'window'], cover: 'home', litter: ['letters', 'letters', 'rubble', 'shoes'], sign: 'TRIBUNAL', marks: [mark('inlay', [13, 12]), mark('crater', [5, 14])] }),
  cenizas_l6_deposito: room('works', 'cross', { path: 'asphalt', ground: 'cobble', patches: ['plate', 'ash'], cover: 'war', sign: 'DEPÓSITO', marks: [mark('rails', [1, 16], [27, 16]), mark('ruts', [13, 1], [13, 19]), mark('number', [20, 3], undefined, '9')] }),
  // Act 5: somebody else's house at dinner time
  trono_r1_antesala: room('namar', 'plaza', { marks: [mark('rug', [11, 9], [6, 4])] }),
  trono_l1_puente_convergencia: room('namar', 'nave', { ground: 'marble', path: 'carpet', patches: ['parquet', 'marble'], marks: [mark('inlay', [13, 13])] }),
  trono_l2_salon_juramentos: room('namar', 'ring', { ground: 'marble', path: 'parquet', patches: ['marble', 'parquet'], marks: [mark('rug', [13, 9], [8, 6])] }),
  trono_l3_atrio_vacio: room('namar', 'cross', { ground: 'parquet', path: 'marble', patches: ['parquet', 'marble'], decor: ['clock', 'portrait', 'clock', 'home_window'], marks: [mark('inlay', [13, 9])] }),
  trono_l4_umbral_marga: room('namar', 'halves', { ground: 'parquet', path: 'carpet', patches: ['marble', 'parquet'], marks: [mark('rug', [7, 6], [6, 4]), mark('rug', [19, 6], [6, 4])] }),
  trono_l5_la_mesa: room('namar', 'plaza', { path: 'parquet', ground: 'parquet', patches: ['marble', 'marble'], cover: 'table', litter: ['letters', 'plates'], marks: [mark('rug', [14, 10], [16, 9])] }),
  // The way out
  sector_a: room('bastion', 'plaza', { ground: 'mud', path: 'plank', patches: ['cobble', 'ash'], pit: 'flood', marks: [mark('ruts', [1, 8], [23, 8])] }),
  sector_b: room('foundry', 'halves', { ground: 'cobble', path: 'firebrick', patches: ['mud', 'slag'], face: 'brick', marks: [mark('crater', [20, 10])] }),
  sector_c: room('bastion', 'cross', { ground: 'ashlar', path: 'plank', patches: ['mud', 'cobble'], pit: 'night', cover: 'stone', marks: [mark('drain', [4, 9])] }),
};

/** A room without its own entry takes the look of the wall, so a new map is never a bare grid. */
export function getRoomLook(sectorId: string): RoomLook {
  return ROOMS[sectorId] ?? ROOMS.bastion_r2_puesto_relevo;
}

export function hasOwnRoomLook(sectorId: string): boolean {
  return sectorId in ROOMS;
}
