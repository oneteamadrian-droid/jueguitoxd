/**
 * Bodies that get up. In a Rift room a dead soldier beats twice per second and stands again at 4.11 s unless somebody
 * cuts it with a blade or a blast. Solo/host authoritative: guests only read `runtime.risingCorpses`. The timer is
 * simulation time and the Levantado rolls from its own seeded stream, so same-seed runs stay identical.
 */
import type { ActorFaction, RisingCorpse } from '../core/factionTypes';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { EnemyArchetype, EnemyEntity, PlayerEntity, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { isRiftPresentInRoom } from '../core/world/riftRoom';
import { FUSED_HP_SHARE, FUSED_RADIUS_PER_BODY, FUSED_SPEED_PER_BODY, resolveBodyPhase } from '../data/infection';
import { CORPSE_RULES, isHumanoidArchetype } from '../data/levantados';
import { isResonanteArchetype } from '../data/resonanteEntities';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../entities/Enemy';
import {
  initLevantadoLoopState,
  isLevantadoLastAction,
  recordEnemyLastActionOnDeath,
} from './levantadoBehavior';
import { doTheFallenComeBack, getDescentRiseRate, getMaxBeating, getRisenSpeedMult } from './descentState';
import { findFusingCorpses, getBodyInfectionPhase } from './infectionState';
import { isReyesDown } from './reyesState';
import { triggerSomaticFearBeat } from './somaticFearSystem';
import { isTruceBody, layTruceBody, mayLeaveTruceBody } from './truceState';
import { shouldSuppressNoiseSpawns } from './act1MontesSystem';
import { normalizeAngleDiff } from './weapons/weaponBallistics';

/** Absorbs the rounding left after adding many frame steps to a timer. */
const TIMER_EPSILON = 1e-6;
const RISE_ATTACK_DELAY_SEC = 0.6;

/** Hold duration required to cut a rising Name or Reyes, synced to the 4.11 s heartbeat pulse. */
export const HEAVY_CORPSE_CUT_HOLD_SEC = 0.75;
export const HEAVY_CORPSE_CUT_RANGE_PX = 96;

export interface HeavyCorpseCutStatus {
  readonly targetId: number | null;
  readonly progress01: number;
  readonly heartbeatSynced: boolean;
  readonly cutCompleted: boolean;
}

export function isLevantado(e: EnemyEntity): boolean {
  return e.risenFromCorpseId !== undefined;
}

/** True when a rising body is Reyes or a rising Name and requires a held cut instead of an instant slash. */
export function isHeavyCutCorpse(c: Pick<RisingCorpse, 'risenAs' | 'namedEchoId'>): boolean {
  return Boolean(c.risenAs || c.namedEchoId);
}

/** Computes the 0..1 phase of the neck-pulse gesture within the 0.5 s double-beat cadence. */
export function computeNeckPulsePhase(elapsedSec: number): number {
  const safe = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  return +((safe % CORPSE_RULES.beatSec) / CORPSE_RULES.beatSec).toFixed(4);
}

/** Side of an enemy from what it is, for guests and for runs saved before sides existed. */
export function resolveEnemyFaction(e: EnemyEntity): ActorFaction {
  return isLevantado(e) || isResonanteArchetype(e.archetype) || e.echoName || e.fallenEchoAllyId ? 'levantado' : 'marea';
}

export function hasBeatingCorpses(world: World): boolean {
  return world.runtime.risingCorpses.length > 0;
}

/** Nobody left to fight and nobody about to stand up, Reyes included. A Levantado counts as a living enemy. */
export function isRoomPacified(world: World): boolean {
  return !hasBeatingCorpses(world) && world.livingEnemyCount() === 0 && !isReyesDown(world);
}

function canLeaveBeatingCorpse(e: EnemyEntity): boolean {
  return isHumanoidArchetype(e.archetype) && !e.isBoss && e.faction === 'marea' && !e.echoName && !e.fallenEchoAllyId;
}

/** Called once per death. Past the cap, or outside a Rift room, the body is only remains on the floor. */
export function tryLeaveBeatingCorpse(world: World, e: EnemyEntity): boolean {
  const corpses = world.runtime.risingCorpses;
  if (world.netRole === 'client' || corpses.length >= CORPSE_RULES.maxBeating || shouldSuppressNoiseSpawns(world)) return false;
  if (!canLeaveBeatingCorpse(e) || !isRiftPresentInRoom(world) || !mayLeaveTruceBody(world)) return false;
  const lastAction = recordEnemyLastActionOnDeath(world, e);
  corpses.push({
    id: e.id,
    archetype: e.archetype,
    x: e.x,
    y: e.y,
    angle: Math.atan2(e.lastHitDirY ?? 0, e.lastHitDirX ?? 1),
    radius: e.radius,
    isElite: e.isElite,
    elapsed: 0,
    maxHp: e.maxHp,
    baseSpeed: e.baseSpeed,
    lastAction,
    neckPulseActive: true,
    neckPulsePhase: 0,
  });
  layTruceBody(world, e.id);
  return true;
}

function cutCorpses(world: World, isTouched: (corpse: RisingCorpse) => boolean): number {
  const corpses = world.runtime.risingCorpses;
  if (world.netRole === 'client' || corpses.length === 0) return 0;
  const cut = corpses.filter((c) => !isHeavyCutCorpse(c) && !isTruceBody(world, c.id) && isTouched(c));
  if (cut.length === 0) return 0;
  world.runtime.risingCorpses = corpses.filter((c) => !cut.includes(c));
  for (const c of cut) emitCombatPresentationFx(world, { type: 'corpse_cut', x: c.x, y: c.y, radius: c.radius });
  return cut.length;
}

/**
 * Cuts every ordinary nameless body inside a swing, with the same reach test the swing uses on enemies.
 * Rising Names and Reyes cannot be cut with a single tap; they use `stepHeavyCorpseCutHold`.
 */
export function cutCorpsesInMeleeArc(world: World, player: PlayerEntity, range: number, arcHalf: number, nearPx: number): number {
  return cutCorpses(world, (c) => {
    const dx = c.x - player.x;
    const dy = c.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > range + c.radius) return false;
    return dist <= player.radius + c.radius + nearPx || Math.abs(normalizeAngleDiff(Math.atan2(dy, dx), player.aimAngle)) <= arcHalf;
  });
}

/** Cuts every ordinary nameless body an explosive blast touches, whoever set it off. */
export function cutCorpsesInBlast(world: World, x: number, y: number, radius: number): number {
  return cutCorpses(world, (c) => Math.hypot(c.x - x, c.y - y) <= radius + c.radius);
}

/** Whose cut it is: the others walking by do not undo it. */
const cutterOf = new WeakMap<RisingCorpse, number>();

function isSomebodyElseCutting(world: World, corpse: RisingCorpse, player: PlayerEntity): boolean {
  const slot = cutterOf.get(corpse);
  return slot !== undefined && slot !== player.slot && world.players.some((p) => p.slot === slot && p.hp > 0);
}

/**
 * Reyes / Name 4.11 s Cut Weight:
 * Cutting a rising Name or Reyes requires holding the cut action briefly (~0.75 s) synced to the
 * 4.11 s heartbeat pulse, and triggers Tres's somatic fear beat.
 */
export function stepHeavyCorpseCutHold(
  world: World,
  player: PlayerEntity,
  holdingCut: boolean,
  dt: number,
): HeavyCorpseCutStatus {
  const corpses = world.runtime.risingCorpses;
  if (world.netRole === 'client' || corpses.length === 0 || player.hp <= 0) {
    return { targetId: null, progress01: 0, heartbeatSynced: false, cutCompleted: false };
  }

  let target: RisingCorpse | null = null;
  let bestDist = HEAVY_CORPSE_CUT_RANGE_PX;
  for (let i = 0; i < corpses.length; i++) {
    const c = corpses[i];
    if (!isHeavyCutCorpse(c) || isTruceBody(world, c.id)) continue;
    const d = Math.hypot(c.x - player.x, c.y - player.y);
    if (d <= bestDist + c.radius) {
      bestDist = d;
      target = c;
    }
  }

  if (!target || !holdingCut) {
    for (let i = 0; i < corpses.length; i++) {
      if (isHeavyCutCorpse(corpses[i]) && (corpses[i].cutHoldSec ?? 0) > 0 && !isSomebodyElseCutting(world, corpses[i], player)) {
        corpses[i].cutHoldSec = Math.max(0, (corpses[i].cutHoldSec ?? 0) - Math.max(0, dt) * 2);
      }
    }
    return {
      targetId: target?.id ?? null,
      progress01: target ? Math.min(1, (target.cutHoldSec ?? 0) / HEAVY_CORPSE_CUT_HOLD_SEC) : 0,
      heartbeatSynced: false,
      cutCompleted: false,
    };
  }

  cutterOf.set(target, player.slot);
  const prevHold = target.cutHoldSec ?? 0;
  if (prevHold <= TIMER_EPSILON) {
    triggerSomaticFearBeat(world, 'cut_name_or_reyes', 2.4);
  }
  const beatPhase = computeNeckPulsePhase(target.elapsed);
  const heartbeatSynced = beatPhase <= 0.45 || beatPhase >= 0.85;
  const nextHold = prevHold + Math.max(0, dt);
  target.cutHoldSec = nextHold;

  if (nextHold >= HEAVY_CORPSE_CUT_HOLD_SEC - TIMER_EPSILON) {
    world.runtime.risingCorpses = corpses.filter((c) => c.id !== target.id);
    emitCombatPresentationFx(world, { type: 'corpse_cut', x: target.x, y: target.y, radius: target.radius });
    return { targetId: target.id, progress01: 1, heartbeatSynced, cutCompleted: true };
  }

  return {
    targetId: target.id,
    progress01: Math.min(1, nextHold / HEAVY_CORPSE_CUT_HOLD_SEC),
    heartbeatSynced,
    cutCompleted: false,
  };
}

/** The body fell where nobody can reach it. */
export function removeBeatingCorpse(world: World, corpseId: number): void {
  world.runtime.risingCorpses = world.runtime.risingCorpses.filter((c) => c.id !== corpseId);
}

/** `fused`: the bodies that were beating beside it and get up inside it. */
function raiseLevantado(world: World, corpse: RisingCorpse, fused: readonly RisingCorpse[] = []): EnemyEntity {
  const rng = new SeededRng(`${world.seed}:levantado:${world.room.roomNumber}:${corpse.id}`);
  const e = createEnemy(world.allocId(), corpse.archetype, corpse, Math.max(1, world.room.floorNumber), rng, {
    isElite: corpse.isElite || fused.some((c) => c.isElite),
    noHpBloat: true,
  });
  e.faction = 'levantado';
  e.risenFromCorpseId = corpse.id;
  if (corpse.risenAs) e.risenAs = corpse.risenAs;
  else e.infection = { phase: resolveBodyPhase(getBodyInfectionPhase(world), fused.length), fused: fused.map((c) => c.id) };
  e.radius = Math.round(corpse.radius * (1 + FUSED_RADIUS_PER_BODY * fused.length));
  e.baseRadius = e.radius;
  const life = fused.reduce((sum, c) => sum + c.maxHp * FUSED_HP_SHARE, corpse.maxHp);
  e.maxHp = Math.max(1, Math.round(life * CORPSE_RULES.risenHpFraction));
  e.hp = e.maxHp;
  e.baseSpeed = corpse.baseSpeed * CORPSE_RULES.risenSpeedFraction * (1 - FUSED_SPEED_PER_BODY * fused.length) * getRisenSpeedMult(world);
  e.speed = e.baseSpeed;
  e.attackCooldown = Math.max(e.attackCooldown, RISE_ATTACK_DELAY_SEC);
  initLevantadoLoopState(world, e, corpse.lastAction ?? 'hold_line');
  world.enemies.push(e);
  emitCombatPresentationFx(world, { type: 'levantado_rise', x: e.x, y: e.y, radius: e.radius });
  return e;
}

/** Somebody who was already dead when the squad came in gets up. Used by a crowd (`roomClimax.ts`). */
export function raiseFromTheFloor(world: World, archetype: EnemyArchetype, at: Readonly<Vec2>): EnemyEntity {
  const { radius, baseHp, baseSpeed } = ENEMY_CONFIGS[archetype];
  return raiseLevantado(world, { id: world.allocId(), archetype, x: at.x, y: at.y, angle: 0, radius, isElite: false, elapsed: 0, maxHp: baseHp, baseSpeed });
}

/** Somebody who was already dead when they reached this floor, not on their feet yet. False when too many beat already. */
export function layBodyOnTheFloor(world: World, archetype: EnemyArchetype, at: Readonly<Vec2>, elapsed: number): boolean {
  if (world.netRole === 'client' || world.runtime.risingCorpses.length >= getMaxBeating(world)) return false;
  const { radius, baseHp, baseSpeed } = ENEMY_CONFIGS[archetype];
  const id = world.allocId();
  world.runtime.risingCorpses.push({ id, archetype, x: at.x, y: at.y, angle: (id * 2.4) % (Math.PI * 2), radius, isElite: false, elapsed, maxHp: baseHp, baseSpeed, neckPulseActive: true, neckPulsePhase: 0 });
  return true;
}

/** A name has been said over them: the ones beating here get up in this same step. Reyes and the Names keep their time. */
export function raiseBodiesInside(world: World, x: number, y: number, radius: number): void {
  for (const c of world.runtime.risingCorpses) {
    if (!isHeavyCutCorpse(c) && Math.hypot(c.x - x, c.y - y) <= radius + c.radius) c.elapsed = CORPSE_RULES.riseSec;
  }
}

/** Host/solo tick, once per simulation step. */
export function updateCorpseRisingSystem(world: World, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;
  if (!world.runtime.riftWarningSent && isRiftPresentInRoom(world)) {
    world.runtime.riftWarningSent = true;
    world.bus.emit('riftRoomEntered', { roomNumber: world.room.roomNumber });
  }
  if (!hasBeatingCorpses(world)) return;
  const risen: RisingCorpse[] = [];
  const rate = getDescentRiseRate(world);
  for (const c of world.runtime.risingCorpses) {
    // The blow still pushes the body for a moment after it dies.
    const falling = world.enemies.find((e) => e.id === c.id && e.dying);
    if (falling) {
      c.x = falling.x;
      c.y = falling.y;
    }
    c.elapsed += dt * rate;
    c.neckPulseActive = true;
    c.neckPulsePhase = computeNeckPulsePhase(c.elapsed);
    if (c.elapsed >= CORPSE_RULES.riseSec - TIMER_EPSILON) risen.push(c);
  }
  if (risen.length === 0) return;
  const phase = getBodyInfectionPhase(world);
  for (const c of risen) {
    const beating = world.runtime.risingCorpses;
    // Another one took it on its way up.
    if (!beating.includes(c)) continue;
    const fused = findFusingCorpses(c, beating.filter((o) => !isTruceBody(world, o.id)), phase);
    world.runtime.risingCorpses = beating.filter((o) => o !== c && !fused.includes(o));
    raiseLevantado(world, c, fused);
  }
}

/** Second death: remains on the floor and nothing else. No score, loot, mastery, codex or kill hooks. */
export function settleLevantadoDeath(world: World, e: EnemyEntity): void {
  emitCombatPresentationFx(world, { type: 'levantado_fall', x: e.x, y: e.y, radius: e.radius });
  if (!doTheFallenComeBack(world) || !layBodyOnTheFloor(world, e.archetype, e, 0)) return;
  // The body of this enemy goes on falling: the one that beats is where it lands.
  const body = world.runtime.risingCorpses[world.runtime.risingCorpses.length - 1];
  body.id = e.id;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Bodies of a save: anything missing or broken is dropped, so runs saved before this feature resume with none. */
export function sanitizeRisingCorpses(raw: unknown): RisingCorpse[] {
  if (!Array.isArray(raw)) return [];
  const out: RisingCorpse[] = [];
  for (const entry of raw as unknown[]) {
    if (typeof entry !== 'object' || entry === null) continue;
    const {
      id, archetype, x, y, angle, radius, isElite, elapsed, maxHp, baseSpeed,
      risenAs, namedEchoId, lastAction, neckPulseActive, neckPulsePhase, cutHoldSec,
    } = entry as Partial<RisingCorpse>;
    if (!archetype || !(archetype in ENEMY_CONFIGS) || !isHumanoidArchetype(archetype)) continue;
    if (!finite(id) || !finite(x) || !finite(y) || !finite(angle) || !finite(elapsed)) continue;
    if (!finite(radius) || radius <= 0 || !finite(maxHp) || maxHp <= 0 || !finite(baseSpeed) || baseSpeed <= 0) continue;
    const isSomebody = risenAs === 'reyes';
    if (out.some((c) => c.id === id) || (!isSomebody && out.length >= CORPSE_RULES.maxBeating)) continue;
    const safeElapsed = Math.max(0, Math.min(CORPSE_RULES.riseSec, elapsed));
    out.push({
      id, archetype, x, y, angle, radius, isElite: isElite === true,
      elapsed: safeElapsed, maxHp, baseSpeed,
      ...(isSomebody ? { risenAs } : {}),
      ...(typeof namedEchoId === 'string' && namedEchoId.length > 0 ? { namedEchoId } : {}),
      ...(isLevantadoLastAction(lastAction) ? { lastAction } : {}),
      ...(neckPulseActive !== undefined ? { neckPulseActive: true } : {}),
      ...(finite(neckPulsePhase) ? { neckPulsePhase: computeNeckPulsePhase(safeElapsed) } : {}),
      ...(finite(cutHoldSec) && cutHoldSec > 0 ? { cutHoldSec: Math.min(HEAVY_CORPSE_CUT_HOLD_SEC, cutHoldSec) } : {}),
    });
  }
  return out;
}
