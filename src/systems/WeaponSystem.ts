import { ARENA_CONFIG, WEAPON_META_MAP } from '../core/config';
import type { EnemyEntity, HazardEntity, ObstacleRect } from '../core/types';
import type { World } from '../core/World';
import type { PlayerInputSource } from '../engine/InputManager';

function raycastSolids(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxRange: number,
  solids: readonly ObstacleRect[],
  roomWidth: number,
  roomHeight: number,
): number {
  let closest = maxRange;
  const invDx = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
  const invDy = Math.abs(dy) > 1e-6 ? 1 / dy : 1e9;
  const wall = ARENA_CONFIG.wallThickness;

  if (dx > 1e-6) closest = Math.min(closest, (roomWidth - wall - ox) / dx);
  else if (dx < -1e-6) closest = Math.min(closest, (wall - ox) / dx);
  if (dy > 1e-6) closest = Math.min(closest, (roomHeight - wall - oy) / dy);
  else if (dy < -1e-6) closest = Math.min(closest, (wall - oy) / dy);

  for (let i = 0; i < solids.length; i++) {
    const r = solids[i];
    const t1 = (r.x - ox) * invDx;
    const t2 = (r.x + r.w - ox) * invDx;
    const t3 = (r.y - oy) * invDy;
    const t4 = (r.y + r.h - oy) * invDy;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

    if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin < closest) {
      closest = tmin;
    }
  }
  return Math.max(0, closest);
}

function normalizeAngleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

/**
 * Active Character Ability [C]: PULSO DE RUPTURA (0 Maná, 10s CD)
 * - Unleashes an expanding shockwave (215px radius)
 * - Converts all enemy bullets inside into Gold + Mana
 * - Strips enemy energy shields, deals heavy stagger damage, and grants 2.4s Hiper-Reflejo (Crits!)
 */
export function executeActiveAbility(world: World): boolean {
  const player = world.player;
  if (player.hp <= 0 || player.abilityCooldownTimer > 0) return false;

  const radius = 215;
  player.abilityCooldownTimer = player.stats.abilityCooldown;
  player.hyperReflexTimer = 2.4;
  player.invulnTimer = Math.max(player.invulnTimer, 0.35);

  world.spawnShockwave(player.x, player.y, radius, '#00f0ff', 0.38);
  world.spawnShockwave(player.x, player.y, radius * 0.68, '#f43f5e', 0.28);
  world.spawnParticles(player.x, player.y, '#00f0ff', 28, 340, [2.4, 5.2]);
  // In a squad only the local hero gets the big callouts, otherwise 6 players bury the screen in text.
  const showCallouts = world.players.length <= 1 || player.slot === world.localSlot;
  if (showCallouts) world.spawnFloatingText(player.x, player.y - 40, '¡PULSO DE RUPTURA!', '#00f0ff', 1.18);

  let converted = 0;
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'enemy') return;
    if (Math.hypot(proj.x - player.x, proj.y - player.y) <= radius + proj.radius) {
      converted += 1;
      world.gold += 3;
      world.restoreMana(6, false);
      world.spawnParticles(proj.x, proj.y, '#fbbf24', 5, 160, [2, 3.6]);
      world.projectiles.release(proj);
    }
  });

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + e.radius) {
      const nx = dist > 0.1 ? dx / dist : 0;
      const ny = dist > 0.1 ? dy / dist : -1;
      if (e.shield > 0) {
        e.shield = Math.max(0, e.shield - 45);
      }
      world.damageEnemy(e, 34, nx * 360, ny * 360, true);
    }
  }

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (!h.detonated && Math.hypot(h.x - player.x, h.y - player.y) <= radius) {
      world.damageHazard(h, 40);
    }
  }

  if (converted > 0 && showCallouts) {
    world.spawnFloatingText(player.x, player.y - 60, `+${converted * 3} ORO · +${converted * 6} MANÁ`, '#fbbf24', 0.96);
  }

  world.bus.emit('abilityUsed', { x: player.x, y: player.y, converted });
  return true;
}

/**
 * Executes the safe mid-low range Melee Sword Slash (0 Mana cost).
 * If Filo Espectral synergy is active, also launches a piercing blade wave!
 */
export function executeMeleeSlash(world: World): boolean {
  const player = world.player;
  if (player.hp <= 0 || player.meleeCooldownTimer > 0) return false;

  const range = player.stats.meleeRange;
  const arcHalf = (135 * Math.PI) / 360;
  const dirX = Math.cos(player.aimAngle);
  const dirY = Math.sin(player.aimAngle);

  player.meleeCooldownTimer = player.stats.meleeCooldown;
  player.scaleX = 1.18;
  player.scaleY = 0.86;
  world.spawnSlashEffect(player.x, player.y, player.aimAngle, range, arcHalf * 2, '#f8fafc');
  world.addFloorDecal(
    player.x + dirX * (range * 0.45),
    player.y + dirY * (range * 0.45),
    'slash',
    '#94a3b8',
    20,
    0.22,
  );
  world.spawnDirectionalParticles(
    player.x + dirX * (range * 0.5),
    player.y + dirY * (range * 0.5),
    dirX,
    dirY,
    '#fde68a',
    7,
    210,
  );

  // Synergy: Phantom Slash fires a piercing crescent wave!
  if (player.synergies.phantomSlash) {
    world.spawnProjectile({
      owner: 'player',
      kind: 'slash_wave',
      x: player.x + dirX * 26,
      y: player.y + dirY * 26,
      vx: dirX * 760,
      vy: dirY * 760,
      radius: 15,
      damage: Math.round(player.stats.meleeDamage * 0.72),
      manaRefund: 8,
      maxLife: 0.48,
      pierceLeft: 3,
      bouncesLeft: player.synergies.ricochet,
      color: '#f43f5e',
    });
  }

  let hits = 0;
  let deflected = 0;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= range + e.radius) {
      const ang = Math.atan2(dy, dx);
      if (dist <= player.radius + e.radius + 12 || Math.abs(normalizeAngleDiff(ang, player.aimAngle)) <= arcHalf + 0.14) {
        hits += 1;
        const nx = dist > 0.1 ? dx / dist : dirX;
        const ny = dist > 0.1 ? dy / dist : dirY;
        world.damageEnemy(e, player.stats.meleeDamage, nx * 290, ny * 290, true);
        if (player.synergies.cryoRounds) e.freezeTimer = Math.max(e.freezeTimer, 2.2);
        if (player.synergies.venomRounds) e.poisonTimer = Math.max(e.poisonTimer, 3.0);
      }
    }
  }

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    const dx = h.x - player.x;
    const dy = h.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= range + h.radius) {
      const ang = Math.atan2(dy, dx);
      if (Math.abs(normalizeAngleDiff(ang, player.aimAngle)) <= arcHalf + 0.14) {
        world.damageHazard(h, player.stats.meleeDamage);
      }
    }
  }

  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'enemy') return;
    const dx = proj.x - player.x;
    const dy = proj.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= range + proj.radius + 8) {
      const ang = Math.atan2(dy, dx);
      if (Math.abs(normalizeAngleDiff(ang, player.aimAngle)) <= arcHalf + 0.2) {
        deflected += 1;
        world.spawnParticles(proj.x, proj.y, '#fef08a', 6, 160, [2, 3.6]);
        world.projectiles.release(proj);
      }
    }
  });

  if (hits > 0) {
    world.restoreMana(hits * 14, true);
  }
  if (deflected > 0) {
    world.restoreMana(deflected * 4, false);
    world.spawnFloatingText(player.x, player.y - 34, '¡PARRY!', '#fde047', 0.95);
  }

  world.bus.emit('meleeSwung', {
    x: player.x,
    y: player.y,
    angle: player.aimAngle,
    hits,
    deflected,
  });
  return true;
}

export function updateWeaponSystem(
  world: World,
  input: PlayerInputSource,
  dt: number,
  onTrackTick?: (combo: number) => void,
): void {
  const player = world.player;
  if (player.flickCooldownTimer > 0) player.flickCooldownTimer = Math.max(0, player.flickCooldownTimer - dt);
  if (player.shotgunCooldownTimer > 0) player.shotgunCooldownTimer = Math.max(0, player.shotgunCooldownTimer - dt);
  if (player.sniperCooldownTimer > 0) player.sniperCooldownTimer = Math.max(0, player.sniperCooldownTimer - dt);
  if (player.plasmaCooldownTimer > 0) player.plasmaCooldownTimer = Math.max(0, player.plasmaCooldownTimer - dt);
  if (player.rocketCooldownTimer > 0) player.rocketCooldownTimer = Math.max(0, player.rocketCooldownTimer - dt);
  if (player.meleeCooldownTimer > 0) player.meleeCooldownTimer = Math.max(0, player.meleeCooldownTimer - dt);
  if (player.abilityCooldownTimer > 0) player.abilityCooldownTimer = Math.max(0, player.abilityCooldownTimer - dt);
  if (player.hyperReflexTimer > 0) player.hyperReflexTimer = Math.max(0, player.hyperReflexTimer - dt);
  if (player.lowManaFlashTimer > 0) player.lowManaFlashTimer = Math.max(0, player.lowManaFlashTimer - dt);

  if (player.hp <= 0) {
    player.trackingActive = false;
    player.trackingLockedEnemyId = null;
    return;
  }

  if (player.mana < player.maxMana) {
    player.mana = Math.min(player.maxMana, player.mana + player.stats.manaRegen * dt);
  }

  // Active Skill [C]
  if (input.consumeAbilityBuffer()) {
    executeActiveAbility(world);
  }

  // Melee Sword Attack [RMB / E / F]
  if (input.consumeMeleeBuffer()) {
    if (
      !world.isNearBonusAltar() &&
      !world.isNearGashapon() &&
      !world.isNearChallengeObelisk() &&
      !world.isNearNpc() &&
      !world.isNearWeaponDrop()
    ) {
      executeMeleeSlash(world);
    }
  }

  const snap = input.getSnapshot();
  const allSolids = [...world.room.wallBlocks, ...world.room.obstacles];
  const wantsFire = input.consumeFlickBuffer() || snap.primaryHeld;

  if (wantsFire) {
    const dirX = Math.cos(player.aimAngle);
    const dirY = Math.sin(player.aimAngle);
    const muzzleX = player.x + dirX * (player.radius + 9);
    const muzzleY = player.y + dirY * (player.radius + 9);
    const bounces = player.synergies.ricochet;

    if (player.activeWeapon === 'flick' && player.flickCooldownTimer <= 0) {
      const meta = WEAPON_META_MAP.flick;
      if (world.spendMana(meta.manaCost)) {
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
        player.scaleX = 0.88;
        player.scaleY = 1.12;
        world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#38bdf8', 20, 0.075);
        world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#bae6fd', 5, 195);
        world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'flick' });
      }
    } else if (player.activeWeapon === 'shotgun' && player.shotgunCooldownTimer <= 0) {
      const meta = WEAPON_META_MAP.shotgun;
      if (world.spendMana(meta.manaCost)) {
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
        player.scaleX = 0.82;
        player.scaleY = 1.2;
        player.vx -= dirX * 115;
        player.vy -= dirY * 115;
        world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#fb923c', 34, 0.1);
        world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#fdba74', 12, 260, 0.55);
        world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'shotgun' });
      }
    } else if (player.activeWeapon === 'plasma' && player.plasmaCooldownTimer <= 0) {
      const meta = WEAPON_META_MAP.plasma;
      if (world.spendMana(meta.manaCost)) {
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
        player.scaleX = 0.86;
        player.scaleY = 1.14;
        world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#c084fc', 26, 0.09);
        world.spawnDirectionalParticles(muzzleX, muzzleY, dirX, dirY, '#d8b4fe', 8, 225);
        world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'plasma' });
      }
    } else if (player.activeWeapon === 'sniper' && player.sniperCooldownTimer <= 0) {
      const meta = WEAPON_META_MAP.sniper;
      if (world.spendMana(meta.manaCost)) {
        const maxRange = 1400;
        const wallDist = raycastSolids(
          muzzleX,
          muzzleY,
          dirX,
          dirY,
          maxRange,
          allSolids,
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

        const applySniperSynergies = (target: EnemyEntity) => {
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
        };

        if (directEnemy) {
          endX = directEnemy.x;
          endY = directEnemy.y;
          hitAnything = true;
          hitEnemyCount = 1;
          const shieldBonus = directEnemy.shield > 0 ? player.stats.sniperShieldBreak : 1;
          world.damageEnemy(directEnemy, Math.round(player.stats.sniperDamage * shieldBonus), dirX * 260, dirY * 260, true);
          applySniperSynergies(directEnemy);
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
            world.damageEnemy(target, Math.round(player.stats.sniperDamage * shieldBonus), dirX * 250, dirY * 250, true);
            applySniperSynergies(target);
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
        player.scaleX = 0.78;
        player.scaleY = 1.24;
        player.vx -= dirX * 140;
        player.vy -= dirY * 140;

        world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#fbbf24', 36, 0.11);
        world.spawnBeamFlash(muzzleX, muzzleY, endX, endY, '#fbbf24', 6.5, 0.2);
        world.spawnParticles(endX, endY, '#fef08a', 12, 230, [2, 4.4]);
        world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'sniper' });
      }
    } else if (player.activeWeapon === 'rocket' && player.rocketCooldownTimer <= 0) {
      const meta = WEAPON_META_MAP.rocket;
      if (world.spendMana(meta.manaCost)) {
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
        player.scaleX = 0.82;
        player.scaleY = 1.2;
        player.vx -= dirX * 95;
        player.vy -= dirY * 95;
        world.spawnMuzzleFlash(muzzleX, muzzleY, player.aimAngle, '#f43f5e', 30, 0.1);
        world.spawnDirectionalParticles(muzzleX, muzzleY, -dirX, -dirY, '#fdba74', 10, 195);
        world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: player.aimAngle, weapon: 'rocket' });
      }
    }
  }

  // Continuous Tracking Beam (Shift / K)
  const canTrack = snap.secondaryHeld && player.mana > 2;
  player.trackingActive = canTrack;
  player.trackingLockedEnemyId = null;

  if (!player.trackingActive) return;

  player.mana = Math.max(0, player.mana - 14 * player.stats.manaCostMultiplier * dt);

  const dirX = Math.cos(player.aimAngle);
  const dirY = Math.sin(player.aimAngle);
  const maxDist = raycastSolids(
    player.x,
    player.y,
    dirX,
    dirY,
    player.stats.trackRange,
    allSolids,
    world.room.width,
    world.room.height,
  );

  let bestEnemy: EnemyEntity | null = null;
  let bestHazard: HazardEntity | null = null;
  let bestT = maxDist;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const toEx = e.x - player.x;
    const toEy = e.y - player.y;
    const proj = toEx * dirX + toEy * dirY;
    if (proj < 0 || proj > bestT) continue;
    const perpSq = toEx * toEx + toEy * toEy - proj * proj;
    const hitRadius = e.radius + 7;
    if (perpSq <= hitRadius * hitRadius) {
      bestT = proj;
      bestEnemy = e;
    }
  }

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    const toHx = h.x - player.x;
    const toHy = h.y - player.y;
    const proj = toHx * dirX + toHy * dirY;
    if (proj < 0 || proj > bestT) continue;
    const perpSq = toHx * toHx + toHy * toHy - proj * proj;
    const hitRadius = h.radius + 6;
    if (perpSq <= hitRadius * hitRadius) {
      bestT = proj;
      bestEnemy = null;
      bestHazard = h;
    }
  }

  player.trackingBeamEndX = player.x + dirX * bestT;
  player.trackingBeamEndY = player.y + dirY * bestT;

  if (bestEnemy) {
    player.trackingLockedEnemyId = bestEnemy.id;
    player.mana = Math.min(player.maxMana, player.mana + 16 * dt);
    const tickDmg = player.stats.trackDps * dt;
    world.damageEnemy(bestEnemy, tickDmg, dirX * 12, dirY * 12, bestEnemy.reflexWindowTimer > 0);
    if (onTrackTick) onTrackTick(world.combo);
    if (Math.random() < 0.45) {
      world.spawnParticles(player.trackingBeamEndX, player.trackingBeamEndY, '#10b981', 1, 110, [1.5, 3]);
    }
  } else if (bestHazard) {
    world.damageHazard(bestHazard, player.stats.trackDps * dt * 1.15);
    if (Math.random() < 0.45) {
      world.spawnParticles(player.trackingBeamEndX, player.trackingBeamEndY, '#fbbf24', 1, 110, [1.5, 3]);
    }
  }
}
