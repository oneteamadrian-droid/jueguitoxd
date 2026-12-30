/**
 * Safe `localStorage` persistence and strict defensive validation for `RunSuspendSaveV1`.
 * Handles corrupted JSON, incompatible `schemaVersion`, missing required fields, private mode,
 * and quota errors without ever crashing startup or gameplay.
 * Pure headless TypeScript (zero Math.random; safe in Node test environments).
 */
import { isRpgClassId } from '../../data/classes';
import { RNG_DOMAINS } from '../../engine/rngStreams';
import {
  RUN_SAVE_SCHEMA_VERSION,
  RUN_SAVE_STORAGE_KEY,
  type RunCheckpointReason,
  type RunSavePreview,
  type RunSaveStorageLike,
  type RunSuspendSaveV1,
} from './runSaveTypes';
import {
  ensureLegacySlotMigration,
  getActiveCampaignSlotId,
  isSlottedStorage,
  resolveSlotKey,
  SLOT_MIGRATION_FLAG_KEY,
  type CampaignSlotId,
} from './campaignSlots';

type UnknownRecord = Record<string, unknown>;

const VALID_REASONS: ReadonlySet<string> = new Set<RunCheckpointReason>([
  'room_entry',
  'room_calm',
  'save_and_exit',
]);

function isRecord(val: unknown): val is UnknownRecord {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isFiniteNum(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isNonEmptyStr(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((item) => typeof item === 'string');
}

function getDefaultStorage(): RunSaveStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    /* blocked private mode / sandbox */
  }
  return null;
}

function resolveStorage(storage?: RunSaveStorageLike | null): RunSaveStorageLike | null {
  return storage === undefined ? getDefaultStorage() : storage;
}

function isValidPreview(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  if (!isNonEmptyStr(raw.actId) || !isNonEmptyStr(raw.roomNodeId)) return false;
  if (!isFiniteNum(raw.stageIndex) || raw.stageIndex < 1 || raw.stageIndex > 5) return false;
  if (raw.classId !== null && !isRpgClassId(raw.classId)) return false;
  if (!isFiniteNum(raw.level) || raw.level < 1) return false;
  if (!isFiniteNum(raw.runSeconds) || raw.runSeconds < 0) return false;
  return typeof raw.roomHostile === 'boolean';
}

function isValidRngStates(raw: unknown): boolean {
  if (!isRecord(raw) || !isFiniteNum(raw.root)) return false;
  for (const domain of RNG_DOMAINS) {
    if (!isFiniteNum(raw[domain])) return false;
  }
  return true;
}

function isValidSession(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  return (
    isFiniteNum(raw.runKills) &&
    raw.runKills >= 0 &&
    isFiniteNum(raw.runSeconds) &&
    raw.runSeconds >= 0 &&
    Array.isArray(raw.draftQueue) &&
    typeof raw.draftActive === 'boolean' &&
    typeof raw.draftIsBoss === 'boolean' &&
    typeof raw.draftIsMidRun === 'boolean' &&
    isFiniteNum(raw.modalSecondsLeft)
  );
}

function isValidPlayer(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  if (
    !isFiniteNum(raw.hp) ||
    !isFiniteNum(raw.maxHp) ||
    raw.maxHp <= 0 ||
    !isFiniteNum(raw.mana) ||
    !isFiniteNum(raw.maxMana) ||
    !isFiniteNum(raw.x) ||
    !isFiniteNum(raw.y) ||
    !isFiniteNum(raw.radius) ||
    !isNonEmptyStr(raw.activeWeapon) ||
    !isStringArray(raw.unlockedWeapons) ||
    raw.unlockedWeapons.length === 0 ||
    !isRecord(raw.weaponCooldowns) ||
    !isRecord(raw.relics) ||
    !Array.isArray(raw.relicOrder) ||
    !isRecord(raw.stats) ||
    !isRecord(raw.synergies)
  ) {
    return false;
  }
  if (raw.classSkillMods !== undefined) {
    if (!isRecord(raw.classSkillMods) || !isStringArray(raw.classSkillMods.flags)) {
      return false;
    }
  }
  return true;
}

function isValidWorldPayload(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  const runtime = raw.runtime;
  const room = raw.room;
  if (!isRecord(runtime) || !isRecord(room)) return false;
  const graph = runtime.stageGraph;
  const wr = runtime.worldRegion;
  const hasValidGraph =
    isRecord(graph) &&
    isNonEmptyStr(graph.actId) &&
    isNonEmptyStr(graph.currentNodeId) &&
    isRecord(graph.nodes) &&
    isRecord(graph.nodes[graph.currentNodeId]) &&
    isStringArray(graph.nodeOrder) &&
    graph.nodeOrder.length > 0;
  const hasValidRegion =
    isRecord(wr) &&
    isNonEmptyStr(wr.regionId) &&
    isNonEmptyStr(wr.activeSectorId) &&
    isStringArray(wr.clearedZoneIds) &&
    isStringArray(wr.unlockedShortcuts);
  if (!hasValidGraph && !hasValidRegion) return false;
  if (!isRecord(runtime.roomStatesByNodeId) || !isRecord(runtime.procContext)) return false;
  if (!isFiniteNum(runtime.nextEntityId) || runtime.nextEntityId < 1) return false;
  if (!isFiniteNum(runtime.nextLogId) || runtime.nextLogId < 1) return false;

  const spawn = room.playerSpawn;
  if (
    !isFiniteNum(room.width) ||
    room.width <= 0 ||
    !isFiniteNum(room.height) ||
    room.height <= 0 ||
    !isFiniteNum(room.roomNumber) ||
    !isFiniteNum(room.floorNumber) ||
    !isRecord(spawn) ||
    !isFiniteNum(spawn.x) ||
    !isFiniteNum(spawn.y) ||
    !isRecord(room.exitGate)
  ) {
    return false;
  }

  if (
    !Array.isArray(raw.enemies) ||
    !Array.isArray(raw.pickups) ||
    !Array.isArray(raw.hazards) ||
    !Array.isArray(raw.biomeTraps) ||
    !Array.isArray(raw.appliedUpgrades) ||
    !Array.isArray(raw.upgradeChoices) ||
    !Array.isArray(raw.reactionSamples)
  ) {
    return false;
  }

  if (
    !isRecord(raw.encounter) ||
    !isRecord(raw.economy) ||
    !isRecord(raw.route) ||
    !isRecord(raw.rpgProfile)
  ) {
    return false;
  }

  if (!isFiniteNum(raw.score) || !isFiniteNum(raw.shards) || !isFiniteNum(raw.curses) || !isFiniteNum(raw.combo)) {
    return false;
  }

  return isValidPlayer(raw.player);
}

/** Validates an unknown parsed payload as a strict `RunSuspendSaveV1`. Returns `null` if invalid. */
export function validateRunSuspendSave(raw: unknown): RunSuspendSaveV1 | null {
  if (!isRecord(raw)) return null;
  if (raw.schemaVersion !== RUN_SAVE_SCHEMA_VERSION) return null;
  if (!isFiniteNum(raw.savedAt)) return null;
  if (typeof raw.reason !== 'string' || !VALID_REASONS.has(raw.reason)) return null;
  if (!isNonEmptyStr(raw.seed)) return null;
  if (!isValidPreview(raw.preview)) return null;
  if (!isValidRngStates(raw.rngStates)) return null;
  if (!isValidSession(raw.session)) return null;
  if (!isValidWorldPayload(raw.world)) return null;
  if (raw.activeRegionId !== undefined && !isNonEmptyStr(raw.activeRegionId)) return null;
  if (raw.layoutSeed !== undefined && !isNonEmptyStr(raw.layoutSeed)) return null;
  if (raw.activeSectorId !== undefined && !isNonEmptyStr(raw.activeSectorId)) return null;
  if (raw.clearedZoneIds !== undefined && !isStringArray(raw.clearedZoneIds)) return null;
  if (raw.regionMarks !== undefined && !isStringArray(raw.regionMarks)) return null;
  if (raw.unlockedShortcuts !== undefined && !isStringArray(raw.unlockedShortcuts)) return null;
  if (raw.activePacts !== undefined && !Array.isArray(raw.activePacts)) return null;
  if (raw.activeRiskPact !== undefined && raw.activeRiskPact !== null && !isRecord(raw.activeRiskPact)) return null;
  if (raw.forgeUsesBySlot !== undefined && !isRecord(raw.forgeUsesBySlot)) return null;
  if (raw.resolvedEventIds !== undefined && !isStringArray(raw.resolvedEventIds)) return null;
  if (raw.factionWorldFlags !== undefined && !isRecord(raw.factionWorldFlags)) return null;
  return raw as unknown as RunSuspendSaveV1;
}

function resolveRunSaveTarget(
  storage: RunSaveStorageLike | null | undefined,
  store: RunSaveStorageLike,
): { slotted: boolean; slotId: CampaignSlotId; key: string } {
  const slotted = isSlottedStorage(storage, store);
  if (slotted) {
    ensureLegacySlotMigration(store);
    const slotId = getActiveCampaignSlotId(store);
    return { slotted: true, slotId, key: resolveSlotKey(RUN_SAVE_STORAGE_KEY, slotId) };
  }
  return { slotted: false, slotId: 'slot-1', key: RUN_SAVE_STORAGE_KEY };
}

/** Removes any persisted solo suspend-save cleanly (ignores storage restrictions). */
export function clearRunSuspendSave(storage?: RunSaveStorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  const target = resolveRunSaveTarget(storage, store);
  try {
    store.removeItem(target.key);
    if (target.slotted && target.slotId === 'slot-1') {
      store.removeItem(RUN_SAVE_STORAGE_KEY);
    }
  } catch {
    /* storage unavailable */
  }
}

/** Writes a validated `RunSuspendSaveV1` to storage. Returns `false` on quota/serialization errors. */
export function saveRunSuspendSave(
  save: RunSuspendSaveV1,
  storage?: RunSaveStorageLike | null,
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  if (!validateRunSuspendSave(save)) return false;
  const target = resolveRunSaveTarget(storage, store);
  try {
    store.setItem(target.key, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads and validates a `RunSuspendSaveV1` from storage.
 * Corrupted JSON or incompatible/invalid versions are discarded safely and return `null`.
 */
export function loadRunSuspendSave(storage?: RunSaveStorageLike | null): RunSuspendSaveV1 | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  let raw: string | null = null;
  try {
    const target = resolveRunSaveTarget(storage, store);
    raw = store.getItem(target.key);
    if (raw === null && target.slotted && target.slotId === 'slot-1' && store.getItem(SLOT_MIGRATION_FLAG_KEY) !== '1') {
      raw = store.getItem(RUN_SAVE_STORAGE_KEY);
    }
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = validateRunSuspendSave(parsed);
    if (!validated) {
      clearRunSuspendSave(storage);
      return null;
    }
    return validated;
  } catch {
    clearRunSuspendSave(storage);
    return null;
  }
}

/** Loads only the lightweight preview metadata for Title/Hub resume UI. */
export function loadRunSuspendPreview(storage?: RunSaveStorageLike | null): RunSavePreview | null {
  return loadRunSuspendSave(storage)?.preview ?? null;
}
