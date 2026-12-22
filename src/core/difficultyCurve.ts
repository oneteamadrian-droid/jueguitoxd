/**
 * Canonical Hostile Act × Stage Difficulty Curve (replaces broken raw room-ID HP scaling).
 * Pure deterministic math helpers + world context resolution (zero DOM, zero RNG mutations).
 *
 * Regular & elite enemy HP:
 *   Act mult (1.00 / 1.45 / 2.00 / 2.65 / 3.40)
 *   × Stage mult (`stageDef.enemyHpScale`: 1.00 → 1.28)
 *   × Intra-stage room step (+8% per room step from stage entry, capped at +24%)
 *   Max regular HP at 5-5 (step 3+): 3.40 × 1.28 × 1.24 = 5.396x base (strictly <= 5.6x, never 60x).
 *
 * Boss HP:
 *   Base boss HP × Act mult × Stage boss factor (1.00 → 1.40 across stages 1–5; never raw room ID).
 */
import { getCampaignActById } from '../data/campaignActs';
import { EXPEDITION_STAGES_PER_ACT, getExpeditionStageDef, type ExpeditionStageIndex } from '../data/expeditionStages';
import type { World } from './World';

export const ACT_HP_MULTIPLIERS: readonly [number, number, number, number, number] = [
  1.0,
  1.45,
  2.0,
  2.65,
  3.4,
] as const;

export const INTRA_STAGE_ROOM_STEP_HP_PCT = 0.08 as const;
export const INTRA_STAGE_ROOM_STEP_MAX_BONUS = 0.24 as const;
export const INTRA_STAGE_MAX_ROOM_STEPS = 3 as const;

export const STAGE_BOSS_HP_FACTORS: readonly [number, number, number, number, number] = [
  1.0,
  1.1,
  1.2,
  1.3,
  1.4,
] as const;

export interface EnemyDifficultyContext {
  readonly actOrder: number;
  readonly stageIndex: ExpeditionStageIndex;
  readonly roomStepFromEntry: number;
}

/** Act HP multiplier: Act 1 = 1.00, Act 2 = 1.45, Act 3 = 2.00, Act 4 = 2.65, Act 5 = 3.40. */
export function getActHpMultiplier(actOrder: number): number {
  const safeAct = Math.max(1, Number.isFinite(actOrder) ? Math.floor(actOrder) : 1);
  if (safeAct <= ACT_HP_MULTIPLIERS.length) {
    return ACT_HP_MULTIPLIERS[safeAct - 1];
  }
  return +(ACT_HP_MULTIPLIERS[ACT_HP_MULTIPLIERS.length - 1] + (safeAct - ACT_HP_MULTIPLIERS.length) * 0.8).toFixed(3);
}

/** Stage boss HP factor across Stages 1–5: 1.00, 1.10, 1.20, 1.30, 1.40. */
export function getStageBossHpFactor(stageIndex: number): number {
  const clamped = Math.max(1, Math.min(EXPEDITION_STAGES_PER_ACT, Number.isFinite(stageIndex) ? Math.floor(stageIndex) : 1));
  return STAGE_BOSS_HP_FACTORS[clamped - 1];
}

/** Intra-stage room step HP multiplier: +8% per room step from stage entry, capped at +24%. */
export function getIntraStageRoomHpMultiplier(roomStepFromEntry: number): number {
  const step = Math.max(0, Math.min(INTRA_STAGE_MAX_ROOM_STEPS, Number.isFinite(roomStepFromEntry) ? Math.floor(roomStepFromEntry) : 0));
  return +(1 + Math.min(INTRA_STAGE_ROOM_STEP_MAX_BONUS, step * INTRA_STAGE_ROOM_STEP_HP_PCT)).toFixed(4);
}

/** Regular & elite enemy HP multiplier from Act × Stage × intra-stage room step. */
export function computeRegularEnemyHpScale(
  actOrder: number,
  stageIndex: number,
  roomStepFromEntry = 0,
): number {
  const actMult = getActHpMultiplier(actOrder);
  const stageDef = getExpeditionStageDef(stageIndex);
  const roomMult = getIntraStageRoomHpMultiplier(roomStepFromEntry);
  return +(actMult * stageDef.enemyHpScale * roomMult).toFixed(4);
}

/** Boss HP multiplier relative to Stage 1-1 base boss HP (Act mult × stage boss factor 1.00..1.40). */
export function computeBossEnemyHpScale(actOrder: number, stageIndex: number): number {
  const actMult = getActHpMultiplier(actOrder);
  const stageFactor = getStageBossHpFactor(stageIndex);
  return +(actMult * stageFactor).toFixed(4);
}

/**
 * Resolves the canonical Act × Stage × intra-stage step for a live `World`.
 * Never uses `computeUniqueStageRoomNumber` or raw room IDs as difficulty depth.
 */
export function resolveWorldDifficultyContext(world: World): EnemyDifficultyContext {
  const stageGraph = world.runtime.stageGraph;
  if (stageGraph) {
    const node = stageGraph.nodes[stageGraph.currentNodeId];
    const step = node ? Math.max(0, node.distanceFromStart) : Math.max(0, (world.room.roomInStage ?? 1) - 1);
    return {
      actOrder: Math.max(1, stageGraph.actOrder),
      stageIndex: stageGraph.stageIndex,
      roomStepFromEntry: Math.min(INTRA_STAGE_MAX_ROOM_STEPS, step),
    };
  }

  const campaignCtx = world.runtime.campaignCtx;
  const floor = Math.max(1, Math.floor(world.room.floorNumber || 1));
  let actOrder = 1;
  let stageNum = floor;
  if (campaignCtx?.inCampaignExpedition) {
    actOrder = Math.max(1, getCampaignActById(campaignCtx.actId).order);
    stageNum = Math.min(EXPEDITION_STAGES_PER_ACT, floor);
  } else if (floor > EXPEDITION_STAGES_PER_ACT) {
    actOrder = Math.floor((floor - 1) / EXPEDITION_STAGES_PER_ACT) + 1;
    stageNum = ((floor - 1) % EXPEDITION_STAGES_PER_ACT) + 1;
  }

  const stageIndex = Math.max(1, Math.min(EXPEDITION_STAGES_PER_ACT, stageNum)) as ExpeditionStageIndex;
  const roomStepFromEntry = Math.max(0, Math.min(INTRA_STAGE_MAX_ROOM_STEPS, Math.floor((world.room.roomInStage ?? 1) - 1)));
  return { actOrder, stageIndex, roomStepFromEntry };
}
