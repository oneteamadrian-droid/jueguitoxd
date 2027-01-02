/**
 * Persistent Blacksmith Crafting Engine (Pure, Deterministic, Anti-Exploit):
 * - Dismantle (single & batch by rarity, protecting equipped & locked items, recovering socketed runes)
 * - Deterministic Upgrades (+1..+5) with diminishing scaling and +3/+5 functional milestones
 * - Rune Socketing & Unsocketing with duplicate-rune blocking and zero duplication
 * Headless deterministic TypeScript (SeededRng only, zero DOM).
 */
import { BLACKSMITH_BALANCE, EQUIPMENT_BALANCE } from '../../data/balance';
import {
  EQUIPMENT_AFFIX_MAP,
  EQUIPMENT_RARITY_META,
  EQUIPMENT_TEMPLATE_MAP,
  type EquipmentInstance,
  type EquipmentRarity,
  type EquipmentStatMods,
} from '../../data/equipment';
import type { RpgProfileV4 } from '../../data/rpgCore';
import {
  DISMANTLE_BASE_RETURNS,
  isRuneId,
  RUNE_CATALOG,
  RUNE_MAP,
  type CraftMaterialId,
  type RuneId,
} from '../../data/runes';
import type { SeededRng } from '../../engine/SeededRng';

export interface MaterialBundle { slag_shard: number; rune_essence: number; }
export interface DismantlePreview extends MaterialBundle { recoveredRunes: RuneId[]; }
export interface CraftActionResult { ok: boolean; profile: RpgProfileV4; reason?: string; }
export interface DismantleResult extends CraftActionResult { materialsGained: MaterialBundle; recoveredRunes: RuneId[]; }
export interface BatchDismantleResult extends CraftActionResult { dismantledCount: number; materialsGained: MaterialBundle; recoveredRunes: RuneId[]; }
export interface UpgradeGearResult extends CraftActionResult { newLevel: number; unlockedSocket: boolean; milestoneNote: string | null; costPaid: MaterialBundle; }
export interface SocketRuneResult extends CraftActionResult { socketIndex?: number; runeId?: RuneId; }
export interface UnsocketRuneResult extends CraftActionResult { runeId?: RuneId; costPaid: number; }

export interface UpgradePreview {
  canUpgrade: boolean;
  currentLevel: number;
  nextLevel: number | null;
  cost: MaterialBundle | null;
  currentMods: Required<EquipmentStatMods>;
  nextMods: Required<EquipmentStatMods>;
  currentMaxSockets: number;
  nextMaxSockets: number;
  milestoneNote: string | null;
}

const MOD_KEYS = ['damagePct', 'fireRatePct', 'critChance', 'cdrPct', 'mitigationPct', 'moveSpeedPct'] as const;

export function resolveItemMaxSockets(rarity: EquipmentRarity, upgradeLevel: number): number {
  return Math.min(BLACKSMITH_BALANCE.maxSocketsHardCap, EQUIPMENT_RARITY_META[rarity].maxSockets + (upgradeLevel >= 3 ? 1 : 0));
}

export function sanitizeRuneInventory(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isRuneId(k) && typeof v === 'number' && Number.isFinite(v) && v >= 1) out[k] = Math.min(99, Math.floor(v));
  }
  return out;
}

export function sanitizeLockedGearUids(raw: unknown, validUids: ReadonlySet<string>): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string' && validUids.has(entry) && !seen.has(entry)) { seen.add(entry); out.push(entry); }
  }
  return out;
}

export function sanitizeUnlockedForgeRecipes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const clean = entry.trim().slice(0, 48);
    if (clean && !seen.has(clean) && out.length < 32) { seen.add(clean); out.push(clean); }
  }
  return out;
}

export function sanitizeItemSockets(
  rawSockets: unknown,
  rarity: EquipmentRarity,
  upgradeLevel: number,
): { maxSockets: number; sockets: Array<string | null> } {
  const safeLvl = Math.max(0, Math.min(BLACKSMITH_BALANCE.maxUpgradeLevel, Math.floor(upgradeLevel)));
  const maxSockets = resolveItemMaxSockets(rarity, safeLvl);
  const src = Array.isArray(rawSockets) ? rawSockets : [];
  const seenRunes = new Set<string>();
  const sockets: Array<string | null> = Array.from({ length: maxSockets }, (_, idx) => {
    const val = src[idx];
    if (isRuneId(val) && !seenRunes.has(val)) { seenRunes.add(val); return val; }
    return null;
  });
  return { maxSockets, sockets };
}

export function computeItemUpgradeStatScale(upgradeLevel: number): number {
  const idx = Math.max(0, Math.min(BLACKSMITH_BALANCE.maxUpgradeLevel, Math.floor(upgradeLevel)));
  return 1 + (BLACKSMITH_BALANCE.upgradeStatScaleByLevel[idx] ?? 0);
}

export function computeItemTriggerModifiers(upgradeLevel: number): { valueMult: number; cooldownMult: number } {
  const lvl = Math.max(0, Math.min(BLACKSMITH_BALANCE.maxUpgradeLevel, Math.floor(upgradeLevel)));
  if (lvl >= 5) return { valueMult: 1.22, cooldownMult: 0.88 };
  if (lvl >= 3) return { valueMult: 1.12, cooldownMult: 1.0 };
  return { valueMult: 1.0, cooldownMult: 1.0 };
}

export function computeItemModsAtLevel(item: EquipmentInstance, overrideLevel?: number): Required<EquipmentStatMods> {
  const tpl = EQUIPMENT_TEMPLATE_MAP[item.templateId];
  const out: Required<EquipmentStatMods> = { damagePct: 0, fireRatePct: 0, critChance: 0, cdrPct: 0, mitigationPct: 0, moveSpeedPct: 0 };
  if (!tpl) return out;
  const rarityScale = 1 + Math.max(0, EQUIPMENT_RARITY_META[item.rarity].rank - EQUIPMENT_RARITY_META[tpl.rarity].rank) * 0.15;
  const upgScale = computeItemUpgradeStatScale(overrideLevel ?? item.upgradeLevel);
  const add = (m: EquipmentStatMods, s: number) => {
    for (const k of MOD_KEYS) { const v = m[k] ?? 0; if (v !== 0) out[k] += v > 0 ? v * s : v; }
  };
  add(tpl.mods, rarityScale * upgScale);
  for (const afId of item.affixes) { const af = EQUIPMENT_AFFIX_MAP[afId]; if (af) add(af.mods, 1 + (upgScale - 1) * 0.5); }
  for (const k of MOD_KEYS) out[k] = +out[k].toFixed(4);
  return out;
}

function clampForgeDiscount(discountPct: number): number {
  return Number.isFinite(discountPct) ? Math.max(-0.15, Math.min(0.25, discountPct)) : 0;
}

/** `heat` is the price of the fire that is left (`data/furnace.ts`). No discount pays for it. */
export function computeUpgradeCost(item: EquipmentInstance, discountPct = 0, heat = 1): MaterialBundle | null {
  const cur = Math.max(0, Math.floor(item.upgradeLevel));
  if (cur >= BLACKSMITH_BALANCE.maxUpgradeLevel) return null;
  const rarityMult = 1 + EQUIPMENT_RARITY_META[item.rarity].rank * 0.25;
  const rawSlag = Math.round((BLACKSMITH_BALANCE.upgradeSlagBaseCost[cur] ?? 84) * rarityMult);
  const rawEssence = BLACKSMITH_BALANCE.upgradeEssenceBaseCost[cur] ?? 0;
  const factor = (1 - clampForgeDiscount(discountPct)) * heat;
  return {
    slag_shard: Math.max(6, Math.round(rawSlag * factor)),
    rune_essence: rawEssence > 0 ? Math.max(1, Math.round(rawEssence * factor)) : 0,
  };
}

export function computeDismantleReturn(item: EquipmentInstance): DismantlePreview {
  const base = DISMANTLE_BASE_RETURNS[item.rarity] ?? DISMANTLE_BASE_RETURNS.common;
  const rarityMult = 1 + EQUIPMENT_RARITY_META[item.rarity].rank * 0.25;
  const safeLvl = Math.max(0, Math.min(BLACKSMITH_BALANCE.maxUpgradeLevel, Math.floor(item.upgradeLevel)));
  let investedSlag = 0, investedEssence = 0;
  for (let i = 0; i < safeLvl; i++) {
    investedSlag += Math.round((BLACKSMITH_BALANCE.upgradeSlagBaseCost[i] ?? 0) * rarityMult);
    investedEssence += BLACKSMITH_BALANCE.upgradeEssenceBaseCost[i] ?? 0;
  }
  return {
    slag_shard: base.slag_shard + Math.floor(investedSlag * BLACKSMITH_BALANCE.dismantleRefundRatio),
    rune_essence: base.rune_essence + Math.floor(investedEssence * BLACKSMITH_BALANCE.dismantleRefundRatio),
    recoveredRunes: item.sockets.filter((s): s is RuneId => isRuneId(s)),
  };
}

export function computeUnsocketCost(discountPct = 0): number {
  return Math.max(4, Math.round(BLACKSMITH_BALANCE.unsocketSlagCost * (1 - clampForgeDiscount(discountPct))));
}

export function getUpgradeMilestoneNote(targetLevel: number, currentMaxSockets: number): string | null {
  if (targetLevel === 3) {
    return currentMaxSockets < BLACKSMITH_BALANCE.maxSocketsHardCap
      ? 'Hito +3: Desbloquea +1 ranura de runa y +12% potencia de efecto.'
      : 'Hito +3: Potencia el efecto del objeto un +12%.';
  }
  if (targetLevel === 5) return `Hito +5: Recorta 12% el CD del efecto (min ${EQUIPMENT_BALANCE.minTriggerCooldownSec}s) y +22% potencia.`;
  return null;
}

export function previewUpgradeGear(item: EquipmentInstance, discountPct = 0, heat = 1): UpgradePreview {
  const currentLevel = Math.max(0, Math.min(BLACKSMITH_BALANCE.maxUpgradeLevel, Math.floor(item.upgradeLevel)));
  const nextLevel = currentLevel < BLACKSMITH_BALANCE.maxUpgradeLevel ? currentLevel + 1 : null;
  return {
    canUpgrade: nextLevel !== null,
    currentLevel,
    nextLevel,
    cost: computeUpgradeCost(item, discountPct, heat),
    currentMods: computeItemModsAtLevel(item, currentLevel),
    nextMods: computeItemModsAtLevel(item, nextLevel ?? currentLevel),
    currentMaxSockets: item.maxSockets,
    nextMaxSockets: nextLevel !== null ? resolveItemMaxSockets(item.rarity, nextLevel) : item.maxSockets,
    milestoneNote: nextLevel !== null ? getUpgradeMilestoneNote(nextLevel, item.maxSockets) : null,
  };
}

export function isGearEquipped(profile: RpgProfileV4, uid: string): boolean {
  return Object.values(profile.equippedGear).includes(uid);
}

export function isGearLocked(profile: RpgProfileV4, uid: string): boolean {
  return (profile.lockedGearUids ?? []).includes(uid);
}

function cloneForCrafting(profile: RpgProfileV4): RpgProfileV4 {
  return {
    ...profile,
    equippedGear: { ...profile.equippedGear },
    gearInventory: profile.gearInventory.map((g) => ({ ...g, tags: [...g.tags], affixes: [...g.affixes], sockets: [...g.sockets] })),
    craftMaterials: { ...profile.craftMaterials },
    runeInventory: sanitizeRuneInventory(profile.runeInventory),
    lockedGearUids: [...(profile.lockedGearUids ?? [])],
    unlockedForgeRecipes: [...(profile.unlockedForgeRecipes ?? [])],
  };
}

export function grantCraftMaterials(profile: RpgProfileV4, grants: Partial<Record<CraftMaterialId, number>>): RpgProfileV4 {
  const next = cloneForCrafting(profile);
  for (const [k, amount] of Object.entries(grants)) {
    if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
      next.craftMaterials[k] = Math.min(999_999, (next.craftMaterials[k] ?? 0) + Math.floor(amount));
    }
  }
  return next;
}

export function grantRuneToInventory(profile: RpgProfileV4, runeId: RuneId, count = 1): RpgProfileV4 {
  if (!isRuneId(runeId) || !Number.isFinite(count) || count <= 0) return profile;
  const next = cloneForCrafting(profile);
  const inv = next.runeInventory ?? {};
  inv[runeId] = Math.min(99, (inv[runeId] ?? 0) + Math.floor(count));
  next.runeInventory = inv;
  return next;
}

export function rollDeterministicRuneDrop(rng: SeededRng, source: 'elite' | 'boss' | 'secret', depth: number): RuneId {
  const d = Math.max(1, Math.floor(Number.isFinite(depth) ? depth : 1));
  const weights = RUNE_CATALOG.map((r) => {
    let w = r.weight;
    if (source === 'boss' && (r.rarity === 'epic' || r.rarity === 'legendary')) w *= 2.1;
    if (source === 'secret' && r.rarity === 'rare') w *= 1.5;
    if (d >= 3 && r.rarity === 'epic') w *= 1.25;
    return w;
  });
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  let roll = rng.next() * total;
  for (let i = 0; i < RUNE_CATALOG.length; i++) { roll -= weights[i]; if (roll <= 0) return RUNE_CATALOG[i].id; }
  return RUNE_CATALOG[RUNE_CATALOG.length - 1].id;
}

export function toggleGearLock(profile: RpgProfileV4, uid: string): { ok: boolean; locked: boolean; profile: RpgProfileV4 } {
  if (!profile.gearInventory.some((g) => g.uid === uid)) return { ok: false, locked: false, profile };
  const next = cloneForCrafting(profile);
  const set = new Set(next.lockedGearUids ?? []);
  const willLock = !set.has(uid);
  if (willLock) set.add(uid); else set.delete(uid);
  next.lockedGearUids = [...set];
  return { ok: true, locked: willLock, profile: next };
}

export function dismantleGearItem(profile: RpgProfileV4, uid: string): DismantleResult {
  const zero: MaterialBundle = { slag_shard: 0, rune_essence: 0 };
  const idx = profile.gearInventory.findIndex((g) => g.uid === uid);
  if (idx < 0) return { ok: false, profile, reason: 'Pieza no encontrada en el inventario', materialsGained: zero, recoveredRunes: [] };
  if (isGearEquipped(profile, uid)) return { ok: false, profile, reason: 'No puedes desmontar una pieza equipada', materialsGained: zero, recoveredRunes: [] };
  if (isGearLocked(profile, uid)) return { ok: false, profile, reason: 'La pieza está bloqueada; desbloquéala primero', materialsGained: zero, recoveredRunes: [] };

  const next = cloneForCrafting(profile);
  const [removed] = next.gearInventory.splice(idx, 1);
  const ret = computeDismantleReturn(removed);
  next.craftMaterials.slag_shard = Math.min(999_999, (next.craftMaterials.slag_shard ?? 0) + ret.slag_shard);
  if (ret.rune_essence > 0) next.craftMaterials.rune_essence = Math.min(999_999, (next.craftMaterials.rune_essence ?? 0) + ret.rune_essence);
  const runeInv = next.runeInventory ?? {};
  for (const runeId of ret.recoveredRunes) runeInv[runeId] = Math.min(99, (runeInv[runeId] ?? 0) + 1);
  next.runeInventory = runeInv;
  return { ok: true, profile: next, materialsGained: { slag_shard: ret.slag_shard, rune_essence: ret.rune_essence }, recoveredRunes: ret.recoveredRunes };
}

export function dismantleGearByRarity(profile: RpgProfileV4, maxRarity: EquipmentRarity): BatchDismantleResult {
  const maxRank = EQUIPMENT_RARITY_META[maxRarity].rank;
  let current = profile, dismantledCount = 0;
  const totalMaterials: MaterialBundle = { slag_shard: 0, rune_essence: 0 };
  const totalRunes: RuneId[] = [];
  const candidates = profile.gearInventory.filter(
    (g) => EQUIPMENT_RARITY_META[g.rarity].rank <= maxRank && !isGearEquipped(profile, g.uid) && !isGearLocked(profile, g.uid),
  );
  for (const item of candidates) {
    const res = dismantleGearItem(current, item.uid);
    if (!res.ok) continue;
    current = res.profile;
    dismantledCount += 1;
    totalMaterials.slag_shard += res.materialsGained.slag_shard;
    totalMaterials.rune_essence += res.materialsGained.rune_essence;
    totalRunes.push(...res.recoveredRunes);
  }
  return { ok: dismantledCount > 0, profile: current, reason: dismantledCount === 0 ? 'No hay piezas desmontables de esa rareza' : undefined, dismantledCount, materialsGained: totalMaterials, recoveredRunes: totalRunes };
}

export function upgradeGearItem(profile: RpgProfileV4, uid: string, discountPct = 0, heat = 1): UpgradeGearResult {
  const zero: MaterialBundle = { slag_shard: 0, rune_essence: 0 };
  const item = profile.gearInventory.find((g) => g.uid === uid);
  if (!item) return { ok: false, profile, reason: 'Pieza no encontrada', newLevel: 0, unlockedSocket: false, milestoneNote: null, costPaid: zero };
  const cost = computeUpgradeCost(item, discountPct, heat);
  if (!cost) return { ok: false, profile, reason: 'La pieza ya alcanzó el nivel máximo (+5)', newLevel: item.upgradeLevel, unlockedSocket: false, milestoneNote: null, costPaid: zero };

  const slagHave = profile.craftMaterials.slag_shard ?? 0, essHave = profile.craftMaterials.rune_essence ?? 0;
  if (slagHave < cost.slag_shard || essHave < cost.rune_essence) {
    return { ok: false, profile, reason: 'Materiales insuficientes en la forja', newLevel: item.upgradeLevel, unlockedSocket: false, milestoneNote: null, costPaid: zero };
  }
  const next = cloneForCrafting(profile);
  const target = next.gearInventory.find((g) => g.uid === uid)!;
  next.craftMaterials.slag_shard = slagHave - cost.slag_shard;
  if (cost.rune_essence > 0) next.craftMaterials.rune_essence = essHave - cost.rune_essence;
  const prevMaxSockets = target.maxSockets;
  target.upgradeLevel = Math.min(BLACKSMITH_BALANCE.maxUpgradeLevel, target.upgradeLevel + 1);
  const nextMaxSockets = resolveItemMaxSockets(target.rarity, target.upgradeLevel);
  const unlockedSocket = nextMaxSockets > prevMaxSockets;
  if (unlockedSocket) { target.maxSockets = nextMaxSockets; while (target.sockets.length < nextMaxSockets) target.sockets.push(null); }
  return { ok: true, profile: next, newLevel: target.upgradeLevel, unlockedSocket, milestoneNote: getUpgradeMilestoneNote(target.upgradeLevel, prevMaxSockets), costPaid: cost };
}

export function socketRuneIntoGear(profile: RpgProfileV4, uid: string, runeId: RuneId, socketIndex?: number): SocketRuneResult {
  if (!isRuneId(runeId)) return { ok: false, profile, reason: 'Runa inválida' };
  const item = profile.gearInventory.find((g) => g.uid === uid);
  if (!item) return { ok: false, profile, reason: 'Pieza no encontrada' };
  const runeDef = RUNE_MAP[runeId];
  if (runeDef.allowedSlots !== 'any' && !runeDef.allowedSlots.includes(item.slot)) return { ok: false, profile, reason: 'Esta runa no es compatible con esta ranura de equipo' };
  if ((profile.runeInventory?.[runeId] ?? 0) <= 0) return { ok: false, profile, reason: 'No posees unidades disponibles de esta runa' };
  if (item.maxSockets <= 0) return { ok: false, profile, reason: 'La pieza no tiene ranuras (mejórala a +3)' };
  if (item.sockets.includes(runeId)) return { ok: false, profile, reason: 'No puedes engarzar dos runas idénticas en la misma pieza' };

  const targetIdx = socketIndex !== undefined
    ? socketIndex >= 0 && socketIndex < item.maxSockets && item.sockets[socketIndex] === null ? socketIndex : -1
    : item.sockets.findIndex((s, i) => i < item.maxSockets && s === null);
  if (targetIdx < 0) return { ok: false, profile, reason: 'Todas las ranuras de esta pieza están ocupadas' };

  const next = cloneForCrafting(profile);
  const target = next.gearInventory.find((g) => g.uid === uid)!;
  const inv = next.runeInventory ?? {};
  const remaining = Math.max(0, (inv[runeId] ?? 0) - 1);
  if (remaining > 0) inv[runeId] = remaining; else delete inv[runeId];
  next.runeInventory = inv;
  target.sockets[targetIdx] = runeId;
  return { ok: true, profile: next, socketIndex: targetIdx, runeId };
}

export function unsocketRuneFromGear(profile: RpgProfileV4, uid: string, socketIndex: number, discountPct = 0): UnsocketRuneResult {
  const item = profile.gearInventory.find((g) => g.uid === uid);
  if (!item) return { ok: false, profile, reason: 'Pieza no encontrada', costPaid: 0 };
  if (socketIndex < 0 || socketIndex >= item.sockets.length) return { ok: false, profile, reason: 'Índice de ranura inválido', costPaid: 0 };
  const currentRune = item.sockets[socketIndex];
  if (!isRuneId(currentRune)) return { ok: false, profile, reason: 'La ranura seleccionada está vacía', costPaid: 0 };
  const cost = computeUnsocketCost(discountPct);
  const slagHave = profile.craftMaterials.slag_shard ?? 0;
  if (slagHave < cost) return { ok: false, profile, reason: `Necesitas ${cost} Escoria para desengarzar`, costPaid: 0 };

  const next = cloneForCrafting(profile);
  const target = next.gearInventory.find((g) => g.uid === uid)!;
  next.craftMaterials.slag_shard = slagHave - cost;
  target.sockets[socketIndex] = null;
  const inv = next.runeInventory ?? {};
  inv[currentRune] = Math.min(99, (inv[currentRune] ?? 0) + 1);
  next.runeInventory = inv;
  return { ok: true, profile: next, runeId: currentRune, costPaid: cost };
}
