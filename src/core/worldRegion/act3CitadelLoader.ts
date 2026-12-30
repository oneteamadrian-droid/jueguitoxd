/**
 * Act 3 Ciudadela del Velo (`act_3_veil`) Territory Loader, Wrong-Memory Rooms,
 * Route Confidant Framing & Story-Slot Validator:
 * - Folds the existing 8-sector `voltaicSanctum2.ldtk.json` region cleanly into Act 3 without
 *   altering `voltaic_sanctum_2` waypoints, conquered regions, shortcuts, or legacy tests.
 * - Maps all 4 canonical Act 3 landmarks (Observatorio Helado, Salón de Prismas,
 *   Claustro del Silencio, Cúpula del Velo), safe refuge, and all 10 Act 3 story slots.
 * - Resolves route confidant framing (`la_linea` -> Kael, `la_orilla` -> Yhara, `el_umbral` -> Mara)
 *   and Act 3 wrong-memory room inversions from Act 1 Compuerta facts.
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
import { VOLTAIC_SANCTUM_2_ID } from '../save/worldSaveTypes';
import { getVoltaicSanctumRegion2 } from './ldtkLoader';
import { REGION_CELL, type WorldRegionIR, type WorldSectorIR } from './worldRegionTypes';

export const ACT3_CITADEL_ACT_ID = 'act_3_veil' as const;
/** CampaignAct `worldRegionId` alias linking Act 3 to the 8-sector Ciudadela del Velo map. */
export const ACT3_CITADEL_WORLD_REGION_ID = 'voltaicSanctum2' as const;
/** Underlying LDtk & WorldSaveV2 canonical region ID preserved for lossless saves. */
export const ACT3_CITADEL_REGION_ID = VOLTAIC_SANCTUM_2_ID;
export const ACT3_CITADEL_ENTRY_SECTOR_ID: Act3CitadelSectorId = 'sanctum_threshold';
export const ACT3_CITADEL_ENTRY_SPAWN_ID = 'hub_entry' as const;

export type Act3CitadelSectorRole = 'refuge' | 'landmark' | 'stretch';
export type Act3CitadelSectorId =
  | 'sanctum_threshold' | 'capacitor_nave' | 'phase_cloister' | 'relay_overlook'
  | 'static_promenade' | 'clockwork_vault_entry' | 'resonator_causeway' | 'sovereign_spire_arena';

export type Act3LandmarkId =
  | 'observatorio_helado' | 'salon_de_prismas' | 'claustro_del_silencio' | 'cupula_del_velo';

export type Act3StorySlotId =
  | 'rehearsed_convo' | 'wrong_memory_room' | 'anhel_lantern' | 'nine_minutes'
  | 'hundred_bodies' | 'mara_confession' | 'first_echo_mirror'
  | 'seren_vex_list' | 'nera_dome' | 'sovereign_boss';

export type Act3WrongMemoryKind =
  | 'gate_held_open_instead' | 'gate_closed_instead'
  | 'batteries_still_firing' | 'rollcall_four_living';

export interface Act3LandmarkDef {
  readonly landmarkId: Act3LandmarkId;
  readonly name: string;
  readonly sectorId: Act3CitadelSectorId;
  readonly description: string;
}

export interface Act3StorySlotDef {
  readonly slotId: Act3StorySlotId;
  readonly label: string;
  readonly sectorId: Act3CitadelSectorId;
  readonly landmarkId?: Act3LandmarkId;
  readonly interactableNodeId?: string;
  readonly encounterZoneId?: string;
}

export interface Act3RouteConfidantDescriptor {
  readonly routeId: CampaignRouteId;
  readonly title: string;
  readonly confidantId: CampaignRouteGuideId;
  readonly confidantName: string;
  readonly sharedTruth: string;
  readonly framingLine: string;
  readonly companionNote: string;
  readonly entrySectorId: Act3CitadelSectorId;
  readonly entrySpawnId: string;
  readonly focusSectorId: Act3CitadelSectorId;
}

export interface Act3WrongMemoryRoomDescriptor {
  readonly kind: Act3WrongMemoryKind;
  readonly sectorId: Act3CitadelSectorId;
  readonly mirroredFact: string | null;
  readonly title: string;
  readonly speaker: string;
  readonly breath: 'C';
  readonly invertedLine: string;
  readonly detailHint: string;
}

export interface Act3CitadelValidationReport {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly reachableSectorIds: readonly string[];
  readonly resolvedLandmarkIds: readonly Act3LandmarkId[];
  readonly reachableStorySlotIds: readonly Act3StorySlotId[];
  readonly resolvedRouteIds: readonly CampaignRouteId[];
  readonly shortcutIds: readonly string[];
}

export const ACT3_CITADEL_SHARED_TRUTH =
  'El gesto de llevarse la mano al cuello es el tuyo: la Grieta grabó la mesa de Mara y la repite.' as const;

export const ACT3_CITADEL_SECTOR_ROLES: Readonly<Record<Act3CitadelSectorId, Act3CitadelSectorRole>> = {
  sanctum_threshold: 'refuge',
  capacitor_nave: 'landmark',
  phase_cloister: 'landmark',
  relay_overlook: 'stretch',
  static_promenade: 'landmark',
  clockwork_vault_entry: 'stretch',
  resonator_causeway: 'landmark',
  sovereign_spire_arena: 'stretch',
};

export const ACT3_CITADEL_REFUGE_IDS: readonly Act3CitadelSectorId[] = ['sanctum_threshold'];
export const ACT3_CITADEL_SHORTCUT_IDS: readonly string[] = ['conduit_bypass', 'spire_elevator'];

export const ACT3_CITADEL_LANDMARKS: readonly Act3LandmarkDef[] = [
  { landmarkId: 'observatorio_helado', name: 'Observatorio Helado', sectorId: 'capacitor_nave', description: 'Agujas de vidrio sobre escarcha inmóvil; tus pasos suenan medio segundo antes que tú.' },
  { landmarkId: 'claustro_del_silencio', name: 'Claustro del Silencio', sectorId: 'phase_cloister', description: 'Antiguo hospital de campaña del Año 21, sin olor y con camas numeradas bajo cristal.' },
  { landmarkId: 'salon_de_prismas', name: 'Salón de Prismas', sectorId: 'static_promenade', description: 'Galería de espejos sin reflejo donde las siluetas aparecen a tu lado, nunca enfrente.' },
  { landmarkId: 'cupula_del_velo', name: 'Cúpula del Velo', sectorId: 'resonator_causeway', description: 'Archivo superior donde Nera sigue midiendo la misma puerta antes de la aguja del Soberano.' },
];

export const ACT3_CITADEL_STORY_SLOTS: readonly Act3StorySlotDef[] = [
  { slotId: 'rehearsed_convo', label: 'La conversación adelantada', sectorId: 'sanctum_threshold', interactableNodeId: 'vs2_v1_allied_npc' },
  { slotId: 'wrong_memory_room', label: 'Sala que te recuerda mal', sectorId: 'capacitor_nave', landmarkId: 'observatorio_helado', interactableNodeId: 'vs2_v2_shrine' },
  { slotId: 'anhel_lantern', label: 'Anhel y el farol de los sombreros', sectorId: 'relay_overlook', interactableNodeId: 'vs2_v4_forge' },
  { slotId: 'nine_minutes', label: 'Los Nueve Minutos · Osvaldo Trillo', sectorId: 'phase_cloister', landmarkId: 'claustro_del_silencio', interactableNodeId: 'vs2_v3_event' },
  { slotId: 'mara_confession', label: 'La confesión de Mara · Julio Ferrán', sectorId: 'phase_cloister', landmarkId: 'claustro_del_silencio', interactableNodeId: 'vs2_v3_wager' },
  { slotId: 'hundred_bodies', label: 'El gesto · Cien cuerpos al unísono', sectorId: 'clockwork_vault_entry', interactableNodeId: 'vs2_v6_clockwork_portal' },
  { slotId: 'first_echo_mirror', label: 'El primer eco en el espejo sin reflejo', sectorId: 'static_promenade', landmarkId: 'salon_de_prismas', interactableNodeId: 'vs2_v5_waypoint' },
  { slotId: 'seren_vex_list', label: 'La lista · Dos copias, dos letras', sectorId: 'resonator_causeway', landmarkId: 'cupula_del_velo', interactableNodeId: 'vs2_v7_forge' },
  { slotId: 'nera_dome', label: 'Nera en la Cúpula del Velo', sectorId: 'resonator_causeway', landmarkId: 'cupula_del_velo', interactableNodeId: 'vs2_v7_shrine' },
  { slotId: 'sovereign_boss', label: 'Soberano de Vidrio · El ensayo sin miedo', sectorId: 'sovereign_spire_arena', encounterZoneId: 'vs2_v8_aether_sovereign' },
];

export function isAct3CitadelRegionId(regionId: string | null | undefined): boolean {
  return regionId === ACT3_CITADEL_REGION_ID || regionId === ACT3_CITADEL_WORLD_REGION_ID;
}

export function getAct3CitadelRegion(): WorldRegionIR {
  return getVoltaicSanctumRegion2();
}

export function isAct3CitadelSectorId(sectorId: string): sectorId is Act3CitadelSectorId {
  return Object.prototype.hasOwnProperty.call(ACT3_CITADEL_SECTOR_ROLES, sectorId);
}

export function getAct3CitadelSectorRole(sectorId: string): Act3CitadelSectorRole | null {
  return isAct3CitadelSectorId(sectorId) ? ACT3_CITADEL_SECTOR_ROLES[sectorId] : null;
}

export function isAct3CitadelRefugeSector(sectorId: string): boolean {
  return getAct3CitadelSectorRole(sectorId) === 'refuge';
}

export function getAct3LandmarkForSector(sectorId: string): Act3LandmarkDef | null {
  return ACT3_CITADEL_LANDMARKS.find((lm) => lm.sectorId === sectorId) ?? null;
}

export function getAct3StorySlotsForSector(sectorId: string): readonly Act3StorySlotDef[] {
  return ACT3_CITADEL_STORY_SLOTS.filter((slot) => slot.sectorId === sectorId);
}

type CitadelRouteMemorySlice = Pick<NarrativeMemory, 'activeRouteId'>;
type WrongMemorySlice = Pick<NarrativeMemory, 'facts' | 'act1GateSacrificedAllyId'>;

/**
 * Resolves the canonical Act 3 route confidant framing (`RUTAS.md`: "El gesto: la misma verdad,
 * contada por quien más confía en ti"). Legacy saves without a route default cleanly to `la_linea`.
 */
export function resolveAct3RouteConfidant(
  memory: CitadelRouteMemorySlice,
  routeOverride?: CampaignRouteId | null,
): Act3RouteConfidantDescriptor {
  const routeId: CampaignRouteId = routeOverride ?? getActiveCampaignRoute(memory) ?? 'la_linea';
  if (routeId === 'la_orilla') {
    return {
      routeId: 'la_orilla', title: 'El gesto · Palabra de la Orilla',
      confidantId: 'yhara', confidantName: 'Yhara Dal', sharedTruth: ACT3_CITADEL_SHARED_TRUTH,
      framingLine: 'Tuve que cortar a mi hermano porque tampoco me reconoció. No fue nuestra orilla quien enseñó ese gesto a los muertos.',
      companionNote: 'Yhara camina a tu lado con el arma baja: la misma verdad, contada desde la orilla sahri.',
      entrySectorId: ACT3_CITADEL_ENTRY_SECTOR_ID, entrySpawnId: ACT3_CITADEL_ENTRY_SPAWN_ID, focusSectorId: 'static_promenade',
    };
  }
  if (routeId === 'el_umbral') {
    return {
      routeId: 'el_umbral', title: 'El gesto · Palabra del Umbral',
      confidantId: 'mara', confidantName: 'Médica Mara', sharedTruth: ACT3_CITADEL_SHARED_TRUTH,
      framingLine: 'Con Julio fallé a los nueve minutos. Contigo funcionó, y la Grieta copió cada movimiento de mi mesa.',
      companionNote: 'Mara te mira a las manos antes de entrar al Claustro: la misma verdad, dicha sin rodeos.',
      entrySectorId: ACT3_CITADEL_ENTRY_SECTOR_ID, entrySpawnId: ACT3_CITADEL_ENTRY_SPAWN_ID, focusSectorId: 'phase_cloister',
    };
  }
  return {
    routeId: 'la_linea', title: 'El gesto · Palabra de la Línea',
    confidantId: 'kael', confidantName: 'Comandante Kael', sharedTruth: ACT3_CITADEL_SHARED_TRUTH,
    framingLine: 'Llevo tres actos viendo ese pulso en el cuello y creí que era manía de cuartel. La Ciudadela no nos espía: nos ensaya.',
    companionNote: 'Kael sostiene la línea en voz baja: la misma verdad, contada por quien te dio la orden.',
    entrySectorId: ACT3_CITADEL_ENTRY_SECTOR_ID, entrySpawnId: ACT3_CITADEL_ENTRY_SPAWN_ID, focusSectorId: 'capacitor_nave',
  };
}

/**
 * Resolves the Act 3 wrong-memory room inversion (`ACTS.md`: "Salas que te recuerdan mal:
 * la compuerta del Acto 1 con la decisión contraria. Tu aliado te da las gracias por algo que no hiciste.")
 */
export function resolveAct3WrongMemoryRoom(memory: WrongMemorySlice): Act3WrongMemoryRoomDescriptor {
  if (hasStoryFact(memory, 'act1.gate.sacrificed')) {
    const allyName = memory.act1GateSacrificedAllyId === 'teo' ? 'Teo' : 'Ilsa';
    return {
      kind: 'gate_held_open_instead', sectorId: 'capacitor_nave', mirroredFact: 'act1.gate.sacrificed',
      title: 'La compuerta que no cerraste', speaker: allyName, breath: 'C',
      invertedLine: allyName === 'Teo'
        ? 'Gracias por aguantar el volante, jefe. Al final cabíamos todos.'
        : 'Gracias por no cerrar la compuerta. Sabía que aguantarías hasta el último.',
      detailHint: 'El vidrio reproduce la puerta abierta de par en par, sin marcas de cierre.',
    };
  }
  if (hasStoryFact(memory, 'act1.gate.preserved')) {
    return {
      kind: 'gate_closed_instead', sectorId: 'capacitor_nave', mirroredFact: 'act1.gate.preserved',
      title: 'La compuerta cerrada a tiempo', speaker: 'Ilsa', breath: 'C',
      invertedLine: 'Hiciste bien en cerrarla cuando te lo pedí. Los sesenta y cuatro llegaron enteros.',
      detailHint: 'La sala muestra el volante sellado y veintitrés sillas vacías que aquí nadie cuenta.',
    };
  }
  if (hasStoryFact(memory, 'act1.gate.batteries')) {
    return {
      kind: 'batteries_still_firing', sectorId: 'capacitor_nave', mirroredFact: 'act1.gate.batteries',
      title: 'Las baterías que nunca apagaste', speaker: 'Kael', breath: 'C',
      invertedLine: 'Gracias por dejar las baterías activas. Sin cobertura no habríamos salido del dique.',
      detailHint: 'Los focos de sodio barren el cristal entero como si los interruptores siguieran intactos.',
    };
  }
  return {
    kind: 'rollcall_four_living', sectorId: 'capacitor_nave', mirroredFact: null,
    title: 'El pase de lista completo', speaker: 'Teo', breath: 'C',
    invertedLine: 'Uno, dos, tres, cuatro. Gracias por traernos a todos de vuelta del Bastión.',
    detailHint: 'Nadie falta en el reflejo y nadie lleva placa de más en el bolsillo.',
  };
}

function isWalkableCell(sector: WorldSectorIR, col: number, row: number): boolean {
  if (col < 0 || col >= sector.cols || row < 0 || row >= sector.rows) return false;
  const code = sector.collisionGrid[row * sector.cols + col];
  return code === REGION_CELL.EMPTY || code === REGION_CELL.BRIDGE || code === REGION_CELL.VOLTAIC_CONDUIT;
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
 * Validates that the folded 8-sector Ciudadela del Velo region resolves every landmark, refuge,
 * permanent shortcut, all 10 Act 3 story slots, and all 3 route confidants cleanly without locked shortcuts.
 */
export function validateAct3CitadelRegion(
  region: WorldRegionIR = getAct3CitadelRegion(),
): Act3CitadelValidationReport {
  const errors: string[] = [];
  if (region.regionId !== ACT3_CITADEL_REGION_ID) errors.push(`Expected regionId "${ACT3_CITADEL_REGION_ID}", got "${region.regionId}".`);
  if (region.entrySectorId !== ACT3_CITADEL_ENTRY_SECTOR_ID) errors.push(`Expected entrySectorId "${ACT3_CITADEL_ENTRY_SECTOR_ID}", got "${region.entrySectorId}".`);

  for (const sectorId of Object.keys(ACT3_CITADEL_SECTOR_ROLES) as Act3CitadelSectorId[]) {
    const sector = region.sectorById[sectorId];
    if (!sector) { errors.push(`Missing required Act 3 Ciudadela sector "${sectorId}".`); continue; }
    if (ACT3_CITADEL_SECTOR_ROLES[sectorId] === 'refuge' && sector.encounterZones.length > 0) {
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
  for (const shortcutId of ACT3_CITADEL_SHORTCUT_IDS) {
    const owner = foundSwitches.get(shortcutId);
    if (!owner) errors.push(`Missing ShortcutSwitch "${shortcutId}".`);
    else if (!reachable.has(owner)) errors.push(`ShortcutSwitch "${shortcutId}" in "${owner}" is unreachable.`);
  }

  const resolvedLandmarkIds: Act3LandmarkId[] = [];
  for (const lm of ACT3_CITADEL_LANDMARKS) {
    if (!region.sectorById[lm.sectorId] || !reachable.has(lm.sectorId)) errors.push(`Landmark "${lm.landmarkId}" unreachable.`);
    else resolvedLandmarkIds.push(lm.landmarkId);
  }

  const reachableStorySlotIds: Act3StorySlotId[] = [];
  for (const slot of ACT3_CITADEL_STORY_SLOTS) {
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
    const confidant = resolveAct3RouteConfidant({ activeRouteId: routeId });
    const entrySec = region.sectorById[confidant.entrySectorId];
    const focusSec = region.sectorById[confidant.focusSectorId];
    if (!entrySec?.spawns.some((s) => s.spawnId === confidant.entrySpawnId)) {
      errors.push(`Route "${routeId}" confidant entry "${confidant.entrySectorId}:${confidant.entrySpawnId}" invalid.`); continue;
    }
    if (!focusSec || !reachable.has(confidant.focusSectorId)) {
      errors.push(`Route "${routeId}" focus sector "${confidant.focusSectorId}" unreachable.`); continue;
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
