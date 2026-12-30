/**
 * What the parts on a weapon change: barrel end, under the barrel, magazine. Each one gives something and takes
 * something, and all of them are on the body of the weapon in the picture. Without parts every weapon keeps its
 * approved numbers. Headless and deterministic; it runs on whoever owns the simulation.
 */
import { getHeroKit } from '../../core/heroKit';
import type { EnemyEntity, PlayerEntity, WeaponId } from '../../core/types';
import type { World } from '../../core/World';
import type { HeroKit } from '../../data/heroKit';
import { getWeaponImpact } from '../../data/weaponImpactTable';

export const MOUNT_RULES = {
  bayonet: { meleeDamageMult: 1.35, meleeRangeMult: 1.2, shotLifeMult: 0.85, roundsPerKill: 2 },
  quiet: { restSec: 1.2, firstShotMult: 1.5, cooldownMult: 1.1 },
  brake: { damageMult: 0.92, heatMult: 0.65, recoilMult: 0.4 },
  bipod: { stillSec: 0.5, stillDamageMult: 1.25, movingDamageMult: 0.92, stillSpeed: 24 },
  grip: { reloadMult: 1.1 },
  lamp: { rangePx: 220, markSec: 2.5, heatMult: 1.2 },
  drum: { magazineMult: 1.6, reloadMult: 1.3, heatMult: 0.75 },
  short: { magazineMult: 0.67, reloadMult: 0.6 },
  taped: { fastMult: 0.5, slowMult: 1.15 },
} as const;

/** Blades and staves have no barrel: parts do nothing on them. */
export function acceptsMounts(weaponId: WeaponId): boolean {
  return getWeaponImpact(weaponId).family !== 'melee';
}

function mountsOf(player: PlayerEntity): HeroKit {
  return getHeroKit(player.appearance);
}

function hasMount(player: PlayerEntity, slot: 'muzzle' | 'under' | 'magazine', part: string): boolean {
  return acceptsMounts(player.activeWeapon) && mountsOf(player)[slot] === part;
}

export function getMagazineSize(player: PlayerEntity, weaponId: WeaponId): number {
  const { family, magSize } = getWeaponImpact(weaponId);
  if (family !== 'ballistic') return magSize;
  const { magazine } = mountsOf(player);
  if (magazine === 'drum') return Math.ceil(magSize * MOUNT_RULES.drum.magazineMult);
  if (magazine === 'short') return Math.max(1, Math.round(magSize * MOUNT_RULES.short.magazineMult));
  return magSize;
}

/** Most rounds any magazine of this weapon can hold, to check a saved run. */
export function getLargestMagazine(weaponId: WeaponId): number {
  return Math.ceil(getWeaponImpact(weaponId).magSize * MOUNT_RULES.drum.magazineMult);
}

/** Length of the reload that starts now. Taped magazines take turns between a fast one and a slow one. */
export function takeReloadSeconds(player: PlayerEntity): number {
  const base = getWeaponImpact(player.activeWeapon).reloadSec;
  if (!acceptsMounts(player.activeWeapon)) return base;
  const { magazine, under } = mountsOf(player);
  let mult = under === 'grip' ? MOUNT_RULES.grip.reloadMult : 1;
  if (magazine === 'drum') mult *= MOUNT_RULES.drum.reloadMult;
  else if (magazine === 'short') mult *= MOUNT_RULES.short.reloadMult;
  else if (magazine === 'taped') {
    mult *= player.tapedSpent ? MOUNT_RULES.taped.slowMult : MOUNT_RULES.taped.fastMult;
    player.tapedSpent = !player.tapedSpent;
  }
  return +(base * mult).toFixed(3);
}

export function tickMounts(player: PlayerEntity, dt: number): void {
  const still = Math.hypot(player.vx, player.vy) < MOUNT_RULES.bipod.stillSpeed && player.dashTimer <= 0;
  player.stillSec = still ? Math.min(9, (player.stillSec ?? 0) + dt) : 0;
}

/** The recoil of the weapon itself must not count as walking, so the last still moment lasts a little. */
export function isBipodPlanted(player: PlayerEntity): boolean {
  return hasMount(player, 'under', 'bipod') && (player.stillSec ?? 0) >= MOUNT_RULES.bipod.stillSec;
}

export function isQuietShotReady(player: PlayerEntity): boolean {
  return hasMount(player, 'muzzle', 'quiet') && (player.manaSpendPauseSec ?? 0) >= MOUNT_RULES.quiet.restSec;
}

/** Damage of the shot about to leave. The caps of the damage pipeline still apply afterwards. */
export function getMountDamageMult(player: PlayerEntity): number {
  if (!acceptsMounts(player.activeWeapon)) return 1;
  const { muzzle, under } = mountsOf(player);
  let mult = 1;
  if (muzzle === 'brake') mult *= MOUNT_RULES.brake.damageMult;
  else if (isQuietShotReady(player)) mult *= MOUNT_RULES.quiet.firstShotMult;
  if (under === 'bipod') mult *= isBipodPlanted(player) ? MOUNT_RULES.bipod.stillDamageMult : MOUNT_RULES.bipod.movingDamageMult;
  return mult;
}

export function getMountRecoilMult(player: PlayerEntity): number {
  return hasMount(player, 'muzzle', 'brake') || isBipodPlanted(player) ? MOUNT_RULES.brake.recoilMult : 1;
}

export interface MountFireStats {
  readonly shotLifeMult: number;
  readonly cooldownMult: number;
  readonly heatMult: number;
  readonly freesStep: boolean;
}

export function getMountFireStats(player: PlayerEntity): MountFireStats {
  if (!acceptsMounts(player.activeWeapon)) return { shotLifeMult: 1, cooldownMult: 1, heatMult: 1, freesStep: false };
  const { muzzle, under, magazine } = mountsOf(player);
  return {
    shotLifeMult: muzzle === 'bayonet' ? MOUNT_RULES.bayonet.shotLifeMult : 1,
    cooldownMult: muzzle === 'quiet' ? MOUNT_RULES.quiet.cooldownMult : 1,
    heatMult: (muzzle === 'brake' ? MOUNT_RULES.brake.heatMult : 1)
      * (under === 'lamp' ? MOUNT_RULES.lamp.heatMult : 1)
      * (magazine === 'drum' ? MOUNT_RULES.drum.heatMult : 1),
    freesStep: under === 'grip',
  };
}

export function hasBayonet(player: PlayerEntity): boolean {
  return hasMount(player, 'muzzle', 'bayonet');
}

/** The carbide lamp points at whoever is hurt close to it, for the whole squad. */
export function markLitTarget(world: World, enemy: EnemyEntity): void {
  const { player } = world;
  if (enemy.dying || !hasMount(player, 'under', 'lamp')) return;
  if (Math.hypot(enemy.x - player.x, enemy.y - player.y) > MOUNT_RULES.lamp.rangePx + enemy.radius) return;
  enemy.markTimer = Math.max(enemy.markTimer ?? 0, MOUNT_RULES.lamp.markSec);
}
