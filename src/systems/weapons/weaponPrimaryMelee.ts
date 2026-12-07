import { computeCappedHitManaRefund, tryConsumeRoomCombatHeal } from '../../core/combat/combatCaps';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { getEffectiveWeaponBaseCooldown, getEffectiveWeaponBaseDamage, type WeaponMeta } from '../../data/weapons';
import { breakOverchargeShieldOnCounter } from '../enemyAI/eliteActiveAffixes';
import {
  canSpawnRelicProjectile,
  getEffectiveFireCooldown,
  spawnChainArc,
  spawnStatusZoneCapped,
} from '../RelicSystem';
import { decoratePlayerProjectile, prepareShotWithRelics } from '../relicCombatHooks';
import { onMeleeDeflectRelics } from '../relicMobilityHooks';
import { normalizeAngleDiff } from './weaponBallistics';
import { triggerDirectHitRelics } from './weaponChargeAndBeam';

export function firePrimaryMeleeWeapon(
  world: World,
  player: PlayerEntity,
  meta: WeaponMeta,
  dirX: number,
  dirY: number,
  bounces: number,
  pierce: number,
): void {
  const plan = prepareShotWithRelics(world, player, meta.manaCost);
  if (plan.manaCost > 0 && !world.spendMana(plan.manaCost)) {
    player.relicShots = Math.max(0, player.relicShots - 1);
    return;
  }

  const step = player.meleeComboStep;
  player.meleeComboStep = ((step + 1) % 3) as 0 | 1 | 2;
  player.meleeComboResetTimer = 1.15;

  const baseDmg = getEffectiveWeaponBaseDamage(player, meta.id);
  const stepDmgMult = step === 2 ? 1.45 : step === 1 ? 1.08 : 0.94;
  const finalDmg = Math.round(baseDmg * stepDmgMult * plan.damageMult);

  const baseRange =
    meta.id === 'astral_lance' ? 162 : meta.id === 'abyssal_whip' ? 148 : meta.id === 'cryo_halberd' ? 132 : 112;
  const range = step === 2 ? Math.round(baseRange * 1.24) : baseRange;
  const arcHalf =
    meta.id === 'astral_lance' ? 0.62 : meta.id === 'abyssal_whip' ? 1.55 : step === 2 ? 1.45 : 1.05;
  const slashAngle = player.aimAngle + (step === 0 ? -0.14 : step === 1 ? 0.14 : 0);

  world.spawnSlashEffect(player.x, player.y, slashAngle, range, arcHalf * 2, meta.color);
  world.addFloorDecal(
    player.x + dirX * (range * 0.45),
    player.y + dirY * (range * 0.45),
    'slash',
    meta.color,
    step === 2 ? 28 : 20,
    0.26,
  );
  world.spawnDirectionalParticles(
    player.x + dirX * (range * 0.55),
    player.y + dirY * (range * 0.55),
    dirX,
    dirY,
    meta.color,
    step === 2 ? 12 : 7,
    240,
  );

  if (meta.id === 'voltaic_katana' || meta.id === 'plague_claws' || meta.id === 'astral_lance') {
    player.vx += dirX * (step === 2 ? 220 : 140);
    player.vy += dirY * (step === 2 ? 220 : 140);
  }

  let hits = 0;
  let firstHitEnemy: EnemyEntity | null = null;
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
      const knock = meta.id === 'furnace_hammer' ? 380 : 250;
      breakOverchargeShieldOnCounter(world, e);
      world.damageEnemy(e, finalDmg, nx * knock, ny * knock, true);
      if (meta.id === 'cryo_halberd') e.freezeTimer = Math.max(e.freezeTimer, 2.8);
      if (meta.id === 'plague_claws') e.poisonTimer = Math.max(e.poisonTimer, 3.8);
      triggerDirectHitRelics(world, player, e, finalDmg, dirX, dirY, bounces, plan.overcharged);
    }
  }

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    const dist = Math.hypot(h.x - player.x, h.y - player.y);
    const ang = Math.atan2(h.y - player.y, h.x - player.x);
    if (dist <= range + h.radius && Math.abs(normalizeAngleDiff(ang, player.aimAngle)) <= arcHalf) {
      world.damageHazard(h, finalDmg);
    }
  }

  let deflected = 0;
  const canDeflect =
    step === 2 || meta.id === 'reaper_scythe' || meta.id === 'rust_cleaver' || meta.id === 'abyssal_whip';
  if (canDeflect) {
    world.projectiles.forEachActive((proj) => {
      if (proj.owner !== 'enemy') return;
      const dx = proj.x - player.x;
      const dy = proj.y - player.y;
      if (Math.hypot(dx, dy) <= range + proj.radius + 10) {
        if (Math.abs(normalizeAngleDiff(Math.atan2(dy, dx), player.aimAngle)) <= arcHalf + 0.25) {
          deflected += 1;
          world.spawnParticles(proj.x, proj.y, '#fef08a', 5, 165, [2, 3.6]);
          world.projectiles.release(proj);
        }
      }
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
      color: meta.color,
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

  if (meta.id === 'furnace_hammer' && step === 2) {
    const fx = player.x + dirX * (range * 0.65);
    const fy = player.y + dirY * (range * 0.65);
    world.detonateExplosion(fx, fy, meta.splashRadius ?? 94, Math.round(finalDmg * 0.75), 0, 'explosive', true);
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

  if ((meta.id === 'reaper_scythe' || meta.id === 'abyssal_whip') && hits > 0 && player.hp < player.maxHp) {
    player.bloodStrain += hits;
    if (player.bloodStrain >= 8) {
      player.bloodStrain = 0;
      tryConsumeRoomCombatHeal(world, player, 1, '+1 HP ROBO VITAL', '#f43f5e');
    }
  }

  if (hits > 0) {
    world.shotsHit += 1;
    const refunded = computeCappedHitManaRefund(player, hits * meta.manaRefund, meta.manaCost, false);
    if (refunded > 0) world.restoreMana(refunded, false);
  }
  if (deflected > 0) {
    world.restoreMana(deflected * 4, false);
    world.spawnFloatingText(player.x, player.y - 34, '¡PARRY!', '#fde047', 0.95);
    onMeleeDeflectRelics(world, player, deflected);
  }

  world.shotsFired += 1;
  player.weaponCooldownTimer = getEffectiveFireCooldown(player, getEffectiveWeaponBaseCooldown(player, meta.id));
  player.squashX = 1.18;
  player.squashY = 0.84;
  player.scaleX = 1.18;
  player.scaleY = 0.84;
  player.recoilKick = step === 2 ? -4.5 : -2.8;
  world.bus.emit('meleeSwung', { x: player.x, y: player.y, angle: player.aimAngle, hits, deflected });
  world.bus.emit('shotFired', { x: player.x, y: player.y, angle: player.aimAngle, weapon: meta.id });
}
