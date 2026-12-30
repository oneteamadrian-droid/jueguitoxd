/**
 * Thin boss pattern dispatch facade backed by the exhaustive `BOSS_PATTERN_REGISTRY`.
 * Preserves deterministic SeededRng (`ai` / `vfx`) parity across all 11 boss archetypes.
 */
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../data/bosses';
import { FEEL } from '../../data/feel';
import { brokenPartsOf, isBossAttackLost } from '../bossBreaking';
import {
  BOSS_PATTERN_REGISTRY,
  type BossActiveContext,
  type BossPatternModule,
  type BossReleaseContext,
  type BossWindupContext,
} from './bosses/bossPatternRegistry';
import {
  finalizeBossWindup,
  MAX_BOSS_BEAMS,
  MAX_BOSS_MORTARS,
  MAX_BOSS_STATUS_ZONES,
} from './bosses/bossPatternShared';

export function pickCurrentBossAttack(cfg: BossArchetypeConfig, e: EnemyEntity): BossAttackKind {
  const all = cfg.phasePatterns[e.bossPhase];
  // What it has lost it no longer uses. Every phase keeps at least one attack (`bossParts.test.ts`).
  const left = brokenPartsOf(e) ? all.filter((attack) => !isBossAttackLost(e, attack)) : all;
  const list = left.length > 0 ? left : all;
  return list[e.bossPatternIndex % list.length];
}

export function startBossPatternWindup(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  angleToPlayer: number,
): void {
  const attack = pickCurrentBossAttack(cfg, e);
  e.attackState = 'windup';
  e.bossSubStep = 0;
  e.telegraphAngle = angleToPlayer;
  BOSS_PATTERN_REGISTRY[cfg.id].windup({
    world,
    boss: e,
    player,
    cfg,
    attack,
    angleToPlayer,
  });
  finalizeBossWindup(world, e, attack);
}

export function executeBossPatternRelease(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  chillMult: number,
): void {
  const attack = pickCurrentBossAttack(cfg, e);
  e.squashX = FEEL.squash.enemyFire.x;
  e.squashY = FEEL.squash.enemyFire.y;
  BOSS_PATTERN_REGISTRY[cfg.id].release({
    world,
    boss: e,
    player,
    cfg,
    attack,
    chillMult,
  });
}

export function updateBossPatternActive(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  dt: number,
): void {
  const attack = pickCurrentBossAttack(cfg, e);
  e.attackTimer -= dt;
  BOSS_PATTERN_REGISTRY[cfg.id].updateActive({
    world,
    boss: e,
    player,
    cfg,
    attack,
    dt,
  });
}

export {
  BOSS_PATTERN_REGISTRY,
  MAX_BOSS_BEAMS,
  MAX_BOSS_MORTARS,
  MAX_BOSS_STATUS_ZONES,
  type BossActiveContext,
  type BossPatternModule,
  type BossReleaseContext,
  type BossWindupContext,
};
