import { PLAYER_ROCKET_HEX } from '../../data/visualPalette';
import { capCoreWeaponDamage, clampProjectileAmplifiedDamage } from '../../core/combat/combatCaps';
import type { EnemyEntity, HazardEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { STINGER_WEAPON_BALANCE } from '../../data/balance';
import { FEEL } from '../../data/feel';
import { getFurnaceWeaponMult } from '../furnace';
import { tryHitStoryRoomTargetWithSegment } from '../storyRoomSystem';
import { RELIC_MAP } from '../../data/relics';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import {
  canSpawnRelicProjectile,
  getEffectiveFireCooldown,
  getRelicCount,
} from '../RelicSystem';
import { decoratePlayerProjectile } from '../relicCombatHooks';
import { commitRangedShotAfterFire } from './combatCommitmentAndParry';
import { beginCommittedShot, type CommittedShotPlan } from './shotResources';
import { raycastRoomSolids } from './weaponBallistics';
import {
  computeWeaponTagResonanceBonus,
  setWeaponCooldown,
  type WeaponFireContext,
  type WeaponFireHandler,
} from './weaponStats';

export type CoreWeaponId = 'flick' | 'shotgun' | 'sniper' | 'plasma' | 'rocket' | 'stinger';

function applyShotSquash(player: PlayerEntity, weapon: CoreWeaponId): void {
  const s = getWeaponImpact(weapon);
  player.squashX = s.squashX;
  player.squashY = s.squashY;
  player.scaleX = s.squashX;
  player.scaleY = s.squashY;
  player.recoilKick = s.recoilKick;
}

function tryBeginCoreShot(
  world: World,
  player: PlayerEntity,
  weaponId: CoreWeaponId,
  baseManaCost: number,
): CommittedShotPlan | null {
  const plan = beginCommittedShot(world, player, weaponId, baseManaCost);
  if (plan) plan.damageMult *= computeWeaponTagResonanceBonus(player, weaponId) * getFurnaceWeaponMult(world);
  return plan;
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

function fireFlickWeapon({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, pierce }: WeaponFireContext): void {
  const plan = tryBeginCoreShot(world, player, 'flick', meta.manaCost);
  if (!plan) return;

  // Disciplined cool shot on Pulso Táctico fires a crisp high-velocity precision tracer
  const disciplinedCool = (player.triggerHeat ?? 0) < 0.18 && (player.manaSpendPauseSec ?? 0) >= 0.35;
  const shotAng = disciplinedCool ? player.aimAngle : plan.commit.aimAngle;
  const sdx = Math.cos(shotAng);
  const sdy = Math.sin(shotAng);
  const damage = Math.round(capCoreWeaponDamage(player.stats.flickDamage, meta.damage) * plan.damageMult);
  const speed = player.stats.flickSpeed * (disciplinedCool ? 1.25 : 1);
  const radius = (disciplinedCool ? 6.2 : 5.5) * plan.radiusMult;
  const spawnOne = (ox: number, oy: number, isBonusParallel: boolean): void => {
    const p = world.spawnProjectile({
      owner: 'player', kind: 'bolt', x: muzzleX + ox, y: muzzleY + oy,
      vx: sdx * speed, vy: sdy * speed,
      radius: isBonusParallel ? radius * 0.88 : radius,
      damage: isBonusParallel ? Math.max(8, Math.round(damage * 0.72)) : damage,
      shotManaCost: plan.manaCost, manaRefund: 0, maxLife: 1.15, pierceLeft: pierce + (disciplinedCool ? 1 : 0), bouncesLeft: bounces,
      chainLeft: player.synergies.chainLightning ? 2 : 0,
      color: plan.overcharged ? '#fbbf24' : disciplinedCool ? '#7dd3fc' : '#38bdf8',
    });
    decoratePlayerProjectile(player, p, plan.overcharged);
  };

  spawnOne(0, 0, false);
  if (plan.extraParallel && canSpawnRelicProjectile(world)) {
    const off = RELIC_MAP.room_echo.params.parallelOffset;
    spawnOne(-sdy * off, sdx * off, true);
  }

  world.shotsFired += 1;
  const cd = getEffectiveFireCooldown(player, player.stats.flickCooldown);
  setWeaponCooldown(player, 'flick', cd);
  commitRangedShotAfterFire(player, 'flick', cd);
  applyShotSquash(player, 'flick');
  const impact = getWeaponImpact('flick');
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, plan.overcharged ? '#fbbf24' : impact.flashColor, plan.overcharged ? impact.flashRadius + 8 : impact.flashRadius, impact.flashLifeSec, 'flick');
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, plan.overcharged ? '#fde047' : '#bae6fd', 5, 195);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'flick' });
}

function fireShotgunWeapon({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, pierce }: WeaponFireContext): void {
  const plan = tryBeginCoreShot(world, player, 'shotgun', meta.manaCost);
  if (!plan) return;

  const pellets = Math.max(3, player.stats.shotgunPellets + (plan.extraParallel ? 1 : 0));
  const spread = 0.34 + Math.max(0, pellets - 5) * 0.03;
  const dmg = Math.round(capCoreWeaponDamage(player.stats.shotgunDamage, meta.damage) * plan.damageMult);
  const rad = 4.5 * plan.radiusMult;
  for (let p = 0; p < pellets; p++) {
    const offset = (p / (pellets - 1) - 0.5) * spread;
    const ang = plan.commit.aimAngle + offset;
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
  const cd = getEffectiveFireCooldown(player, player.stats.shotgunCooldown);
  setWeaponCooldown(player, 'shotgun', cd);
  commitRangedShotAfterFire(player, 'shotgun', cd);
  applyShotSquash(player, 'shotgun');
  const impact = getWeaponImpact('shotgun');
  player.vx -= dirX * impact.bodyPushSpeed * plan.commit.recoilMult;
  player.vy -= dirY * impact.bodyPushSpeed * plan.commit.recoilMult;
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, plan.overcharged ? '#fbbf24' : impact.flashColor, impact.flashRadius, impact.flashLifeSec, 'shotgun');
  // Close-range breach shock: fractures enemy shields/armor directly in front of the muzzle
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const dx = e.x - muzzleX;
    const dy = e.y - muzzleY;
    const dist = Math.hypot(dx, dy);
    if (dist <= 125 + e.radius && dx * dirX + dy * dirY > dist * 0.55) {
      e.fractureTimer = Math.max(e.fractureTimer ?? 0, 2.4);
    }
  }
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#fdba74', 12, 260, 0.55);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'shotgun' });
}

function firePlasmaWeapon({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, pierce }: WeaponFireContext): void {
  const plan = tryBeginCoreShot(world, player, 'plasma', meta.manaCost);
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
  const cd = getEffectiveFireCooldown(player, player.stats.plasmaCooldown);
  setWeaponCooldown(player, 'plasma', cd);
  commitRangedShotAfterFire(player, 'plasma', cd);
  applyShotSquash(player, 'plasma');
  const impact = getWeaponImpact('plasma');
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, plan.overcharged ? '#fbbf24' : impact.flashColor, impact.flashRadius, impact.flashLifeSec, 'plasma');
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#d8b4fe', 8, 225);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'plasma' });
}

function fireSniperWeapon({ world, player, meta, snap, dirX, dirY, muzzleX, muzzleY, pierce }: WeaponFireContext): void {
  const plan = tryBeginCoreShot(world, player, 'sniper', meta.manaCost);
  if (!plan) return;

  const shotDmg = Math.round(capCoreWeaponDamage(player.stats.sniperDamage, meta.damage) * plan.damageMult);
  const maxRange = 1400;
  const wallDist = raycastRoomSolids(
    muzzleX, muzzleY, dirX, dirY, maxRange,
    world.room.wallBlocks, world.room.obstacles, world.room.width, world.room.height,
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
      directEnemy, Math.round(shotDmg * shieldBonus),
      dirX * FEEL.knockback.sniper, dirY * FEEL.knockback.sniper, true, { x: muzzleX, y: muzzleY, dirX, dirY, kind: 'shot' },
    );
    world.spawnDirectionalParticles(directEnemy.x, directEnemy.y, dirX, dirY, '#fde047', 16, 300);
  } else if (directHazard) {
    endX = directHazard.x;
    endY = directHazard.y;
    hitAnything = true;
    world.damageHazard(directHazard, shotDmg);
  } else {
    tryHitStoryRoomTargetWithSegment(world, muzzleX, muzzleY, muzzleX + dirX * wallDist, muzzleY + dirY * wallDist, 7);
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
      if (perpSq <= hitR * hitR) hitEnemies.push({ enemy: e, t: proj });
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
      const amplifiedShotDmg = clampProjectileAmplifiedDamage(shotDmg, Math.round(shotDmg * pierceScale));
      applySniperSynergies(world, player, target);
      world.damageEnemy(
        target, Math.round(amplifiedShotDmg * shieldBonus),
        dirX * FEEL.knockback.sniper, dirY * FEEL.knockback.sniper, true, { x: muzzleX, y: muzzleY, dirX, dirY, kind: 'shot' },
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
  const cd = getEffectiveFireCooldown(player, player.stats.sniperCooldown);
  setWeaponCooldown(player, 'sniper', cd);
  commitRangedShotAfterFire(player, 'sniper', cd);
  applyShotSquash(player, 'sniper');
  const impact = getWeaponImpact('sniper');
  player.vx -= dirX * impact.bodyPushSpeed * plan.commit.recoilMult;
  player.vy -= dirY * impact.bodyPushSpeed * plan.commit.recoilMult;

  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, impact.flashColor, impact.flashRadius, impact.flashLifeSec, 'sniper');
  world.spawnBeamFlash(muzzleX, muzzleY, endX, endY, '#fbbf24', plan.overcharged ? 9.5 : 6.5, 0.2);
  world.spawnParticles(endX, endY, '#fef08a', 12, 230, [2, 4.4]);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'sniper' });
}

function fireRocketWeapon({ world, player, meta, dirX, dirY, muzzleX, muzzleY }: WeaponFireContext): void {
  const plan = tryBeginCoreShot(world, player, 'rocket', meta.manaCost);
  if (!plan) return;

  const shotAng = plan.commit.aimAngle;
  const sdx = Math.cos(shotAng);
  const sdy = Math.sin(shotAng);
  const spawnRocket = (ox: number, oy: number, isBonus: boolean): void => {
    const proj = world.spawnProjectile({
      owner: 'player', kind: 'rocket', x: muzzleX + ox, y: muzzleY + oy,
      vx: sdx * 455, vy: sdy * 455, radius: (isBonus ? 7.2 : 8.5) * plan.radiusMult,
      damage: Math.round(capCoreWeaponDamage(player.stats.rocketDamage, meta.damage) * plan.damageMult * (isBonus ? 0.72 : 1)),
      shotManaCost: plan.manaCost, manaRefund: 0,
      splashRadius: player.stats.rocketSplashRadius * (plan.overcharged ? 1.25 : 1),
      selfDamage: player.stats.rocketSelfDamage, maxLife: 2.3, pierceLeft: 0, bouncesLeft: 0, color: PLAYER_ROCKET_HEX,
    });
    decoratePlayerProjectile(player, proj, plan.overcharged);
  };

  spawnRocket(0, 0, false);
  if (plan.extraParallel && canSpawnRelicProjectile(world)) {
    const off = RELIC_MAP.room_echo.params.parallelOffset;
    spawnRocket(-sdy * off, sdx * off, true);
  }

  world.shotsFired += 1;
  const cd = getEffectiveFireCooldown(player, player.stats.rocketCooldown);
  setWeaponCooldown(player, 'rocket', cd);
  commitRangedShotAfterFire(player, 'rocket', cd);
  applyShotSquash(player, 'rocket');
  const impact = getWeaponImpact('rocket');
  player.vx -= dirX * impact.bodyPushSpeed * plan.commit.recoilMult;
  player.vy -= dirY * impact.bodyPushSpeed * plan.commit.recoilMult;
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, impact.flashColor, impact.flashRadius, impact.flashLifeSec, 'rocket');
  world.spawnDirectionalParticles(muzzleX, muzzleY, -dirX, -dirY, '#fdba74', 10, 195);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'rocket' });
}

function fireStingerWeapon({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, pierce }: WeaponFireContext): void {
  const plan = tryBeginCoreShot(world, player, 'stinger', meta.manaCost);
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
  const cd = getEffectiveFireCooldown(player, player.stats.stingerCooldown);
  setWeaponCooldown(player, 'stinger', cd);
  commitRangedShotAfterFire(player, 'stinger', cd);
  applyShotSquash(player, 'stinger');
  const impact = getWeaponImpact('stinger');
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, plan.overcharged ? '#fbbf24' : impact.flashColor, impact.flashRadius, impact.flashLifeSec, 'stinger');
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#f5d0fe', 6, 210);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'stinger' });
}

export const CORE_WEAPON_HANDLERS: Readonly<Record<CoreWeaponId, WeaponFireHandler>> = {
  flick: fireFlickWeapon,
  shotgun: fireShotgunWeapon,
  sniper: fireSniperWeapon,
  plasma: firePlasmaWeapon,
  rocket: fireRocketWeapon,
  stinger: fireStingerWeapon,
};
