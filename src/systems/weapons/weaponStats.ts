import {
  capCoreWeaponDamage,
  capExoticDamageMult,
  computeDiminishingForgeMultiplier,
  PROC_AND_CADENCE_CAPS,
} from '../../core/combat/combatCaps';
import type { PlayerEntity, WeaponId } from '../../core/types';
import type { World } from '../../core/World';
import { computeActiveTagSynergies, countRelicTags } from '../../data/relics';
import { WEAPON_META_MAP, WEAPON_RARITY_META, type WeaponMeta } from '../../data/weapons';
import type { InputSnapshot } from '../../engine/InputManager';

export interface WeaponFireContext {
  world: World;
  player: PlayerEntity;
  meta: WeaponMeta;
  snap: InputSnapshot;
  dirX: number;
  dirY: number;
  muzzleX: number;
  muzzleY: number;
  bounces: number;
  pierce: number;
}

export type WeaponFireHandler = (ctx: WeaponFireContext) => void;

type CoreDamageStatKey =
  | 'flickDamage'
  | 'shotgunDamage'
  | 'sniperDamage'
  | 'plasmaDamage'
  | 'rocketDamage'
  | 'stingerDamage';

type CoreCooldownStatKey =
  | 'flickCooldown'
  | 'shotgunCooldown'
  | 'sniperCooldown'
  | 'plasmaCooldown'
  | 'rocketCooldown'
  | 'stingerCooldown';

const CORE_DAMAGE_STAT_KEYS: Readonly<Partial<Record<WeaponId, CoreDamageStatKey>>> = {
  flick: 'flickDamage',
  shotgun: 'shotgunDamage',
  sniper: 'sniperDamage',
  plasma: 'plasmaDamage',
  rocket: 'rocketDamage',
  stinger: 'stingerDamage',
};

const CORE_COOLDOWN_STAT_KEYS: Readonly<Partial<Record<WeaponId, CoreCooldownStatKey>>> = {
  flick: 'flickCooldown',
  shotgun: 'shotgunCooldown',
  sniper: 'sniperCooldown',
  plasma: 'plasmaCooldown',
  rocket: 'rocketCooldown',
  stinger: 'stingerCooldown',
};

type CooldownCarrier = Pick<PlayerEntity, 'weaponCooldowns'>;

/** Returns remaining cooldown (seconds, >= 0) for a given weapon on the player. */
export function getWeaponCooldown(player: CooldownCarrier, id: WeaponId): number {
  const value = player.weaponCooldowns[id];
  return value !== undefined && value > 0 ? value : 0;
}

/** Sets remaining cooldown (seconds) for a weapon; deletes the entry when <= 0 to keep the map sparse. */
export function setWeaponCooldown(player: CooldownCarrier, id: WeaponId, sec: number): void {
  if (Number.isFinite(sec) && sec > 0) {
    player.weaponCooldowns[id] = sec;
  } else {
    delete player.weaponCooldowns[id];
  }
}

/** Caps an active cooldown to at most `maxSec` (e.g., on Perfect Parry chain reset). */
export function capWeaponCooldown(player: CooldownCarrier, id: WeaponId, maxSec: number): void {
  const current = getWeaponCooldown(player, id);
  if (current > maxSec) {
    setWeaponCooldown(player, id, maxSec);
  }
}

/** Clears all weapon cooldown entries on the player. */
export function resetWeaponCooldowns(player: CooldownCarrier): void {
  const keys = Object.keys(player.weaponCooldowns) as WeaponId[];
  for (let i = 0; i < keys.length; i++) {
    delete player.weaponCooldowns[keys[i]];
  }
}

/** Advances all active weapon cooldown timers by `dt` seconds, pruning expired entries. */
export function tickWeaponCooldowns(player: CooldownCarrier, dt: number): void {
  if (dt <= 0) return;
  const map = player.weaponCooldowns;
  const keys = Object.keys(map) as WeaponId[];
  for (let i = 0; i < keys.length; i++) {
    const id = keys[i];
    const rem = (map[id] ?? 0) - dt;
    if (rem > 0) {
      map[id] = rem;
    } else {
      delete map[id];
    }
  }
}

/**
 * Deterministic resonance multiplier between equipped weapon tags and acquired RelicSystem tags/synergies.
 * Returns 1.0 with zero matching relics so baseline calculations remain exact.
 */
export function computeWeaponTagResonanceBonus(player: PlayerEntity, weaponId: WeaponId): number {
  const meta = WEAPON_META_MAP[weaponId];
  const counts = countRelicTags(player.relics);
  const tagHits = Math.min(6, counts[meta.tags[0]] ?? 0) + Math.min(6, counts[meta.tags[1]] ?? 0);
  if (tagHits <= 0) return 1.0;

  let synBonus = 0;
  const activeSynergies = computeActiveTagSynergies(player.relics);
  for (let i = 0; i < activeSynergies.length; i++) {
    const req = activeSynergies[i].requiredTags;
    if (req.includes(meta.tags[0]) || req.includes(meta.tags[1])) {
      synBonus = 0.08;
      break;
    }
  }
  return +(1 + Math.min(0.45, tagHits * 0.04) + synBonus).toFixed(4);
}

/** Computes effective base weapon damage before per-shot relic/commitment multipliers. `heat` is what the furnace left in it. */
export function getEffectiveWeaponBaseDamage(player: PlayerEntity, weaponId: WeaponId, heat = 1): number {
  const meta = WEAPON_META_MAP[weaponId];
  const resonance = computeWeaponTagResonanceBonus(player, weaponId);
  const coreKey = CORE_DAMAGE_STAT_KEYS[weaponId];
  let base: number;
  if (coreKey) {
    base = capCoreWeaponDamage(player.stats[coreKey], meta.damage);
  } else {
    const lvl = player.weaponLevels[weaponId] ?? 0;
    const forgeMult = computeDiminishingForgeMultiplier(lvl, 0.22 * WEAPON_RARITY_META[meta.rarity].forgeMult);
    base = meta.damage * forgeMult * capExoticDamageMult(player.stats.exoticDamageMult ?? 1);
  }
  return Math.max(1, Math.round(base * resonance * heat));
}

/** Computes effective base fire cooldown (seconds) for any core or exotic/melee weapon. */
export function getEffectiveWeaponBaseCooldown(
  player: Pick<PlayerEntity, 'stats' | 'weaponLevels'>,
  weaponId: WeaponId,
): number {
  const coreKey = CORE_COOLDOWN_STAT_KEYS[weaponId];
  if (coreKey) {
    return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, player.stats[coreKey]);
  }
  const meta = WEAPON_META_MAP[weaponId];
  const lvl = player.weaponLevels[weaponId] ?? 0;
  const effectiveLvl = lvl <= 3 ? lvl : 3 + (lvl - 3) * 0.45;
  const forgeCd = Math.pow(0.92, Math.min(6, effectiveLvl));
  const mult = player.stats.exoticCooldownMult ?? 1;
  return Math.max(PROC_AND_CADENCE_CAPS.minFireCooldownSec, +(meta.cooldown * forgeCd * mult).toFixed(3));
}
