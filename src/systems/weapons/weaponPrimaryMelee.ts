import { avoidDangerHue, HEAL_HEX, PLAYER_SLASH_HEX } from '../../data/visualPalette';
import { getFurnaceWeaponMult } from '../furnace';
import { tryConsumeRoomCombatHeal } from '../../core/combat/combatCaps';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import type { WeaponMeta } from '../../data/weapons';
import { cutCorpsesInMeleeArc, isLevantado } from '../corpseRising';
import { breakOverchargeShieldOnCounter } from '../enemyAI/eliteActiveAffixes';
import { checkChannelInterruptOnHit } from '../enemyAI/verbCounterplayHooks';
import { markEnemyDisplaced } from '../systemicInterconnect';
import {
  canSpawnRelicProjectile,
  getEffectiveFireCooldown,
  spawnChainArc,
  spawnStatusZoneCapped,
} from '../RelicSystem';
import { decoratePlayerProjectile, prepareShotWithRelics } from '../relicCombatHooks';
import { grantAggressiveVitalityTrickle, MP_ECONOMY_CONFIG, openStrictParryWindow } from './combatCommitmentAndParry';
import { damageRegionSecretWallInBlast } from '../worldRegionCollision';
import { normalizeAngleDiff } from './weaponBallistics';
import { tryHitStoryRoomTargetWithArc } from '../storyRoomSystem';
import { triggerDirectHitRelics } from './weaponChargeAndBeam';
import { getEffectiveWeaponBaseCooldown, getEffectiveWeaponBaseDamage, setWeaponCooldown } from './weaponStats';
import { profileOf } from '../../core/rpg/squadLoadout';

export function firePrimaryMeleeWeapon(
  world: World,
  player: PlayerEntity,
  meta: WeaponMeta,
  dirX: number,
  dirY: number,
  bounces: number,
  pierce: number,
): void {
  // Only the third hit costs MP. Without enough of it, the swing still lands as a normal hit.
  const comboStep = player.meleeComboStep;
  const plan = prepareShotWithRelics(world, player, comboStep === 2 ? meta.manaCost : 0);
  const canFinish = plan.manaCost <= 0 || world.spendMana(plan.manaCost);
  const step = comboStep === 2 && !canFinish ? 1 : comboStep;
  player.meleeComboStep = ((comboStep + 1) % 3) as 0 | 1 | 2;
  player.meleeComboResetTimer = 1.15;

  const baseDmg = getEffectiveWeaponBaseDamage(player, meta.id, getFurnaceWeaponMult(world));
  const stepDmgMult = step === 2 ? 1.45 : step === 1 ? 1.08 : 0.94;
  const finalDmg = Math.round(baseDmg * stepDmgMult * plan.damageMult);

  const baseRange =
    meta.id === 'astral_lance' ? 162 : meta.id === 'abyssal_whip' ? 148 : meta.id === 'cryo_halberd' ? 132 : 112;
  const range = step === 2 ? Math.round(baseRange * 1.24) : baseRange;
  const arcHalf =
    meta.id === 'astral_lance'
      ? 0.62
      : meta.id === 'abyssal_whip'
        ? 1.55
        : meta.id === 'rust_cleaver'
          ? (step === 2 ? 1.62 : 1.28) // Widest parry-counter arc (+22%)
          : step === 2
            ? 1.45
            : 1.05;
  const slashAngle = player.aimAngle + (step === 0 ? -0.14 : step === 1 ? 0.14 : 0);

  const swingColor = avoidDangerHue(meta.color, PLAYER_SLASH_HEX);
  world.spawnSlashEffect(player.x, player.y, slashAngle, range, arcHalf * 2, swingColor);
  world.addFloorDecal(
    player.x + dirX * (range * 0.45),
    player.y + dirY * (range * 0.45),
    'slash',
    swingColor,
    step === 2 ? 28 : 20,
    0.26,
  );
  world.spawnDirectionalParticles(
    player.x + dirX * (range * 0.55),
    player.y + dirY * (range * 0.55),
    dirX,
    dirY,
    swingColor,
    step === 2 ? 12 : 7,
    240,
  );

  if (meta.id === 'voltaic_katana' || meta.id === 'plague_claws' || meta.id === 'astral_lance') {
    player.vx += dirX * (step === 2 ? 220 : 140);
    player.vy += dirY * (step === 2 ? 220 : 140);
  }

  let hits = 0;
  let firstHitEnemy: EnemyEntity | null = null;
  tryHitStoryRoomTargetWithArc(world, player.x, player.y, player.aimAngle, range, arcHalf);
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > range + e.radius) continue;
    const ang = Math.atan2(dy, dx);
    if (dist <= player.radius + e.radius + 14 || Math.abs(normalizeAngleDiff(ang, player.aimAngle)) <= arcHalf) {
      hits += 1;
      if (!firstHitEnemy) firstHitEnemy = e;
      const nx = dist > 0.1 ? dx / dist : dirX;
      const ny = dist > 0.1 ? dy / dist : dirY;
      // Abyssal Whip yanks enemies inward; other melee weapons knock back
      const knock = meta.id === 'abyssal_whip' ? -240 : meta.id === 'furnace_hammer' ? 380 : 250;
      breakOverchargeShieldOnCounter(world, e);
      // Astral Lance tipper sweet-spot: outer 45% of thrust triggers guaranteed reflex crit + MP refund
      const isLanceTipper = meta.id === 'astral_lance' && dist >= range * 0.55;
      if (isLanceTipper) {
        e.reflexWindowTimer = Math.max(e.reflexWindowTimer, 0.25);
        world.restoreMana(8, false);
      }
      // Cryo Halberd shatters already-frozen targets (+10 MP & Fracture)
      if (meta.id === 'cryo_halberd' && e.freezeTimer > 0.2) {
        e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.0);
        world.restoreMana(10, false);
        world.spawnFloatingText(e.x, e.y - 24, '¡QUIEBRE GÉLIDO!', '#7dd3fc', 'callout', 0.9);
      }
      world.damageEnemy(e, finalDmg, nx * knock, ny * knock, true, { x: player.x, y: player.y, dirX: nx, dirY: ny, kind: 'melee' });
      if (step === 2 && !e.dying) {
        checkChannelInterruptOnHit(world, player, e, finalDmg, true);
      }
      if (meta.id === 'cryo_halberd') e.freezeTimer = Math.max(e.freezeTimer, 2.8);
      if (meta.id === 'plague_claws') {
        const wasPoisoned = e.poisonTimer > 0.2;
        e.poisonTimer = Math.max(e.poisonTimer, 3.8);
        if (step === 2 && wasPoisoned) {
          world.detonateExplosion(e.x, e.y, 76, Math.round(finalDmg * 0.6), 0, 'poison', false);
        }
      }
      if (meta.id === 'abyssal_whip') {
        e.bleedTimer = Math.max(e.bleedTimer ?? 0, 3.6);
        markEnemyDisplaced(world, e, 'abyssal_whip', player.slot);
        if (step === 2 && e.attackState === 'windup' && !e.isBoss) {
          e.attackState = 'recovery';
          e.attackTimer = 0.45;
          world.spawnFloatingText(e.x, e.y - 24, '¡INTERRUMPIDO!', '#22d3ee', 'damage', 0.92);
        }
      }
      // Reaper Scythe 3rd-hit Execute Harvester (<= 22% HP non-boss execute + 16 MP)
      if (meta.id === 'reaper_scythe' && step === 2 && !e.dying && e.hp > 0) {
        if (!e.isBoss && e.hp / Math.max(1, e.maxHp) <= 0.22) {
          world.damageEnemy(e, e.hp + 99, nx * 180, ny * 180, false);
          if (!isLevantado(e)) {
            world.restoreMana(16, true);
            world.spawnFloatingText(e.x, e.y - 26, '¡SEGADO! +16 MP', '#38bdf8', 'reward', 1.04);
          }
        } else if (e.isBoss) {
          e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.0);
        }
      }
      if (meta.id === 'rust_cleaver' && step === 2) {
        e.fractureTimer = Math.max(e.fractureTimer ?? 0, 2.8);
      }
      triggerDirectHitRelics(world, player, e, finalDmg, dirX, dirY, bounces, plan.overcharged);
    }
  }
  cutCorpsesInMeleeArc(world, player, range, arcHalf, 14);

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    const dist = Math.hypot(h.x - player.x, h.y - player.y);
    const ang = Math.atan2(h.y - player.y, h.x - player.x);
    if (dist <= range + h.radius && Math.abs(normalizeAngleDiff(ang, player.aimAngle)) <= arcHalf) {
      world.damageHazard(h, finalDmg);
    }
  }

  const parryRes = openStrictParryWindow(world, player, range, arcHalf, finalDmg, profileOf(world, player).masteries.blade_melee?.rank ?? 0);
  const deflected = parryRes.deflectedNow;
  if (meta.id === 'voltaic_katana' && (step === 2 || deflected > 0)) {
    player.dashCooldownTimer = Math.max(0, player.dashCooldownTimer - 0.4);
  }
  if (meta.id === 'rust_cleaver' && deflected > 0) {
    // Parry-Counter Cleaver immediately fires a rebounding fracture shockwave
    world.spawnProjectile({
      owner: 'player', kind: 'slash_wave', x: player.x + dirX * 26, y: player.y + dirY * 26,
      vx: dirX * 820, vy: dirY * 820, radius: 18, damage: Math.round(finalDmg * 0.9),
      manaRefund: 0, maxLife: 0.72, pierceLeft: 2 + pierce, bouncesLeft: 2 + bounces, color: '#fde047',
    });
  }

  if (step === 2 || player.synergies.phantomSlash || meta.id === 'astral_lance') {
    const wave = world.spawnProjectile({
      owner: 'player',
      kind: 'slash_wave',
      x: player.x + dirX * 26,
      y: player.y + dirY * 26,
      vx: dirX * (meta.id === 'astral_lance' ? 920 : 780),
      vy: dirY * (meta.id === 'astral_lance' ? 920 : 780),
      radius: step === 2 ? 19 : 14,
      damage: Math.round(finalDmg * 0.72),
      manaRefund: 0,
      maxLife: meta.id === 'astral_lance' ? 0.62 : 0.48,
      pierceLeft: (meta.pierce ?? 2) + pierce,
      bouncesLeft: bounces,
      color: PLAYER_SLASH_HEX,
    });
    decoratePlayerProjectile(player, wave, plan.overcharged);
  }

  if (meta.id === 'voltaic_katana' && firstHitEnemy) {
    let jumps = meta.chainCount ?? 2;
    let cx = firstHitEnemy.x;
    let cy = firstHitEnemy.y;
    for (let i = 0; i < world.enemies.length && jumps > 0; i++) {
      const cand = world.enemies[i];
      if (cand.dying || cand.id === firstHitEnemy.id) continue;
      if (Math.hypot(cand.x - cx, cand.y - cy) <= 200) {
        jumps -= 1;
        spawnChainArc(world, cx, cy, cand.x, cand.y, '#38bdf8', 3.2, 0.18);
        world.damageEnemy(cand, Math.max(12, Math.round(finalDmg * 0.65)), 0, 0, false);
        cx = cand.x;
        cy = cand.y;
      }
    }
  }

  if (meta.id === 'furnace_hammer' || step === 2) {
    damageRegionSecretWallInBlast(
      world,
      player.x + dirX * (range * 0.65),
      player.y + dirY * (range * 0.65),
      Math.max(56, range * 0.6),
      meta.id === 'furnace_hammer' ? 'explosive' : 'heavy',
    );
  }
  if (meta.id === 'furnace_hammer' && step === 2) {
    const ventedHeat = player.triggerHeat ?? 0;
    if (ventedHeat > 0.1) player.triggerHeat = 0;
    const fx = player.x + dirX * (range * 0.65);
    const fy = player.y + dirY * (range * 0.65);
    const slamRadius = Math.round((meta.splashRadius ?? 94) * (1 + ventedHeat * 0.45));
    world.detonateExplosion(fx, fy, slamRadius, Math.round(finalDmg * (0.75 + ventedHeat * 0.3)), 0, 'explosive', true);
    spawnStatusZoneCapped(world, {
      kind: 'fire',
      x: fx,
      y: fy,
      radius: 68,
      life: 2.8,
      maxLife: 2.8,
      dps: 22,
      tickAccum: 0,
      ownerSlot: player.slot,
    });
  }

  if (meta.id === 'cryo_halberd' && step === 2 && canSpawnRelicProjectile(world)) {
    for (const off of [-0.28, 0.28]) {
      const a = player.aimAngle + off;
      world.spawnProjectile({
        owner: 'player',
        kind: 'cryo_arrow',
        x: player.x + Math.cos(a) * 24,
        y: player.y + Math.sin(a) * 24,
        vx: Math.cos(a) * 860,
        vy: Math.sin(a) * 860,
        radius: 5,
        damage: Math.round(finalDmg * 0.55),
        manaRefund: 0,
        maxLife: 0.45,
        pierceLeft: 0,
        bouncesLeft: 0,
        isSplitChild: true,
        relicGen: 1,
        color: '#7dd3fc',
      });
    }
  }

  if (meta.id === 'reaper_scythe' && hits > 0 && player.hp < player.maxHp) {
    player.bloodStrain += hits;
    if (player.bloodStrain >= 8) {
      player.bloodStrain = 0;
      tryConsumeRoomCombatHeal(world, player, 1, '+1 HP SEGADORA', HEAL_HEX);
    }
  }

  if (hits > 0) {
    world.shotsHit += 1;
    world.restoreMana(hits * MP_ECONOMY_CONFIG.meleeHitManaGain, true);
    if (step === 2) {
      grantAggressiveVitalityTrickle(world, player, 'finisher');
    }
  }

  world.shotsFired += 1;
  setWeaponCooldown(player, meta.id, getEffectiveFireCooldown(player, getEffectiveWeaponBaseCooldown(player, meta.id)));
  player.squashX = 1.18;
  player.squashY = 0.84;
  player.scaleX = 1.18;
  player.scaleY = 0.84;
  player.recoilKick = step === 2 ? -4.5 : -2.8;
  world.bus.emit('meleeSwung', { x: player.x, y: player.y, angle: player.aimAngle, hits, deflected });
  world.bus.emit('shotFired', { x: player.x, y: player.y, angle: player.aimAngle, weapon: meta.id });
}
