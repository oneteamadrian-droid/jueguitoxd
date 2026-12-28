/**
 * Act 1 per-room light assignment, Marea lamp-cutter behavior, player relighting, and save sanitization.
 * Solo only, deterministic, headless-safe (zero DOM, zero Math.random).
 */
import type { StageGraph, StageGraphNode } from '../core/expedition/stageGraphGenerator';
import { recordStoryFact } from '../core/narrative/storyFacts';
import type { EnemyEntity, RoomLayout } from '../core/types';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import { isEligibleForMareaRank } from '../data/mareaRanks';
import {
  createLampPanel,
  LAMP_RULES,
  type LampPanelState,
  type LampState,
  type RoomLightKind,
} from '../data/roomLight';
import { SeededRng } from '../engine/SeededRng';
import { computeObstacleAwareSteerAngle, getRoomSolids } from './enemyAI/squadTacticsBrain';
import { clearEnemyAttackCommit, isEnemyHesitating, isEnemySurrendered } from './mareaMorale';
import { isSceneSilent } from './reyesState';
import { isTruceHeld } from './truceState';

const TIMER_EPSILON = 1e-6;

function isValidLightKind(value: unknown): value is RoomLightKind {
  return value === 'clara' || value === 'penumbra' || value === 'cambia' || value === 'oscura';
}

function isValidLampState(value: unknown): value is LampState {
  return value === 'on' || value === 'failing' || value === 'off' || value === 'relit';
}

function isExcludedMutator(mutator: StageGraphNode['mutator']): boolean {
  return mutator === 'ambush_waves' || mutator === 'cursed_bounty';
}

/** Assigns deterministic Act 1 room lighting and at most one `cambia` lamp panel per solo stage. */
export function assignRoomLight(
  world: World,
  graph: StageGraph,
  node: StageGraphNode,
  layout: RoomLayout,
): void {
  if (
    world.netRole !== 'solo' ||
    world.players.length !== 1 ||
    Boolean(world.runtime.activeIncursionProfile) ||
    graph.actId !== 'act_1_bastion' ||
    (node.kind !== 'start' && node.kind !== 'combat' && node.kind !== 'elite') ||
    isExcludedMutator(node.mutator)
  ) {
    return;
  }

  const truceNodeId = world.runtime.truce?.nodeId;
  const criticalCandidates: string[] = [];
  const optionalCandidates: string[] = [];
  for (const id of graph.nodeOrder) {
    const n = graph.nodes[id];
    if (!n) continue;
    if (
      n.kind === 'combat' &&
      !n.isStageExit &&
      n.id !== graph.startNodeId &&
      n.id !== truceNodeId &&
      n.encounterKind === undefined &&
      !isExcludedMutator(n.mutator)
    ) {
      if (n.isCriticalPath) criticalCandidates.push(n.id);
      else optionalCandidates.push(n.id);
    }
  }
  const candidates = criticalCandidates.length > 0 ? criticalCandidates : optionalCandidates;

  const cambiaNodeId =
    candidates.length > 0
      ? new SeededRng(`${graph.seed}:act:${graph.actId}:s${graph.stageIndex}:room_light`).pick(candidates)
      : null;

  let kind: RoomLightKind;
  if (node.id === graph.startNodeId || node.kind === 'start') {
    kind = 'clara';
  } else if (node.id === truceNodeId) {
    kind = 'clara';
  } else if (node.encounterKind === 'acecho') {
    kind = 'oscura';
  } else if (node.encounterKind === 'duelo') {
    kind = 'clara';
  } else if (node.id === cambiaNodeId) {
    kind = 'cambia';
  } else if (node.kind === 'elite') {
    kind = 'penumbra';
  } else if (node.distanceFromStart % 2 === 1) {
    kind = 'penumbra';
  } else {
    kind = 'clara';
  }

  layout.lightKind = kind;
  if (kind === 'cambia') {
    const pos = findSafeArenaPosition(
      layout,
      layout.width * LAMP_RULES.panelXFrac,
      layout.height * LAMP_RULES.panelYFrac,
      LAMP_RULES.panelRadius,
      layout.playerSpawn,
    );
    layout.lampPanel = createLampPanel(pos.x, pos.y);
  }
}

function getActiveLampPanel(world: World): LampPanelState | null {
  const panel = world.room.lampPanel;
  if (!panel) return null;
  if (world.netRole !== 'solo' || world.players.length !== 1) return null;
  if (world.room.isBossRoom || world.room.isBonusRoom) return null;
  if (isSceneSilent(world)) return null;
  return panel;
}

function isCutterCandidate(e: EnemyEntity): boolean {
  if (!isEligibleForMareaRank(e) || e.hp <= 0) return false;
  if (isEnemySurrendered(e) || isEnemyHesitating(e) || isTruceHeld(e)) return false;
  if (e.mareaRank === 'mudo' || e.mareaRank === 'acompasador') return false;
  return e.attackState === 'idle';
}

function pickNearestCutter(candidates: readonly EnemyEntity[], panel: LampPanelState): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const e = candidates[i];
    const d = Math.hypot(e.x - panel.x, e.y - panel.y);
    if (!best || d < bestDist - 1e-4 || (Math.abs(d - bestDist) <= 1e-4 && e.id < best.id)) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

function pickLampCutter(world: World, panel: LampPanelState): EnemyEntity | null {
  const candidates = world.enemies.filter(isCutterCandidate);
  if (candidates.length === 0) return null;
  const orilleros = candidates.filter((e) => e.mareaRank === 'orillero');
  return pickNearestCutter(orilleros.length > 0 ? orilleros : candidates, panel);
}

function releaseCutter(panel: LampPanelState): void {
  panel.cutterId = null;
  panel.pull = 0;
  panel.cutterSec = 0;
  panel.attempts += 1;
  panel.waitSec = LAMP_RULES.retrySec;
}

/** Solo simulation tick for lamp panel countdown, cutter timeout, flicker-to-dark, and player relight hold. */
export function updateRoomLampsSystem(world: World, dt: number): void {
  if (dt <= 0) return;
  const panel = getActiveLampPanel(world);
  if (!panel) return;

  if (panel.state === 'on') {
    if (panel.cutterId === null) {
      if (panel.attempts >= LAMP_RULES.maxAttempts) return;
      const candidate = pickLampCutter(world, panel);
      if (!candidate) return;
      panel.waitSec -= dt;
      if (panel.waitSec <= TIMER_EPSILON) {
        panel.waitSec = 0;
        panel.cutterId = candidate.id;
        panel.cutterSec = 0;
        panel.pull = 0;
      }
      return;
    }

    const cutter = world.enemies.find((e) => e.id === panel.cutterId);
    const unavailable =
      !cutter ||
      cutter.dying ||
      cutter.hp <= 0 ||
      isEnemySurrendered(cutter) ||
      isEnemyHesitating(cutter) ||
      isTruceHeld(cutter);
    if (unavailable || panel.cutterSec > LAMP_RULES.cutterMaxSec) {
      releaseCutter(panel);
      return;
    }
    panel.cutterSec += dt;
    if (panel.cutterSec > LAMP_RULES.cutterMaxSec) {
      releaseCutter(panel);
    }
    return;
  }

  if (panel.state === 'failing') {
    panel.clock += dt;
    if (panel.clock >= LAMP_RULES.failSec - TIMER_EPSILON) {
      panel.state = 'off';
      panel.hold = 0;
      world.bus.emit('act1RoomCue', { cue: 'act1_lamps_out' });
    }
    return;
  }

  if (panel.state === 'off') {
    if (world.playersInCircle(panel.x, panel.y, LAMP_RULES.relightReachPx).length > 0) {
      panel.hold += dt;
      if (panel.hold >= LAMP_RULES.relightSec - TIMER_EPSILON) {
        panel.state = 'relit';
        panel.hold = 0;
        recordStoryFact(world, 'marea.lamps.relit');
      }
    } else {
      panel.hold = 0;
    }
  }
}

/** Steers the assigned Marea lamp cutter toward the wall panel and pulls the lever. Returns true when active. */
export function stepLampCutter(world: World, e: EnemyEntity, dt: number, chillMult: number): boolean {
  const panel = getActiveLampPanel(world);
  if (!panel || panel.state !== 'on' || panel.cutterId !== e.id) return false;

  if (e.hasAttackToken || e.attackState !== 'idle') {
    clearEnemyAttackCommit(world, e);
  }

  const dx = panel.x - e.x;
  const dy = panel.y - e.y;
  const dist = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);

  if (dist > LAMP_RULES.cutterReachPx) {
    panel.pull = 0;
    const steer = computeObstacleAwareSteerAngle(getRoomSolids(world), e.x, e.y, panel.x, panel.y, e.radius, 0);
    const spd = e.baseSpeed * LAMP_RULES.cutterSpeedMult * chillMult;
    const blend = Math.min(1, dt * 6);
    e.vx += (Math.cos(steer) * spd - e.vx) * blend;
    e.vy += (Math.sin(steer) * spd - e.vy) * blend;
    e.angle = ang;
    return true;
  }

  e.vx *= 0.78;
  e.vy *= 0.78;
  e.angle = ang;
  panel.pull += dt;
  if (panel.pull >= LAMP_RULES.pullSec - TIMER_EPSILON) {
    panel.state = 'failing';
    panel.clock = 0;
    panel.pull = 0;
    panel.cutterId = null;
    panel.cutterSec = 0;
  }
  return true;
}

function nonNeg(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** Validates and normalizes `lightKind` and `lampPanel` on save resume or room revisit. */
export function sanitizeRoomLamps(room: RoomLayout, enemies: readonly EnemyEntity[]): void {
  if (room.lightKind !== undefined && !isValidLightKind(room.lightKind)) {
    delete room.lightKind;
    delete room.lampPanel;
    return;
  }
  if (room.lightKind !== 'cambia') {
    if (room.lampPanel !== undefined) delete room.lampPanel;
    return;
  }

  const panel = room.lampPanel;
  if (
    !panel ||
    typeof panel !== 'object' ||
    !isValidLampState(panel.state) ||
    typeof panel.x !== 'number' ||
    !Number.isFinite(panel.x) ||
    typeof panel.y !== 'number' ||
    !Number.isFinite(panel.y)
  ) {
    delete room.lightKind;
    delete room.lampPanel;
    return;
  }

  panel.clock = nonNeg(panel.clock, 0);
  panel.waitSec = nonNeg(panel.waitSec, LAMP_RULES.firstCutSec);
  panel.attempts = Math.max(0, Math.min(LAMP_RULES.maxAttempts, Math.floor(nonNeg(panel.attempts, 0))));
  panel.cutterSec = nonNeg(panel.cutterSec, 0);
  panel.pull = nonNeg(panel.pull, 0);
  panel.hold = nonNeg(panel.hold, 0);

  if (panel.cutterId !== null) {
    const alive =
      typeof panel.cutterId === 'number' &&
      Number.isFinite(panel.cutterId) &&
      enemies.some((e) => e.id === panel.cutterId && !e.dying && e.hp > 0);
    if (!alive) {
      panel.cutterId = null;
      panel.cutterSec = 0;
      panel.pull = 0;
      panel.waitSec = Math.max(1, panel.waitSec);
    }
  }
}
