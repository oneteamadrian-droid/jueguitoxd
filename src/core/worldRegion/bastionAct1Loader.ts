/**
 * Act 1 Bastión Quebrado (`bastionAct1`) Region Loader, Route Graph & Story-Slot Validator:
 * - Exposes the connected 10-sector Bastión IR (4 landmarks, 2 warm refuges, 3 variable stretches).
 * - Exposes sector roles (`landmark` | `refuge` | `stretch`), ordered route graph, refuge IDs,
 *   permanent bulkhead shortcut IDs, and story-beat slot mapping.
 * - Proves via graph + intra-sector tile BFS that every Act 1 story beat is reachable without
 *   needing locked shortcuts and that refuges never contain encounter zones.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import {
  BASTION_REGION_ID,
  getBastionAct1Region,
  setBastionActiveRegionOverride,
} from './ldtkLoader';
import { REGION_CELL, type WorldRegionIR, type WorldSectorIR } from './worldRegionTypes';

export { BASTION_REGION_ID, getBastionAct1Region, setBastionActiveRegionOverride };

export type BastionSectorRole = 'landmark' | 'refuge' | 'stretch';

export type BastionSectorId =
  | 'bastion_r1_casamata_sur'
  | 'bastion_b1_puerta_dique'
  | 'bastion_s1_trinchera_norte'
  | 'bastion_b2_patio_municion'
  | 'bastion_s2_conducto_aceite'
  | 'bastion_r2_puesto_relevo'
  | 'bastion_b3_galeria_pistones'
  | 'bastion_s3_pasarela_compuerta'
  | 'bastion_b4_antesala_monolito'
  | 'bastion_b4_nucleo_monolito';

export type BastionStoryBeatId =
  | 'rollcall'
  | 'tregua'
  | 'lia'
  | 'historia_s1'
  | 'battery_switch_1'
  | 'trapped_crate'
  | 'brun'
  | 'ilsa_letter'
  | 'historia_s2'
  | 'historia_r2'
  | 'battery_switch_2'
  | 'compuerta'
  | 'antechamber'
  | 'centinela';

export interface BastionRouteEdge {
  readonly from: BastionSectorId;
  readonly to: BastionSectorId;
  readonly kind: 'spine' | 'shortcut';
  readonly lockKey?: string;
}

export interface BastionStorySlotDef {
  readonly beatId: BastionStoryBeatId;
  readonly label: string;
  readonly sectorId: BastionSectorId;
  readonly role: BastionSectorRole;
  readonly interactableNodeId?: string;
  readonly encounterZoneId?: string;
}

export interface BastionValidationReport {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly reachableSectorIds: readonly string[];
  readonly reachableBeatIds: readonly BastionStoryBeatId[];
  readonly shortcutIds: readonly string[];
}

export const BASTION_ENTRY_SECTOR_ID: BastionSectorId = 'bastion_r1_casamata_sur';
export const BASTION_ENTRY_SPAWN_ID = 'hub_entry' as const;

export const BASTION_SECTOR_ROLES: Readonly<Record<BastionSectorId, BastionSectorRole>> = {
  bastion_r1_casamata_sur: 'refuge',
  bastion_b1_puerta_dique: 'landmark',
  bastion_s1_trinchera_norte: 'stretch',
  bastion_b2_patio_municion: 'landmark',
  bastion_s2_conducto_aceite: 'stretch',
  bastion_r2_puesto_relevo: 'refuge',
  bastion_b3_galeria_pistones: 'landmark',
  bastion_s3_pasarela_compuerta: 'stretch',
  bastion_b4_antesala_monolito: 'landmark',
  bastion_b4_nucleo_monolito: 'landmark',
};

export const BASTION_REFUGE_IDS: readonly BastionSectorId[] = [
  'bastion_r1_casamata_sur',
  'bastion_r2_puesto_relevo',
];

export const BASTION_LANDMARK_IDS: readonly BastionSectorId[] = [
  'bastion_b1_puerta_dique',
  'bastion_b2_patio_municion',
  'bastion_b3_galeria_pistones',
  'bastion_b4_antesala_monolito',
  'bastion_b4_nucleo_monolito',
];

export const BASTION_STRETCH_IDS: readonly BastionSectorId[] = [
  'bastion_s1_trinchera_norte',
  'bastion_s2_conducto_aceite',
  'bastion_s3_pasarela_compuerta',
];

export const BASTION_SHORTCUT_IDS: readonly string[] = [
  'shortcut_r1_patio',
  'shortcut_r1_pistones',
  'shortcut_r2_compuerta',
  'shortcut_r2_monolito',
];

export const BASTION_ORDERED_ROUTE: readonly BastionRouteEdge[] = [
  { from: 'bastion_r1_casamata_sur', to: 'bastion_b1_puerta_dique', kind: 'spine' },
  { from: 'bastion_b1_puerta_dique', to: 'bastion_s1_trinchera_norte', kind: 'spine' },
  { from: 'bastion_s1_trinchera_norte', to: 'bastion_b2_patio_municion', kind: 'spine' },
  { from: 'bastion_b2_patio_municion', to: 'bastion_s2_conducto_aceite', kind: 'spine' },
  { from: 'bastion_s2_conducto_aceite', to: 'bastion_r2_puesto_relevo', kind: 'spine' },
  { from: 'bastion_r2_puesto_relevo', to: 'bastion_b3_galeria_pistones', kind: 'spine' },
  { from: 'bastion_b3_galeria_pistones', to: 'bastion_s3_pasarela_compuerta', kind: 'spine' },
  { from: 'bastion_s3_pasarela_compuerta', to: 'bastion_b4_antesala_monolito', kind: 'spine' },
  { from: 'bastion_b4_antesala_monolito', to: 'bastion_b4_nucleo_monolito', kind: 'spine' },
  { from: 'bastion_b2_patio_municion', to: 'bastion_r1_casamata_sur', kind: 'shortcut', lockKey: 'shortcut_r1_patio' },
  { from: 'bastion_b3_galeria_pistones', to: 'bastion_r1_casamata_sur', kind: 'shortcut', lockKey: 'shortcut_r1_pistones' },
  { from: 'bastion_s3_pasarela_compuerta', to: 'bastion_r2_puesto_relevo', kind: 'shortcut', lockKey: 'shortcut_r2_compuerta' },
  { from: 'bastion_b4_antesala_monolito', to: 'bastion_r2_puesto_relevo', kind: 'shortcut', lockKey: 'shortcut_r2_monolito' },
];

export const BASTION_STORY_SLOTS: readonly BastionStorySlotDef[] = [
  {
    beatId: 'rollcall',
    label: 'Pase de lista',
    sectorId: 'bastion_r1_casamata_sur',
    role: 'refuge',
    interactableNodeId: 'bastion_r1_camp_bench',
  },
  {
    beatId: 'tregua',
    label: 'La tregua de un minuto',
    sectorId: 'bastion_b1_puerta_dique',
    role: 'landmark',
    encounterZoneId: 'bz_b1_dique',
  },
  {
    beatId: 'lia',
    label: 'La mujer de la puerta (Lía)',
    sectorId: 'bastion_b1_puerta_dique',
    role: 'landmark',
    interactableNodeId: 'bastion_b1_lia_door',
  },
  {
    beatId: 'historia_s1',
    label: 'Sala de historia · Tramo I',
    sectorId: 'bastion_s1_trinchera_norte',
    role: 'stretch',
    interactableNodeId: 'bastion_s1_story_post',
  },
  {
    beatId: 'battery_switch_1',
    label: 'Interruptor de batería I',
    sectorId: 'bastion_b2_patio_municion',
    role: 'landmark',
    interactableNodeId: 'bastion_b2_battery_switch_1',
  },
  {
    beatId: 'trapped_crate',
    label: 'Caja con trampa · Patio de Munición',
    sectorId: 'bastion_b2_patio_municion',
    role: 'landmark',
    interactableNodeId: 'bastion_b2_trapped_crate',
  },
  {
    beatId: 'brun',
    label: 'Llamada de Brun',
    sectorId: 'bastion_b2_patio_municion',
    role: 'landmark',
    interactableNodeId: 'bastion_b2_brun_storeroom',
  },
  {
    beatId: 'ilsa_letter',
    label: 'La carta de Ilsa',
    sectorId: 'bastion_s2_conducto_aceite',
    role: 'stretch',
    interactableNodeId: 'bastion_s2_ilsa_crate',
  },
  {
    beatId: 'historia_s2',
    label: 'Sala de historia · Tramo II',
    sectorId: 'bastion_s2_conducto_aceite',
    role: 'stretch',
    interactableNodeId: 'bastion_s2_ilsa_crate',
  },
  {
    beatId: 'historia_r2',
    label: 'Relevo de escuadra · Puesto R2',
    sectorId: 'bastion_r2_puesto_relevo',
    role: 'refuge',
    interactableNodeId: 'bastion_r2_camp_bench',
  },
  {
    beatId: 'battery_switch_2',
    label: 'Interruptor de batería II',
    sectorId: 'bastion_b3_galeria_pistones',
    role: 'landmark',
    interactableNodeId: 'bastion_b3_battery_switch_2',
  },
  {
    beatId: 'compuerta',
    label: 'La compuerta',
    sectorId: 'bastion_s3_pasarela_compuerta',
    role: 'stretch',
    interactableNodeId: 'bastion_s3_compuerta_console',
  },
  {
    beatId: 'antechamber',
    label: 'Antecámara · Orden 9',
    sectorId: 'bastion_b4_antesala_monolito',
    role: 'landmark',
    interactableNodeId: 'bastion_b4_orden_9',
  },
  {
    beatId: 'centinela',
    label: 'El Centinela de Hierro',
    sectorId: 'bastion_b4_nucleo_monolito',
    role: 'landmark',
    encounterZoneId: 'bz_b4_centinela',
    interactableNodeId: 'bastion_b4_consola_montes',
  },
];

export function isBastionSectorId(sectorId: string): sectorId is BastionSectorId {
  return Object.prototype.hasOwnProperty.call(BASTION_SECTOR_ROLES, sectorId);
}

export function getBastionSectorRole(sectorId: string): BastionSectorRole | null {
  return isBastionSectorId(sectorId) ? BASTION_SECTOR_ROLES[sectorId] : null;
}

export function isBastionRefugeSector(sectorId: string): boolean {
  return getBastionSectorRole(sectorId) === 'refuge';
}

export function isBastionStretchSector(sectorId: string): boolean {
  return getBastionSectorRole(sectorId) === 'stretch';
}

export function isBastionLandmarkSector(sectorId: string): boolean {
  return getBastionSectorRole(sectorId) === 'landmark';
}

export function getBastionStorySlotsForSector(sectorId: string): readonly BastionStorySlotDef[] {
  return BASTION_STORY_SLOTS.filter((slot) => slot.sectorId === sectorId);
}

function isWalkableCell(sector: WorldSectorIR, col: number, row: number): boolean {
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return false;
  const code = sector.collisionGrid[row * sector.cols + col];
  return code === REGION_CELL.EMPTY || code === REGION_CELL.BRIDGE;
}

function checkSectorTileConnectivity(sector: WorldSectorIR, errors: string[]): void {
  const ts = sector.tileSize;
  const anchors: Array<{ label: string; col: number; row: number }> = [];
  for (const sp of sector.spawns) {
    anchors.push({ label: `spawn:${sp.spawnId}`, col: Math.floor(sp.x / ts), row: Math.floor(sp.y / ts) });
  }
  for (const gt of sector.gates) {
    anchors.push({
      label: `gate:${gt.id}`,
      col: Math.floor((gt.x + gt.width * 0.5) / ts),
      row: Math.floor((gt.y + gt.height * 0.5) / ts),
    });
  }
  for (const sw of sector.switches) {
    anchors.push({ label: `switch:${sw.shortcutId}`, col: Math.floor(sw.x / ts), row: Math.floor(sw.y / ts) });
  }
  for (const node of sector.interactables) {
    anchors.push({ label: `node:${node.nodeId}`, col: Math.floor(node.x / ts), row: Math.floor(node.y / ts) });
  }
  if (anchors.length === 0) {
    errors.push(`Sector "${sector.id}" has no anchors.`);
    return;
  }
  const start = anchors[0];
  if (!isWalkableCell(sector, start.col, start.row)) {
    errors.push(`Sector "${sector.id}" anchor ${start.label} is not walkable.`);
    return;
  }
  const visited = new Uint8Array(sector.cols * sector.rows);
  const queue: number[] = [start.row * sector.cols + start.col];
  visited[queue[0]] = 1;
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const col = cur % sector.cols;
    const row = Math.floor(cur / sector.cols);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    for (let i = 0; i < dirs.length; i++) {
      const nc = col + dirs[i][0];
      const nr = row + dirs[i][1];
      if (!isWalkableCell(sector, nc, nr)) continue;
      const nIdx = nr * sector.cols + nc;
      if (!visited[nIdx]) {
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (!isWalkableCell(sector, a.col, a.row)) {
      errors.push(`Sector "${sector.id}" anchor ${a.label} sits on non-walkable tile (${a.col},${a.row}).`);
    } else if (!visited[a.row * sector.cols + a.col]) {
      errors.push(`Sector "${sector.id}" anchor ${a.label} is disconnected from ${start.label}.`);
    }
  }
}

/**
 * Validates the Act 1 Bastión region IR:
 * - All 10 canonical sectors exist with matching roles and bidirectional gates.
 * - Refuges contain zero encounter zones.
 * - Every required Act 1 story beat has a reachable sector slot over unlocked gates from entry.
 * - Every permanent shortcut switch sits in a reachable sector and unlocks a real gate key.
 * - Intra-sector tile BFS confirms every spawn, gate, switch, and story interactable is connected.
 */
export function validateBastionAct1Region(region: WorldRegionIR = getBastionAct1Region()): BastionValidationReport {
  const errors: string[] = [];

  if (region.regionId !== BASTION_REGION_ID) {
    errors.push(`Expected regionId "${BASTION_REGION_ID}", got "${region.regionId}".`);
  }
  if (region.entrySectorId !== BASTION_ENTRY_SECTOR_ID) {
    errors.push(`Expected entrySectorId "${BASTION_ENTRY_SECTOR_ID}", got "${region.entrySectorId}".`);
  }

  for (const sectorId of Object.keys(BASTION_SECTOR_ROLES) as BastionSectorId[]) {
    const sector = region.sectorById[sectorId];
    if (!sector) {
      errors.push(`Missing required Bastión sector "${sectorId}".`);
      continue;
    }
    if (BASTION_SECTOR_ROLES[sectorId] === 'refuge' && sector.encounterZones.length > 0) {
      errors.push(`Refuge sector "${sectorId}" must have 0 encounterZones.`);
    }
    for (const gate of sector.gates) {
      const target = region.sectorById[gate.targetSectorId];
      if (!target) {
        errors.push(`Gate "${gate.id}" in "${sectorId}" targets unknown sector "${gate.targetSectorId}".`);
        continue;
      }
      if (!target.spawns.some((sp) => sp.spawnId === gate.targetSpawnId)) {
        errors.push(`Gate "${gate.id}" in "${sectorId}" targets missing spawn "${gate.targetSpawnId}".`);
      }
      if (!target.gates.some((rg) => rg.targetSectorId === sectorId)) {
        errors.push(`Gate "${gate.id}" in "${sectorId}" -> "${gate.targetSectorId}" has no return gate.`);
      }
    }
    checkSectorTileConnectivity(sector, errors);
  }

  // BFS over unlocked-by-default gates from entry sector
  const reachable = new Set<string>();
  if (region.sectorById[region.entrySectorId]) {
    const queue: string[] = [region.entrySectorId];
    reachable.add(region.entrySectorId);
    while (queue.length > 0) {
      const curId = queue.shift()!;
      const cur = region.sectorById[curId];
      if (!cur) continue;
      for (const gate of cur.gates) {
        if (gate.lockKey) continue;
        if (!reachable.has(gate.targetSectorId)) {
          reachable.add(gate.targetSectorId);
          queue.push(gate.targetSectorId);
        }
      }
    }
  }

  for (const edge of BASTION_ORDERED_ROUTE) {
    const fromSector = region.sectorById[edge.from];
    if (!fromSector) continue;
    const match = fromSector.gates.find((g) => g.targetSectorId === edge.to && (edge.lockKey ? g.lockKey === edge.lockKey : !g.lockKey));
    if (!match) {
      errors.push(`Route edge ${edge.from} -> ${edge.to} (${edge.kind}) is missing a matching SectorGate.`);
    }
  }

  const foundSwitches = new Map<string, string>();
  for (const sec of region.sectors) {
    for (const sw of sec.switches) {
      foundSwitches.set(sw.unlocksGateKey, sec.id);
    }
  }
  for (const shortcutId of BASTION_SHORTCUT_IDS) {
    const ownerSector = foundSwitches.get(shortcutId);
    if (!ownerSector) {
      errors.push(`Missing ShortcutSwitch for "${shortcutId}".`);
    } else if (!reachable.has(ownerSector)) {
      errors.push(`ShortcutSwitch "${shortcutId}" in "${ownerSector}" is not reachable without shortcuts.`);
    }
  }

  const reachableBeatIds: BastionStoryBeatId[] = [];
  for (const slot of BASTION_STORY_SLOTS) {
    const sec = region.sectorById[slot.sectorId];
    if (!sec) {
      errors.push(`Story beat "${slot.beatId}" points to missing sector "${slot.sectorId}".`);
      continue;
    }
    if (getBastionSectorRole(slot.sectorId) !== slot.role) {
      errors.push(`Story beat "${slot.beatId}" role mismatch on "${slot.sectorId}".`);
      continue;
    }
    if (slot.interactableNodeId && !sec.interactables.some((n) => n.nodeId === slot.interactableNodeId)) {
      errors.push(`Story beat "${slot.beatId}" missing interactable "${slot.interactableNodeId}" in "${slot.sectorId}".`);
      continue;
    }
    if (slot.encounterZoneId && !sec.encounterZones.some((z) => z.zoneId === slot.encounterZoneId)) {
      errors.push(`Story beat "${slot.beatId}" missing encounterZone "${slot.encounterZoneId}" in "${slot.sectorId}".`);
      continue;
    }
    if (!reachable.has(slot.sectorId)) {
      errors.push(`Story beat "${slot.beatId}" in "${slot.sectorId}" is not reachable from "${region.entrySectorId}".`);
      continue;
    }
    reachableBeatIds.push(slot.beatId);
  }

  return {
    ok: errors.length === 0,
    errors,
    reachableSectorIds: [...reachable],
    reachableBeatIds,
    shortcutIds: [...foundSwitches.keys()].sort(),
  };
}
