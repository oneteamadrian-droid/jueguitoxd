/**
 * Versioned RPG Profile Persistence (`version: 4`) with lossless v1 -> v2 -> v3 -> v4 migration,
 * retroactive skill points, starter 8-slot equipment loadout, corrupted-data sanitization,
 * and headless-safe storage.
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
  type RpgProfileV4,
} from '../../data/rpgCore';
import { sanitizeProfile, type Profile } from '../profile';
import { cloneRpgProfile, createEmptyRpgProfile } from './rpgCharacter';
import {
  computeAvailableSkillPoints,
  resolveActiveBranchForClass,
  sanitizeUnlockedSkills,
} from './rpgClasses';
import { sanitizeEquipmentState } from './rpgEquipment';
import {
  sanitizeLockedGearUids,
  sanitizeRuneInventory,
  sanitizeUnlockedForgeRecipes,
} from './blacksmithCrafting';
import { sanitizeCampaignProfileExtensions } from './campaignMapGenerator';
import {
  ensureLegacySlotMigration,
  getActiveCampaignSlotId,
  isSlottedStorage,
  registerSlotCacheInvalidator,
  resolveSlotKey,
  SLOT_MIGRATION_FLAG_KEY,
} from '../save/campaignSlots';

export const RPG_PROFILE_STORAGE_KEY_V4 = 'jueguitoxd.rpg.profile.v4';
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
    const empty = createEmptyRpgProfile();
    const { equippedGear: _eq, gearInventory: _inv, craftMaterials: _cm, ...v3Base } = empty;
    return { ...v3Base, version: 3 };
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
 * Lossless deterministic migration from `version: 3` (or raw v3/v4 payload) to `version: 4`:
 * preserves level, class, attributes, skill nodes, masteries, and telemetry while granting
 * the starter 8-slot gear loadout if missing or sanitizing existing equipment & craft materials.
 */
export function migrateProfileV3ToV4(rawV3: unknown): RpgProfileV4 {
  if (!rawV3 || typeof rawV3 !== 'object') {
    return createEmptyRpgProfile();
  }
  const v3 = migrateProfileV2ToV3(rawV3);
  const r = rawV3 as Record<string, unknown>;
  const equip = sanitizeEquipmentState(r.equippedGear, r.gearInventory, r.craftMaterials);
  const validUids = new Set(equip.gearInventory.map((g) => g.uid));

  const campaignExt = sanitizeCampaignProfileExtensions(r, v3.factions);

  return {
    ...v3,
    version: 4,
    equippedGear: equip.equippedGear,
    gearInventory: equip.gearInventory,
    craftMaterials: equip.craftMaterials,
    runeInventory: sanitizeRuneInventory(r.runeInventory),
    lockedGearUids: sanitizeLockedGearUids(r.lockedGearUids, validUids),
    unlockedForgeRecipes: sanitizeUnlockedForgeRecipes(r.unlockedForgeRecipes),
    ...campaignExt,
  };
}

/**
 * Sanitizes any unknown/corrupted/hand-edited v1, v2, v3, or v4 JSON object into a strictly valid `RpgProfileV4`.
 * Never throws and never produces NaN, Infinity, invalid skills/slots, or duplicate rings.
 */
export function sanitizeRpgProfile(raw: unknown): RpgProfileV4 {
  if (!raw || typeof raw !== 'object') {
    return createEmptyRpgProfile();
  }
  const r = raw as Record<string, unknown>;
  const version = typeof r.version === 'number' && Number.isFinite(r.version) ? r.version : 1;
  if (version < 2) {
    return migrateProfileV3ToV4(migrateProfileV2ToV3(migrateProfileV1ToV2(raw)));
  }
  if (version < 3) {
    return migrateProfileV3ToV4(migrateProfileV2ToV3(raw));
  }
  return migrateProfileV3ToV4(raw);
}

/**
 * Loads `RpgProfileV4` from storage (default: browser `localStorage`).
 * Routes through the active campaign slot when slotted persistence is enabled,
 * and automatically migrates v3 -> v4, v2 -> v3 -> v4, or v1 -> v2 -> v3 -> v4 cleanly without data loss.
 */
export function loadRpgProfile(storage?: StorageLike | null): RpgProfileV4 {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return createEmptyRpgProfile();
  try {
    const slotted = isSlottedStorage(storage, store);
    if (slotted) ensureLegacySlotMigration(store);
    const slotId = slotted ? getActiveCampaignSlotId(store) : 'slot-1';
    const v4Key = slotted ? resolveSlotKey(RPG_PROFILE_STORAGE_KEY_V4, slotId) : RPG_PROFILE_STORAGE_KEY_V4;
    const allowLegacyDirect = !slotted || (slotId === 'slot-1' && store.getItem(SLOT_MIGRATION_FLAG_KEY) !== '1');

    const rawV4 = store.getItem(v4Key) ?? (slotted && allowLegacyDirect ? store.getItem(RPG_PROFILE_STORAGE_KEY_V4) : null);
    if (rawV4) {
      return sanitizeRpgProfile(JSON.parse(rawV4));
    }

    if (!slotted || slotId === 'slot-1') {
      const rawV3 =
        (slotted ? store.getItem(resolveSlotKey(RPG_PROFILE_STORAGE_KEY_V3, 'slot-1')) : null) ??
        (allowLegacyDirect ? store.getItem(RPG_PROFILE_STORAGE_KEY_V3) : null);
      if (rawV3) {
        const migrated = migrateProfileV3ToV4(JSON.parse(rawV3));
        try { store.setItem(v4Key, JSON.stringify(migrated)); } catch { /* ignore */ }
        return migrated;
      }
      const rawV2 =
        (slotted ? store.getItem(resolveSlotKey(RPG_PROFILE_STORAGE_KEY_V2, 'slot-1')) : null) ??
        (allowLegacyDirect ? store.getItem(RPG_PROFILE_STORAGE_KEY_V2) : null);
      if (rawV2) {
        const migrated = migrateProfileV3ToV4(migrateProfileV2ToV3(JSON.parse(rawV2)));
        try { store.setItem(v4Key, JSON.stringify(migrated)); } catch { /* ignore */ }
        return migrated;
      }
      const rawV1 =
        (slotted ? store.getItem(resolveSlotKey(LEGACY_PROFILE_STORAGE_KEY_V1, 'slot-1')) : null) ??
        (allowLegacyDirect ? store.getItem(LEGACY_PROFILE_STORAGE_KEY_V1) : null);
      if (rawV1) {
        const migrated = migrateProfileV3ToV4(migrateProfileV2ToV3(migrateProfileV1ToV2(JSON.parse(rawV1))));
        try { store.setItem(v4Key, JSON.stringify(migrated)); } catch { /* ignore */ }
        return migrated;
      }
    }
    return createEmptyRpgProfile();
  } catch {
    return createEmptyRpgProfile();
  }
}

export function saveRpgProfile(profile: RpgProfileV4, storage?: StorageLike | null): void {
  const store = storage === undefined ? getBrowserStorage() : storage;
  if (!store) return;
  const slotted = isSlottedStorage(storage, store);
  if (slotted) ensureLegacySlotMigration(store);
  const key = slotted
    ? resolveSlotKey(RPG_PROFILE_STORAGE_KEY_V4, getActiveCampaignSlotId(store))
    : RPG_PROFILE_STORAGE_KEY_V4;
  try {
    store.setItem(key, JSON.stringify(profile));
  } catch {
    /* quota or privacy restriction */
  }
}

/** Syncs v1 `Profile` counters cleanly into an `RpgProfileV4` snapshot. */
export function mergeLegacyRunCounters(rpg: RpgProfileV4, legacy: Profile): RpgProfileV4 {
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

let cachedRpgProfile: RpgProfileV4 | null = null;

export function getCachedRpgProfile(): RpgProfileV4 {
  if (!cachedRpgProfile) {
    cachedRpgProfile = loadRpgProfile();
  }
  return cloneRpgProfile(cachedRpgProfile);
}

export function updateCachedRpgProfile(next: RpgProfileV4): RpgProfileV4 {
  cachedRpgProfile = sanitizeRpgProfile(next);
  saveRpgProfile(cachedRpgProfile);
  return cloneRpgProfile(cachedRpgProfile);
}

export function invalidateRpgProfileCache(): void {
  cachedRpgProfile = null;
}

registerSlotCacheInvalidator(invalidateRpgProfileCache);

export function resetRpgProfileCacheForTest(seedProfile?: RpgProfileV4): void {
  cachedRpgProfile = seedProfile ? sanitizeRpgProfile(seedProfile) : createEmptyRpgProfile();
}
