/**
 * Unified 3-Tier Telegraph Runtime, T3 Channel Interrupts, T2 Metallic Lock-In Cues,
 * and Anti-Checkmate T2 Fairness Scheduler (max 2 overlapping T2 impacts within < 350ms).
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { EnemyEntity, PlayerEntity, TelegraphTier } from '../core/types';
import type { World } from '../core/World';
import { NEW_ARCHETYPE_PARAMS } from '../data/enemyArchetypesNew';
import {
  clampTelegraphWindupSec,
  classifyEnemyAttackTelegraphTier,
  isDomeBreakerThreat,
  TELEGRAPH_FAIRNESS,
  TELEGRAPH_TIERS,
} from '../data/telegraphRules';
import { releaseAttackToken } from './enemyAI/enemyAITactics';
import { onT3ChannelInterruptedSystemic } from './systemicInterconnect';
import { applyClutchReviveShortcut } from './coopSynergyAndRescue';
import { onArenaBossT3Interrupted } from './enemyAI/arenaBossAI';

export {
  collectEnemyEncounterVisualState,
  type EnemyChannelProgressVisual,
  type EnemyDirectionalShieldVisual,
  type EnemyEliteAffixVisual,
  type EnemyEncounterVisualSnapshot,
  type EnemyTetherLinkVisual,
  type UnifiedTelegraphVisual,
} from './telegraphVisualCollector';

export type ChannelInterruptReason = 'heavy_hit' | 'melee_finisher' | 'fracture' | 'friendly_fire';

const t2ImpactBuffer: number[] = [];

/** Collects remaining seconds until impact for every active T2 threat in the room (reuses buffer). */
function collectActiveT2ImpactRemainings(world: World, excludeEnemyId?: number): number[] {
  t2ImpactBuffer.length = 0;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.id === excludeEnemyId) continue;
    const vs = e.verbState;
    if (vs?.primedBlastTimer !== undefined && vs.primedBlastTimer > 0) {
      t2ImpactBuffer.push(vs.primedBlastTimer);
    }
    if (vs?.gravitySlashTimer !== undefined && vs.gravitySlashTimer > 0) {
      t2ImpactBuffer.push(vs.gravitySlashTimer);
    }
    if (e.attackState === 'windup' && e.attackTimer > 0) {
      const tier = classifyEnemyAttackTelegraphTier(e.archetype, {
        explicitTier: e.telegraphTier,
        isHeavy: e.isHeavyTelegraph,
        damageAmount: e.damageAmount,
      });
      if (tier === 'T2') {
        t2ImpactBuffer.push(e.attackTimer);
      }
    }
  }

  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    if (m.timer > 0 && isDomeBreakerThreat(m.telegraphTier, m.isHeavyTelegraph, m.damage)) {
      t2ImpactBuffer.push(m.timer);
    }
  }

  for (let i = 0; i < world.bossBeams.length; i++) {
    const b = world.bossBeams[i];
    if (b.timer > 0 && isDomeBreakerThreat(b.telegraphTier, b.isHeavyTelegraph, b.damage)) {
      t2ImpactBuffer.push(b.timer);
    }
  }

  const echoes = world.runtime.deathEchoes;
  for (let i = 0; i < echoes.length; i++) {
    // Rift detonations deal 1 HP: they must not delay the pack's real T2 attacks.
    if (echoes[i].timer > 0 && !echoes[i].parried && echoes[i].kind !== 'rift_detonation') {
      t2ImpactBuffer.push(echoes[i].timer);
    }
  }

  return t2ImpactBuffer;
}

/** Counts how many active T2 impact windows fall within `< 350ms` of `candidateDelaySec`. */
export function countOverlappingT2Impacts(
  world: World,
  candidateDelaySec: number,
  excludeEnemyId?: number,
): number {
  const active = collectActiveT2ImpactRemainings(world, excludeEnemyId);
  const windowSec = TELEGRAPH_FAIRNESS.t2OverlapWindowSec;
  let count = 0;
  for (let i = 0; i < active.length; i++) {
    if (Math.abs(active[i] - candidateDelaySec) < windowSec) {
      count += 1;
    }
  }
  return count;
}

/**
 * Anti-Checkmate Fairness Scheduler:
 * Guarantees at most 2 overlapping T2 impact windows within `< 350ms` across all active enemies,
 * cleanly delaying excess T2 wind-ups instead of creating unavoidable multi-T2 checkmates.
 */
export function scheduleFairT2ImpactDelay(
  world: World,
  requestedDurationSec: number,
  excludeEnemyId?: number,
): number {
  const base = clampTelegraphWindupSec('T2', requestedDurationSec);
  const maxAllowed = TELEGRAPH_FAIRNESS.maxOverlappingT2Impacts;
  let scheduled = base;
  for (let step = 0; step < 8; step++) {
    if (countOverlappingT2Impacts(world, scheduled, excludeEnemyId) < maxAllowed) {
      return +scheduled.toFixed(3);
    }
    scheduled += TELEGRAPH_FAIRNESS.t2StaggerStepSec;
  }
  return +scheduled.toFixed(3);
}

/** Arms a standardized T1/T2/T3 telegraph on an enemy with fairness scheduling and audio event emission. */
export function armUnifiedEnemyTelegraph(
  world: World,
  enemy: EnemyEntity,
  tier: TelegraphTier,
  requestedDurationSec: number,
): number {
  const duration =
    tier === 'T2'
      ? scheduleFairT2ImpactDelay(world, requestedDurationSec, enemy.id)
      : clampTelegraphWindupSec(tier, requestedDurationSec);
  const spec = TELEGRAPH_TIERS[tier];
  enemy.telegraphTier = tier;
  enemy.damageAmount = tier === 'T2' ? 2 : 1;
  enemy.isHeavyTelegraph = tier === 'T2';
  enemy.telegraphDuration = duration;
  enemy.attackTimer = duration;
  enemy.attackState = 'windup';
  const vs = (enemy.verbState ??= {});
  vs.lockInFired = false;
  if (tier === 'T3') {
    vs.channelTimer = duration;
    vs.channelDuration = duration;
  }
  world.bus.emit('enemyTelegraph', {
    enemyId: enemy.id,
    archetype: enemy.archetype,
    x: enemy.x,
    y: enemy.y,
    isHeavy: spec.bypassesPassiveDome,
    tier,
    lockIn: false,
  });
  return duration;
}

/** Returns true if an enemy currently has an active interruptible T3 channel. */
export function isEnemyChannelingT3(enemy: EnemyEntity): boolean {
  if (enemy.dying || enemy.hp <= 0) return false;
  if ((enemy.verbState?.channelTimer ?? 0) > 0) return true;
  return enemy.attackState === 'windup' && enemy.telegraphTier === 'T3' && enemy.attackTimer > 0;
}

/**
 * Interrupts an enemy's active T3 channel (heavy hit, melee finisher, Fracture, or Volatile Husk blast):
 * - Cancels channel and stuns caster for 1.5s
 * - Refunds +12 MP to interrupter (if player)
 * - For `rift_siphon`, severs all active tethers and stuns tethered allies for 1.2s
 */
export function tryInterruptEnemyChannel(
  world: World,
  enemy: EnemyEntity,
  interrupter: PlayerEntity | null,
  reason: ChannelInterruptReason,
): { interrupted: boolean; stunnedAllies: number; manaRefund: number } {
  if (!isEnemyChannelingT3(enemy)) {
    return { interrupted: false, stunnedAllies: 0, manaRefund: 0 };
  }

  const spec = TELEGRAPH_TIERS.T3;
  const vs = (enemy.verbState ??= {});
  vs.channelTimer = 0;
  vs.channelDuration = 0;
  vs.lockInFired = false;
  enemy.attackState = 'recovery';
  enemy.attackTimer = 0.55;
  enemy.telegraphTier = undefined;
  enemy.isHeavyTelegraph = false;
  enemy.stunTimer = Math.max(enemy.stunTimer ?? 0, spec.interruptStunSec);
  releaseAttackToken(world, enemy);

  let stunnedAllies = 0;
  if (vs.tetherTargetIds && vs.tetherTargetIds.length > 0) {
    const allyStunSec = NEW_ARCHETYPE_PARAMS.riftSiphon.interruptStunAlliesSec;
    for (let i = 0; i < vs.tetherTargetIds.length; i++) {
      const targetId = vs.tetherTargetIds[i];
      for (let j = 0; j < world.enemies.length; j++) {
        const ally = world.enemies[j];
        if (ally.id === targetId && !ally.dying) {
          ally.stunTimer = Math.max(ally.stunTimer ?? 0, allyStunSec);
          if (ally.verbState) {
            ally.verbState.siphonBuffTimer = 0;
            ally.verbState.siphonSourceId = undefined;
          }
          world.spawnParticles(ally.x, ally.y, '#22d3ee', 8, 170, [2, 3.8]);
          world.spawnFloatingText(ally.x, ally.y - ally.radius - 14, 'ENLACE ROTO', '#22d3ee', 'damage', 0.92);
          stunnedAllies += 1;
          break;
        }
      }
    }
    vs.tetherTargetIds.length = 0;
  }

  let manaRefund = 0;
  if (interrupter && interrupter.hp > 0) {
    manaRefund = spec.interruptManaRefund;
    world.withPlayer(interrupter, () => world.restoreMana(manaRefund, false));
    onT3ChannelInterruptedSystemic(world, interrupter);
    applyClutchReviveShortcut(world, interrupter, 't3_interrupt');
  }
  if (enemy.isBoss) onArenaBossT3Interrupted(world, enemy);

  world.spawnShockwave(enemy.x, enemy.y, enemy.radius + 64, '#22d3ee', 0.32);
  world.spawnParticles(enemy.x, enemy.y, '#a855f7', 16, 230, [2.2, 4.4]);
  const tag =
    reason === 'friendly_fire'
      ? '¡CANAL ROTO!'
      : manaRefund > 0
        ? `¡INTERRUMPIDO! +${manaRefund} MP`
        : '¡INTERRUMPIDO!';
  world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 22, tag, '#22d3ee', 'damage', 1.12);
  world.bus.emit('enemyChannelInterrupted', {
    enemyId: enemy.id,
    x: enemy.x,
    y: enemy.y,
    stunnedAllies,
    manaRefund,
    slot: interrupter?.slot,
  });
  return { interrupted: true, stunnedAllies, manaRefund };
}

/** Emits the T2 metallic lock-in SFX cue exactly once when a T2 threat enters <= 150ms before impact. */
export function tickTelegraphLockInCues(world: World): void {
  const lead = TELEGRAPH_TIERS.T2.lockInLeadSec;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const vs = e.verbState;
    if (e.attackState === 'windup' && e.attackTimer > 0 && e.attackTimer <= lead) {
      const tier = classifyEnemyAttackTelegraphTier(e.archetype, {
        explicitTier: e.telegraphTier,
        isHeavy: e.isHeavyTelegraph,
        damageAmount: e.damageAmount,
      });
      if (tier === 'T2' && !vs?.lockInFired) {
        (e.verbState ??= {}).lockInFired = true;
        world.bus.emit('enemyTelegraph', {
          enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, isHeavy: true, tier: 'T2', lockIn: true,
        });
      }
    }
    if (vs?.primedBlastTimer !== undefined && vs.primedBlastTimer > 0 && vs.primedBlastTimer <= lead && !vs.lockInFired) {
      vs.lockInFired = true;
      world.bus.emit('enemyTelegraph', {
        enemyId: e.id, archetype: e.archetype, x: e.x, y: e.y, isHeavy: true, tier: 'T2', lockIn: true,
      });
    }
  }

  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    if (m.timer > 0 && m.timer <= lead && !m.lockInFired && isDomeBreakerThreat(m.telegraphTier, m.isHeavyTelegraph, m.damage)) {
      m.lockInFired = true;
      world.bus.emit('enemyTelegraph', {
        enemyId: m.sourceEnemyId ?? -1, archetype: 'cinder_mortar', x: m.x, y: m.y, isHeavy: true, tier: 'T2', lockIn: true,
      });
    }
  }

  const echoes = world.runtime.deathEchoes;
  for (let i = 0; i < echoes.length; i++) {
    const echo = echoes[i];
    if (echo.timer > 0 && echo.timer <= lead && !echo.lockInFired && !echo.parried) {
      echo.lockInFired = true;
      world.bus.emit('enemyTelegraph', {
        enemyId: -echo.id, archetype: echo.sourceArchetype, x: echo.x, y: echo.y, isHeavy: true, tier: 'T2', lockIn: true,
      });
    }
  }
}
