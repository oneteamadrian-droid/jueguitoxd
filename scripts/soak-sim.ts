/**
 * Deterministic Headless Soak Bot (`npm run soak`):
 * Stress-tests combat ticks (60 Hz), room transitions, all 5 connected Act regions,
 * City-Hub simulation, and suspend-save JSON round-trips across N deterministic seeds.
 * Zero external dependencies; compact <= 5-line output optimized for agent quota.
 *
 * Usage:
 *   npm run soak                        (200 seeds, 90 combat ticks + region + hub + save)
 *   npm run soak -- --seeds=50          (custom seed count)
 *   npm run soak -- --seed=SOAK-0042    (reproduce a single seed)
 */
import { ENGINE_CONFIG } from '../src/core/config';
import { enterCityHubInWorld, updateCityHubSimulation } from '../src/core/hub/cityHubSimulation';
import { applyRunSuspendSave, captureRunSuspendSave } from '../src/core/save/runSaveSerializer';
import type { GameEvents, PlayerInputCommand } from '../src/core/types';
import { World } from '../src/core/World';
import { createRunSessionState } from '../src/core/world/runStateStore';
import { EventBus } from '../src/engine/EventBus';
import { RemoteInput } from '../src/engine/RemoteInput';
import { SeededRng } from '../src/engine/SeededRng';
import { updateCollisionSystem } from '../src/systems/CollisionSystem';
import { updateCorpseRisingSystem } from '../src/systems/corpseRising';
import { updateEnemyAISystem } from '../src/systems/EnemyAISystem';
import { updateMovementSystem } from '../src/systems/MovementSystem';
import { beginRelicTick, updateRelicSystem } from '../src/systems/RelicSystem';
import { updateWeaponSystem } from '../src/systems/WeaponSystem';
import { enterWorldRegion, updateWorldRegionRuntime } from '../src/systems/worldRegionRuntime';

const CONNECTED_REGIONS = [
  'bastionAct1',
  'crucible_region_1',
  'voltaic_sanctum_2',
  'cenizasAct4',
  'tronoAct5',
] as const;

const FIXED_DT = ENGINE_CONFIG.fixedDt;
const MAX_ENEMIES_SANITY = 250;

function parseArgs(argv: readonly string[]): { seeds: string[]; ticksPerPhase: number } {
  let seedCount = 200;
  let singleSeed: string | null = null;
  let ticksPerPhase = 90;

  for (const arg of argv) {
    if (arg.startsWith('--seeds=')) {
      const n = Number(arg.slice('--seeds='.length));
      if (Number.isInteger(n) && n > 0) seedCount = n;
    } else if (arg.startsWith('--seed=')) {
      const s = arg.slice('--seed='.length).trim().toUpperCase();
      if (s) singleSeed = s;
    } else if (arg.startsWith('--ticks=')) {
      const n = Number(arg.slice('--ticks='.length));
      if (Number.isInteger(n) && n > 0) ticksPerPhase = n;
    }
  }

  const seeds = singleSeed
    ? [singleSeed]
    : Array.from({ length: seedCount }, (_, i) => `SOAK-${String(i + 1).padStart(4, '0')}`);
  return { seeds, ticksPerPhase };
}

function assertWorldInvariants(world: World, context: string): void {
  const p = world.getLocalPlayer();
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
    throw new Error(`${context}: non-finite player coords (${p.x}, ${p.y})`);
  }
  if (!Number.isFinite(p.hp) || !Number.isFinite(p.maxHp) || p.maxHp <= 0) {
    throw new Error(`${context}: invalid player HP (${p.hp}/${p.maxHp})`);
  }
  if (!Number.isFinite(p.mana) || !Number.isFinite(p.maxMana)) {
    throw new Error(`${context}: non-finite player mana (${p.mana}/${p.maxMana})`);
  }
  if (!Number.isFinite(world.shards) || !Number.isFinite(world.score)) {
    throw new Error(`${context}: non-finite economy/score (${world.shards}, ${world.score})`);
  }
  if (world.enemies.length > MAX_ENEMIES_SANITY) {
    throw new Error(`${context}: enemy overflow (${world.enemies.length})`);
  }
  for (const e of world.enemies) {
    if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) {
      throw new Error(`${context}: non-finite enemy ${e.id} (${e.archetype})`);
    }
  }
  world.projectiles.forEachActive((proj) => {
    if (!Number.isFinite(proj.x) || !Number.isFinite(proj.y)) {
      throw new Error(`${context}: non-finite projectile ${proj.id}`);
    }
  });
}

function buildBotInput(world: World, botRng: SeededRng, tick: number): PlayerInputCommand {
  const p = world.getLocalPlayer();
  const target = world.enemies.find((e) => !e.dying && e.hp > 0);
  const aimAngle = target
    ? Math.atan2(target.y - p.y, target.x - p.x)
    : (tick * 0.17) % (Math.PI * 2);

  const dirAngle = (tick / 28) + botRng.next() * 0.4;
  return {
    moveX: Math.cos(dirAngle),
    moveY: Math.sin(dirAngle),
    aimAngle,
    hasExplicitAim: true,
    primaryHeld: Boolean(target),
    primaryJustPressed: Boolean(target) && tick % 7 === 0,
    secondaryHeld: false,
    dashPressed: tick % 45 === 10,
    meleePressed: tick % 25 === 5,
    abilityPressed: tick % 60 === 30,
    classSkillPressed: false,
    reloadPressed: tick % 80 === 40,
    interactHeld: false,
    interactPressed: false,
  };
}

function stepCombatTick(world: World, input: RemoteInput, cmd: PlayerInputCommand): void {
  input.ingest(cmd);
  input.tickBuffers(FIXED_DT);
  beginRelicTick(world);
  const local = world.getLocalPlayer();
  world.withPlayer(local, () => {
    updateMovementSystem(world, input, FIXED_DT);
    updateWeaponSystem(world, input, FIXED_DT, () => undefined);
  });
  updateEnemyAISystem(world, input.getSnapshot().pointer, FIXED_DT, false);
  updateRelicSystem(world, FIXED_DT);
  updateCollisionSystem(world, FIXED_DT);
  updateCorpseRisingSystem(world, FIXED_DT);
  world.updateVisualPools(FIXED_DT);
}

function runSeed(
  seed: string,
  index: number,
  ticksPerPhase: number,
): { ticks: number; saveRoundTrips: number; regionId: string } {
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, seed);
  const input = new RemoteInput();
  const botRng = new SeededRng(`${seed}:soak-bot`);
  const session = createRunSessionState();
  let ticks = 0;
  let saveRoundTrips = 0;

  // 1. Standard combat room + room transition
  world.resetRun(seed, false, 1, false, undefined, true);
  assertWorldInvariants(world, `${seed}/room1-init`);
  for (let t = 0; t < ticksPerPhase; t += 1) {
    stepCombatTick(world, input, buildBotInput(world, botRng, t));
    ticks += 1;
  }
  assertWorldInvariants(world, `${seed}/room1-after-combat`);

  world.loadNextCombatRoom();
  assertWorldInvariants(world, `${seed}/room2-transition`);
  for (let t = 0; t < Math.floor(ticksPerPhase / 3); t += 1) {
    stepCombatTick(world, input, buildBotInput(world, botRng, t + 100));
    ticks += 1;
  }
  assertWorldInvariants(world, `${seed}/room2-after-combat`);

  // 2. Connected Act WorldRegion rotation (Acts 1–5) + suspend-save JSON round-trip
  const regionId = CONNECTED_REGIONS[index % CONNECTED_REGIONS.length];
  enterWorldRegion(world, regionId);
  assertWorldInvariants(world, `${seed}/region-${regionId}-init`);
  for (let t = 0; t < Math.floor(ticksPerPhase / 2); t += 1) {
    stepCombatTick(world, input, buildBotInput(world, botRng, t + 200));
    updateWorldRegionRuntime(world, FIXED_DT);
    ticks += 1;
  }
  assertWorldInvariants(world, `${seed}/region-${regionId}-after-ticks`);

  const captured = captureRunSuspendSave(world, session, 'save_and_exit', 1_700_000_000_000 + index * 1000);
  if (!captured) {
    throw new Error(`${seed}/region-${regionId}: captureRunSuspendSave returned null in active WorldRegion`);
  }
  const wire = JSON.parse(JSON.stringify(captured));
  const restoredWorld = new World(new EventBus<GameEvents>(3), seed);
  applyRunSuspendSave(restoredWorld, wire, createRunSessionState());
  assertWorldInvariants(restoredWorld, `${seed}/region-${regionId}-save-restore`);
  saveRoundTrips += 1;

  // 3. City-Hub simulation check (every 5th seed to stay fast)
  if (index % 5 === 0) {
    enterCityHubInWorld(world, seed);
    const hubInputs = new Map([[world.localSlot, input]]);
    for (let t = 0; t < 20; t += 1) {
      input.ingest(buildBotInput(world, botRng, t + 300));
      updateCityHubSimulation(world, hubInputs, FIXED_DT);
      ticks += 1;
    }
    assertWorldInvariants(world, `${seed}/hub-after-ticks`);
  }

  return { ticks, saveRoundTrips, regionId };
}

function main(): void {
  const start = performance.now();
  const { seeds, ticksPerPhase } = parseArgs(process.argv.slice(2));
  let totalTicks = 0;
  let totalSaveRoundTrips = 0;
  const regionsSeen = new Set<string>();

  for (let i = 0; i < seeds.length; i += 1) {
    const seed = seeds[i];
    try {
      const res = runSeed(seed, i, ticksPerPhase);
      totalTicks += res.ticks;
      totalSaveRoundTrips += res.saveRoundTrips;
      regionsSeen.add(res.regionId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[soak] FAIL on ${seed}: ${msg}`);
      console.error(`[soak] Repro: npm run soak -- --seed=${seed}`);
      process.exit(1);
    }
  }

  const elapsedSec = ((performance.now() - start) / 1000).toFixed(2);
  console.log(
    `[soak] OK: ${seeds.length} seeds, ${totalTicks} ticks (60 Hz), ${regionsSeen.size}/5 connected acts, ${totalSaveRoundTrips} save round-trips, 0 NaN/exceptions (${elapsedSec}s).`,
  );
}

main();
