/**
 * Act 4 Territorio de las Cenizas (`cenizasAct4`) Region Loader, 3 Route Chapters & BFS Validator:
 * - Exposes the connected 8-sector Salinar map under corrosive rain (2 warm refuges, 6 landmarks).
 * - Exposes sector roles (`landmark | refuge`), ordered route graph, permanent shortcuts,
 *   all 8 Act 4 story slots, refinery second-valve bypass, and the 3 Act 4 route opening chapters.
 * - Proves via inter-sector + intra-sector tile BFS that every Act 4 story beat and all 3 route
 *   openings are reachable without locked shortcuts and that refuges have 0 encounter zones.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import {
  CAMPAIGN_ROUTE_IDS,
  getActiveCampaignRoute,
  type CampaignRouteGuideId,
  type CampaignRouteId,
} from '../narrative/campaignRoutes';
import type { NarrativeMemory } from '../narrative/narrativeMemory';
import { hasStoryFact } from '../narrative/storyFacts';
import { CENIZAS_REGION_ID, getCenizasAct4Region } from './ldtkLoader';
import { REGION_CELL, type WorldRegionIR, type WorldSectorIR } from './worldRegionTypes';

export { CENIZAS_REGION_ID, getCenizasAct4Region };

export const ACT4_CENIZAS_ACT_ID = 'act_4_ashes' as const;
export const CENIZAS_ENTRY_SECTOR_ID: CenizasSectorId = 'cenizas_r1_tercer_poste';
export const CENIZAS_ENTRY_SPAWN_ID = 'hub_entry' as const;
export const CENIZAS_FLARE_RED_HEX = '#d9534f' as const;
export const CENIZAS_ASH_RAIN_HEX = '#b5c2b7' as const;

export type CenizasSectorRole = 'landmark' | 'refuge';
export type CenizasSectorId =
  | 'cenizas_r1_tercer_poste' | 'cenizas_l1_trinchera_caidos' | 'cenizas_l2_refineria_plagada'
  | 'cenizas_l3_bastion_ceniza' | 'cenizas_r2_puesto_lluvia' | 'cenizas_l4_crater_eclipse'
  | 'cenizas_l5_tribunal' | 'cenizas_l6_deposito';

export type CenizasStorySlotId =
  | 'third_post' | 'echo_warnings' | 'mariscal_leal' | 'km9_confession'
  | 'los_nueve' | 'tribunal' | 'el_deposito' | 'ada_rivas';

export type Act4LaOrillaTruceCondition =
  | 'surrender_weapon' | 'ithe_vouch' | 'heavy_silence' | 'cautious_entry';

export interface CenizasRouteEdge {
  readonly from: CenizasSectorId;
  readonly to: CenizasSectorId;
  readonly kind: 'spine' | 'shortcut';
  readonly lockKey?: string;
}

export interface CenizasStorySlotDef {
  readonly slotId: CenizasStorySlotId;
  readonly label: string;
  readonly sectorId: CenizasSectorId;
  readonly role: CenizasSectorRole;
  readonly interactableNodeId?: string;
  readonly encounterZoneId?: string;
}

export interface Act4RouteOpeningChapter {
  readonly routeId: CampaignRouteId;
  readonly title: string;
  readonly guideId: CampaignRouteGuideId;
  readonly guideName: string;
  readonly premise: string;
  readonly entrySectorId: CenizasSectorId;
  readonly entrySpawnId: string;
  readonly focusSectorId: CenizasSectorId;
  readonly openingLine: string;
  readonly companionNote: string;
  readonly requiresWeaponSurrender: boolean;
  readonly truceCondition: Act4LaOrillaTruceCondition | null;
}

export interface RefineryValveBypassResolution {
  readonly bypassAvailable: boolean;
  readonly sectorId: 'cenizas_l2_refineria_plagada';
  readonly bypassNodeId: 'cenizas_l2_valve_bypass';
  readonly choirZoneId: 'cz_l2_refineria_coro';
  readonly summary: string;
}

export interface CenizasValidationReport {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly reachableSectorIds: readonly string[];
  readonly reachableStorySlotIds: readonly CenizasStorySlotId[];
  readonly resolvedRouteIds: readonly CampaignRouteId[];
  readonly shortcutIds: readonly string[];
}

export const CENIZAS_SECTOR_ROLES: Readonly<Record<CenizasSectorId, CenizasSectorRole>> = {
  cenizas_r1_tercer_poste: 'refuge',
  cenizas_l1_trinchera_caidos: 'landmark',
  cenizas_l2_refineria_plagada: 'landmark',
  cenizas_l3_bastion_ceniza: 'landmark',
  cenizas_r2_puesto_lluvia: 'refuge',
  cenizas_l4_crater_eclipse: 'landmark',
  cenizas_l5_tribunal: 'landmark',
  cenizas_l6_deposito: 'landmark',
};

export const CENIZAS_REFUGE_IDS: readonly CenizasSectorId[] = ['cenizas_r1_tercer_poste', 'cenizas_r2_puesto_lluvia'];
export const CENIZAS_LANDMARK_IDS: readonly CenizasSectorId[] = [
  'cenizas_l1_trinchera_caidos', 'cenizas_l2_refineria_plagada', 'cenizas_l3_bastion_ceniza',
  'cenizas_l4_crater_eclipse', 'cenizas_l5_tribunal', 'cenizas_l6_deposito',
];
export const CENIZAS_SHORTCUT_IDS: readonly string[] = [
  'shortcut_r1_bastion', 'shortcut_r2_tribunal', 'shortcut_r2_deposito',
];

export const CENIZAS_ORDERED_ROUTE: readonly CenizasRouteEdge[] = [
  { from: 'cenizas_r1_tercer_poste', to: 'cenizas_l1_trinchera_caidos', kind: 'spine' },
  { from: 'cenizas_l1_trinchera_caidos', to: 'cenizas_l2_refineria_plagada', kind: 'spine' },
  { from: 'cenizas_l2_refineria_plagada', to: 'cenizas_l3_bastion_ceniza', kind: 'spine' },
  { from: 'cenizas_l3_bastion_ceniza', to: 'cenizas_r2_puesto_lluvia', kind: 'spine' },
  { from: 'cenizas_r2_puesto_lluvia', to: 'cenizas_l4_crater_eclipse', kind: 'spine' },
  { from: 'cenizas_l4_crater_eclipse', to: 'cenizas_l5_tribunal', kind: 'spine' },
  { from: 'cenizas_l5_tribunal', to: 'cenizas_l6_deposito', kind: 'spine' },
  { from: 'cenizas_l3_bastion_ceniza', to: 'cenizas_r1_tercer_poste', kind: 'shortcut', lockKey: 'shortcut_r1_bastion' },
  { from: 'cenizas_l5_tribunal', to: 'cenizas_r2_puesto_lluvia', kind: 'shortcut', lockKey: 'shortcut_r2_tribunal' },
  { from: 'cenizas_l6_deposito', to: 'cenizas_r2_puesto_lluvia', kind: 'shortcut', lockKey: 'shortcut_r2_deposito' },
];

export const CENIZAS_STORY_SLOTS: readonly CenizasStorySlotDef[] = [
  { slotId: 'third_post', label: 'El tercer poste · Kael baja contigo', sectorId: 'cenizas_r1_tercer_poste', role: 'refuge', interactableNodeId: 'cenizas_r1_third_post' },
  { slotId: 'echo_warnings', label: 'Los tres avisos del primer eco', sectorId: 'cenizas_l1_trinchera_caidos', role: 'landmark', interactableNodeId: 'cenizas_l1_echo_radio' },
  { slotId: 'mariscal_leal', label: 'El Mariscal de Ceniza · Goran Leal', sectorId: 'cenizas_l3_bastion_ceniza', role: 'landmark', interactableNodeId: 'cenizas_l3_mariscal_leal' },
  { slotId: 'km9_confession', label: 'El kilómetro nueve · Confesión de Kael', sectorId: 'cenizas_l3_bastion_ceniza', role: 'landmark', interactableNodeId: 'cenizas_l3_km9_post' },
  { slotId: 'los_nueve', label: 'Los nueve bajo la lluvia', sectorId: 'cenizas_l4_crater_eclipse', role: 'landmark', interactableNodeId: 'cenizas_l4_los_nueve' },
  { slotId: 'tribunal', label: 'El Tribunal · Máquina namar desenterrada', sectorId: 'cenizas_l5_tribunal', role: 'landmark', interactableNodeId: 'cenizas_l5_tribunal_machine' },
  { slotId: 'el_deposito', label: 'El Depósito · Guerra de tres ejércitos', sectorId: 'cenizas_l6_deposito', role: 'landmark', interactableNodeId: 'cenizas_l6_deposito_trench', encounterZoneId: 'cz_l6_deposito_front' },
  { slotId: 'ada_rivas', label: 'Serafín de Ceniza · Ada Rivas', sectorId: 'cenizas_l6_deposito', role: 'landmark', interactableNodeId: 'cenizas_l6_ada_beacon', encounterZoneId: 'cz_l6_ada_rivas' },
];

export function isCenizasRegionId(regionId: string | null | undefined): boolean {
  return regionId === CENIZAS_REGION_ID;
}
export function isCenizasSectorId(sectorId: string): sectorId is CenizasSectorId {
  return Object.prototype.hasOwnProperty.call(CENIZAS_SECTOR_ROLES, sectorId);
}
export function getCenizasSectorRole(sectorId: string): CenizasSectorRole | null {
  return isCenizasSectorId(sectorId) ? CENIZAS_SECTOR_ROLES[sectorId] : null;
}
export function isCenizasRefugeSector(sectorId: string): boolean {
  return getCenizasSectorRole(sectorId) === 'refuge';
}
export function isCenizasLandmarkSector(sectorId: string): boolean {
  return getCenizasSectorRole(sectorId) === 'landmark';
}
export function getCenizasStorySlotsForSector(sectorId: string): readonly CenizasStorySlotDef[] {
  return CENIZAS_STORY_SLOTS.filter((slot) => slot.sectorId === sectorId);
}

type Act4OpeningMemorySlice = Pick<NarrativeMemory, 'activeRouteId' | 'facts'>;

function buildLaOrillaChapter(memory: Pick<NarrativeMemory, 'facts'>): Act4RouteOpeningChapter {
  const base = {
    routeId: 'la_orilla' as const, title: 'La otra orilla', guideId: 'yhara' as const, guideName: 'Yhara Dal',
    premise: 'Entras en el campamento sahri con Yhara.',
    entrySectorId: CENIZAS_ENTRY_SECTOR_ID, entrySpawnId: CENIZAS_ENTRY_SPAWN_ID,
    focusSectorId: 'cenizas_l1_trinchera_caidos' as const,
  };
  if (hasStoryFact(memory, 'act1.truce.broken')) {
    return {
      ...base, requiresWeaponSurrender: true, truceCondition: 'surrender_weapon',
      openingLine: 'Los centinelas de la Marea cruzan los fusiles en la entrada: si rompes la tregua, entregas tu arma antes de pisar el campamento.',
      companionNote: 'Tregua rota en Acto 1: el campamento sahri exige que entregues el arma para entrar.',
    };
  }
  if (hasStoryFact(memory, 'act1.truce.teru_shot')) {
    return {
      ...base, requiresWeaponSurrender: false, truceCondition: 'ithe_vouch',
      openingLine: 'Ithe baja el farol bajo la lluvia y traduce tu paso ante los puestos sahri sin levantar la vista.',
      companionNote: 'Yhara abre el campamento sahri e Ithe media con las patrullas de la Marea.',
    };
  }
  if (hasStoryFact(memory, 'act1.truce.watched')) {
    return {
      ...base, requiresWeaponSurrender: false, truceCondition: 'heavy_silence',
      openingLine: 'Yhara cruza la lona mojada sin volver la cara; nadie en el campamento traduce lo que dicen en voz baja.',
      companionNote: 'Entras al campamento sahri con Yhara, sin intérprete entre las dos líneas.',
    };
  }
  return {
    ...base, requiresWeaponSurrender: false, truceCondition: 'cautious_entry',
    openingLine: 'Bajo las lonas de sal húmeda arden hornillos pequeños; Yhara aparta el tejido y señala el camino hacia Salinar.',
    companionNote: 'Caminas por la otra orilla junto a Yhara hacia el depósito de Salinar.',
  };
}

/**
 * Resolves the active Act 4 route opening chapter (`RUTAS.md` Acto 4):
 * - `la_linea`: *La línea* (resistes con los que quedan junto a Kael)
 * - `la_orilla`: *La otra orilla* (entras en el campamento sahri con Yhara; si rompiste la tregua exigen entregar el arma)
 * - `el_umbral`: *El tercer poste* (caminas entre los muertos con Mara)
 * Legacy saves without `activeRouteId` default cleanly to `la_linea`.
 */
export function resolveAct4RouteOpening(
  memory: Act4OpeningMemorySlice,
  routeOverride?: CampaignRouteId | null,
): Act4RouteOpeningChapter {
  const routeId: CampaignRouteId = routeOverride ?? getActiveCampaignRoute(memory) ?? 'la_linea';
  if (routeId === 'la_orilla') return buildLaOrillaChapter(memory);
  if (routeId === 'el_umbral') {
    return {
      routeId: 'el_umbral', title: 'El tercer poste', guideId: 'mara', guideName: 'Médica Mara',
      premise: 'Caminas entre los muertos con Mara.',
      entrySectorId: CENIZAS_ENTRY_SECTOR_ID, entrySpawnId: CENIZAS_ENTRY_SPAWN_ID,
      focusSectorId: 'cenizas_l4_crater_eclipse',
      openingLine: 'Mara deja la bolsa junto al tercer poste y escucha la lluvia caer sobre cascos que ya no están.',
      companionNote: 'Caminas entre los muertos con Mara para oír cada nombre antes del depósito.',
      requiresWeaponSurrender: false, truceCondition: null,
    };
  }
  return {
    routeId: 'la_linea', title: 'La línea', guideId: 'kael', guideName: 'Comandante Kael',
    premise: 'Resistes con los que quedan junto a Kael.',
    entrySectorId: CENIZAS_ENTRY_SECTOR_ID, entrySpawnId: CENIZAS_ENTRY_SPAWN_ID,
    focusSectorId: 'cenizas_l3_bastion_ceniza',
    openingLine: 'Kael apoya la mano en el tercer poste bajo la lluvia: hasta aquí llegó la última vez y esta vez no se detiene.',
    companionNote: 'Resistes la línea con los que quedan junto a Kael rumbo al Bastión de Ceniza.',
    requiresWeaponSurrender: false, truceCondition: null,
  };
}

/** Evaluates whether the second-valve bypass around the Choir of the Matriarch is open in `cenizas_l2_refineria_plagada`. */
export function resolveRefineryValveBypass(
  memory: Pick<NarrativeMemory, 'facts'>,
  warning1BelievedOverride?: boolean,
): RefineryValveBypassResolution {
  const bypassAvailable = warning1BelievedOverride ?? memory.facts.includes('act4.echo.believed');
  return {
    bypassAvailable,
    sectorId: 'cenizas_l2_refineria_plagada',
    bypassNodeId: 'cenizas_l2_valve_bypass',
    choirZoneId: 'cz_l2_refineria_coro',
    summary: bypassAvailable
      ? 'Segundo desvío de válvula abierto: rodeas el Coro de la Matriarca por el corredor de lluvia.'
      : 'Sin creer el primer aviso: entras por la nave principal en mitad del canto de la refinería.',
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

/** Validates the 8-sector Act 4 Cenizas region IR via inter-sector + intra-sector tile BFS. */
export function validateCenizasAct4Region(region: WorldRegionIR = getCenizasAct4Region()): CenizasValidationReport {
  const errors: string[] = [];
  if (region.regionId !== CENIZAS_REGION_ID) errors.push(`Expected regionId "${CENIZAS_REGION_ID}", got "${region.regionId}".`);
  if (region.entrySectorId !== CENIZAS_ENTRY_SECTOR_ID) errors.push(`Expected entrySectorId "${CENIZAS_ENTRY_SECTOR_ID}", got "${region.entrySectorId}".`);

  for (const sectorId of Object.keys(CENIZAS_SECTOR_ROLES) as CenizasSectorId[]) {
    const sector = region.sectorById[sectorId];
    if (!sector) { errors.push(`Missing required Cenizas sector "${sectorId}".`); continue; }
    if (CENIZAS_SECTOR_ROLES[sectorId] === 'refuge' && sector.encounterZones.length > 0) {
      errors.push(`Refuge sector "${sectorId}" must have 0 encounterZones.`);
    }
    for (const gate of sector.gates) {
      const target = region.sectorById[gate.targetSectorId];
      if (!target) { errors.push(`Gate "${gate.id}" targets unknown sector.`); continue; }
      if (!target.spawns.some((sp) => sp.spawnId === gate.targetSpawnId)) errors.push(`Gate "${gate.id}" missing spawn "${gate.targetSpawnId}".`);
      if (!target.gates.some((rg) => rg.targetSectorId === sectorId)) errors.push(`Gate "${gate.id}" has no return gate.`);
    }
    for (const lt of sector.lights) {
      if (lt.color !== CENIZAS_FLARE_RED_HEX && lt.color !== CENIZAS_ASH_RAIN_HEX) {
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

  for (const edge of CENIZAS_ORDERED_ROUTE) {
    const fromSec = region.sectorById[edge.from];
    if (!fromSec?.gates.some((g) => g.targetSectorId === edge.to && (edge.lockKey ? g.lockKey === edge.lockKey : !g.lockKey))) {
      errors.push(`Route edge ${edge.from} -> ${edge.to} (${edge.kind}) missing SectorGate.`);
    }
  }

  const foundSwitches = new Map<string, string>();
  for (const sec of region.sectors) for (const sw of sec.switches) foundSwitches.set(sw.unlocksGateKey, sec.id);
  for (const shortcutId of CENIZAS_SHORTCUT_IDS) {
    const owner = foundSwitches.get(shortcutId);
    if (!owner) errors.push(`Missing ShortcutSwitch "${shortcutId}".`);
    else if (!reachable.has(owner)) errors.push(`ShortcutSwitch "${shortcutId}" in "${owner}" unreachable.`);
  }

  const reachableStorySlotIds: CenizasStorySlotId[] = [];
  for (const slot of CENIZAS_STORY_SLOTS) {
    const sec = region.sectorById[slot.sectorId];
    if (!sec || !reachable.has(slot.sectorId)) { errors.push(`Story slot "${slot.slotId}" unreachable.`); continue; }
    if (getCenizasSectorRole(slot.sectorId) !== slot.role) { errors.push(`Story slot "${slot.slotId}" role mismatch.`); continue; }
    if (slot.interactableNodeId && !sec.interactables.some((n) => n.nodeId === slot.interactableNodeId)) { errors.push(`Story slot "${slot.slotId}" missing node.`); continue; }
    if (slot.encounterZoneId && !sec.encounterZones.some((z) => z.zoneId === slot.encounterZoneId)) { errors.push(`Story slot "${slot.slotId}" missing zone.`); continue; }
    reachableStorySlotIds.push(slot.slotId);
  }

  const resolvedRouteIds: CampaignRouteId[] = [];
  for (const routeId of CAMPAIGN_ROUTE_IDS) {
    const ch = resolveAct4RouteOpening({ activeRouteId: routeId, facts: [] });
    if (!region.sectorById[ch.entrySectorId]?.spawns.some((s) => s.spawnId === ch.entrySpawnId)) { errors.push(`Route "${routeId}" invalid entry.`); continue; }
    if (!region.sectorById[ch.focusSectorId] || !reachable.has(ch.focusSectorId)) { errors.push(`Route "${routeId}" focus unreachable.`); continue; }
    resolvedRouteIds.push(routeId);
  }

  return {
    ok: errors.length === 0,
    errors,
    reachableSectorIds: [...reachable],
    reachableStorySlotIds,
    resolvedRouteIds,
    shortcutIds: [...foundSwitches.keys()].sort(),
  };
}
