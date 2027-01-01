/**
 * Dynamic Multi-Wave Combat Room Director & 0.9s Pre-Spawn Telegraph System.
 * Replaces static single-batch rooms with escalating reinforcement waves triggered
 * mid-fight (`<= reinforcementThresholdPct` living enemies, default 0.35, or `<= 2`),
 * with 0.9s ground telegraphs + audio cues at safe spawn points (>= 220px from players).
 * Pure headless TypeScript (SeededRng deterministic, zero DOM).
 */
import { crowdFor } from '../core/config';
import { recordCodexDiscovery } from '../core/codex';
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { EnemyArchetype, PendingWaveSpawnTelegraph, RoomMutatorId, RuleEliteAffixId } from '../core/types';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import { getCampaignActById } from '../data/campaignActs';
import { RULE_ELITE_AFFIX_CATALOG } from '../data/eliteAffixes';
import { ENCOUNTER_CONSTANTS } from '../data/encounters';
import { isNewVerbArchetype } from '../data/enemyArchetypesNew';
import { getExpeditionStageDef } from '../data/expeditionStages';
import { REINFORCEMENT_THRESHOLD_MAX } from '../data/riftPressureRules';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { ENCOUNTER_COMPOSITION_MAP, ensureSafeSpawnClearance, type EncounterCompositionId } from './encounterDirector';
import { assignRuleEliteAffix } from './enemyAI/ruleEliteAffixes';
import { maybeNameResonante } from './echoNamesSystem';
import { assignReinforcementMareaRank } from './mareaMorale';
import { enforceResonanteRoomCaps, swapPoolFillerForResonante } from './resonanteSpawning';
import { applyRiftReinforcementThreshold, stackExtraEliteAffixes } from './riftPressureRuntime';
import { onTruceReinforcementSpawned } from './truceSystem';

export const WAVE_TELEGRAPH_DURATION_SEC = 0.9 as const;
export const DEFAULT_REINFORCEMENT_THRESHOLD_PCT = 0.35 as const;
export const MIN_LIVING_REINFORCEMENT_TRIGGER = 2 as const;

export interface CombatRoomWaveConfig {
  readonly totalWaves: 1 | 2 | 3;
  readonly reinforcementThresholdPct: number;
  readonly wave2Count: number;
  readonly wave3Count: number;
  readonly wave2ExtraElites: number;
  readonly wave3ExtraElites: number;
  readonly isFastBurstWave2: boolean;
}

export interface ResolveWaveConfigInput {
  actOrder: number;
  stageIndex: number;
  isStage1Room1: boolean;
  isEliteRoom: boolean;
  isBossRoom: boolean;
  isBonusRoom: boolean;
  mutator: RoomMutatorId;
  stageExtraEnemyCount: number;
  playerCount?: number;
  reinforcementThresholdPct?: number;
}

/**
 * Computes deterministic wave count & reinforcement squad sizing by Act × Stage progression:
 * - Boss rooms, Sanctuary/Bonus rooms, and Ambush mutator rooms keep their own wave systems (`totalWaves = 1`).
 * - Stage 1-1 Room 1: 1 initial wave + 1 fast reinforcement burst (3–4 enemies).
 * - Stages 1-2 to 1-5 (and non-entry 1-1 rooms): 2 full waves (pressure/elites on higher stages).
 * - Acts 2–3: 2–3 waves (wiring `stageDef.extraEnemyCount`).
 * - Acts 4–5: 3 relentless waves.
 */
export function resolveCombatRoomWaveConfig(input: ResolveWaveConfigInput): CombatRoomWaveConfig {
  const threshold = Number.isFinite(input.reinforcementThresholdPct)
    ? Math.max(0.2, Math.min(REINFORCEMENT_THRESHOLD_MAX, input.reinforcementThresholdPct!))
    : DEFAULT_REINFORCEMENT_THRESHOLD_PCT;

  if (input.isBossRoom || input.isBonusRoom || input.mutator === 'ambush_waves') {
    return {
      totalWaves: 1,
      reinforcementThresholdPct: threshold,
      wave2Count: 0,
      wave3Count: 0,
      wave2ExtraElites: 0,
      wave3ExtraElites: 0,
      isFastBurstWave2: false,
    };
  }

  const act = Math.max(1, Math.floor(input.actOrder));
  const stage = Math.max(1, Math.min(5, Math.floor(input.stageIndex)));
  const extra = Math.max(0, Math.floor(input.stageExtraEnemyCount));
  const crowd = (alone: number): number => crowdFor(alone, input.playerCount ?? 1);

  if (act === 1 && stage === 1 && input.isStage1Room1) {
    return {
      totalWaves: 2,
      reinforcementThresholdPct: threshold,
      wave2Count: crowd(3),
      wave3Count: 0,
      wave2ExtraElites: input.isEliteRoom ? 1 : 0,
      wave3ExtraElites: 0,
      isFastBurstWave2: true,
    };
  }

  if (act === 1) {
    return {
      totalWaves: 2,
      reinforcementThresholdPct: threshold,
      wave2Count: crowd(4 + extra),
      wave3Count: 0,
      wave2ExtraElites: stage >= 3 || input.isEliteRoom ? 1 : 0,
      wave3ExtraElites: 0,
      isFastBurstWave2: false,
    };
  }

  if (act <= 3) {
    const totalWaves: 2 | 3 = stage >= 3 || input.isEliteRoom ? 3 : 2;
    return {
      totalWaves,
      reinforcementThresholdPct: threshold,
      wave2Count: crowd(4 + extra),
      wave3Count: totalWaves === 3 ? crowd(3 + extra) : 0,
      wave2ExtraElites: stage >= 2 || input.isEliteRoom ? 1 : 0,
      wave3ExtraElites: totalWaves === 3 ? (input.isEliteRoom || act >= 3 ? 2 : 1) : 0,
      isFastBurstWave2: false,
    };
  }

  // Acts 4–5: 3 relentless waves
  return {
    totalWaves: 3,
    reinforcementThresholdPct: threshold,
    wave2Count: crowd(5 + extra),
    wave3Count: crowd(4 + extra),
    wave2ExtraElites: 1,
    wave3ExtraElites: input.isEliteRoom || act >= 5 ? 2 : 1,
    isFastBurstWave2: false,
  };
}

/** Configures the room's dynamic multi-wave runtime immediately after initial wave spawning. */
export function configureRoomWavePlan(
  world: World,
  options: {
    stageExtraEnemyCount: number;
    isStage1Room1: boolean;
    reinforcementThresholdPct?: number;
  },
): CombatRoomWaveConfig {
  const diff = resolveWorldDifficultyContext(world);
  const config = resolveCombatRoomWaveConfig({
    actOrder: diff.actOrder,
    stageIndex: diff.stageIndex,
    isStage1Room1: options.isStage1Room1,
    isEliteRoom: world.room.isEliteRoom,
    isBossRoom: world.room.isBossRoom,
    isBonusRoom: world.room.isBonusRoom,
    mutator: world.room.mutator,
    stageExtraEnemyCount: options.stageExtraEnemyCount,
    playerCount: world.playerCount,
    reinforcementThresholdPct: applyRiftReinforcementThreshold(
      world,
      options.reinforcementThresholdPct ?? DEFAULT_REINFORCEMENT_THRESHOLD_PCT,
    ),
  });

  world.encounter.currentWave = 1;
  world.encounter.totalWaves = config.totalWaves;
  world.encounter.wavesSpawned = 1;
  world.encounter.waveLivingBaseline = Math.max(1, world.livingEnemyCount());
  world.encounter.reinforcementThresholdPct = config.reinforcementThresholdPct;
  world.encounter.pendingWaveTelegraphs = [];
  world.encounter.pendingWaveIndex = 0;
  world.encounter.waveStageExtraEnemyCount = options.stageExtraEnemyCount;
  world.encounter.waveIsStage1Room1 = options.isStage1Room1;
  return config;
}

/** Returns true while any combat wave has not yet materialized (locks doors & rewards). */
export function hasPendingCombatWaves(world: World): boolean {
  if (world.room.isBossRoom || world.room.isBonusRoom || world.room.mutator === 'ambush_waves') {
    return false;
  }
  const spawned = world.encounter.wavesSpawned ?? 1;
  const total = world.encounter.totalWaves ?? 1;
  const pendingCount = world.encounter.pendingWaveTelegraphs?.length ?? 0;
  return spawned < total || pendingCount > 0;
}

/** Evaluates whether the next reinforcement wave should begin its 0.9s telegraph now. */
export function shouldTriggerNextCombatWave(world: World): boolean {
  if (world.room.isBossRoom || world.room.isBonusRoom || world.room.mutator === 'ambush_waves') {
    return false;
  }
  const spawned = world.encounter.wavesSpawned ?? 1;
  const total = world.encounter.totalWaves ?? 1;
  if (spawned >= total) return false;
  if ((world.encounter.pendingWaveTelegraphs?.length ?? 0) > 0) return false;

  const living = world.livingEnemyCount();
  const baseline = Math.max(1, world.encounter.waveLivingBaseline ?? world.encounter.initialEnemyCount ?? 1);
  const threshold = world.encounter.reinforcementThresholdPct ?? DEFAULT_REINFORCEMENT_THRESHOLD_PCT;
  return living <= MIN_LIVING_REINFORCEMENT_TRIGGER || living / baseline <= threshold;
}

/** Archetype pool of the next reinforcement wave: composition, act signatures and, at most, one Resonante. */
export function buildWaveArchetypePool(world: World): Exclude<EnemyArchetype, 'boss'>[] {
  const compId = world.route.lastEncounterType as EncounterCompositionId | undefined;
  const comp = compId ? ENCOUNTER_COMPOSITION_MAP[compId] : undefined;
  const pool: Exclude<EnemyArchetype, 'boss'>[] = [];
  if (comp) {
    for (let i = 0; i < comp.coreArchetypes.length; i++) pool.push(comp.coreArchetypes[i]);
    for (let i = 0; i < comp.fillerArchetypes.length; i++) pool.push(comp.fillerArchetypes[i]);
  }
  const actId = world.runtime.stageGraph?.actId ?? world.runtime.campaignCtx?.actId;
  if (actId) {
    const sig = getCampaignActById(actId).hostile.signatureArchetypes;
    for (let i = 0; i < sig.length; i++) pool.push(sig[i]);
  }
  if (pool.length === 0) {
    pool.push('aegis_lancer', 'phase_stalker', 'cinder_mortar', 'feinter', 'sniper', 'zigzag');
  }
  const fillerStart = comp?.coreArchetypes.length ?? 0;
  swapPoolFillerForResonante(world, pool, fillerStart, comp ? fillerStart + comp.fillerArchetypes.length : pool.length);
  return pool;
}

/** Schedules the next reinforcement wave with 0.9s ground telegraphs + audio cue. */
export function scheduleNextCombatWave(world: World): boolean {
  const spawned = world.encounter.wavesSpawned ?? 1;
  const total = world.encounter.totalWaves ?? 1;
  if (spawned >= total || (world.encounter.pendingWaveTelegraphs?.length ?? 0) > 0) return false;

  const nextWave = spawned + 1;
  const diff = resolveWorldDifficultyContext(world);
  const stageDef = getExpeditionStageDef(diff.stageIndex);
  const cfg = resolveCombatRoomWaveConfig({
    actOrder: diff.actOrder,
    stageIndex: diff.stageIndex,
    isStage1Room1: Boolean(world.encounter.waveIsStage1Room1),
    isEliteRoom: world.room.isEliteRoom,
    isBossRoom: world.room.isBossRoom,
    isBonusRoom: world.room.isBonusRoom,
    mutator: world.room.mutator,
    stageExtraEnemyCount: world.encounter.waveStageExtraEnemyCount ?? stageDef.extraEnemyCount,
    playerCount: world.playerCount,
    reinforcementThresholdPct: world.encounter.reinforcementThresholdPct,
  });

  const desiredCount = nextWave === 2 ? cfg.wave2Count : cfg.wave3Count;
  const extraElites = nextWave === 2 ? cfg.wave2ExtraElites : cfg.wave3ExtraElites;
  const living = world.livingEnemyCount();
  const roomHeadroom = Math.max(1, ENCOUNTER_CONSTANTS.maxRoomEnemiesCap - living);
  const spawnCount = Math.max(1, Math.min(desiredCount, roomHeadroom));

  const waveRng = new SeededRng(`${world.seed}:wave:${world.room.roomNumber}:${diff.actOrder}:${diff.stageIndex}:${nextWave}`);
  const pool = buildWaveArchetypePool(world);
  const anchors = world.livingPlayers().length > 0 ? world.livingPlayers() : [world.room.playerSpawn];
  const spawns = world.room.enemySpawns;
  const usedAffixes = new Set<RuleEliteAffixId>();
  const telegraphs: PendingWaveSpawnTelegraph[] = [];

  for (let i = 0; i < spawnCount; i++) {
    const baseSpawn =
      spawns.length > 0
        ? spawns[(i + nextWave * 2) % spawns.length]
        : { x: world.room.width * (0.25 + (i % 3) * 0.25), y: world.room.height * 0.28 };
    const jittered = findSafeArenaPosition(
      world.room,
      baseSpawn.x + waveRng.range(-54, 54),
      baseSpawn.y + waveRng.range(-54, 54),
      24,
      baseSpawn,
    );
    const safePos = ensureSafeSpawnClearance(world.room, jittered, anchors);
    const archetype = waveRng.pick(pool);
    const isElite = i < extraElites;
    let ruleAffix: RuleEliteAffixId | undefined;
    if (isElite) {
      const remaining = RULE_ELITE_AFFIX_CATALOG.filter((a) => !usedAffixes.has(a.id));
      ruleAffix = waveRng.pick(remaining.length > 0 ? remaining : RULE_ELITE_AFFIX_CATALOG).id;
      usedAffixes.add(ruleAffix);
    }
    telegraphs.push({
      id: world.allocId(),
      x: Math.round(safePos.x),
      y: Math.round(safePos.y),
      archetype,
      isElite,
      ruleAffix,
      hasShield: isElite || (diff.actOrder >= 3 && i === 0),
      timer: WAVE_TELEGRAPH_DURATION_SEC,
      maxTimer: WAVE_TELEGRAPH_DURATION_SEC,
      waveIndex: nextWave,
    });
    enforceResonanteRoomCaps(world, pool, telegraphs);
  }

  world.encounter.pendingWaveTelegraphs = telegraphs;
  world.encounter.pendingWaveIndex = nextWave;

  // Emit spatial audio cue + readable wave arrival banner
  const avgX = telegraphs.reduce((s, t) => s + t.x, 0) / telegraphs.length;
  const avgY = telegraphs.reduce((s, t) => s + t.y, 0) / telegraphs.length;
  emitCombatPresentationFx(world, {
    type: 'reinforcement',
    x: avgX,
    y: avgY,
    archetype: telegraphs[0].archetype,
    isElite: extraElites > 0,
    kind: cfg.isFastBurstWave2 ? 'burst' : 'wave',
    value: nextWave,
    amount: total,
  });
  return true;
}

/**
 * Ticks pending 0.9s wave spawn telegraphs (materializing enemies at timer <= 0)
 * and triggers the next reinforcement wave as soon as living enemies drop to <= threshold or <= 2.
 */
export function updateDynamicWaveDirector(
  world: World,
  dt: number,
): { telegraphsStarted: boolean; enemiesMaterialized: number } {
  let enemiesMaterialized = 0;
  const pending = world.encounter.pendingWaveTelegraphs;

  if (pending && pending.length > 0) {
    const diff = resolveWorldDifficultyContext(world);
    const waveNum = world.encounter.pendingWaveIndex || (world.encounter.wavesSpawned ?? 1) + 1;
    const matRng = new SeededRng(`${world.seed}:wave_mat:${world.room.roomNumber}:${waveNum}`);
    const remaining: PendingWaveSpawnTelegraph[] = [];
    const anchors = world.livingPlayers().length > 0 ? world.livingPlayers() : [world.room.playerSpawn];
    const focusTarget = anchors[0];

    for (let i = 0; i < pending.length; i++) {
      const t = pending[i];
      t.timer -= dt;
      if (t.timer > 0) {
        remaining.push(t);
        continue;
      }
      const enemy = createEnemy(
        world.allocId(),
        t.archetype,
        { x: t.x, y: t.y },
        diff.stageIndex,
        matRng,
        {
          isElite: t.isElite,
          ruleAffixes: t.ruleAffix ? [t.ruleAffix] : undefined,
          hasShield: t.hasShield,
          noHpBloat: true,
          playerCount: world.playerCount,
          actOrder: diff.actOrder,
          stageIndex: diff.stageIndex,
          roomStepFromEntry: diff.roomStepFromEntry,
        },
      );
      const faceAng = Math.atan2(focusTarget.y - t.y, focusTarget.x - t.x);
      enemy.angle = faceAng;
      if (t.archetype === 'aegis_lancer') {
        (enemy.verbState ??= {}).shieldFacingAngle = faceAng;
      }
      if (t.ruleAffix) {
        assignRuleEliteAffix(enemy, t.ruleAffix);
      }
      stackExtraEliteAffixes(world, enemy);
      if (isNewVerbArchetype(t.archetype)) {
        recordCodexDiscovery('enemies', t.archetype);
      }
      maybeNameResonante(world, enemy);
      assignReinforcementMareaRank(world, enemy);
      world.enemies.push(enemy);
      onTruceReinforcementSpawned(world, enemy);
      emitCombatPresentationFx(world, { type: 'reinforcement_spawn', x: t.x, y: t.y, isElite: t.isElite });
      enemiesMaterialized += 1;
    }

    world.encounter.pendingWaveTelegraphs = remaining;
    if (remaining.length === 0 && enemiesMaterialized > 0) {
      world.encounter.wavesSpawned = waveNum;
      world.encounter.currentWave = waveNum;
      world.encounter.pendingWaveIndex = 0;
      world.encounter.waveLivingBaseline = Math.max(1, world.livingEnemyCount());
      world.encounter.midRoomReinforcementsSpawned = true;
    }
    return { telegraphsStarted: false, enemiesMaterialized };
  }

  if (shouldTriggerNextCombatWave(world)) {
    const started = scheduleNextCombatWave(world);
    return { telegraphsStarted: started, enemiesMaterialized: 0 };
  }

  return { telegraphsStarted: false, enemiesMaterialized: 0 };
}
