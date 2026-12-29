import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { AESTHETIC_THEMES } from '../core/config';
import type { StageGraph, StageGraphNode } from '../core/expedition/stageGraphGenerator';
import { generateFreshStageNodeLayout } from '../core/expedition/stageRoomBuilder';
import { beginStageExpedition, enterStageNode, onStageRoomCleared, saveCurrentStageRoomState } from '../core/expedition/stageRoomPersistence';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents, ProjectileEntity } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { BIOME_PALETTES } from '../data/biomes';
import { DUEL_LINES, DUEL_RULES } from '../data/duelRoom';
import type { ExpeditionStageIndex } from '../data/expeditionStages';
import { EventBus } from '../engine/EventBus';
import type { PointerState } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { buildRoomYSortQueue } from '../renderer/depth/ySortedWorldLayer';
import { updateCollisionSystem } from './CollisionSystem';
import { updateDuelSystem } from './duelRoom';
import { isDuelRoom, isDuelWaiting } from './duelState';
import { checkNewArchetypeOrAffixShieldBlock, detonateVolatileHuskBlast } from './enemyAI/verbCounterplayHooks';
import { updateEnemyAISystem } from './EnemyAISystem';
import { updatePetSystem } from './PetSystem';
import { updateProgressionSystem } from './ProgressionSystem';
import { claimScreenText, resetScreenClarityForTest } from './screenClarity';
import { createSquadAllyEntity, updateSquadAllySystem } from './squadAllySystem';
import { createSquadAllyWound } from './squadAllyTypes';
import { collectEnemyEncounterVisualState } from './telegraphVisualCollector';

beforeEach(() => resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1)));
afterEach(() => resetWorldSaveV2CacheForTest(null));

const DT = 1 / 60;
const idlePointer: PointerState = {
  screenX: 0,
  screenY: 0,
  worldX: 500,
  worldY: 360,
  inside: false,
  primaryHeld: false,
  secondaryHeld: false,
};

function makeWorld(seed: string, roomNumber = 2): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, roomNumber);
  world.enemies = [];
  world.runtime.risingCorpses = [];
  world.runtime.mareaMorale = null;
  world.room.roomNumber = roomNumber;
  world.room.isBossRoom = false;
  world.room.isBonusRoom = false;
  world.room.isEliteRoom = false;
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.player.x = 180;
  world.player.y = 360;
  return world;
}

function expedition(
  seed: string,
  stage: ExpeditionStageIndex,
  setup?: (w: World) => void,
  actId = 'act_1_bastion',
): { world: World; graph: StageGraph } {
  const world = makeWorld(seed);
  setup?.(world);
  return { world, graph: beginStageExpedition(world, actId as StageGraph['actId'], stage) };
}

function tick(world: World, dt = DT): void {
  world.roomElapsedTime += dt;
  updateEnemyAISystem(world, idlePointer, dt);
}

const duelIds = (graph: StageGraph): string[] =>
  graph.nodeOrder.filter((id) => graph.nodes[id].encounterKind === 'duelo');

function criticalNodeType(node: StageGraphNode): string {
  if (node.kind === 'miniboss' || node.kind === 'boss') return node.kind;
  if (node.encounterKind === 'acecho') return 'stalk';
  if (node.encounterKind === 'duelo') return 'duel';
  return 'squad';
}

function openDuelRoom(seed: string, stage: ExpeditionStageIndex): { world: World; graph: StageGraph; nodeId: string } {
  const { world, graph } = expedition(seed, stage);
  const [nodeId] = duelIds(graph);
  assert.ok(nodeId, `expected a duel room in stage ${stage} for ${seed}`);
  enterStageNode(world, nodeId, 'south');
  world.room.width = 1600;
  world.room.height = 1200;
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.runtime.tacticalProps.props = [];
  world.pet = null;
  world.runtime.squadAlly = null;
  world.player.hp = world.player.maxHp = 50000;
  return { world, graph, nodeId };
}

function frontalShotAt(enemy: EnemyEntity): ProjectileEntity {
  const facing = enemy.verbState?.shieldFacingAngle ?? enemy.angle;
  return {
    owner: 'player',
    kind: 'bullet',
    x: enemy.x + Math.cos(facing) * (enemy.radius + 4),
    y: enemy.y + Math.sin(facing) * (enemy.radius + 4),
    prevX: enemy.x + Math.cos(facing) * (enemy.radius + 40),
    prevY: enemy.y + Math.sin(facing) * (enemy.radius + 40),
    pierceLeft: 0,
  } as unknown as ProjectileEntity;
}

const isBusy = (e: EnemyEntity): boolean =>
  e.attackState !== 'idle' || (e.verbState?.phasedTimer ?? 0) > 0;

test('1) Booking across 40 seeds alternates critical-path types, lights duels clara, and excludes non-Act-1/co-op/stage-1/incursions', () => {
  for (let s = 0; s < 40; s++) {
    const seed = `DUEL-BOOK-${s}`;
    assert.deepEqual(duelIds(expedition(seed, 1).graph), [], 'stage 1 has no duels');
    assert.deepEqual(duelIds(expedition(seed, 2, undefined, 'act_2_crucible').graph), [], 'act 2 has no duels');
    assert.deepEqual(duelIds(expedition(seed, 2, (w) => { w.netRole = 'client'; }).graph), [], 'co-op client has no local duels');
    assert.deepEqual(
      duelIds(expedition(seed, 2, (w) => { w.runtime.activeIncursionProfile = 'tide_pit'; }).graph),
      [],
      'incursion has no duels',
    );

    for (const stage of [2, 3, 4, 5] as const) {
      const { world, graph } = expedition(seed, stage);
      const path = graph.nodeOrder.map((id) => graph.nodes[id]).filter((n) => n.isCriticalPath);
      const types = path.map(criticalNodeType);
      for (let i = 1; i < types.length; i++) {
        assert.notEqual(
          types[i],
          types[i - 1],
          `${seed} stage ${stage} repeats ${types[i]} at ${i - 1}->${i}: ${types.join(',')}`,
        );
      }

      const booked = duelIds(graph);
      assert.deepEqual(duelIds(expedition(seed, stage).graph), booked, 'same seed gives same duel rooms');
      for (const id of booked) {
        const node = graph.nodes[id];
        assert.equal(node.kind, 'combat');
        assert.equal(node.isCriticalPath, true);
        assert.equal(node.isStageExit, false);
        assert.notEqual(node.id, graph.startNodeId);
        assert.equal(node.mutator, 'none');
        assert.ok(node.doorReward, 'duel room keeps its door reward');
        const layout = generateFreshStageNodeLayout(world, graph, node, 'south');
        assert.equal(layout.lightKind, 'clara');
        assert.equal(layout.lampPanel, undefined);
      }
    }
  }
});

test('2) Stage 3 spawns one Anudado x2.8 and stage 5 spawns Anudado x2.0 + Mudo x1.6 with matching radio cues and one wave', () => {
  // Stage 3: solo Anudado
  {
    const { world, graph } = expedition('DUEL-CAST-3', 3);
    const cues: string[] = [];
    world.bus.on('act1RoomCue', ({ cue }) => {
      if (cue === 'act1_duel_entry' || cue === 'act1_duel_pair_entry') cues.push(cue);
    });
    const [id] = duelIds(graph);
    assert.ok(id);
    enterStageNode(world, id, 'south');
    assert.equal(world.enemies.length, 1);
    assert.equal(world.encounter.totalWaves, 1);
    assert.equal(world.encounter.wavesSpawned, 1);
    assert.deepEqual(cues, ['act1_duel_entry']);

    const plain = createEnemy(1, 'aegis_lancer', { x: 0, y: 0 }, 3, new SeededRng('plain-3'), {
      noHpBloat: true,
      playerCount: 1,
      actOrder: graph.actOrder,
      stageIndex: 3,
      roomStepFromEntry: graph.nodes[id].distanceFromStart,
    });
    const [anu] = world.enemies;
    assert.equal(anu.archetype, 'aegis_lancer');
    assert.equal(anu.mareaRank, 'anudado');
    assert.equal(anu.maxHp, Math.round(plain.maxHp * DUEL_RULES.anudadoHpMultSolo));
    assert.equal(anu.hp, anu.maxHp);
    assert.equal(anu.duel?.phase, 'waiting');
    assert.equal(anu.duel?.hadPartner, false);
  }

  // Stage 5: pair (Anudado x2.0 + Mudo x1.6)
  {
    const { world, graph } = expedition('DUEL-CAST-5', 5);
    const cues: string[] = [];
    world.bus.on('act1RoomCue', ({ cue }) => {
      if (cue === 'act1_duel_entry' || cue === 'act1_duel_pair_entry') cues.push(cue);
    });
    const [id] = duelIds(graph);
    assert.ok(id);
    enterStageNode(world, id, 'south');
    assert.equal(world.enemies.length, 2);
    assert.equal(world.encounter.totalWaves, 1);
    assert.equal(world.encounter.wavesSpawned, 1);
    assert.deepEqual(cues, ['act1_duel_pair_entry']);

    const opts = {
      noHpBloat: true,
      playerCount: 1,
      actOrder: graph.actOrder,
      stageIndex: 5 as const,
      roomStepFromEntry: graph.nodes[id].distanceFromStart,
    };
    const plainAnu = createEnemy(1, 'aegis_lancer', { x: 0, y: 0 }, 5, new SeededRng('plain-5a'), opts);
    const plainMudo = createEnemy(2, 'phase_stalker', { x: 0, y: 0 }, 5, new SeededRng('plain-5m'), opts);

    const [anu, mudo] = world.enemies;
    assert.equal(anu.archetype, 'aegis_lancer');
    assert.equal(anu.mareaRank, 'anudado');
    assert.equal(anu.maxHp, Math.round(plainAnu.maxHp * DUEL_RULES.anudadoHpMultPair));
    assert.equal(anu.duel?.hadPartner, true);

    assert.equal(mudo.archetype, 'phase_stalker');
    assert.equal(mudo.mareaRank, 'mudo');
    assert.equal(mudo.maxHp, Math.round(plainMudo.maxHp * DUEL_RULES.mudoHpMult));
    assert.equal(mudo.duel?.hadPartner, true);
  }
});

test('3) Waiting holds duelists still at 400 px for 5 s, and starts on proximity after 1 s, damage, shield hit, or 9 s', () => {
  // Stay still at 400 px for 5 s, then trigger at 9 s timeout
  {
    const { world } = openDuelRoom('DUEL-WAIT-TIME', 5);
    const [anu, mudo] = world.enemies;
    anu.x = 800; anu.y = 600;
    mudo.x = 940; mudo.y = 600;
    world.player.x = 400; world.player.y = 600;
    const startPos = world.enemies.map((e) => ({ x: e.x, y: e.y }));
    let attacks = 0;
    world.bus.on('enemyAttack', () => { attacks += 1; });

    for (let i = 0; i < 60 * 5; i++) tick(world);
    assert.equal(isDuelWaiting(world), true);
    assert.equal(attacks, 0);
    world.enemies.forEach((e, idx) => {
      assert.ok(Math.hypot(e.x - startPos[idx].x, e.y - startPos[idx].y) <= 2, 'moved less than 2 px');
    });

    for (let i = 0; i < 60 * 4; i++) tick(world);
    assert.equal(isDuelWaiting(world), false, 'timeout at 9 s starts the duel');
    assert.ok(world.enemies.every((e) => e.duel?.phase === 'fighting'));
  }

  // Case A: hero at 230 px starts after 1 s grace
  {
    const { world } = openDuelRoom('DUEL-WAIT-DIST', 5);
    const [anu, mudo] = world.enemies;
    anu.x = 800; anu.y = 600;
    mudo.x = 940; mudo.y = 600;
    world.player.x = 570; world.player.y = 600; // 230 px from Anudado
    for (let i = 0; i < 30; i++) tick(world); // 0.5 s
    assert.equal(isDuelWaiting(world), true, 'still waiting during 1 s grace');
    for (let i = 0; i < 30; i++) tick(world); // 1.0 s
    assert.equal(isDuelWaiting(world), false);
    assert.ok(world.enemies.every((e) => e.duel?.phase === 'fighting'));
  }

  // Case B: health lost
  {
    const { world } = openDuelRoom('DUEL-WAIT-HP', 5);
    world.player.x = 100; world.player.y = 100;
    world.enemies[1].hp -= 10;
    tick(world);
    assert.equal(isDuelWaiting(world), false);
    assert.ok(world.enemies.every((e) => e.duel?.phase === 'fighting'));
  }

  // Case C: frontal player shot blocked by shield
  {
    const { world } = openDuelRoom('DUEL-WAIT-SHIELD', 5);
    const [anu] = world.enemies;
    anu.x = 800; anu.y = 600;
    world.player.x = 200; world.player.y = 600;
    tick(world);
    assert.equal(isDuelWaiting(world), true);
    assert.equal(checkNewArchetypeOrAffixShieldBlock(world, anu, frontalShotAt(anu)), true);
    assert.equal(anu.duel?.provoked, true);
    tick(world);
    assert.equal(isDuelWaiting(world), false);
    assert.ok(world.enemies.every((e) => e.duel?.phase === 'fighting'));
  }
});

test('4) Shield drop triggers at 50% HP or partner death, removes frontal block & visual shield, and waits for windup to end', () => {
  // 50% HP drop, speed x1.25 once, frontal block & visual shield removed, 0.7 s pause
  {
    const { world } = openDuelRoom('DUEL-DROP-HP', 3);
    const [anu] = world.enemies;
    anu.x = 800; anu.y = 600;
    world.player.x = 500; world.player.y = 600;
    anu.duel!.phase = 'fighting';
    anu.attackCooldown = 5;
    tick(world);

    const speedBefore = anu.baseSpeed;
    assert.equal(checkNewArchetypeOrAffixShieldBlock(world, anu, frontalShotAt(anu)), true);
    assert.equal(
      collectEnemyEncounterVisualState(world).directionalShields.some((s) => s.enemyId === anu.id),
      true,
    );

    anu.hp = Math.floor(anu.maxHp * 0.5);
    tick(world);
    assert.equal(anu.duel?.phase, 'dropping');
    assert.equal(anu.shieldDropped, true);
    assert.equal(world.room.droppedShield?.ownerId, anu.id);
    assert.ok(Math.abs(anu.baseSpeed - speedBefore * DUEL_RULES.droppedSpeedMult) < 1e-6);
    assert.equal(checkNewArchetypeOrAffixShieldBlock(world, anu, frontalShotAt(anu)), false);
    assert.equal(
      collectEnemyEncounterVisualState(world).directionalShields.some((s) => s.enemyId === anu.id),
      false,
    );

    for (let i = 0; i < 40; i++) tick(world); // ~0.667 s
    assert.equal(anu.duel?.phase, 'dropping');
    for (let i = 0; i < 4; i++) tick(world); // passes 0.7 s
    assert.equal(anu.duel?.phase, 'fighting');
    assert.ok(Math.abs(anu.baseSpeed - speedBefore * DUEL_RULES.droppedSpeedMult) < 1e-6, 'speed multiplied only once');
  }

  // Does not drop during windup until it finishes
  {
    const { world } = openDuelRoom('DUEL-DROP-WINDUP', 3);
    const [anu] = world.enemies;
    anu.x = 800; anu.y = 600;
    world.player.x = 500; world.player.y = 600;
    anu.duel!.phase = 'fighting';
    anu.attackState = 'windup';
    anu.attackTimer = 0.5;
    anu.telegraphDuration = 0.78;
    anu.telegraphAngle = Math.PI;
    anu.hp = Math.floor(anu.maxHp * 0.4);
    tick(world);
    assert.equal(anu.shieldDropped, undefined, 'no drop during windup');
    assert.equal(world.room.droppedShield, undefined);

    for (let i = 0; i < 120 && !anu.shieldDropped; i++) tick(world);
    assert.equal(anu.shieldDropped, true, 'drops once charge finishes into recovery');
    const dropped = world.room.droppedShield as { ownerId: number } | undefined;
    assert.equal(dropped?.ownerId, anu.id);
  }

  // Pair: partner death makes Anudado drop at full health
  {
    const { world } = openDuelRoom('DUEL-DROP-PARTNER', 5);
    const [anu, mudo] = world.enemies;
    anu.x = 730; anu.y = 600;
    mudo.x = 870; mudo.y = 600;
    world.player.x = 400; world.player.y = 600;
    anu.duel!.phase = 'fighting';
    mudo.duel!.phase = 'fighting';
    anu.attackCooldown = 5;
    mudo.attackCooldown = 5;
    finalizeEnemyDeath(world, mudo, 9999, 1, 0);
    tick(world);
    assert.equal(anu.hp, anu.maxHp);
    assert.equal(anu.shieldDropped, true);
    assert.equal(anu.duel?.phase, 'dropping');
  }
});

test('5) Shieldless Anudado chains two charges (full 0.78 s windup, no third), broken by parry, wall slam, or intact shield', () => {
  const setupCharge = (seed: string, dropped: boolean): { world: World; anu: EnemyEntity } => {
    const { world } = openDuelRoom(seed, 3);
    const [anu] = world.enemies;
    anu.x = 700; anu.y = 600;
    world.player.x = 950; world.player.y = 600; // 250 px away, clear room
    anu.duel!.phase = 'fighting';
    anu.attackCooldown = 0;
    world.roomElapsedTime = 2;
    if (dropped) {
      anu.shieldDropped = true;
      anu.baseSpeed *= DUEL_RULES.droppedSpeedMult;
    }
    return { world, anu };
  };

  // Shieldless clean charge -> second windup within 0.4 s, lasts 0.78 s, no third
  {
    const { world, anu } = setupCharge('DUEL-CHAIN-OK', true);
    // Move hero off the charge line after first windup starts so charge hits nothing
    let firstActiveEndSec = -1;
    let secondWindupStartSec = -1;
    let secondWindupEndSec = -1;
    let chargesStarted = 0;
    let elapsed = 0;
    let prevState = anu.attackState;
    for (let i = 0; i < 60 * 5; i++) {
      // Keep hero 250 px north of Anudado while idle/recovery so second charge is in range, never collides
      world.player.x = anu.x;
      world.player.y = Math.max(120, anu.y - 250);
      tick(world);
      elapsed += DT;
      if (prevState !== 'active' && anu.attackState === 'active') {
        chargesStarted += 1;
        if (chargesStarted === 2) secondWindupEndSec = elapsed;
        // Move hero out of the path during charge so no contact/parry occurs
        world.player.x = anu.x + 250;
        world.player.y = anu.y;
      }
      if (prevState === 'active' && anu.attackState !== 'active' && chargesStarted === 1) {
        firstActiveEndSec = elapsed;
      }
      if (chargesStarted === 1 && firstActiveEndSec > 0 && secondWindupStartSec < 0 && anu.attackState === 'windup') {
        secondWindupStartSec = elapsed;
      }
      prevState = anu.attackState;
      if (chargesStarted === 2 && anu.attackState === 'idle') break;
    }
    assert.equal(chargesStarted, 2, 'chained exactly two charges');
    assert.ok(secondWindupStartSec - firstActiveEndSec <= 0.4, `second windup within 0.4 s (${(secondWindupStartSec - firstActiveEndSec).toFixed(3)})`);
    assert.ok(
      Math.abs(secondWindupEndSec - secondWindupStartSec - 0.78) < 0.05,
      `second windup lasts 0.78 s (${(secondWindupEndSec - secondWindupStartSec).toFixed(3)})`,
    );
    // After second charge finishes, normal cooldown (>= 1.5 s) means no third charge within 1.0 s
    let thirdWindup = false;
    for (let i = 0; i < 60; i++) {
      world.player.x = anu.x;
      world.player.y = Math.max(120, anu.y - 250);
      tick(world);
      if (anu.attackState === 'windup') thirdWindup = true;
    }
    assert.equal(thirdWindup, false, 'no third chained charge');
  }

  // Parry breaks the chain (stunTimer > 0 at end of charge)
  {
    const { world, anu } = setupCharge('DUEL-CHAIN-PARRY', true);
    anu.attackState = 'active';
    anu.attackTimer = 0.2;
    anu.duel!.wasActive = true;
    anu.attackState = 'recovery';
    anu.attackTimer = 0.7;
    anu.stunTimer = 0.75;
    updateDuelSystem(world, DT);
    assert.equal(anu.duel!.chainNext, false);
    assert.equal(anu.duel!.chained, false);
    assert.equal(anu.attackTimer, 0.7, 'parry recovery not shortened');
  }

  // Wall slam breaks the chain (attackTimer 0.55)
  {
    const { world, anu } = setupCharge('DUEL-CHAIN-WALL', true);
    anu.duel!.wasActive = true;
    anu.attackState = 'recovery';
    anu.attackTimer = 0.55;
    updateDuelSystem(world, DT);
    assert.equal(anu.duel!.chainNext, false);
    assert.equal(anu.duel!.chained, false);
    assert.equal(anu.attackTimer, 0.55, 'wall slam recovery not shortened');
  }

  // With intact shield, no chain
  {
    const { world, anu } = setupCharge('DUEL-NO-CHAIN-SHIELD', false);
    anu.duel!.wasActive = true;
    anu.attackState = 'recovery';
    anu.attackTimer = 0.52;
    updateDuelSystem(world, DT);
    assert.equal(anu.duel!.chainNext, false);
    assert.equal(anu.duel!.chained, false);
    assert.equal(anu.attackTimer, 0.52);
  }
});

test('6) In a pair simulated for 30 s with the hero 200 px away, both never attack at once and each attacks at least twice', () => {
  const { world } = openDuelRoom('DUEL-TURNS', 5);
  const [anu, mudo] = world.enemies;
  anu.x = 730; anu.y = 600;
  mudo.x = 870; mudo.y = 600;
  anu.duel!.phase = 'fighting';
  mudo.duel!.phase = 'fighting';
  anu.attackCooldown = DUEL_RULES.firstCooldownSec;
  mudo.attackCooldown = DUEL_RULES.firstCooldownSec;
  world.roomElapsedTime = 2;

  const attacksById = new Map<number, number>([[anu.id, 0], [mudo.id, 0]]);
  world.bus.on('enemyAttack', ({ enemyId }) => {
    attacksById.set(enemyId, (attacksById.get(enemyId) ?? 0) + 1);
  });

  for (let i = 0; i < 60 * 30; i++) {
    // Keep hero ~200 px from midpoint and well inside the open arena
    const midX = (anu.x + mudo.x) * 0.5;
    const midY = (anu.y + mudo.y) * 0.5;
    world.player.x = Math.max(200, Math.min(1400, midX));
    world.player.y = midY > 600 ? midY - 200 : midY + 200;
    world.player.hp = world.player.maxHp;
    tick(world);
    assert.equal(isBusy(anu) && isBusy(mudo), false, `both busy at frame ${i}`);
  }

  assert.ok((attacksById.get(anu.id) ?? 0) >= 2, `Anudado attacked ${attacksById.get(anu.id)} times`);
  assert.ok((attacksById.get(mudo.id) ?? 0) >= 2, `Mudo attacked ${attacksById.get(mudo.id)} times`);
});

test('7) Ally and pet ignore a waiting duelist and engage once fighting starts', () => {
  const { world } = openDuelRoom('DUEL-HELPERS', 3);
  const [anu] = world.enemies;
  anu.x = 800; anu.y = 600;
  world.player.x = 400; world.player.y = 600;

  const runHelpers = (): { ally: boolean; pet: boolean } => {
    const teo = createSquadAllyEntity('teo', anu.x - 40, anu.y);
    teo.actionCooldown = 0;
    world.runtime.squadAlly = {
      assignedAllyId: 'teo',
      activeAlly: teo,
      wound: createSquadAllyWound(),
      pendingCharges: [],
      decision: 'pending',
      decisionPromptPending: false,
      sacrificeDamageBonusPct: 0,
      preserveCooldownMult: 1,
    };
    world.syncStagePet(2);
    assert.ok(world.pet);
    Object.assign(world.pet, { kind: 'hound', x: anu.x + 10, y: anu.y, actionCooldown: 0 });
    const hp = anu.hp;
    updateSquadAllySystem(world, DT);
    updatePetSystem(world, DT);
    const out = { ally: world.runtime.squadAlly.pendingCharges.length > 0, pet: anu.hp < hp };
    world.runtime.squadAlly = null;
    world.pet = null;
    return out;
  };

  assert.equal(anu.duel?.phase, 'waiting');
  assert.deepEqual(runHelpers(), { ally: false, pet: false });

  anu.duel!.phase = 'fighting';
  assert.deepEqual(runHelpers(), { ally: true, pet: true });
});

test('8) Saves resume waiting with clock 0, dropping as fighting with shield, sanitize broken data, and leave old saves untouched', () => {
  const { world } = openDuelRoom('DUEL-SAVE', 3);
  const [anu] = world.enemies;
  anu.duel!.clock = 4.2;
  anu.duel!.provoked = true;
  const capturedWait = captureRunSuspendSave(world, createRunSessionState(), 'room_entry', 1000);
  assert.ok(capturedWait);
  type Save = typeof capturedWait;

  const resume = (base: Save, edit: (s: Save) => void): World => {
    const copy = JSON.parse(JSON.stringify(base)) as Save;
    edit(copy);
    const resumed = new World(new EventBus<GameEvents>(), 'DUEL-SAVE');
    applyRunSuspendSave(resumed, copy);
    return resumed;
  };

  const resumedWait = resume(capturedWait, () => undefined);
  assert.equal(resumedWait.enemies[0].duel?.phase, 'waiting');
  assert.equal(resumedWait.enemies[0].duel?.clock, 0);
  assert.equal(resumedWait.enemies[0].duel?.provoked, false);

  // Dropping resumes as fighting with shieldDropped and floor shield kept
  anu.duel!.phase = 'fighting';
  anu.hp = Math.floor(anu.maxHp * 0.4);
  tick(world);
  assert.equal(anu.duel?.phase, 'dropping');
  assert.ok(world.room.droppedShield);
  const capturedDrop = captureRunSuspendSave(world, createRunSessionState(), 'room_entry', 2000);
  assert.ok(capturedDrop);
  const resumedDrop = resume(capturedDrop, () => undefined);
  assert.equal(resumedDrop.enemies[0].duel?.phase, 'fighting');
  assert.equal(resumedDrop.enemies[0].shieldDropped, true);
  assert.equal(resumedDrop.room.droppedShield?.ownerId, anu.id);

  // Broken duel and droppedShield are cleaned
  const cleaned = resume(capturedDrop, (s) => {
    (s.world.enemies[0] as unknown as Record<string, unknown>).duel = 'roto';
    (s.world.room as unknown as Record<string, unknown>).droppedShield = { x: Number.NaN, y: 1, angle: 0, ownerId: 1.5 };
  });
  assert.equal(cleaned.enemies[0].duel?.phase, 'waiting');
  assert.equal(cleaned.enemies[0].duel?.clock, 0);
  assert.equal(cleaned.room.droppedShield, undefined);

  // Old save without duel fields or encounterKind has none added
  const old = resume(capturedWait, (s) => {
    delete (s.world.enemies[0] as Partial<EnemyEntity>).duel;
    delete (s.world.enemies[0] as Partial<EnemyEntity>).shieldDropped;
    delete s.world.room.droppedShield;
    for (const n of Object.values(s.world.runtime.stageGraph?.nodes ?? {})) delete n.encounterKind;
  });
  assert.equal(isDuelRoom(old), false);
  assert.equal('duel' in old.enemies[0], false);
  assert.equal('shieldDropped' in old.enemies[0], false);
  assert.equal('droppedShield' in old.room, false);
});

test('9) Leaving uncleared respawns whole without floor shield; a cleared room keeps the shield and Y-sort entry 79981', () => {
  const { world, graph, nodeId } = openDuelRoom('DUEL-ROOMS', 3);
  const [anu] = world.enemies;
  anu.duel!.phase = 'fighting';
  anu.hp = Math.floor(anu.maxHp * 0.4);
  tick(world);
  assert.ok(world.room.droppedShield, 'shield dropped before leaving');

  // Leave uncleared and come back -> respawns whole, no shield on floor
  saveCurrentStageRoomState(world);
  enterStageNode(world, graph.startNodeId, 'south');
  enterStageNode(world, nodeId, 'south');
  assert.equal(world.room.droppedShield, undefined);
  assert.equal(world.enemies.length, 1);
  assert.equal(world.enemies[0].hp, world.enemies[0].maxHp);
  assert.equal(world.enemies[0].duel?.phase, 'waiting');

  // Now drop shield, kill enemy, clear room, leave and return -> shield stays and Y-sort has 79981
  const [freshAnu] = world.enemies;
  freshAnu.duel!.phase = 'fighting';
  freshAnu.hp = Math.floor(freshAnu.maxHp * 0.4);
  tick(world);
  const shieldAfterDrop = world.room.droppedShield as { ownerId: number } | undefined;
  const shieldOwner = shieldAfterDrop?.ownerId;
  assert.equal(shieldOwner, freshAnu.id);

  finalizeEnemyDeath(world, freshAnu, 9999, 1, 0);
  world.runtime.risingCorpses = [];
  for (let i = 0; i < 120 && !world.room.exitGate.unlocked; i++) {
    tick(world);
    updateProgressionSystem(world, DT);
  }
  onStageRoomCleared(world);
  enterStageNode(world, graph.startNodeId, 'south');
  enterStageNode(world, nodeId, 'south');

  assert.equal(world.enemies.length, 0);
  assert.equal(world.room.droppedShield?.ownerId, shieldOwner);
  const ySort = buildRoomYSortQueue(world, BIOME_PALETTES[0], AESTHETIC_THEMES.plano, 1, 0);
  assert.equal(ySort.queue.some((q) => q.stableId === 79981), true);
});

test('10) Co-op clears duel state in one tick, and a Rift-risen Anudado inherits shieldDropped without duel state', () => {
  // Co-op host clears duel, shieldDropped, and droppedShield
  {
    const { world } = openDuelRoom('DUEL-COOP', 3);
    const [anu] = world.enemies;
    anu.duel!.phase = 'fighting';
    anu.hp = Math.floor(anu.maxHp * 0.4);
    tick(world);
    assert.ok(anu.duel && anu.shieldDropped && world.room.droppedShield);

    world.netRole = 'client';
    updateDuelSystem(world, DT);
    assert.equal(anu.duel, undefined);
    assert.equal(anu.shieldDropped, undefined);
    assert.equal(world.room.droppedShield, undefined);
  }

  // Rift heir inherits shieldDropped and has no duel
  {
    const { world } = openDuelRoom('DUEL-RIFT', 3);
    const [anu] = world.enemies;
    anu.duel!.phase = 'fighting';
    anu.hp = Math.floor(anu.maxHp * 0.4);
    tick(world);
    const ownerId = world.room.droppedShield!.ownerId;

    world.enemies = [];
    const risen = createEnemy(world.allocId(), 'aegis_lancer', { x: 800, y: 600 }, 3, new SeededRng('risen'), {
      noHpBloat: true,
    });
    risen.faction = 'levantado';
    risen.risenFromCorpseId = ownerId;
    world.enemies.push(risen);

    updateDuelSystem(world, DT);
    assert.equal(risen.shieldDropped, true);
    assert.equal(risen.duel, undefined);
  }
});

test('11) Duel edge cases: one-shot partner wakes survivor, waiting is touch-harmless during grace, VolatileHusk guards dropped shield & surrendered foes, voice line is client-lane independent', () => {
  // A1: one-shot killing Mudo while waiting wakes Anudado immediately (no 9s wait) and drops his shield
  {
    const { world } = openDuelRoom('DUEL-ONESHOT-M', 5);
    const [anu, mudo] = world.enemies;
    world.player.x = 100;
    world.player.y = 100;
    assert.equal(anu.duel?.phase, 'waiting');
    assert.equal(mudo.duel?.phase, 'waiting');

    finalizeEnemyDeath(world, mudo, 99999, 1, 0);
    tick(world);
    assert.equal(anu.duel?.phase, 'dropping', 'Anudado wakes immediately and drops shield when partner is one-shot');
    assert.equal(anu.shieldDropped, true);
  }

  // A2: one-shot killing Anudado while waiting wakes Mudo immediately
  {
    const { world } = openDuelRoom('DUEL-ONESHOT-A', 5);
    const [anu, mudo] = world.enemies;
    world.player.x = 100;
    world.player.y = 100;
    finalizeEnemyDeath(world, anu, 99999, 1, 0);
    tick(world);
    assert.equal(mudo.duel?.phase, 'fighting', 'Mudo wakes immediately when Anudado is one-shot');
  }

  // B: waiting duelist is touch-harmless during startGraceSec
  {
    const { world } = openDuelRoom('DUEL-TOUCH-GRACE', 3);
    const [anu] = world.enemies;
    world.player.hp = 10;
    world.player.maxHp = 10;
    world.player.invulnTimer = 0;
    world.player.x = anu.x;
    world.player.y = anu.y;
    anu.duel!.clock = 0.2;
    assert.equal(anu.duel?.phase, 'waiting');
    updateCollisionSystem(world, DT);
    assert.equal(world.player.hp, 10, 'waiting duelist must not deal contact damage during startGraceSec');
  }

  // C: VolatileHusk blast does not re-break a dropped shield or hurt surrendered allies
  {
    const { world } = openDuelRoom('DUEL-HUSK-GUARD', 3);
    const [anu] = world.enemies;
    anu.shieldDropped = true;
    anu.shield = 0;
    const surrendered = createEnemy(world.allocId(), 'feinter', { x: anu.x + 30, y: anu.y }, 3, new SeededRng('sur'), { noHpBloat: true });
    surrendered.mareaRank = 'orillero';
    surrendered.mareaMorale = { phase: 'surrendered', hesitationTimer: 0 };
    const husk = createEnemy(world.allocId(), 'volatile_husk', { x: anu.x + 15, y: anu.y }, 3, new SeededRng('husk'), { noHpBloat: true });
    world.enemies.push(surrendered, husk);

    let shieldBrokenEvents = 0;
    world.bus.on('shieldBroken', () => { shieldBrokenEvents += 1; });
    world.floatingTexts.clear();
    const surHp = surrendered.hp;

    detonateVolatileHuskBlast(world, husk);
    assert.equal(shieldBrokenEvents, 0, 'shieldDropped Anudado must not emit shieldBroken again');
    assert.equal(surrendered.hp, surHp, 'surrendered ally must not take VolatileHusk blast damage');
    let brokeText = false;
    world.floatingTexts.forEachActive((ft) => { if (ft.text.includes('ESCUDO')) brokeText = true; });
    assert.equal(brokeText, false, 'shieldDropped Anudado must not spawn shield-break callout');
  }

  // D: duel shield-drop voice line emits deterministically even when client text owner is claimed
  resetScreenClarityForTest();
  try {
    const { world } = openDuelRoom('DUEL-VOICE-DET', 3);
    const [anu] = world.enemies;
    anu.duel!.phase = 'fighting';
    anu.hp = Math.floor(anu.maxHp * 0.4);
    world.floatingTexts.clear();
    claimScreenText('radio', true);
    tick(world);
    const voices: string[] = [];
    world.floatingTexts.forEachActive((ft) => { if (ft.category === 'voice') voices.push(ft.text); });
    assert.deepEqual(voices, [DUEL_LINES.drop]);
  } finally {
    resetScreenClarityForTest();
  }
});
