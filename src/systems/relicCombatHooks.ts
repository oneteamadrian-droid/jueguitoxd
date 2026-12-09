import {
  clampProjectileAmplifiedDamage,
  computeCappedHitManaRefund,
  tryConsumeRoomCombatHeal,
} from '../core/combat/combatCaps';
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import { getHeroVisualTraits, RELIC_MAP, TAG_SYNERGY_MAP } from '../data/relics';
import {
  canSpawnRelicProjectile,
  getRelicCount,
  hasTagSynergy,
  spawnChainArc,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
} from './RelicSystem';
import { recordPlayerShotHabit } from './enemyAI/antiStaticPressure';
import { getExpandedRelicStats, hasAnchorRule } from './relicExpandedHooks';
import { scalePassiveProcDamage } from './weapons/combatCommitmentAndParry';

export interface ShotRelicPlan {
  overcharged: boolean;
  manaCost: number;
  extraParallel: boolean;
  damageMult: number;
  radiusMult: number;
}

/**
 * Evaluates pre-fire relic rules:
 * - Batería de Sobrecarga: < 25% mana or every 5th shot => 0 mana, larger explosive shot
 * - Eco de Sala / Ancla Fortaleza Gemela: extra parallel projectile
 * - Pacto de Sangre (blood_cast) & expanded mana cost modifiers
 */
export function prepareShotWithRelics(
  world: World,
  player: PlayerEntity,
  baseManaCost: number,
): ShotRelicPlan {
  player.relicShots += 1;
  recordPlayerShotHabit(player, player.x, player.y);
  const batteryStacks = getRelicCount(player, 'overload_battery');
  const echoStacks = getRelicCount(player, 'room_echo');
  const expanded = getExpandedRelicStats(player);

  let overcharged = false;
  if (batteryStacks > 0) {
    const cfg = RELIC_MAP.overload_battery.params;
    const isFifthShot = player.relicShots % cfg.everyNShots === 0;
    const isLowMana = player.maxMana > 0 && player.mana / player.maxMana <= cfg.lowManaPct;
    if (isFifthShot || (isLowMana && tryConsumeRelicProc(world, player, 'overload_low_mana', 0.45))) {
      overcharged = true;
    }
  }

  const extraParallel =
    hasAnchorRule(player, 'no_dash_double_shot') ||
    (echoStacks > 0 && player.relicShots % RELIC_MAP.room_echo.params.everyNShots === 0);

  if (overcharged) {
    const cfg = RELIC_MAP.overload_battery.params;
    const stackMult = 1 + (batteryStacks - 1) * 0.16;
    return {
      overcharged: true,
      manaCost: 0,
      extraParallel,
      damageMult: cfg.damageMult * stackMult,
      radiusMult: cfg.radiusMult,
    };
  }

  const bloodCastFree =
    hasAnchorRule(player, 'blood_cast') && player.maxMana > 0 && player.mana / player.maxMana < 0.25;
  const scaledMana = bloodCastFree ? 0 : Math.max(0, Math.round(baseManaCost * expanded.manaCostMult));

  return {
    overcharged: false,
    manaCost: scaledMana,
    extraParallel,
    damageMult: 1,
    radiusMult: 1,
  };
}

/**
 * Stamps visual & rule metadata onto freshly spawned player projectiles so the Canvas renderer
 * distinguishes relic-augmented shots (overcharged, frost, ricochet, piercing, prismatic, Relics 2.0 tint).
 */
export function decoratePlayerProjectile(
  player: PlayerEntity,
  proj: ProjectileEntity,
  overcharged: boolean,
): void {
  if (overcharged) {
    proj.overcharged = true;
    proj.explosiveOnHit = true;
    proj.relicTint = '#fbbf24';
    return;
  }
  if (getRelicCount(player, 'brittle_frost') > 0) {
    proj.relicTint = '#7dd3fc';
  } else if (getRelicCount(player, 'piercing_core') > 0) {
    proj.relicTint = '#c084fc';
  } else if (getRelicCount(player, 'kinetic_ricochet') > 0 || getRelicCount(player, 'fractured_prism') > 0) {
    proj.relicTint = '#fde047';
  } else {
    const visualTint = getHeroVisualTraits(player.relics).bulletTint;
    if (visualTint) proj.relicTint = visualTint;
  }
}

/**
 * Wall/obstacle ricochet hook: Rebote Cinético (+18%/stack per bounce) + Lluvia Prismática (+25% dmg & speed).
 */
export function onProjectileBounceRelics(player: PlayerEntity, proj: ProjectileEntity): void {
  const ricochetStacks = getRelicCount(player, 'kinetic_ricochet');
  const gain = ricochetStacks > 0
    ? 1 + ricochetStacks * RELIC_MAP.kinetic_ricochet.params.damageGainPerBounce
    : 1.25;
  let dmgMult = gain;

  if (hasTagSynergy(player, 'prismatic_rain')) {
    const syn = TAG_SYNERGY_MAP.prismatic_rain.params;
    dmgMult *= syn.damageMult;
    const speed = Math.hypot(proj.vx, proj.vy);
    if (speed > 1 && speed < 1400) {
      const boost = Math.min(syn.speedMult, 1400 / speed);
      proj.vx *= boost;
      proj.vy *= boost;
    }
    proj.relicTint = '#fde047';
  }

  proj.damage = clampProjectileAmplifiedDamage(proj, Math.round(proj.damage * dmgMult));
}

/**
 * Projectile-enemy impact hook:
 * - Escarcha Quebradiza (freeze)
 * - Batería de Sobrecarga (explosive on hit)
 * - Prisma Fracturado (split into 2 angled shards ONLY when relicGen < 1)
 * - Núcleo Perforante (+20% damage per pierce)
 */
export function onProjectileHitEnemyRelics(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
  enemy: EnemyEntity,
): void {
  const isPlayerShot = proj.kind !== 'pet_bolt' && proj.kind !== 'pet_frost';
  if (!isPlayerShot) return;

  // Escarcha Quebradiza: chills/freezes target
  const frostStacks = getRelicCount(player, 'brittle_frost');
  if (frostStacks > 0) {
    const freezeDur = RELIC_MAP.brittle_frost.params.freezeSec + (frostStacks - 1) * 0.6;
    enemy.freezeTimer = Math.max(enemy.freezeTimer, freezeDur);
  }

  // Batería de Sobrecarga: overcharged shot explodes on impact
  if (proj.explosiveOnHit && tryConsumeRelicProc(world, player, 'overload_blast', 0.18)) {
    const inferno = hasTagSynergy(player, 'sustained_inferno');
    const radiusMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.radiusMult : 1;
    const dmgMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.damageMult : 1;
    const blastRadius = Math.round(RELIC_MAP.overload_battery.params.blastRadius * radiusMult);
    const blastDmg = scalePassiveProcDamage(Math.max(14, Math.round(proj.damage * 0.62 * dmgMult)), 9);
    world.detonateExplosion(enemy.x, enemy.y, blastRadius, blastDmg, 0, 'explosive', false);
    proj.explosiveOnHit = false;
  }

  // Prisma Fracturado: splits into 2 micro-shards ONLY if relicGen < 1 (strictly prevents split loops)
  const prismStacks = getRelicCount(player, 'fractured_prism');
  if (
    prismStacks > 0 &&
    proj.relicGen < 1 &&
    !proj.isSplitChild &&
    proj.kind !== 'slash_wave' &&
    canSpawnRelicProjectile(world) &&
    tryConsumeRelicProc(world, player, 'fractured_prism', 0.18)
  ) {
    const cfg = RELIC_MAP.fractured_prism.params;
    const prismatic = hasTagSynergy(player, 'prismatic_rain');
    const synDmg = prismatic ? TAG_SYNERGY_MAP.prismatic_rain.params.damageMult : 1;
    const synSpd = prismatic ? TAG_SYNERGY_MAP.prismatic_rain.params.speedMult : 1;
    const baseSpeed = Math.hypot(proj.vx, proj.vy) || 680;
    const childSpeed = Math.min(1350, Math.max(600, baseSpeed * 0.88) * synSpd);
    const dmgRatio = cfg.shardDamageRatio + (prismStacks - 1) * cfg.stackBonusRatio;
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
  }

  // Núcleo Perforante: each pierce amplifies projectile damage capped at <= 1.85x initial
  const pierceStacks = getRelicCount(player, 'piercing_core');
  if (pierceStacks > 0 && proj.pierceLeft > 0) {
    const boost = 1 + pierceStacks * RELIC_MAP.piercing_core.params.damageGainPerPierce;
    proj.damage = clampProjectileAmplifiedDamage(proj, Math.round(proj.damage * boost));
  }
}

/**
 * Fires visible jagged voltaic arcs jumping between nearby living enemies.
 */
function fireVoltaicArcs(
  world: World,
  player: PlayerEntity,
  originEnemy: EnemyEntity,
  baseDamage: number,
  procKey: string,
): void {
  const stacks = getRelicCount(player, 'voltaic_coil');
  const expandedChains = getExpandedRelicStats(player).onHitChainTargets;
  if (stacks <= 0 && expandedChains <= 0) return;
  if (!tryConsumeRelicProc(world, player, procKey, 0.18)) return;

  const cfg = RELIC_MAP.voltaic_coil.params;
  const extraTargets = hasTagSynergy(player, 'voltaic_storm')
    ? TAG_SYNERGY_MAP.voltaic_storm.params.extraChainTargets
    : 0;
  let jumpsLeft = (stacks > 0 ? cfg.baseTargets + (stacks - 1) : 0) + expandedChains + extraTargets;
  const arcDamage = scalePassiveProcDamage(Math.max(cfg.minDamage, Math.round(baseDamage * cfg.damageRatio)), 6);

  let fromX = originEnemy.x;
  let fromY = originEnemy.y;
  const visited = new Set<number>([originEnemy.id]);

  while (jumpsLeft > 0) {
    let best: EnemyEntity | null = null;
    let bestDist = cfg.range;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying || visited.has(e.id)) continue;
      const d = Math.hypot(e.x - fromX, e.y - fromY);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    if (!best) break;
    visited.add(best.id);
    jumpsLeft -= 1;

    spawnChainArc(world, fromX, fromY, best.x, best.y, '#38bdf8', 3.4, 0.2);
    world.spawnParticles(best.x, best.y, '#7dd3fc', 5, 160, [1.8, 3.4]);
    world.damageEnemy(best, arcDamage, 0, 0, false);

    fromX = best.x;
    fromY = best.y;
  }
}

/**
 * Post-hit hook: Verdugo (+6 mana on crit) & Bobina Voltaica (crit arcs).
 */
export function onEnemyHitRelics(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
  isCrit: boolean,
): void {
  const build = player.buildSnapshot;
  const elem = build?.itemBonuses.elementalApply;
  if (elem) {
    if (elem === 'frost') enemy.freezeTimer = Math.max(enemy.freezeTimer, 1.5);
    else if (elem === 'poison') enemy.poisonTimer = Math.max(enemy.poisonTimer, 2.4);
    else if (elem === 'fire' && tryConsumeRelicProc(world, player, 'affix_burn', 0.25)) {
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: enemy.x,
        y: enemy.y,
        radius: 42,
        life: 1.6,
        maxLife: 1.6,
        dps: Math.round(14 * (1 + (player.rpgBonuses?.elementalPotencyPct ?? 0))),
        tickAccum: 0,
        ownerSlot: player.slot,
      });
    }
  }
  if (!isCrit) return;
  if (hasTagSynergy(player, 'executioner')) {
    const refunded = computeCappedHitManaRefund(player, TAG_SYNERGY_MAP.executioner.params.manaOnCrit, 12, true);
    if (refunded > 0) world.restoreMana(refunded, false);
  }
  if (build && build.critManaRefund > 0) {
    const refunded = computeCappedHitManaRefund(player, build.critManaRefund, 12, true);
    if (refunded > 0) world.restoreMana(refunded, false);
  }
  if (build && build.itemBonuses.critExplosionDmg > 0 && tryConsumeRelicProc(world, player, 'rpg_crit_blast', 0.22)) {
    world.detonateExplosion(enemy.x, enemy.y, 76, scalePassiveProcDamage(build.itemBonuses.critExplosionDmg, 8), 0, 'explosive', false);
  }
  if (build && build.itemBonuses.critChainArcs > 0 && tryConsumeRelicProc(world, player, 'rpg_crit_chain', 0.18)) {
    let jumps = build.itemBonuses.critChainArcs;
    for (let i = 0; i < world.enemies.length && jumps > 0; i++) {
      const other = world.enemies[i];
      if (other.dying || other.id === enemy.id) continue;
      if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 210) {
        jumps -= 1;
        spawnChainArc(world, enemy.x, enemy.y, other.x, other.y, '#c084fc', 3.0, 0.18);
        world.damageEnemy(other, scalePassiveProcDamage(Math.max(10, Math.round(finalDamage * 0.35)), 6), 0, 0, false);
      }
    }
  }
  fireVoltaicArcs(world, player, enemy, finalDamage, 'voltaic_crit');
}

/**
 * Kill hook: Bobina Voltaica, Cadáver Volátil, Esporas Necróticas, Escarcha Quebradiza,
 * Plaga Criogénica synergy, Relics 2.0 kill blasts, and Colmillo Carmesí.
 */
export function onEnemyKilledRelics(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
): void {
  // 1. Bobina Voltaica arc on kill
  fireVoltaicArcs(world, player, enemy, Math.max(24, finalDamage), 'voltaic_kill');

  // 2. Cadáver Volátil: area blast + lingering fire zone (boosted by Infierno Sostenido)
  const volatileStacks = getRelicCount(player, 'volatile_corpse');
  if (volatileStacks > 0 && tryConsumeRelicProc(world, player, 'volatile_corpse', 0.18)) {
    const cfg = RELIC_MAP.volatile_corpse.params;
    const inferno = hasTagSynergy(player, 'sustained_inferno');
    const radiusMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.radiusMult : 1;
    const dmgMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.damageMult : 1;
    const blastRadius = Math.round(cfg.explosionRadius * radiusMult);
    const blastDamage = scalePassiveProcDamage(Math.round((cfg.explosionDamage + (volatileStacks - 1) * 14) * dmgMult), 10);
    world.detonateExplosion(enemy.x, enemy.y, blastRadius, blastDamage, 0, 'explosive', false);
    spawnStatusZoneCapped(world, {
      kind: 'fire',
      x: enemy.x,
      y: enemy.y,
      radius: Math.round(cfg.fireRadius * radiusMult),
      life: cfg.fireDuration,
      maxLife: cfg.fireDuration,
      dps: scalePassiveProcDamage(Math.round((cfg.fireDps + (volatileStacks - 1) * 8) * dmgMult), 6),
      tickAccum: 0,
      ownerSlot: player.slot,
    });
  } else {
    const expandedBlast = getExpandedRelicStats(player).onKillExplodeDmg;
    if (expandedBlast > 0 && tryConsumeRelicProc(world, player, 'expanded_kill_blast', 0.18)) {
      world.detonateExplosion(enemy.x, enemy.y, 92, scalePassiveProcDamage(expandedBlast, 8), 0, 'explosive', false);
    }
  }

  // 3. Esporas Necróticas: persistent poison pool
  const sporeStacks = getRelicCount(player, 'necrotic_spores');
  if (sporeStacks > 0 && tryConsumeRelicProc(world, player, 'necrotic_spores', 0.18)) {
    const cfg = RELIC_MAP.necrotic_spores.params;
    spawnStatusZoneCapped(world, {
      kind: 'poison',
      x: enemy.x,
      y: enemy.y,
      radius: cfg.zoneRadius + (sporeStacks - 1) * cfg.radiusPerStack,
      life: cfg.zoneDuration,
      maxLife: cfg.zoneDuration,
      ownerSlot: player.slot,
    });
    world.spawnParticles(enemy.x, enemy.y, '#a3e635', 14, 180, [2.2, 4.4]);
  }

  // 4. Escarcha Quebradiza: 4 radial ice needles (relicGen = 1 so they never split again)
  const frostStacks = getRelicCount(player, 'brittle_frost');
  if (
    frostStacks > 0 &&
    canSpawnRelicProjectile(world) &&
    tryConsumeRelicProc(world, player, 'brittle_frost_kill', 0.18)
  ) {
    const cfg = RELIC_MAP.brittle_frost.params;
    const needleDmg = scalePassiveProcDamage(cfg.needleDamage + (frostStacks - 1) * 7, 5);
    const baseAngle = world.rngs.combat.range(0, Math.PI * 0.5);
    for (let k = 0; k < cfg.needleCount; k++) {
      if (!canSpawnRelicProjectile(world)) break;
      const a = baseAngle + (k * Math.PI * 2) / cfg.needleCount;
      const needle = world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: enemy.x + Math.cos(a) * (enemy.radius + 4),
        y: enemy.y + Math.sin(a) * (enemy.radius + 4),
        vx: Math.cos(a) * cfg.needleSpeed,
        vy: Math.sin(a) * cfg.needleSpeed,
        radius: 4.2,
        damage: needleDmg,
        manaRefund: 0,
        maxLife: 0.52,
        pierceLeft: 0,
        bouncesLeft: 0,
        isSplitChild: true,
        relicGen: 1,
        relicTint: '#7dd3fc',
        chainLeft: 0,
        color: '#7dd3fc',
      });
      needle.hitIds.push(enemy.id);
    }
  }

  // 5. Synergy Plaga Criogénica (2× poison or 2× frost): elemental reaction AoE on death
  if (
    (enemy.freezeTimer > 0 || enemy.poisonTimer > 0) &&
    hasTagSynergy(player, 'cryo_plague') &&
    tryConsumeRelicProc(world, player, 'cryo_plague', 0.18)
  ) {
    world.triggerElementalReaction(enemy, enemy.freezeTimer > 0 ? 'thermal_shock' : 'acid_burst');
  }

  // 6. Colmillo Carmesí: every 8 kills heal +1 HP, or at full HP blood shockwave + temp +15% crit
  const fangStacks = getRelicCount(player, 'crimson_fang');
  if (fangStacks > 0) {
    const cfg = RELIC_MAP.crimson_fang.params;
    player.relicKills += 1;
    if (player.relicKills >= cfg.killsRequired) {
      player.relicKills = 0;
      if (player.hp < player.maxHp) {
        if (tryConsumeRoomCombatHeal(world, player, cfg.healAmount, '+1 HP (COLMILLO)', '#f43f5e') > 0) {
          world.spawnParticles(player.x, player.y, '#f43f5e', 14, 190);
        }
      } else if (tryConsumeRelicProc(world, player, 'crimson_fang_wave', 0.18)) {
        const waveDmg = scalePassiveProcDamage(cfg.fullHpDamage + (fangStacks - 1) * 14, 12);
        player.relicTempCritTimer = cfg.tempCritSec + (fangStacks - 1) * 1.5;
        world.spawnShockwave(player.x, player.y, cfg.fullHpRadius, '#f43f5e', 0.34);
        world.spawnFloatingText(player.x, player.y - 36, '¡ONDA CARMESÍ · +15% CRÍT!', '#fb7185', 1.08);
        for (let i = 0; i < world.enemies.length; i++) {
          const e = world.enemies[i];
          if (e.dying) continue;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= cfg.fullHpRadius + e.radius) {
            const nx = dist > 0.1 ? dx / dist : 1;
            const ny = dist > 0.1 ? dy / dist : 0;
            world.damageEnemy(e, waveDmg, nx * 240, ny * 240, false);
          }
        }
      }
    }
  }
}
