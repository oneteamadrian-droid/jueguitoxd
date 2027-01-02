/**
 * What happens when the enemy reaches one of ours (Ilsa or Teo in Act 1, and whoever walks with you after it): they lose
 * aguante, kneel, and either somebody covers them until they stand up or they leave for the rest of the run. In the next
 * one they come back with a bandage.
 *
 * Nobody dies of a bad outing. Somebody can be lost for good in the Breach (`squadAllySystem.ts`), in the tower and among
 * the nine (`data/breakingPoints.ts`), and nowhere else.
 * The solo/co-op host is the only one who runs it; guests draw what the snapshot brings.
 */
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { CombatPresentationFxType, EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { SQUAD_ALLY_WOUND_RULES as RULES } from '../data/squadAllies';
import { LINE_KIND_MAP } from '../data/lineSoldiers';
import { ANHEL_RULES, COMPANION_LINES, COMPANIONS, isCompanionId, type CompanionId } from '../data/companions';
import { ANHEL_STAND } from '../data/breakingPoints';
import { createPlayer } from '../entities/Player';
import { loseCompanion } from './companionFate';
import { areCompanionsHere, type CompanionEntity } from './companionTypes';
import { getLine, isLineSoldier, type LineSoldier } from './lineSoldierTypes';
import { queueStoryLines } from './story/storyLinePlayer';
import type { SquadAllyEntity, SquadAllyId, SquadAllyWound, SquadAllyWoundCue } from './squadAllyTypes';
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

/** One of ours with its wound, whichever act it walks in. */
export interface AllyInReach {
  readonly body: SquadAllyEntity | CompanionEntity | LineSoldier;
  readonly wound: SquadAllyWound;
}

const NOBODY: readonly AllyInReach[] = [];

function everybody(world: World): readonly AllyInReach[] {
  const st = world.runtime.squadAlly;
  const companions = world.runtime.companions;
  const line = getLine(world);
  if (!st?.activeAlly && !companions?.field.length && !line?.soldiers.length) return NOBODY;
  const out: AllyInReach[] = st?.activeAlly ? [{ body: st.activeAlly, wound: st.wound }] : [];
  if (companions && areCompanionsHere(world)) for (const c of companions.field) out.push({ body: c, wound: c.wound });
  for (const s of line?.soldiers ?? []) if (s.fights && !s.leaves) out.push({ body: s, wound: s.wound });
  return out;
}

/** Those who can be aimed at: standing, and on the machine that runs the simulation. */
function standing(world: World): readonly AllyInReach[] {
  if (world.netRole === 'client') return NOBODY;
  const all = everybody(world);
  return all.length === 0 ? all : all.filter((a) => a.wound.state === 'active');
}

// ---------------------------------------------------------------- the ally as a target

/** Enemy AI only knows how to hunt a player, so it gets one that stands where the ally stands. Never saved nor drawn. */
const decoys = new WeakMap<object, PlayerEntity>();

function decoyOf({ body, wound }: AllyInReach): PlayerEntity {
  let decoy = decoys.get(body);
  if (!decoy) {
    decoy = createPlayer(body);
    // No seat: nothing indexed by slot may take it for a player.
    decoy.slot = -1;
    decoys.set(body, decoy);
  }
  decoy.x = body.x;
  decoy.y = body.y;
  decoy.prevX = body.prevX;
  decoy.prevY = body.prevY;
  decoy.vx = body.vx;
  decoy.vy = body.vy;
  decoy.radius = body.radius;
  decoy.aimAngle = body.facing;
  decoy.hp = wound.aguante;
  return decoy;
}

/** Whoever is on a tower is closer to everybody than they are. */
const TOWER_PULL = 2;
/** They were told to go to him. */
const FAREWELL_PULL = 60;

/** How much farther than the nearest player an ally may be and still be who this enemy goes for. */
function pullOf(world: World, { body }: AllyInReach, enemy: EnemyEntity, toAlly: number): number {
  const stands = !isLineSoldier(body) && body.id === 'anhel' && body.stands;
  if (stands && enemy.faction === 'levantado') return world.runtime.companions?.stand?.phase === 'farewell' ? FAREWELL_PULL : ANHEL_STAND.lureRatio;
  if (!isLineSoldier(body) && 'up' in body && body.up) return TOWER_PULL;
  const isLight = !isLineSoldier(body) && body.id === 'anhel' && body.lit && enemy.faction === 'levantado' && toAlly <= ANHEL_RULES.lurePx;
  return isLight ? ANHEL_RULES.lureRatio : RULES.targetDistanceRatio;
}

/** The ally as the target of `enemy`, when it is clearly closer than the nearest player. Bosses only want players. */
export function squadAllyTargetFor(world: World, enemy: EnemyEntity): PlayerEntity | null {
  const allies = standing(world);
  if (allies.length === 0 || enemy.isBoss || enemy.dying) return null;
  const nearest = world.nearestLivingPlayer(enemy.x, enemy.y);
  if (!nearest) return null;
  const toPlayer = Math.hypot(nearest.x - enemy.x, nearest.y - enemy.y);
  let best: AllyInReach | null = null;
  let bestAt = toPlayer;
  for (const a of allies) {
    const toAlly = Math.hypot(a.body.x - enemy.x, a.body.y - enemy.y);
    const at = toAlly / pullOf(world, a, enemy, toAlly);
    if (at >= bestAt) continue;
    best = a;
    bestAt = at;
  }
  return best ? decoyOf(best) : null;
}

// ---------------------------------------------------------------- hits

/** Whoever a blow can land on. Nothing left over in a room already won may knock them down. */
export function hittableAllies(world: World): readonly AllyInReach[] {
  const allies = standing(world);
  if (allies.length === 0) return allies;
  const roomIsWon = world.room.exitGate.unlocked && !world.enemies.some((e) => !e.dying && e.hp > 0);
  return roomIsWon ? NOBODY : allies;
}

function present(world: World, type: CombatPresentationFxType, at: { readonly x: number; readonly y: number; readonly radius: number }): void {
  emitCombatPresentationFx(world, { type, x: at.x, y: at.y, radius: at.radius });
}

/** The line says nothing: with twenty of them, whoever watches their side sees it. */
function announce(world: World, { body }: AllyInReach, cue: SquadAllyWoundCue): void {
  if (!isLineSoldier(body)) announceWound(world, body.id, cue);
}

/** Ilsa and Teo say it over the radio of the act; whoever came later, in person. */
export function announceWound(world: World, id: SquadAllyId | CompanionId, cue: SquadAllyWoundCue): void {
  if (!isCompanionId(id)) {
    world.bus.emit('squadAllyWound', { allyId: id, cue });
    return;
  }
  queueStoryLines(world, [{ speaker: COMPANIONS[id].speaker, text: COMPANION_LINES[id][cue] }]);
  world.bus.emit('companionWound', { id, cue });
}

function kneel(world: World, ally: AllyInReach): void {
  const { body, wound } = ally;
  Object.assign(wound, { state: 'wounded', aguante: 0, invulnTimer: 0, retireTimer: RULES.retireSec, coverProgress: 0, coverBlockedBySlot: {} });
  body.vx = 0;
  body.vy = 0;
  if ('shieldPulseTimer' in body) body.shieldPulseTimer = 0;
  present(world, 'ally_wounded', body);
  announce(world, ally, 'wounded');
}

/** Returns true when the blow cost aguante. */
export function hitAlly(world: World, ally: AllyInReach, hit: SquadAllyHit): boolean {
  const cost = squadAllyHitCost(hit);
  const { body, wound } = ally;
  if (cost === 0 || wound.state !== 'active' || wound.invulnTimer > 0) return false;
  // What falls is the tower.
  if ('up' in body && body.up && body.stands) return false;
  wound.aguante = Math.max(0, wound.aguante - cost);
  wound.invulnTimer = RULES.hitInvulnSec;
  if (wound.aguante <= 0) kneel(world, ally);
  else present(world, 'ally_hit', body);
  return true;
}

/** Every ally a blow reaches, each on its own. Returns true when it cost somebody aguante. */
function hitEach(world: World, hit: SquadAllyHit, isReached: (body: AllyInReach['body']) => boolean): boolean {
  let hurt = false;
  for (const ally of hittableAllies(world)) if (isReached(ally.body) && hitAlly(world, ally, hit)) hurt = true;
  return hurt;
}

/** Same reach as `World.playersInCircle`: from centre to centre. */
export function hitSquadAllyInCircle(world: World, x: number, y: number, radius: number, hit: SquadAllyHit): boolean {
  return hitEach(world, hit, (body) => Math.hypot(body.x - x, body.y - y) <= radius);
}

/** Beams and whips: `reach` is measured from the line to the edge of the body. */
export function hitSquadAllyOnLine(
  world: World,
  line: { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number },
  reach: number,
  hit: SquadAllyHit,
): boolean {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const lenSq = dx * dx + dy * dy;
  return hitEach(world, hit, (body) => {
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((body.x - line.x1) * dx + (body.y - line.y1) * dy) / lenSq)) : 0;
    return Math.hypot(body.x - (line.x1 + dx * t), body.y - (line.y1 + dy * t)) <= reach + body.radius;
  });
}

// ---------------------------------------------------------------- wounded, covered, back or gone

function standUp(world: World, { body, wound }: AllyInReach): void {
  Object.assign(wound, { state: 'active', aguante: RULES.reviveAguante, invulnTimer: 0, retireTimer: RULES.retireSec, coverProgress: 0, coverBlockedBySlot: {} });
  present(world, 'ally_revived', body);
}

function rememberBandage(id: SquadAllyId | CompanionId): void {
  const { bandagedAllies } = getNarrativeMemory();
  if (!bandagedAllies.includes(id)) updateNarrativeMemory({ bandagedAllies: [...bandagedAllies, id] });
}

function retire(world: World, ally: AllyInReach): void {
  const { body, wound } = ally;
  if (world.netRole === 'client') return;
  Object.assign(wound, { state: 'retired', aguante: 0, invulnTimer: 0, retireTimer: 0, coverProgress: 0, coverBlockedBySlot: {} });
  const { squadAlly, companions } = world.runtime;
  // Their scene sends them out (`lineSoldiers.ts`).
  if (isLineSoldier(body)) {
    present(world, 'ally_retired', body);
    return;
  }
  if (companions && body.id === 'anhel' && body.stands) {
    // Not this time: his own scene says the rest (`anhelStand.ts`).
    loseCompanion(world, 'anhel');
    return;
  }
  if (companions && isCompanionId(body.id)) {
    companions.field = companions.field.filter((c) => c !== body);
    companions.retired.push(body.id);
  } else if (squadAlly) {
    squadAlly.activeAlly = null;
    squadAlly.decisionPromptPending = false;
  }
  rememberBandage(body.id);
  present(world, 'ally_retired', body);
  announce(world, ally, 'retired');
}

/** A player who has just been hurt stops covering for a moment. What was gathered stays. */
export function interruptSquadCover(world: World, slot: number): void {
  if (world.netRole === 'client') return;
  for (const { wound } of everybody(world)) if (wound.state === 'wounded') wound.coverBlockedBySlot[slot] = RULES.coverHitPauseSec;
}

/** One helper is enough and several are not faster. */
function tickCover(world: World, { body, wound }: AllyInReach, dt: number): boolean {
  let covered = false;
  for (const p of world.players) {
    const blocked = wound.coverBlockedBySlot[p.slot] ?? 0;
    if (blocked > TIMER_EPSILON) {
      wound.coverBlockedBySlot[p.slot] = Math.max(0, blocked - dt);
    } else if (p.hp > 0 && Math.hypot(p.x - body.x, p.y - body.y) <= RULES.coverRadiusPx) {
      covered = true;
    }
  }
  return covered;
}

export function updateSquadAllyWounds(world: World, dt: number): void {
  if (world.netRole === 'client') return;
  for (const ally of everybody(world)) tickWound(world, ally, dt);
}

function tickWound(world: World, ally: AllyInReach, dt: number): void {
  const { body, wound } = ally;
  wound.invulnTimer = Math.max(0, wound.invulnTimer - dt);

  if (wound.returnLinePending && !world.room.isBonusRoom && world.enemies.length > 0 && world.roomElapsedTime >= RULES.returnLineDelaySec) {
    wound.returnLinePending = false;
    announce(world, ally, 'return');
  }

  // With the whole squad down the run is already over: nobody retires in that half second.
  if (wound.state !== 'wounded' || world.allPlayersDown()) return;
  const isBeyondHelp = isLineSoldier(body) && LINE_KIND_MAP[body.kind].isDead;
  if (!isBeyondHelp && tickCover(world, ally, dt)) {
    wound.coverProgress = Math.min(RULES.coverSec, wound.coverProgress + dt);
    if (wound.coverProgress >= RULES.coverSec - TIMER_EPSILON) standUp(world, ally);
    return;
  }
  wound.retireTimer -= dt;
  if (wound.retireTimer <= TIMER_EPSILON) retire(world, ally);
}

// ---------------------------------------------------------------- rooms and runs

/** The room is won: whoever was on the floor is up before anything is decided. */
export function reviveSquadAllyOnRoomClear(world: World): void {
  if (world.netRole === 'client') return;
  for (const ally of everybody(world)) if (ally.wound.state === 'wounded') standUp(world, ally);
}

/** A new room gives a standing ally all its aguante back. */
export function refillSquadAllyForRoom(world: World): void {
  if (world.netRole === 'client') return;
  for (const ally of everybody(world)) {
    if ('stands' in ally.body && ally.body.stands) continue;
    if (ally.wound.state === 'wounded') standUp(world, ally);
    else Object.assign(ally.wound, { aguante: RULES.maxAguante, invulnTimer: 0 });
  }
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
  if (world.netRole === 'client') return;
  const { squadAlly, companions } = world.runtime;
  const whole: string[] = companions?.field.map((c) => c.id) ?? [];
  if (squadAlly?.assignedAllyId && squadAlly.wound.state !== 'retired') whole.push(squadAlly.assignedAllyId);
  const { bandagedAllies } = getNarrativeMemory(storage);
  if (!bandagedAllies.some((id) => whole.includes(id))) return;
  updateNarrativeMemory({ bandagedAllies: bandagedAllies.filter((id) => !whole.includes(id)) }, storage);
}
