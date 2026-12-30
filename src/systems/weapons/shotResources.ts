/**
 * The single place where a ranged shot is paid for. Ballistic weapons spend one counted round per trigger pull
 * and no MP; energy weapons spend MP with their heat surcharge; the two blood weapons pay with life elsewhere.
 */
import type { PlayerEntity, WeaponId } from '../../core/types';
import type { World } from '../../core/World';
import { AMMO_RULES, AMMO_TABLE, getWeaponCalibre } from '../../data/ammoTable';
import { getActiveReloadState, getEmpoweredDamageMult, triggerActiveReloadPress } from '../activeReload';
import { getPlayerAmmo, spendRound } from '../ammo';
import { prepareShotWithRelics, type ShotRelicPlan } from '../relicCombatHooks';
import { getMountDamageMult, getMountRecoilMult } from './weaponMounts';
import { evaluateRangedShotCommitment, type CommittedShotModifiers } from './combatCommitmentAndParry';

/** Shorter than its own interval, so a held trigger never piles the notice up in the callout queue. */
const EMPTY_TEXT_LIFE_SEC = AMMO_RULES.emptyTextEverySec - 0.1;

export type CommittedShotPlan = ShotRelicPlan & { commit: CommittedShotModifiers };

/**
 * True when the weapon can fire as far as ammunition goes. Pulling the trigger on an empty magazine reloads
 * from the reserve; with nothing left it only clicks and says so. It never switches weapon.
 */
export function ensureRoundReady(world: World, player: PlayerEntity, weaponId: WeaponId): boolean {
  const calibre = getWeaponCalibre(weaponId);
  if (!calibre) return true;
  const ammo = getPlayerAmmo(world, player);
  if ((ammo.rounds[weaponId] ?? 0) > 0) return true;

  if (ammo.reserve[calibre] > 0) {
    if (!getActiveReloadState(world, player.slot, weaponId).active) triggerActiveReloadPress(world, player);
    return false;
  }
  if (ammo.dryClickSec <= 0) {
    ammo.dryClickSec = AMMO_RULES.dryClickEverySec;
    world.bus.emit('ammoDryFire', { slot: player.slot, x: player.x, y: player.y });
  }
  if (ammo.emptyTextSec <= 0) {
    ammo.emptyTextSec = AMMO_RULES.emptyTextEverySec;
    world.spawnFloatingText(player.x, player.y - 30, 'SIN MUNICIÓN', AMMO_TABLE[calibre].color, 'callout', 0.95, 0, EMPTY_TEXT_LIFE_SEC);
  }
  return false;
}

/** Evaluates commitment and relics, pays for the shot and returns its plan, or null when it cannot be fired. */
export function beginCommittedShot(
  world: World,
  player: PlayerEntity,
  weaponId: WeaponId,
  baseManaCost: number,
): CommittedShotPlan | null {
  if (!ensureRoundReady(world, player, weaponId)) return null;
  const commit = evaluateRangedShotCommitment(world, player, weaponId, baseManaCost);
  const plan = prepareShotWithRelics(world, player, commit.manaCost);

  if (getWeaponCalibre(weaponId)) {
    // Only a shot that is truly free spares the round: MP discounts mean nothing to a magazine.
    if (commit.manaCost > 0 && !plan.free) spendRound(world, player, weaponId);
    plan.manaCost = 0;
  } else if (plan.manaCost > 0 && !world.spendMana(plan.manaCost)) {
    player.relicShots = Math.max(0, player.relicShots - 1);
    return null;
  }
  plan.damageMult *= commit.damageMult * getEmpoweredDamageMult(world, player) * getMountDamageMult(player);
  commit.recoilMult *= getMountRecoilMult(player);
  return { ...plan, commit };
}
