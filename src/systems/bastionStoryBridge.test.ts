import assert from 'node:assert/strict';
import test from 'node:test';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import {
  createDefaultWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  syncWorldSaveFromLiveWorld,
  updateCachedWorldSaveV2,
} from '../core/save/worldSaveStore';
import { getRiftPreWarningState, isRiftPresentInRoom } from '../core/world/riftRoom';
import {
  REGION_CELL,
  WORLD_REGION_TILE_SIZE,
  type EncounterZoneEntityIR,
  type WorldRegionIR,
  type WorldRegionRuntimeState,
  type WorldSectorIR,
} from '../core/worldRegion/worldRegionTypes';
import { EventBus } from '../engine/EventBus';
import { createEnemy } from '../entities/Enemy';
import { createLampPanel } from '../data/roomLight';
import { readRiftEntryPulse } from '../renderer/layers/riftLightCues';
import { getActiveAct1RoomProps, updateAct1RoomsSystem } from './act1RoomsSystem';
import {
  hydrateBastionSectorIntoWorld,
  initBastionRegionSession,
  tickBastionSectorRuntime,
} from './bastionStoryBridge';
import { tryLeaveBeatingCorpse, updateCorpseRisingSystem } from './corpseRising';
import { isDuelRoom } from './duelState';
import { BASTION_REGION_ID, createInitialFrontState } from './frontStateSystem';
import { isStalkRoom } from './stalkState';
import { getActiveStoryRoomInstance } from './storyRoomSystem';
import { activeTruce } from './truceState';
import { resolveRegionEncounterCleared, triggerRegionEncounterZone } from './worldRegionEncounters';
import { buildSectorRoomLayout } from './worldRegionRuntime';

function makeSector(id: string, withZone: boolean, targetGateSector?: string): WorldSectorIR {
  const cols = 18;
  const rows = 14;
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
    budget: 14,
    squadPool: ['yunque_y_martillo'],
    respawnMode: 'never',
    isElite: false,
  };
  return {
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
    spawns: [{ kind: 'PlayerSpawn', id: 'sp0', spawnId: 'hub_entry', x: 3 * ts, y: 7 * ts }],
    gates: targetGateSector
      ? [
          {
            kind: 'SectorGate',
            id: `gate_${id}_to_${targetGateSector}`,
            x: 15 * ts,
            y: 6 * ts,
            width: ts,
            height: 2 * ts,
            targetSectorId: targetGateSector,
            targetSpawnId: 'hub_entry',
            label: targetGateSector,
          },
        ]
      : [],
    switches: [],
    encounterZones: withZone ? [zone] : [],
    interactables: [],
    lights: [],
  };
}

function makeMockBastionRegion(): WorldRegionIR {
  const sectors = [
    makeSector('bastion_r1_casamata_sur', false, 'bastion_b1_puerta_dique'),
    makeSector('bastion_b1_puerta_dique', true, 'bastion_s1_trinchera_norte'),
    makeSector('bastion_s1_trinchera_norte', true, 'bastion_b2_patio_municion'),
    makeSector('bastion_b2_patio_municion', true, 'bastion_s2_conducto_aceite'),
    makeSector('bastion_s2_conducto_aceite', true, 'bastion_r2_puesto_relevo'),
    makeSector('bastion_r2_puesto_relevo', false, 'bastion_b3_galeria_pistones'),
    makeSector('bastion_b3_galeria_pistones', true, 'bastion_s3_pasarela_compuerta'),
    makeSector('bastion_s3_pasarela_compuerta', true, 'bastion_b4_antesala_monolito'),
    makeSector('bastion_b4_antesala_monolito', false, 'bastion_b4_nucleo_monolito'),
    makeSector('bastion_b4_nucleo_monolito', true),
  ];
  return {
    regionId: BASTION_REGION_ID,
    title: 'Bastión Quebrado',
    tileSize: WORLD_REGION_TILE_SIZE,
    entrySectorId: 'bastion_r1_casamata_sur',
    entrySpawnId: 'hub_entry',
    sectors,
    sectorById: Object.fromEntries(sectors.map((s) => [s.id, s])),
  };
}

function setupBastionWorld(seed: string, sectorId: string, netRole: 'solo' | 'host' | 'client' = 'solo'): {
  world: World;
  region: WorldRegionIR;
  state: WorldRegionRuntimeState;
} {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  if (netRole !== 'solo') {
    world.netRole = netRole;
    world.squadRoster = [
      { slot: 0, name: 'P1', appearance: world.appearance },
      { slot: 1, name: 'P2', appearance: world.appearance },
    ];
    world.initPlayers();
  }
  const region = makeMockBastionRegion();
  const sector = region.sectorById[sectorId];
  const state: WorldRegionRuntimeState = {
    regionId: BASTION_REGION_ID,
    activeSectorId: sectorId,
    activeSpawnId: 'hub_entry',
    brokenCoverBySector: {},
    crackedCoverBySector: {},
    clearedZoneIds: [],
    triggeredZoneIds: [],
    activeEncounterZoneId: null,
    unlockedShortcuts: [],
    usedInteractableIds: [],
    gateTransition: null,
    bastionFront: createInitialFrontState(),
  };
  world.runtime.worldRegion = state;
  world.room = buildSectorRoomLayout(region, sector, { x: sector.spawns[0].x, y: sector.spawns[0].y });
  initBastionRegionSession(world, region, state);
  hydrateBastionSectorIntoWorld(world, region, sector, state);
  return { world, region, state };
}

test('1. RiftRoom coupling: Grieta-owned Bastión sector rises corpses after 4.11 s even at roomNumber=1; refuges are safe', () => {
  // Grieta sector (`bastion_b3_galeria_pistones` starts 'grieta' in initial front).
  const { world } = setupBastionWorld('RIFT-BASTION-1', 'bastion_b3_galeria_pistones');
  assert.equal(world.room.roomNumber, 1);
  assert.equal(isRiftPresentInRoom(world), true);
  const preWarning = getRiftPreWarningState(world);
  assert.equal(preWarning.active, true);
  assert.equal(preWarning.reversedRain, true);
  assert.equal(preWarning.lampDoubleBeat, true);
  assert.equal(preWarning.hushedRadio, true);
  assert.equal(preWarning.intensity, 1);

  // Lamp double-beat lighting consumer reads the pre-warning flag.
  readRiftEntryPulse(world, 0);
  const pulseAtBeat = readRiftEntryPulse(world, 0.8);
  assert.ok(pulseAtBeat > 0, 'lamp double-beat pulse should trigger in Grieta sector');

  // Killing a humanoid leaves a beating corpse that rises into a Levantado after 4.11 s.
  const foe = createEnemy(world.allocId(), 'lancer', { x: 400, y: 360 }, 1, world.rngs.ai);
  world.enemies.push(foe);
  assert.equal(tryLeaveBeatingCorpse(world, foe), true);
  world.enemies = [];
  assert.equal(world.runtime.risingCorpses.length, 1);
  for (let i = 0; i < 42; i++) updateCorpseRisingSystem(world, 0.1);
  assert.equal(world.runtime.risingCorpses.length, 0);
  assert.equal(world.enemies.length, 1);
  assert.equal(world.enemies[0].faction, 'levantado');

  // Refuges NEVER have Rift or pre-warning, even with roomNumber=4.
  const refuge = setupBastionWorld('RIFT-REFUGE-1', 'bastion_r1_casamata_sur');
  refuge.world.room.roomNumber = 4;
  assert.equal(isRiftPresentInRoom(refuge.world), false);
  assert.equal(getRiftPreWarningState(refuge.world).active, false);
});

test('2. Adjacent Grieta sector triggers Rift threshold pre-warning without activating corpse rising inside non-Grieta sector', () => {
  const { world, region, state } = setupBastionWorld('THRESHOLD-1', 'bastion_s3_pasarela_compuerta');
  // bastion_s3_pasarela_compuerta starts 'marea', bordered by Grieta-owned bastion_b3_galeria_pistones & bastion_b4_antesala_monolito.
  assert.equal(isRiftPresentInRoom(world), false);
  tickBastionSectorRuntime(world, region.sectorById.bastion_s3_pasarela_compuerta, state);
  const warning = getRiftPreWarningState(world);
  assert.equal(warning.active, true);
  assert.equal(warning.reversedRain, true);
  assert.equal(warning.lampDoubleBeat, true);
  assert.equal(warning.hushedRadio, true);
  assert.equal(warning.intensity, 0.55);
});

test('3. Solo Bastión hooks Truce, Reyes, act1Rooms (Lía + Batteries + Brun), storyRoom, roomLamps, stalkRoom, and duelRoom', () => {
  // Entry at R1 books Truce at B1 and joins Sergeant Reyes.
  const { world, region, state } = setupBastionWorld('STORY-HOOK-1', 'bastion_r1_casamata_sur');
  assert.equal(world.runtime.truce?.nodeId, 'bastion_b1_puerta_dique');
  assert.ok(world.runtime.reyes, 'Reyes joins in solo Bastión');

  // Entering B1 activates Truce + places Reyes + triggers Truce squad & Lía's door prop.
  const b1 = region.sectorById.bastion_b1_puerta_dique;
  state.activeSectorId = b1.id;
  world.room = buildSectorRoomLayout(region, b1, { x: b1.spawns[0].x, y: b1.spawns[0].y });
  hydrateBastionSectorIntoWorld(world, region, b1, state);
  assert.ok(activeTruce(world), 'Truce is active inside bastion_b1_puerta_dique');
  triggerRegionEncounterZone(world, b1, state, b1.encounterZones[0]);
  assert.ok(world.enemies.length > 0, 'Truce squad spawned');
  resolveRegionEncounterCleared(world, b1, state, world.livingPlayers());
  updateAct1RoomsSystem(world, 0.05);
  assert.ok(
    getActiveAct1RoomProps(world).some((p) => p.kind === 'lia_door'),
    'Lía door attached and revealed on B1 clear',
  );

  // Entering R2 refuge activates Teo story room.
  const r2 = region.sectorById.bastion_r2_puesto_relevo;
  state.activeSectorId = r2.id;
  world.room = buildSectorRoomLayout(region, r2, { x: r2.spawns[0].x, y: r2.spawns[0].y });
  hydrateBastionSectorIntoWorld(world, region, r2, state);
  assert.equal(getActiveStoryRoomInstance(world)?.roomId, 'teo_rehearsal');

  // Entering B2 attaches Battery Switch + Brun storeroom.
  const b2 = region.sectorById.bastion_b2_patio_municion;
  state.activeSectorId = b2.id;
  world.room = buildSectorRoomLayout(region, b2, { x: b2.spawns[0].x, y: b2.spawns[0].y });
  hydrateBastionSectorIntoWorld(world, region, b2, state);
  triggerRegionEncounterZone(world, b2, state, b2.encounterZones[0]);
  resolveRegionEncounterCleared(world, b2, state, world.livingPlayers());
  updateAct1RoomsSystem(world, 0.05);
  const b2Kinds = getActiveAct1RoomProps(world).map((p) => p.kind);
  assert.ok(b2Kinds.includes('battery_switch'), 'Battery switch #1 in B2');
  assert.ok(b2Kinds.includes('storeroom'), 'Brun storeroom in B2');

  // Stalk room & Duel room spawn when paced/booked on Bastión sector.
  world.enemies = [];
  world.room.lightKind = 'oscura';
  world.room.isBossRoom = false;
  world.room.isBonusRoom = false;
  assert.equal(isStalkRoom(world), true);
  triggerRegionEncounterZone(world, b2, state, b2.encounterZones[0]);
  assert.ok(world.enemies.some((e) => e.lurk !== undefined), 'stalker cast spawned in oscura sector');

  world.enemies = [];
  world.room.lightKind = 'clara';
  world.runtime.stageGraph!.nodes[b2.id].encounterKind = 'duelo';
  assert.equal(isDuelRoom(world), true);
  triggerRegionEncounterZone(world, b2, state, b2.encounterZones[0]);
  assert.ok(world.enemies.some((e) => e.duel !== undefined), 'duelist cast spawned in duelo sector');
});

test('4. Cut lamp persists in siegeScars across revisit; Co-op host runs Act 1 story systems while client stays read-only', () => {
  // Cut lamp persistence ("Memoria del Barro").
  const { world } = setupBastionWorld('LAMP-SCAR-1', 'bastion_b2_patio_municion');
  world.room.lightKind = 'cambia';
  const panel = createLampPanel(420, 340);
  panel.state = 'off';
  world.room.lampPanel = panel;
  updateCachedWorldSaveV2(syncWorldSaveFromLiveWorld(world, createDefaultWorldSaveV2(10), 10));

  // Verify saved scar contains cut lamp.
  const saved = syncWorldSaveFromLiveWorld(world, createDefaultWorldSaveV2(20), 20);
  assert.ok(saved.siegeScars?.bastion_b2_patio_municion?.cutLamps.includes('lamp_panel:bastion_b2_patio_municion'));

  // Co-op host (2 players) runs Act 1 story systems authoritatively.
  const coopHost = setupBastionWorld('COOP-BASTION-HOST', 'bastion_b1_puerta_dique', 'host');
  assert.ok(coopHost.world.runtime.stageGraph, 'host projects Bastión stage graph');
  assert.equal(coopHost.world.runtime.truce?.nodeId, 'bastion_b1_puerta_dique');
  assert.ok(coopHost.world.runtime.reyes, 'Reyes joins co-op host');

  // Co-op client keeps local Act 1 story simulation gated off (mirrors host snapshots instead).
  const coopClient = setupBastionWorld('COOP-BASTION-CLIENT', 'bastion_b1_puerta_dique', 'client');
  assert.equal(coopClient.world.runtime.stageGraph, null);
  assert.equal(coopClient.world.runtime.truce, null);
  assert.equal(coopClient.world.runtime.reyes, null);
  assert.equal(isStalkRoom(coopClient.world), false);
  assert.equal(isDuelRoom(coopClient.world), false);
});
