/**
 * Bright-room duels of Act 1, stages 2 to 5. An Anudado (alone in 2-3, paired with a Mudo in 4-5)
 * stands waiting in silence until the hero closes in, hurts them, hits the shield, or 9 s pass.
 * At half health or when his partner falls, the Anudado drops his shield for good and chains two charges.
 *
 * Solo only. Phases live in `enemy.duel` and advance only in `updateDuelSystem`. Rolls come from their
 * own seeded stream, never from `world.rngs`.
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { StageGraph } from '../core/expedition/stageGraphGenerator';
import type { EnemyEntity } from '../core/types';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import {
  createDuelState,
  DUEL_LINES,
  DUEL_RULES as RULES,
  type DroppedShield,
  type DuelState,
} from '../data/duelRoom';
import { MAREA_MORALE_RULES } from '../data/mareaRanks';
import { FIGURE_HEX } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { isDuelRoom } from './duelState';
import { ensureSafeSpawnClearance } from './encounterDirector';
import { clearEnemyAttackCommit } from './mareaMorale';
import { getScreenTextOwner } from './screenClarity';

const TIMER_EPSILON = 1e-6;

type LivingDuelist = EnemyEntity & { duel: DuelState };

// ---------------------------------------------------------------- booking

/** Books duel rooms along the critical path so no two consecutive rooms share the same encounter type. */
export function reserveDuelRooms(world: World, graph: StageGraph): void {
  if (graph.actId !== 'act_1_bastion' || !RULES.stages.some((s) => s === graph.stageIndex)) return;
  if (world.netRole !== 'solo' || world.players.length !== 1 || world.runtime.activeIncursionProfile) return;
  const path = graph.nodeOrder.map((id) => graph.nodes[id]).filter((n) => n?.isCriticalPath);
  let prev: 'escuadra' | 'acecho' | 'duelo' = 'escuadra'; // the start room is a squad
  for (let i = 1; i < path.length - 1; i++) {
    const node = path[i];
    const next = path[i + 1];
    if (node.encounterKind === 'acecho') {
      prev = 'acecho';
      continue;
    }
    const nextIsSquad = next.isStageExit && (next.kind === 'combat' || next.kind === 'elite');
    const duel: boolean = node.kind === 'combat' && (prev === 'escuadra' || (prev === 'acecho' && nextIsSquad));
    if (duel) {
      node.encounterKind = 'duelo';
      node.mutator = 'none';
    }
    prev = duel ? 'duelo' : 'escuadra';
  }
}

// ---------------------------------------------------------------- cast

/** Fills the bright duel room with its Anudado (and Mudo from stage 4). False in any other room. */
export function spawnDuelists(world: World): boolean {
  if (!isDuelRoom(world)) return false;
  delete world.room.droppedShield;

  const diff = resolveWorldDifficultyContext(world);
  const rng = new SeededRng(`${world.seed}:duelists:${world.room.roomNumber}`);
  const pair = diff.stageIndex >= RULES.pairFromStage;
  const cx = world.room.width * 0.5;
  const cy = world.room.height * 0.5;
  const door = world.room.playerSpawn;

  const cast = pair
    ? [
        { archetype: RULES.anudadoArchetype, rank: 'anudado' as const, mult: RULES.anudadoHpMultPair, x: cx - RULES.pairOffsetPx, y: cy },
        { archetype: RULES.mudoArchetype, rank: 'mudo' as const, mult: RULES.mudoHpMult, x: cx + RULES.pairOffsetPx, y: cy },
      ]
    : [
        { archetype: RULES.anudadoArchetype, rank: 'anudado' as const, mult: RULES.anudadoHpMultSolo, x: cx, y: cy },
      ];

  for (const spec of cast) {
    const at = ensureSafeSpawnClearance(world.room, { x: spec.x, y: spec.y }, [door]);
    const e = createEnemy(world.allocId(), spec.archetype, at, diff.stageIndex, rng, {
      noHpBloat: true,
      playerCount: world.playerCount,
      actOrder: diff.actOrder,
      stageIndex: diff.stageIndex,
      roomStepFromEntry: diff.roomStepFromEntry,
    });
    e.maxHp = Math.round(e.maxHp * spec.mult);
    e.hp = e.maxHp;
    e.mareaRank = spec.rank;
    e.mareaMorale = { phase: 'steady', hesitationTimer: 0 };
    e.duel = createDuelState(e.hp, pair);
    e.angle = Math.atan2(door.y - at.y, door.x - at.x);
    if (spec.archetype === RULES.anudadoArchetype) {
      (e.verbState ??= {}).shieldFacingAngle = e.angle;
    }
    world.enemies.push(e);
  }

  const count = cast.length;
  world.encounter.initialEnemyCount = count;
  world.encounter.waveLivingBaseline = count;
  world.encounter.totalWaves = 1;
  world.encounter.wavesSpawned = 1;
  world.bus.emit('act1RoomCue', { cue: pair ? 'act1_duel_pair_entry' : 'act1_duel_entry' });
  return true;
}

// ---------------------------------------------------------------- combat tick

function dropShield(world: World, e: LivingDuelist): void {
  clearEnemyAttackCommit(world, e);
  e.duel.phase = 'dropping';
  e.duel.clock = 0;
  e.duel.wasActive = false;
  e.duel.chained = false;
  e.duel.chainNext = false;
  e.shieldDropped = true;
  e.baseSpeed *= RULES.droppedSpeedMult;

  const angle = e.verbState?.shieldFacingAngle ?? e.angle;
  const safe = findSafeArenaPosition(
    world.room,
    e.x + Math.cos(angle) * RULES.dropAheadPx,
    e.y + Math.sin(angle) * RULES.dropAheadPx,
    16,
    { x: e.x, y: e.y },
  );
  world.room.droppedShield = { x: safe.x, y: safe.y, angle, ownerId: e.id };
  world.bus.emit('shieldClanged', { enemyId: e.id, x: safe.x, y: safe.y });

  if (getScreenTextOwner() === null) {
    world.spawnFloatingText(e.x, e.y - e.radius - 18, DUEL_LINES.drop, FIGURE_HEX.sahriFreckle, 'voice', 1.05);
  }
  if (world.runtime.mareaMorale?.roomNumber === world.room.roomNumber) {
    world.runtime.mareaMorale.anudadoCalloutCooldown = MAREA_MORALE_RULES.anudadoCalloutCooldownSec;
  }
}

const isDuelistBusy = (e: EnemyEntity): boolean =>
  e.attackState !== 'idle' || (e.verbState?.phasedTimer ?? 0) > 0;

/** Solo tick of duelists: wait trigger, shield drop, chained second charge, and pair turn-taking. */
export function updateDuelSystem(world: World, dt: number): void {
  if (dt <= 0) return;

  if (!isDuelRoom(world)) {
    for (const e of world.enemies) {
      if (e.duel) delete e.duel;
      if (e.shieldDropped) delete e.shieldDropped;
    }
    if (world.room.droppedShield) delete world.room.droppedShield;
    return;
  }

  // A risen corpse of the Anudado in a Rift duel room inherits his lack of shield, with no duel state.
  const floorShield = world.room.droppedShield;
  if (floorShield) {
    for (const e of world.enemies) {
      if (e.archetype === RULES.anudadoArchetype && e.risenFromCorpseId === floorShield.ownerId) {
        e.shieldDropped = true;
      }
    }
  }

  if (world.player.hp <= 0) return;

  const duelists = world.enemies.filter(
    (e): e is LivingDuelist => e.duel !== undefined && !e.dying && e.hp > 0,
  );

  // Waiting phase: all waiting duelists start together on damage, shield clang, proximity after grace, or timeout.
  const waiting = duelists.filter((e) => e.duel.phase === 'waiting');
  if (waiting.length > 0) {
    let start = false;
    for (const e of waiting) {
      const d = e.duel;
      d.clock += dt;
      const dist = Math.hypot(e.x - world.player.x, e.y - world.player.y);
      if (
        e.hp < d.lastHp ||
        d.provoked ||
        d.clock >= RULES.startTimeoutSec - TIMER_EPSILON ||
        (d.clock >= RULES.startGraceSec - TIMER_EPSILON && dist <= RULES.startDistPx)
      ) {
        start = true;
      }
    }
    if (start) {
      for (const e of waiting) {
        e.duel.phase = 'fighting';
        e.duel.clock = 0;
        e.duel.lastHp = e.hp;
        e.attackCooldown = RULES.firstCooldownSec;
      }
    }
  }

  // Dropping phase: brief pause as the Anudado lets go of his door.
  for (const e of duelists) {
    if (e.duel.phase !== 'dropping') continue;
    e.duel.clock += dt;
    if (e.duel.clock >= RULES.dropSec - TIMER_EPSILON) {
      e.duel.phase = 'fighting';
      e.duel.clock = 0;
      e.attackCooldown = RULES.dropCooldownSec;
    }
  }

  // Fighting Anudado: first handle chained second charge, then check shield-drop trigger.
  for (const e of duelists) {
    if (e.archetype !== RULES.anudadoArchetype || e.duel.phase !== 'fighting') continue;
    const d = e.duel;
    const ended = d.wasActive && e.attackState !== 'active';
    d.wasActive = e.attackState === 'active';

    if (ended && e.shieldDropped) {
      if (d.chained || (e.stunTimer ?? 0) > 0 || e.attackTimer > RULES.wallSlamAboveSec) {
        d.chained = false;
        d.chainNext = false;
      } else {
        e.attackTimer = Math.min(e.attackTimer, RULES.chainRecoverySec);
        d.chained = true;
        d.chainNext = true;
      }
    }

    if (d.chainNext && e.attackState === 'idle') {
      e.attackCooldown = 0;
      d.chainNext = false;
    }

    if (
      !e.shieldDropped &&
      (e.attackState === 'idle' || e.attackState === 'recovery') &&
      (e.stunTimer ?? 0) <= 0 &&
      (e.hp <= e.maxHp * RULES.dropHpFrac || (d.hadPartner && duelists.length < 2))
    ) {
      dropShield(world, e);
    }
  }

  // Pair turn-taking: two fighting duelists never attack at the same time.
  if (duelists.length === 2 && duelists[0].duel.phase === 'fighting' && duelists[1].duel.phase === 'fighting') {
    const [a, b] = duelists;
    const aBusy = isDuelistBusy(a);
    const bBusy = isDuelistBusy(b);
    if (aBusy && !bBusy) {
      b.attackCooldown = Math.max(b.attackCooldown, RULES.turnHoldSec);
    } else if (bBusy && !aBusy) {
      a.attackCooldown = Math.max(a.attackCooldown, RULES.turnHoldSec);
    } else if (
      !aBusy &&
      !bBusy &&
      a.attackCooldown <= RULES.turnReadySec &&
      b.attackCooldown <= RULES.turnReadySec &&
      (a.stunTimer ?? 0) <= 0 &&
      Math.hypot(a.x - world.player.x, a.y - world.player.y) <= RULES.turnRangePx
    ) {
      b.attackCooldown = RULES.turnHoldSec;
    }
  }
}

// ---------------------------------------------------------------- movement hold

/** Holds a duelist in place while waiting or dropping his shield. False lets ordinary archetype AI run. */
export function stepDuelist(world: World, e: EnemyEntity): boolean {
  const duel = e.duel;
  if (!duel || !isDuelRoom(world) || (duel.phase !== 'waiting' && duel.phase !== 'dropping')) return false;
  e.vx *= 0.78;
  e.vy *= 0.78;
  e.angle = Math.atan2(world.player.y - e.y, world.player.x - e.x);
  if (e.archetype === RULES.anudadoArchetype) {
    (e.verbState ??= {}).shieldFacingAngle = e.angle;
  }
  if (e.hasAttackToken || e.attackState !== 'idle') clearEnemyAttackCommit(world, e);
  return true;
}

// ---------------------------------------------------------------- saves

/** Sanitizes duel states, dropped-shield flags and floor shield on resume. Old saves remain untouched. */
export function sanitizeDuelists(world: World): void {
  const inDuelRoom = isDuelRoom(world);

  if ('droppedShield' in world.room) {
    const raw = world.room.droppedShield as Partial<DroppedShield> | null | undefined;
    const valid =
      inDuelRoom &&
      typeof raw === 'object' &&
      raw !== null &&
      typeof raw.x === 'number' && Number.isFinite(raw.x) &&
      typeof raw.y === 'number' && Number.isFinite(raw.y) &&
      typeof raw.angle === 'number' && Number.isFinite(raw.angle) &&
      typeof raw.ownerId === 'number' && Number.isInteger(raw.ownerId);
    if (valid) {
      world.room.droppedShield = { x: raw.x!, y: raw.y!, angle: raw.angle!, ownerId: raw.ownerId! };
    } else {
      delete world.room.droppedShield;
    }
  }

  for (const e of world.enemies) {
    if ('shieldDropped' in e) {
      if (!(inDuelRoom && e.shieldDropped === true && e.archetype === RULES.anudadoArchetype)) {
        delete e.shieldDropped;
      }
    }
    if (!('duel' in e)) continue;
    const isDuelArchetype = e.archetype === RULES.anudadoArchetype || e.archetype === RULES.mudoArchetype;
    if (!inDuelRoom || e.dying || !isDuelArchetype) {
      delete e.duel;
      continue;
    }
    const raw = typeof e.duel === 'object' && e.duel !== null ? (e.duel as Partial<DuelState>) : null;
    const rebuilt = createDuelState(e.hp, raw?.hadPartner === true);
    if (raw?.phase === 'fighting' || raw?.phase === 'dropping') {
      rebuilt.phase = 'fighting';
    }
    e.duel = rebuilt;
  }
}
