/**
 * What stays with a person when the run is over: experience, mastery, materials, runes and gear. Each one keeps it in
 * their own save. The host decides who earns what and writes only for their own player; what a guest earns is passed on
 * (`world.guestEarnings`), travels, and is written down on the guest's machine with the same `take`.
 */
import { EQUIPMENT_BALANCE } from '../../data/balance';
import { EQUIPMENT_RARITY_META, EQUIPMENT_TEMPLATE_MAP, type EquipmentInstance } from '../../data/equipment';
import { isRuneId, type RuneId } from '../../data/runes';
import { WEAPON_META_MAP } from '../../data/weapons';
import { getCachedWorldSaveV2, recordWeaponMasteryKill, updateCachedWorldSaveV2 } from '../save/worldSaveStore';
import type { PlayerEntity, WeaponId } from '../types';
import type { World } from '../World';
import { isLocalCoop } from '../../systems/localCoop';
import { grantCraftMaterials, grantRuneToInventory, rollDeterministicRuneDrop } from './blacksmithCrafting';
import { grantWeaponMasteryXp } from './rpgBuilds';
import { grantRpgXp, syncRpgBonusesToPlayer } from './rpgCharacter';
import { addGearToInventory, formatEquipmentInstanceTitle, sanitizeEquipmentState } from './rpgEquipment';
import { updateCachedRpgProfile } from './rpgPersistence';

export type Earning =
  | { readonly kind: 'xp'; readonly amount: number; readonly label?: string }
  | { readonly kind: 'mastery'; readonly weaponId: WeaponId; readonly xp: number }
  | { readonly kind: 'weapon_kill'; readonly weaponId: WeaponId; readonly isBoss: boolean }
  | { readonly kind: 'materials'; readonly slag: number; readonly essence: number }
  | { readonly kind: 'rune'; readonly runeId: RuneId; readonly count: number }
  | { readonly kind: 'gear'; readonly item: EquipmentInstance };

type Takers = { readonly [K in Earning['kind']]: (world: World, me: PlayerEntity, e: Extract<Earning, { kind: K }>) => boolean | void };

const TAKE: Takers = {
  xp: (world, me, { amount, label }) => {
    const res = grantRpgXp(world.rpgProfile, amount);
    world.rpgProfile = updateCachedRpgProfile(res.profile);
    if (res.levelsGained > 0) {
      syncRpgBonusesToPlayer(me, world.rpgProfile);
      world.rpgLevelUpBanner = { level: res.newLevel, pointsGained: res.pointsGained, timer: 4.5 };
      world.spawnShockwave(me.x, me.y, 130, '#fde047', 0.42);
      world.spawnLocalFloatingText(me.x, me.y - 46, `¡NIVEL ${res.newLevel}! +${res.pointsGained} PTS [TAB]`, '#fde047', 'callout', 1.24);
    } else if (label && res.xpAdded > 0) {
      world.spawnLocalFloatingText(me.x, me.y - 34, `+${res.xpAdded} XP (${label})`, '#c9973e', 'reward', 0.9);
    }
  },
  mastery: (world, me, { weaponId, xp }) => {
    const res = grantWeaponMasteryXp(world.rpgProfile, weaponId, xp, 1);
    world.rpgProfile = updateCachedRpgProfile(res.profile);
    if (res.rankedUp) world.spawnLocalFloatingText(me.x, me.y - 54, `¡MAESTRÍA RANGO ${res.newRank}!`, '#c9973e', 'callout', 1.15);
  },
  weapon_kill: (world, me, { weaponId, isBoss }) => {
    const save = getCachedWorldSaveV2();
    const res = recordWeaponMasteryKill(save, weaponId, isBoss);
    updateCachedWorldSaveV2(save);
    // One's own are counted for life.
    (me.weaponKills ??= {})[weaponId] = res.kills;
    if (res.masteredNow) world.spawnLocalFloatingText(me.x, me.y - 46, '★ MAESTRÍA DE ARMA DESBLOQUEADA', '#fde047', 'callout', 1.18);
  },
  materials: (world, _me, { slag, essence }) => {
    world.rpgProfile = updateCachedRpgProfile(grantCraftMaterials(world.rpgProfile, { slag_shard: slag, rune_essence: essence }));
  },
  rune: (world, _me, { runeId, count }) => {
    world.rpgProfile = updateCachedRpgProfile(grantRuneToInventory(world.rpgProfile, runeId, count));
  },
  gear: (world, _me, { item }) => {
    const res = addGearToInventory(world.rpgProfile, item);
    if (!res.added) return false;
    world.rpgProfile = updateCachedRpgProfile(res.profile);
    const meta = EQUIPMENT_RARITY_META[item.rarity];
    world.relicBanner = {
      title: `${EQUIPMENT_TEMPLATE_MAP[item.templateId]?.glyph ?? '⛨'} EQUIPO: ${formatEquipmentInstanceTitle(item).toUpperCase()}`,
      subtitle: `${meta.label} · Guardado en Inventario (${world.rpgProfile.gearInventory.length}/${EQUIPMENT_BALANCE.maxInventorySize})`,
      accentColor: meta.color,
      kind: 'relic',
      life: 2.2,
      maxLife: 2.2,
    };
  },
};

/** Writes it in the save of this machine. False when there is no room for it. */
export function take(world: World, e: Earning): boolean {
  return (TAKE[e.kind] as (world: World, me: PlayerEntity, e: Earning) => boolean | void)(world, world.getLocalPlayer(), e) !== false;
}

/** Host and solo: `who` earns it, wherever their save is. */
export function earn(world: World, who: PlayerEntity, e: Earning): boolean {
  if (world.netRole === 'client') return false;
  // On one machine there is one save: what the second player finds goes into it.
  if (who.slot === world.localSlot || isLocalCoop(world)) return take(world, e);
  world.guestEarnings?.(who.slot, e);
  return true;
}

/** A rune of those that exist, from the place where they are. */
export function earnRune(world: World, who: PlayerEntity, count = 1): void {
  earn(world, who, { kind: 'rune', runeId: rollDeterministicRuneDrop(world.rngs.loot, 'elite', world.room.floorNumber), count });
}

/** What the whole squad has done together: the experience of a kill, or the spoils of a boss. */
export function earnAll(world: World, each: (who: PlayerEntity) => Earning): void {
  const earners = isLocalCoop(world) ? [world.getLocalPlayer()] : world.players;
  for (const p of earners) earn(world, p, each(p));
}

const MAX_AT_ONCE = 50_000;
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_AT_ONCE;
const isWeapon = (v: unknown): v is WeaponId => typeof v === 'string' && Object.hasOwn(WEAPON_META_MAP, v);
const isWord = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;

/** What the host says by the wire. The save checks the rest when it is written (`sanitizeRpgProfile`). */
export function readEarning(raw: unknown): Earning | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  switch (r.kind as Earning['kind']) {
    case 'xp': return isAmount(r.amount) ? { kind: 'xp', amount: r.amount, ...(isWord(r.label) ? { label: r.label } : {}) } : null;
    case 'mastery': return isWeapon(r.weaponId) && isAmount(r.xp) ? { kind: 'mastery', weaponId: r.weaponId, xp: r.xp } : null;
    case 'weapon_kill': return isWeapon(r.weaponId) ? { kind: 'weapon_kill', weaponId: r.weaponId, isBoss: r.isBoss === true } : null;
    case 'materials': return isAmount(r.slag) && isAmount(r.essence) ? { kind: 'materials', slag: r.slag, essence: r.essence } : null;
    case 'rune': return isWord(r.runeId) && isRuneId(r.runeId) && isAmount(r.count) ? { kind: 'rune', runeId: r.runeId, count: Math.min(9, r.count) } : null;
    case 'gear': {
      const item = sanitizeEquipmentState({}, [r.item], {}).gearInventory[0];
      return item ? { kind: 'gear', item } : null;
    }
    default: return null;
  }
}

/** Two of the same experience in the same moment are one message. */
export function addEarning(list: Earning[], e: Earning): void {
  const last = list.findIndex((x) => x.kind === 'xp' && e.kind === 'xp' && x.label === e.label);
  const same = list[last];
  if (same?.kind === 'xp' && e.kind === 'xp') list[last] = { ...same, amount: same.amount + e.amount };
  else list.push(e);
}
