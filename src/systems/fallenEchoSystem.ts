/**
 * Fallen Echo Return System (`ECO DE ILSA` / `ECO DE TEO`):
 * - When `NarrativeMemory.fallenAllies` contains `ilsa` and/or `teo`, the Rift sends a sacrificed
 *   squad ally back as a named elite (`noHpBloat: true`) at most once per run in a combat room
 *   at Stage 1-3+ or any Act 2+ combat room (solo & co-op host only).
 * - Selection and spawn use local `SeededRng` streams (never consuming `world.rng` / `world.rngs`).
 * - Eco de Ilsa: every 6.5s projects a 1.0s directional glitch-shield pulse (radius 72) that
 *   destroys incoming player projectiles while advancing.
 * - Eco de Teo: every 6.5s lobs a telegraphed satchel charge toward the player (0.85s fuse,
 *   radius 76, deals 1 HP to player).
 * - On defeat: drops +6 blacksmith slag (via `resolveBlacksmithSlagDrop` + `grantCraftMaterials`)
 *   and triggers the verbatim `fallen_echo_kill` radio comm without removing the ally from `fallenAllies`.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { grantCraftMaterials } from '../core/rpg/blacksmithCrafting';
import { updateCachedRpgProfile } from '../core/rpg/rpgPersistence';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity } from '../core/types';
import { clampEntityToArena, resolveCircleVsRect, type World } from '../core/World';
import { isSquadAllyId, SQUAD_ALLY_MAP, type SquadAllyId } from '../data/squadAllies';
import { ELEMENTAL_LIGHT_HEX } from '../data/visualPalette';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { ensureSafeSpawnClearance } from './encounterDirector';
import { resolveBlacksmithSlagDrop } from './riftPressureRuntime';

export const FALLEN_ECHO_NAMES: Readonly<Record<SquadAllyId, string>> = {
  ilsa: 'ECO DE ILSA',
  teo: 'ECO DE TEO',
} as const;

export const FALLEN_ECHO_ARCHETYPES: Readonly<Record<SquadAllyId, EnemyArchetype>> = {
  ilsa: 'lancer',
  teo: 'feinter',
} as const;

export const FALLEN_ECHO_ILSA_PULSE = {
  cooldownSec: 6.5,
  durationSec: 1.0,
  radius: 72,
  advanceSpeed: 135,
} as const;

export const FALLEN_ECHO_TEO_SATCHEL = {
  cooldownSec: 6.5,
  fuseSec: 0.85,
  radius: 76,
  damage: 1 as const,
} as const;

export const FALLEN_ECHO_SLAG_REWARD = 6 as const;
const INITIAL_ABILITY_DELAY_SEC = 1.5;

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
}

export interface FallenEchoRunState {
  spawnedThisRun: boolean;
  spawnedAllyId: SquadAllyId | null;
  pendingCharges: FallenEchoSatchelCharge[];
}

export interface FallenEchoKillRewardResult {
  readonly awarded: boolean;
  readonly allyId: SquadAllyId | null;
  readonly slag: number;
}

export function createDefaultFallenEchoRunState(): FallenEchoRunState {
  return {
    spawnedThisRun: false,
    spawnedAllyId: null,
    pendingCharges: [],
  };
}

export function sanitizeFallenEchoRunState(raw: unknown): FallenEchoRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<FallenEchoRunState>;
  return {
    spawnedThisRun: Boolean(r.spawnedThisRun),
    spawnedAllyId: isSquadAllyId(r.spawnedAllyId) ? r.spawnedAllyId : null,
    pendingCharges: [],
  };
}

function ensureFallenEchoRunState(world: World): FallenEchoRunState {
  if (!world.runtime.fallenEcho) {
    world.runtime.fallenEcho = createDefaultFallenEchoRunState();
  }
  return world.runtime.fallenEcho;
}

/** Deterministic fallen-ally selection that never touches simulation RNG streams. */
export function selectFallenEchoAlly(
  seed: string,
  memory: Pick<NarrativeMemory, 'fallenAllies'>,
): SquadAllyId | null {
  const fallen: SquadAllyId[] = [];
  for (let i = 0; i < memory.fallenAllies.length; i++) {
    const id = memory.fallenAllies[i];
    if (isSquadAllyId(id) && !fallen.includes(id)) fallen.push(id);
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
  const diff = resolveWorldDifficultyContext(world);
  return diff.actOrder >= 2 || diff.stageIndex >= 3;
}

/**
 * Injects a named Fallen Echo elite (`ECO DE ILSA` / `ECO DE TEO`) at most once per run
 * when `NarrativeMemory.fallenAllies` is non-empty. Uses local RNG only.
 */
export function maybeSpawnFallenEcho(
  world: World,
  storage?: RunSaveStorageLike | null,
): EnemyEntity | null {
  if (!isFallenEchoEligibleRoom(world)) return null;
  const state = ensureFallenEchoRunState(world);
  if (state.spawnedThisRun) return null;

  const memory = getNarrativeMemory(storage);
  const allyId = selectFallenEchoAlly(world.seed, memory);
  if (!allyId) return null;

  const diff = resolveWorldDifficultyContext(world);
  const localRng = new SeededRng(`${world.seed.trim().toUpperCase()}:fallen_echo_spawn:${world.room.roomNumber}`);
  const spawns = world.room.enemySpawns;
  const basePos = spawns.length > 0
    ? spawns[localRng.int(0, spawns.length - 1)]
    : { x: world.room.width * 0.5, y: world.room.height * 0.28 };
  const safePos = ensureSafeSpawnClearance(world.room, basePos, world.livingPlayers());

  const echoName = FALLEN_ECHO_NAMES[allyId];
  const echo = createEnemy(
    world.allocId(),
    FALLEN_ECHO_ARCHETYPES[allyId],
    safePos,
    Math.max(1, world.room.floorNumber),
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

function sweepFallenIlsaShieldPulse(world: World, echo: EnemyEntity): number {
  let cleared = 0;
  const r = FALLEN_ECHO_ILSA_PULSE.radius;
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'player' || !proj.active) return;
    if (Math.hypot(proj.x - echo.x, proj.y - echo.y) > r + proj.radius) return;
    const px = proj.x;
    const py = proj.y;
    world.projectiles.release(proj);
    world.spawnParticles(px, py, ELEMENTAL_LIGHT_HEX.void, 4, 140, [1.6, 3.2]);
    cleared += 1;
  });
  return cleared;
}

function detonateFallenEchoSatchel(world: World, charge: FallenEchoSatchelCharge): void {
  world.spawnShockwave(charge.targetX, charge.targetY, charge.radius, SQUAD_ALLY_MAP.teo.accentColor, 0.32);
  world.spawnParticles(charge.targetX, charge.targetY, ELEMENTAL_LIGHT_HEX.void, 12, 220, [2.0, 4.4]);
  world.addFloorDecal(charge.targetX, charge.targetY, 'scorch', '#09090b', 28, 0.42);
  const living = world.livingPlayers();
  for (let i = 0; i < living.length; i++) {
    const p = living[i];
    if (Math.hypot(p.x - charge.targetX, p.y - charge.targetY) > charge.radius + p.radius) continue;
    world.withPlayer(p, () => {
      world.damagePlayer(charge.damage, 'Eco de Teo (Carga)');
    });
  }
}

/** Ticks Eco de Ilsa glitch-shield pulse and Eco de Teo telegraphed satchel charges. */
export function updateFallenEchoSystem(world: World, dt: number): void {
  if (world.netRole === 'client' || dt <= 0) return;

  const runState = world.runtime.fallenEcho;
  if (runState && runState.pendingCharges.length > 0) {
    for (let i = runState.pendingCharges.length - 1; i >= 0; i--) {
      const ch = runState.pendingCharges[i];
      ch.fuseRemaining -= dt;
      if (ch.fuseRemaining <= 0) {
        runState.pendingCharges.splice(i, 1);
        detonateFallenEchoSatchel(world, ch);
      }
    }
  }

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0 || !e.fallenEchoAllyId) continue;
    const target = world.nearestLivingPlayer(e.x, e.y);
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
        world.spawnShockwave(e.x, e.y, FALLEN_ECHO_ILSA_PULSE.radius, ELEMENTAL_LIGHT_HEX.void, 0.28);
        world.spawnFloatingText(e.x, e.y - e.radius - 22, 'ECO ESCUDO', ELEMENTAL_LIGHT_HEX.frost, 0.92);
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
        sweepFallenIlsaShieldPulse(world, e);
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
          fuseRemaining: FALLEN_ECHO_TEO_SATCHEL.fuseSec,
          fuseTotal: FALLEN_ECHO_TEO_SATCHEL.fuseSec,
          radius: FALLEN_ECHO_TEO_SATCHEL.radius,
          damage: FALLEN_ECHO_TEO_SATCHEL.damage,
        });
        world.spawnParticles(e.x, e.y, SQUAD_ALLY_MAP.teo.accentColor, 6, 130, [1.8, 3.2]);
        world.spawnFloatingText(e.x, e.y - e.radius - 22, 'ECO CARGA', SQUAD_ALLY_MAP.teo.accentColor, 0.92);
      }
    }
  }
}

/**
 * Awards +6 blacksmith slag (via `resolveBlacksmithSlagDrop` + `grantCraftMaterials`) on Fallen Echo defeat.
 * Never removes the ally from `NarrativeMemory.fallenAllies` (death is permanent in the cycle).
 */
export function onFallenEchoKilled(world: World, enemy: EnemyEntity): FallenEchoKillRewardResult {
  if (!enemy.fallenEchoAllyId || world.netRole === 'client') {
    return { awarded: false, allyId: null, slag: 0 };
  }
  const allyId = enemy.fallenEchoAllyId;
  const slag = resolveBlacksmithSlagDrop(world, FALLEN_ECHO_SLAG_REWARD);
  const next = grantCraftMaterials(world.rpgProfile, { slag_shard: slag });
  world.rpgProfile = updateCachedRpgProfile(next);

  world.spawnShockwave(enemy.x, enemy.y, 110, ELEMENTAL_LIGHT_HEX.void, 0.36);
  world.spawnParticles(enemy.x, enemy.y, SQUAD_ALLY_MAP[allyId].accentColor, 16, 240, [2.0, 4.8]);
  world.spawnFloatingText(
    enemy.x,
    enemy.y - enemy.radius - 34,
    `⚒ +${slag} ESCORIA · ${FALLEN_ECHO_NAMES[allyId]}`,
    ELEMENTAL_LIGHT_HEX.void,
    1.12,
  );
  return { awarded: true, allyId, slag };
}
