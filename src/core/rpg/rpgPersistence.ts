/**
 * Versioned RPG Profile Persistence (`version: 3`) with lossless v1 -> v2 -> v3 migration,
 * retroactive skill point calculation, corrupted-data sanitization, and headless-safe storage.
 */
import { RPG_BALANCE } from '../../data/balance';
import { DEFAULT_RPG_CLASS_ID, isRpgClassId, type RpgClassId } from '../../data/classes';
import {
  isRpgAbilityModId,
  RPG_ATTRIBUTE_IDS,
  RPG_FACTION_IDS,
  WEAPON_FAMILY_IDS,
  type RpgProfileV2,
  type RpgProfileV3,
} from '../../data/rpgCore';
import { sanitizeProfile, type Profile } from '../profile';
import { cloneRpgProfile, createEmptyRpgProfile } from './rpgCharacter';
import {
  computeAvailableSkillPoints,
  resolveActiveBranchForClass,
  sanitizeUnlockedSkills,
} from './rpgClasses';

export const RPG_PROFILE_STORAGE_KEY_V3 = 'jueguitoxd.rpg.profile.v3';
export const RPG_PROFILE_STORAGE_KEY_V2 = 'jueguitoxd.rpg.profile.v2';
export const LEGACY_PROFILE_STORAGE_KEY_V1 = 'jueguitoxd.profile.v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    /* blocked private mode */
  }
  return null;
}

const nonNegInt = (v: unknown, max = 1_000_000_000): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.floor(v)) : 0;

const clampedInt = (v: unknown, min: number, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : 0;

/**
 * Lossless migration from legacy v1 `Profile` into a clean `version: 2` RPG profile.
 */
export function migrateProfileV1ToV2(rawV1: unknown): RpgProfileV2 {
  const v1 = sanitizeProfile(rawV1);
  const base = createEmptyRpgProfile();
  return {
    version: 2,
    level: base.level,
    xp: base.xp,
    totalXp: base.totalXp,
    unspentPoints: base.unspentPoints,
    attributes: base.attributes,
    factions: base.factions,
    masteries: base.masteries,
    selectedAbilityMod: base.selectedAbilityMod,
    levelHistory: base.levelHistory,
    runs: v1.runs,
    coopRuns: v1.coopRuns,
    bestStage: v1.bestStage,
    bestRoom: v1.bestRoom,
    kills: v1.kills,
    playSeconds: v1.playSeconds,
    daily: { ...v1.daily },
  };
}

/**
 * Lossless deterministic migration from `version: 2` to `version: 3`:
 * awards retroactive skill points (1 at Level 1 + 1 per level reached) so upgraded profiles never lose points.
 */
export function migrateProfileV2ToV3(rawV2: unknown): RpgProfileV3 {
  if (!rawV2 || typeof rawV2 !== 'object') {
    return createEmptyRpgProfile();
  }
  const r = rawV2 as Record<string, unknown>;
  const base = createEmptyRpgProfile();
  const v1Telemetry = sanitizeProfile(rawV2);
  const level = Math.max(1, Math.min(RPG_BALANCE.maxLevel, nonNegInt(r.level, RPG_BALANCE.maxLevel) || 1));

  const rawAttrs = r.attributes && typeof r.attributes === 'object' ? (r.attributes as Record<string, unknown>) : {};
  for (const attr of RPG_ATTRIBUTE_IDS) {
    base.attributes[attr] = nonNegInt(rawAttrs[attr], RPG_BALANCE.maxAttributePointsPerStat);
  }

  const rawFactions = r.factions && typeof r.factions === 'object' ? (r.factions as Record<string, unknown>) : {};
  for (const faction of RPG_FACTION_IDS) {
    base.factions[faction] = clampedInt(rawFactions[faction], RPG_BALANCE.factionMin, RPG_BALANCE.factionMax);
  }

  const rawMasteries =
    r.masteries && typeof r.masteries === 'object' ? (r.masteries as Record<string, unknown>) : {};
  for (const fam of WEAPON_FAMILY_IDS) {
    const entry = rawMasteries[fam];
    if (entry && typeof entry === 'object') {
      const m = entry as Record<string, unknown>;
      base.masteries[fam] = {
        xp: nonNegInt(m.xp, 100_000),
        rank: nonNegInt(m.rank, RPG_BALANCE.maxMasteryRank),
        kills: nonNegInt(m.kills, 1_000_000),
      };
    }
  }

  const levelHistory: Array<{ level: number; totalXp: number }> = [];
  if (Array.isArray(r.levelHistory)) {
    for (const item of r.levelHistory.slice(0, RPG_BALANCE.maxLevel)) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const lvl = Math.max(1, Math.min(RPG_BALANCE.maxLevel, nonNegInt(rec.level, RPG_BALANCE.maxLevel) || 1));
        levelHistory.push({ level: lvl, totalXp: nonNegInt(rec.totalXp) });
      }
    }
  }
  if (levelHistory.length === 0) {
    levelHistory.push({ level: 1, totalXp: 0 });
  }

  const selectedClassId: RpgClassId = isRpgClassId(r.selectedClassId) ? r.selectedClassId : DEFAULT_RPG_CLASS_ID;
  const unlockedSkills = sanitizeUnlockedSkills(r.unlockedSkills, level);
  const skillPointsAvailable = computeAvailableSkillPoints(level, unlockedSkills, selectedClassId);

  const activeSpecBranchByClass: Partial<Record<RpgClassId, string>> = {};
  if (r.activeSpecBranchByClass && typeof r.activeSpecBranchByClass === 'object') {
    for (const [k, v] of Object.entries(r.activeSpecBranchByClass as Record<string, unknown>)) {
      if (isRpgClassId(k) && typeof v === 'string' && v.trim().length > 0) {
        activeSpecBranchByClass[k] = v;
      }
    }
  }
  const computedBranch = resolveActiveBranchForClass(unlockedSkills, selectedClassId);
  if (computedBranch) {
    activeSpecBranchByClass[selectedClassId] = computedBranch;
  }

  return {
    version: 3,
    level,
    xp: nonNegInt(r.xp),
    totalXp: nonNegInt(r.totalXp),
    unspentPoints: nonNegInt(r.unspentPoints, RPG_BALANCE.maxLevel * RPG_BALANCE.attributePointsPerLevel),
    attributes: base.attributes,
    factions: base.factions,
    masteries: base.masteries,
    selectedAbilityMod: isRpgAbilityModId(r.selectedAbilityMod) ? r.selectedAbilityMod : 'pulse_standard',
    selectedClassId,
    skillPointsAvailable,
    unlockedSkills,
    activeSpecBranchByClass,
    levelHistory,
    runs: v1Telemetry.runs,
    coopRuns: v1Telemetry.coopRuns,
    bestStage: v1Telemetry.bestStage,
    bestRoom: v1Telemetry.bestRoom,
    kills: v1Telemetry.kills,
    playSeconds: v1Telemetry.playSeconds,
    daily: v1Telemetry.daily,
  };
}

/**
 * Sanitizes any unknown/corrupted/hand-edited v1, v2, or v3 JSON object into a strictly valid `RpgProfileV3`.
 * Never throws and never produces NaN, Infinity, invalid skills, or out-of-range attributes/factions.
 */
export function sanitizeRpgProfile(raw: unknown): RpgProfileV3 {
  if (!raw || typeof raw !== 'object') {
    return createEmptyRpgProfile();
  }
  const r = raw as Record<string, unknown>;
  const version = typeof r.version === 'number' && Number.isFinite(r.version) ? r.version : 1;
  if (version < 2) {
    return migrateProfileV2ToV3(migrateProfileV1ToV2(raw));
  }
  return migrateProfileV2ToV3(raw);
}

/**
 * Loads `RpgProfileV3` from storage (default: browser `localStorage`).
 * Automatically migrates v2 -> v3 or v1 -> v2 -> v3 cleanly without data loss.
 * Headless-safe: returns a fresh v3 profile when storage is absent or corrupted.
 */
export function loadRpgProfile(storage?: StorageLike | null): RpgProfileV3 {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return createEmptyRpgProfile();
  try {
    const rawV3 = store.getItem(RPG_PROFILE_STORAGE_KEY_V3);
    if (rawV3) {
      return sanitizeRpgProfile(JSON.parse(rawV3));
    }
    const rawV2 = store.getItem(RPG_PROFILE_STORAGE_KEY_V2);
    if (rawV2) {
      const migrated = migrateProfileV2ToV3(JSON.parse(rawV2));
      try {
        store.setItem(RPG_PROFILE_STORAGE_KEY_V3, JSON.stringify(migrated));
      } catch {
        /* ignore write failure during migration */
      }
      return migrated;
    }
    const rawV1 = store.getItem(LEGACY_PROFILE_STORAGE_KEY_V1);
    if (rawV1) {
      const migrated = migrateProfileV2ToV3(migrateProfileV1ToV2(JSON.parse(rawV1)));
      try {
        store.setItem(RPG_PROFILE_STORAGE_KEY_V3, JSON.stringify(migrated));
      } catch {
        /* ignore write failure during migration */
      }
      return migrated;
    }
    return createEmptyRpgProfile();
  } catch {
    return createEmptyRpgProfile();
  }
}

export function saveRpgProfile(profile: RpgProfileV3, storage?: StorageLike | null): void {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return;
  try {
    store.setItem(RPG_PROFILE_STORAGE_KEY_V3, JSON.stringify(profile));
  } catch {
    /* quota or privacy restriction */
  }
}

/** Syncs v1 `Profile` counters cleanly into an `RpgProfileV3` snapshot. */
export function mergeLegacyRunCounters(rpg: RpgProfileV3, legacy: Profile): RpgProfileV3 {
  const next = cloneRpgProfile(rpg);
  next.runs = Math.max(next.runs, legacy.runs);
  next.coopRuns = Math.max(next.coopRuns, legacy.coopRuns);
  next.kills = Math.max(next.kills, legacy.kills);
  next.playSeconds = Math.max(next.playSeconds, legacy.playSeconds);
  if (legacy.bestStage * 100 + legacy.bestRoom > next.bestStage * 100 + next.bestRoom) {
    next.bestStage = legacy.bestStage;
    next.bestRoom = legacy.bestRoom;
  }
  next.daily = { ...next.daily, ...legacy.daily };
  return next;
}

let cachedRpgProfile: RpgProfileV3 | null = null;

export function getCachedRpgProfile(): RpgProfileV3 {
  if (!cachedRpgProfile) {
    cachedRpgProfile = loadRpgProfile();
  }
  return cloneRpgProfile(cachedRpgProfile);
}

export function updateCachedRpgProfile(next: RpgProfileV3): RpgProfileV3 {
  cachedRpgProfile = sanitizeRpgProfile(next);
  saveRpgProfile(cachedRpgProfile);
  return cloneRpgProfile(cachedRpgProfile);
}

export function resetRpgProfileCacheForTest(seedProfile?: RpgProfileV3): void {
  cachedRpgProfile = seedProfile ? sanitizeRpgProfile(seedProfile) : createEmptyRpgProfile();
}
