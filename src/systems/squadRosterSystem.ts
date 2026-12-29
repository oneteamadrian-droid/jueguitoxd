/**
 * Full Act 1 squad roster (Ilsa, Teo, and Sergeant Reyes until the Tregua):
 * - Both surviving squadmates (Ilsa & Teo) belong to the Act 1 squad simultaneously.
 * - One walks point (`assignedAllyId` / `activeAlly`), while the other holds refuge/overwatch
 *   (`overwatchAllyId`) and keeps participating in story beats (Ilsa's letter, Teo's rehearsal).
 * - At refuges the player may swap who walks point via `chooseActiveSquadAlly(world, allyId)`.
 * - Independent `SquadAllyWound` states follow each ally across swaps so wound/retire/bandage rules
 *   apply to both the point ally and the non-point overwatch ally.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import { clampEntityToArena, type World } from '../core/World';
import { isSquadAllyId, SQUAD_ALLY_MAP, type SquadAllyId } from '../data/squadAllies';
import {
  createSquadAllyWound,
  sanitizeSquadAllyWound,
  type SquadAllyEntity,
  type SquadAllyRunState,
  type SquadAllyWound,
} from './squadAllyTypes';

export interface SquadPointChoiceResult {
  readonly ok: boolean;
  readonly pointAllyId: SquadAllyId | null;
  readonly overwatchAllyId: SquadAllyId | null;
  readonly reason?: 'client' | 'no_squad' | 'fallen' | 'retired' | 'breach_locked' | 'already_point';
}

export interface Act1SquadRosterSnapshot {
  readonly pointAllyId: SquadAllyId | null;
  readonly overwatchAllyId: SquadAllyId | null;
  readonly reyesActive: boolean;
}

export function otherSquadAllyId(id: SquadAllyId): SquadAllyId {
  return id === 'ilsa' ? 'teo' : 'ilsa';
}

/** Builds initial overwatch fields when the Act 1 squad forms at Stage 1 entry. */
export function buildInitialOverwatchState(
  chosenId: SquadAllyId | null,
  memory: Pick<NarrativeMemory, 'fallenAllies' | 'bandagedAllies'>,
): Pick<SquadAllyRunState, 'overwatchAllyId' | 'overwatchWound'> {
  if (!chosenId) return { overwatchAllyId: null };
  const other = otherSquadAllyId(chosenId);
  if (memory.fallenAllies.includes(other)) return { overwatchAllyId: null };
  return {
    overwatchAllyId: other,
    overwatchWound: createSquadAllyWound(memory.bandagedAllies.includes(other)),
  };
}

/** Backward-compatible sanitizer for optional overwatch fields in `SquadAllyRunState`. */
export function sanitizeOverwatchState(
  raw: Partial<SquadAllyRunState>,
  assignedAllyId: SquadAllyId | null,
): Partial<Pick<SquadAllyRunState, 'overwatchAllyId' | 'overwatchWound'>> {
  if (raw.overwatchAllyId === undefined) return {};
  if (!isSquadAllyId(raw.overwatchAllyId) || raw.overwatchAllyId === assignedAllyId) {
    return { overwatchAllyId: null };
  }
  return {
    overwatchAllyId: raw.overwatchAllyId,
    overwatchWound: sanitizeSquadAllyWound(raw.overwatchWound),
  };
}

/** Resolves who currently holds refuge/overwatch for this run (legacy-save safe). */
export function getOverwatchSquadAllyId(
  world: World,
  storage?: RunSaveStorageLike | null,
): SquadAllyId | null {
  const st = world.runtime.squadAlly;
  if (!st) return null;
  const memory = getNarrativeMemory(storage);
  if (st.overwatchAllyId === null) return null;
  if (st.overwatchAllyId) {
    return memory.fallenAllies.includes(st.overwatchAllyId) ? null : st.overwatchAllyId;
  }
  if (!st.assignedAllyId) return null;
  const inferred = otherSquadAllyId(st.assignedAllyId);
  return memory.fallenAllies.includes(inferred) ? null : inferred;
}

/**
 * True when `allyId` belongs to the active Act 1 squad (walking point OR holding overwatch)
 * and has neither fallen permanently nor retired for this run.
 */
export function isAllyInAct1Squad(
  world: World,
  allyId: SquadAllyId,
  storage?: RunSaveStorageLike | null,
): boolean {
  const memory = getNarrativeMemory(storage);
  if (memory.fallenAllies.includes(allyId)) return false;
  const st = world.runtime.squadAlly;
  if (!st) return false;
  if (st.assignedAllyId === allyId) {
    return st.decision !== 'sacrificed' && st.wound.state !== 'retired';
  }
  const overwatchId = getOverwatchSquadAllyId(world, storage);
  if (overwatchId === allyId) {
    return st.overwatchWound?.state !== 'retired';
  }
  return false;
}

/** Full Act 1 squad snapshot: who walks point, who holds overwatch, and whether Reyes still fights beside you. */
export function getAct1SquadRoster(
  world: World,
  storage?: RunSaveStorageLike | null,
): Act1SquadRosterSnapshot {
  const st = world.runtime.squadAlly;
  const pointAllyId =
    st?.activeAlly && st.wound.state !== 'retired' && st.decision !== 'sacrificed'
      ? st.activeAlly.id
      : null;
  const overwatchAllyId = getOverwatchSquadAllyId(world, storage);
  const reyesActive = world.runtime.reyes?.phase === 'with_you';
  return { pointAllyId, overwatchAllyId, reyesActive };
}

function buildPointEntity(world: World, id: SquadAllyId): SquadAllyEntity {
  const lead = world.players[0] ?? world.player;
  const def = SQUAD_ALLY_MAP[id];
  const x = (lead?.x ?? world.room.playerSpawn.x) + Math.round(def.followOffsetPx * 0.8);
  const y = (lead?.y ?? world.room.playerSpawn.y) + 12;
  const entity: SquadAllyEntity = {
    id,
    faction: 'pacto',
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    radius: def.radius,
    facing: 0,
    bobPhase: 0,
    actionCooldown: 0.4,
    shieldPulseTimer: 0,
    shieldPulseAngle: 0,
  };
  clampEntityToArena(entity, world.room);
  entity.prevX = entity.x;
  entity.prevY = entity.y;
  return entity;
}

/**
 * Lets the player pick which surviving Act 1 squadmate (`'ilsa'` or `'teo'`) walks point at a refuge.
 * The previous point ally shifts to refuge/overwatch with its wound/retire state preserved.
 */
export function chooseActiveSquadAlly(
  world: World,
  allyId: SquadAllyId,
  storage?: RunSaveStorageLike | null,
): SquadPointChoiceResult {
  if (world.netRole === 'client') {
    return { ok: false, pointAllyId: world.runtime.squadAlly?.activeAlly?.id ?? null, overwatchAllyId: getOverwatchSquadAllyId(world, storage), reason: 'client' };
  }
  const st = world.runtime.squadAlly;
  if (!st) {
    return { ok: false, pointAllyId: null, overwatchAllyId: null, reason: 'no_squad' };
  }
  const memory = getNarrativeMemory(storage);
  const currentOverwatch = getOverwatchSquadAllyId(world, storage);

  if (memory.fallenAllies.includes(allyId)) {
    return { ok: false, pointAllyId: st.activeAlly?.id ?? null, overwatchAllyId: currentOverwatch, reason: 'fallen' };
  }
  if (st.decision === 'sacrificed') {
    return { ok: false, pointAllyId: null, overwatchAllyId: currentOverwatch, reason: 'breach_locked' };
  }

  if (st.assignedAllyId === allyId) {
    if (st.wound.state === 'retired') {
      return { ok: false, pointAllyId: null, overwatchAllyId: currentOverwatch, reason: 'retired' };
    }
    if (!st.activeAlly) st.activeAlly = buildPointEntity(world, allyId);
    return { ok: true, pointAllyId: allyId, overwatchAllyId: currentOverwatch, reason: 'already_point' };
  }

  if (currentOverwatch !== allyId) {
    return { ok: false, pointAllyId: st.activeAlly?.id ?? null, overwatchAllyId: currentOverwatch, reason: 'fallen' };
  }

  const incomingWound: SquadAllyWound = st.overwatchWound
    ? sanitizeSquadAllyWound(st.overwatchWound)
    : createSquadAllyWound(memory.bandagedAllies.includes(allyId));

  if (incomingWound.state === 'retired') {
    return { ok: false, pointAllyId: st.activeAlly?.id ?? null, overwatchAllyId: currentOverwatch, reason: 'retired' };
  }

  const outgoingId = st.assignedAllyId;
  const outgoingWound = st.wound;

  st.assignedAllyId = allyId;
  st.wound = incomingWound;
  st.overwatchAllyId = outgoingId;
  st.overwatchWound = outgoingWound;
  st.pendingCharges = [];
  st.activeAlly = buildPointEntity(world, allyId);

  return { ok: true, pointAllyId: allyId, overwatchAllyId: outgoingId };
}
