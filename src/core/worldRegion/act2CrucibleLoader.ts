/**
 * Act 2 Crisol Profano (`act_2_crucible`) Territory Loader, Route Openings & Story-Slot Validator:
 * - Folds the existing 9-sector `crucibleRegion1.ldtk.json` region cleanly into Act 2 without
 *   altering `crucibleRegion1` waypoints, conquered regions, shortcuts, or legacy tests.
 * - Maps all 5 canonical Act 2 landmarks (Caldera del Yunque, Puente de Escoria, Altar de Fundición,
 *   Santuario Ígneo, Galería Nueve), 2 safe refuges, and 10 Act 2 story slots.
 * - Resolves the 3 route-specific Act 2 openings (`la_linea`, `la_orilla` with Act 1 truce variants,
 *   `el_umbral`) using `getActiveCampaignRoute`.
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
import { CRUCIBLE_REGION_1_ID } from '../save/worldSaveTypes';
import { getCrucibleRegion1 } from './ldtkLoader';
import { REGION_CELL, type WorldRegionIR, type WorldSectorIR } from './worldRegionTypes';

export const ACT2_CRUCIBLE_ACT_ID = 'act_2_crucible' as const;
/** CampaignAct `worldRegionId` alias linking Act 2 to the 9-sector Crisol map. */
export const ACT2_CRUCIBLE_WORLD_REGION_ID = 'crucibleRegion1' as const;
/** Underlying LDtk & WorldSaveV2 canonical region ID preserved for lossless saves. */
export const ACT2_CRUCIBLE_REGION_ID = CRUCIBLE_REGION_1_ID;
export const ACT2_CRUCIBLE_ENTRY_SECTOR_ID: Act2CrucibleSectorId = 'outpost_gate';
export const ACT2_CRUCIBLE_ENTRY_SPAWN_ID = 'hub_entry' as const;

export type Act2CrucibleSectorRole = 'refuge' | 'landmark' | 'stretch';
export type Act2CrucibleSectorId =
  | 'outpost_gate' | 'ruined_courtyard' | 'sunken_aqueduct' | 'foundry_watch'
  | 'slag_crossroads' | 'flooded_catacomb_entry' | 'obsidian_bridge'
  | 'crucible_sanctum' | 'architect_forge_arena';

export type Act2LandmarkId =
  | 'caldera_del_yunque' | 'puente_de_escoria' | 'altar_de_fundicion'
  | 'santuario_igneo' | 'galeria_nueve';

export type Act2StorySlotId =
  | 'route_opening' | 'nadir_overwatch' | 'korvus_confession' | 'galeria_nueve'
  | 'olmedo_papers_1' | 'olmedo_papers_2' | 'olmedo_papers_3'
  | 'descent_entry' | 'fire_decision' | 'olmedo_boss';

export type Act2LaOrillaTruceVariant =
  | 'ithe_offers_water' | 'yhara_two_bodies' | 'weapons_drawn_silent' | 'silent_queue';

export interface Act2LandmarkDef {
  readonly landmarkId: Act2LandmarkId;
  readonly name: string;
  readonly sectorId: Act2CrucibleSectorId;
  readonly description: string;
}

export interface Act2StorySlotDef {
  readonly slotId: Act2StorySlotId;
  readonly label: string;
  readonly sectorId: Act2CrucibleSectorId;
  readonly landmarkId?: Act2LandmarkId;
  readonly interactableNodeId?: string;
  readonly encounterZoneId?: string;
}

export interface Act2RouteOpeningDescriptor {
  readonly routeId: CampaignRouteId;
  readonly title: string;
  readonly guideId: CampaignRouteGuideId;
  readonly guideName: string;
  readonly premise: string;
  readonly entrySectorId: Act2CrucibleSectorId;
  readonly entrySpawnId: string;
  readonly focusSectorId: Act2CrucibleSectorId;
  readonly openingLine: string;
  readonly companionNote: string;
  readonly truceVariant: Act2LaOrillaTruceVariant | null;
  readonly itheOffersWater: boolean;
  readonly yharaBodiesCount: number;
  readonly weaponsDrawnSilent: boolean;
}

export interface Act2CrucibleValidationReport {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly reachableSectorIds: readonly string[];
  readonly resolvedLandmarkIds: readonly Act2LandmarkId[];
  readonly reachableStorySlotIds: readonly Act2StorySlotId[];
  readonly resolvedRouteIds: readonly CampaignRouteId[];
  readonly shortcutIds: readonly string[];
}

export const ACT2_CRUCIBLE_SECTOR_ROLES: Readonly<Record<Act2CrucibleSectorId, Act2CrucibleSectorRole>> = {
  outpost_gate: 'refuge',
  ruined_courtyard: 'stretch',
  sunken_aqueduct: 'stretch',
  foundry_watch: 'landmark',
  slag_crossroads: 'stretch',
  flooded_catacomb_entry: 'landmark',
  obsidian_bridge: 'landmark',
  crucible_sanctum: 'refuge',
  architect_forge_arena: 'landmark',
};

export const ACT2_CRUCIBLE_REFUGE_IDS: readonly Act2CrucibleSectorId[] = ['outpost_gate', 'crucible_sanctum'];
export const ACT2_CRUCIBLE_SHORTCUT_IDS: readonly string[] = ['west_shortcut', 'foundry_bridge', 'bastion_lift'];

export const ACT2_CRUCIBLE_LANDMARKS: readonly Act2LandmarkDef[] = [
  { landmarkId: 'caldera_del_yunque', name: 'Caldera del Yunque', sectorId: 'foundry_watch', description: 'Donde trabajó Ferro; el metal mantiene un rumor de comedor lleno.' },
  { landmarkId: 'galeria_nueve', name: 'Galería Nueve', sectorId: 'flooded_catacomb_entry', description: 'Tramo tapiado donde murieron diecinueve zapadores agarrados del cinturón.' },
  { landmarkId: 'puente_de_escoria', name: 'Puente de Escoria', sectorId: 'obsidian_bridge', description: 'Cuarenta metros sin barandilla sobre el canal de fundición.' },
  { landmarkId: 'santuario_igneo', name: 'Santuario Ígneo', sectorId: 'crucible_sanctum', description: 'Cámara de respiro antes del crisol principal; aquí se decide el fuego.' },
  { landmarkId: 'altar_de_fundicion', name: 'Altar de Fundición', sectorId: 'architect_forge_arena', description: 'Mesa de laboratorio de Berta Olmedo bajo las runas fundidas.' },
];

export const ACT2_CRUCIBLE_STORY_SLOTS: readonly Act2StorySlotDef[] = [
  { slotId: 'route_opening', label: 'Apertura de ruta · Boca del Crisol', sectorId: 'outpost_gate', interactableNodeId: 'cr1_s1_hub_waypoint' },
  { slotId: 'nadir_overwatch', label: 'Cobertura de Nadir a ras de suelo', sectorId: 'ruined_courtyard', encounterZoneId: 'cr1_s2_west_plaza' },
  { slotId: 'olmedo_papers_1', label: 'Papel de Olmedo I · Tabla de rendimiento', sectorId: 'ruined_courtyard', interactableNodeId: 'cr1_s2_shrine' },
  { slotId: 'olmedo_papers_2', label: 'Papel de Olmedo II · Pozo de salmuera', sectorId: 'sunken_aqueduct', interactableNodeId: 'cr1_s3_wager_shrine' },
  { slotId: 'korvus_confession', label: 'La confesión de Korvus', sectorId: 'foundry_watch', landmarkId: 'caldera_del_yunque', interactableNodeId: 'cr1_s4_camp_forge' },
  { slotId: 'galeria_nueve', label: 'El Coro de la Galería Nueve', sectorId: 'flooded_catacomb_entry', landmarkId: 'galeria_nueve', encounterZoneId: 'cr1_s6_catacomb_guard' },
  { slotId: 'descent_entry', label: 'Entrada a El Descenso (cuatro pisos)', sectorId: 'flooded_catacomb_entry', landmarkId: 'galeria_nueve', interactableNodeId: 'cr1_s6_tide_pit_portal' },
  { slotId: 'olmedo_papers_3', label: 'Papel de Olmedo III · Ruta del Puente de Escoria', sectorId: 'obsidian_bridge', landmarkId: 'puente_de_escoria', encounterZoneId: 'cr1_s7_bridge_ambush' },
  { slotId: 'fire_decision', label: 'La decisión del fuego', sectorId: 'crucible_sanctum', landmarkId: 'santuario_igneo', interactableNodeId: 'cr1_s8_shrine' },
  { slotId: 'olmedo_boss', label: 'Oráculo Sigilista · Berta Olmedo', sectorId: 'architect_forge_arena', landmarkId: 'altar_de_fundicion', encounterZoneId: 'cr1_s9_world_boss' },
];

export function isAct2CrucibleRegionId(regionId: string | null | undefined): boolean {
  return regionId === ACT2_CRUCIBLE_REGION_ID || regionId === ACT2_CRUCIBLE_WORLD_REGION_ID;
}

export function getAct2CrucibleRegion(): WorldRegionIR {
  return getCrucibleRegion1();
}

export function isAct2CrucibleSectorId(sectorId: string): sectorId is Act2CrucibleSectorId {
  return Object.prototype.hasOwnProperty.call(ACT2_CRUCIBLE_SECTOR_ROLES, sectorId);
}

export function getAct2CrucibleSectorRole(sectorId: string): Act2CrucibleSectorRole | null {
  return isAct2CrucibleSectorId(sectorId) ? ACT2_CRUCIBLE_SECTOR_ROLES[sectorId] : null;
}

export function isAct2CrucibleRefugeSector(sectorId: string): boolean {
  return getAct2CrucibleSectorRole(sectorId) === 'refuge';
}

export function getAct2LandmarkForSector(sectorId: string): Act2LandmarkDef | null {
  return ACT2_CRUCIBLE_LANDMARKS.find((lm) => lm.sectorId === sectorId) ?? null;
}

export function getAct2StorySlotsForSector(sectorId: string): readonly Act2StorySlotDef[] {
  return ACT2_CRUCIBLE_STORY_SLOTS.filter((slot) => slot.sectorId === sectorId);
}

type OpeningMemorySlice = Pick<NarrativeMemory, 'activeRouteId' | 'facts'>;

function makeLaOrillaDescriptor(
  truceVariant: Act2LaOrillaTruceVariant,
  openingLine: string,
  companionNote: string,
  itheOffersWater: boolean,
  yharaBodiesCount: number,
  weaponsDrawnSilent: boolean,
): Act2RouteOpeningDescriptor {
  return {
    routeId: 'la_orilla',
    title: 'La cola del horno',
    guideId: 'yhara',
    guideName: 'Yhara Dal',
    premise: 'Cruzas con sus muertos.',
    entrySectorId: ACT2_CRUCIBLE_ENTRY_SECTOR_ID,
    entrySpawnId: ACT2_CRUCIBLE_ENTRY_SPAWN_ID,
    focusSectorId: 'slag_crossroads',
    openingLine,
    companionNote,
    truceVariant,
    itheOffersWater,
    yharaBodiesCount,
    weaponsDrawnSilent,
  };
}

function buildLaOrillaOpening(memory: Pick<NarrativeMemory, 'facts'>): Act2RouteOpeningDescriptor {
  if (hasStoryFact(memory, 'act1.truce.teru_shot')) {
    return makeLaOrillaDescriptor(
      'ithe_offers_water',
      'Ithe te tiende la cantimplora en la cola del horno y aparta la vista.',
      'Ithe sigue vivo junto a la fila sahri; ofrece agua sin mirarte.',
      true, 1, false,
    );
  }
  if (hasStoryFact(memory, 'act1.truce.watched')) {
    return makeLaOrillaDescriptor(
      'yhara_two_bodies',
      'Yhara avanza por la cola del horno con dos cuerpos envueltos en sal.',
      'Yhara trae dos cuerpos a la boca del horno: Teru e Ithe.',
      false, 2, false,
    );
  }
  if (hasStoryFact(memory, 'act1.truce.broken')) {
    return makeLaOrillaDescriptor(
      'weapons_drawn_silent',
      'En la cola del horno las dos filas llevan el arma fuera y nadie habla.',
      'Tregua rota en el Bastión: armas desenfundadas y silencio en la cola.',
      false, 1, true,
    );
  }
  return makeLaOrillaDescriptor(
    'silent_queue',
    'Soldados de los dos bandos esperan turno junto a la boca del horno sin hablar.',
    'La cola avanza despacio hacia el horno compartido.',
    false, 1, false,
  );
}

/**
 * Resolves the canonical Act 2 route opening from `NarrativeMemory.activeRouteId`
 * (via `getActiveCampaignRoute`), defaulting to `'la_linea'` for legacy saves without a route.
 */
export function resolveAct2RouteOpening(
  memory: OpeningMemorySlice,
  routeOverride?: CampaignRouteId | null,
): Act2RouteOpeningDescriptor {
  const routeId: CampaignRouteId = routeOverride ?? getActiveCampaignRoute(memory) ?? 'la_linea';
  if (routeId === 'la_orilla') return buildLaOrillaOpening(memory);
  if (routeId === 'el_umbral') {
    return {
      routeId: 'el_umbral',
      title: 'Las voces de abajo',
      guideId: 'mara',
      guideName: 'Médica Mara',
      premise: 'Buscas a quien está ardiendo.',
      entrySectorId: ACT2_CRUCIBLE_ENTRY_SECTOR_ID,
      entrySpawnId: ACT2_CRUCIBLE_ENTRY_SPAWN_ID,
      focusSectorId: 'flooded_catacomb_entry',
      openingLine: 'Mara apoya el oído en la tubería caliente: alguien sigue hablando dentro del metal.',
      companionNote: 'Mara baja contigo hacia la Galería Nueve para escuchar antes de disparar.',
      truceVariant: null,
      itheOffersWater: false,
      yharaBodiesCount: 0,
      weaponsDrawnSilent: false,
    };
  }
  return {
    routeId: 'la_linea',
    title: 'El turno de noche',
    guideId: 'kael',
    guideName: 'Comandante Kael',
    premise: 'Mantienes vivo el horno.',
    entrySectorId: ACT2_CRUCIBLE_ENTRY_SECTOR_ID,
    entrySpawnId: ACT2_CRUCIBLE_ENTRY_SPAWN_ID,
    focusSectorId: 'foundry_watch',
    openingLine: 'Kael revisa los manómetros de la boca sur: si el horno se enfría, Amarra queda a oscuras.',
    companionNote: 'Kael sostiene el turno de noche desde la Caldera del Yunque.',
    truceVariant: null,
    itheOffersWater: false,
    yharaBodiesCount: 0,
    weaponsDrawnSilent: false,
  };
}

function isWalkableCell(sector: WorldSectorIR, col: number, row: number): boolean {
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return false;
  const code = sector.collisionGrid[row * sector.cols + col];
  return code === REGION_CELL.EMPTY || code === REGION_CELL.BRIDGE;
}

function validateSectorAnchorsWalkable(sector: WorldSectorIR, errors: string[]): void {
  const ts = sector.tileSize;
  const points: Array<[string, number, number]> = [
    ...sector.spawns.map((sp): [string, number, number] => [`spawn:${sp.spawnId}`, sp.x, sp.y]),
    ...sector.gates.map((gt): [string, number, number] => [`gate:${gt.id}`, gt.x + gt.width * 0.5, gt.y + gt.height * 0.5]),
    ...sector.switches.map((sw): [string, number, number] => [`switch:${sw.shortcutId}`, sw.x, sw.y]),
    ...sector.interactables.map((n): [string, number, number] => [`node:${n.nodeId}`, n.x, n.y]),
  ];
  for (const [label, x, y] of points) {
    if (!isWalkableCell(sector, Math.floor(x / ts), Math.floor(y / ts))) {
      errors.push(`Sector "${sector.id}" anchor ${label} sits on non-walkable tile.`);
    }
  }
}

/**
 * Validates that the folded 9-sector Crisol Profano region resolves every landmark, refuge,
 * permanent shortcut, Act 2 story slot, and all 3 route openings cleanly without locked shortcuts.
 */
export function validateAct2CrucibleRegion(
  region: WorldRegionIR = getAct2CrucibleRegion(),
): Act2CrucibleValidationReport {
  const errors: string[] = [];
  if (region.regionId !== ACT2_CRUCIBLE_REGION_ID) errors.push(`Expected regionId "${ACT2_CRUCIBLE_REGION_ID}", got "${region.regionId}".`);
  if (region.entrySectorId !== ACT2_CRUCIBLE_ENTRY_SECTOR_ID) errors.push(`Expected entrySectorId "${ACT2_CRUCIBLE_ENTRY_SECTOR_ID}", got "${region.entrySectorId}".`);

  for (const sectorId of Object.keys(ACT2_CRUCIBLE_SECTOR_ROLES) as Act2CrucibleSectorId[]) {
    const sector = region.sectorById[sectorId];
    if (!sector) { errors.push(`Missing required Act 2 Crisol sector "${sectorId}".`); continue; }
    if (ACT2_CRUCIBLE_SECTOR_ROLES[sectorId] === 'refuge' && sector.encounterZones.length > 0) {
      errors.push(`Refuge sector "${sectorId}" must have 0 encounterZones.`);
    }
    validateSectorAnchorsWalkable(sector, errors);
  }

  const reachable = new Set<string>();
  if (region.sectorById[region.entrySectorId]) {
    const queue: string[] = [region.entrySectorId];
    reachable.add(region.entrySectorId);
    while (queue.length > 0) {
      const cur = region.sectorById[queue.shift()!];
      for (const gate of cur?.gates ?? []) {
        if (!gate.lockKey && !reachable.has(gate.targetSectorId)) {
          reachable.add(gate.targetSectorId);
          queue.push(gate.targetSectorId);
        }
      }
    }
  }

  const foundSwitches = new Map<string, string>();
  for (const sec of region.sectors) for (const sw of sec.switches) foundSwitches.set(sw.unlocksGateKey, sec.id);
  for (const shortcutId of ACT2_CRUCIBLE_SHORTCUT_IDS) {
    const owner = foundSwitches.get(shortcutId);
    if (!owner) errors.push(`Missing ShortcutSwitch "${shortcutId}".`);
    else if (!reachable.has(owner)) errors.push(`ShortcutSwitch "${shortcutId}" in "${owner}" is unreachable.`);
  }

  const resolvedLandmarkIds: Act2LandmarkId[] = [];
  for (const lm of ACT2_CRUCIBLE_LANDMARKS) {
    if (!region.sectorById[lm.sectorId] || !reachable.has(lm.sectorId)) errors.push(`Landmark "${lm.landmarkId}" unreachable.`);
    else resolvedLandmarkIds.push(lm.landmarkId);
  }

  const reachableStorySlotIds: Act2StorySlotId[] = [];
  for (const slot of ACT2_CRUCIBLE_STORY_SLOTS) {
    const sec = region.sectorById[slot.sectorId];
    if (!sec || !reachable.has(slot.sectorId)) { errors.push(`Story slot "${slot.slotId}" unreachable.`); continue; }
    if (slot.interactableNodeId && !sec.interactables.some((n) => n.nodeId === slot.interactableNodeId)) {
      errors.push(`Story slot "${slot.slotId}" missing interactable "${slot.interactableNodeId}".`); continue;
    }
    if (slot.encounterZoneId && !sec.encounterZones.some((z) => z.zoneId === slot.encounterZoneId)) {
      errors.push(`Story slot "${slot.slotId}" missing encounterZone "${slot.encounterZoneId}".`); continue;
    }
    reachableStorySlotIds.push(slot.slotId);
  }

  const resolvedRouteIds: CampaignRouteId[] = [];
  for (const routeId of CAMPAIGN_ROUTE_IDS) {
    const opening = resolveAct2RouteOpening({ activeRouteId: routeId, facts: [] });
    const entrySec = region.sectorById[opening.entrySectorId];
    const focusSec = region.sectorById[opening.focusSectorId];
    if (!entrySec?.spawns.some((s) => s.spawnId === opening.entrySpawnId)) {
      errors.push(`Route "${routeId}" opening entry "${opening.entrySectorId}:${opening.entrySpawnId}" invalid.`); continue;
    }
    if (!focusSec || !reachable.has(opening.focusSectorId)) {
      errors.push(`Route "${routeId}" focus sector "${opening.focusSectorId}" unreachable.`); continue;
    }
    resolvedRouteIds.push(routeId);
  }

  return {
    ok: errors.length === 0,
    errors,
    reachableSectorIds: [...reachable],
    resolvedLandmarkIds,
    reachableStorySlotIds,
    resolvedRouteIds,
    shortcutIds: [...foundSwitches.keys()].sort(),
  };
}
