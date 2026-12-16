/**
 * Persistent ARPG World Profile (`WorldSaveV2`) Contract, Validation & Living Codex Milestones:
 * Stored alongside (never replacing) `RunSuspendSaveV1`. Pure headless TS (zero DOM, zero Math.random).
 */
import { RPG_FACTION_IDS, type RpgFactionId } from '../../data/rpgCore';
import { isRunFantasyId, type RunFantasyId } from '../../data/runFantasies';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { WeaponId } from '../types';

export const WORLD_SAVE_SCHEMA_VERSION = 2 as const;
export const WORLD_SAVE_STORAGE_KEY = 'jueguitoxd.worldProfile.v2' as const;
export const HUB_WAYPOINT_ID = 'hub' as const;
export const WEAPON_MASTERY_KILLS_REQUIRED = 15 as const;
export const WEAPON_MASTERY_BOSS_KILLS_REQUIRED = 1 as const;
export const HUB_SMUGGLED_STASH_COST_SHARDS = 120 as const;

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
  { id: 'hub_attunement', threshold: 14, title: 'Sintonía del Hub', description: 'Elige 1 Fantasía preferida para sesgar el primer borrador de Reliquias.' },
  { id: 'shrine_free_pact_slot', threshold: 24, title: 'Ranura de Santuario sin Coste', description: '+1 ranura de Pacto de Sacrificio con 0 penalización de HP máx.' },
  { id: 'hub_smuggled_stash', threshold: 36, title: 'Alijo de Contrabando', description: 'Desbloquea el Alijo de Contrabando (Reliquia doble Fantasía) en el Hub.' },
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

/** Waypoint anchors bound onto Sector A & Sector C interactable anchors in the pilot region. */
export const WORLD_WAYPOINTS: readonly WorldWaypointDef[] = [
  { id: 'wp_sector_a', regionId: 'outskirts_region', sectorId: 'sector_a', spawnId: 'hub_entry', label: 'Sector A · Puesto Fronterizo', anchorNodeId: 'outskirts_return_hub', x: 736, y: 864 },
  { id: 'wp_sector_c', regionId: 'outskirts_region', sectorId: 'sector_c', spawnId: 'from_west_shortcut', label: 'Sector C · Bastión del Atajo', anchorNodeId: 'bastion_reward_shrine', x: 736, y: 224 },
] as const;

export const WORLD_WAYPOINT_MAP: Readonly<Record<string, WorldWaypointDef>> = Object.fromEntries(
  WORLD_WAYPOINTS.map((w) => [w.id, w]),
);

export interface WorldSaveV2 {
  schemaVersion: typeof WORLD_SAVE_SCHEMA_VERSION;
  savedAt: number;
  unlockedShortcuts: string[];
  discoveredSectors: string[];
  discoveredWaypoints: string[];
  lastWaypointId?: string;
  factionReputation: Record<RpgFactionId, number>;
  codexUnlockedIds: string[];
  masteredWeapons: WeaponId[];
  weaponMasteryProgress: Partial<Record<WeaponId, WeaponMasteryProgress>>;
  securedShards: number;
  recoveryEcho?: RecoveryEchoState;
  hubAttunementTag?: RunFantasyId;
  smuggledStashPurchases?: number;
}

export interface HudWorldBackboneSnapshot {
  securedShards: number;
  discoveredWaypoints: string[];
  unlockedShortcutsCount: number;
  codexCount: number;
  unlockedMilestoneIds: CodexMilestoneId[];
  masteredWeapons: WeaponId[];
  hubAttunementTag?: RunFantasyId;
  recoveryEcho: RecoveryEchoState | null;
  forgeFreeRerollAvailable: boolean;
  shrineFreePactAvailable: boolean;
  smuggledStashUnlocked: boolean;
  smuggledRelicsCount: number;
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

export function createDefaultWorldSaveV2(nowMs = 0): WorldSaveV2 {
  return {
    schemaVersion: WORLD_SAVE_SCHEMA_VERSION,
    savedAt: Math.max(0, Math.floor(nowMs)),
    unlockedShortcuts: [],
    discoveredSectors: [],
    discoveredWaypoints: [],
    factionReputation: { iron_forge: 0, sigil_conclave: 0, abyss_scavengers: 0 },
    codexUnlockedIds: [],
    masteredWeapons: [],
    weaponMasteryProgress: {},
    securedShards: 0,
    smuggledStashPurchases: 0,
  };
}

function sanitizeRecoveryEcho(raw: unknown): RecoveryEchoState | undefined {
  if (!isRecord(raw) || typeof raw.regionId !== 'string' || typeof raw.sectorId !== 'string') return undefined;
  if (!isFiniteNum(raw.x) || !isFiniteNum(raw.y) || !isFiniteNum(raw.shards) || raw.shards <= 0) return undefined;
  return { regionId: raw.regionId, sectorId: raw.sectorId, x: Math.round(raw.x), y: Math.round(raw.y), shards: Math.floor(raw.shards) };
}

/** Validates and sanitizes an unknown parsed payload into a strict `WorldSaveV2`. */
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
  const recoveryEcho = sanitizeRecoveryEcho(raw.recoveryEcho);
  const hubAttunementTag = typeof raw.hubAttunementTag === 'string' && isRunFantasyId(raw.hubAttunementTag) ? raw.hubAttunementTag : undefined;
  const lastWaypointId = typeof raw.lastWaypointId === 'string' && raw.lastWaypointId.trim().length > 0 ? raw.lastWaypointId : undefined;
  return {
    schemaVersion: WORLD_SAVE_SCHEMA_VERSION,
    savedAt: isFiniteNum(raw.savedAt) ? Math.max(0, Math.floor(raw.savedAt)) : 0,
    unlockedShortcuts: uniqueStrings(raw.unlockedShortcuts),
    discoveredSectors: uniqueStrings(raw.discoveredSectors),
    discoveredWaypoints: uniqueStrings(raw.discoveredWaypoints),
    ...(lastWaypointId ? { lastWaypointId } : {}),
    factionReputation: rep,
    codexUnlockedIds: uniqueStrings(raw.codexUnlockedIds),
    masteredWeapons,
    weaponMasteryProgress: progress,
    securedShards: isFiniteNum(raw.securedShards) ? Math.max(0, Math.floor(raw.securedShards)) : 0,
    ...(recoveryEcho ? { recoveryEcho } : {}),
    ...(hubAttunementTag ? { hubAttunementTag } : {}),
    smuggledStashPurchases: isFiniteNum(raw.smuggledStashPurchases) ? Math.max(0, Math.floor(raw.smuggledStashPurchases)) : 0,
  };
}
