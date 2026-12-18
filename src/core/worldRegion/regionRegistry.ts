/**
 * Multi-Region World Registry & Unlock Gate:
 * - Registers Region I (`crucible_region_1`, 9 sectors) and Region II (`voltaic_sanctum_2`, 8 sectors).
 * - Unlocks Region II once `crucible_region_1` is in `WorldSaveV2.conqueredRegions[]` OR Living Codex >= 18 entries.
 * - Exposes cross-region Waypoint resolution for RegionWorldMapModal & fast travel.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { CodexState } from '../codex';
import { getCachedWorldSaveV2, getLivingCodexCount } from '../save/worldSaveStore';
import {
  ALL_WORLD_WAYPOINTS,
  CRUCIBLE_REGION_1_ID,
  HUB_WAYPOINT_ID,
  REGION_2_CODEX_UNLOCK_THRESHOLD,
  VOLTAIC_REGION_2_WAYPOINTS,
  VOLTAIC_SANCTUM_2_ID,
  WORLD_WAYPOINT_MAP,
  WORLD_WAYPOINTS,
  type WorldSaveV2,
  type WorldWaypointDef,
} from '../save/worldSaveTypes';
import { getCrucibleRegion1, getVoltaicSanctumRegion2 } from './ldtkLoader';
import type { WorldRegionIR } from './worldRegionTypes';

export type RegisteredRegionId = typeof CRUCIBLE_REGION_1_ID | typeof VOLTAIC_SANCTUM_2_ID;

export interface RegionSubBiomeLegend {
  readonly id: string;
  readonly label: string;
  readonly color: string;
}

export interface WorldRegionRegistryEntry {
  readonly id: RegisteredRegionId;
  readonly actNumber: 1 | 2;
  readonly tabLabel: string;
  readonly title: string;
  readonly subtitle: string;
  readonly accentColor: string;
  readonly bossShortLabel: string;
  readonly miniBossShortLabel: string;
  readonly unlockHint: string;
  readonly subBiomes: readonly RegionSubBiomeLegend[];
  readonly waypoints: readonly WorldWaypointDef[];
  readonly getRegion: () => WorldRegionIR;
}

export const WORLD_REGION_REGISTRY: readonly WorldRegionRegistryEntry[] = [
  {
    id: CRUCIBLE_REGION_1_ID,
    actNumber: 1,
    tabLabel: 'Región I · Crisol',
    title: 'Las Tierras del Crisol',
    subtitle: 'Acto I · 9 Sectores · Bastión, Talleres y Corona',
    accentColor: '#fb923c',
    bossShortLabel: 'Arquitecto',
    miniBossShortLabel: 'Capataz',
    unlockHint: 'Disponible desde el inicio',
    subBiomes: [
      { id: 'bastion_frontier', label: 'Bastión Fronterizo', color: '#fb923c' },
      { id: 'slag_workshops', label: 'Talleres de Escoria', color: '#f97316' },
      { id: 'crucible_crown', label: 'Corona del Crisol', color: '#e11d48' },
    ],
    waypoints: WORLD_WAYPOINTS,
    getRegion: getCrucibleRegion1,
  },
  {
    id: VOLTAIC_SANCTUM_2_ID,
    actNumber: 2,
    tabLabel: 'Región II · Sagrario',
    title: 'El Sagrario Voltaico',
    subtitle: 'Acto II · 8 Sectores · Galerías del Condensador y Aguja',
    accentColor: '#38bdf8',
    bossShortLabel: 'Soberana',
    miniBossShortLabel: 'Centinela',
    unlockHint: `Requiere conquistar Región I o ≥ ${REGION_2_CODEX_UNLOCK_THRESHOLD} entradas del Códice Vivo`,
    subBiomes: [
      { id: 'capacitor_galleries', label: 'Galerías del Condensador', color: '#38bdf8' },
      { id: 'sovereign_spire', label: 'Aguja de la Soberana', color: '#c084fc' },
    ],
    waypoints: VOLTAIC_REGION_2_WAYPOINTS,
    getRegion: getVoltaicSanctumRegion2,
  },
] as const;

export const WORLD_REGION_REGISTRY_MAP: Readonly<Record<RegisteredRegionId, WorldRegionRegistryEntry>> = {
  crucible_region_1: WORLD_REGION_REGISTRY[0],
  voltaic_sanctum_2: WORLD_REGION_REGISTRY[1],
};

/** Evaluates whether a world region is unlocked in `WorldSaveV2` / Living Codex. */
export function isRegionUnlocked(
  regionId: string,
  save: WorldSaveV2 = getCachedWorldSaveV2(),
  codex?: CodexState,
): boolean {
  if (regionId === VOLTAIC_SANCTUM_2_ID) {
    return (
      save.conqueredRegions.includes(CRUCIBLE_REGION_1_ID) ||
      getLivingCodexCount(save, codex) >= REGION_2_CODEX_UNLOCK_THRESHOLD
    );
  }
  return true;
}

export function getRegionRegistryEntry(regionId: string): WorldRegionRegistryEntry {
  return regionId === VOLTAIC_SANCTUM_2_ID
    ? WORLD_REGION_REGISTRY_MAP.voltaic_sanctum_2
    : WORLD_REGION_REGISTRY_MAP.crucible_region_1;
}

export function getRegionWaypoints(regionId: string): readonly WorldWaypointDef[] {
  return ALL_WORLD_WAYPOINTS.filter((w) => w.regionId === regionId);
}

/** Validates cross-region fast travel to Hub or any discovered Waypoint in an unlocked region. */
export function resolveCrossRegionWaypoint(
  targetId: string,
  save: WorldSaveV2 = getCachedWorldSaveV2(),
  codex?: CodexState,
): { ok: boolean; isHub: boolean; waypoint: WorldWaypointDef | null; reason?: string } {
  if (targetId === HUB_WAYPOINT_ID) {
    return { ok: true, isHub: true, waypoint: null };
  }
  const wp = WORLD_WAYPOINT_MAP[targetId] ?? null;
  if (!wp) return { ok: false, isHub: false, waypoint: null, reason: 'Punto de Viaje desconocido.' };
  if (!isRegionUnlocked(wp.regionId, save, codex)) {
    return { ok: false, isHub: false, waypoint: null, reason: WORLD_REGION_REGISTRY_MAP.voltaic_sanctum_2.unlockHint };
  }
  return { ok: true, isHub: false, waypoint: wp };
}
