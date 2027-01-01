/**
 * Per-seat RPG Loadout Snapshot extraction, untrusted-payload sanitization, and hydration.
 * Allows each co-op SquadSeat to run its own class, attributes, skills, masteries, and 8-slot gear
 * while preventing tampered/out-of-catalog stats via the existing RPG sanitizers.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { RPG_BALANCE } from '../../data/balance';
import { EQUIPMENT_SLOTS, type EquipmentInstance, type EquipmentSlot } from '../../data/equipment';
import { RPG_ATTRIBUTE_IDS, WEAPON_FAMILY_IDS, type RpgProfileV4 } from '../../data/rpgCore';
import type { SquadLoadoutSnapshot } from '../net/netTypes';
import type { PlayerEntity } from '../types';
import type { World } from '../World';
import { isAbilityModUnlocked } from './rpgBuilds';
import { cloneEquipmentInstance } from './rpgEquipment';
import { sanitizeRpgProfile } from './rpgPersistence';

function clampAttributesToLevelBudget(profile: RpgProfileV4): void {
  const maxTotal = Math.max(0, (profile.level - 1) * RPG_BALANCE.attributePointsPerLevel);
  let remaining = maxTotal;
  for (let i = 0; i < RPG_ATTRIBUTE_IDS.length; i++) {
    const key = RPG_ATTRIBUTE_IDS[i];
    const clamped = Math.max(0, Math.min(remaining, Math.min(RPG_BALANCE.maxAttributePointsPerStat, profile.attributes[key] ?? 0)));
    profile.attributes[key] = clamped;
    remaining -= clamped;
  }
}

/** Extracts a compact combat-only RPG loadout (equipped items only, <= 8 pieces) for lobby sync. */
export function extractSquadLoadoutSnapshot(profile: RpgProfileV4): SquadLoadoutSnapshot {
  const byUid = new Map(profile.gearInventory.map((item) => [item.uid, item]));
  const equippedGear: Partial<Record<EquipmentSlot, string>> = {};
  const equippedItems: EquipmentInstance[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < EQUIPMENT_SLOTS.length; i++) {
    const slot = EQUIPMENT_SLOTS[i];
    const uid = profile.equippedGear?.[slot];
    if (!uid || seen.has(uid)) continue;
    const item = byUid.get(uid);
    if (!item) continue;
    seen.add(uid);
    equippedGear[slot] = uid;
    equippedItems.push(cloneEquipmentInstance(item));
  }

  const masteries = {} as SquadLoadoutSnapshot['masteries'];
  for (let i = 0; i < WEAPON_FAMILY_IDS.length; i++) {
    const fam = WEAPON_FAMILY_IDS[i];
    const entry = profile.masteries?.[fam];
    masteries[fam] = entry ? { xp: entry.xp, rank: entry.rank, kills: entry.kills } : { xp: 0, rank: 0, kills: 0 };
  }

  return {
    level: profile.level,
    attributes: { ...profile.attributes },
    factions: { ...profile.factions },
    masteries,
    selectedAbilityMod: profile.selectedAbilityMod,
    selectedClassId: profile.selectedClassId,
    unlockedSkills: { ...profile.unlockedSkills },
    equippedGear,
    equippedItems,
  };
}

/**
 * Validates and clamps an untrusted remote `SquadLoadoutSnapshot` using existing RPG sanitizers,
 * rejecting out-of-catalog IDs/affixes/skills/gear and enforcing per-level attribute/skill budgets.
 */
export function sanitizeSquadLoadoutSnapshot(raw: unknown): SquadLoadoutSnapshot | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const equippedItems = Array.isArray(r.equippedItems) ? r.equippedItems.slice(0, EQUIPMENT_SLOTS.length) : [];
  const sanitized = sanitizeRpgProfile({
    version: 4,
    level: r.level,
    attributes: r.attributes,
    factions: r.factions,
    masteries: r.masteries,
    selectedAbilityMod: r.selectedAbilityMod,
    selectedClassId: r.selectedClassId,
    unlockedSkills: r.unlockedSkills,
    equippedGear: r.equippedGear,
    gearInventory: equippedItems,
    craftMaterials: {},
  });
  clampAttributesToLevelBudget(sanitized);
  if (!isAbilityModUnlocked(sanitized, sanitized.selectedAbilityMod)) {
    sanitized.selectedAbilityMod = 'pulse_standard';
  }
  return extractSquadLoadoutSnapshot(sanitized);
}

/**
 * Hydrates a sanitized `SquadLoadoutSnapshot` into a full `RpgProfileV4` for `worldSquad.ts`,
 * cleanly falling back to `fallback` (host profile) when a seat did not provide a loadout.
 */
export function hydrateRpgProfileFromLoadout(
  loadout: SquadLoadoutSnapshot | undefined,
  fallback: RpgProfileV4,
): RpgProfileV4 {
  const clean = sanitizeSquadLoadoutSnapshot(loadout);
  if (!clean) return fallback;
  const hydrated = sanitizeRpgProfile({
    version: 4,
    level: clean.level,
    attributes: clean.attributes,
    factions: clean.factions,
    masteries: clean.masteries,
    selectedAbilityMod: clean.selectedAbilityMod,
    selectedClassId: clean.selectedClassId,
    unlockedSkills: clean.unlockedSkills,
    equippedGear: clean.equippedGear,
    gearInventory: clean.equippedItems,
    craftMaterials: {},
  });
  clampAttributesToLevelBudget(hydrated);
  if (!isAbilityModUnlocked(hydrated, hydrated.selectedAbilityMod)) {
    hydrated.selectedAbilityMod = 'pulse_standard';
  }
  return hydrated;
}

const hydrated = new WeakMap<SquadLoadoutSnapshot, RpgProfileV4>();

/** The own build of each one in the squad. The host runs everybody, and nobody fights with somebody else's numbers. */
export function profileOf(world: World, player: Pick<PlayerEntity, 'slot'>): RpgProfileV4 {
  if (player.slot === world.localSlot) return world.rpgProfile;
  const loadout = world.squadRoster.find((seat) => seat.slot === player.slot)?.loadout;
  if (!loadout) return world.rpgProfile;
  let profile = hydrated.get(loadout);
  if (!profile) hydrated.set(loadout, (profile = hydrateRpgProfileFromLoadout(loadout, world.rpgProfile)));
  return profile;
}
