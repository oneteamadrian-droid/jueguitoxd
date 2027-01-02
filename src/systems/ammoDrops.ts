/**
 * Ammunition left behind by enemies and crates, and what a soldier of the truce throws. Every roll uses
 * `world.rngs.loot`, and only calibres that somebody carries are dropped, so a squad with energy weapons consumes no
 * extra rolls.
 */
import type { EnemyEntity, HazardEntity, PlayerEntity, Vec2, WeaponId } from '../core/types';
import type { World } from '../core/World';
import { AMMO_RULES, AMMO_TABLE, getWeaponCalibre } from '../data/ammoTable';
import { getDifficultyModeDef } from '../data/difficultyModes';
import { getWeaponImpact, type AmmoKind } from '../data/weaponImpactTable';
import { createPickup } from '../entities/Pickup';
import { getPlayerAmmo } from './ammo';
import { getDescentAmmoMult } from './descentState';

/** The one who struck first, then the rest of the living squad. */
function listLivingFromKiller(world: World): PlayerEntity[] {
  const killer = world.player;
  return [killer, ...world.players.filter((p) => p !== killer)].filter((p) => p.hp > 0);
}

function listCarriedCalibres(player: PlayerEntity): AmmoKind[] {
  const out: AmmoKind[] = [];
  for (const id of player.unlockedWeapons) {
    const calibre = getWeaponCalibre(id);
    if (calibre && !out.includes(calibre)) out.push(calibre);
  }
  return out;
}

function pickCarriedCalibre(world: World, squad: readonly PlayerEntity[]): AmmoKind | null {
  for (const player of squad) {
    const calibres = listCarriedCalibres(player);
    if (calibres.length > 0) return calibres.length > 1 ? world.rngs.loot.pick(calibres) : calibres[0];
  }
  return null;
}

/** Calibre of the first carried weapon with less than one magazine left, counting its reserve. */
function findStarvedCalibre(world: World, player: PlayerEntity): AmmoKind | null {
  const ammo = getPlayerAmmo(world, player);
  const isStarved = (id: WeaponId): boolean => {
    const calibre = getWeaponCalibre(id);
    return calibre !== null && (ammo.rounds[id] ?? 0) + ammo.reserve[calibre] < getWeaponImpact(id).magSize;
  };
  const starved = player.unlockedWeapons.find(isStarved);
  return starved ? getWeaponCalibre(starved) : null;
}

/** Uses up one guaranteed drop of the first player who needs it and has not had one lately. */
function claimPityCalibre(world: World, squad: readonly PlayerEntity[]): AmmoKind | null {
  for (const player of squad) {
    const ammo = getPlayerAmmo(world, player);
    if (ammo.pityCooldownSec > 0) continue;
    const calibre = findStarvedCalibre(world, player);
    if (!calibre) continue;
    ammo.pityCooldownSec = AMMO_RULES.pityCooldownSec;
    return calibre;
  }
  return null;
}

function spawnAmmoPickup(world: World, calibre: AmmoKind, x: number, y: number, amount: number): void {
  const angle = world.rngs.loot.range(0, Math.PI * 2);
  world.pickups.push(
    createPickup(world.allocId(), AMMO_TABLE[calibre].pickupKind, x, y, Math.cos(angle) * 100, Math.sin(angle) * 100, amount),
  );
}

export function dropEnemyAmmo(world: World, enemy: EnemyEntity): void {
  const squad = listLivingFromKiller(world);
  const diff = getDifficultyModeDef(world.difficultyMode);
  // Down the shaft each floor gives less back, and in the end nothing, not even to whoever has none left.
  const left = getDescentAmmoMult(world);
  if (left === 0) return;
  let calibre = claimPityCalibre(world, squad);
  if (!calibre) {
    if (!squad.some((p) => listCarriedCalibres(p).length > 0)) return;
    const baseChance = enemy.isBoss || enemy.isElite ? AMMO_RULES.eliteDropChance : AMMO_RULES.enemyDropChance;
    const chance = Math.min(1, baseChance * diff.ammoDropChanceMult) * left;
    if (!world.rngs.loot.chance(chance)) return;
    calibre = pickCarriedCalibre(world, squad);
  }
  if (calibre) {
    const amount = Math.max(1, Math.round(AMMO_TABLE[calibre].enemyDrop * diff.ammoDropAmountMult));
    spawnAmmoPickup(world, calibre, enemy.x, enemy.y, amount);
  }
}

export function dropCrateAmmo(world: World, crate: HazardEntity): void {
  const squad = listLivingFromKiller(world);
  if (!squad.some((p) => listCarriedCalibres(p).length > 0)) return;
  if (!world.rngs.loot.chance(AMMO_RULES.crateDropChance)) return;
  const calibre = pickCarriedCalibre(world, squad);
  if (calibre) spawnAmmoPickup(world, calibre, crate.x, crate.y, AMMO_TABLE[calibre].crateDrop);
}

const TOSSED_MANA = 25;

/** Somebody throws `player` what they need most. It rolls nothing and does not use up their guaranteed drop. */
export function tossAmmo(world: World, from: Vec2, player: PlayerEntity, speed: number): void {
  const calibre = findStarvedCalibre(world, player) ?? listCarriedCalibres(player)[0];
  const kind = calibre ? AMMO_TABLE[calibre].pickupKind : 'mana';
  const amount = calibre ? AMMO_TABLE[calibre].crateDrop : TOSSED_MANA;
  const angle = Math.atan2(player.y - from.y, player.x - from.x);
  world.pickups.push(createPickup(world.allocId(), kind, from.x, from.y, Math.cos(angle) * speed, Math.sin(angle) * speed, amount));
}
