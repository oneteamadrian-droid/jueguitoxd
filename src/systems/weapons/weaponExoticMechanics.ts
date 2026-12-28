import { avoidDangerHue } from '../../data/visualPalette';
import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity, TurretPodEntity } from '../../core/types';
import type { World } from '../../core/World';
import { SYNERGY_COMBAT_VALUES } from '../../data/synergyBalance';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import { getTurretEffectiveOverdriveBonus } from '../coopSynergyAndRescue';
import { isEchoWavering } from '../echoWavering';
import {
  canSpawnRelicProjectile,
  getEffectiveFireCooldown,
  getExtraBouncesFromRelics,
  getExtraPierceFromRelics,
  getRelicCount,
  spawnChainArc,
  spawnStatusZoneCapped,
} from '../RelicSystem';
import { decoratePlayerProjectile, prepareShotWithRelics, type ShotRelicPlan } from '../relicCombatHooks';
import { getVaporConductorChainBonus } from '../systemicInterconnect';
import {
  commitRangedShotAfterFire,
  evaluateRangedShotCommitment,
  type CommittedShotModifiers,
} from './combatCommitmentAndParry';
import {
  getEffectiveWeaponBaseCooldown,
  getEffectiveWeaponBaseDamage,
  setWeaponCooldown,
  type WeaponFireContext,
  type WeaponFireHandler,
} from './weaponStats';

export const MAX_TURRETS_PER_PLAYER = 2;

export type ExoticStandardWeaponId =
  | 'blood_siphon'
  | 'sacrificial_chalice'
  | 'turret_pod'
  | 'hive_launcher'
  | 'chakram'
  | 'void_harvester'
  | 'acid_lobber'
  | 'clockwork_bomb'
  | 'sawblade'
  | 'flamethrower'
  | 'singularity'
  | 'tesla_staff'
  | 'gauss_repeater';

type CommittedExoticPlan = ShotRelicPlan & { commit: CommittedShotModifiers };
type ExoticShotPayload = WeaponFireContext & { plan: CommittedExoticPlan; dmg: number; aimAngle: number };

function tryBeginExoticShot(
  world: World,
  player: PlayerEntity,
  weaponId: ExoticStandardWeaponId,
  baseManaCost: number,
): CommittedExoticPlan | null {
  const commit = evaluateRangedShotCommitment(world, player, weaponId, baseManaCost);
  const plan = prepareShotWithRelics(world, player, commit.manaCost);
  if (plan.manaCost > 0 && !world.spendMana(plan.manaCost)) {
    player.relicShots = Math.max(0, player.relicShots - 1);
    return null;
  }
  plan.damageMult *= commit.damageMult;
  return { ...plan, commit };
}

function applyRecoilSquash(player: PlayerEntity, sx: number, sy: number, recoil: number): void {
  player.squashX = sx;
  player.squashY = sy;
  player.scaleX = sx;
  player.scaleY = sy;
  player.recoilKick = recoil;
}

function withExoticRangedShot(executor: (payload: ExoticShotPayload) => void): WeaponFireHandler {
  return (ctx: WeaponFireContext): void => {
    const { world, player, meta, muzzleX, muzzleY } = ctx;
    const plan = tryBeginExoticShot(world, player, meta.id as ExoticStandardWeaponId, meta.manaCost);
    if (!plan) return;

    const aimAngle = plan.commit.aimAngle;
    const shotDirX = Math.cos(aimAngle);
    const shotDirY = Math.sin(aimAngle);
    const baseDmg = getEffectiveWeaponBaseDamage(player, meta.id);
    const dmg = Math.round(baseDmg * plan.damageMult);
    const cd = getEffectiveFireCooldown(player, getEffectiveWeaponBaseCooldown(player, meta.id));

    executor({ ...ctx, dirX: shotDirX, dirY: shotDirY, aimAngle, plan, dmg });

    const impact = getWeaponImpact(meta.id);
    world.shotsFired += 1;
    setWeaponCooldown(player, meta.id, cd);
    commitRangedShotAfterFire(player, meta.id, cd);
    applyRecoilSquash(player, impact.squashX, impact.squashY, +(impact.recoilKick * plan.commit.recoilMult).toFixed(2));
    if (impact.bodyPushSpeed > 0) {
      player.vx -= shotDirX * impact.bodyPushSpeed * plan.commit.recoilMult;
      player.vy -= shotDirY * impact.bodyPushSpeed * plan.commit.recoilMult;
    }
    world.spawnMuzzleFlash(muzzleX, muzzleY, aimAngle, impact.flashColor, impact.flashRadius, impact.flashLifeSec, meta.id);
    world.spawnDirectionalParticles(muzzleX, muzzleY, shotDirX, shotDirY, avoidDangerHue(meta.color), 6, 200);
    world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: aimAngle, weapon: meta.id });
  };
}

const fireBloodSiphonWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  // Precision Arterial Injector: every 5th needle vents an explosive lifesteal siphon needle
  player.bloodStrain += 1;
  let bloodEmpowered = false;
  let shotDmg = dmg;
  if (player.bloodStrain >= 5) {
    player.bloodStrain = 0;
    bloodEmpowered = true;
    if (player.hp > 1) {
      player.hp -= 1;
      shotDmg = Math.round(shotDmg * 1.45);
      world.spawnFloatingText(player.x, player.y - 32, 'AGUJA ARTERIAL (-1 HP)', '#be123c', 'damage', 0.95);
    }
  }
  const speed = meta.projectileSpeed ?? 940;
  const p = world.spawnProjectile({
    owner: 'player', kind: 'blood_bolt', x: muzzleX, y: muzzleY,
    vx: Math.cos(aimAngle) * speed, vy: Math.sin(aimAngle) * speed,
    radius: (bloodEmpowered ? 7.6 : 6.2) * plan.radiusMult,
    damage: shotDmg, shotManaCost: plan.manaCost, manaRefund: 0,
    maxLife: 1.15, pierceLeft: (meta.pierce ?? 1) + pierce + (bloodEmpowered ? 1 : 0), bouncesLeft: bounces,
    explosiveOnHit: bloodEmpowered || plan.overcharged, color: meta.color,
  });
  decoratePlayerProjectile(player, p, plan.overcharged);
});

const fireSacrificialChaliceWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  // Ritual Blood Nova Chalice: every 4th blast sacrifices 1 HP to erupt a crimson nova & ritual fire pool.
  // At 1 HP, never self-kills: consumes 0 HP and fires in "dry mode" (normal shot only, empty-chalice warning).
  player.bloodStrain += 1;
  let ritualBurst = false;
  if (player.bloodStrain >= 4) {
    player.bloodStrain = 0;
    if (player.hp >= 2) {
      ritualBurst = true;
      player.hp -= 1;
      world.detonateExplosion(player.x, player.y, 128, Math.round(dmg * 1.55), 0, 'explosive', false);
      spawnStatusZoneCapped(world, {
        kind: 'fire', x: player.x, y: player.y, radius: 88, life: 3.6, maxLife: 3.6,
        dps: 22, tickAccum: 0, ownerSlot: player.slot,
      });
      world.spawnFloatingText(player.x, player.y - 34, 'NOVA RITUAL (-1 HP)', '#e11d48', 'damage', 1.0);
    } else {
      player.chaliceDryCueTimer = 1.15;
      world.spawnFloatingText(player.x, player.y - 36, 'CÁLIZ VACÍO (1 HP)', '#94a3b8', 'warning', 0.98);
      world.spawnParticles(muzzleX, muzzleY, '#94a3b8', 6, 110, [1.8, 3.0]);
      world.bus.emit('chaliceDryFire', { slot: player.slot, x: player.x, y: player.y });
    }
  }
  const count = meta.pellets ?? 3;
  const spread = meta.spread ?? 0.42;
  const speed = meta.projectileSpeed ?? 780;
  for (let i = 0; i < count; i++) {
    const ang = aimAngle + (i / (count - 1) - 0.5) * spread;
    const p = world.spawnProjectile({
      owner: 'player', kind: 'blood_bolt', x: muzzleX, y: muzzleY,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      radius: 5.8 * plan.radiusMult, damage: ritualBurst ? Math.round(dmg * 1.25) : dmg,
      shotManaCost: plan.manaCost, manaRefund: 0, maxLife: 0.72,
      pierceLeft: pierce, bouncesLeft: bounces, explosiveOnHit: plan.overcharged, color: meta.color,
    });
    decoratePlayerProjectile(player, p, plan.overcharged);
  }
});

const fireTurretPodWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, dirX, dirY, dmg }) => {
  const owned = world.turrets.filter((t) => t.ownerSlot === player.slot);
  if (owned.length >= MAX_TURRETS_PER_PLAYER) {
    const idx = world.turrets.indexOf(owned[0]);
    if (idx >= 0) world.turrets.splice(idx, 1);
  }
  const wall = ARENA_CONFIG.wallThickness + 24;
  const tx = Math.max(wall, Math.min(world.room.width - wall, player.x + dirX * 36));
  const ty = Math.max(wall, Math.min(world.room.height - wall, player.y + dirY * 36));
  const lifeMult = Math.max(0.5, player.buildSnapshot?.turretLifeMult ?? 1);
  const rateMult = Math.max(0.5, player.buildSnapshot?.turretFireRateMult ?? 1);
  const turretLife = +(11.0 * lifeMult).toFixed(2);
  const turret: TurretPodEntity = {
    id: world.allocId(), ownerSlot: player.slot, weaponId: meta.id, x: tx, y: ty,
    aimAngle, life: turretLife, maxLife: turretLife,
    fireCooldown: 0.14, fireInterval: +(0.34 / rateMult).toFixed(3), damage: dmg, color: avoidDangerHue(meta.color),
  };
  world.turrets.push(turret);
  world.spawnShockwave(tx, ty, 46, avoidDangerHue(meta.color), 0.25);
  world.spawnFloatingText(tx, ty - 24, 'CENTINELA ACTIVO', meta.color, 'callout', 0.88);
});

const fireHiveLauncherWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  // Bio-Swarm Brood Pod: launches toxic homing spores (kind 'bolt' tinted toxic, NOT stinger needles)
  // and immediately seeds a corrosive spore cloud around already-poisoned enemies in front
  const count = meta.pellets ?? 3;
  const spread = meta.spread ?? 0.45;
  const speed = meta.projectileSpeed ?? 640;
  for (let i = 0; i < count; i++) {
    const ang = aimAngle + (i / (count - 1) - 0.5) * spread;
    const p = world.spawnProjectile({
      owner: 'player', kind: 'bolt', x: muzzleX, y: muzzleY,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      radius: 5.8 * plan.radiusMult, damage: dmg, shotManaCost: plan.manaCost, manaRefund: 0,
      maxLife: 1.25, pierceLeft: pierce, bouncesLeft: bounces, color: '#a3e635',
    });
    p.relicTint = '#84cc16';
    decoratePlayerProjectile(player, p, plan.overcharged);
  }
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dying && e.poisonTimer > 0 && Math.hypot(e.x - player.x, e.y - player.y) <= 360) {
      spawnStatusZoneCapped(world, {
        kind: 'poison', x: e.x, y: e.y, radius: 64, life: 3.0, maxLife: 3.0, ownerSlot: player.slot,
      });
      break;
    }
  }
});

const fireBoomerangWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  const isVoid = meta.id === 'void_harvester';
  const count = isVoid ? 2 : 1;
  const speed = meta.projectileSpeed ?? 720;
  for (let i = 0; i < count; i++) {
    const ang = aimAngle + (isVoid ? (i === 0 ? -0.22 : 0.22) : 0);
    const p = world.spawnProjectile({
      owner: 'player', kind: 'chakram', x: muzzleX, y: muzzleY,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      radius: (isVoid ? 11.5 : 10.5) * plan.radiusMult, damage: dmg, shotManaCost: plan.manaCost, manaRefund: 0,
      splashRadius: 0, // 0 = outbound, 1 = returning
      maxLife: isVoid ? 1.65 : 1.55, pierceLeft: (meta.pierce ?? 3) + pierce, bouncesLeft: (meta.bounces ?? 2) + bounces,
      color: meta.color,
    });
    decoratePlayerProjectile(player, p, plan.overcharged);
  }
});

const fireLobWeapon = withExoticRangedShot(({ world, player, meta, snap, dirX, dirY, muzzleX, muzzleY, bounces, plan, dmg }) => {
  const isClockwork = meta.id === 'clockwork_bomb';
  const distToCursor =
    snap.pointer.inside && !snap.virtualAimActive
      ? Math.max(130, Math.min(460, Math.hypot(snap.pointer.worldX - muzzleX, snap.pointer.worldY - muzzleY)))
      : 320;
  const life = isClockwork ? 0.82 : 0.62;
  const lobSpeed = isClockwork ? Math.max(520, distToCursor / 0.62) : distToCursor / life;
  const p = world.spawnProjectile({
    owner: 'player', kind: 'acid_flask', x: muzzleX, y: muzzleY,
    vx: dirX * lobSpeed, vy: dirY * lobSpeed, radius: 9.5 * plan.radiusMult, damage: dmg, manaRefund: 0,
    splashRadius: meta.splashRadius ?? 96, selfDamage: isClockwork ? 1 : 0,
    maxLife: life, pierceLeft: 0, bouncesLeft: isClockwork ? 1 + bounces : 0, color: meta.color,
  });
  decoratePlayerProjectile(player, p, plan.overcharged);
});

const fireSawbladeWeapon = withExoticRangedShot(({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  const speed = meta.projectileSpeed ?? 690;
  const p = world.spawnProjectile({
    owner: 'player', kind: 'sawblade', x: muzzleX, y: muzzleY,
    vx: dirX * speed, vy: dirY * speed, radius: 11 * plan.radiusMult, damage: dmg, manaRefund: 0,
    maxLife: 2.25, pierceLeft: (meta.pierce ?? 1) + pierce, bouncesLeft: (meta.bounces ?? 4) + bounces,
    color: meta.color,
  });
  decoratePlayerProjectile(player, p, plan.overcharged);
});

const fireFlamethrowerWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  const count = meta.pellets ?? 2;
  const spread = meta.spread ?? 0.32;
  const speed = meta.projectileSpeed ?? 520;
  for (let i = 0; i < count; i++) {
    const ang = aimAngle + (i / (count - 1) - 0.5) * spread;
    const p = world.spawnProjectile({
      owner: 'player', kind: 'flame', x: muzzleX, y: muzzleY,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, radius: 8 * plan.radiusMult, damage: dmg,
      shotManaCost: plan.manaCost, manaRefund: 0, maxLife: 0.42,
      pierceLeft: 1 + pierce, bouncesLeft: bounces, color: meta.color,
    });
    decoratePlayerProjectile(player, p, plan.overcharged);
  }
});

const fireSingularityWeapon = withExoticRangedShot(({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, plan, dmg }) => {
  const speed = meta.projectileSpeed ?? 240;
  const p = world.spawnProjectile({
    owner: 'player', kind: 'singularity_orb', x: muzzleX, y: muzzleY,
    vx: dirX * speed, vy: dirY * speed, radius: 13 * plan.radiusMult, damage: dmg, manaRefund: 0,
    splashRadius: meta.splashRadius ?? 150, maxLife: 1.85, pierceLeft: 99, bouncesLeft: bounces,
    color: meta.color,
  });
  decoratePlayerProjectile(player, p, plan.overcharged);
});

const fireTeslaStaffWeapon = withExoticRangedShot(({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  // Pylon-Linking Voltaic Staff: vents excess trigger heat into extra chain jumps and arcs off owned turrets/zones
  const heatBonusJumps = (player.triggerHeat ?? 0) >= 0.45 ? 2 : 0;
  if (heatBonusJumps > 0) player.triggerHeat = Math.max(0, (player.triggerHeat ?? 0) - 0.35);
  const speed = meta.projectileSpeed ?? 820;
  const steamBonus =
    getVaporConductorChainBonus(world, player.x, player.y) ||
    getVaporConductorChainBonus(world, muzzleX + dirX * 120, muzzleY + dirY * 120);
  const p = world.spawnProjectile({
    owner: 'player', kind: 'plasma', x: muzzleX, y: muzzleY,
    vx: dirX * speed, vy: dirY * speed, radius: 8.2 * plan.radiusMult, damage: dmg, manaRefund: 0,
    maxLife: 1.2, pierceLeft: (meta.pierce ?? 0) + pierce, bouncesLeft: bounces,
    chainLeft: (meta.chainCount ?? 3) + heatBonusJumps + steamBonus + (player.synergies.chainLightning ? 2 : 0) + getRelicCount(player, 'voltaic_coil'),
    color: meta.color,
  });
  decoratePlayerProjectile(player, p, plan.overcharged);

  // Immediately link arcs from owned turrets/statusZones to nearby enemies
  for (let i = 0; i < world.turrets.length; i++) {
    const t = world.turrets[i];
    if (t.ownerSlot !== player.slot) continue;
    for (let ei = 0; ei < world.enemies.length; ei++) {
      const e = world.enemies[ei];
      if (!e.dying && Math.hypot(e.x - t.x, e.y - t.y) <= 230) {
        spawnChainArc(world, t.x, t.y, e.x, e.y, '#22d3ee', 2.8, 0.18);
        world.damageEnemy(e, Math.max(10, Math.round(dmg * 0.45)), 0, 0, false);
        break;
      }
    }
  }
});

const fireGaussRepeaterWeapon = withExoticRangedShot(({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  // Dash-Cooled Magnetic Repeater: every 4th shot fires an accelerated magnetic rail-flechette with chain arc
  const isFourthMagnetic = player.relicShots % 4 === 0;
  const speed = (meta.projectileSpeed ?? 1280) * (isFourthMagnetic ? 1.2 : 1);
  const p = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: muzzleX, y: muzzleY,
    vx: dirX * speed, vy: dirY * speed, radius: (isFourthMagnetic ? 6.2 : 5.0) * plan.radiusMult,
    damage: isFourthMagnetic ? Math.round(dmg * 1.22) : dmg, manaRefund: 0,
    maxLife: 1.2, pierceLeft: (meta.pierce ?? 1) + pierce + (isFourthMagnetic ? 1 : 0), bouncesLeft: bounces,
    chainLeft: (isFourthMagnetic ? 2 : 0) + (player.synergies.chainLightning ? 2 : 0),
    color: isFourthMagnetic ? '#67e8f9' : meta.color,
  });
  decoratePlayerProjectile(player, p, plan.overcharged || isFourthMagnetic);
});

export const EXOTIC_WEAPON_HANDLERS: Readonly<Record<ExoticStandardWeaponId, WeaponFireHandler>> = {
  blood_siphon: fireBloodSiphonWeapon,
  sacrificial_chalice: fireSacrificialChaliceWeapon,
  turret_pod: fireTurretPodWeapon,
  hive_launcher: fireHiveLauncherWeapon,
  chakram: fireBoomerangWeapon,
  void_harvester: fireBoomerangWeapon,
  acid_lobber: fireLobWeapon,
  clockwork_bomb: fireLobWeapon,
  sawblade: fireSawbladeWeapon,
  flamethrower: fireFlamethrowerWeapon,
  singularity: fireSingularityWeapon,
  tesla_staff: fireTeslaStaffWeapon,
  gauss_repeater: fireGaussRepeaterWeapon,
};

export function updateExoticSummons(world: World, dt: number): void {
  const owner = world.player;
  for (let i = world.turrets.length - 1; i >= 0; i--) {
    const turret = world.turrets[i];
    if (turret.ownerSlot !== owner.slot) continue;
    turret.life -= dt;
    if (turret.life <= 0) {
      world.turrets.splice(i, 1);
      continue;
    }
    const overdriveActive = (turret.overdriveTimer ?? 0) > 0;
    if (overdriveActive) {
      turret.overdriveTimer = Math.max(0, (turret.overdriveTimer ?? 0) - dt);
    }
    const fireRateMult = 1 + getTurretEffectiveOverdriveBonus(world, turret);
    void SYNERGY_COMBAT_VALUES;
    turret.fireCooldown -= dt * fireRateMult;
    if (turret.fireCooldown > 0) continue;

    let nearest: EnemyEntity | null = null;
    let bestDist = 520;
    for (let ei = 0; ei < world.enemies.length; ei++) {
      const e = world.enemies[ei];
      if (e.dying || isEchoWavering(e)) continue;
      const d = Math.hypot(e.x - turret.x, e.y - turret.y);
      if (d < bestDist) {
        bestDist = d;
        nearest = e;
      }
    }
    if (!nearest) continue;

    turret.aimAngle = Math.atan2(nearest.y - turret.y, nearest.x - turret.x);
    turret.fireCooldown = turret.fireInterval;

    const dirX = Math.cos(turret.aimAngle);
    const dirY = Math.sin(turret.aimAngle);
    const bounces = owner.synergies.ricochet + getExtraBouncesFromRelics(owner);
    const pierce = owner.stats.pierceCount + getExtraPierceFromRelics(owner);
    const boltDamage = Math.max(1, Math.round(turret.damage * 0.55));
    const offsets = [-0.055, 0.055] as const;
    for (let k = 0; k < offsets.length; k++) {
      if (!canSpawnRelicProjectile(world)) break;
      const ang = turret.aimAngle + offsets[k];
      const bx = Math.cos(ang);
      const by = Math.sin(ang);
      const proj = world.spawnProjectile({
        owner: 'player', kind: 'bolt', x: turret.x + bx * 14, y: turret.y + by * 14,
        vx: bx * 880, vy: by * 880, radius: 4.5, damage: boltDamage, manaRefund: 0, maxLife: 0.9,
        pierceLeft: pierce, zoneNetworkPierced: true, bouncesLeft: bounces, chainLeft: owner.synergies.chainLightning ? 1 : 0,
        color: turret.color,
      });
      decoratePlayerProjectile(owner, proj, false);
    }
    world.spawnMuzzleFlash(turret.x + dirX * 14, turret.y + dirY * 14, turret.aimAngle, turret.color, 16, 0.06);
  }
}
