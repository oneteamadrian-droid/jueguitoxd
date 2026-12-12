import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity, TurretPodEntity } from '../../core/types';
import type { World } from '../../core/World';
import {
  canSpawnRelicProjectile,
  getEffectiveFireCooldown,
  getExtraBouncesFromRelics,
  getExtraPierceFromRelics,
  getRelicCount,
} from '../RelicSystem';
import { decoratePlayerProjectile, prepareShotWithRelics, type ShotRelicPlan } from '../relicCombatHooks';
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

    world.shotsFired += 1;
    setWeaponCooldown(player, meta.id, cd);
    commitRangedShotAfterFire(player, meta.id, cd);
    applyRecoilSquash(player, 0.88, 1.12, +(5.2 * plan.commit.recoilMult).toFixed(2));
    if (plan.commit.profile.family === 'heavy' || plan.commit.profile.family === 'precision') {
      const kick = plan.commit.profile.family === 'heavy' ? 85 : 55;
      player.vx -= shotDirX * kick * plan.commit.recoilMult;
      player.vy -= shotDirY * kick * plan.commit.recoilMult;
    }
    world.spawnMuzzleFlash(muzzleX, muzzleY, aimAngle, meta.color, 24, 0.085);
    world.spawnDirectionalParticles(muzzleX, muzzleY, shotDirX, shotDirY, meta.color, 6, 200);
    world.bus.emit('shotFired', { x: muzzleX, y: muzzleY, angle: aimAngle, weapon: meta.id });
  };
}

const fireBloodPactWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  player.bloodStrain += 1;
  let bloodEmpowered = false;
  let shotDmg = dmg;
  if (player.bloodStrain >= 6) {
    player.bloodStrain = 0;
    bloodEmpowered = true;
    if (player.hp > 1) {
      player.hp -= 1;
      shotDmg = Math.round(shotDmg * 1.48);
      world.spawnFloatingText(player.x, player.y - 32, 'PACTO HEMÁTICO (-1 HP)', '#d92638', 0.95);
    }
  }
  const count = meta.pellets ?? 1;
  const spread = meta.spread ?? 0;
  const speed = meta.projectileSpeed ?? 880;
  for (let i = 0; i < count; i++) {
    const off = count > 1 ? (i / (count - 1) - 0.5) * spread : 0;
    const ang = aimAngle + off;
    const p = world.spawnProjectile({
      owner: 'player', kind: 'blood_bolt', x: muzzleX, y: muzzleY,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      radius: (count > 1 ? 5.6 : 6.4) * plan.radiusMult,
      damage: shotDmg, shotManaCost: plan.manaCost, manaRefund: 0,
      maxLife: count > 1 ? 0.72 : 1.1, pierceLeft: (meta.pierce ?? 0) + pierce, bouncesLeft: bounces,
      explosiveOnHit: bloodEmpowered || plan.overcharged, color: meta.color,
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
    fireCooldown: 0.14, fireInterval: +(0.34 / rateMult).toFixed(3), damage: dmg, color: meta.color,
  };
  world.turrets.push(turret);
  world.spawnShockwave(tx, ty, 46, meta.color, 0.25);
  world.spawnFloatingText(tx, ty - 24, 'CENTINELA ACTIVO', meta.color, 0.88);
});

const fireHiveLauncherWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  const count = meta.pellets ?? 3;
  const spread = meta.spread ?? 0.45;
  const speed = meta.projectileSpeed ?? 640;
  for (let i = 0; i < count; i++) {
    const ang = aimAngle + (i / (count - 1) - 0.5) * spread;
    const p = world.spawnProjectile({
      owner: 'player', kind: 'stinger', x: muzzleX, y: muzzleY,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      radius: 5.5 * plan.radiusMult, damage: dmg, shotManaCost: plan.manaCost, manaRefund: 0,
      maxLife: 1.35, pierceLeft: pierce, bouncesLeft: bounces, color: meta.color,
    });
    decoratePlayerProjectile(player, p, plan.overcharged);
  }
});

const fireBoomerangWeapon = withExoticRangedShot(({ world, player, meta, aimAngle, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  const count = meta.id === 'void_harvester' ? 2 : 1;
  const speed = meta.projectileSpeed ?? 720;
  for (let i = 0; i < count; i++) {
    const ang = aimAngle + (count === 2 ? (i === 0 ? -0.15 : 0.15) : 0);
    const p = world.spawnProjectile({
      owner: 'player', kind: 'chakram', x: muzzleX, y: muzzleY,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
      radius: 10.5 * plan.radiusMult, damage: dmg, shotManaCost: plan.manaCost, manaRefund: 0,
      splashRadius: 0, // 0 = outbound, 1 = returning
      maxLife: 1.55, pierceLeft: (meta.pierce ?? 3) + pierce, bouncesLeft: (meta.bounces ?? 2) + bounces,
      color: meta.color,
    });
    decoratePlayerProjectile(player, p, plan.overcharged);
  }
});

const fireLobWeapon = withExoticRangedShot(({ world, player, meta, snap, dirX, dirY, muzzleX, muzzleY, plan, dmg }) => {
  const distToCursor =
    snap.pointer.inside && !snap.virtualAimActive
      ? Math.max(130, Math.min(460, Math.hypot(snap.pointer.worldX - muzzleX, snap.pointer.worldY - muzzleY)))
      : 320;
  const life = 0.62;
  const lobSpeed = distToCursor / life;
  const p = world.spawnProjectile({
    owner: 'player', kind: 'acid_flask', x: muzzleX, y: muzzleY,
    vx: dirX * lobSpeed, vy: dirY * lobSpeed, radius: 9.5 * plan.radiusMult, damage: dmg, manaRefund: 0,
    splashRadius: meta.splashRadius ?? 96, selfDamage: meta.id === 'clockwork_bomb' ? 1 : 0,
    maxLife: life, pierceLeft: 0, bouncesLeft: 0, color: meta.color,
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
  const speed = meta.projectileSpeed ?? 880;
  const p = world.spawnProjectile({
    owner: 'player', kind: 'plasma', x: muzzleX, y: muzzleY,
    vx: dirX * speed, vy: dirY * speed, radius: 8.0 * plan.radiusMult, damage: dmg, manaRefund: 0,
    maxLife: 1.2, pierceLeft: (meta.pierce ?? 0) + pierce, bouncesLeft: bounces,
    chainLeft: (meta.chainCount ?? 0) + (player.synergies.chainLightning ? 2 : 0) + getRelicCount(player, 'voltaic_coil'),
    color: meta.color,
  });
  decoratePlayerProjectile(player, p, plan.overcharged);
});

const fireGaussRepeaterWeapon = withExoticRangedShot(({ world, player, meta, dirX, dirY, muzzleX, muzzleY, bounces, pierce, plan, dmg }) => {
  const speed = meta.projectileSpeed ?? 880;
  const p = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: muzzleX, y: muzzleY,
    vx: dirX * speed, vy: dirY * speed, radius: 5.0 * plan.radiusMult, damage: dmg, manaRefund: 0,
    maxLife: 1.2, pierceLeft: (meta.pierce ?? 0) + pierce, bouncesLeft: bounces,
    chainLeft: (meta.chainCount ?? 0) + (player.synergies.chainLightning ? 2 : 0),
    color: meta.color,
  });
  decoratePlayerProjectile(player, p, plan.overcharged);
});

export const EXOTIC_WEAPON_HANDLERS: Readonly<Record<ExoticStandardWeaponId, WeaponFireHandler>> = {
  blood_siphon: fireBloodPactWeapon,
  sacrificial_chalice: fireBloodPactWeapon,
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
    turret.fireCooldown -= dt;
    if (turret.fireCooldown > 0) continue;

    let nearest: EnemyEntity | null = null;
    let bestDist = 520;
    for (let ei = 0; ei < world.enemies.length; ei++) {
      const e = world.enemies[ei];
      if (e.dying) continue;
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
        pierceLeft: pierce, bouncesLeft: bounces, chainLeft: owner.synergies.chainLightning ? 1 : 0,
        color: turret.color,
      });
      decoratePlayerProjectile(owner, proj, false);
    }
    world.spawnMuzzleFlash(turret.x + dirX * 14, turret.y + dirY * 14, turret.aimAngle, turret.color, 16, 0.06);
  }
}
