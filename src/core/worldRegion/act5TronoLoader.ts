/**
 * Act 5 El Trono del Fin (`tronoAct5`) Region Loader, Survivor Antesala Resolver & BFS Validator:
 * - Exposes the connected 6-sector immaculate warm-white domestic namar node (`#f4ebd0` / `#e8dcc0`):
 *   1 quiet Antesala refuge (0 encounterZones, nothing attacks first) + 5 connected landmarks.
 * - Exposes sector roles (`refuge | landmark`), ordered route graph, permanent shortcuts,
 *   and all 8 canonical Act 5 story slots (`antesala`, `three_armies`, `ishune`, `campanero_hueco`,
 *   `voss_tape`, `marga_door`, `la_mesa`, `first_echo_turn`).
 * - Resolves `resolveAntesalaSurvivors(memory)` strictly populating the Antesala ONLY with people
 *   actually saved across Acts 1–4.
 * - Proves via inter-sector + intra-sector tile BFS that every sector and story beat is reachable
 *   without locked shortcuts and that the entry refuge has 0 encounter zones.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { NarrativeMemory } from '../narrative/narrativeMemory';
import { hasStoryFact, type StoryFactId } from '../narrative/storyFacts';
import { TRONO_REGION_ID, getTronoAct5Region } from './ldtkLoader';
import { REGION_CELL, type WorldRegionIR, type WorldSectorIR } from './worldRegionTypes';

export { TRONO_REGION_ID, getTronoAct5Region };

export const ACT5_TRONO_ACT_ID = 'act_5_throne' as const;
export const TRONO_ENTRY_SECTOR_ID: TronoSectorId = 'trono_r1_antesala';
export const TRONO_ENTRY_SPAWN_ID = 'hub_entry' as const;
export const TRONO_WARM_WHITE_HEX = '#f4ebd0' as const;
export const TRONO_TABLE_LINEN_HEX = '#e8dcc0' as const;

export type TronoSectorRole = 'landmark' | 'refuge';
export type TronoSectorId =
  | 'trono_r1_antesala' | 'trono_l1_puente_convergencia' | 'trono_l2_salon_juramentos'
  | 'trono_l3_atrio_vacio' | 'trono_l4_umbral_marga' | 'trono_l5_la_mesa';

export type TronoStorySlotId =
  | 'antesala' | 'three_armies' | 'ishune' | 'campanero_hueco'
  | 'voss_tape' | 'marga_door' | 'la_mesa' | 'first_echo_turn';

export type AntesalaSurvivorId =
  | 'ilsa' | 'teo' | 'brun' | 'candela' | 'ithe'
  | 'brine_apprentices' | 'nadir' | 'anhel' | 'veyra' | 'goran_leal';

export interface TronoRouteEdge {
  readonly from: TronoSectorId;
  readonly to: TronoSectorId;
  readonly kind: 'spine' | 'shortcut';
  readonly lockKey?: string;
}

export interface TronoStorySlotDef {
  readonly slotId: TronoStorySlotId;
  readonly label: string;
  readonly sectorId: TronoSectorId;
  readonly role: TronoSectorRole;
  readonly interactableNodeId?: string;
  readonly encounterZoneId?: string;
}

export interface AntesalaSurvivorEntry {
  readonly id: AntesalaSurvivorId;
  readonly name: string;
  readonly actOrigin: 1 | 2 | 3 | 4;
  readonly offering: string;
  readonly note: string;
  readonly headcount: number;
}

export type AntesalaMemorySlice = Pick<NarrativeMemory, 'facts' | 'savedAllies' | 'fallenAllies'>;

export interface AntesalaSurvivorsResolution {
  readonly survivors: readonly AntesalaSurvivorEntry[];
  readonly survivorIds: readonly AntesalaSurvivorId[];
  readonly totalHeadcount: number;
  readonly hasBrunList: boolean;
  readonly hasCandelaBread: boolean;
  readonly hasLealFilters: boolean;
  readonly hasBrineApprentices: boolean;
  readonly livingSquadAllyIds: readonly ('ilsa' | 'teo')[];
  readonly emptyChairCount: number;
  readonly isQuietEmptyAntesala: boolean;
  readonly summary: string;
}

export interface TronoValidationReport {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly reachableSectorIds: readonly string[];
  readonly reachableStorySlotIds: readonly TronoStorySlotId[];
  readonly shortcutIds: readonly string[];
}

export const TRONO_SECTOR_ROLES: Readonly<Record<TronoSectorId, TronoSectorRole>> = {
  trono_r1_antesala: 'refuge',
  trono_l1_puente_convergencia: 'landmark',
  trono_l2_salon_juramentos: 'landmark',
  trono_l3_atrio_vacio: 'landmark',
  trono_l4_umbral_marga: 'landmark',
  trono_l5_la_mesa: 'landmark',
};

export const TRONO_REFUGE_IDS: readonly TronoSectorId[] = ['trono_r1_antesala'];
export const TRONO_LANDMARK_IDS: readonly TronoSectorId[] = [
  'trono_l1_puente_convergencia', 'trono_l2_salon_juramentos', 'trono_l3_atrio_vacio',
  'trono_l4_umbral_marga', 'trono_l5_la_mesa',
];
export const TRONO_SHORTCUT_IDS: readonly string[] = ['shortcut_r1_atrio', 'shortcut_r1_marga'];

export const TRONO_ORDERED_ROUTE: readonly TronoRouteEdge[] = [
  { from: 'trono_r1_antesala', to: 'trono_l1_puente_convergencia', kind: 'spine' },
  { from: 'trono_l1_puente_convergencia', to: 'trono_l2_salon_juramentos', kind: 'spine' },
  { from: 'trono_l2_salon_juramentos', to: 'trono_l3_atrio_vacio', kind: 'spine' },
  { from: 'trono_l3_atrio_vacio', to: 'trono_l4_umbral_marga', kind: 'spine' },
  { from: 'trono_l4_umbral_marga', to: 'trono_l5_la_mesa', kind: 'spine' },
  { from: 'trono_l3_atrio_vacio', to: 'trono_r1_antesala', kind: 'shortcut', lockKey: 'shortcut_r1_atrio' },
  { from: 'trono_l4_umbral_marga', to: 'trono_r1_antesala', kind: 'shortcut', lockKey: 'shortcut_r1_marga' },
];

export const TRONO_STORY_SLOTS: readonly TronoStorySlotDef[] = [
  { slotId: 'antesala', label: 'La Antesala · Quienes llegaron contigo', sectorId: 'trono_r1_antesala', role: 'refuge', interactableNodeId: 'trono_r1_antesala_table' },
  { slotId: 'three_armies', label: 'Salón de Juramentos · Sarmiento, Orrem Dal y Veyra', sectorId: 'trono_l2_salon_juramentos', role: 'landmark', interactableNodeId: 'trono_l2_three_armies', encounterZoneId: 'tr_l2_salon_armies' },
  { slotId: 'ishune', label: 'Voz de Paso · Rescate de Ishune', sectorId: 'trono_l2_salon_juramentos', role: 'landmark', interactableNodeId: 'trono_l2_ishune_seal' },
  { slotId: 'campanero_hueco', label: 'El Campanero Hueco · Campana del Bastión', sectorId: 'trono_l3_atrio_vacio', role: 'landmark', interactableNodeId: 'trono_l3_bastion_bell', encounterZoneId: 'tr_l3_campanero_hueco' },
  { slotId: 'voss_tape', label: 'Cinta del Ilyan Voss vivo', sectorId: 'trono_l3_atrio_vacio', role: 'landmark', interactableNodeId: 'trono_l3_voss_tape' },
  { slotId: 'marga_door', label: 'La Pretoriana · Marga Soler ante la puerta', sectorId: 'trono_l4_umbral_marga', role: 'landmark', interactableNodeId: 'trono_l4_marga_door', encounterZoneId: 'tr_l4_marga_soler' },
  { slotId: 'la_mesa', label: 'La Mesa · Cabecera de Ilyan Voss', sectorId: 'trono_l5_la_mesa', role: 'landmark', interactableNodeId: 'trono_l5_la_mesa_head', encounterZoneId: 'tr_l5_ilyan_voss' },
  { slotId: 'first_echo_turn', label: 'El primer eco pide su turno', sectorId: 'trono_l5_la_mesa', role: 'landmark', interactableNodeId: 'trono_l5_first_echo_turn' },
];

export function isTronoRegionId(regionId: string | null | undefined): boolean {
  return regionId === TRONO_REGION_ID;
}
export function isTronoSectorId(sectorId: string): sectorId is TronoSectorId {
  return Object.prototype.hasOwnProperty.call(TRONO_SECTOR_ROLES, sectorId);
}
export function getTronoSectorRole(sectorId: string): TronoSectorRole | null {
  return isTronoSectorId(sectorId) ? TRONO_SECTOR_ROLES[sectorId] : null;
}
export function isTronoRefugeSector(sectorId: string): boolean {
  return getTronoSectorRole(sectorId) === 'refuge';
}
export function isTronoLandmarkSector(sectorId: string): boolean {
  return getTronoSectorRole(sectorId) === 'landmark';
}
export function getTronoStorySlotsForSector(sectorId: string): readonly TronoStorySlotDef[] {
  return TRONO_STORY_SLOTS.filter((slot) => slot.sectorId === sectorId);
}

interface FactGatedSurvivorRule {
  readonly requireFact?: StoryFactId;
  readonly forbidFact?: StoryFactId;
  readonly entry: AntesalaSurvivorEntry;
}

const SQUAD_ANTESALA_ENTRIES: Readonly<Record<'ilsa' | 'teo', AntesalaSurvivorEntry>> = {
  ilsa: { id: 'ilsa', name: 'Ilsa', actOrigin: 1, offering: 'Escudo de línea', note: 'Ilsa revisa la correa del escudo junto a la mesa puesta sin tocar los platos.', headcount: 1 },
  teo: { id: 'teo', name: 'Teo', actOrigin: 1, offering: 'Mochila de zapador', note: 'Teo apoya la mochila contra la pared limpia y cuenta en silencio las sillas.', headcount: 1 },
};

const FACT_GATED_SURVIVORS: readonly FactGatedSurvivorRule[] = [
  { requireFact: 'act1.brun.saved', entry: { id: 'brun', name: 'Brun', actOrigin: 1, offering: 'La lista de nombres', note: 'Brun despliega la lista doblada sobre las rodillas, con cada firma intacta.', headcount: 1 } },
  { forbidFact: 'act1.gate.preserved', entry: { id: 'candela', name: 'Candela Ruz', actOrigin: 1, offering: 'Pan caliente', note: 'Candela reparte pan envuelto en tela para que nadie entre con el estómago vacío.', headcount: 1 } },
  { requireFact: 'act1.truce.teru_shot', entry: { id: 'ithe', name: 'Ithe', actOrigin: 1, offering: 'Farol y traducción sahri', note: 'Ithe mantiene la mano junto al farol y traduce en voz baja los avisos de la Marea.', headcount: 1 } },
  { requireFact: 'act2.forge.rekindled', entry: { id: 'brine_apprentices', name: 'Los setenta aprendices del pozo', actOrigin: 2, offering: 'Calor de salmuera y relevo manual', note: 'Los setenta aprendices del pozo de salmuera aguardan alineados junto a las válvulas de cierre.', headcount: 70 } },
  { requireFact: 'act2.nadir.joined', entry: { id: 'nadir', name: 'Nadir', actOrigin: 2, offering: 'Cobertura a ras de suelo', note: 'Nadir comprueba las líneas de tiro de la galería antes de que cruces el puente.', headcount: 1 } },
  { requireFact: 'act3.anhel.joined', entry: { id: 'anhel', name: 'Anhel', actOrigin: 3, offering: 'Farol apagado y cuaderno', note: 'Anhel guarda el farol sin encender y anota quién entra y quién sale de la antesala.', headcount: 1 } },
  { requireFact: 'act3.veyra.parley', entry: { id: 'veyra', name: 'Veyra', actOrigin: 3, offering: 'Paso franco de la Vigilia de Sal', note: 'Veyra mantiene a la Vigilia fuera de la entrada para evitar un choque en el umbral.', headcount: 1 } },
  { requireFact: 'act4.leal.spared', entry: { id: 'goran_leal', name: 'Goran Leal', actOrigin: 4, offering: 'Filtros de aire', note: 'Goran Leal reparte filtros limpios en la entrada sin pedir peaje a nadie.', headcount: 1 } },
];

/**
 * Strictly populates the Act 5 Antesala (`trono_r1_antesala`) ONLY with survivors actually saved
 * across Acts 1–4. Each survivor arrives with their canonical item (`docs/lore/ACTS.md` Acto 5).
 */
export function resolveAntesalaSurvivors(memory: AntesalaMemorySlice): AntesalaSurvivorsResolution {
  const fallen = new Set(memory.fallenAllies);
  const saved = new Set(memory.savedAllies);
  const survivors: AntesalaSurvivorEntry[] = [];
  const livingSquadAllyIds: ('ilsa' | 'teo')[] = [];

  for (const allyId of ['ilsa', 'teo'] as const) {
    if (saved.has(allyId) && !fallen.has(allyId)) {
      livingSquadAllyIds.push(allyId);
      survivors.push(SQUAD_ANTESALA_ENTRIES[allyId]);
    }
  }
  for (const rule of FACT_GATED_SURVIVORS) {
    if (rule.requireFact && !hasStoryFact(memory, rule.requireFact)) continue;
    if (rule.forbidFact && hasStoryFact(memory, rule.forbidFact)) continue;
    survivors.push(rule.entry);
  }

  const survivorIds = survivors.map((s) => s.id);
  const totalHeadcount = survivors.reduce((acc, s) => acc + s.headcount, 0);
  const emptyChairCount = (hasStoryFact(memory, 'act1.gate.preserved') ? 23 : 0) + fallen.size;
  const isQuietEmptyAntesala = survivors.length === 0;
  const summary = isQuietEmptyAntesala
    ? 'La Antesala está impecable y en silencio: nadie de los cuatro actos espera junto a la luz.'
    : `En la Antesala esperan quienes salvaste (${survivors.length} grupos, ${totalHeadcount} personas), cada cual con lo suyo.`;

  return {
    survivors,
    survivorIds,
    totalHeadcount,
    hasBrunList: survivorIds.includes('brun'),
    hasCandelaBread: survivorIds.includes('candela'),
    hasLealFilters: survivorIds.includes('goran_leal'),
    hasBrineApprentices: survivorIds.includes('brine_apprentices'),
    livingSquadAllyIds,
    emptyChairCount,
    isQuietEmptyAntesala,
    summary,
  };
}

function isWalkableCell(sector: WorldSectorIR, col: number, row: number): boolean {
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return false;
  const code = sector.collisionGrid[row * sector.cols + col];
  return code === REGION_CELL.EMPTY || code === REGION_CELL.BRIDGE;
}

function checkSectorTileConnectivity(sector: WorldSectorIR, errors: string[]): void {
  const ts = sector.tileSize;
  const anchors: Array<{ label: string; col: number; row: number }> = [
    ...sector.spawns.map((sp) => ({ label: `spawn:${sp.spawnId}`, col: Math.floor(sp.x / ts), row: Math.floor(sp.y / ts) })),
    ...sector.gates.map((gt) => ({ label: `gate:${gt.id}`, col: Math.floor((gt.x + gt.width * 0.5) / ts), row: Math.floor((gt.y + gt.height * 0.5) / ts) })),
    ...sector.switches.map((sw) => ({ label: `switch:${sw.shortcutId}`, col: Math.floor(sw.x / ts), row: Math.floor(sw.y / ts) })),
    ...sector.interactables.map((n) => ({ label: `node:${n.nodeId}`, col: Math.floor(n.x / ts), row: Math.floor(n.y / ts) })),
  ];
  if (anchors.length === 0) { errors.push(`Sector "${sector.id}" has no anchors.`); return; }
  const start = anchors[0];
  if (!isWalkableCell(sector, start.col, start.row)) { errors.push(`Sector "${sector.id}" start anchor not walkable.`); return; }
  const visited = new Uint8Array(sector.cols * sector.rows);
  const queue: number[] = [start.row * sector.cols + start.col];
  visited[queue[0]] = 1;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const col = cur % sector.cols;
    const row = Math.floor(cur / sector.cols);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nc = col + dc;
      const nr = row + dr;
      if (!isWalkableCell(sector, nc, nr)) continue;
      const idx = nr * sector.cols + nc;
      if (!visited[idx]) { visited[idx] = 1; queue.push(idx); }
    }
  }
  for (const a of anchors) {
    if (!isWalkableCell(sector, a.col, a.row)) errors.push(`Sector "${sector.id}" ${a.label} non-walkable.`);
    else if (!visited[a.row * sector.cols + a.col]) errors.push(`Sector "${sector.id}" ${a.label} disconnected.`);
  }
}

/** Validates the 6-sector Act 5 Trono del Fin region IR via inter-sector + intra-sector tile BFS. */
export function validateTronoAct5Region(region: WorldRegionIR = getTronoAct5Region()): TronoValidationReport {
  const errors: string[] = [];
  if (region.regionId !== TRONO_REGION_ID) errors.push(`Expected regionId "${TRONO_REGION_ID}", got "${region.regionId}".`);
  if (region.entrySectorId !== TRONO_ENTRY_SECTOR_ID) errors.push(`Expected entrySectorId "${TRONO_ENTRY_SECTOR_ID}", got "${region.entrySectorId}".`);

  for (const sectorId of Object.keys(TRONO_SECTOR_ROLES) as TronoSectorId[]) {
    const sector = region.sectorById[sectorId];
    if (!sector) { errors.push(`Missing required Trono sector "${sectorId}".`); continue; }
    if (TRONO_SECTOR_ROLES[sectorId] === 'refuge' && sector.encounterZones.length > 0) {
      errors.push(`Refuge sector "${sectorId}" must have 0 encounterZones.`);
    }
    for (const gate of sector.gates) {
      const target = region.sectorById[gate.targetSectorId];
      if (!target) { errors.push(`Gate "${gate.id}" targets unknown sector.`); continue; }
      if (!target.spawns.some((sp) => sp.spawnId === gate.targetSpawnId)) errors.push(`Gate "${gate.id}" missing spawn "${gate.targetSpawnId}".`);
      if (!target.gates.some((rg) => rg.targetSectorId === sectorId)) errors.push(`Gate "${gate.id}" has no return gate.`);
    }
    for (const lt of sector.lights) {
      if (lt.color !== TRONO_WARM_WHITE_HEX && lt.color !== TRONO_TABLE_LINEN_HEX) {
        errors.push(`Light "${lt.id}" in "${sectorId}" uses off-palette color "${lt.color}".`);
      }
    }
    checkSectorTileConnectivity(sector, errors);
  }

  const reachable = new Set<string>();
  if (region.sectorById[region.entrySectorId]) {
    const queue: string[] = [region.entrySectorId];
    reachable.add(region.entrySectorId);
    while (queue.length > 0) {
      const cur = region.sectorById[queue.shift()!];
      for (const gate of cur?.gates ?? []) {
        if (!gate.lockKey && !reachable.has(gate.targetSectorId)) { reachable.add(gate.targetSectorId); queue.push(gate.targetSectorId); }
      }
    }
  }

  for (const edge of TRONO_ORDERED_ROUTE) {
    const fromSec = region.sectorById[edge.from];
    if (!fromSec?.gates.some((g) => g.targetSectorId === edge.to && (edge.lockKey ? g.lockKey === edge.lockKey : !g.lockKey))) {
      errors.push(`Route edge ${edge.from} -> ${edge.to} (${edge.kind}) missing SectorGate.`);
    }
  }

  const foundSwitches = new Map<string, string>();
  for (const sec of region.sectors) for (const sw of sec.switches) foundSwitches.set(sw.unlocksGateKey, sec.id);
  for (const shortcutId of TRONO_SHORTCUT_IDS) {
    const owner = foundSwitches.get(shortcutId);
    if (!owner) errors.push(`Missing ShortcutSwitch "${shortcutId}".`);
    else if (!reachable.has(owner)) errors.push(`ShortcutSwitch "${shortcutId}" in "${owner}" unreachable.`);
  }

  const reachableStorySlotIds: TronoStorySlotId[] = [];
  for (const slot of TRONO_STORY_SLOTS) {
    const sec = region.sectorById[slot.sectorId];
    if (!sec || !reachable.has(slot.sectorId)) { errors.push(`Story slot "${slot.slotId}" unreachable.`); continue; }
    if (getTronoSectorRole(slot.sectorId) !== slot.role) { errors.push(`Story slot "${slot.slotId}" role mismatch.`); continue; }
    if (slot.interactableNodeId && !sec.interactables.some((n) => n.nodeId === slot.interactableNodeId)) { errors.push(`Story slot "${slot.slotId}" missing node.`); continue; }
    if (slot.encounterZoneId && !sec.encounterZones.some((z) => z.zoneId === slot.encounterZoneId)) { errors.push(`Story slot "${slot.slotId}" missing zone.`); continue; }
    reachableStorySlotIds.push(slot.slotId);
  }

  return {
    ok: errors.length === 0,
    errors,
    reachableSectorIds: [...reachable],
    reachableStorySlotIds,
    shortcutIds: [...foundSwitches.keys()].sort(),
  };
}
