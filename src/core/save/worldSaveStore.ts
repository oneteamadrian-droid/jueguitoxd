/**
 * Persistent World Profile (`WorldSaveV2`) Store & Dual-Loop Bridge:
 * - Stored alongside `RunSuspendSaveV1` (never replaces suspend-saves).
 * - Semi-open death: keeps `WorldSaveV2` intact, drops 50% unsecured-shard Recovery Echo (overwrites prior),
 *   respawns at last Waypoint or Hub.
 * - Incursion death: wipes ONLY `RunSuspendSaveV1`; extraction transfers shards, rep, mastery & Codex.
 * Pure headless TypeScript (zero DOM required, zero Math.random).
 */
import { RPG_FACTION_IDS } from '../../data/rpgCore';
import type { RunFantasyId } from '../../data/runFantasies';
import { WEAPON_META_MAP } from '../../data/weapons';
import { getCodexSnapshot, recordCodexDiscovery, type CodexCategory, type CodexState } from '../codex';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { syncSaveDerivedAchievements } from '../platform/achievements';
import { syncPlatformCloudSave } from '../platform/platformBridge';
import { validateHostAuthority } from '../../engine/net/netSecurityGuard';
import { resetEncounterReviveCaps } from '../../systems/coopSynergyAndRescue';
import { applyRiftPressureOnExpeditionComplete } from '../../systems/corruptedSectors';
import { getCrucibleShardMultiplier, persistDailyBestScore } from '../../systems/crucibleRuntime';
import { BASTION_REGION_ID } from '../../systems/frontStateSystem';
import {
  applyBastionDeathWakeToSave,
  hydrateBastionAndScarsFromSave,
  syncBastionAndScarsIntoSave,
} from './bastionSaveSync';
import type { PlayerEntity, WeaponId } from '../types';
import type { World } from '../World';
import { createDefaultNarrativeMemory, type NarrativeMemory } from '../narrative/narrativeMemory';
import { clearRunSuspendSave } from './runSaveStorage';
import type { RunSaveStorageLike } from './runSaveTypes';
import {
  ensureLegacySlotMigration,
  getActiveCampaignSlotId,
  isSlottedStorage,
  registerSlotCacheInvalidator,
  resolveSlotKey,
  SLOT_MIGRATION_FLAG_KEY,
  type CampaignSlotId,
} from './campaignSlots';
import {
  ALL_WORLD_WAYPOINTS,
  createDefaultWorldSaveV2,
  HUB_WAYPOINT_ID,
  LEGACY_WORLD_WAYPOINTS,
  LIVING_CODEX_MILESTONES,
  mapLegacyRegionId,
  mapLegacySectorId,
  validateWorldSaveV2,
  WEAPON_MASTERY_BOSS_KILLS_REQUIRED,
  WEAPON_MASTERY_KILLS_REQUIRED,
  WORLD_SAVE_STORAGE_KEY,
  WORLD_WAYPOINT_MAP,
  type Act1FrontSaveState,
  type CodexMilestoneDef,
  type CodexMilestoneId,
  type RecoveryEchoState,
  type WeaponMasteryProgress,
  type WorldSaveV2,
  type WorldWaypointDef,
} from './worldSaveTypes';

export { createDefaultWorldSaveV2, validateWorldSaveV2 };

const CODEX_CATEGORIES: readonly CodexCategory[] = [
  'relics', 'synergies', 'fantasies', 'catalysts', 'peakMoments',
  'weapons', 'enemies', 'affixes', 'bosses', 'events',
];

function getDefaultStorage(): RunSaveStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch { /* ignore blocked storage */ }
  return null;
}

const resolveStorage = (storage?: RunSaveStorageLike | null): RunSaveStorageLike | null =>
  storage === undefined ? getDefaultStorage() : storage;

let cachedWorldSave: WorldSaveV2 | null = null;

function resolveWorldSaveTarget(
  storage: RunSaveStorageLike | null | undefined,
  store: RunSaveStorageLike,
): { slotted: boolean; slotId: CampaignSlotId; key: string } {
  const slotted = isSlottedStorage(storage, store);
  if (slotted) {
    ensureLegacySlotMigration(store);
    const slotId = getActiveCampaignSlotId(store);
    return { slotted: true, slotId, key: resolveSlotKey(WORLD_SAVE_STORAGE_KEY, slotId) };
  }
  return { slotted: false, slotId: 'slot-1', key: WORLD_SAVE_STORAGE_KEY };
}

export function clearWorldSaveV2(storage?: RunSaveStorageLike | null): void {
  const store = resolveStorage(storage);
  if (storage === undefined) cachedWorldSave = null;
  if (!store) return;
  const target = resolveWorldSaveTarget(storage, store);
  try {
    store.removeItem(target.key);
    if (target.slotted && target.slotId === 'slot-1') store.removeItem(WORLD_SAVE_STORAGE_KEY);
  } catch { /* ignore */ }
}

export function saveWorldSaveV2(save: WorldSaveV2, storage?: RunSaveStorageLike | null): boolean {
  const valid = validateWorldSaveV2(save);
  if (!valid) return false;
  if (storage === undefined) cachedWorldSave = valid;
  const store = resolveStorage(storage);
  if (!store) return true;
  const target = resolveWorldSaveTarget(storage, store);
  try { store.setItem(target.key, JSON.stringify(valid)); return true; } catch { return false; }
}

export function loadWorldSaveV2(storage?: RunSaveStorageLike | null): WorldSaveV2 {
  const store = resolveStorage(storage);
  if (!store) return createDefaultWorldSaveV2();
  try {
    const target = resolveWorldSaveTarget(storage, store);
    let raw = store.getItem(target.key);
    if (raw === null && target.slotted && target.slotId === 'slot-1' && store.getItem(SLOT_MIGRATION_FLAG_KEY) !== '1') {
      raw = store.getItem(WORLD_SAVE_STORAGE_KEY);
    }
    return raw ? (validateWorldSaveV2(JSON.parse(raw)) ?? createDefaultWorldSaveV2()) : createDefaultWorldSaveV2();
  } catch { return createDefaultWorldSaveV2(); }
}

export function getCachedWorldSaveV2(storage?: RunSaveStorageLike | null): WorldSaveV2 {
  if (storage !== undefined) return loadWorldSaveV2(storage);
  if (!cachedWorldSave) cachedWorldSave = loadWorldSaveV2();
  return cachedWorldSave;
}

export function updateCachedWorldSaveV2(next: WorldSaveV2, storage?: RunSaveStorageLike | null): WorldSaveV2 {
  const base = validateWorldSaveV2(next) ?? createDefaultWorldSaveV2();
  const valid = syncSaveDerivedAchievements(base).save;
  if (storage === undefined) cachedWorldSave = valid;
  saveWorldSaveV2(valid, storage);
  syncPlatformCloudSave(valid);
  return valid;
}

/** A co-op guest reads the memory of the campaign they are visiting. What they do to it is never written anywhere. */
let lentMemory: NarrativeMemory | null = null;

export function lendNarrativeMemory(memory: NarrativeMemory | null): void {
  lentMemory = memory;
}

export function getNarrativeMemory(storage?: RunSaveStorageLike | null): NarrativeMemory {
  if (lentMemory && storage === undefined) return lentMemory;
  return getCachedWorldSaveV2(storage).narrativeMemory ?? createDefaultNarrativeMemory();
}

export function updateNarrativeMemory(patch: Partial<NarrativeMemory>, storage?: RunSaveStorageLike | null): NarrativeMemory {
  if (lentMemory && storage === undefined) return (lentMemory = { ...lentMemory, ...patch });
  const narrativeMemory = { ...getNarrativeMemory(storage), ...patch };
  updateCachedWorldSaveV2({ ...getCachedWorldSaveV2(storage), savedAt: Date.now(), narrativeMemory }, storage);
  return narrativeMemory;
}

export function invalidateWorldSaveV2Cache(): void {
  cachedWorldSave = null;
}

registerSlotCacheInvalidator(invalidateWorldSaveV2Cache);

export function resetWorldSaveV2CacheForTest(next?: WorldSaveV2 | null): void {
  cachedWorldSave = next ? (validateWorldSaveV2(next) ?? createDefaultWorldSaveV2()) : null;
}

export function collectCodexUnlockedIds(save?: WorldSaveV2 | null, codex?: CodexState): string[] {
  const snap = codex ?? getCodexSnapshot();
  const seen = new Set<string>(save?.codexUnlockedIds ?? []);
  for (const secretId of save?.discoveredSecrets ?? []) {
    seen.add(`secret:${secretId}`);
  }
  for (let i = 0; i < CODEX_CATEGORIES.length; i++) {
    const cat = CODEX_CATEGORIES[i];
    for (let j = 0; j < snap[cat].length; j++) seen.add(`${cat}:${snap[cat][j]}`);
  }
  return [...seen].sort();
}

export const getLivingCodexCount = (save?: WorldSaveV2 | null, codex?: CodexState): number =>
  collectCodexUnlockedIds(save, codex).length;

export const getUnlockedCodexMilestones = (codexCount: number): CodexMilestoneDef[] =>
  LIVING_CODEX_MILESTONES.filter((m) => codexCount >= m.threshold);

export function hasCodexMilestone(
  countOrSave: number | WorldSaveV2 | null | undefined,
  id: CodexMilestoneId,
  codex?: CodexState,
): boolean {
  const count = typeof countOrSave === 'number' ? countOrSave : getLivingCodexCount(countOrSave ?? getCachedWorldSaveV2(), codex);
  const def = LIVING_CODEX_MILESTONES.find((m) => m.id === id);
  return def ? count >= def.threshold : false;
}

/** Records a weapon kill/boss kill; unlocks Hub Armory mastery at >= 15 kills or 1 boss kill. */
export function recordWeaponMasteryKill(
  save: WorldSaveV2,
  weaponId: WeaponId,
  isBoss: boolean,
): { masteredNow: boolean; kills: number; bossKills: number } {
  const prev = save.weaponMasteryProgress[weaponId] ?? { kills: 0, bossKills: 0 };
  const next: WeaponMasteryProgress = { kills: prev.kills + 1, bossKills: prev.bossKills + (isBoss ? 1 : 0) };
  save.weaponMasteryProgress[weaponId] = next;
  const qualifies = next.kills >= WEAPON_MASTERY_KILLS_REQUIRED || next.bossKills >= WEAPON_MASTERY_BOSS_KILLS_REQUIRED;
  if (!save.masteredWeapons.includes(weaponId) && qualifies) {
    save.masteredWeapons.push(weaponId);
    return { masteredNow: true, kills: next.kills, bossKills: next.bossKills };
  }
  return { masteredNow: false, kills: next.kills, bossKills: next.bossKills };
}

/** Equips a mastered weapon inside the Hub Armory. */
/** A guest's mastery is in their own save, and was looked at there. */
export function equipMasteredWeaponInHub(world: World, weaponId: WeaponId, isMasteryKnown = false): { ok: boolean; reason?: string } {
  const save = getCachedWorldSaveV2();
  if (!isMasteryKnown && !save.masteredWeapons.includes(weaponId)) return { ok: false, reason: 'Requiere Maestría de Arma (15 bajas o 1 Jefe).' };
  const p = world.player;
  if (!p.unlockedWeapons.includes(weaponId)) {
    if (p.unlockedWeapons.length < 2) p.unlockedWeapons.push(weaponId);
    else p.unlockedWeapons[Math.max(0, p.unlockedWeapons.indexOf(p.activeWeapon))] = weaponId;
  }
  p.activeWeapon = weaponId;
  recordCodexDiscovery('weapons', weaponId);
  world.spawnLocalFloatingText(p.x, p.y - 38, `⚒ ARMERÍA: ${WEAPON_META_MAP[weaponId].name.toUpperCase()}`, '#fbbf24', 'callout', 1.1);
  return { ok: true };
}

/** Sets Hub Attunement Fantasy tag (unlocked at >= 14 Living Codex entries). */
export function setHubAttunementTag(tag: RunFantasyId | undefined, storage?: RunSaveStorageLike | null): { ok: boolean; save: WorldSaveV2; reason?: string } {
  const save = getCachedWorldSaveV2(storage);
  if (tag !== undefined && !hasCodexMilestone(save, 'hub_attunement')) {
    return { ok: false, save, reason: 'Requiere 14 entradas en el Códice Vivo.' };
  }
  const next: WorldSaveV2 = { ...save, savedAt: Date.now() };
  if (tag) next.hubAttunementTag = tag;
  else delete next.hubAttunementTag;
  return { ok: true, save: updateCachedWorldSaveV2(next, storage) };
}

export function syncWorldSaveFromLiveWorld(world: World, save: WorldSaveV2, nowMs = Date.now()): WorldSaveV2 {
  const wr = world.runtime.worldRegion;
  const shortcuts = new Set(save.unlockedShortcuts);
  const sectors = new Set(save.discoveredSectors);
  const secrets = new Set(save.discoveredSecrets);
  if (wr) {
    sectors.add(mapLegacySectorId(wr.activeSectorId));
    for (const key of wr.unlockedShortcuts) shortcuts.add(key);
    for (const sec of wr.discoveredSecrets ?? []) secrets.add(sec);
  }
  const bastionPatch = syncBastionAndScarsIntoSave(world, save);
  const rep = { ...save.factionReputation };
  for (const fId of RPG_FACTION_IDS) {
    const liveRep = world.rpgProfile.factions?.[fId];
    if (typeof liveRep === 'number' && Number.isFinite(liveRep)) rep[fId] = Math.round(liveRep);
  }
  const nextBase: WorldSaveV2 = {
    ...save,
    savedAt: Math.max(0, Math.floor(nowMs)),
    unlockedShortcuts: [...shortcuts],
    discoveredSectors: [...sectors],
    discoveredSecrets: [...secrets],
    factionReputation: rep,
    ...bastionPatch,
  };
  return {
    ...nextBase,
    codexUnlockedIds: collectCodexUnlockedIds(nextBase),
  };
}

export function hydrateWorldRegionFromWorldSave(world: World, storage?: RunSaveStorageLike | null): WorldSaveV2 {
  const save = getCachedWorldSaveV2(storage);
  const wr = world.runtime.worldRegion;
  if (wr) {
    const isLegacyPilot = wr.regionId === 'outskirts_region';
    for (const key of save.unlockedShortcuts) {
      if (isLegacyPilot && key === 'west_shortcut') continue;
      if (!wr.unlockedShortcuts.includes(key)) wr.unlockedShortcuts.push(key);
    }
    wr.discoveredSecrets ??= [];
    for (const secretId of save.discoveredSecrets) {
      if (!wr.discoveredSecrets.includes(secretId)) wr.discoveredSecrets.push(secretId);
    }
    hydrateBastionAndScarsFromSave(world, save);
    const mappedSector = mapLegacySectorId(wr.activeSectorId);
    if (!save.discoveredSectors.includes(mappedSector)) {
      save.discoveredSectors.push(mappedSector);
      updateCachedWorldSaveV2(save, storage);
    }
  }
  return save;
}

export function recordWorldSecretDiscovered(
  secretId: string,
  storage?: RunSaveStorageLike | null,
  nowMs = Date.now(),
): { isNew: boolean; save: WorldSaveV2 } {
  const save = getCachedWorldSaveV2(storage);
  const isNew = !save.discoveredSecrets.includes(secretId);
  const discoveredSecrets = isNew ? [...save.discoveredSecrets, secretId] : [...save.discoveredSecrets];
  const nextBase: WorldSaveV2 = { ...save, savedAt: Math.max(0, Math.floor(nowMs)), discoveredSecrets };
  const next: WorldSaveV2 = { ...nextBase, codexUnlockedIds: collectCodexUnlockedIds(nextBase) };
  return { isNew, save: updateCachedWorldSaveV2(next, storage) };
}

export function recordRegionConquered(
  regionId: string,
  storage?: RunSaveStorageLike | null,
  nowMs = Date.now(),
): { isNew: boolean; save: WorldSaveV2 } {
  const save = getCachedWorldSaveV2(storage);
  const canonical = mapLegacyRegionId(regionId);
  const isNew = !save.conqueredRegions.includes(canonical);
  const conqueredRegions = isNew ? [...save.conqueredRegions, canonical] : [...save.conqueredRegions];
  return { isNew, save: updateCachedWorldSaveV2({ ...save, savedAt: Math.max(0, Math.floor(nowMs)), conqueredRegions }, storage) };
}

export const findWaypointForAnchor = (nodeId: string): WorldWaypointDef | null =>
  ALL_WORLD_WAYPOINTS.find((w) => w.anchorNodeId === nodeId) ??
  LEGACY_WORLD_WAYPOINTS.find((w) => w.anchorNodeId === nodeId) ??
  null;

/** Activates a Sector A/C Waypoint: secures carried shards, discovers waypoint, and saves `WorldSaveV2`. */
export function activateWorldWaypoint(
  world: World,
  waypointId: string,
  storage?: RunSaveStorageLike | null,
  nowMs = Date.now(),
): { ok: boolean; securedNow: number; waypoint: WorldWaypointDef | null; save: WorldSaveV2 } {
  const wp = WORLD_WAYPOINT_MAP[waypointId] ?? null;
  let save = syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2(storage), nowMs);
  if (!wp || !validateHostAuthority(world.netRole, 'world_save_award').allowed) {
    return { ok: false, securedNow: 0, waypoint: null, save };
  }
  if (!save.discoveredWaypoints.includes(wp.id)) save.discoveredWaypoints.push(wp.id);
  if (!save.discoveredSectors.includes(wp.sectorId)) save.discoveredSectors.push(wp.sectorId);
  save.lastWaypointId = wp.id;
  const carried = Math.max(0, Math.floor(world.shards));
  save.securedShards += carried;
  world.shards = 0;
  resetEncounterReviveCaps(world);
  if (world.runtime.onboarding) {
    world.runtime.onboarding.mapWaypointPrompted = true;
  } else {
    world.runtime.onboarding = { activeCueId: null, activeCueTimer: 0, heatReachedHigh: false, mapWaypointPrompted: true };
  }
  save = updateCachedWorldSaveV2(save, storage);
  const local = world.player;
  world.spawnShockwave(wp.x, wp.y, 130, '#38bdf8', 0.36);
  world.spawnParticles(wp.x, wp.y, '#fde047', 20, 220, [2.2, 4.6]);
  world.spawnFloatingText(local.x, local.y - 44, carried > 0 ? `✦ PUNTO ACTIVO · +${carried} AU ASEGURADOS` : `✦ PUNTO: ${wp.label.toUpperCase()}`, '#38bdf8', 'callout', 1.16);
  return { ok: true, securedNow: carried, waypoint: wp, save };
}

/** Death-wake hook for Act 1 Bastión: records death marker & advances `act1Front` by exactly 1 step. */
export function advanceFrontOnPlayerDeathWake(
  world: World,
  storage?: RunSaveStorageLike | null,
  nowMs = Date.now(),
): { front: Act1FrontSaveState; save: WorldSaveV2 } {
  const baseSave = syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2(storage), nowMs);
  const next = applyBastionDeathWakeToSave(world, baseSave);
  return { front: next.front, save: updateCachedWorldSaveV2({ ...next.save, savedAt: Math.max(0, Math.floor(nowMs)) }, storage) };
}

/** Semi-Open World Death: keeps `WorldSaveV2`, drops 50% unsecured Recovery Echo (overwriting prior), respawns at Waypoint/Hub. */
export function handleSemiOpenWorldDeath(
  world: World,
  storage?: RunSaveStorageLike | null,
  nowMs = Date.now(),
): { destination: 'waypoint' | 'hub'; waypoint: WorldWaypointDef | null; recoveryEcho: RecoveryEchoState | null; save: WorldSaveV2 } {
  const wr = world.runtime.worldRegion;
  const local = world.getLocalPlayer();
  let save = syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2(storage), nowMs);
  if (wr?.regionId === BASTION_REGION_ID) save = applyBastionDeathWakeToSave(world, save).save;
  const echoShards = Math.floor(Math.max(0, Math.floor(world.shards)) * 0.5);
  const recoveryEcho: RecoveryEchoState | undefined =
    wr && echoShards > 0
      ? { regionId: wr.regionId, sectorId: wr.activeSectorId, x: Math.round(local.x), y: Math.round(local.y), shards: echoShards }
      : undefined;
  if (recoveryEcho) save.recoveryEcho = recoveryEcho;
  else delete save.recoveryEcho;
  world.shards = 0;
  save = updateCachedWorldSaveV2(save, storage);
  const wp = save.lastWaypointId ? (WORLD_WAYPOINT_MAP[save.lastWaypointId] ?? null) : null;
  return { destination: wp ? 'waypoint' : 'hub', waypoint: wp, recoveryEcho: recoveryEcho ?? null, save };
}

/** Reclaims the dropped Recovery Echo when the player touches it in the matching sector. */
export function tryReclaimRecoveryEcho(
  world: World,
  player: PlayerEntity,
  storage?: RunSaveStorageLike | null,
): { reclaimed: boolean; shards: number } {
  const wr = world.runtime.worldRegion;
  if (!wr || player.hp <= 0) return { reclaimed: false, shards: 0 };
  const save = getCachedWorldSaveV2(storage);
  const echo = save.recoveryEcho;
  if (!echo) return { reclaimed: false, shards: 0 };
  const regionMatches = echo.regionId === wr.regionId || echo.regionId === mapLegacyRegionId(wr.regionId);
  const sectorMatches = echo.sectorId === wr.activeSectorId || echo.sectorId === mapLegacySectorId(wr.activeSectorId);
  if (!regionMatches || !sectorMatches) return { reclaimed: false, shards: 0 };
  if (Math.hypot(player.x - echo.x, player.y - echo.y) > player.radius + 36) return { reclaimed: false, shards: 0 };
  const amount = echo.shards;
  world.shards += amount;
  const next: WorldSaveV2 = { ...save, savedAt: Date.now() };
  delete next.recoveryEcho;
  updateCachedWorldSaveV2(next, storage);
  world.spawnShockwave(echo.x, echo.y, 115, '#fde047', 0.34);
  world.spawnParticles(echo.x, echo.y, '#38bdf8', 22, 230, [2.2, 4.8]);
  world.spawnFloatingText(echo.x, echo.y - 36, `✦ ECO RECUPERADO: +${amount} AU`, '#fde047', 'callout', 1.2);
  return { reclaimed: true, shards: amount };
}

/** Incursion Death: wipes ONLY `RunSuspendSaveV1`, leaving `WorldSaveV2` intact. */
export function handleIncursionDeath(storage?: RunSaveStorageLike | null): WorldSaveV2 {
  clearRunSuspendSave(storage);
  return getCachedWorldSaveV2(storage);
}

/** Incursion Extraction: transfers shards, faction rep, weapon mastery & Codex unlocks into `WorldSaveV2`. */
export function extractIncursionToWorldSave(world: World, storage?: RunSaveStorageLike | null, nowMs = Date.now()): WorldSaveV2 {
  if (!validateHostAuthority(world.netRole, 'world_save_award').allowed) return getCachedWorldSaveV2(storage);
  let save = syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2(storage), nowMs);
  const shardMult = getCrucibleShardMultiplier(world);
  save.securedShards += Math.round(Math.max(0, Math.floor(world.shards)) * shardMult);
  world.shards = 0;
  world.rpgProfile = updateCachedRpgProfile({ ...world.rpgProfile, factions: { ...save.factionReputation } });
  save = updateCachedWorldSaveV2(save, storage);
  save = applyRiftPressureOnExpeditionComplete(world, storage).save;
  persistDailyBestScore(world, storage);
  clearRunSuspendSave(storage);
  return getCachedWorldSaveV2(storage);
}

export function listFastTravelDestinations(save: WorldSaveV2): Array<{ id: string; label: string; isHub: boolean; regionId?: string; sectorId?: string }> {
  const out: Array<{ id: string; label: string; isHub: boolean; regionId?: string; sectorId?: string }> = [
    { id: HUB_WAYPOINT_ID, label: 'Amarra (Santuario Central)', isHub: true },
  ];
  for (const wp of ALL_WORLD_WAYPOINTS) {
    if (save.discoveredWaypoints.includes(wp.id)) {
      out.push({ id: wp.id, label: wp.label, isHub: false, regionId: wp.regionId, sectorId: wp.sectorId });
    }
  }
  return out;
}
