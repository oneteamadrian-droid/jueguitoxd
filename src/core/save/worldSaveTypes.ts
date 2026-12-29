/**
 * Persistent ARPG World Profile (`WorldSaveV2`) Contract, Validation, Legacy Migration
 * & Living Codex Milestones:
 * Stored alongside (never replacing) `RunSuspendSaveV1`. Pure headless TS (zero DOM, zero Math.random).
 */
import { RPG_FACTION_IDS, type RpgFactionId } from '../../data/rpgCore';
import { isRunFantasyId, type RunFantasyId } from '../../data/runFantasies';
import { isCrucibleRelicId, RIFT_PRESSURE_MAX, RIFT_PRESSURE_MIN, CRUCIBLE_MAX_LEVEL, type CrucibleRelicId } from '../../data/crucibleMutators';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { HudCrucibleEndgameSnapshot } from '../crucibleEndgameTypes';
import type { WeaponId } from '../types';
import { createDefaultNarrativeMemory, sanitizeNarrativeMemory, type NarrativeMemory } from '../narrative/narrativeMemory';
import {
  createEmptySectorSiegeScars,
  FRONT_OWNERS,
  isFrontOwner,
  mergeSectorSiegeScars,
  sanitizeAct1FrontSave,
  sanitizeSectorSiegeScars,
  sanitizeSiegeScarsMap,
  type Act1FrontSaveState,
  type FrontOwner,
  type SectorSiegeScars,
  type SiegeScarDeathMarker,
} from './bastionSaveTypes';

export {
  createEmptySectorSiegeScars,
  FRONT_OWNERS,
  isFrontOwner,
  mergeSectorSiegeScars,
  sanitizeAct1FrontSave,
  sanitizeSectorSiegeScars,
  sanitizeSiegeScarsMap,
  type Act1FrontSaveState,
  type FrontOwner,
  type SectorSiegeScars,
  type SiegeScarDeathMarker,
};

export const WORLD_SAVE_SCHEMA_VERSION = 2 as const;
export const WORLD_SAVE_STORAGE_KEY = 'jueguitoxd.worldProfile.v2' as const;
export const HUB_WAYPOINT_ID = 'hub' as const;
export const WEAPON_MASTERY_KILLS_REQUIRED = 15 as const;
export const WEAPON_MASTERY_BOSS_KILLS_REQUIRED = 1 as const;
export const HUB_SMUGGLED_STASH_COST_SHARDS = 120 as const;

export const LEGACY_OUTSKIRTS_REGION_ID = 'outskirts_region' as const;
export const CRUCIBLE_REGION_1_ID = 'crucible_region_1' as const;
export const VOLTAIC_SANCTUM_2_ID = 'voltaic_sanctum_2' as const;
export const REGION_2_CODEX_UNLOCK_THRESHOLD = 18 as const;

/** Backward-compatible legacy `outskirts` sector ID mapping into Region 1 ("Las Tierras del Crisol"). */
export const LEGACY_SECTOR_MIGRATION_MAP: Readonly<Record<string, string>> = {
  sector_a: 'outpost_gate',
  sector_b: 'ruined_courtyard',
  sector_c: 'foundry_watch',
};

export const LEGACY_SHORTCUT_MIGRATION_MAP: Readonly<Record<string, string>> = {
  west_gate: 'west_shortcut',
};

export interface RecoveryEchoState {
  regionId: string;
  sectorId: string;
  x: number;
  y: number;
  shards: number;
}

export interface WeaponMasteryProgress {
  kills: number;
  bossKills: number;
}

export type CodexMilestoneId =
  | 'camp_forge_free_reroll'
  | 'hub_attunement'
  | 'shrine_free_pact_slot'
  | 'hub_smuggled_stash';

export interface CodexMilestoneDef {
  readonly id: CodexMilestoneId;
  readonly threshold: 6 | 14 | 24 | 36;
  readonly title: string;
  readonly description: string;
}

/** Living Codex Milestones: variety & agency only (zero flat % damage inflation). */
export const LIVING_CODEX_MILESTONES: readonly CodexMilestoneDef[] = [
  { id: 'camp_forge_free_reroll', threshold: 6, title: 'Tirada de Forja Gratuita', description: '1 relanzamiento gratuito por visita en la Forja de Campamento.' },
  { id: 'hub_attunement', threshold: 14, title: 'Sintonía de Amarra', description: 'Elige 1 Fantasía preferida para sesgar el primer borrador de Reliquias.' },
  { id: 'shrine_free_pact_slot', threshold: 24, title: 'Ranura de Santuario sin Coste', description: '+1 ranura de Pacto de Sacrificio con 0 penalización de HP máx.' },
  { id: 'hub_smuggled_stash', threshold: 36, title: 'Alijo de Contrabando', description: 'Desbloquea el Alijo de Contrabando (Reliquia doble Fantasía) en Amarra.' },
] as const;

export interface WorldWaypointDef {
  readonly id: string;
  readonly regionId: string;
  readonly sectorId: string;
  readonly spawnId: string;
  readonly label: string;
  readonly anchorNodeId: string;
  readonly x: number;
  readonly y: number;
}

/** Canonical Region 1 ("Las Tierras del Crisol") Waypoints (S1, S5, S8). */
export const WORLD_WAYPOINTS: readonly WorldWaypointDef[] = [
  { id: 'wp_outpost_gate', regionId: CRUCIBLE_REGION_1_ID, sectorId: 'outpost_gate', spawnId: 'hub_entry', label: 'S1 · Puerta del Puesto', anchorNodeId: 'cr1_s1_hub_waypoint', x: 768, y: 864 },
  { id: 'wp_slag_crossroads', regionId: CRUCIBLE_REGION_1_ID, sectorId: 'slag_crossroads', spawnId: 'from_s2', label: 'S5 · Cruce de Escoria', anchorNodeId: 'cr1_s5_waypoint', x: 960, y: 704 },
  { id: 'wp_crucible_sanctum', regionId: CRUCIBLE_REGION_1_ID, sectorId: 'crucible_sanctum', spawnId: 'from_s5', label: 'S8 · Sagrario del Crisol', anchorNodeId: 'cr1_s8_waypoint', x: 832, y: 576 },
] as const;

/** Canonical Region 2 ("El Sagrario Voltaico") Waypoints (#4 V1, #5 V5, #6 V7). */
export const VOLTAIC_REGION_2_WAYPOINTS: readonly WorldWaypointDef[] = [
  { id: 'wp_sanctum_threshold', regionId: VOLTAIC_SANCTUM_2_ID, sectorId: 'sanctum_threshold', spawnId: 'hub_entry', label: 'V1 · Umbral del Sagrario', anchorNodeId: 'vs2_v1_waypoint', x: 768, y: 864 },
  { id: 'wp_static_promenade', regionId: VOLTAIC_SANCTUM_2_ID, sectorId: 'static_promenade', spawnId: 'from_v2', label: 'V5 · Paseo Estático', anchorNodeId: 'vs2_v5_waypoint', x: 960, y: 704 },
  { id: 'wp_resonator_causeway', regionId: VOLTAIC_SANCTUM_2_ID, sectorId: 'resonator_causeway', spawnId: 'from_v5', label: 'V7 · Calzada Resonadora', anchorNodeId: 'vs2_v7_waypoint', x: 896, y: 576 },
] as const;

export const ALL_WORLD_WAYPOINTS: readonly WorldWaypointDef[] = [
  ...WORLD_WAYPOINTS,
  ...VOLTAIC_REGION_2_WAYPOINTS,
] as const;

/** Legacy pilot-region Waypoint aliases retained for backward-compatible saves & tests. */
export const LEGACY_WORLD_WAYPOINTS: readonly WorldWaypointDef[] = [
  { id: 'wp_sector_a', regionId: LEGACY_OUTSKIRTS_REGION_ID, sectorId: 'sector_a', spawnId: 'hub_entry', label: 'Sector A · Puesto Fronterizo', anchorNodeId: 'outskirts_return_hub', x: 736, y: 864 },
  { id: 'wp_sector_c', regionId: LEGACY_OUTSKIRTS_REGION_ID, sectorId: 'sector_c', spawnId: 'from_west_shortcut', label: 'Sector C · Bastión del Atajo', anchorNodeId: 'bastion_reward_shrine', x: 736, y: 224 },
] as const;

export const WORLD_WAYPOINT_MAP: Readonly<Record<string, WorldWaypointDef>> = Object.fromEntries(
  [...ALL_WORLD_WAYPOINTS, ...LEGACY_WORLD_WAYPOINTS].map((w) => [w.id, w]),
);

export interface WorldSaveV2 {
  schemaVersion: typeof WORLD_SAVE_SCHEMA_VERSION;
  savedAt: number;
  unlockedShortcuts: string[];
  discoveredSectors: string[];
  discoveredWaypoints: string[];
  discoveredSecrets: string[];
  conqueredRegions: string[];
  lastWaypointId?: string;
  factionReputation: Record<RpgFactionId, number>;
  codexUnlockedIds: string[];
  masteredWeapons: WeaponId[];
  weaponMasteryProgress: Partial<Record<WeaponId, WeaponMasteryProgress>>;
  securedShards: number;
  recoveryEcho?: RecoveryEchoState;
  hubAttunementTag?: RunFantasyId;
  smuggledStashPurchases?: number;
  /** Optional Phase 2 Rift Crisis endgame fields (strictly backward-compatible). */
  riftPressure?: number;
  purifiedSectorsCount?: number;
  maxCrucibleLevel?: number;
  unlockedCrucibleRelics?: CrucibleRelicId[];
  dailyBestScores?: Record<string, number>;
  /** Optional Phase 3 non-blocking diegetic onboarding completed cue IDs (backward-compatible). */
  onboardingDone?: string[];
  /** Optional Phase 4 unlocked platform/gameplay achievements (backward-compatible). */
  unlockedAchievements?: string[];
  /** Optional cross-run narrative memory for the reactive radio (backward-compatible). */
  narrativeMemory?: NarrativeMemory;
  /** Optional Act 1 Bastión dynamic front ownership & step counter (backward-compatible). */
  act1Front?: Act1FrontSaveState;
  /** Optional per-sector "Memoria del Barro" siege scars (backward-compatible). */
  siegeScars?: Record<string, SectorSiegeScars>;
}

export interface HudWorldBackboneSnapshot {
  securedShards: number;
  discoveredSectors: string[];
  discoveredWaypoints: string[];
  discoveredSecrets: string[];
  conqueredRegions: string[];
  unlockedShortcutsCount: number;
  unlockedShortcuts: string[];
  codexCount: number;
  unlockedMilestoneIds: CodexMilestoneId[];
  masteredWeapons: WeaponId[];
  hubAttunementTag?: RunFantasyId;
  recoveryEcho: RecoveryEchoState | null;
  forgeFreeRerollAvailable: boolean;
  shrineFreePactAvailable: boolean;
  smuggledStashUnlocked: boolean;
  smuggledStashCostShards?: number;
  smuggledRelicsCount: number;
  fastTravelDestinations?: Array<{ id: string; label: string; isHub: boolean; regionId?: string; sectorId?: string }>;
  crucibleEndgame?: HudCrucibleEndgameSnapshot;
}

type UnknownRecord = Record<string, unknown>;
const isRecord = (v: unknown): v is UnknownRecord => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function uniqueStrings(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function mapLegacySectorId(sectorId: string): string {
  return LEGACY_SECTOR_MIGRATION_MAP[sectorId] ?? sectorId;
}

export function mapLegacyRegionId(regionId: string): string {
  return regionId === LEGACY_OUTSKIRTS_REGION_ID ? CRUCIBLE_REGION_1_ID : regionId;
}

export function createDefaultWorldSaveV2(nowMs = 0): WorldSaveV2 {
  return {
    schemaVersion: WORLD_SAVE_SCHEMA_VERSION,
    savedAt: Math.max(0, Math.floor(nowMs)),
    unlockedShortcuts: [],
    discoveredSectors: [],
    discoveredWaypoints: [],
    discoveredSecrets: [],
    conqueredRegions: [],
    factionReputation: { iron_forge: 0, sigil_conclave: 0, abyss_scavengers: 0 },
    codexUnlockedIds: [],
    masteredWeapons: [],
    weaponMasteryProgress: {},
    securedShards: 0,
    smuggledStashPurchases: 0,
    riftPressure: 0,
    purifiedSectorsCount: 0,
    maxCrucibleLevel: 0,
    unlockedCrucibleRelics: [],
    dailyBestScores: {},
    onboardingDone: [],
    unlockedAchievements: [],
    narrativeMemory: createDefaultNarrativeMemory(),
    siegeScars: {},
  };
}

function sanitizeRecoveryEcho(raw: unknown): RecoveryEchoState | undefined {
  if (!isRecord(raw) || typeof raw.regionId !== 'string' || typeof raw.sectorId !== 'string') return undefined;
  if (!isFiniteNum(raw.x) || !isFiniteNum(raw.y) || !isFiniteNum(raw.shards) || raw.shards <= 0) return undefined;
  return {
    regionId: mapLegacyRegionId(raw.regionId),
    sectorId: mapLegacySectorId(raw.sectorId),
    x: Math.round(raw.x),
    y: Math.round(raw.y),
    shards: Math.floor(raw.shards),
  };
}

/** Validates, sanitizes, and transparently migrates legacy `outskirts` IDs into a strict `WorldSaveV2`. */
export function validateWorldSaveV2(raw: unknown): WorldSaveV2 | null {
  if (!isRecord(raw) || raw.schemaVersion !== WORLD_SAVE_SCHEMA_VERSION) return null;
  const rep: Record<RpgFactionId, number> = { iron_forge: 0, sigil_conclave: 0, abyss_scavengers: 0 };
  if (isRecord(raw.factionReputation)) {
    for (const fId of RPG_FACTION_IDS) {
      if (isFiniteNum(raw.factionReputation[fId])) rep[fId] = Math.round(raw.factionReputation[fId]);
    }
  }
  const masteredWeapons = uniqueStrings(raw.masteredWeapons).filter((w): w is WeaponId => w in WEAPON_META_MAP);
  const progress: Partial<Record<WeaponId, WeaponMasteryProgress>> = {};
  if (isRecord(raw.weaponMasteryProgress)) {
    for (const [k, v] of Object.entries(raw.weaponMasteryProgress)) {
      if (!(k in WEAPON_META_MAP) || !isRecord(v)) continue;
      progress[k as WeaponId] = {
        kills: isFiniteNum(v.kills) ? Math.max(0, Math.floor(v.kills)) : 0,
        bossKills: isFiniteNum(v.bossKills) ? Math.max(0, Math.floor(v.bossKills)) : 0,
      };
    }
  }

  // Backward-compatible legacy `outskirts` migration (`sector_a/b/c` -> Region 1 IDs)
  const rawSectors = uniqueStrings(raw.discoveredSectors);
  const discoveredSectors = uniqueStrings(rawSectors.map(mapLegacySectorId));

  const rawShortcuts = uniqueStrings(raw.unlockedShortcuts);
  const shortcutsSet = new Set(rawShortcuts);
  for (const key of rawShortcuts) {
    const mapped = LEGACY_SHORTCUT_MIGRATION_MAP[key];
    if (mapped) shortcutsSet.add(mapped);
  }

  const rawWaypoints = uniqueStrings(raw.discoveredWaypoints);
  const waypointsSet = new Set(rawWaypoints);
  if (waypointsSet.has('wp_sector_a')) waypointsSet.add('wp_outpost_gate');
  if (waypointsSet.has('wp_sector_c')) waypointsSet.add('wp_crucible_sanctum');

  const recoveryEcho = sanitizeRecoveryEcho(raw.recoveryEcho);
  const hubAttunementTag = typeof raw.hubAttunementTag === 'string' && isRunFantasyId(raw.hubAttunementTag) ? raw.hubAttunementTag : undefined;
  const lastWaypointId = typeof raw.lastWaypointId === 'string' && raw.lastWaypointId.trim().length > 0 ? raw.lastWaypointId : undefined;
  const riftPressure = isFiniteNum(raw.riftPressure)
    ? Math.max(RIFT_PRESSURE_MIN, Math.min(RIFT_PRESSURE_MAX, Math.floor(raw.riftPressure)))
    : 0;
  const purifiedSectorsCount = isFiniteNum(raw.purifiedSectorsCount) ? Math.max(0, Math.floor(raw.purifiedSectorsCount)) : 0;
  const maxCrucibleLevel = isFiniteNum(raw.maxCrucibleLevel)
    ? Math.max(0, Math.min(CRUCIBLE_MAX_LEVEL, Math.floor(raw.maxCrucibleLevel)))
    : 0;
  const unlockedCrucibleRelics = uniqueStrings(raw.unlockedCrucibleRelics).filter(isCrucibleRelicId);
  const dailyBestScores: Record<string, number> = {};
  if (isRecord(raw.dailyBestScores)) {
    for (const [k, v] of Object.entries(raw.dailyBestScores)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && isFiniteNum(v) && v >= 0) {
        dailyBestScores[k] = Math.floor(v);
      }
    }
  }
  const act1Front = sanitizeAct1FrontSave(raw.act1Front);
  const siegeScars = sanitizeSiegeScarsMap(raw.siegeScars);
  return {
    schemaVersion: WORLD_SAVE_SCHEMA_VERSION,
    savedAt: isFiniteNum(raw.savedAt) ? Math.max(0, Math.floor(raw.savedAt)) : 0,
    unlockedShortcuts: [...shortcutsSet],
    discoveredSectors,
    discoveredWaypoints: [...waypointsSet],
    discoveredSecrets: uniqueStrings(raw.discoveredSecrets),
    conqueredRegions: uniqueStrings(raw.conqueredRegions),
    ...(lastWaypointId ? { lastWaypointId } : {}),
    factionReputation: rep,
    codexUnlockedIds: uniqueStrings(raw.codexUnlockedIds),
    masteredWeapons,
    weaponMasteryProgress: progress,
    securedShards: isFiniteNum(raw.securedShards) ? Math.max(0, Math.floor(raw.securedShards)) : 0,
    ...(recoveryEcho ? { recoveryEcho } : {}),
    ...(hubAttunementTag ? { hubAttunementTag } : {}),
    smuggledStashPurchases: isFiniteNum(raw.smuggledStashPurchases) ? Math.max(0, Math.floor(raw.smuggledStashPurchases)) : 0,
    riftPressure,
    purifiedSectorsCount,
    maxCrucibleLevel,
    unlockedCrucibleRelics,
    dailyBestScores,
    onboardingDone: uniqueStrings(raw.onboardingDone),
    unlockedAchievements: uniqueStrings(raw.unlockedAchievements),
    narrativeMemory: sanitizeNarrativeMemory(raw.narrativeMemory),
    ...(act1Front ? { act1Front } : {}),
    siegeScars,
  };
}
