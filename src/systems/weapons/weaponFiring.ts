import { WEAPON_META_MAP } from '../../core/config';
import type { EnemyEntity, HazardEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import type { InputSnapshot } from '../../engine/InputManager';
import { raycastRoomSolids } from './weaponBallistics';

function applyShotSquash(player: PlayerEntity, weapon: keyof typeof FEEL.squash.playerShot): void {
  const s = FEEL.squash.playerShot[weapon];
  player.squashX = s.x;
  player.squashY = s.y;
  player.scaleX = s.x;
  player.scaleY = s.y;
  player.recoilKick = s.recoil;
}

function applySniperSynergies(world: World, player: PlayerEntity, target: EnemyEntity): void {
  if (player.synergies.cryoRounds) target.freezeTimer = Math.max(target.freezeTimer, 3.0);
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

function fireFlickWeapon(
  world: World,
  player: PlayerEntity,
  dirX: number,
  dirY: number,
  muzzleX: number,
  muzzleY: number,
  bounces: number,
): void {
  const meta = WEAPON_META_MAP.flick;
  if (!world.spendMana(meta.manaCost)) return;

  world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: muzzleX,
    y: muzzleY,
    vx: dirX * player.stats.flickSpeed,
    vy: dirY * player.stats.flickSpeed,
    radius: 5.5,
    damage: player.stats.flickDamage,
    manaRefund: meta.manaRefund + player.stats.flickManaBonus,
    maxLife: 1.15,
    pierceLeft: player.stats.pierceCount,
    bouncesLeft: bounces,
    chainLeft: player.synergies.chainLightning ? 2 : 0,
    color: '#38bdf8',
  });

  world.shotsFired += 1;
  player.flickCooldownTimer = player.stats.flickCooldown;
  applyShotSquash(player, 'flick');
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#38bdf8', 20, 0.075);
  world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#bae6fd', 5, 195);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'flick' });
}

function fireShotgunWeapon(
  world: World,
  player: PlayerEntity,
  dirX: number,
  dirY: number,
  muzzleX: number,
  muzzleY: number,
  bounces: number,
): void {
  const meta = WEAPON_META_MAP.shotgun;
  if (!world.spendMana(meta.manaCost)) return;

  const pellets = Math.max(3, player.stats.shotgunPellets);
  const spread = 0.34 + Math.max(0, pellets - 5) * 0.03;
  for (let p = 0; p < pellets; p++) {
    const offset = (p / (pellets - 1) - 0.5) * spread;
    const ang = player.aimAngle + offset;
    const speed = 880 + (p % 2 === 0 ? 55 : -35);
    world.spawnProjectile({
      owner: 'player',
      kind: 'pellet',
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: 4.5,
      damage: player.stats.shotgunDamage,
      manaRefund: meta.manaRefund,
      maxLife: 0.55 + bounces * 0.22,
      pierceLeft: player.stats.pierceCount,
      bouncesLeft: bounces,
      chainLeft: player.synergies.chainLightning ? 1 : 0,
      color: '#fb923c',
    });
  }
  world.shotsFired += 1;
  player.shotgunCooldownTimer = player.stats.shotgunCooldown;
  applyShotSquash(player, 'shotgun');
  player.vx -= dirX * FEEL.knockback.shotgunRecoil;
  player.vy -= dirY * FEEL.knockback.shotgunRecoil;
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#fb923c', 34, 0.1);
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
): void {
  const meta = WEAPON_META_MAP.plasma;
  if (!world.spendMana(meta.manaCost)) return;

  world.spawnProjectile({
    owner: 'player',
    kind: 'plasma',
    x: muzzleX,
    y: muzzleY,
    vx: dirX * 760,
    vy: dirY * 760,
    radius: 7.5,
    damage: player.stats.plasmaDamage,
    manaRefund: meta.manaRefund,
    maxLife: 1.35,
    pierceLeft: player.stats.pierceCount,
    bouncesLeft: bounces,
    chainLeft: player.stats.plasmaChains + (player.synergies.chainLightning ? 1 : 0),
    color: '#c084fc',
  });
  world.shotsFired += 1;
  player.plasmaCooldownTimer = player.stats.plasmaCooldown;
  applyShotSquash(player, 'plasma');
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#c084fc', 26, 0.09);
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
): void {
  const meta = WEAPON_META_MAP.sniper;
  if (!world.spendMana(meta.manaCost)) return;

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
    world.damageEnemy(
      directEnemy,
      Math.round(player.stats.sniperDamage * shieldBonus),
      dirX * FEEL.knockback.sniper,
      dirY * FEEL.knockback.sniper,
      true,
    );
    applySniperSynergies(world, player, directEnemy);
    world.spawnDirectionalParticles(directEnemy.x, directEnemy.y, dirX, dirY, '#fde047', 16, 300);
  } else if (directHazard) {
    endX = directHazard.x;
    endY = directHazard.y;
    hitAnything = true;
    world.damageHazard(directHazard, player.stats.sniperDamage);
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

    const maxTargets = 1 + Math.min(2, player.stats.pierceCount);
    for (let k = 0; k < Math.min(maxTargets, hitEnemies.length); k++) {
      const target = hitEnemies[k].enemy;
      hitAnything = true;
      hitEnemyCount += 1;
      endX = target.x;
      endY = target.y;
      const shieldBonus = target.shield > 0 ? player.stats.sniperShieldBreak : 1;
      world.damageEnemy(
        target,
        Math.round(player.stats.sniperDamage * shieldBonus),
        dirX * FEEL.knockback.sniper,
        dirY * FEEL.knockback.sniper,
        true,
      );
      applySniperSynergies(world, player, target);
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
        world.damageHazard(h, player.stats.sniperDamage);
      }
    }
  }

  if (hitEnemyCount > 0) {
    world.restoreMana(hitEnemyCount * meta.manaRefund, true);
  }

  world.shotsFired += 1;
  if (hitAnything) world.shotsHit += 1;
  player.sniperCooldownTimer = player.stats.sniperCooldown;
  applyShotSquash(player, 'sniper');
  player.vx -= dirX * FEEL.knockback.sniperRecoil;
  player.vy -= dirY * FEEL.knockback.sniperRecoil;

  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#fbbf24', 36, 0.11);
  world.spawnBeamFlash(muzzleX, muzzleY, endX, endY, '#fbbf24', 6.5, 0.2);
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
  if (!world.spendMana(meta.manaCost)) return;

  world.spawnProjectile({
    owner: 'player',
    kind: 'rocket',
    x: muzzleX,
    y: muzzleY,
    vx: dirX * 455,
    vy: dirY * 455,
    radius: 8.5,
    damage: player.stats.rocketDamage,
    manaRefund: meta.manaRefund,
    splashRadius: player.stats.rocketSplashRadius,
    selfDamage: player.stats.rocketSelfDamage,
    maxLife: 2.3,
    pierceLeft: 0,
    bouncesLeft: 0,
    color: '#f43f5e',
  });

  world.shotsFired += 1;
  player.rocketCooldownTimer = player.stats.rocketCooldown;
  applyShotSquash(player, 'rocket');
  player.vx -= dirX * FEEL.knockback.rocketRecoil;
  player.vy -= dirY * FEEL.knockback.rocketRecoil;
  world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#f43f5e', 30, 0.1);
  world.spawnDirectionalParticles(muzzleX, muzzleY, -dirX, -dirY, '#fdba74', 10, 195);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'rocket' });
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
  const bounces = player.synergies.ricochet;

  if (player.activeWeapon === 'flick' && player.flickCooldownTimer <= 0) {
    fireFlickWeapon(world, player, dirX, dirY, muzzleX, muzzleY, bounces);
  } else if (player.activeWeapon === 'shotgun' && player.shotgunCooldownTimer <= 0) {
    fireShotgunWeapon(world, player, dirX, dirY, muzzleX, muzzleY, bounces);
  } else if (player.activeWeapon === 'plasma' && player.plasmaCooldownTimer <= 0) {
    firePlasmaWeapon(world, player, dirX, dirY, muzzleX, muzzleY, bounces);
  } else if (player.activeWeapon === 'sniper' && player.sniperCooldownTimer <= 0) {
    fireSniperWeapon(world, player, snap, dirX, dirY, muzzleX, muzzleY);
  } else if (player.activeWeapon === 'rocket' && player.rocketCooldownTimer <= 0) {
    fireRocketWeapon(world, player, dirX, dirY, muzzleX, muzzleY);
  }
}
