import { clampProjectileAmplifiedDamage } from '../../core/combat/combatCaps';
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../../core/types';
import type { World } from '../../core/World';
import { RELIC_MAP, TAG_SYNERGY_MAP } from '../../data/relics';
import { scalePassiveProcDamage } from '../weapons/combatCommitmentAndParry';
import { defineRelicHooks, type RelicHooks } from './relicHookTypes';
import {
  canSpawnRelicProjectile,
  hasTagSynergy,
  tryConsumeRelicProc,
} from './relicPrimitives';

/**
 * Shared blast resolution for overcharged / weapon-empowered explosive projectiles.
 */
export function detonateOverchargedProjectile(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  enemy: EnemyEntity,
): void {
  if (!proj.explosiveOnHit || !tryConsumeRelicProc(world, player, 'overload_blast', 0.18)) return;
  const inferno = hasTagSynergy(player, 'sustained_inferno');
  const radiusMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.radiusMult : 1;
  const dmgMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.damageMult : 1;
  const blastRadius = Math.round(RELIC_MAP.overload_battery.params.blastRadius * radiusMult);
  const blastDmg = scalePassiveProcDamage(Math.max(14, Math.round(proj.damage * 0.62 * dmgMult)), 9);
  world.detonateExplosion(enemy.x, enemy.y, blastRadius, blastDmg, 0, 'explosive', false);
  proj.explosiveOnHit = false;
}

export const OVERLOAD_BATTERY_HOOKS: RelicHooks = defineRelicHooks({
  id: 'overload_battery',
  projectileHitStage: 'blast',
  onPrepareShot({ world, player, plan }, stacks) {
    const cfg = RELIC_MAP.overload_battery.params;
    const isFifthShot = player.relicShots % cfg.everyNShots === 0;
    const isLowMana = player.maxMana > 0 && player.mana / player.maxMana <= cfg.lowManaPct;
    if (isFifthShot || (isLowMana && tryConsumeRelicProc(world, player, 'overload_low_mana', 0.45))) {
      const stackMult = 1 + (stacks - 1) * 0.16;
      plan.overcharged = true;
      plan.manaCost = 0;
      plan.free = true;
      plan.damageMult = cfg.damageMult * stackMult;
      plan.radiusMult = cfg.radiusMult;
    }
  },
  onProjectileHitEnemy({ world, player, proj, enemy }) {
    detonateOverchargedProjectile(world, player, proj, enemy);
  },
});

export const ROOM_ECHO_HOOKS: RelicHooks = defineRelicHooks({
  id: 'room_echo',
  onPrepareShot({ player, plan }) {
    if (player.relicShots % RELIC_MAP.room_echo.params.everyNShots === 0) {
      plan.extraParallel = true;
    }
  },
  onRoomCleared(_world, player) {
    player.relicEchoPending = true;
  },
  onRoomEnter(world, player, stacks) {
    if (!player.relicEchoPending) return;
    const cfg = RELIC_MAP.room_echo.params;
    player.relicEchoPending = false;
    player.relicFrenzyTimer = cfg.frenzySec + (stacks - 1) * 1.2;
    if (player.slot === world.localSlot) {
      world.spawnFloatingText(player.x, player.y - 42, '¡ECO DE SALA · FRENESÍ 4s!', '#60a5fa', 'callout', 1.12);
    }
  },
});

export const KINETIC_RICOCHET_HOOKS: RelicHooks = defineRelicHooks({
  id: 'kinetic_ricochet',
  projectileTint: Object.freeze({ color: '#fde047', priority: 3 }),
  accumulateStats(_player, stacks, out) {
    out.extraBounces += stacks * RELIC_MAP.kinetic_ricochet.params.extraBounces;
  },
  onProjectileBounce(ctx, stacks) {
    ctx.damageMult = 1 + stacks * RELIC_MAP.kinetic_ricochet.params.damageGainPerBounce;
  },
});

export const FRACTURED_PRISM_HOOKS: RelicHooks = defineRelicHooks({
  id: 'fractured_prism',
  projectileTint: Object.freeze({ color: '#fde047', priority: 3 }),
  projectileHitStage: 'split_and_pierce',
  onProjectileHitEnemy({ world, player, proj, enemy }, stacks) {
    if (
      proj.relicGen >= 1 ||
      proj.isSplitChild ||
      proj.kind === 'slash_wave' ||
      !canSpawnRelicProjectile(world) ||
      !tryConsumeRelicProc(world, player, 'fractured_prism', 0.18)
    ) {
      return;
    }
    const cfg = RELIC_MAP.fractured_prism.params;
    const prismatic = hasTagSynergy(player, 'prismatic_rain');
    const synDmg = prismatic ? TAG_SYNERGY_MAP.prismatic_rain.params.damageMult : 1;
    const synSpd = prismatic ? TAG_SYNERGY_MAP.prismatic_rain.params.speedMult : 1;
    const baseSpeed = Math.hypot(proj.vx, proj.vy) || 680;
    const childSpeed = Math.min(1350, Math.max(600, baseSpeed * 0.88) * synSpd);
    const dmgRatio = cfg.shardDamageRatio + (stacks - 1) * cfg.stackBonusRatio;
    const childDmg = scalePassiveProcDamage(Math.max(8, Math.round(proj.damage * dmgRatio * synDmg)), 6);
    const baseAngle = Math.atan2(proj.vy, proj.vx);

    for (const delta of [-cfg.spreadRad, cfg.spreadRad]) {
      if (!canSpawnRelicProjectile(world)) break;
      const ca = baseAngle + delta;
      const child = world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: enemy.x + Math.cos(ca) * (enemy.radius + 6),
        y: enemy.y + Math.sin(ca) * (enemy.radius + 6),
        vx: Math.cos(ca) * childSpeed,
        vy: Math.sin(ca) * childSpeed,
        radius: 3.8,
        damage: childDmg,
        manaRefund: 0,
        maxLife: 0.42,
        pierceLeft: 0,
        bouncesLeft: Math.min(1, proj.bouncesLeft),
        isSplitChild: true,
        relicGen: 1,
        relicTint: prismatic ? '#fde047' : '#fbbf24',
        chainLeft: 0,
        color: '#fde047',
      });
      child.hitIds.push(enemy.id);
    }
  },
});

export const PIERCING_CORE_HOOKS: RelicHooks = defineRelicHooks({
  id: 'piercing_core',
  projectileTint: Object.freeze({ color: '#c084fc', priority: 2 }),
  projectileHitStage: 'split_and_pierce',
  accumulateStats(_player, stacks, out) {
    out.extraPierce += stacks * RELIC_MAP.piercing_core.params.extraPierce;
  },
  onProjectileHitEnemy({ proj }, stacks) {
    if (proj.pierceLeft <= 0) return;
    const boost = 1 + stacks * RELIC_MAP.piercing_core.params.damageGainPerPierce;
    proj.damage = clampProjectileAmplifiedDamage(proj, Math.round(proj.damage * boost));
  },
});
