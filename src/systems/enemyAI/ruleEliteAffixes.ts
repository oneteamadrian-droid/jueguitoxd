/**
 * Runtime execution for the 6 Rule-Altering Elite Affixes (ZERO flat HP inflation):
 * 1. `prismatic_link` (Vínculo Prismático): projectiles bounce once off walls with pre-telegraphed T1 reflection line.
 * 2. `gravity_anchor` (Ancla Gravitatoria): every 5.0s gentle 220px pull for 1.2s culminating in T2 radial slash.
 * 3. `rotating_aegis` (Égida Rotatoria): 2 orbiting shield plates rotating at constant angular velocity.
 * 4. `thermal_seal` (Sello Térmico): short movement fire trail + close-range hit triggers T1 radial thermal vent.
 * 5. `death_echo` (Eco de Muerte): on death spawns translucent phantom repeating last T2 attack after 0.9s (parryable).
 * 6. `coordinated_vanguard` (Vanguardia Coordinada): visible 180px command aura granting +25% attack cadence to nearby allies.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { recordCodexDiscovery } from '../../core/codex';
import { ARENA_CONFIG } from '../../core/config';
import type {
  EnemyEntity,
  EnemyVerbRuntimeState,
  PlayerEntity,
  PrismaticReflectionPreview,
  ProjectileEntity,
  RuleEliteAffixId,
} from '../../core/types';
import type { World } from '../../core/World';
import { RULE_ELITE_AFFIX_MAP, RULE_ELITE_AFFIX_PARAMS } from '../../data/eliteAffixes';
import { MAX_RULE_AFFIXES_PER_ELITE, RIFT_PRESSURE_RULES } from '../../data/riftPressureRules';
import { spawnStatusZoneCapped } from '../RelicSystem';
import { hitSquadAllyInCircle } from '../squadAllyWounds';
import { scheduleFairT2ImpactDelay } from '../telegraphSystem';
import { tryParryEnemyStrike } from './verbCounterplayHooks';
import { onArenaBossParryCounter } from './arenaBossAI';
import { onCrucibleDeathEchoParried } from '../crucibleRuntime';
import { applyRiftDetonationToEnemies } from '../riftPressureRuntime';

/** Adds one rule-altering affix to an elite (unique, max 3) and arms its state, with zero flat HP sponge padding. */
export function assignRuleEliteAffix(enemy: EnemyEntity, affixId: RuleEliteAffixId): void {
  if (enemy.isBoss) return;
  const affixes = (enemy.ruleAffixes ??= []);
  if (!affixes.includes(affixId)) {
    if (affixes.length >= MAX_RULE_AFFIXES_PER_ELITE) return;
    affixes.push(affixId);
  }
  enemy.isElite = true;
  const vs = (enemy.verbState ??= {});
  if (affixId === 'gravity_anchor') {
    vs.gravityPullCooldown = RULE_ELITE_AFFIX_PARAMS.gravityAnchor.intervalSec * 0.6;
    vs.gravityPullTimer = 0;
    vs.gravitySlashTimer = 0;
  } else if (affixId === 'rotating_aegis') {
    vs.aegisOrbitAngle = enemy.angle;
  } else if (affixId === 'thermal_seal') {
    vs.thermalTrailAccum = 0;
    vs.thermalVentCd = 0;
    vs.thermalVentWindup = 0;
  }
  recordCodexDiscovery('affixes', affixId);
}

/** Deterministic raycast against arena inner walls to pre-telegraph a `prismatic_link` T1 bounce line. */
export function computePrismaticReflectionPreview(
  world: World,
  ox: number,
  oy: number,
  angle: number,
): PrismaticReflectionPreview {
  const cfg = RULE_ELITE_AFFIX_PARAMS.prismaticLink;
  const wall = ARENA_CONFIG.wallThickness;
  const minX = wall;
  const maxX = world.room.width - wall;
  const minY = wall;
  const maxY = world.room.height - wall;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);

  let bestT: number = cfg.previewMaxLenPx;
  let reflectX = false;
  let reflectY = false;

  if (dx < -1e-4) {
    const t = (minX - ox) / dx;
    if (t > 4 && t < bestT) {
      bestT = t;
      reflectX = true;
      reflectY = false;
    }
  } else if (dx > 1e-4) {
    const t = (maxX - ox) / dx;
    if (t > 4 && t < bestT) {
      bestT = t;
      reflectX = true;
      reflectY = false;
    }
  }

  if (dy < -1e-4) {
    const t = (minY - oy) / dy;
    if (t > 4 && t < bestT) {
      bestT = t;
      reflectX = false;
      reflectY = true;
    }
  } else if (dy > 1e-4) {
    const t = (maxY - oy) / dy;
    if (t > 4 && t < bestT) {
      bestT = t;
      reflectX = false;
      reflectY = true;
    }
  }

  const bx = Math.max(minX, Math.min(maxX, ox + dx * bestT));
  const by = Math.max(minY, Math.min(maxY, oy + dy * bestT));
  const rdx = reflectX ? -dx : dx;
  const rdy = reflectY ? -dy : dy;
  const x2 = Math.max(minX, Math.min(maxX, bx + rdx * cfg.reflectionSegLenPx));
  const y2 = Math.max(minY, Math.min(maxY, by + rdy * cfg.reflectionSegLenPx));

  return {
    x1: Math.round(ox),
    y1: Math.round(oy),
    bx: Math.round(bx),
    by: Math.round(by),
    x2: Math.round(x2),
    y2: Math.round(y2),
  };
}

/** Ensures every enemy projectile fired by a `prismatic_link` elite bounces once off walls. */
export function decorateProjectileForRuleAffix(enemy: EnemyEntity | null, proj: ProjectileEntity): void {
  if (!enemy?.ruleAffixes?.includes('prismatic_link') || proj.owner !== 'enemy') return;
  proj.bouncesLeft = Math.max(proj.bouncesLeft, RULE_ELITE_AFFIX_PARAMS.prismaticLink.wallBounces);
}

/**
 * Per-tick live simulation of every rule-altering affix the elite carries + ally buff decay.
 * Shared timers decay once per tick, however many affixes are stacked.
 */
export function updateRuleEliteAffixTick(
  world: World,
  enemy: EnemyEntity,
  targetPlayer: PlayerEntity,
  dt: number,
): void {
  const vs = enemy.verbState;
  if (vs) {
    if ((vs.siphonBuffTimer ?? 0) > 0) {
      vs.siphonBuffTimer = Math.max(0, (vs.siphonBuffTimer ?? 0) - dt);
    }
    if ((vs.commandAuraBuffTimer ?? 0) > 0) {
      vs.commandAuraBuffTimer = Math.max(0, (vs.commandAuraBuffTimer ?? 0) - dt);
    }
    if ((vs.thermalVentCd ?? 0) > 0) {
      vs.thermalVentCd = Math.max(0, (vs.thermalVentCd ?? 0) - dt);
    }
  }

  const affixes = enemy.ruleAffixes;
  if (!affixes || affixes.length === 0 || enemy.dying || enemy.hp <= 0 || enemy.isBoss) return;
  const state = (enemy.verbState ??= {});
  const stunned = (enemy.stunTimer ?? 0) > 0;

  // 1. PRISMATIC_LINK: maintain pre-telegraphed T1 reflection line while aiming/winding up
  if (affixes.includes('prismatic_link')) {
    const aim = enemy.attackState === 'windup'
      ? enemy.telegraphAngle
      : Math.atan2(targetPlayer.y - enemy.y, targetPlayer.x - enemy.x);
    state.reflectionPreview = computePrismaticReflectionPreview(world, enemy.x, enemy.y, aim);
  }

  // 2. ROTATING_AEGIS: rotate two orbiting shield plates at constant angular velocity
  if (affixes.includes('rotating_aegis')) {
    const cur = state.aegisOrbitAngle ?? 0;
    state.aegisOrbitAngle = (cur + RULE_ELITE_AFFIX_PARAMS.rotatingAegis.angularSpeedRadPerSec * dt) % (Math.PI * 2);
  }

  // Stun suppresses active periodic affix triggers cleanly
  if (stunned) return;
  if (affixes.includes('gravity_anchor')) tickGravityAnchor(world, enemy, state, dt);
  if (affixes.includes('thermal_seal')) tickThermalSeal(world, enemy, state, dt);
  if (affixes.includes('coordinated_vanguard')) refreshVanguardAura(world, enemy);
}

/** 3. GRAVITY_ANCHOR: every 5.0s gentle 220px pull for 1.2s culminating in T2 radial slash. */
function tickGravityAnchor(world: World, enemy: EnemyEntity, state: EnemyVerbRuntimeState, dt: number): void {
  const cfg = RULE_ELITE_AFFIX_PARAMS.gravityAnchor;
  if ((state.gravitySlashTimer ?? 0) > 0) {
    state.gravitySlashTimer = Math.max(0, (state.gravitySlashTimer ?? 0) - dt);
    if (state.gravitySlashTimer <= 0) {
      world.spawnShockwave(enemy.x, enemy.y, cfg.slashRadiusPx, '#d92638', 0.32);
      world.spawnParticles(enemy.x, enemy.y, '#a855f7', 16, 230, [2.2, 4.4]);
      state.lastT2Attack = { kind: 'radial', angle: enemy.angle, targetX: enemy.x, targetY: enemy.y, radius: cfg.slashRadiusPx };
      for (const victim of world.playersInCircle(enemy.x, enemy.y, cfg.slashRadiusPx + 8)) {
        if (tryParryEnemyStrike(world, victim, enemy, 'gravity_radial', enemy.x, enemy.y)) {
          continue;
        }
        world.withPlayer(victim, () => world.damagePlayer(2, 'Tajo Gravitatorio'));
      }
      hitSquadAllyInCircle(world, enemy.x, enemy.y, cfg.slashRadiusPx + 8, { source: 'enemy', heavy: true });
      state.gravityPullCooldown = cfg.intervalSec;
    }
  }

  if ((state.gravityPullTimer ?? 0) > 0) {
    state.gravityPullTimer = Math.max(0, (state.gravityPullTimer ?? 0) - dt);
    for (let pi = 0; pi < world.players.length; pi++) {
      const p = world.players[pi];
      if (p.hp <= 0 || p.dashTimer > 0) continue;
      const dx = enemy.x - p.x;
      const dy = enemy.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > enemy.radius + p.radius + 10 && dist <= cfg.pullRadiusPx) {
        const factor = 1 - (dist / cfg.pullRadiusPx) * 0.35;
        p.x += (dx / dist) * cfg.pullStrengthPxPerSec * factor * dt;
        p.y += (dy / dist) * cfg.pullStrengthPxPerSec * factor * dt;
      }
    }
    // Arm culminating T2 radial slash as pull concludes
    if (state.gravityPullTimer <= cfg.slashWindupSec && (state.gravitySlashTimer ?? 0) <= 0) {
      state.gravitySlashTimer = scheduleFairT2ImpactDelay(world, cfg.slashWindupSec, enemy.id);
      state.lockInFired = false;
      world.bus.emit('enemyTelegraph', {
        enemyId: enemy.id,
        archetype: enemy.archetype,
        x: enemy.x,
        y: enemy.y,
        isHeavy: true,
        tier: 'T2',
        lockIn: false,
      });
    }
    return;
  }

  state.gravityPullCooldown = Math.max(0, (state.gravityPullCooldown ?? cfg.intervalSec) - dt);
  if (state.gravityPullCooldown <= 0) {
    state.gravityPullTimer = cfg.pullDurationSec;
    world.spawnShockwave(enemy.x, enemy.y, cfg.pullRadiusPx, '#a855f7', 0.36);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, '◎ ANCLA GRAVITATORIA', '#a855f7', 'warning', 0.94);
  }
}

/** 4. THERMAL_SEAL: leaves short fire trail while moving + ticks T1 radial thermal vent. */
function tickThermalSeal(world: World, enemy: EnemyEntity, state: EnemyVerbRuntimeState, dt: number): void {
  const cfg = RULE_ELITE_AFFIX_PARAMS.thermalSeal;
  const moving = Math.hypot(enemy.vx, enemy.vy) > 36;
  if (moving) {
    state.thermalTrailAccum = (state.thermalTrailAccum ?? 0) + dt;
    if (state.thermalTrailAccum >= cfg.trailDropIntervalSec) {
      state.thermalTrailAccum = 0;
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: enemy.x,
        y: enemy.y,
        radius: cfg.trailRadiusPx,
        life: cfg.trailDurationSec,
        maxLife: cfg.trailDurationSec,
        dps: 12,
        tickAccum: 0,
      });
    }
  }
  if ((state.thermalVentWindup ?? 0) > 0) {
    state.thermalVentWindup = Math.max(0, (state.thermalVentWindup ?? 0) - dt);
    if (state.thermalVentWindup <= 0) {
      world.spawnShockwave(enemy.x, enemy.y, cfg.ventRadiusPx, '#f97316', 0.28);
      world.spawnParticles(enemy.x, enemy.y, '#fb923c', 12, 200, [2, 4.2]);
      for (const victim of world.playersInCircle(enemy.x, enemy.y, cfg.ventRadiusPx)) {
        world.withPlayer(victim, () => world.damagePlayer(1, 'Venteo Térmico'));
      }
      hitSquadAllyInCircle(world, enemy.x, enemy.y, cfg.ventRadiusPx, { source: 'enemy' });
    }
  }
}

/** 5. COORDINATED_VANGUARD: visible 180px command aura granting +25% attack cadence to nearby allies. */
function refreshVanguardAura(world: World, enemy: EnemyEntity): void {
  const cfg = RULE_ELITE_AFFIX_PARAMS.coordinatedVanguard;
  const rSq = cfg.auraRadiusPx * cfg.auraRadiusPx;
  for (let i = 0; i < world.enemies.length; i++) {
    const ally = world.enemies[i];
    if (ally.id === enemy.id || ally.dying || ally.hp <= 0) continue;
    const dx = ally.x - enemy.x;
    const dy = ally.y - enemy.y;
    if (dx * dx + dy * dy <= rSq) {
      const avs = (ally.verbState ??= {});
      avs.commandAuraBuffTimer = Math.max(avs.commandAuraBuffTimer ?? 0, cfg.buffRefreshSec);
    }
  }
}

/** Close-range hit hook for `thermal_seal`: triggers a minor radial T1 thermal vent. */
export function onThermalSealDamagedByPlayer(world: World, enemy: EnemyEntity, attacker: PlayerEntity): boolean {
  if (!enemy.ruleAffixes?.includes('thermal_seal') || enemy.dying || enemy.hp <= 0) return false;
  const cfg = RULE_ELITE_AFFIX_PARAMS.thermalSeal;
  const vs = (enemy.verbState ??= {});
  if ((vs.thermalVentCd ?? 0) > 0 || (vs.thermalVentWindup ?? 0) > 0) return false;
  const dist = Math.hypot(attacker.x - enemy.x, attacker.y - enemy.y);
  if (dist > cfg.closeRangeTriggerPx) return false;

  vs.thermalVentWindup = cfg.ventWindupSec;
  vs.thermalVentCd = cfg.ventCooldownSec;
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, '♨ VENTEO T1', '#f97316', 'warning', 0.9);
  world.bus.emit('enemyTelegraph', {
    enemyId: enemy.id,
    archetype: enemy.archetype,
    x: enemy.x,
    y: enemy.y,
    isHeavy: false,
    tier: 'T1',
    lockIn: false,
  });
  return true;
}

/** Death hook for `death_echo`: spawns translucent phantom repeating last T2 attack once after 0.9s (parryable). */
export function onRuleEliteAffixKilled(world: World, enemy: EnemyEntity): void {
  if (!enemy.ruleAffixes?.includes('death_echo')) return;
  const cfg = RULE_ELITE_AFFIX_PARAMS.deathEcho;
  const target = world.nearestLivingPlayer(enemy.x, enemy.y) ?? world.player;
  const recorded = enemy.verbState?.lastT2Attack;
  const ang = recorded?.angle ?? Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const attackKind = recorded?.kind ?? 'radial';
  const attackRadius = recorded?.radius ?? cfg.defaultRadiusPx;
  const targetX = recorded?.targetX ?? enemy.x + Math.cos(ang) * 140;
  const targetY = recorded?.targetY ?? enemy.y + Math.sin(ang) * 140;

  world.runtime.deathEchoes.push({
    id: world.allocId(),
    sourceArchetype: enemy.archetype,
    x: enemy.x,
    y: enemy.y,
    radius: enemy.radius,
    angle: ang,
    targetX,
    targetY,
    attackKind,
    attackRadius,
    timer: cfg.delaySec,
    maxTimer: cfg.delaySec,
    lockInFired: false,
    parried: false,
  });

  const def = RULE_ELITE_AFFIX_MAP.death_echo;
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, `${def.glyph} ECO 0.9s`, def.accentColor, 'warning', 1.02);
  world.bus.emit('enemyTelegraph', {
    enemyId: -enemy.id,
    archetype: enemy.archetype,
    x: enemy.x,
    y: enemy.y,
    isHeavy: true,
    tier: 'T2',
    lockIn: false,
  });
}

/**
 * Advances active `death_echo` phantoms; each repeats its T2 attack once after 0.9s and can be parried.
 * P3 Rift detonations share the telegraph and parry, but deal 1 HP and also hurt non-boss enemies.
 */
export function tickDeathEchoPhantoms(world: World, dt: number): void {
  const echoes = world.runtime.deathEchoes;
  if (echoes.length === 0) return;

  for (let i = echoes.length - 1; i >= 0; i--) {
    const echo = echoes[i];
    echo.timer -= dt;

    // Allow players to Parry the phantom during the final 0.25s wind-up or at impact
    if (!echo.parried && echo.timer <= 0.25) {
      for (let pi = 0; pi < world.players.length; pi++) {
        const p = world.players[pi];
        if (p.hp <= 0 || (p.parryWindowTimer ?? 0) <= 0) continue;
        if (Math.hypot(p.x - echo.x, p.y - echo.y) <= echo.attackRadius + p.radius + 16) {
          if (tryParryEnemyStrike(world, p, null, 'death_echo', echo.x, echo.y)) {
            onCrucibleDeathEchoParried(world, p, echo.x, echo.y);
            if (echo.sourceArchetype === 'boss') {
              const boss = world.getLivingBoss();
              if (boss) onArenaBossParryCounter(world, boss);
            }
            echo.parried = true;
            echoes.splice(i, 1);
            break;
          }
        }
      }
      if (echo.parried) continue;
    }

    if (echo.timer <= 0) {
      const isDetonation = echo.kind === 'rift_detonation';
      world.spawnShockwave(echo.x, echo.y, echo.attackRadius, '#e879f9', 0.32);
      world.spawnParticles(echo.x, echo.y, '#d92638', 16, 220, [2.2, 4.6]);
      for (const victim of world.playersInCircle(echo.x, echo.y, echo.attackRadius + (isDetonation ? 0 : 6))) {
        if (tryParryEnemyStrike(world, victim, null, 'death_echo', echo.x, echo.y)) {
          onCrucibleDeathEchoParried(world, victim, echo.x, echo.y);
          if (echo.sourceArchetype === 'boss') {
            const boss = world.getLivingBoss();
            if (boss) onArenaBossParryCounter(world, boss);
          }
          continue;
        }
        world.withPlayer(victim, () =>
          isDetonation
            ? world.damagePlayer(RIFT_PRESSURE_RULES.detonation.playerDamage, 'Detonación de Grieta')
            : world.damagePlayer(2, 'Eco de Muerte'),
        );
      }
      hitSquadAllyInCircle(world, echo.x, echo.y, echo.attackRadius + (isDetonation ? 0 : 6), {
        source: echo.sourceArchetype === 'boss' ? 'boss' : 'enemy',
        heavy: true,
        blast: isDetonation,
      });
      echoes.splice(i, 1);
      if (isDetonation) applyRiftDetonationToEnemies(world, echo);
    }
  }
}
