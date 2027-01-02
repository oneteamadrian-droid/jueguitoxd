/**
 * Fallen Echo Return System (`ECO DE ILSA` / `ECO DE TEO` / `ECO DE NADIR` / `ECO DE ANHEL`):
 * - Only allies that had already fallen when the run began come back: the run of the loss never sees its own echo.
 *   The Rift sends one back as a named elite (`noHpBloat: true`) at most once per run, in one of the first three
 *   eligible combat rooms (Stage 1-3+ or any Act 2+ combat room), picked by the seed. On the connected maps those
 *   are the rooms of `data/fallenEchoes.ts`: if the three do not come, the last one does. Dying before it is settled
 *   changes the room but not who waits in it.
 * - Selection and spawn use local `SeededRng` streams (never consuming `world.rng` / `world.rngs`).
 * - Eco de Ilsa: every 6.5s raises a 1.0s frontal glitch-shield arc (140 degrees, radius 72) while advancing; it
 *   destroys player projectiles entering from the front only, so flanking shots pass.
 * - Eco de Teo: every 6.5s lobs a satchel charge that flies 0.4s to where the player stood, then burns a 0.85s
 *   fuse on the ground: 1 HP to players and 28 damage to Noise enemies inside radius 76.
 * - Nadir and Anhel fight in `companionEchoes.ts`.
 * - Finishing it gives ordinary elite loot only; recognizing it is the other way out (`echoWavering.ts`).
 * - It never leaves `fallenAllies`; an ally whose name already rests (`restedNames`) never comes back.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { emitCombatPresentationFx } from '../core/net/combatPresentationFx';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity, Vec2 } from '../core/types';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import type { EncounterZoneEntityIR, WorldRegionRuntimeState, WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import { clampEntityToArena, resolveCircleVsRect, type World } from '../core/World';
import { ECHO_REGION_IDS, ECHO_ROOM_KINDS, NADIR_LAST_POST, OATH_ROOM } from '../data/fallenEchoes';
import { DEPOSITO_TOWER } from '../data/deposito';
import { isDescentRoom } from '../data/descent';
import { FALLEN_ECHO_NAMES, isFallenAllyId, type FallenAllyId } from '../data/squadAllies';
import { ELEMENTAL_LIGHT_HEX } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { findPlannedClimax } from './climaxPlan';
import { closeListLight, followListLight, pickNadirPost } from './companionEchoes';
import { cutCorpsesInBlast } from './corpseRising';
import { isDepositoPending } from './depositoBattle';
import { getEchoNameId, isEchoWavering } from './echoWavering';
import { ensureSafeSpawnClearance } from './encounterDirector';
import { isWholeRoomZone } from './regionRoomFight';
import { hitAlly, hittableAllies, squadAllyTargetFor } from './squadAllyWounds';
import { findWalkableSectorPosition } from './worldRegionCollision';

export const FALLEN_ECHO_ARCHETYPES: Readonly<Record<FallenAllyId, EnemyArchetype>> = {
  ilsa: 'lancer',
  teo: 'feinter',
  nadir: 'sniper',
  anhel: 'censor',
} as const;

export const FALLEN_ECHO_ILSA_PULSE = {
  cooldownSec: 6.5,
  durationSec: 1.0,
  radius: 72,
  advanceSpeed: 135,
  /** Full width of the frontal shield, facing the nearest player. */
  arcDeg: 140,
} as const;

export const FALLEN_ECHO_TEO_SATCHEL = {
  cooldownSec: 6.5,
  /** Visible lob before the charge lands; the fuse only starts burning on the ground. */
  flightSec: 0.4,
  fuseSec: 0.85,
  radius: 76,
  damage: 1 as const,
  /** Teo always cleared rooms: his echo's charge still hurts the Noise around it. */
  noiseDamage: 28,
} as const;

/** The seed picks one of the first this-many eligible combat rooms of the run. */
export const FALLEN_ECHO_ROOM_WINDOW = 3;
const INITIAL_ABILITY_DELAY_SEC = 1.5;

/** Something of theirs that lies on the floor before it hurts: a charge of Teo's, or a light of Anhel's list. */
export interface FallenEchoSatchelCharge {
  ownerEnemyId: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  fuseRemaining: number;
  fuseTotal: number;
  radius: number;
  damage: 1;
  /** Only in the lights: the name that has been said. */
  name?: string;
  /** Seat of whoever the light goes after. Only the host knows. */
  follows?: number;
}

export interface FallenEchoRunState {
  spawnedThisRun: boolean;
  spawnedAllyId: FallenAllyId | null;
  pendingCharges: FallenEchoSatchelCharge[];
  /** Allies already fallen when this run began; a sacrifice made during the run waits for the next one. */
  fallenAtRunStart: FallenAllyId[];
  /** Eligible combat rooms entered so far this run. */
  eligibleRoomsSeen: number;
  /** 0-based eligible room where the echo appears, picked by the seed. */
  targetEligibleRoom: number;
  /** The fight of the map where it waits, once it has appeared. */
  zoneId: string | null;
  /** It is over, one way or the other: it does not come back in this outing. */
  isSettled: boolean;
}

function pickTargetEligibleRoom(seed: string): number {
  return new SeededRng(`${seed.trim().toUpperCase()}:fallen_echo_room`).int(0, FALLEN_ECHO_ROOM_WINDOW - 1);
}

function toAllyIds(raw: readonly unknown[] | undefined): FallenAllyId[] {
  const out: FallenAllyId[] = [];
  for (const id of raw ?? []) if (isFallenAllyId(id) && !out.includes(id)) out.push(id);
  return out;
}

export function createDefaultFallenEchoRunState(
  seed = '',
  fallenAtRunStart: readonly string[] = [],
): FallenEchoRunState {
  return {
    spawnedThisRun: false,
    spawnedAllyId: null,
    pendingCharges: [],
    fallenAtRunStart: toAllyIds(fallenAtRunStart),
    eligibleRoomsSeen: 0,
    targetEligibleRoom: pickTargetEligibleRoom(seed),
    zoneId: null,
    isSettled: false,
  };
}

/** Runs saved before the run-start snapshot existed fall back to the save's current fallen list. */
export function sanitizeFallenEchoRunState(raw: unknown): FallenEchoRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<FallenEchoRunState>;
  const target = Number(r.targetEligibleRoom);
  const seen = Number(r.eligibleRoomsSeen);
  return {
    spawnedThisRun: Boolean(r.spawnedThisRun),
    spawnedAllyId: isFallenAllyId(r.spawnedAllyId) ? r.spawnedAllyId : null,
    pendingCharges: [],
    fallenAtRunStart: Array.isArray(r.fallenAtRunStart) ? toAllyIds(r.fallenAtRunStart) : toAllyIds(getNarrativeMemory().fallenAllies),
    eligibleRoomsSeen: Number.isFinite(seen) && seen >= 0 ? Math.floor(seen) : 0,
    targetEligibleRoom: Number.isFinite(target) ? Math.max(0, Math.min(FALLEN_ECHO_ROOM_WINDOW - 1, Math.floor(target))) : 0,
    zoneId: typeof r.zoneId === 'string' ? r.zoneId : null,
    isSettled: Boolean(r.isSettled),
  };
}

/** Creates the run state as the outing begins, snapshotting who had already fallen. Whoever falls later waits for the next one. */
export function ensureFallenEchoRunState(world: World, storage?: RunSaveStorageLike | null): FallenEchoRunState {
  if (!world.runtime.fallenEcho) {
    world.runtime.fallenEcho = createDefaultFallenEchoRunState(world.seed, getNarrativeMemory(storage).fallenAllies);
  }
  return world.runtime.fallenEcho;
}

/** Deterministic fallen-ally selection that never touches simulation RNG streams. */
export function selectFallenEchoAlly(
  seed: string,
  memory: Pick<NarrativeMemory, 'fallenAllies'> & Partial<Pick<NarrativeMemory, 'restedNames'>>,
): FallenAllyId | null {
  const fallen: FallenAllyId[] = [];
  for (let i = 0; i < memory.fallenAllies.length; i++) {
    const id = memory.fallenAllies[i];
    if (isFallenAllyId(id) && !fallen.includes(id) && !memory.restedNames?.includes(id)) fallen.push(id);
  }
  if (fallen.length === 0) return null;
  if (fallen.length === 1) return fallen[0];
  const localRng = new SeededRng(`${seed.trim().toUpperCase()}:fallen_echo`);
  return fallen[localRng.int(0, fallen.length - 1)];
}

/** True in solo/host combat rooms at Stage 1-3+ or any Act 2+ combat room. */
export function isFallenEchoEligibleRoom(world: World): boolean {
  if (world.netRole === 'client') return false;
  if (world.room.isBossRoom || world.room.isBonusRoom) return false;
  if (world.runtime.cityHub || world.runtime.campaignCtx?.isHubMode) return false;
  // The room that is built before a connected map opens is never seen: whoever came back in it would be wasted.
  if (world.runtime.campaignCtx?.isOnMap) return false;
  const diff = resolveWorldDifficultyContext(world);
  return diff.actOrder >= 2 || diff.stageIndex >= 3;
}

/**
 * Injects a named Fallen Echo elite at most once per run, in the rooms that are not on a connected map,
 * when `NarrativeMemory.fallenAllies` is non-empty. Uses local RNG only.
 */
export function maybeSpawnFallenEcho(
  world: World,
  storage?: RunSaveStorageLike | null,
): EnemyEntity | null {
  if (world.netRole === 'client') return null;
  const state = ensureFallenEchoRunState(world, storage);
  if (state.spawnedThisRun || !isFallenEchoEligibleRoom(world)) return null;
  const roomIndex = state.eligibleRoomsSeen;
  state.eligibleRoomsSeen += 1;
  if (roomIndex !== state.targetEligibleRoom) return null;

  const memory = getNarrativeMemory(storage);
  const allyId = selectFallenEchoAlly(world.seed, {
    fallenAllies: state.fallenAtRunStart,
    restedNames: memory.restedNames,
  });
  if (!allyId) return null;

  const localRng = new SeededRng(`${world.seed.trim().toUpperCase()}:fallen_echo_spawn:${world.room.roomNumber}`);
  const spawns = world.room.enemySpawns;
  const basePos = (allyId === 'nadir' && pickNadirPost(world, spawns, world.livingPlayers())) || (spawns.length > 0
    ? spawns[localRng.int(0, spawns.length - 1)]
    : { x: world.room.width * 0.5, y: world.room.height * 0.28 });
  const safePos = ensureSafeSpawnClearance(world.room, basePos, world.livingPlayers());
  return bringEcho(world, state, allyId, safePos, Math.max(1, world.room.floorNumber), localRng);
}

// ---------------------------------------------------------------- on the connected maps

const towerPlace = (sector: WorldSectorIR): Vec2 => ({ x: DEPOSITO_TOWER[0] * sector.tileSize, y: DEPOSITO_TOWER[1] * sector.tileSize });

/** An ordinary fight of these maps: the room is not already about somebody else, and nobody has to run from it. */
function isEchoZone(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, zone: EncounterZoneEntityIR): boolean {
  return !isDescentRoom(sector.id) && isWholeRoomZone(world, state.regionId, sector, zone) && ECHO_ROOM_KINDS.includes(findPlannedClimax(state.regionId, state.layoutSeed, zone.zoneId)?.kind ?? 'squad');
}

/** Nobody else is going to be fought on the way: if it has to be somewhere, it is here. */
function isLastEchoZone(world: World, state: WorldRegionRuntimeState, zone: EncounterZoneEntityIR): boolean {
  return !getWorldRegionById(state.regionId)?.sectors.some((sector) => sector.encounterZones.some((z) =>
    z.zoneId !== zone.zoneId && !state.triggeredZoneIds.includes(z.zoneId) && !state.clearedZoneIds.includes(z.zoneId) && isEchoZone(world, sector, state, z)));
}

/**
 * Called once the fight of a room has started and everybody else is already on the floor. Where the fight has its own
 * clock (`depositoBattle.ts`), Nadir waits for the assault in which she fell, and the battle says when that is.
 */
export function returnEchoToRoom(world: World, sector: WorldSectorIR, state: WorldRegionRuntimeState, zone: EncounterZoneEntityIR, isHerMinute = false, storage?: RunSaveStorageLike | null): EnemyEntity | null {
  if (world.netRole === 'client' || !ECHO_REGION_IDS.includes(state.regionId)) return null;
  const run = ensureFallenEchoRunState(world, storage);
  const { restedNames } = getNarrativeMemory(storage);
  const allyId = run.spawnedAllyId ?? selectFallenEchoAlly(world.seed, { fallenAllies: run.fallenAtRunStart, restedNames });
  if (!allyId || run.isSettled || restedNames.includes(allyId)) return null;
  const isAtHerPost = allyId === 'nadir' && state.regionId === NADIR_LAST_POST.regionId;
  if (isHerMinute ? !isAtHerPost : isAtHerPost && isDepositoPending(world)) return null;
  if (run.spawnedThisRun) {
    if (run.zoneId !== zone.zoneId) return null;
  } else if (isAtHerPost || state.regionId === OATH_ROOM.regionId) {
    if (zone.zoneId !== (isAtHerPost ? NADIR_LAST_POST : OATH_ROOM).zoneId) return null;
  } else {
    if (!isEchoZone(world, sector, state, zone)) return null;
    const roomIndex = run.eligibleRoomsSeen;
    run.eligibleRoomsSeen += 1;
    if (roomIndex < run.targetEligibleRoom && !isLastEchoZone(world, state, zone)) return null;
  }
  const localRng = new SeededRng(`${world.seed.trim().toUpperCase()}:fallen_echo_spawn:${zone.zoneId}`);
  const spawns = world.room.enemySpawns;
  const tower = isAtHerPost ? world.runtime.line?.props.find((p) => p.kind === 'tower') ?? towerPlace(sector) : null;
  const at = tower
    ? findWalkableSectorPosition(sector, state, tower.x, tower.y)
    : (allyId === 'nadir' && pickNadirPost(world, spawns, world.livingPlayers())) || (spawns.length > 0 ? spawns[localRng.int(0, spawns.length - 1)] : null);
  if (!at) return null;
  run.zoneId = zone.zoneId;
  return bringEcho(world, run, allyId, at, Math.max(2, sector.biomeIndex + 2), localRng);
}

function bringEcho(world: World, state: FallenEchoRunState, allyId: FallenAllyId, at: Readonly<Vec2>, roomNumber: number, localRng: SeededRng): EnemyEntity {
  const diff = resolveWorldDifficultyContext(world);
  const echoName = FALLEN_ECHO_NAMES[allyId];
  const echo = createEnemy(
    world.allocId(),
    FALLEN_ECHO_ARCHETYPES[allyId],
    { x: at.x, y: at.y },
    roomNumber,
    localRng,
    {
      isElite: true,
      noHpBloat: true,
      bossName: echoName,
      playerCount: world.playerCount,
      actOrder: diff.actOrder,
      stageIndex: diff.stageIndex,
      roomStepFromEntry: diff.roomStepFromEntry,
    },
  );
  echo.faction = 'levantado';
  echo.fallenEchoAllyId = allyId;
  echo.fallenEchoState = {
    cooldown: INITIAL_ABILITY_DELAY_SEC,
    shieldTimer: 0,
    shieldAngle: 0,
  };
  world.enemies.push(echo);

  state.spawnedThisRun = true;
  state.spawnedAllyId = allyId;

  world.spawnShockwave(echo.x, echo.y, 92, ELEMENTAL_LIGHT_HEX.void, 0.36);
  world.bus.emit('fallenEchoSpawned', {
    enemyId: echo.id,
    allyId,
    name: echoName,
    x: echo.x,
    y: echo.y,
  });
  return echo;
}

/** True when a point lies inside the frontal shield arc centred on `facing`. */
export function isInsideIlsaShieldArc(echoX: number, echoY: number, facing: number, x: number, y: number): boolean {
  const half = (FALLEN_ECHO_ILSA_PULSE.arcDeg * Math.PI) / 360;
  let diff = Math.atan2(y - echoY, x - echoX) - facing;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  return Math.abs(diff) <= half;
}

function sweepFallenIlsaShieldPulse(world: World, echo: EnemyEntity, facing: number): number {
  let cleared = 0;
  const r = FALLEN_ECHO_ILSA_PULSE.radius;
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'player' || !proj.active) return;
    if (Math.hypot(proj.x - echo.x, proj.y - echo.y) > r + proj.radius) return;
    if (!isInsideIlsaShieldArc(echo.x, echo.y, facing, proj.x, proj.y)) return;
    const px = proj.x;
    const py = proj.y;
    world.projectiles.release(proj);
    emitCombatPresentationFx(world, { type: 'echo_shield_block', x: px, y: py });
    cleared += 1;
  });
  return cleared;
}

function detonateFallenEchoSatchel(world: World, charge: FallenEchoSatchelCharge): void {
  emitCombatPresentationFx(world, { type: 'echo_blast', x: charge.targetX, y: charge.targetY, radius: charge.radius });
  cutCorpsesInBlast(world, charge.targetX, charge.targetY, charge.radius);
  const living = world.livingPlayers();
  for (let i = 0; i < living.length; i++) {
    const p = living[i];
    if (Math.hypot(p.x - charge.targetX, p.y - charge.targetY) > charge.radius + p.radius) continue;
    world.withPlayer(p, () => {
      world.damagePlayer(charge.damage, 'Eco de Teo (Carga)');
    });
  }
  for (const ally of hittableAllies(world)) {
    if (Math.hypot(ally.body.x - charge.targetX, ally.body.y - charge.targetY) <= charge.radius + ally.body.radius) hitAlly(world, ally, { source: 'enemy', blast: true });
  }
  // Noise only: names, echoes that are still someone, and bosses are never caught in it.
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0 || e.isBoss || e.id === charge.ownerEnemyId || getEchoNameId(e)) continue;
    if (Math.hypot(e.x - charge.targetX, e.y - charge.targetY) > charge.radius + e.radius) continue;
    world.damageEnemy(e, FALLEN_ECHO_TEO_SATCHEL.noiseDamage, 0, 0, false);
  }
}

/** Ticks what lies on the floor, Eco de Ilsa's glitch-shield pulse and the charges Eco de Teo throws. */
export function updateFallenEchoSystem(world: World, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;

  const runState = world.runtime.fallenEcho;
  if (runState && runState.pendingCharges.length > 0) {
    for (let i = runState.pendingCharges.length - 1; i >= 0; i--) {
      const ch = runState.pendingCharges[i];
      ch.fuseRemaining -= dt;
      followListLight(world, ch);
      if (ch.fuseRemaining <= 0) {
        runState.pendingCharges.splice(i, 1);
        if (ch.name === undefined) detonateFallenEchoSatchel(world, ch);
        else closeListLight(world, ch);
      }
    }
  }

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying && e.fallenEchoAllyId && runState) runState.isSettled = true;
    if (e.dying || e.hp <= 0 || !e.fallenEchoAllyId || isEchoWavering(e)) continue;
    const target = squadAllyTargetFor(world, e) ?? world.nearestLivingPlayer(e.x, e.y);
    if (!target) continue;

    const st = (e.fallenEchoState ??= {
      cooldown: INITIAL_ABILITY_DELAY_SEC,
      shieldTimer: 0,
      shieldAngle: 0,
    });
    if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - dt);

    const angToPlayer = Math.atan2(target.y - e.y, target.x - e.x);

    if (e.fallenEchoAllyId === 'ilsa') {
      if (st.cooldown <= 0) {
        st.cooldown = FALLEN_ECHO_ILSA_PULSE.cooldownSec;
        st.shieldTimer = FALLEN_ECHO_ILSA_PULSE.durationSec;
        st.shieldAngle = angToPlayer;
        emitCombatPresentationFx(world, {
          type: 'echo_shield',
          x: e.x,
          y: e.y,
          radius: FALLEN_ECHO_ILSA_PULSE.radius,
          value: e.radius,
        });
      }
      if (st.shieldTimer > 0) {
        st.shieldTimer = Math.max(0, st.shieldTimer - dt);
        st.shieldAngle = angToPlayer;
        const dist = Math.hypot(target.x - e.x, target.y - e.y);
        if (dist > e.radius + target.radius + 14) {
          const step = FALLEN_ECHO_ILSA_PULSE.advanceSpeed * dt;
          e.x += Math.cos(angToPlayer) * step;
          e.y += Math.sin(angToPlayer) * step;
          for (let w = 0; w < world.room.wallBlocks.length; w++) {
            resolveCircleVsRect(e, world.room.wallBlocks[w]);
          }
          for (let o = 0; o < world.room.obstacles.length; o++) {
            resolveCircleVsRect(e, world.room.obstacles[o]);
          }
          clampEntityToArena(e, world.room);
          e.angle = angToPlayer;
        }
        sweepFallenIlsaShieldPulse(world, e, st.shieldAngle);
      }
    } else if (e.fallenEchoAllyId === 'teo') {
      if (st.cooldown <= 0) {
        st.cooldown = FALLEN_ECHO_TEO_SATCHEL.cooldownSec;
        const holder = ensureFallenEchoRunState(world);
        holder.pendingCharges.push({
          ownerEnemyId: e.id,
          startX: e.x,
          startY: e.y,
          targetX: target.x,
          targetY: target.y,
          fuseRemaining: FALLEN_ECHO_TEO_SATCHEL.flightSec + FALLEN_ECHO_TEO_SATCHEL.fuseSec,
          fuseTotal: FALLEN_ECHO_TEO_SATCHEL.flightSec + FALLEN_ECHO_TEO_SATCHEL.fuseSec,
          radius: FALLEN_ECHO_TEO_SATCHEL.radius,
          damage: FALLEN_ECHO_TEO_SATCHEL.damage,
        });
        emitCombatPresentationFx(world, { type: 'echo_charge', x: e.x, y: e.y, value: e.radius });
      }
    }
  }
}
