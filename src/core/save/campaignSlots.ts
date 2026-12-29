/**
 * 3-Slot Campaign Persistence Manager (`slot-1` | `slot-2` | `slot-3`):
 * - Encapsulates `rpg.profile.v4` (plus v3/v2/v1 fallback for `slot-1`), `worldProfile.v2`, and `runSuspend.v1`.
 * - Keeps global user settings/preferences un-slotted.
 * - Provides idempotent, lossless migration of legacy singleton saves into `slot-1`.
 * Pure headless TypeScript (zero DOM required, zero Math.random).
 */
import { DEFAULT_CAMPAIGN_ACT_ID, getCampaignActById, type CampaignActId } from '../../data/campaignActs';
import type { RpgProfileV4 } from '../../data/rpgCore';
import { createEmptyRpgProfile } from '../rpg/rpgCharacter';
import { RUN_SAVE_SCHEMA_VERSION, RUN_SAVE_STORAGE_KEY } from './runSaveTypes';
import { createDefaultWorldSaveV2, validateWorldSaveV2, WORLD_SAVE_STORAGE_KEY, type WorldSaveV2 } from './worldSaveTypes';

export const CAMPAIGN_SLOT_IDS = ['slot-1', 'slot-2', 'slot-3'] as const;
export type CampaignSlotId = (typeof CAMPAIGN_SLOT_IDS)[number];
export const ACTIVE_SLOT_STORAGE_KEY = 'jueguitoxd.activeSlot.v1';
export const SLOT_MIGRATION_FLAG_KEY = 'jueguitoxd.slotsMigrated.v1';

const RPG_KEY_V4 = 'jueguitoxd.rpg.profile.v4';
const RPG_KEY_V3 = 'jueguitoxd.rpg.profile.v3';
const RPG_KEY_V2 = 'jueguitoxd.rpg.profile.v2';
const RPG_KEY_V1 = 'jueguitoxd.profile.v1';
const LEGACY_RPG_KEYS = [RPG_KEY_V4, RPG_KEY_V3, RPG_KEY_V2, RPG_KEY_V1] as const;
const SLOT_INDEX_BY_ID: Readonly<Record<CampaignSlotId, '1' | '2' | '3'>> = { 'slot-1': '1', 'slot-2': '2', 'slot-3': '3' };

export interface CampaignSlotStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface CampaignSlotSummary {
  readonly slotId: CampaignSlotId;
  readonly occupied: boolean;
  readonly actId: CampaignActId;
  readonly level: number;
  readonly restedNames: number;
  readonly hasSuspendedRun: boolean;
  readonly savedAt: number;
}

export interface StartedCampaignSlot {
  readonly slotId: CampaignSlotId;
  readonly rpgProfile: RpgProfileV4;
  readonly worldSave: WorldSaveV2;
}

let memoryActiveSlotId: CampaignSlotId = 'slot-1';
const cacheInvalidators = new Set<() => void>();

export function isCampaignSlotId(value: unknown): value is CampaignSlotId {
  return value === 'slot-1' || value === 'slot-2' || value === 'slot-3';
}

export function registerSlotCacheInvalidator(invalidator: () => void): void {
  cacheInvalidators.add(invalidator);
}

export function invalidateAllSlotCaches(): void {
  for (const invalidator of cacheInvalidators) invalidator();
}

function getBrowserStorage(): CampaignSlotStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch { /* blocked private mode */ }
  return null;
}

const resolveStorage = (storage?: CampaignSlotStorageLike | null): CampaignSlotStorageLike | null =>
  storage === undefined ? getBrowserStorage() : storage;

const safeGet = (store: CampaignSlotStorageLike, key: string): string | null => {
  try { return store.getItem(key); } catch { return null; }
};

const safeSet = (store: CampaignSlotStorageLike, key: string, value: string): boolean => {
  try { store.setItem(key, value); return true; } catch { return false; }
};

const safeRemove = (store: CampaignSlotStorageLike, key: string): void => {
  try { if (typeof store.removeItem === 'function') store.removeItem(key); } catch { /* ignore */ }
};

const safeParseJson = (raw: string | null): unknown => {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const finiteNum = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/**
 * Default browser storage (`storage === undefined`) always routes through slotted keys.
 * Explicit test storage routes through slotted keys once slot metadata/migration is active on it.
 */
export function isSlottedStorage(
  storage: CampaignSlotStorageLike | null | undefined,
  resolved: CampaignSlotStorageLike | null,
): boolean {
  if (!resolved) return false;
  if (storage === undefined) return true;
  return safeGet(resolved, SLOT_MIGRATION_FLAG_KEY) === '1' || safeGet(resolved, ACTIVE_SLOT_STORAGE_KEY) !== null;
}

/** Resolves a canonical storage key into the namespaced key for a campaign slot (`jueguitoxd.slot.<1|2|3>.*`). */
export function resolveSlotKey(
  baseKey: string,
  slotId?: CampaignSlotId,
  storage?: CampaignSlotStorageLike | null,
): string {
  const effectiveSlot = slotId && isCampaignSlotId(slotId) ? slotId : getActiveCampaignSlotId(storage);
  const suffix = baseKey.startsWith('jueguitoxd.') ? baseKey.slice('jueguitoxd.'.length) : baseKey;
  return `jueguitoxd.slot.${SLOT_INDEX_BY_ID[effectiveSlot]}.${suffix}`;
}

/** Idempotently migrates legacy singleton saves into `slot-1` without discarding data or failing on corrupt JSON. */
export function ensureLegacySlotMigration(storage?: CampaignSlotStorageLike | null): boolean {
  const store = resolveStorage(storage);
  if (!store || safeGet(store, SLOT_MIGRATION_FLAG_KEY) === '1') return false;

  const hasSlot1Rpg = LEGACY_RPG_KEYS.some((k) => safeGet(store, resolveSlotKey(k, 'slot-1')) !== null);
  if (!hasSlot1Rpg) {
    for (const legacyKey of LEGACY_RPG_KEYS) {
      const raw = safeGet(store, legacyKey);
      if (raw !== null) {
        safeSet(store, resolveSlotKey(legacyKey, 'slot-1'), raw);
        break;
      }
    }
  }

  for (const baseKey of [WORLD_SAVE_STORAGE_KEY, RUN_SAVE_STORAGE_KEY] as const) {
    const targetKey = resolveSlotKey(baseKey, 'slot-1');
    if (safeGet(store, targetKey) === null) {
      const raw = safeGet(store, baseKey);
      if (raw !== null) safeSet(store, targetKey, raw);
    }
  }

  if (safeGet(store, ACTIVE_SLOT_STORAGE_KEY) === null) safeSet(store, ACTIVE_SLOT_STORAGE_KEY, 'slot-1');
  return safeSet(store, SLOT_MIGRATION_FLAG_KEY, '1');
}

export function getActiveCampaignSlotId(storage?: CampaignSlotStorageLike | null): CampaignSlotId {
  const store = resolveStorage(storage);
  if (!store) return storage === undefined ? memoryActiveSlotId : 'slot-1';
  const raw = safeGet(store, ACTIVE_SLOT_STORAGE_KEY);
  return isCampaignSlotId(raw) ? raw : 'slot-1';
}

export function setActiveCampaignSlotId(slotId: CampaignSlotId, storage?: CampaignSlotStorageLike | null): CampaignSlotId {
  const safeSlot: CampaignSlotId = isCampaignSlotId(slotId) ? slotId : 'slot-1';
  const store = resolveStorage(storage);
  if (store) {
    ensureLegacySlotMigration(store);
    safeSet(store, ACTIVE_SLOT_STORAGE_KEY, safeSlot);
  }
  if (storage === undefined) {
    memoryActiveSlotId = safeSlot;
    invalidateAllSlotCaches();
  }
  return safeSlot;
}

function readSlotRpgSummary(
  store: CampaignSlotStorageLike,
  slotId: CampaignSlotId,
  allowLegacy: boolean,
): { level: number; actId: CampaignActId; hasProgress: boolean } {
  const keys: string[] = [resolveSlotKey(RPG_KEY_V4, slotId)];
  if (slotId === 'slot-1') {
    keys.push(resolveSlotKey(RPG_KEY_V3, 'slot-1'), resolveSlotKey(RPG_KEY_V2, 'slot-1'), resolveSlotKey(RPG_KEY_V1, 'slot-1'));
    if (allowLegacy) keys.push(...LEGACY_RPG_KEYS);
  }
  for (const key of keys) {
    const raw = safeGet(store, key);
    if (raw === null) continue;
    const parsed = safeParseJson(raw);
    if (!isRecord(parsed)) return { level: 1, actId: DEFAULT_CAMPAIGN_ACT_ID, hasProgress: false };
    const level = Math.max(1, Math.floor(finiteNum(parsed.level, 1)));
    const cs = isRecord(parsed.campaignState) ? parsed.campaignState : null;
    const actId = cs && typeof cs.selectedActId === 'string' ? getCampaignActById(cs.selectedActId).id : DEFAULT_CAMPAIGN_ACT_ID;
    const hasProgress =
      level > 1 ||
      finiteNum(parsed.totalXp) > 0 ||
      finiteNum(parsed.runs) > 0 ||
      finiteNum(parsed.kills) > 0 ||
      Boolean(cs && Array.isArray(cs.completedActIds) && cs.completedActIds.length > 0) ||
      Boolean(cs && Array.isArray(cs.expeditionLog) && cs.expeditionLog.length > 0) ||
      (Array.isArray(parsed.activeContracts) && parsed.activeContracts.length > 0) ||
      (isRecord(parsed.campaignDecisions) && Object.keys(parsed.campaignDecisions).length > 0);
    return { level, actId, hasProgress };
  }
  return { level: 1, actId: DEFAULT_CAMPAIGN_ACT_ID, hasProgress: false };
}

function readSlotWorldSummary(
  store: CampaignSlotStorageLike,
  slotId: CampaignSlotId,
  allowLegacy: boolean,
): { restedNames: number; savedAt: number; hasProgress: boolean } {
  const raw =
    safeGet(store, resolveSlotKey(WORLD_SAVE_STORAGE_KEY, slotId)) ??
    (slotId === 'slot-1' && allowLegacy ? safeGet(store, WORLD_SAVE_STORAGE_KEY) : null);
  const valid = validateWorldSaveV2(safeParseJson(raw));
  if (!valid) return { restedNames: 0, savedAt: 0, hasProgress: false };
  const mem = valid.narrativeMemory;
  const restedNames = mem?.restedNames.length ?? 0;
  const hasMemory = Boolean(
    mem && (mem.facts.length > 0 || mem.knownNames.length > 0 || restedNames > 0 || mem.seenCommsIds.length > 0 ||
      mem.runsCompleted > 0 || mem.savedAllies.length > 0 || mem.fallenAllies.length > 0),
  );
  const hasProgress =
    valid.savedAt > 0 || valid.securedShards > 0 || valid.discoveredSectors.length > 0 ||
    valid.discoveredWaypoints.length > 0 || valid.discoveredSecrets.length > 0 || valid.conqueredRegions.length > 0 ||
    valid.unlockedShortcuts.length > 0 || valid.masteredWeapons.length > 0 || valid.codexUnlockedIds.length > 0 || hasMemory;
  return { restedNames, savedAt: valid.savedAt, hasProgress };
}

function readSlotRunSummary(
  store: CampaignSlotStorageLike,
  slotId: CampaignSlotId,
  allowLegacy: boolean,
): { hasSuspendedRun: boolean; actId: CampaignActId | null; level: number | null; savedAt: number } {
  const raw =
    safeGet(store, resolveSlotKey(RUN_SAVE_STORAGE_KEY, slotId)) ??
    (slotId === 'slot-1' && allowLegacy ? safeGet(store, RUN_SAVE_STORAGE_KEY) : null);
  const parsed = safeParseJson(raw);
  if (!isRecord(parsed) || parsed.schemaVersion !== RUN_SAVE_SCHEMA_VERSION) {
    return { hasSuspendedRun: false, actId: null, level: null, savedAt: 0 };
  }
  const preview = isRecord(parsed.preview) ? parsed.preview : null;
  if (!preview || typeof preview.actId !== 'string') {
    return { hasSuspendedRun: false, actId: null, level: null, savedAt: 0 };
  }
  const savedAt = Math.max(0, Math.floor(finiteNum(parsed.savedAt)));
  const level = typeof preview.level === 'number' && Number.isFinite(preview.level) && preview.level >= 1 ? Math.floor(preview.level) : null;
  return { hasSuspendedRun: true, actId: getCampaignActById(preview.actId).id, level, savedAt };
}

/** Lists lightweight campaign summaries for all 3 slots without throwing on corrupted JSON. */
export function listCampaignSlotSummaries(storage?: CampaignSlotStorageLike | null): CampaignSlotSummary[] {
  const store = resolveStorage(storage);
  if (!store) {
    return CAMPAIGN_SLOT_IDS.map((slotId) => ({
      slotId, occupied: false, actId: DEFAULT_CAMPAIGN_ACT_ID, level: 1, restedNames: 0, hasSuspendedRun: false, savedAt: 0,
    }));
  }
  ensureLegacySlotMigration(store);
  const allowLegacy = safeGet(store, SLOT_MIGRATION_FLAG_KEY) !== '1';
  return CAMPAIGN_SLOT_IDS.map((slotId) => {
    const rpg = readSlotRpgSummary(store, slotId, allowLegacy);
    const world = readSlotWorldSummary(store, slotId, allowLegacy);
    const run = readSlotRunSummary(store, slotId, allowLegacy);
    return {
      slotId,
      occupied: run.hasSuspendedRun || rpg.hasProgress || world.hasProgress,
      actId: run.actId ?? rpg.actId,
      level: rpg.hasProgress ? rpg.level : (run.level ?? rpg.level),
      restedNames: world.restedNames,
      hasSuspendedRun: run.hasSuspendedRun,
      savedAt: Math.max(world.savedAt, run.savedAt),
    };
  });
}

/** Clears all 3 campaign stores for the given slot (and legacy singleton keys when resetting `slot-1`). */
export function resetCampaignSlot(slotId: CampaignSlotId, storage?: CampaignSlotStorageLike | null): void {
  const safeSlot: CampaignSlotId = isCampaignSlotId(slotId) ? slotId : 'slot-1';
  const store = resolveStorage(storage);
  if (store) {
    if (safeSlot !== 'slot-1') ensureLegacySlotMigration(store);
    for (const k of LEGACY_RPG_KEYS) safeRemove(store, resolveSlotKey(k, safeSlot));
    safeRemove(store, resolveSlotKey(WORLD_SAVE_STORAGE_KEY, safeSlot));
    safeRemove(store, resolveSlotKey(RUN_SAVE_STORAGE_KEY, safeSlot));
    if (safeSlot === 'slot-1') {
      for (const k of LEGACY_RPG_KEYS) safeRemove(store, k);
      safeRemove(store, WORLD_SAVE_STORAGE_KEY);
      safeRemove(store, RUN_SAVE_STORAGE_KEY);
    }
    safeSet(store, SLOT_MIGRATION_FLAG_KEY, '1');
  }
  if (storage === undefined) invalidateAllSlotCaches();
}

/**
 * Starts a clean new campaign in `slotId`: migrates legacy data into `slot-1` first if targeting
 * another slot, wipes all 3 stores in `slotId`, writes fresh `RpgProfileV4` + `WorldSaveV2`
 * (with empty `NarrativeMemory`), clears any suspended run, activates `slotId`, and invalidates caches.
 */
export function startNewCampaignInSlot(
  slotId: CampaignSlotId,
  storage?: CampaignSlotStorageLike | null,
  nowMs = Date.now(),
): StartedCampaignSlot {
  const safeSlot: CampaignSlotId = isCampaignSlotId(slotId) ? slotId : 'slot-1';
  const store = resolveStorage(storage);
  if (store && safeSlot !== 'slot-1') ensureLegacySlotMigration(store);
  resetCampaignSlot(safeSlot, storage);

  const rpgProfile = createEmptyRpgProfile();
  const worldSave = createDefaultWorldSaveV2(Math.max(1, Math.floor(nowMs)));

  if (store) {
    safeSet(store, resolveSlotKey(RPG_KEY_V4, safeSlot), JSON.stringify(rpgProfile));
    safeSet(store, resolveSlotKey(WORLD_SAVE_STORAGE_KEY, safeSlot), JSON.stringify(worldSave));
    safeRemove(store, resolveSlotKey(RUN_SAVE_STORAGE_KEY, safeSlot));
    safeSet(store, SLOT_MIGRATION_FLAG_KEY, '1');
    safeSet(store, ACTIVE_SLOT_STORAGE_KEY, safeSlot);
  }
  if (storage === undefined) {
    memoryActiveSlotId = safeSlot;
    invalidateAllSlotCaches();
  }
  return { slotId: safeSlot, rpgProfile, worldSave };
}
