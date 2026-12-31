import { avoidDangerHue, FRIENDLY_WARM_HEX, PLAYER_ROCKET_HEX } from '../../data/visualPalette';
import { getFurnaceWeaponMult } from '../furnace';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { RELIC_MAP } from '../../data/relics';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import type { WeaponMeta } from '../../data/weapons';
import type { InputSnapshot } from '../../engine/InputManager';
import {
  canSpawnRelicProjectile,
  getEffectiveFireCooldown,
  getExtraBouncesFromRelics,
  getExtraPierceFromRelics,
  getRelicCount,
  spawnChainArc,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
} from '../RelicSystem';
import { decoratePlayerProjectile } from '../relicCombatHooks';
import { getZoneDeployableNetworkPierceBonus } from '../synergyDeployableNetwork';
import { commitRangedShotAfterFire, scalePassiveProcDamage } from './combatCommitmentAndParry';
import { beginCommittedShot, ensureRoundReady } from './shotResources';
import { raycastRoomSolids } from './weaponBallistics';
import { tryHitStoryRoomTargetWithSegment } from '../storyRoomSystem';
import {
  getEffectiveWeaponBaseCooldown,
  getEffectiveWeaponBaseDamage,
  getWeaponCooldown,
  setWeaponCooldown,
} from './weaponStats';

/**
 * Shared direct-hit relic hook for hitscan/beam/railgun/melee impacts so non-projectile
 * weapons participate 100% in Prisma Fracturado, Escarcha Quebradiza, Batería de Sobrecarga,
 * elemental reactions, and Relics 2.0 on-hit rules.
 */
export function triggerDirectHitRelics(
  world: World,
  player: PlayerEntity,
  target: EnemyEntity,
  damage: number,
  dirX: number,
  dirY: number,
  bounces: number,
  overcharged: boolean,
): void {
  const frostStacks = getRelicCount(player, 'brittle_frost');
  if (player.synergies.cryoRounds || frostStacks > 0) {
    const dur = 2.6 + Math.max(0, frostStacks - 1) * 0.6;
    target.freezeTimer = Math.max(target.freezeTimer, dur);
  }
  if (player.synergies.venomRounds) {
    target.poisonTimer = Math.max(target.poisonTimer, 3.6);
  }
  if (player.synergies.chainLightning) {
    if (target.freezeTimer > 0) {
      target.freezeTimer = 0;
      world.triggerElementalReaction(target, 'thermal_shock');
    } else if (target.poisonTimer > 0) {
      target.poisonTimer = 0;
      world.triggerElementalReaction(target, 'acid_burst');
    }
  }

  if (overcharged && tryConsumeRelicProc(world, player, 'overload_direct', 0.18)) {
    world.detonateExplosion(
      target.x,
      target.y,
      RELIC_MAP.overload_battery.params.blastRadius,
      scalePassiveProcDamage(Math.max(16, Math.round(damage * 0.55)), 10),
      0,
      'explosive',
      false,
    );
  }

  const prismStacks = getRelicCount(player, 'fractured_prism');
  if (
    prismStacks > 0 &&
    canSpawnRelicProjectile(world) &&
    tryConsumeRelicProc(world, player, 'fractured_prism_direct', 0.18)
  ) {
    const cfg = RELIC_MAP.fractured_prism.params;
    const baseAng = Math.atan2(dirY, dirX);
    const childDmg = scalePassiveProcDamage(Math.max(8, Math.round(damage * (cfg.shardDamageRatio + (prismStacks - 1) * cfg.stackBonusRatio))), 6);
    for (const delta of [-cfg.spreadRad, cfg.spreadRad]) {
      if (!canSpawnRelicProjectile(world)) break;
      const ca = baseAng + delta;
      const shard = world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: target.x + Math.cos(ca) * (target.radius + 6),
        y: target.y + Math.sin(ca) * (target.radius + 6),
        vx: Math.cos(ca) * 780,
        vy: Math.sin(ca) * 780,
        radius: 3.8,
        damage: childDmg,
        manaRefund: 0,
        maxLife: 0.42,
        pierceLeft: 0,
        bouncesLeft: Math.min(1, bounces),
        isSplitChild: true,
        relicGen: 1,
        relicTint: '#fbbf24',
        chainLeft: 0,
        color: '#fde047',
      });
      shard.hitIds.push(target.id);
    }
  }
}

export function fireChargedWeapon(
  world: World,
  player: PlayerEntity,
  meta: WeaponMeta,
  chargeLevel: number,
): void {
  const plan = beginCommittedShot(world, player, meta.id, meta.manaCost);
  if (!plan) return;

  const shotAngle = plan.commit.aimAngle;
  const dirX = Math.cos(shotAngle);
  const dirY = Math.sin(shotAngle);
  const muzzleX = player.x + dirX * (player.radius + 10);
  const muzzleY = player.y + dirY * (player.radius + 10);
  const bounces = player.synergies.ricochet + getExtraBouncesFromRelics(player);
  const networkPierce = getZoneDeployableNetworkPierceBonus(world, player);
  const pierce = player.stats.pierceCount + getExtraPierceFromRelics(player) + networkPierce;
  const baseDmg = getEffectiveWeaponBaseDamage(player, meta.id, getFurnaceWeaponMult(world));
  const fullCharge = chargeLevel >= 0.65;

  if (meta.id === 'cryo_bow') {
    const shotDmg = Math.round(baseDmg * (fullCharge ? 1.2 + chargeLevel * 0.7 : 0.72 + chargeLevel * 0.45) * plan.damageMult);
    const speed = fullCharge ? 1260 : 920;
    const spawnArrow = (angOffset: number, isBonus: boolean): void => {
      const ang = shotAngle + angOffset;
      const p = world.spawnProjectile({
        owner: 'player',
        kind: 'cryo_arrow',
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        radius: (fullCharge ? 7.2 : 5.2) * plan.radiusMult,
        damage: isBonus ? Math.max(12, Math.round(shotDmg * 0.72)) : shotDmg,
        shotManaCost: plan.manaCost,
        manaRefund: 0,
        splashRadius: fullCharge ? meta.splashRadius ?? 68 : 0,
        maxLife: fullCharge ? 1.25 : 0.95,
        pierceLeft: (fullCharge ? 2 : 0) + pierce,
        zoneNetworkPierced: networkPierce > 0,
        bouncesLeft: bounces,
        chainLeft: player.synergies.chainLightning ? 1 : 0,
        color: fullCharge ? '#7dd3fc' : '#38bdf8',
      });
      decoratePlayerProjectile(player, p, plan.overcharged);
    };
    spawnArrow(0, false);
    if (plan.extraParallel && canSpawnRelicProjectile(world)) {
      spawnArrow(0.08, true);
    }
    const impact = getWeaponImpact(meta.id);
    world.shotsFired += 1;
    const cd = getEffectiveFireCooldown(player, getEffectiveWeaponBaseCooldown(player, meta.id));
    setWeaponCooldown(player, meta.id, cd);
    commitRangedShotAfterFire(player, meta.id, cd);
    player.squashX = impact.squashX;
    player.squashY = impact.squashY;
    player.recoilKick = (fullCharge ? impact.recoilKick : impact.recoilKick * 0.56) * plan.commit.recoilMult;
    world.spawnMuzzleFlash(muzzleX, muzzleY, shotAngle, impact.flashColor, fullCharge ? impact.flashRadius : impact.flashRadius * 0.72, impact.flashLifeSec, meta.id);
    world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: shotAngle, weapon: meta.id });
    return;
  }

  // Distinct charged identities: Railgun (sweet-spot capacitor) vs Brimstone Eye (cursed twin-helix blood gaze)
  const isBrimstone = meta.id === 'brimstone_eye';
  const railSweetSpot = !isBrimstone && chargeLevel >= 0.7 && chargeLevel <= 0.92;
  const shotDmg = Math.round(
    baseDmg * (0.68 + chargeLevel * 0.82) * (railSweetSpot ? 1.12 : 1) * plan.damageMult,
  );
  const maxRange = 1480;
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
  const endX = muzzleX + dirX * wallDist;
  const endY = muzzleY + dirY * wallDist;

  const hitEnemies: Array<{ enemy: EnemyEntity; t: number }> = [];
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const toEx = e.x - muzzleX;
    const toEy = e.y - muzzleY;
    const proj = toEx * dirX + toEy * dirY;
    if (proj < 0 || proj > wallDist) continue;
    const perpSq = toEx * toEx + toEy * toEy - proj * proj;
    const hitR = e.radius + (isBrimstone ? (fullCharge ? 20 : 12) : fullCharge ? 13 : 8);
    if (perpSq <= hitR * hitR) hitEnemies.push({ enemy: e, t: proj });
  }
  hitEnemies.sort((a, b) => a.t - b.t);

  const maxTargets = Math.max(2, (meta.pierce ?? 6) + pierce);
  tryHitStoryRoomTargetWithSegment(world, muzzleX, muzzleY, muzzleX + dirX * wallDist, muzzleY + dirY * wallDist, 10);
  let hitCount = 0;
  for (let k = 0; k < Math.min(maxTargets, hitEnemies.length); k++) {
    const target = hitEnemies[k].enemy;
    hitCount += 1;
    if (railSweetSpot) {
      target.fractureTimer = Math.max(target.fractureTimer ?? 0, 3.2);
      if (target.shield > 0) target.shield = Math.max(0, target.shield - Math.round(shotDmg * 0.35));
    }
    if (isBrimstone) {
      target.burnTimer = Math.max(target.burnTimer ?? 0, fullCharge ? 3.8 : 2.2);
      target.bleedTimer = Math.max(target.bleedTimer ?? 0, fullCharge ? 3.6 : 2.0);
    }
    world.damageEnemy(target, shotDmg, dirX * (isBrimstone ? 170 : 280), dirY * (isBrimstone ? 170 : 280), true, { x: muzzleX, y: muzzleY, dirX, dirY, kind: 'shot' });
    triggerDirectHitRelics(world, player, target, shotDmg, dirX, dirY, bounces, plan.overcharged);
    world.spawnDirectionalParticles(target.x, target.y, dirX, dirY, avoidDangerHue(meta.color), 12, 280);
  }
  if (railSweetSpot) {
    world.spawnFloatingText(player.x, player.y - 32, 'CAPACITOR ÓPTIMO', '#fde047', 'reward', 0.92);
  }
  if (isBrimstone && hitCount >= 2) {
    player.bloodStrain = Math.min(10, player.bloodStrain + hitCount);
  }
  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    const toHx = h.x - muzzleX;
    const toHy = h.y - muzzleY;
    const proj = toHx * dirX + toHy * dirY;
    if (proj >= 0 && proj <= wallDist && toHx * toHx + toHy * toHy - proj * proj <= (h.radius + 10) ** 2) {
      world.damageHazard(h, shotDmg);
    }
  }

  if (hitCount > 0) {
    world.shotsHit += 1;
  }
  if (isBrimstone && fullCharge) {
    spawnStatusZoneCapped(world, {
      kind: 'fire',
      x: endX,
      y: endY,
      radius: 78,
      life: 2.8,
      maxLife: 2.8,
      dps: 22,
      tickAccum: 0,
      ownerSlot: player.slot,
    });
    // Twin helix visual ribbon around main crimson gaze
    const perpX = -dirY * 7;
    const perpY = dirX * 7;
    world.spawnBeamFlash(muzzleX + perpX, muzzleY + perpY, endX - perpX, endY - perpY, FRIENDLY_WARM_HEX, 5.5, 0.28);
    world.spawnBeamFlash(muzzleX - perpX, muzzleY - perpY, endX + perpX, endY + perpY, PLAYER_ROCKET_HEX, 5.5, 0.28);
  }

  const impact = getWeaponImpact(meta.id);
  world.shotsFired += 1;
  const cd = getEffectiveFireCooldown(player, getEffectiveWeaponBaseCooldown(player, meta.id));
  setWeaponCooldown(player, meta.id, cd);
  commitRangedShotAfterFire(player, meta.id, cd);
  player.squashX = impact.squashX;
  player.squashY = impact.squashY;
  player.recoilKick = impact.recoilKick * plan.commit.recoilMult;
  player.vx -= dirX * impact.bodyPushSpeed * plan.commit.recoilMult;
  player.vy -= dirY * impact.bodyPushSpeed * plan.commit.recoilMult;
  world.spawnMuzzleFlash(muzzleX, muzzleY, shotAngle, impact.flashColor, impact.flashRadius, impact.flashLifeSec, meta.id);
  world.spawnBeamFlash(muzzleX, muzzleY, endX, endY, avoidDangerHue(meta.color), fullCharge ? 13 : 7.5, 0.24);
  world.spawnShockwave(endX, endY, fullCharge ? 54 : 32, avoidDangerHue(meta.color), 0.22);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: shotAngle, weapon: meta.id });
}

export function fireContinuousBeamTick(world: World, player: PlayerEntity, meta: WeaponMeta): void {
  const plan = beginCommittedShot(world, player, meta.id, meta.manaCost);
  if (!plan) {
    player.beamHeat = Math.max(0, player.beamHeat - 0.2);
    return;
  }

  const shotAngle = plan.commit.aimAngle;
  const dirX = Math.cos(shotAngle);
  const dirY = Math.sin(shotAngle);
  const muzzleX = player.x + dirX * (player.radius + 9);
  const muzzleY = player.y + dirY * (player.radius + 9);
  const maxRange = meta.id === 'beam_laser' ? 660 : 560;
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
  let bestEnemy: EnemyEntity | null = null;
  let bestT = wallDist;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const toEx = e.x - muzzleX;
    const toEy = e.y - muzzleY;
    const proj = toEx * dirX + toEy * dirY;
    if (proj < 0 || proj > bestT) continue;
    const perpSq = toEx * toEx + toEy * toEy - proj * proj;
    if (perpSq <= (e.radius + 9) ** 2) {
      bestT = proj;
      bestEnemy = e;
    }
  }

  const bounces = player.synergies.ricochet + getExtraBouncesFromRelics(player);
  const baseDmg = getEffectiveWeaponBaseDamage(player, meta.id, getFurnaceWeaponMult(world));
  const heatMult = 1 + player.beamHeat * 1.1;
  const tickDmg = Math.max(4, Math.round(baseDmg * heatMult * plan.damageMult));

  if (bestEnemy) {
    endX = bestEnemy.x;
    endY = bestEnemy.y;
    world.damageEnemy(bestEnemy, tickDmg, dirX * 26, dirY * 26, true, { x: muzzleX, y: muzzleY, dirX, dirY, kind: 'shot' });
  } else {
    tryHitStoryRoomTargetWithSegment(world, muzzleX, muzzleY, endX, endY, 9);
  }
  if (bestEnemy) {
    triggerDirectHitRelics(world, player, bestEnemy, tickDmg, dirX, dirY, bounces, plan.overcharged);
    world.shotsHit += 1;
    world.spawnParticles(endX, endY, avoidDangerHue(meta.color), 3, 155, [1.8, 3.6]);

    // prism_matrix refracts 2 secondary beams that Mark enemies!
    if (meta.id === 'prism_matrix') {
      bestEnemy.markTimer = Math.max(bestEnemy.markTimer ?? 0, 2.5);
      let refracts = 0;
      for (let i = 0; i < world.enemies.length && refracts < 2; i++) {
        const other = world.enemies[i];
        if (other.dying || other.id === bestEnemy.id) continue;
        if (Math.hypot(other.x - bestEnemy.x, other.y - bestEnemy.y) <= 230) {
          refracts += 1;
          other.markTimer = Math.max(other.markTimer ?? 0, 2.5);
          spawnChainArc(world, bestEnemy.x, bestEnemy.y, other.x, other.y, '#7dd3fc', 2.8, 0.11);
          world.damageEnemy(other, Math.max(4, Math.round(tickDmg * 0.7)), 0, 0, false);
        }
      }
    }
  } else {
    if (meta.id === 'prism_matrix' && canSpawnRelicProjectile(world) && tryConsumeRelicProc(world, player, 'prism_wall_split', 0.24)) {
      const reflAng = shotAngle + Math.PI * 0.72;
      world.spawnProjectile({
        owner: 'player', kind: 'bolt', x: endX - dirX * 8, y: endY - dirY * 8,
        vx: Math.cos(reflAng) * 760, vy: Math.sin(reflAng) * 760,
        radius: 4.0, damage: Math.max(8, Math.round(tickDmg * 1.1)), manaRefund: 0,
        maxLife: 0.55, pierceLeft: 0, bouncesLeft: 1 + bounces, isSplitChild: true, relicGen: 1, color: '#38bdf8',
      });
    }
    for (let i = 0; i < world.hazards.length; i++) {
      const h = world.hazards[i];
      if (h.detonated) continue;
      const toHx = h.x - muzzleX;
      const toHy = h.y - muzzleY;
      const proj = toHx * dirX + toHy * dirY;
      if (proj >= 0 && proj <= wallDist && toHx * toHx + toHy * toHy - proj * proj <= (h.radius + 7) ** 2) {
        endX = h.x;
        endY = h.y;
        world.damageHazard(h, tickDmg);
        break;
      }
    }
  }

  world.shotsFired += 1;
  commitRangedShotAfterFire(player, meta.id, getEffectiveFireCooldown(player, getEffectiveWeaponBaseCooldown(player, meta.id)));
  world.spawnBeamFlash(muzzleX, muzzleY, endX, endY, avoidDangerHue(meta.color), 4.2 + player.beamHeat * 4.8, 0.095);
  world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: shotAngle, weapon: meta.id });
}

/**
 * Updates Charge ('cryo_bow', 'railgun', 'brimstone_eye') and Continuous Beam
 * ('beam_laser', 'prism_matrix') primary weapons. Returns true if the active weapon
 * uses one of these mechanics.
 */
export function updateChargeAndBeamWeapons(
  world: World,
  meta: WeaponMeta,
  snap: InputSnapshot,
  wantsFire: boolean,
  dt: number,
): boolean {
  const player = world.player;
  if (meta.mechanic !== 'charge' && meta.mechanic !== 'beam') {
    player.weaponCharging = false;
    player.weaponCharge = 0;
    player.beamHeat = Math.max(0, player.beamHeat - dt * 2.5);
    return false;
  }

  if (meta.mechanic === 'charge') {
    if (getWeaponCooldown(player, meta.id) > 0) {
      player.weaponCharging = false;
      player.weaponCharge = 0;
      return true;
    }
    if ((snap.primaryHeld || wantsFire) && !ensureRoundReady(world, player, meta.id)) {
      player.weaponCharging = false;
      player.weaponCharge = 0;
      return true;
    }
    const chargeSec = Math.max(0.25, meta.chargeTimeSec ?? 0.75);
    if (snap.primaryHeld) {
      player.weaponCharging = true;
      player.weaponCharge = Math.min(1, player.weaponCharge + dt / chargeSec);
    } else if (player.weaponCharging || wantsFire) {
      const level = player.weaponCharging ? player.weaponCharge : 0.28;
      player.weaponCharging = false;
      player.weaponCharge = 0;
      fireChargedWeapon(world, player, meta, level);
    }
    return true;
  }

  // Continuous beam
  if (wantsFire || snap.primaryHeld) {
    player.beamHeat = Math.min(1, player.beamHeat + dt * 0.72);
    player.beamTickAccum -= dt;
    if (player.beamTickAccum <= 0) {
      player.beamTickAccum = getEffectiveFireCooldown(player, getEffectiveWeaponBaseCooldown(player, meta.id));
      fireContinuousBeamTick(world, player, meta);
    }
  } else {
    // beam_laser unique thermal vent snap: releasing at >= 88% heat vents a scorched thermal pulse
    if (meta.id === 'beam_laser' && player.beamHeat >= 0.88 && tryConsumeRelicProc(world, player, 'laser_thermal_snap', 0.8)) {
      const dx = Math.cos(player.aimAngle);
      const dy = Math.sin(player.aimAngle);
      const snapX = player.x + dx * 180;
      const snapY = player.y + dy * 180;
      world.detonateExplosion(snapX, snapY, 96, Math.round(getEffectiveWeaponBaseDamage(player, meta.id, getFurnaceWeaponMult(world)) * 2.4), 0, 'explosive', false);
      world.spawnFloatingText(player.x, player.y - 34, 'PURGA LÁSER', '#f97316', 'callout', 0.95);
      player.beamHeat = 0;
    } else {
      player.beamHeat = Math.max(0, player.beamHeat - dt * 1.8);
    }
    player.beamTickAccum = 0;
  }
  return true;
}
