import { capCoreWeaponDamage } from '../../core/combat/combatCaps';
import { WEAPON_META_MAP } from '../../core/config';
import type { EnemyEntity, HazardEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { STINGER_WEAPON_BALANCE } from '../../data/balance';
import { FEEL } from '../../data/feel';
import { RELIC_MAP } from '../../data/relics';
import { computeWeaponTagResonanceBonus } from '../../data/weapons';
import type { InputSnapshot } from '../../engine/InputManager';
import {
  canSpawnRelicProjectile, getEffectiveFireCooldown, getExtraBouncesFromRelics,
  getExtraPierceFromRelics, getRelicCount,
} from '../RelicSystem';
import { decoratePlayerProjectile, prepareShotWithRelics, type ShotRelicPlan } from '../relicCombatHooks';
import { commitRangedShotAfterFire, evaluateRangedShotCommitment, type CommittedShotModifiers } from './combatCommitmentAndParry';
import { raycastRoomSolids } from './weaponBallistics';
import { fireExoticWeapon } from './weaponExoticMechanics';

function applyShotSquash(player: PlayerEntity, weapon: keyof typeof FEEL.squash.playerShot): void {
  const s = FEEL.squash.playerShot[weapon];
  player.squashX = s.x;
  player.squashY = s.y;
  player.scaleX = s.x;
  player.scaleY = s.y;
  player.recoilKick = s.recoil;
}

function tryBeginShot(
  world: World,
  player: PlayerEntity,
  baseManaCost: number,
): (ShotRelicPlan & { commit: CommittedShotModifiers }) | null {
  const commit = evaluateRangedShotCommitment(world, player, player.activeWeapon, baseManaCost);
  const plan = prepareShotWithRelics(world, player, commit.manaCost);
  if (plan.manaCost > 0 && !world.spendMana(plan.manaCost)) {
    player.relicShots = Math.max(0, player.relicShots - 1);
    return null;
  }
  plan.damageMult *= commit.damageMult * computeWeaponTagResonanceBonus(player, player.activeWeapon);
  return { ...plan, commit };
}

function applySniperSynergies(world: World, player: PlayerEntity, target: EnemyEntity): void {
  if (player.synergies.cryoRounds || getRelicCount(player, 'brittle_frost') > 0) {
    target.freezeTimer = Math.max(target.freezeTimer, 3.0);
  }
  if (player.synergies.venomRounds) target.poisonTimer = Math.max(target.poisonTimer, 4.0);
  if (player.synergies.chainLightning) {
    if (target.freezeTimer > 0) {
      target.freezeTimer = 0;
      world.triggerElementalReaction(target, 'thermal_shock');
    } else if (target.poisonTimer > 0) {
      target.poisonTimer = 0;
      world.triggerElementalReaction(target, 'acid_burst');
    }
  }
}

function fireFlickWeapon(world: World, player: PlayerEntity, dirX: number, dirY: number, muzzleX: number, muzzleY: number, bounces: number, pierce: number): void {
  const meta = WEAPON_META_MAP.flick;
  const plan = tryBeginShot(world, player, meta.manaCost);
  if (!plan) return;

  const shotAng = plan.commit.aimAngle;
  const sdx = Math.cos(shotAng);
  const sdy = Math.sin(shotAng);
  const damage = Math.round(capCoreWeaponDamage(player.stats.flickDamage, meta.damage) * plan.damageMult);
  const radius = 5.5 * plan.radiusMult;
  const spawnOne = (ox: number, oy: number, isBonusParallel: boolean): void => {
    const p = world.spawnProjectile({
      owner: 'player', kind: 'bolt', x: muzzleX + ox, y: muzzleY + oy,
      vx: sdx * player.stats.flickSpeed, vy: sdy * player.stats.flickSpeed,
      radius: isBonusParallel ? radius * 0.88 : radius,
      damage: isBonusParallel ? Math.max(8, Math.round(damage * 0.72)) : damage,
      shotManaCost: plan.manaCost, manaRefund: 0, maxLife: 1.15, pierceLeft: pierce, bouncesLeft: bounces,
      chainLeft: player.synergies.chainLightning ? 2 : 0, color: plan.overcharged ? '#fbbf24' : '#38bdf8',
    });
    decoratePlayerProjectile(player, p, plan.overcharged);
  };

  spawnOne(0, 0, false);
  if (plan.extraParallel && canSpawnRelicProjectile(world)) {
    const off = RELIC_MAP.room_echo.params.parallelOffset;
    spawnOne(-sdy * off, sdx * off, true);
  }

  world.shotsFired += 1;
  player.flickCooldownTimer = getEffectiveFireCooldown(player, player.stats.flickCooldown);
  commitRangedShotAfterFire(player, 'flick', player.flickCooldownTimer);
  applyShotSquash(player, 'flick');
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, plan.overcharged ? '#fbbf24' : '#38bdf8', plan.overcharged ? 28 : 20, 0.075);
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, plan.overcharged ? '#fde047' : '#bae6fd', 5, 195);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'flick' });
}

function fireShotgunWeapon(world: World, player: PlayerEntity, dirX: number, dirY: number, muzzleX: number, muzzleY: number, bounces: number, pierce: number): void {
  const meta = WEAPON_META_MAP.shotgun;
  const plan = tryBeginShot(world, player, meta.manaCost);
  if (!plan) return;

  const pellets = Math.max(3, player.stats.shotgunPellets + (plan.extraParallel ? 1 : 0));
  const spread = 0.34 + Math.max(0, pellets - 5) * 0.03;
  const dmg = Math.round(capCoreWeaponDamage(player.stats.shotgunDamage, meta.damage) * plan.damageMult);
  const rad = 4.5 * plan.radiusMult;
  for (let p = 0; p < pellets; p++) {
    const offset = (p / (pellets - 1) - 0.5) * spread;
    const ang = player.aimAngle + offset;
    const speed = 880 + (p % 2 === 0 ? 55 : -35);
    const proj = world.spawnProjectile({
      owner: 'player', kind: 'pellet', x: muzzleX, y: muzzleY,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, radius: rad, damage: dmg,
      shotManaCost: plan.manaCost, manaRefund: 0, maxLife: 0.55 + bounces * 0.22,
      pierceLeft: pierce, bouncesLeft: bounces, chainLeft: player.synergies.chainLightning ? 1 : 0,
      color: plan.overcharged ? '#fbbf24' : '#fb923c',
    });
    decoratePlayerProjectile(player, proj, plan.overcharged && p === Math.floor(pellets / 2));
  }
  world.shotsFired += 1;
  player.shotgunCooldownTimer = getEffectiveFireCooldown(player, player.stats.shotgunCooldown);
  commitRangedShotAfterFire(player, 'shotgun', player.shotgunCooldownTimer);
  applyShotSquash(player, 'shotgun');
  player.vx -= dirX * FEEL.knockback.shotgunRecoil * plan.commit.recoilMult;
  player.vy -= dirY * FEEL.knockback.shotgunRecoil * plan.commit.recoilMult;
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, plan.overcharged ? '#fbbf24' : '#fb923c', 34, 0.1);
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#fdba74', 12, 260, 0.55);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'shotgun' });
}

function firePlasmaWeapon(
  world: World,
  player: PlayerEntity,
  dirX: number,
  dirY: number,
  muzzleX: number,
  muzzleY: number,
  bounces: number,
  pierce: number,
): void {
  const meta = WEAPON_META_MAP.plasma;
  const plan = tryBeginShot(world, player, meta.manaCost);
  if (!plan) return;

  const dmg = Math.round(capCoreWeaponDamage(player.stats.plasmaDamage, meta.damage) * plan.damageMult);
  const rad = 7.5 * plan.radiusMult;
  const spawnOrb = (ox: number, oy: number, isBonus: boolean): void => {
    const proj = world.spawnProjectile({
      owner: 'player', kind: 'plasma', x: muzzleX + ox, y: muzzleY + oy,
      vx: dirX * 760, vy: dirY * 760, radius: isBonus ? rad * 0.82 : rad,
      damage: isBonus ? Math.max(10, Math.round(dmg * 0.72)) : dmg,
      shotManaCost: plan.manaCost, manaRefund: 0, maxLife: 1.35,
      pierceLeft: pierce, bouncesLeft: bounces,
      chainLeft: player.stats.plasmaChains + (player.synergies.chainLightning ? 1 : 0),
      color: plan.overcharged ? '#fbbf24' : '#c084fc',
    });
    decoratePlayerProjectile(player, proj, plan.overcharged);
  };

  spawnOrb(0, 0, false);
  if (plan.extraParallel && canSpawnRelicProjectile(world)) {
    const off = RELIC_MAP.room_echo.params.parallelOffset;
    spawnOrb(-dirY * off, dirX * off, true);
  }

  world.shotsFired += 1;
  player.plasmaCooldownTimer = getEffectiveFireCooldown(player, player.stats.plasmaCooldown);
  commitRangedShotAfterFire(player, 'plasma', player.plasmaCooldownTimer);
  applyShotSquash(player, 'plasma');
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, plan.overcharged ? '#fbbf24' : '#c084fc', 26, 0.09);
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#d8b4fe', 8, 225);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'plasma' });
}

function fireSniperWeapon(
  world: World,
  player: PlayerEntity,
  snap: InputSnapshot,
  dirX: number,
  dirY: number,
  muzzleX: number,
  muzzleY: number,
  pierce: number,
): void {
  const meta = WEAPON_META_MAP.sniper;
  const plan = tryBeginShot(world, player, meta.manaCost);
  if (!plan) return;

  const shotDmg = Math.round(capCoreWeaponDamage(player.stats.sniperDamage, meta.damage) * plan.damageMult);
  const maxRange = 1400;
  const wallDist = raycastRoomSolids(
    muzzleX,
    muzzleY,
    dirX,
    dirY,
    maxRange,
    world.room.wallBlocks,
    world.room.obstacles,
    world.room.width,
    world.room.height,
  );

  let endX = muzzleX + dirX * wallDist;
  let endY = muzzleY + dirY * wallDist;
  let hitEnemyCount = 0;
  let hitAnything = false;

  let directEnemy: EnemyEntity | null = null;
  let directHazard: HazardEntity | null = null;
  const useMouseDirect = snap.pointer.inside && !snap.virtualAimActive;

  if (useMouseDirect) {
    const cursorDist = Math.hypot(snap.pointer.worldX - muzzleX, snap.pointer.worldY - muzzleY);
    if (cursorDist <= wallDist + 24) {
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.dying) continue;
        if (Math.hypot(e.x - snap.pointer.worldX, e.y - snap.pointer.worldY) <= e.radius + 14) {
          directEnemy = e;
          break;
        }
      }
      if (!directEnemy) {
        for (let i = 0; i < world.hazards.length; i++) {
          const h = world.hazards[i];
          if (h.detonated) continue;
          if (Math.hypot(h.x - snap.pointer.worldX, h.y - snap.pointer.worldY) <= h.radius + 14) {
            directHazard = h;
            break;
          }
        }
      }
    }
  }

  if (directEnemy) {
    endX = directEnemy.x;
    endY = directEnemy.y;
    hitAnything = true;
    hitEnemyCount = 1;
    const shieldBonus = directEnemy.shield > 0 ? player.stats.sniperShieldBreak : 1;
    applySniperSynergies(world, player, directEnemy);
    world.damageEnemy(
      directEnemy,
      Math.round(shotDmg * shieldBonus),
      dirX * FEEL.knockback.sniper,
      dirY * FEEL.knockback.sniper,
      true,
    );
    world.spawnDirectionalParticles(directEnemy.x, directEnemy.y, dirX, dirY, '#fde047', 16, 300);
  } else if (directHazard) {
    endX = directHazard.x;
    endY = directHazard.y;
    hitAnything = true;
    world.damageHazard(directHazard, shotDmg);
  } else {
    const hitEnemies: Array<{ enemy: EnemyEntity; t: number }> = [];
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      const toEx = e.x - muzzleX;
      const toEy = e.y - muzzleY;
      const proj = toEx * dirX + toEy * dirY;
      if (proj < 0 || proj > wallDist) continue;
      const perpSq = toEx * toEx + toEy * toEy - proj * proj;
      const hitR = e.radius + 7;
      if (perpSq <= hitR * hitR) {
        hitEnemies.push({ enemy: e, t: proj });
      }
    }
    hitEnemies.sort((a, b) => a.t - b.t);

    const maxTargets = 1 + Math.min(3, pierce);
    const pierceStacks = getRelicCount(player, 'piercing_core');
    for (let k = 0; k < Math.min(maxTargets, hitEnemies.length); k++) {
      const target = hitEnemies[k].enemy;
      hitAnything = true;
      hitEnemyCount += 1;
      endX = target.x;
      endY = target.y;
      const shieldBonus = target.shield > 0 ? player.stats.sniperShieldBreak : 1;
      const pierceScale = Math.pow(1 + pierceStacks * RELIC_MAP.piercing_core.params.damageGainPerPierce, k);
      applySniperSynergies(world, player, target);
      world.damageEnemy(
        target,
        Math.round(shotDmg * shieldBonus * pierceScale),
        dirX * FEEL.knockback.sniper,
        dirY * FEEL.knockback.sniper,
        true,
      );
      world.spawnDirectionalParticles(target.x, target.y, dirX, dirY, '#fde047', 14, 280);
    }

    for (let i = 0; i < world.hazards.length; i++) {
      const h = world.hazards[i];
      if (h.detonated) continue;
      const toHx = h.x - muzzleX;
      const toHy = h.y - muzzleY;
      const proj = toHx * dirX + toHy * dirY;
      if (proj < 0 || proj > wallDist) continue;
      const perpSq = toHx * toHx + toHy * toHy - proj * proj;
      if (perpSq <= (h.radius + 6) * (h.radius + 6)) {
        hitAnything = true;
        world.damageHazard(h, shotDmg);
      }
    }
  }

  if (plan.overcharged && hitEnemyCount > 0) {
    world.detonateExplosion(endX, endY, RELIC_MAP.overload_battery.params.blastRadius, Math.round(shotDmg * 0.36), 0, 'explosive', false);
  }

  world.shotsFired += 1;
  if (hitAnything) world.shotsHit += 1;
  player.sniperCooldownTimer = getEffectiveFireCooldown(player, player.stats.sniperCooldown);
  commitRangedShotAfterFire(player, 'sniper', player.sniperCooldownTimer);
  applyShotSquash(player, 'sniper');
  player.vx -= dirX * FEEL.knockback.sniperRecoil * plan.commit.recoilMult;
  player.vy -= dirY * FEEL.knockback.sniperRecoil * plan.commit.recoilMult;

  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#fbbf24', 36, 0.11);
  world.spawnBeamFlash(muzzleX, muzzleY, endX, endY, '#fbbf24', plan.overcharged ? 9.5 : 6.5, 0.2);
  world.spawnParticles(endX, endY, '#fef08a', 12, 230, [2, 4.4]);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'sniper' });
}

function fireRocketWeapon(
  world: World,
  player: PlayerEntity,
  dirX: number,
  dirY: number,
  muzzleX: number,
  muzzleY: number,
): void {
  const meta = WEAPON_META_MAP.rocket;
  const plan = tryBeginShot(world, player, meta.manaCost);
  if (!plan) return;

  const spawnRocket = (ox: number, oy: number, isBonus: boolean): void => {
    const proj = world.spawnProjectile({
      owner: 'player',
      kind: 'rocket',
      x: muzzleX + ox,
      y: muzzleY + oy,
      vx: dirX * 455,
      vy: dirY * 455,
      radius: (isBonus ? 7.2 : 8.5) * plan.radiusMult,
      damage: Math.round(capCoreWeaponDamage(player.stats.rocketDamage, meta.damage) * plan.damageMult * (isBonus ? 0.72 : 1)),
      shotManaCost: plan.manaCost, manaRefund: 0,
      splashRadius: player.stats.rocketSplashRadius * (plan.overcharged ? 1.25 : 1),
      selfDamage: player.stats.rocketSelfDamage,
      maxLife: 2.3,
      pierceLeft: 0,
      bouncesLeft: 0,
      color: '#f43f5e',
    });
    decoratePlayerProjectile(player, proj, plan.overcharged);
  };

  spawnRocket(0, 0, false);
  if (plan.extraParallel && canSpawnRelicProjectile(world)) {
    const off = RELIC_MAP.room_echo.params.parallelOffset;
    spawnRocket(-dirY * off, dirX * off, true);
  }

  world.shotsFired += 1;
  player.rocketCooldownTimer = getEffectiveFireCooldown(player, player.stats.rocketCooldown);
  commitRangedShotAfterFire(player, 'rocket', player.rocketCooldownTimer);
  applyShotSquash(player, 'rocket');
  player.vx -= dirX * FEEL.knockback.rocketRecoil * plan.commit.recoilMult;
  player.vy -= dirY * FEEL.knockback.rocketRecoil * plan.commit.recoilMult;
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#f43f5e', 30, 0.1);
  world.spawnDirectionalParticles(muzzleX, muzzleY, -dirX, -dirY, '#fdba74', 10, 195);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'rocket' });
}

function fireStingerWeapon(
  world: World,
  player: PlayerEntity,
  dirX: number,
  dirY: number,
  muzzleX: number,
  muzzleY: number,
  bounces: number,
  pierce: number,
): void {
  const meta = WEAPON_META_MAP.stinger;
  const plan = tryBeginShot(world, player, meta.manaCost);
  if (!plan) return;

  const shotAng = plan.commit.aimAngle;
  const sdx = Math.cos(shotAng);
  const sdy = Math.sin(shotAng);
  const damage = Math.round(capCoreWeaponDamage(player.stats.stingerDamage, meta.damage) * plan.damageMult);
  const rad = 5.2 * plan.radiusMult;
  const stingerSpeed = STINGER_WEAPON_BALANCE.projectileSpeed;
  const spawnNeedle = (ox: number, oy: number, isBonus: boolean): void => {
    const p = world.spawnProjectile({
      owner: 'player', kind: 'stinger', x: muzzleX + ox, y: muzzleY + oy,
      vx: sdx * stingerSpeed, vy: sdy * stingerSpeed, radius: isBonus ? rad * 0.88 : rad,
      damage: isBonus ? Math.max(8, Math.round(damage * 0.72)) : damage,
      shotManaCost: plan.manaCost, manaRefund: 0, maxLife: 1.05,
      pierceLeft: pierce, bouncesLeft: bounces, chainLeft: player.synergies.chainLightning ? 1 : 0,
      color: plan.overcharged ? '#fbbf24' : '#e879f9',
    });
    decoratePlayerProjectile(player, p, plan.overcharged);
  };

  spawnNeedle(0, 0, false);
  if (plan.extraParallel && canSpawnRelicProjectile(world)) {
    const off = RELIC_MAP.room_echo.params.parallelOffset;
    spawnNeedle(-sdy * off, sdx * off, true);
  }

  world.shotsFired += 1;
  player.stingerCooldownTimer = getEffectiveFireCooldown(player, player.stats.stingerCooldown);
  commitRangedShotAfterFire(player, 'stinger', player.stingerCooldownTimer);
  applyShotSquash(player, 'stinger');
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, plan.overcharged ? '#fbbf24' : '#e879f9', 22, 0.07);
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#f5d0fe', 6, 210);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'stinger' });
}

/**
 * Dispatches primary weapon firing patterns and mana consumption for the active weapon.
 */
export function handlePrimaryWeaponFire(world: World, snap: InputSnapshot): void {
  const player = world.player;
  const dirX = Math.cos(player.aimAngle);
  const dirY = Math.sin(player.aimAngle);
  const muzzleX = player.x + dirX * (player.radius + 9);
  const muzzleY = player.y + dirY * (player.radius + 9);
  const bounces = player.synergies.ricochet + getExtraBouncesFromRelics(player);
  const pierce = player.stats.pierceCount + getExtraPierceFromRelics(player);

  if (player.activeWeapon === 'flick' && player.flickCooldownTimer <= 0) {
    fireFlickWeapon(world, player, dirX, dirY, muzzleX, muzzleY, bounces, pierce);
  } else if (player.activeWeapon === 'shotgun' && player.shotgunCooldownTimer <= 0) {
    fireShotgunWeapon(world, player, dirX, dirY, muzzleX, muzzleY, bounces, pierce);
  } else if (player.activeWeapon === 'plasma' && player.plasmaCooldownTimer <= 0) {
    firePlasmaWeapon(world, player, dirX, dirY, muzzleX, muzzleY, bounces, pierce);
  } else if (player.activeWeapon === 'sniper' && player.sniperCooldownTimer <= 0) {
    fireSniperWeapon(world, player, snap, dirX, dirY, muzzleX, muzzleY, pierce);
  } else if (player.activeWeapon === 'rocket' && player.rocketCooldownTimer <= 0) {
    fireRocketWeapon(world, player, dirX, dirY, muzzleX, muzzleY);
  } else if (player.activeWeapon === 'stinger' && player.stingerCooldownTimer <= 0) {
    fireStingerWeapon(world, player, dirX, dirY, muzzleX, muzzleY, bounces, pierce);
  } else if (
    !['flick', 'shotgun', 'plasma', 'sniper', 'rocket', 'stinger'].includes(player.activeWeapon) &&
    player.weaponCooldownTimer <= 0
  ) {
    fireExoticWeapon(world, player, snap, dirX, dirY, muzzleX, muzzleY, bounces, pierce);
  }
}
