import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { RELIC_CATALOG } from '../data/relics';
import { createEnemy } from '../entities/Enemy';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { beginRelicTick, grantRelic } from '../systems/RelicSystem';
import { computeClassSkillModifiers } from './rpg/rpgClasses';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import { generateRoomLayout } from './RoomGenerator';
import { pointInsideObstacles, rectsOverlap } from './room/roomGeometry';
import { RunStateMachine } from './RunStateMachine';
import type { GameEvents, SquadSeat } from './types';
import { World } from './World';
import { castDoorVote, createDoorVoteState, placeRouteDoorsForRoom } from './world/runDoors';
import { generateActRouteGraph } from './world/runMap';
import { openNarrativeLandmarkModal } from './world/worldEvents';
import { findSafeArenaPosition } from './world/worldGeometry';

function makeCleanWorld(seed = 'FIX_COMBAT_01', room = 1): World {
  resetRpgProfileCacheForTest();
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, seed);
  world.resetRun(seed, false, room);
  world.enemies = [];
  world.encounter.totalWaves = 1;
  world.encounter.wavesSpawned = 1;
  world.encounter.pendingWaveTelegraphs = [];
  world.room.obstacles = [];
  world.player.x = world.room.width * 0.5;
  world.player.y = world.room.height * 0.5;
  world.player.prevX = world.player.x;
  world.player.prevY = world.player.y;
  return world;
}

test('Burn relics (onHitBurnDps) never resurrect enemies at 1 HP — normal, shielded, elite & boss die and unlock room', () => {
  const burnRelics = RELIC_CATALOG.filter((r) => (r.effect?.onHitBurnDps ?? 0) > 0);
  assert.ok(burnRelics.length >= 10, `Expected at least 10 burn relics, found ${burnRelics.length}`);

  for (const def of burnRelics) {
    // 1. Direct lethal hit on normal enemy must kill it cleanly instead of clamping HP to 1
    const world = makeCleanWorld(`BURN_${def.id}`);
    grantRelic(world, world.player, def.id);

    const normal = createEnemy(world.allocId(), 'feinter', { x: 640, y: 360 }, 1, world.rng);
    normal.hp = 30;
    normal.maxHp = 60;
    normal.shield = 0;
    normal.maxShield = 0;
    world.enemies.push(normal);

    beginRelicTick(world);
    const res = world.damageEnemy(normal, 45, 0, 0, false);
    assert.equal(res.killed, true, `${def.id} must allow lethal damage to kill normal enemy`);
    assert.equal(normal.dying, true, `${def.id} must set dying=true`);
    assert.equal(normal.hp, 0, `${def.id} must leave hp=0 (not 1)`);
    assert.equal(world.livingEnemyCount(), 0);

    updateProgressionSystem(world, 1 / 60);
    assert.equal(world.room.exitGate.unlocked, true, `Room must unlock after killing enemy with ${def.id}`);

    // 2. Projectile hit against low-HP shielded & regenerative/vampiric elite must also kill cleanly
    const wProj = makeCleanWorld(`BURN_PROJ_${def.id}`);
    grantRelic(wProj, wProj.player, def.id);
    const elite = createEnemy(wProj.allocId(), 'bulwark', { x: 700, y: 360 }, 2, wProj.rng, {
      isElite: true,
      hasShield: true,
    });
    elite.rpgAffix = 'regenerative';
    elite.eliteRegenTimer = 10;
    elite.shield = 10;
    elite.maxShield = 10;
    elite.hp = 18;
    elite.maxHp = 80;
    wProj.enemies.push(elite);

    wProj.spawnProjectile({
      owner: 'player',
      kind: 'bolt',
      x: 680,
      y: 360,
      vx: 900,
      vy: 0,
      radius: 6,
      damage: 45,
      maxLife: 1.0,
      pierceLeft: 0,
      color: '#38bdf8',
    });

    beginRelicTick(wProj);
    updateCollisionSystem(wProj, 1 / 60);
    assert.equal(elite.dying, true, `${def.id} projectile kill must set dying=true on shielded elite`);
    assert.equal(elite.hp, 0);

    // Tick AI system until dissolve completes: must not regenerate back to life
    const input = new InputManager();
    for (let t = 0; t < 40; t++) {
      updateEnemyAISystem(wProj, input.pointer, 1 / 60, false);
    }
    assert.equal(wProj.enemies.length, 0, `${def.id} dead enemy must dissolve completely`);
  }

  // 3. Boss finale hit with stacked burn relics dies cleanly without sticking at 1 HP
  const wBoss = makeCleanWorld('BURN_BOSS', 5);
  grantRelic(wBoss, wBoss.player, 'cinder_oil');
  grantRelic(wBoss, wBoss.player, 'solar_lance');
  grantRelic(wBoss, wBoss.player, 'pact_ash_oath');
  const boss = createEnemy(wBoss.allocId(), 'boss', { x: 700, y: 420 }, 5, wBoss.rng);
  boss.bossPhase = 3;
  boss.phaseTransitionTimer = 0;
  boss.shield = 0;
  boss.hp = 40;
  boss.maxHp = 800;
  wBoss.enemies.push(boss);

  const bossRes = wBoss.damageEnemy(boss, 150, 0, 0, true);
  assert.equal(bossRes.killed, true);
  assert.equal(boss.dying, true);
  assert.equal(boss.hp, 0);
  assert.equal(wBoss.route.bossesDefeated, 1);
});

test('Re-entrancy guard prevents double kills, ignores NaN damage, and cleans up zombie hp<=0 enemies', () => {
  const world = makeCleanWorld('REENTRANT_01', 5);
  grantRelic(world, world.player, 'volatile_corpse');

  // Set keystone_smart_storm so onClassSkillEnemyHit invokes recursive damageEnemy(enemy, 32) on 3rd hit
  world.player.classId = 'sigil_acolyte';
  const mods = computeClassSkillModifiers(world.rpgProfile);
  world.player.classSkillMods = {
    ...mods,
    flags: new Set([...mods.flags, 'keystone_smart_storm']),
  };
  world.player.classReactionCdTimer = 0;
  world.player.classProcCounter = 2;

  let killedEvents = 0;
  world.bus.on('enemyKilled', () => {
    killedEvents += 1;
  });

  const boss = createEnemy(world.allocId(), 'boss', { x: 700, y: 400 }, 5, world.rng);
  boss.bossPhase = 3;
  boss.phaseTransitionTimer = 0;
  boss.shield = 0;
  boss.maxHp = 800;
  boss.hp = 20;
  world.enemies.push(boss);

  beginRelicTick(world);
  world.damageEnemy(boss, 50, 0, 0, true);
  assert.equal(boss.dying, true);
  assert.equal(boss.hp, 0);
  assert.equal(killedEvents, 1, 'Lethal hit with recursive skill proc must emit enemyKilled once');
  assert.equal(world.route.bossesDefeated, 1, 'bossesDefeated must increment only once');

  // NaN / non-positive raw damage is safely ignored
  const target = createEnemy(world.allocId(), 'feinter', { x: 600, y: 350 }, 1, world.rng);
  target.hp = 85;
  target.maxHp = 85;
  world.enemies.push(target);

  const nanRes = world.damageEnemy(target, Number.NaN, 0, 0, true);
  assert.equal(nanRes.killed, false);
  assert.equal(nanRes.finalDamage, 0);
  assert.equal(target.hp, 85);

  // Zombie safety net in updateEnemyAISystem finalizes any corrupted hp<=0 / NaN enemy
  const zombieZero = createEnemy(world.allocId(), 'feinter', { x: 520, y: 320 }, 1, world.rng);
  zombieZero.hp = 0;
  zombieZero.dying = false;
  const zombieNan = createEnemy(world.allocId(), 'swarmer', { x: 560, y: 320 }, 1, world.rng);
  zombieNan.hp = Number.NaN;
  zombieNan.dying = false;
  world.enemies.push(zombieZero, zombieNan);

  const input = new InputManager();
  updateEnemyAISystem(world, input.pointer, 1 / 60, false);
  assert.equal(zombieZero.dying, true);
  assert.equal(zombieZero.hp, 0);
  assert.equal(zombieNan.dying, true);
  assert.equal(zombieNan.hp, 0);
});

test('Bonus Sanctuary narrative ambush unlocks exit gate after defeating ambush enemies without soft-lock', () => {
  const world = makeCleanWorld('SANCTUARY_AMBUSH', 2);
  world.loadBonusRoom();
  assert.equal(world.room.isBonusRoom, true);
  assert.equal(world.room.exitGate.unlocked, true);

  world.room.narrativeLandmark = {
    eventId: 'cursed_merchant',
    x: world.player.x,
    y: world.player.y,
    radius: 28,
    used: false,
  };

  assert.equal(openNarrativeLandmarkModal(world), true);
  assert.equal(world.applyUpgradeById('merchant-rob'), true);
  assert.equal(world.room.exitGate.unlocked, false, 'Ambush must lock exit gate while enemies live');
  assert.equal(world.livingEnemyCount(), 2);

  const solids = [...world.room.wallBlocks, ...world.room.obstacles];
  for (const e of world.enemies) {
    assert.equal(
      pointInsideObstacles(e.x, e.y, e.radius * 0.5, solids),
      false,
      'Sanctuary ambush enemy must spawn outside wallBlocks and obstacles',
    );
    world.damageEnemy(e, e.maxHp + e.shield + 200, 0, 0, false);
    assert.equal(e.dying, true);
  }

  assert.equal(world.livingEnemyCount(), 0);
  updateProgressionSystem(world, 1 / 60);
  assert.equal(world.room.exitGate.unlocked, true, 'Exit gate must unlock after clearing sanctuary ambush');
});

test('Co-op unanimous HUD doorVote resolves and advances room cleanly on the next progression tick', () => {
  resetRpgProfileCacheForTest();
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'COOP_VOTE_FIX');
  const roster: SquadSeat[] = [
    { slot: 0, name: 'Host', appearance: world.appearance },
    { slot: 1, name: 'Ally', appearance: world.appearance },
  ];
  world.squadRoster = roster;
  world.netRole = 'host';
  world.resetRun('COOP_VOTE_FIX', false, 1);
  world.enemies = [];

  // Ensure room has >= 2 route doors
  if (!world.room.routeDoors || world.room.routeDoors.length < 2) {
    const graph = generateActRouteGraph(world.seed, 1);
    const start = graph.nodeMap[graph.startNodeId];
    const nextNodes = start.nextNodeIds.map((id) => graph.nodeMap[id]);
    world.room.routeDoors = placeRouteDoorsForRoom(world.room, nextNodes);
  }
  const routeDoors = world.room.routeDoors ?? [];
  assert.ok(routeDoors.length >= 2, 'Test room must provide at least 2 route doors');

  // Clear all combat waves to unlock the room
  for (let step = 0; step < 4 && !world.room.exitGate.unlocked; step++) {
    updateProgressionSystem(world, 0.95);
    world.enemies = [];
  }
  updateProgressionSystem(world, 1 / 60);
  assert.equal(world.room.exitGate.unlocked, true);

  // Simulate HUD door vote actions (voteRouteDoor / handleRemoteAction) without stepping on door
  const chosenDoor = routeDoors[1];
  const voteState = createDoorVoteState(
    routeDoors.map((d) => d.id),
    0,
  );
  world.doorVote = voteState;
  assert.equal(castDoorVote(voteState, 0, chosenDoor.id, [0, 1]).resolvedDoorId, null);
  const second = castDoorVote(voteState, 1, chosenDoor.id, [0, 1]);
  assert.equal(second.resolvedDoorId, chosenDoor.id);
  assert.equal(voteState.active, false);
  assert.equal(voteState.resolvedDoorId, chosenDoor.id);

  // Players stand safely in the middle of the arena, NOT touching any door
  for (const p of world.players) {
    p.x = world.room.width * 0.5;
    p.y = world.room.height * 0.5;
  }

  const outcome = updateProgressionSystem(world, 1 / 60);
  assert.equal(outcome.advanceDirectRoom || outcome.enterUpgradeDraft, true, 'Resolved vote must advance room');
  assert.equal(world.selectedRouteDoorId, chosenDoor.id);
  assert.equal(world.doorVote, null);
});

test('RunStateMachine preserves pause/resume round-trip for upgrade modals and boss_intro', () => {
  const bus = new EventBus<GameEvents>(3);
  const fsm = new RunStateMachine(bus, 'title');

  assert.equal(fsm.transition('paused'), false);
  assert.equal(fsm.transition('boss_intro'), true);
  assert.equal(fsm.transition('paused'), true);
  assert.equal(fsm.transition('boss_intro'), true);
  assert.equal(fsm.transition('playing'), true);
  assert.equal(fsm.transition('upgrade'), true);
  assert.equal(fsm.transition('paused'), true);
  assert.equal(fsm.transition('upgrade'), true);
  assert.equal(fsm.transition('playing'), true);
});

test('findSafeArenaPosition, blinker targets, and fallback route doors never trap inside wall cutouts/obstacles', () => {
  const shapes = ['octagonal', 'cross', 'l_wing'] as const;
  for (let i = 0; i < shapes.length; i++) {
    const shape = shapes[i];
    const layout = generateRoomLayout(`SHAPE_SAFE_${shape}`, i + 2, 'south', undefined, undefined, shape);
    const solids = [...layout.wallBlocks, ...layout.obstacles];
    for (const s of solids) {
      const pt = findSafeArenaPosition(layout, s.x + s.w * 0.5, s.y + s.h * 0.5, 20);
      assert.equal(
        pointInsideObstacles(pt.x, pt.y, 16, solids),
        false,
        `findSafeArenaPosition returned blocked point for shape ${shape}`,
      );
    }

    // Fallback route door test: force only north wall open with synthetic wallBlocks along east/west
    const restrictedLayout = structuredClone(layout);
    restrictedLayout.wallBlocks = [
      ...restrictedLayout.wallBlocks,
      { x: 0, y: 48, w: 68, h: restrictedLayout.height - 96 },
      { x: restrictedLayout.width - 68, y: 48, w: 68, h: restrictedLayout.height - 96 },
    ];
    const graph = generateActRouteGraph(`FALLBACK_${i}`, 1);
    const nextNodes = graph.nodes.filter((n) => n.kind !== 'start').slice(0, 2);
    const doors = placeRouteDoorsForRoom(restrictedLayout, nextNodes);
    assert.equal(doors.length, 2);
    for (let d = 0; d < doors.length; d++) {
      const box = { x: doors[d].x, y: doors[d].y, w: doors[d].width, h: doors[d].height };
      for (const wb of restrictedLayout.wallBlocks) {
        assert.equal(rectsOverlap(box, wb, 4), false, 'Fallback route door must not overlap wallBlocks');
      }
      if (d > 0) {
        const prev = { x: doors[0].x, y: doors[0].y, w: doors[0].width, h: doors[0].height };
        assert.equal(rectsOverlap(box, prev, 4), false, 'Fallback route doors must not overlap each other');
      }
    }
  }

  // Blinker telegraph inside corner-cut room stays outside solids
  const wBlink = makeCleanWorld('BLINK_SAFE', 2);
  const crossLayout = generateRoomLayout('BLINK_CROSS', 2, 'south', undefined, undefined, 'cross');
  wBlink.room = crossLayout;
  wBlink.player.x = crossLayout.playerSpawn.x;
  wBlink.player.y = crossLayout.playerSpawn.y;
  wBlink.roomElapsedTime = 5.0;
  const blinker = createEnemy(wBlink.allocId(), 'blinker', { x: crossLayout.width * 0.5, y: crossLayout.height * 0.5 }, 2, wBlink.rng);
  blinker.attackCooldown = 0;
  wBlink.enemies.push(blinker);

  const input = new InputManager();
  updateEnemyAISystem(wBlink, input.pointer, 1 / 60, false);
  const blinkSolids = [...wBlink.room.wallBlocks, ...wBlink.room.obstacles];
  assert.equal(
    pointInsideObstacles(blinker.blinkTargetX, blinker.blinkTargetY, blinker.radius, blinkSolids),
    false,
    'Blinker blinkTarget must never land inside solid walls/obstacles',
  );
});

test('Feinter triggers deterministic dt-based enrage/hunt mode to prevent stalling rooms', () => {
  const runFeinterSim = (seed: string) => {
    const w = makeCleanWorld(seed, 2);
    w.player.invulnTimer = 999;
    w.player.x = 320;
    w.player.y = 460;
    w.player.prevX = 320;
    w.player.prevY = 460;

    const feinter = createEnemy(w.allocId(), 'feinter', { x: 840, y: 460 }, 2, w.rng);
    w.enemies.push(feinter);

    const input = new InputManager();
    input.pointer.inside = true;

    let enrageTick = -1;
    let enemyBullets = 0;
    const startDist = Math.hypot(feinter.x - w.player.x, feinter.y - w.player.y);

    for (let t = 0; t < 1200; t++) {
      // Hover pointer right beside feinter to provoke maximum evasion attempts
      input.pointer.worldX = feinter.x - 24;
      input.pointer.worldY = feinter.y;
      w.roomElapsedTime += 1 / 60;
      updateEnemyAISystem(w, input.pointer, 1 / 60, false);

      if (enrageTick < 0 && feinter.feinterEnraged) {
        enrageTick = t;
      }
      if (feinter.feinterEnraged) {
        w.projectiles.forEachActive((p) => {
          if (p.owner === 'enemy') enemyBullets += 1;
        });
      }
    }

    const endDist = Math.hypot(feinter.x - w.player.x, feinter.y - w.player.y);
    return {
      enrageTick,
      enraged: Boolean(feinter.feinterEnraged),
      startDist,
      endDist,
      feinterX: Math.round(feinter.x),
      feinterY: Math.round(feinter.y),
      enemyBullets,
    };
  };

  const runA = runFeinterSim('FEINTER_ENRAGE_DET');
  const runB = runFeinterSim('FEINTER_ENRAGE_DET');

  assert.equal(runA.enraged, true, 'Solo feinter must enter enrage/hunt mode within 20s');
  assert.ok(runA.enrageTick > 0 && runA.enrageTick < 700, `Enrage triggered at tick ${runA.enrageTick}`);
  assert.deepEqual(runA, runB, 'Feinter enrage timing and motion must be 100% deterministic');
  assert.ok(
    runA.endDist < runA.startDist * 0.65,
    `Enraged feinter must close distance toward player (start=${runA.startDist.toFixed(1)}, end=${runA.endDist.toFixed(1)})`,
  );
  assert.ok(runA.enemyBullets > 0, 'Enraged feinter must maintain lethal ranged attacks');
});
