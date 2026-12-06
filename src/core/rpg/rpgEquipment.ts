/**
 * Persistent 8-Slot Equipment Engine (Phase 4.6A):
 * - Starter loadout, immutable equip/unequip with strict slot & duplicate-ring validation
 * - 100% deterministic SeededRng drops & inventory cap (48)
 * - Soft-capped modifier aggregation via `balance.ts` + item comparison deltas
 * Headless-safe TypeScript (zero DOM, zero Math.random).
 */
import { applyEquipmentSoftCap, EQUIPMENT_BALANCE } from '../../data/balance';
import {
  EQUIPMENT_AFFIXES,
  EQUIPMENT_AFFIX_MAP,
  EQUIPMENT_RARITY_META,
  EQUIPMENT_SLOTS,
  EQUIPMENT_TEMPLATES,
  EQUIPMENT_TEMPLATE_MAP,
  isEquipmentRarity,
  isEquipmentSlot,
  isEquipmentTag,
  isRingSlot,
  type EquipmentAffixDef,
  type EquipmentInstance,
  type EquipmentRarity,
  type EquipmentSlot,
  type EquipmentStatMods,
  type EquipmentTag,
  type EquipmentTemplate,
  type EquipmentTriggerDef,
} from '../../data/equipment';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { SeededRng } from '../../engine/SeededRng';
import type { WeaponId } from '../types';

export type GearDropSource = 'elite' | 'boss' | 'secret' | 'obelisk' | 'sanctuary';

export interface EquipmentProfileState {
  equippedGear: Partial<Record<EquipmentSlot, string>>;
  gearInventory: EquipmentInstance[];
  craftMaterials: Record<string, number>;
}

export interface CompiledEquipmentTrigger extends EquipmentTriggerDef {
  readonly sourceUid: string;
  readonly sourceSlot: EquipmentSlot;
  readonly sourceName: string;
}

export interface ComputedEquipmentModifiers {
  damagePct: number;
  fireRatePct: number;
  critChanceBonus: number;
  cdrPct: number;
  mitigationPct: number;
  moveSpeedPct: number;
  rawDamagePct: number;
  rawFireRatePct: number;
  rawCritChance: number;
  rawCdrPct: number;
  rawMitigationPct: number;
  rawMoveSpeedPct: number;
  tagCounts: Partial<Record<EquipmentTag, number>>;
  activeTriggers: CompiledEquipmentTrigger[];
  equippedBaseWeaponId: WeaponId | null;
  hasCustomBaseWeapon: boolean;
  equippedCount: number;
}

export interface EquipmentComparison {
  deltas: Required<EquipmentStatMods>;
  gainedTags: EquipmentTag[];
  lostTags: EquipmentTag[];
  candidateTriggerDesc: string | null;
  currentTriggerDesc: string | null;
  socketDiff: number;
}

const STARTER_IDS = ['starter_base_weapon', 'starter_helmet', 'starter_armor', 'starter_boots', 'starter_ring_1', 'starter_amulet'] as const;

export function cloneEquipmentInstance(item: EquipmentInstance): EquipmentInstance {
  return {
    ...item,
    tags: [...item.tags],
    affixes: [...item.affixes],
    sockets: [...item.sockets],
  };
}

export function cloneEquipmentState<T extends EquipmentProfileState>(state: T): EquipmentProfileState {
  const equippedGear: Partial<Record<EquipmentSlot, string>> = {};
  for (const slot of EQUIPMENT_SLOTS) {
    const uid = state.equippedGear?.[slot];
    if (typeof uid === 'string' && uid.length > 0) equippedGear[slot] = uid;
  }
  const craftMaterials: Record<string, number> = {};
  for (const [k, v] of Object.entries(state.craftMaterials ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) craftMaterials[k] = Math.floor(v);
  }
  return {
    equippedGear,
    gearInventory: (state.gearInventory ?? []).map(cloneEquipmentInstance),
    craftMaterials,
  };
}

export function createStarterEquipmentLoadout(): EquipmentProfileState {
  const equippedGear: Partial<Record<EquipmentSlot, string>> = {};
  const gearInventory: EquipmentInstance[] = [];
  for (const id of STARTER_IDS) {
    const tpl = EQUIPMENT_TEMPLATE_MAP[id];
    if (!tpl) continue;
    const maxSockets = EQUIPMENT_RARITY_META[tpl.rarity].maxSockets;
    gearInventory.push({
      uid: tpl.id, templateId: tpl.id, slot: tpl.slot, rarity: tpl.rarity,
      tags: [...tpl.tags], affixes: [], upgradeLevel: 0, maxSockets, sockets: Array.from({ length: maxSockets }, () => null),
    });
    equippedGear[tpl.slot] = tpl.id;
  }
  return { equippedGear, gearInventory, craftMaterials: {} };
}

export function canEquipItemInSlot(item: EquipmentInstance, slot: EquipmentSlot): boolean {
  if (!isEquipmentSlot(slot)) return false;
  return isRingSlot(item.slot) && isRingSlot(slot) ? true : item.slot === slot;
}

export function equipGear<T extends EquipmentProfileState>(
  profile: T,
  uid: string,
  targetSlot?: EquipmentSlot,
): { ok: boolean; profile: T; slot?: EquipmentSlot; reason?: string } {
  const item = profile.gearInventory.find((g) => g.uid === uid);
  if (!item) return { ok: false, profile, reason: 'Objeto no encontrado en el inventario' };

  const resolvedSlot: EquipmentSlot = targetSlot !== undefined
    ? targetSlot
    : isRingSlot(item.slot)
      ? (profile.equippedGear.ring_1 === uid ? 'ring_1' : profile.equippedGear.ring_2 === uid ? 'ring_2' : !profile.equippedGear.ring_1 ? 'ring_1' : !profile.equippedGear.ring_2 ? 'ring_2' : item.slot)
      : item.slot;

  if (!canEquipItemInSlot(item, resolvedSlot)) {
    return { ok: false, profile, reason: 'Ranura incompatible para esta pieza' };
  }
  if (isRingSlot(resolvedSlot)) {
    const otherSlot: EquipmentSlot = resolvedSlot === 'ring_1' ? 'ring_2' : 'ring_1';
    if (profile.equippedGear[otherSlot] === uid) {
      return { ok: false, profile, reason: 'No puedes equipar el mismo anillo en ambas ranuras' };
    }
  }
  const cloned = cloneEquipmentState(profile);
  cloned.equippedGear[resolvedSlot] = uid;
  return { ok: true, profile: { ...profile, ...cloned }, slot: resolvedSlot };
}

export function unequipGear<T extends EquipmentProfileState>(profile: T, slot: EquipmentSlot): { ok: boolean; profile: T } {
  if (!isEquipmentSlot(slot) || !profile.equippedGear[slot]) return { ok: false, profile };
  const cloned = cloneEquipmentState(profile);
  delete cloned.equippedGear[slot];
  return { ok: true, profile: { ...profile, ...cloned } };
}

export function addGearToInventory<T extends EquipmentProfileState>(
  profile: T,
  item: EquipmentInstance,
): { added: boolean; evictedUid?: string; profile: T } {
  const cloned = cloneEquipmentState(profile);
  if (cloned.gearInventory.some((g) => g.uid === item.uid)) return { added: false, profile };
  let evictedUid: string | undefined;
  if (cloned.gearInventory.length >= EQUIPMENT_BALANCE.maxInventorySize) {
    const equippedSet = new Set(Object.values(cloned.equippedGear));
    let evictIdx = -1;
    let lowestRank = 999;
    for (let i = 0; i < cloned.gearInventory.length; i++) {
      const cand = cloned.gearInventory[i];
      if (equippedSet.has(cand.uid)) continue;
      const r = EQUIPMENT_RARITY_META[cand.rarity].rank;
      if (r < lowestRank) { lowestRank = r; evictIdx = i; }
    }
    if (evictIdx < 0) return { added: false, profile };
    evictedUid = cloned.gearInventory[evictIdx].uid;
    cloned.gearInventory.splice(evictIdx, 1);
  }
  cloned.gearInventory.push(cloneEquipmentInstance(item));
  return { added: true, evictedUid, profile: { ...profile, ...cloned } };
}

function weightedPick<T>(items: readonly T[], weights: readonly number[], rng: SeededRng): T {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  let roll = rng.next() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

function rollDropRarity(rng: SeededRng, source: GearDropSource, depth: number, luckShift: number): EquipmentRarity {
  const d = Math.max(1, Math.min(25, Math.floor(depth)));
  const luck = Math.max(0, Math.min(0.6, Number.isFinite(luckShift) ? luckShift : 0));
  const order: readonly EquipmentRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const w = source === 'boss'
    ? [0, 0, 48, 34 + d * 1.1 + luck * 24, 12 + d * 0.9 + luck * 18]
    : source === 'obelisk' || source === 'secret'
      ? [4, 22, 40, 24 + d + luck * 18, 6 + d * 0.6 + luck * 12]
      : [Math.max(4, 24 - d), 34, 28 + d * 0.8 + luck * 16, 10 + d * 0.7 + luck * 14, 2 + d * 0.35 + luck * 8];
  return weightedPick(order, w, rng);
}

export function rollGearDrop(rng: SeededRng, source: GearDropSource, depth: number, luckShift = 0): EquipmentInstance {
  const safeDepth = Math.max(1, Math.floor(Number.isFinite(depth) ? depth : 1));
  const rarity = rollDropRarity(rng, source, safeDepth, luckShift);
  const rolledRank = EQUIPMENT_RARITY_META[rarity].rank;

  const eligible = EQUIPMENT_TEMPLATES.filter((t) => EQUIPMENT_RARITY_META[t.rarity].rank <= rolledRank);
  const pool = eligible.length > 0 ? eligible : EQUIPMENT_TEMPLATES;
  const tpl: EquipmentTemplate = weightedPick(
    pool,
    pool.map((t) => t.weight * (EQUIPMENT_RARITY_META[t.rarity].rank === rolledRank ? 2.6 : 1)),
    rng,
  );

  const affixTarget = EQUIPMENT_RARITY_META[rarity].affixCount;
  const affixPool: EquipmentAffixDef[] = EQUIPMENT_AFFIXES.filter(
    (af) => af.allowedSlots.includes(tpl.slot) && EQUIPMENT_RARITY_META[af.rarity].rank <= rolledRank,
  );
  const chosenAffixes: string[] = [];
  const tagSet = new Set<EquipmentTag>(tpl.tags);
  for (let k = 0; k < affixTarget && affixPool.length > 0; k++) {
    const picked = weightedPick(affixPool, affixPool.map((a) => a.weight), rng);
    affixPool.splice(affixPool.indexOf(picked), 1);
    chosenAffixes.push(picked.id);
    for (const t of picked.tags) tagSet.add(t);
  }

  const maxSockets = EQUIPMENT_RARITY_META[rarity].maxSockets;
  const uidHex = Math.floor(rng.next() * 0xffffffff).toString(36).padStart(6, '0');
  return {
    uid: `eq_${source}_${safeDepth}_${uidHex}`,
    templateId: tpl.id,
    slot: tpl.slot,
    rarity,
    tags: [...tagSet],
    affixes: chosenAffixes,
    upgradeLevel: 0,
    maxSockets,
    sockets: Array.from({ length: maxSockets }, () => null),
  };
}

function getEffectiveItemMods(item: EquipmentInstance): Required<EquipmentStatMods> {
  const tpl = EQUIPMENT_TEMPLATE_MAP[item.templateId];
  const out: Required<EquipmentStatMods> = { damagePct: 0, fireRatePct: 0, critChance: 0, cdrPct: 0, mitigationPct: 0, moveSpeedPct: 0 };
  if (!tpl) return out;
  const scale = 1 + Math.max(0, EQUIPMENT_RARITY_META[item.rarity].rank - EQUIPMENT_RARITY_META[tpl.rarity].rank) * 0.15;
  const add = (m: EquipmentStatMods, s: number) => {
    for (const k of ['damagePct', 'fireRatePct', 'critChance', 'cdrPct', 'mitigationPct', 'moveSpeedPct'] as const) {
      const v = m[k] ?? 0;
      if (v !== 0) out[k] += v > 0 ? v * s : v;
    }
  };
  add(tpl.mods, scale);
  for (const afId of item.affixes) {
    const af = EQUIPMENT_AFFIX_MAP[afId];
    if (af) add(af.mods, 1);
  }
  return out;
}

export function computeEquipmentModifiers(profile: EquipmentProfileState): ComputedEquipmentModifiers {
  const byUid = new Map((profile.gearInventory ?? []).map((i) => [i.uid, i]));
  const seenUids = new Set<string>();
  const tagCounts: Partial<Record<EquipmentTag, number>> = {};
  const activeTriggers: CompiledEquipmentTrigger[] = [];
  let rawDamagePct = 0, rawFireRatePct = 0, rawCritChance = 0, rawCdrPct = 0, rawMitigationPct = 0, rawMoveSpeedPct = 0;
  let equippedBaseWeaponId: WeaponId | null = null;
  let hasCustomBaseWeapon = false;
  let equippedCount = 0;

  for (const slot of EQUIPMENT_SLOTS) {
    const uid = profile.equippedGear?.[slot];
    if (!uid || seenUids.has(uid)) continue;
    const item = byUid.get(uid);
    const tpl = item ? EQUIPMENT_TEMPLATE_MAP[item.templateId] : undefined;
    if (!item || !tpl || !canEquipItemInSlot(item, slot)) continue;

    seenUids.add(uid);
    equippedCount += 1;
    if (slot === 'base_weapon' && tpl.weaponId && WEAPON_META_MAP[tpl.weaponId]) {
      equippedBaseWeaponId = tpl.weaponId;
      hasCustomBaseWeapon = tpl.id !== 'starter_base_weapon';
    }
    const m = getEffectiveItemMods(item);
    rawDamagePct += m.damagePct; rawFireRatePct += m.fireRatePct; rawCritChance += m.critChance;
    rawCdrPct += m.cdrPct; rawMitigationPct += m.mitigationPct; rawMoveSpeedPct += m.moveSpeedPct;
    for (const tag of item.tags) tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
    activeTriggers.push({ ...tpl.trigger, cooldownSec: Math.max(EQUIPMENT_BALANCE.minTriggerCooldownSec, tpl.trigger.cooldownSec), sourceUid: item.uid, sourceSlot: slot, sourceName: tpl.name });
    for (const afId of item.affixes) {
      const af = EQUIPMENT_AFFIX_MAP[afId];
      if (af?.trigger) activeTriggers.push({ ...af.trigger, cooldownSec: Math.max(EQUIPMENT_BALANCE.minTriggerCooldownSec, af.trigger.cooldownSec), sourceUid: `${item.uid}:${af.id}`, sourceSlot: slot, sourceName: `${tpl.name} (${af.name})` });
    }
  }

  if ((tagCounts.fuego ?? 0) >= 2) rawDamagePct += 0.03;
  if ((tagCounts.critico ?? 0) >= 2) rawCritChance += 0.025;
  if ((tagCounts.rayo ?? 0) >= 2) rawFireRatePct += 0.03;
  if ((tagCounts.dash ?? 0) >= 2) rawMoveSpeedPct += 0.025;
  if ((tagCounts.escarcha ?? 0) >= 2) rawCdrPct += 0.03;
  if ((tagCounts.defensa ?? 0) >= 2) rawMitigationPct += 0.03;

  const caps = EQUIPMENT_BALANCE.softCaps;
  return {
    damagePct: applyEquipmentSoftCap(rawDamagePct, caps.damagePct.soft, caps.damagePct.hard),
    fireRatePct: applyEquipmentSoftCap(rawFireRatePct, caps.fireRatePct.soft, caps.fireRatePct.hard),
    critChanceBonus: applyEquipmentSoftCap(rawCritChance, caps.critChance.soft, caps.critChance.hard),
    cdrPct: applyEquipmentSoftCap(rawCdrPct, caps.cdrPct.soft, caps.cdrPct.hard),
    mitigationPct: applyEquipmentSoftCap(rawMitigationPct, caps.mitigationPct.soft, caps.mitigationPct.hard),
    moveSpeedPct: applyEquipmentSoftCap(rawMoveSpeedPct, caps.moveSpeedPct.soft, caps.moveSpeedPct.hard),
    rawDamagePct: +rawDamagePct.toFixed(4), rawFireRatePct: +rawFireRatePct.toFixed(4), rawCritChance: +rawCritChance.toFixed(4),
    rawCdrPct: +rawCdrPct.toFixed(4), rawMitigationPct: +rawMitigationPct.toFixed(4), rawMoveSpeedPct: +rawMoveSpeedPct.toFixed(4),
    tagCounts, activeTriggers, equippedBaseWeaponId, hasCustomBaseWeapon, equippedCount,
  };
}

export function compareEquipmentInstances(candidate: EquipmentInstance, current: EquipmentInstance | null): EquipmentComparison {
  const cMods = getEffectiveItemMods(candidate);
  const curMods = current ? getEffectiveItemMods(current) : { damagePct: 0, fireRatePct: 0, critChance: 0, cdrPct: 0, mitigationPct: 0, moveSpeedPct: 0 };
  const curTags = new Set<EquipmentTag>(current?.tags ?? []);
  const candTags = new Set<EquipmentTag>(candidate.tags);
  return {
    deltas: {
      damagePct: +(cMods.damagePct - curMods.damagePct).toFixed(4), fireRatePct: +(cMods.fireRatePct - curMods.fireRatePct).toFixed(4),
      critChance: +(cMods.critChance - curMods.critChance).toFixed(4), cdrPct: +(cMods.cdrPct - curMods.cdrPct).toFixed(4),
      mitigationPct: +(cMods.mitigationPct - curMods.mitigationPct).toFixed(4), moveSpeedPct: +(cMods.moveSpeedPct - curMods.moveSpeedPct).toFixed(4),
    },
    gainedTags: candidate.tags.filter((t) => !curTags.has(t)),
    lostTags: (current?.tags ?? []).filter((t) => !candTags.has(t)),
    candidateTriggerDesc: EQUIPMENT_TEMPLATE_MAP[candidate.templateId]?.trigger.description ?? null,
    currentTriggerDesc: current ? (EQUIPMENT_TEMPLATE_MAP[current.templateId]?.trigger.description ?? null) : null,
    socketDiff: candidate.maxSockets - (current?.maxSockets ?? 0),
  };
}

export function sanitizeEquipmentState(rawEquipped: unknown, rawInventory: unknown, rawCraftMaterials: unknown): EquipmentProfileState {
  const craftMaterials: Record<string, number> = {};
  if (rawCraftMaterials && typeof rawCraftMaterials === 'object') {
    for (const [k, v] of Object.entries(rawCraftMaterials as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) craftMaterials[k] = Math.min(999_999, Math.floor(v));
    }
  }
  const inventory: EquipmentInstance[] = [];
  const seenUids = new Set<string>();
  if (Array.isArray(rawInventory)) {
    for (const entry of rawInventory) {
      if (inventory.length >= EQUIPMENT_BALANCE.maxInventorySize || !entry || typeof entry !== 'object') continue;
      const r = entry as Record<string, unknown>;
      const tpl = typeof r.templateId === 'string' ? EQUIPMENT_TEMPLATE_MAP[r.templateId] : undefined;
      const uid = typeof r.uid === 'string' ? r.uid.trim().slice(0, 64) : '';
      if (!tpl || !uid || seenUids.has(uid)) continue;
      seenUids.add(uid);
      const rarity: EquipmentRarity = isEquipmentRarity(r.rarity) ? r.rarity : tpl.rarity;
      const maxSockets = EQUIPMENT_RARITY_META[rarity].maxSockets;
      const affixes = Array.isArray(r.affixes)
        ? r.affixes.filter((a): a is string => typeof a === 'string' && Boolean(EQUIPMENT_AFFIX_MAP[a])).filter((a, i, arr) => arr.indexOf(a) === i).slice(0, 3)
        : [];
      const tagSet = new Set<EquipmentTag>(tpl.tags);
      if (Array.isArray(r.tags)) for (const t of r.tags) if (isEquipmentTag(t)) tagSet.add(t);
      for (const afId of affixes) for (const t of EQUIPMENT_AFFIX_MAP[afId]?.tags ?? []) tagSet.add(t);
      const rawSockets = Array.isArray(r.sockets) ? r.sockets : [];
      const sockets: Array<string | null> = Array.from({ length: maxSockets }, (_, idx) =>
        typeof rawSockets[idx] === 'string' && rawSockets[idx].length > 0 ? rawSockets[idx] : null,
      );
      const upgradeLevel = typeof r.upgradeLevel === 'number' && Number.isFinite(r.upgradeLevel) && r.upgradeLevel >= 0 ? Math.min(10, Math.floor(r.upgradeLevel)) : 0;
      inventory.push({ uid, templateId: tpl.id, slot: tpl.slot, rarity, tags: [...tagSet], affixes, upgradeLevel, maxSockets, sockets });
    }
  }
  if (inventory.length === 0) return { ...createStarterEquipmentLoadout(), craftMaterials };

  const byUid = new Map(inventory.map((i) => [i.uid, i]));
  const equippedGear: Partial<Record<EquipmentSlot, string>> = {};
  const used = new Set<string>();
  if (rawEquipped && typeof rawEquipped === 'object') {
    const rec = rawEquipped as Record<string, unknown>;
    for (const slot of EQUIPMENT_SLOTS) {
      const uid = rec[slot];
      if (typeof uid === 'string' && !used.has(uid)) {
        const inst = byUid.get(uid);
        if (inst && canEquipItemInSlot(inst, slot)) { equippedGear[slot] = uid; used.add(uid); }
      }
    }
  }
  return { equippedGear, gearInventory: inventory, craftMaterials };
}

export function formatEquipmentInstanceTitle(item: EquipmentInstance): string {
  const tpl = EQUIPMENT_TEMPLATE_MAP[item.templateId];
  if (!tpl) return item.templateId;
  const suffix = item.affixes.length > 0 ? ` · ${EQUIPMENT_AFFIX_MAP[item.affixes[0]]?.name ?? ''}` : '';
  return `${tpl.name}${suffix}${item.upgradeLevel > 0 ? ` +${item.upgradeLevel}` : ''}`;
}
