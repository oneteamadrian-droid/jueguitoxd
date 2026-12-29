/**
 * What happens when the enemy reaches Ilsa or Teo: they lose aguante, kneel, and either somebody covers them until
 * they stand up or they leave for the rest of the run. In the next one they come back with a bandage.
 *
 * Nobody dies here. The only definitive loss is the Breach decision (`squadAllySystem.ts`).
 * The solo/co-op host is the only one who runs it; guests draw what the snapshot brings.
 */
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { CombatPresentationFxType, EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { SQUAD_ALLY_WOUND_RULES as RULES } from '../data/squadAllies';
import { createPlayer } from '../entities/Player';
import type { SquadAllyEntity, SquadAllyId, SquadAllyRunState, SquadAllyWound } from './squadAllyTypes';
import { createSquadAllyWound } from './squadAllyTypes';

const TIMER_EPSILON = 1e-6;

/** One blow as the ally feels it. */
export interface SquadAllyHit {
  readonly source: 'enemy' | 'boss' | 'friendly';
  /** Slam, charge, heavy shot or any other blow that is announced on the floor. */
  readonly heavy?: boolean;
  /** Explosion of an enemy or of its shells. */
  readonly blast?: boolean;
}

/** Aguante a blow costs. Friendly fire is free, and so is a boss: its fight is for the players. */
export function squadAllyHitCost(hit: SquadAllyHit): 0 | 1 | 2 {
  if (hit.source !== 'enemy') return 0;
  return hit.heavy || hit.blast ? 2 : 1;
}

/** The ally if it can be aimed at: standing, and on the machine that runs the simulation. */
function standingAlly(world: World): SquadAllyEntity | null {
  const st = world.runtime.squadAlly;
  return world.netRole !== 'client' && st?.activeAlly && st.wound.state === 'active' ? st.activeAlly : null;
}

// ---------------------------------------------------------------- the ally as a target

/** Enemy AI only knows how to hunt a player, so it gets one that stands where the ally stands. Never saved nor drawn. */
const decoys = new WeakMap<SquadAllyEntity, PlayerEntity>();

function decoyOf(ally: SquadAllyEntity, aguante: number): PlayerEntity {
  let decoy = decoys.get(ally);
  if (!decoy) {
    decoy = createPlayer(ally);
    // No seat: nothing indexed by slot may take it for a player.
    decoy.slot = -1;
    decoys.set(ally, decoy);
  }
  decoy.x = ally.x;
  decoy.y = ally.y;
  decoy.prevX = ally.prevX;
  decoy.prevY = ally.prevY;
  decoy.vx = ally.vx;
  decoy.vy = ally.vy;
  decoy.radius = ally.radius;
  decoy.aimAngle = ally.facing;
  decoy.hp = aguante;
  return decoy;
}

/** The ally as the target of `enemy`, when it is clearly closer than the nearest player. Bosses only want players. */
export function squadAllyTargetFor(world: World, enemy: EnemyEntity): PlayerEntity | null {
  const ally = standingAlly(world);
  if (!ally || enemy.isBoss || enemy.dying) return null;
  const nearest = world.nearestLivingPlayer(enemy.x, enemy.y);
  if (!nearest) return null;
  const toPlayer = Math.hypot(nearest.x - enemy.x, nearest.y - enemy.y);
  const toAlly = Math.hypot(ally.x - enemy.x, ally.y - enemy.y);
  return toAlly < RULES.targetDistanceRatio * toPlayer ? decoyOf(ally, world.runtime.squadAlly?.wound.aguante ?? 0) : null;
}

// ---------------------------------------------------------------- hits

/** The ally if a blow can land on it. Nothing left over in a room already won may knock it down. */
export function hittableSquadAlly(world: World): SquadAllyEntity | null {
  const ally = standingAlly(world);
  if (!ally) return null;
  const roomIsWon = world.room.exitGate.unlocked && !world.enemies.some((e) => !e.dying && e.hp > 0);
  return roomIsWon ? null : ally;
}

function present(world: World, type: CombatPresentationFxType, ally: SquadAllyEntity): void {
  emitCombatPresentationFx(world, { type, x: ally.x, y: ally.y, radius: ally.radius });
}

function kneel(world: World, st: SquadAllyRunState, ally: SquadAllyEntity): void {
  Object.assign(st.wound, { state: 'wounded', aguante: 0, invulnTimer: 0, retireTimer: RULES.retireSec, coverProgress: 0, coverBlockedBySlot: {} });
  ally.vx = 0;
  ally.vy = 0;
  ally.shieldPulseTimer = 0;
  present(world, 'ally_wounded', ally);
  world.bus.emit('squadAllyWound', { allyId: ally.id, cue: 'wounded' });
}

/** Returns true when the blow cost aguante. */
export function hitSquadAlly(world: World, hit: SquadAllyHit): boolean {
  const ally = hittableSquadAlly(world);
  const st = world.runtime.squadAlly;
  const cost = squadAllyHitCost(hit);
  if (!ally || !st || cost === 0 || st.wound.invulnTimer > 0) return false;
  st.wound.aguante = Math.max(0, st.wound.aguante - cost);
  st.wound.invulnTimer = RULES.hitInvulnSec;
  if (st.wound.aguante <= 0) kneel(world, st, ally);
  else present(world, 'ally_hit', ally);
  return true;
}

/** Same reach as `World.playersInCircle`: from centre to centre. */
export function hitSquadAllyInCircle(world: World, x: number, y: number, radius: number, hit: SquadAllyHit): boolean {
  const ally = hittableSquadAlly(world);
  return ally !== null && Math.hypot(ally.x - x, ally.y - y) <= radius && hitSquadAlly(world, hit);
}

/** Beams and whips: `reach` is measured from the line to the edge of the body. */
export function hitSquadAllyOnLine(
  world: World,
  line: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number },
  reach: number,
  hit: SquadAllyHit,
): boolean {
  const ally = hittableSquadAlly(world);
  if (!ally) return false;
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((ally.x - line.x1) * dx + (ally.y - line.y1) * dy) / lenSq)) : 0;
  const away = Math.hypot(ally.x - (line.x1 + dx * t), ally.y - (line.y1 + dy * t));
  return away <= reach + ally.radius && hitSquadAlly(world, hit);
}

// ---------------------------------------------------------------- wounded, covered, back or gone

function standUp(world: World, st: SquadAllyRunState): void {
  Object.assign(st.wound, { state: 'active', aguante: RULES.reviveAguante, invulnTimer: 0, retireTimer: RULES.retireSec, coverProgress: 0, coverBlockedBySlot: {} });
  if (st.activeAlly) present(world, 'ally_revived', st.activeAlly);
}

function retire(world: World, st: SquadAllyRunState, ally: SquadAllyEntity): void {
  if (world.netRole === 'client') return;
  Object.assign(st.wound, { state: 'retired', aguante: 0, invulnTimer: 0, retireTimer: 0, coverProgress: 0, coverBlockedBySlot: {} });
  st.activeAlly = null;
  st.decisionPromptPending = false;
  const { bandagedAllies } = getNarrativeMemory();
  if (!bandagedAllies.includes(ally.id)) updateNarrativeMemory({ bandagedAllies: [...bandagedAllies, ally.id] });
  present(world, 'ally_retired', ally);
  world.bus.emit('squadAllyWound', { allyId: ally.id, cue: 'retired' });
}

/** A player who has just been hurt stops covering for a moment. What was gathered stays. */
export function interruptSquadCover(world: World, slot: number): void {
  const wound = world.runtime.squadAlly?.wound;
  if (world.netRole !== 'client' && wound?.state === 'wounded') wound.coverBlockedBySlot[slot] = RULES.coverHitPauseSec;
}

/** One helper is enough and several are not faster. */
function tickCover(world: World, st: SquadAllyRunState, ally: SquadAllyEntity, dt: number): boolean {
  let covered = false;
  for (const p of world.players) {
    const blocked = st.wound.coverBlockedBySlot[p.slot] ?? 0;
    if (blocked > TIMER_EPSILON) {
      st.wound.coverBlockedBySlot[p.slot] = Math.max(0, blocked - dt);
    } else if (p.hp > 0 && Math.hypot(p.x - ally.x, p.y - ally.y) <= RULES.coverRadiusPx) {
      covered = true;
    }
  }
  return covered;
}

export function updateSquadAllyWounds(world: World, dt: number): void {
  const st = world.runtime.squadAlly;
  const ally = st?.activeAlly;
  if (world.netRole === 'client' || !st || !ally) return;
  const { wound } = st;
  wound.invulnTimer = Math.max(0, wound.invulnTimer - dt);

  if (wound.returnLinePending && !world.room.isBonusRoom && world.enemies.length > 0 && world.roomElapsedTime >= RULES.returnLineDelaySec) {
    wound.returnLinePending = false;
    world.bus.emit('squadAllyWound', { allyId: ally.id, cue: 'return' });
  }

  // With the whole squad down the run is already over: nobody retires in that half second.
  if (wound.state !== 'wounded' || world.allPlayersDown()) return;
  if (tickCover(world, st, ally, dt)) {
    wound.coverProgress = Math.min(RULES.coverSec, wound.coverProgress + dt);
    if (wound.coverProgress >= RULES.coverSec - TIMER_EPSILON) standUp(world, st);
    return;
  }
  wound.retireTimer -= dt;
  if (wound.retireTimer <= TIMER_EPSILON) retire(world, st, ally);
}

// ---------------------------------------------------------------- rooms and runs

/** The room is won: whoever was on the floor is up before anything is decided. */
export function reviveSquadAllyOnRoomClear(world: World): void {
  const st = world.runtime.squadAlly;
  if (world.netRole !== 'client' && st?.activeAlly && st.wound.state === 'wounded') standUp(world, st);
}

/** A new room gives a standing ally all its aguante back. */
export function refillSquadAllyForRoom(world: World): void {
  const st = world.runtime.squadAlly;
  if (world.netRole === 'client' || !st?.activeAlly) return;
  if (st.wound.state === 'wounded') standUp(world, st);
  else if (st.wound.state === 'active') Object.assign(st.wound, { aguante: RULES.maxAguante, invulnTimer: 0 });
}

/** Returns the wound state for either the point ally or the non-point (overwatch) ally. */
export function getSquadAllyWound(world: World, allyId: SquadAllyId): SquadAllyWound | null {
  const st = world.runtime.squadAlly;
  if (!st) return null;
  if (st.assignedAllyId === allyId) return st.wound;
  if (st.overwatchAllyId === allyId) return st.overwatchWound ?? null;
  return null;
}

/** True when `allyId` has retired for this run, whether walking point or holding overwatch. */
export function isSquadAllyRetired(world: World, allyId: SquadAllyId): boolean {
  return getSquadAllyWound(world, allyId)?.state === 'retired';
}

/**
 * Retires either the active point ally or the non-point overwatch ally for the rest of the run
 * and schedules their bandage for the next run. Never kills an ally.
 */
export function retireSquadAlly(
  world: World,
  allyId: SquadAllyId,
  storage?: RunSaveStorageLike | null,
): boolean {
  const st = world.runtime.squadAlly;
  if (world.netRole === 'client' || !st) return false;
  if (st.assignedAllyId === allyId) {
    if (st.wound.state === 'retired') return false;
    const ally = st.activeAlly;
    Object.assign(st.wound, { state: 'retired', aguante: 0, invulnTimer: 0, retireTimer: 0, coverProgress: 0, coverBlockedBySlot: {} });
    st.activeAlly = null;
    st.decisionPromptPending = false;
    const { bandagedAllies } = getNarrativeMemory(storage);
    if (!bandagedAllies.includes(allyId)) updateNarrativeMemory({ bandagedAllies: [...bandagedAllies, allyId] }, storage);
    if (ally) present(world, 'ally_retired', ally);
    world.bus.emit('squadAllyWound', { allyId, cue: 'retired' });
    return true;
  }
  if (st.overwatchAllyId === allyId) {
    const wound = (st.overwatchWound ??= createSquadAllyWound(getNarrativeMemory(storage).bandagedAllies.includes(allyId)));
    if (wound.state === 'retired') return false;
    Object.assign(wound, { state: 'retired', aguante: 0, invulnTimer: 0, retireTimer: 0, coverProgress: 0, coverBlockedBySlot: {} });
    const { bandagedAllies } = getNarrativeMemory(storage);
    if (!bandagedAllies.includes(allyId)) updateNarrativeMemory({ bandagedAllies: [...bandagedAllies, allyId] }, storage);
    world.bus.emit('squadAllyWound', { allyId, cue: 'retired' });
    return true;
  }
  return false;
}

/**
 * Call when a run ends in defeat or with the Act cleared. The bandage comes off if the ally that went out did not
 * retire again. Runs that are left halfway do not count.
 */
export function settleSquadAllyBandage(world: World, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.squadAlly;
  if (world.netRole === 'client' || !st?.assignedAllyId || st.wound.state === 'retired') return;
  const { bandagedAllies } = getNarrativeMemory(storage);
  if (!bandagedAllies.includes(st.assignedAllyId)) return;
  updateNarrativeMemory({ bandagedAllies: bandagedAllies.filter((id) => id !== st.assignedAllyId) }, storage);
}
