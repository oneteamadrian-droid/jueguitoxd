import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import {
  REGION_CELL,
  WORLD_REGION_TILE_SIZE,
  type EncounterZoneEntityIR,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import { EventBus } from '../engine/EventBus';
import {
  buildEncounterWavePlan,
  createEncounterPacingState,
  ENCOUNTER_KIND_SPECS,
  MAX_COMBAT_BETWEEN_QUIET_BEATS,
  MAX_CONSECUTIVE_DARK_SECTORS,
  MAX_SIMULTANEOUS_REGION_ENEMIES,
  planNextBastionSectorBeat,
  type BastionEncounterKind,
} from './encounterPacingDirector';
import { BASTION_REGION_ID, createInitialFrontState } from './frontStateSystem';
import {
  hasPendingRegionEncounterWaves,
  tickWorldRegionEncounterWaves,
  triggerRegionEncounterZone,
} from './worldRegionEncounters';

function makeOpenBastionSector(id: string, budget: number): { sector: WorldSectorIR; zone: EncounterZoneEntityIR } {
  const cols = 20;
  const rows = 16;
  const ts = WORLD_REGION_TILE_SIZE;
  const collisionGrid = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) collisionGrid[r * cols + c] = REGION_CELL.WALL;
    }
  }
  const zone: EncounterZoneEntityIR = {
    kind: 'EncounterZone',
    id: `ez_${id}`,
    zoneId: `zone_${id}`,
    x: 2 * ts,
    y: 2 * ts,
    width: (cols - 4) * ts,
    height: (rows - 4) * ts,
    budget,
    squadPool: ['yunque_y_martillo', 'reloj_de_prioridad'],
    respawnMode: 'never',
    isElite: false,
  };
  const sector: WorldSectorIR = {
    id,
    name: id,
    biomeId: 'tech',
    biomeIndex: 0,
    cols,
    rows,
    tileSize: ts,
    widthPx: cols * ts,
    heightPx: rows * ts,
    collisionGrid,
    terrainSurfaceGrid: new Uint8Array(cols * rows),
    terrainTileIds: new Uint16Array(cols * rows),
    terrainTiles: [],
    spawns: [{ kind: 'PlayerSpawn', id: 'sp0', spawnId: 'entry', x: 3 * ts, y: 8 * ts }],
    gates: [],
    switches: [],
    encounterZones: [zone],
    interactables: [],
    lights: [],
  };
  return { sector, zone };
}

test('1. Five encounter kinds cover canonical enemy counts and rolling wave caps', () => {
  assert.deepEqual(
    [ENCOUNTER_KIND_SPECS.acecho.minTotal, ENCOUNTER_KIND_SPECS.acecho.maxTotal],
    [1, 2],
  );
  assert.deepEqual(
    [ENCOUNTER_KIND_SPECS.duelo.minTotal, ENCOUNTER_KIND_SPECS.duelo.maxTotal],
    [1, 3],
  );
  assert.deepEqual(
    [ENCOUNTER_KIND_SPECS.escuadra.minTotal, ENCOUNTER_KIND_SPECS.escuadra.maxTotal],
    [5, 9],
  );
  assert.deepEqual(
    [ENCOUNTER_KIND_SPECS.horda_media.minTotal, ENCOUNTER_KIND_SPECS.horda_media.maxTotal],
    [12, 20],
  );
  assert.ok(ENCOUNTER_KIND_SPECS.marea.minTotal >= 30);

  const hordaPlan = buildEncounterWavePlan('horda_media', 18);
  assert.ok(hordaPlan.waveSizes.length >= 2, 'horda_media spawns in short waves');
  assert.equal(hordaPlan.waveSizes.reduce((a, b) => a + b, 0), 18);
  assert.ok(hordaPlan.waveSizes.every((w) => w <= MAX_SIMULTANEOUS_REGION_ENEMIES));

  const mareaPlan = buildEncounterWavePlan('marea', 35);
  assert.ok(mareaPlan.waveSizes.length >= 3, 'marea 35 spawns in rolling waves');
  assert.equal(mareaPlan.waveSizes.reduce((a, b) => a + b, 0), 35);
  assert.ok(mareaPlan.waveSizes.every((w) => w <= MAX_SIMULTANEOUS_REGION_ENEMIES));
});

test('2. Pacing invariants hold across 200 beats and 15 seeds', () => {
  const owners = ['pacto', 'marea', 'grieta'] as const;
  const seeds = Array.from({ length: 15 }, (_, i) => `PACING-SEED-${i + 1}`);
  const observedKinds = new Set<BastionEncounterKind>();

  for (const seed of seeds) {
    let state = createEncounterPacingState();
    let prevCombatKind: BastionEncounterKind | null = null;
    let darkRun = 0;
    let combatSinceQuiet = 0;
    let mareaCount = 0;

    for (let step = 0; step < 24; step++) {
      const isSurge = step === 10 || step === 18; // Attempt surge twice: must fire only once!
      const { decision, nextState } = planNextBastionSectorBeat(
        state,
        {
          sectorId: `sector_${step}`,
          role: step % 9 === 0 ? 'refuge' : 'stretch',
          owner: owners[step % owners.length],
          isBastionSurge: isSurge,
        },
        seed,
      );

      if (decision.beatKind === 'quiet_story') {
        darkRun = 0;
        combatSinceQuiet = 0;
      } else {
        assert.ok(decision.encounterKind);
        observedKinds.add(decision.encounterKind);
        assert.notEqual(
          decision.encounterKind,
          prevCombatKind,
          `seed=${seed} step=${step} repeated encounter kind ${decision.encounterKind}`,
        );
        prevCombatKind = decision.encounterKind;
        if (decision.encounterKind === 'marea') {
          mareaCount += 1;
          assert.ok(decision.totalEnemies >= 30);
        }
        darkRun = decision.isDark ? darkRun + 1 : 0;
        assert.ok(darkRun <= MAX_CONSECUTIVE_DARK_SECTORS, `>2 dark sectors in a row at step ${step}`);
        combatSinceQuiet += 1;
        if (decision.encounterKind !== 'marea') {
          assert.ok(combatSinceQuiet <= MAX_COMBAT_BETWEEN_QUIET_BEATS, `>3 combat sectors without quiet beat`);
        }
        assert.ok(decision.waveSizes.every((w) => w <= MAX_SIMULTANEOUS_REGION_ENEMIES));
      }

      state = nextState;
    }

    assert.equal(mareaCount, 1, `seed=${seed} must trigger marea surge exactly once`);
  }

  for (const k of ['acecho', 'duelo', 'escuadra', 'horda_media', 'marea'] as const) {
    assert.ok(observedKinds.has(k), `expected pacing director to emit ${k}`);
  }
});

test('3. worldRegionEncounters lifts 10-enemy cap and spawns 30+ marea surge in rolling waves under perf cap', () => {
  const world = new World(new EventBus<GameEvents>(), 'MAREA-SURGE-1');
  world.resetRun('MAREA-SURGE-1', false, 1);
  world.enemies = [];
  const { sector, zone } = makeOpenBastionSector('bastion_s3_pasarela_compuerta', 48);
  const state: WorldRegionRuntimeState = {
    regionId: BASTION_REGION_ID,
    activeSectorId: sector.id,
    activeSpawnId: 'entry',
    brokenCoverBySector: {},
    crackedCoverBySector: {},
    clearedZoneIds: [],
    triggeredZoneIds: [],
    activeEncounterZoneId: null,
    unlockedShortcuts: [],
    usedInteractableIds: [],
    gateTransition: null,
    bastionFront: createInitialFrontState(),
    activeSectorEncounterKind: 'marea',
  };
  world.runtime.worldRegion = state;

  triggerRegionEncounterZone(world, sector, state, zone);
  let totalSpawned = world.enemies.length;
  assert.ok(totalSpawned > 0 && totalSpawned <= MAX_SIMULTANEOUS_REGION_ENEMIES);
  assert.equal(hasPendingRegionEncounterWaves(state), true, 'remaining marea waves stay queued');

  // Clear enemies wave by wave and verify total reaches >= 30 while simultaneous living never exceeds cap.
  let safetyTicks = 0;
  while (hasPendingRegionEncounterWaves(state) && safetyTicks < 20) {
    safetyTicks += 1;
    world.enemies = [];
    const added = tickWorldRegionEncounterWaves(world, sector, state, 2.0);
    assert.ok(added > 0);
    assert.ok(world.livingEnemyCount() <= MAX_SIMULTANEOUS_REGION_ENEMIES);
    totalSpawned += added;
  }

  assert.equal(hasPendingRegionEncounterWaves(state), false);
  assert.ok(totalSpawned >= 30, `expected >= 30 enemies in marea surge, got ${totalSpawned}`);
});
