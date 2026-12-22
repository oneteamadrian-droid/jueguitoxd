import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_CONFIG } from './config';
import { EventBus } from '../engine/EventBus';
import { Camera } from '../engine/Camera';
import { InputManager } from '../engine/InputManager';
import { describeRoomProgress, generateRoomLayout, validateRoomConnectivity } from './RoomGenerator';
import type { GameEvents, ObstacleRect, RoomShape } from './types';
import { World } from './World';
import { ECONOMY_BALANCE, computeDeepForgeCost, computeSealedRelicCost } from '../data/balance';
import { FEEL } from '../data/feel';
import { RELIC_MAP } from '../data/relics';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { getRoomCornerLightAnchors } from '../renderer/layers/arenaPropsLayer';
import { computeOffscreenIndicators } from '../renderer/layers/offscreenIndicatorsLayer';
import { resolveRoomLightingMood } from '../renderer/layers/roomAtmosphere';

function pointInsideRect(x: number, y: number, r: ObstacleRect, pad = 0): boolean {
  return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
}

function createTestWorld(seed: string, roomNumber = 1): World {
  const bus = new EventBus<GameEvents>(4);
  const world = new World(bus, seed);
  world.resetRun(seed, false, roomNumber);
  return world;
}

test('100 seeds of large non-square rooms (L, T, Cross, Gallery, Boss) pass BFS connectivity with zero trapped spawns or objects', () => {
  const shapes: readonly RoomShape[] = ['l_wing', 't_hall', 'cross', 'gallery', 'cathedral'];
  const entryDirs = ['south', 'north', 'west', 'east'] as const;
  const seenMoods = new Set<string>();

  for (let i = 0; i < 100; i++) {
    const shape = shapes[i % shapes.length];
    const isBoss = shape === 'cathedral';
    const roomNum = isBoss ? 5 * ((i % 5) + 1) : 1 + (i % 4) + 5 * (i % 5);
    const seed = `NON_SQ_${i}_${shape.toUpperCase()}`;
    const entryDir = entryDirs[i % entryDirs.length];

    const layout = generateRoomLayout(seed, roomNum, entryDir, undefined, undefined, shape);

    assert.equal(layout.shape, shape, `Expected shape ${shape}, got ${layout.shape}`);
    assert.ok(layout.width >= 1360 && layout.width <= 1680, `Width out of large-room band: ${layout.width}`);
    assert.ok(layout.height >= 880 && layout.height <= 1040, `Height out of large-room band: ${layout.height}`);
    assert.ok(layout.wallBlocks.length > 0, `${shape} must carve solid wall cutout blocks`);
    assert.equal(validateRoomConnectivity(layout), true, `BFS connectivity failed for ${seed}`);

    seenMoods.add(resolveRoomLightingMood(layout));

    // Zero playerSpawn, enemySpawns, hazards, NPC, or weaponDrop inside any solid wallBlock or obstacle
    const allSolids = [...layout.wallBlocks, ...layout.obstacles];
    for (const s of allSolids) {
      assert.equal(
        pointInsideRect(layout.playerSpawn.x, layout.playerSpawn.y, s, 8),
        false,
        `playerSpawn trapped in solid block for ${seed}`,
      );
      for (const es of layout.enemySpawns) {
        assert.equal(
          pointInsideRect(es.x, es.y, s, 4),
          false,
          `enemySpawn trapped in solid block for ${seed}`,
        );
      }
      for (const hz of layout.hazardSpawns) {
        assert.equal(
          pointInsideRect(hz.x, hz.y, s, 2),
          false,
          `hazard trapped in solid block for ${seed}`,
        );
      }
      if (layout.npc) {
        assert.equal(
          pointInsideRect(layout.npc.x, layout.npc.y, s, 2),
          false,
          `NPC trapped in solid block for ${seed}`,
        );
      }
      if (layout.weaponDrop) {
        assert.equal(
          pointInsideRect(layout.weaponDrop.x, layout.weaponDrop.y, s, 2),
          false,
          `weaponDrop trapped in solid block for ${seed}`,
        );
      }
    }

    // Corner light anchors remain 4 deterministic points clear of non-square cutouts
    const anchors = getRoomCornerLightAnchors(layout);
    assert.equal(anchors.length, 4);
    for (const a of anchors) {
      for (const wb of layout.wallBlocks) {
        assert.equal(pointInsideRect(a.x, a.y, wb, 0), false, `Light anchor trapped in cutout for ${seed}`);
      }
    }
  }

  // Cohesive mood variety includes bright well-lit rooms, balanced rooms, and dramatic rooms
  assert.ok(seenMoods.has('bright_atrium'), 'Expected bright_atrium rooms across biomes');
  assert.ok(seenMoods.has('balanced'), 'Expected balanced rooms across biomes');
  assert.ok(seenMoods.has('dramatic'), 'Expected dramatic rooms for bosses/void');
});

test('Close dynamic camera zooms in, applies capped aim lookahead, clamps strictly to room bounds, and computes offscreen indicators', () => {
  const world = createTestWorld('CAM_TEST', 1);
  const vw = 1280;
  const vh = 720;
  const cam = new Camera();
  const targetZoom = cam.computeTargetZoom(vw, vh, false);
  assert.ok(targetZoom >= 1.28 && targetZoom <= 1.38, `Expected desktop zoom ~1.28-1.35x, got ${targetZoom}`);
  cam.setZoom(targetZoom);

  // Follow player + aim lookahead smoothly toward pointer
  const centerX = world.room.width * 0.5;
  const centerY = world.room.height * 0.5;
  cam.snapToClamped(centerX, centerY, world.room.width, world.room.height, vw, vh);
  for (let i = 0; i < 60; i++) {
    cam.updateFollow(
      centerX,
      centerY,
      500,
      -400,
      world.room.width,
      world.room.height,
      vw,
      vh,
      1 / 60,
    );
  }
  assert.ok(cam.x > centerX + 20, 'Camera should shift slightly toward aim direction (lookahead)');
  assert.ok(cam.x - centerX <= FEEL.camera.maxLookaheadPx + 2, 'Lookahead must stay cleanly capped');

  // Strict room boundary clamping at all 4 extreme room corners
  const corners = [
    { x: 60, y: 60 },
    { x: world.room.width - 60, y: 60 },
    { x: 60, y: world.room.height - 60 },
    { x: world.room.width - 60, y: world.room.height - 60 },
  ];
  for (const c of corners) {
    cam.snapToClamped(c.x, c.y, world.room.width, world.room.height, vw, vh);
    const bounds = cam.getVisibleWorldBounds(vw, vh);
    assert.ok(bounds.left >= -1, `Camera leaked left beyond room: ${bounds.left}`);
    assert.ok(bounds.top >= -1, `Camera leaked top beyond room: ${bounds.top}`);
    assert.ok(bounds.right <= world.room.width + 1, `Camera leaked right beyond room: ${bounds.right}`);
    assert.ok(bounds.bottom <= world.room.height + 1, `Camera leaked bottom beyond room: ${bounds.bottom}`);
  }

  // InputManager.updateWorldPointer accurately inverts camera zoom
  const input = new InputManager();
  input.pointer.screenX = vw * 0.5 + 132;
  input.pointer.screenY = vh * 0.5 - 66;
  cam.snapToClamped(centerX, centerY, world.room.width, world.room.height, vw, vh);
  input.updateWorldPointer(cam.x, cam.y, vw, vh, cam.zoom);
  assert.ok(Math.abs(input.pointer.worldX - (cam.x + 132 / cam.zoom)) < 0.01);
  assert.ok(Math.abs(input.pointer.worldY - (cam.y - 66 / cam.zoom)) < 0.01);

  // Offscreen indicators: ONLY offscreen enemies and unlocked offscreen exit appear
  cam.snapToClamped(260, 260, world.room.width, world.room.height, vw, vh);
  assert.ok(world.enemies.length >= 2);
  // Put enemy 0 ON-SCREEN right next to camera, enemy 1 OFF-SCREEN as telegraphing sniper
  world.enemies[0].x = cam.x + 20;
  world.enemies[0].y = cam.y + 10;
  world.enemies[0].dying = false;

  world.enemies[1].x = world.room.width - 80;
  world.enemies[1].y = world.room.height - 80;
  world.enemies[1].dying = false;
  world.enemies[1].archetype = 'sniper';
  world.enemies[1].attackState = 'windup';
  for (let i = 2; i < world.enemies.length; i++) {
    world.enemies[i].dying = true;
  }

  const indicatorsLocked = computeOffscreenIndicators(world, cam, vw, vh);
  assert.equal(indicatorsLocked.length, 1, 'Only offscreen living enemy should produce an indicator');
  assert.equal(indicatorsLocked[0].urgent, true, 'Offscreen telegraphing sniper must flag urgent pulse');
  assert.ok(indicatorsLocked[0].screenX >= 20 && indicatorsLocked[0].screenX <= vw - 20);
  assert.ok(indicatorsLocked[0].screenY >= 50 && indicatorsLocked[0].screenY <= vh - 50);

  // Unlock exit portal offscreen -> exit indicator appears
  world.enemies[1].dying = true;
  world.room.exitGate.unlocked = true;
  world.room.exitGate.x = world.room.width - 60;
  world.room.exitGate.y = world.room.height - 60;
  const indicatorsExit = computeOffscreenIndicators(world, cam, vw, vh);
  assert.equal(indicatorsExit.length, 1);
  assert.equal(indicatorsExit[0].kind, 'exit');
});

test('Long-run pacing: 5-room stages, no free Room 1 relic draft, calibrated Stage 1 gold (55-85 AU), and 3 real gold sinks', () => {
  // 1. 5-room stages (Rooms 1..4 progression + Room 5 Boss)
  assert.equal(ARENA_CONFIG.roomsPerStage, 5);
  assert.equal(describeRoomProgress(1).isBossRoom, false);
  assert.equal(describeRoomProgress(4).isLastRoomOfStage, false);
  assert.equal(describeRoomProgress(5).isLastRoomOfStage, true);
  assert.equal(describeRoomProgress(5).isBossRoom, true);
  assert.equal(describeRoomProgress(6).stageNumber, 2);
  assert.equal(describeRoomProgress(10).isBossRoom, true);
  assert.equal(describeRoomProgress(15).stageNumber, 3);
  assert.equal(describeRoomProgress(15).isBossRoom, true);

  // 2. Clearing Room 1 (all waves) unlocks exit gate WITHOUT queuing a free automatic relic draft
  const r1World = createTestWorld('NO_R1_DRAFT', 1);
  r1World.enemies = [];
  for (let step = 0; step < 4 && !r1World.room.exitGate.unlocked; step++) {
    updateProgressionSystem(r1World, 0.95);
    r1World.enemies = [];
  }
  updateProgressionSystem(r1World, 1 / 60);
  assert.equal(r1World.room.exitGate.unlocked, true);
  assert.equal(r1World.pendingRelicDraft, false, 'Room 1 must NOT trigger automatic free relic draft');

  // 3. Stage 1 Rooms 1-4 cumulative gold stays in calibrated band (~55-85 AU before Boss 1, down from ~146 AU)
  // 3a. Baseline without stacked bonus-gold mutators sits strictly inside [55, 85] AU
  {
    const baseW = createTestWorld('GOLD_BASE', 1);
    let baseGold = baseW.gold;
    assert.equal(baseGold, ECONOMY_BALANCE.startingGold);
    for (let roomNum = 1; roomNum <= 4; roomNum++) {
      if (roomNum > 1) baseW.loadNextCombatRoom();
      baseW.room.mutator = 'none';
      assert.equal(baseW.room.isBossRoom, false);
      for (const e of [...baseW.enemies]) {
        e.shield = 0;
        baseW.damageEnemy(e, e.maxHp + 500, 0, 0, false);
      }
      baseGold += baseW.pickups.filter((p) => p.kind === 'shard').reduce((s, p) => s + p.value, 0);
      baseW.pickups = [];
    }
    assert.ok(
      baseGold >= 55 && baseGold <= 85,
      `Baseline Stage 1 Rooms 1-4 gold expected in [55, 85] AU, got ${baseGold} AU`,
    );
  }

  // 3b. Across 10 natural seeds (including random mutators), average Stage 1 gold stays in [55, 85] AU (never ~146 AU)
  const seeds = ['GOLD_A1', 'GOLD_B2', 'GOLD_C3', 'RUN01', 'RUN02', 'RUN03', 'RUN04', 'RUN05', 'RUN06', 'RUN07'];
  let sumGold = 0;
  for (const seed of seeds) {
    const w = createTestWorld(seed, 1);
    let totalGold = w.gold;
    for (let roomNum = 1; roomNum <= 4; roomNum++) {
      if (roomNum > 1) w.loadNextCombatRoom();
      for (const e of [...w.enemies]) {
        e.shield = 0;
        w.damageEnemy(e, e.maxHp + 500, 0, 0, false);
      }
      totalGold += w.pickups.filter((p) => p.kind === 'shard').reduce((s, p) => s + p.value, 0);
      w.pickups = [];
    }
    assert.ok(totalGold >= 55 && totalGold <= 105, `Seed ${seed} Stage 1 gold out of safe bounds: ${totalGold}`);
    sumGold += totalGold;
  }
  const avgStage1Gold = sumGold / seeds.length;
  assert.ok(
    avgStage1Gold >= 55 && avgStage1Gold <= 85,
    `Average Stage 1 Rooms 1-4 gold expected in [55, 85] AU, got ${avgStage1Gold.toFixed(1)} AU`,
  );

  // 4. Gold Sink #1 & #2: Deep Weapon Forge (+55%/level) & Paid Sealed Relic (85-145+ AU -> Rare/Epic draft)
  const forgeWorld = createTestWorld('SINK_FORGE', 6); // Stage 2
  forgeWorld.resetRun('SINK_FORGE', false, 6, false, 'blacksmith', true);
  forgeWorld.gold = 1200;
  forgeWorld.enemies = [];
  assert.equal(forgeWorld.openNpcOffers(), true);
  assert.equal(forgeWorld.upgradeMode, 'blacksmith');

  const forgeOffer0 = forgeWorld.upgradeChoices.find((o) => o.tag === 'Forja');
  const sealedOffer = forgeWorld.upgradeChoices.find((o) => o.serviceKey === 'sealed_relic');
  assert.ok(forgeOffer0 && forgeOffer0.targetWeapon, 'Blacksmith must offer Deep Weapon Forge');
  assert.ok(sealedOffer, 'Blacksmith must offer Paid Sealed Relic gold sink');

  const expectedSealedCost = computeSealedRelicCost(forgeWorld.room.floorNumber, 0);
  assert.equal(sealedOffer.goldCost, expectedSealedCost);
  assert.ok(expectedSealedCost >= 85 && expectedSealedCost <= 145);

  const wId = forgeOffer0.targetWeapon;
  const costLvl0 = forgeOffer0.goldCost ?? 0;
  assert.equal(forgeWorld.applyUpgradeById(forgeOffer0.id), true);
  assert.equal(forgeWorld.player.weaponLevels[wId], 1);

  const forgeOffer1 = forgeWorld.upgradeChoices.find((o) => o.targetWeapon === wId);
  assert.ok(forgeOffer1);
  const costLvl1 = forgeOffer1.goldCost ?? 0;
  assert.ok(
    costLvl1 >= Math.round(costLvl0 * 1.45),
    `Deep forge must escalate aggressively (+55%/level): ${costLvl0} -> ${costLvl1}`,
  );
  assert.ok(computeDeepForgeCost(48, 2, 1) > computeDeepForgeCost(48, 1, 0));

  // Buying Paid Sealed Relic deducts gold and immediately opens a 3-choice Rare/Epic relic draft
  const goldBeforeSealed = forgeWorld.gold;
  const currentSealed = forgeWorld.upgradeChoices.find((o) => o.serviceKey === 'sealed_relic');
  assert.ok(currentSealed);
  assert.equal(forgeWorld.applyUpgradeById(currentSealed.id), true);
  assert.equal(forgeWorld.gold, goldBeforeSealed - (currentSealed.goldCost ?? 0));
  assert.equal(forgeWorld.upgradeMode, 'relic_draft', 'Sealed Relic must immediately open relic_draft');
  assert.equal(forgeWorld.upgradeChoices.length, 3);
  for (const relicChoice of forgeWorld.upgradeChoices) {
    const def = RELIC_MAP[relicChoice.id];
    assert.ok(
      def && (def.rarity === 'rare' || def.rarity === 'epic'),
      `Paid Sealed Relic must guarantee Rare/Epic relics, got ${def?.rarity}`,
    );
  }

  // 5. Gold Sink #3: Healer Curse Purge removes curse & restores compromised maxHp + HUD heroStats populated
  const healWorld = createTestWorld('SINK_PURGE', 6);
  healWorld.resetRun('SINK_PURGE', false, 6, false, 'healer', false);
  healWorld.gold = 600;
  healWorld.curses = 2;
  healWorld.player.stats.maxHp = 4;
  healWorld.player.maxHp = 4; // compromised below base 6 HP
  healWorld.player.hp = 3;
  healWorld.enemies = [];
  assert.equal(healWorld.openNpcOffers(), true);
  const purify0 = healWorld.upgradeChoices.find((o) => o.serviceKey === 'purify_curse');
  assert.ok(purify0 && (purify0.goldCost ?? 0) >= 80);
  assert.equal(healWorld.applyUpgradeById(purify0.id), true);
  assert.equal(healWorld.curses, 1, 'Curse Purge must remove 1 active curse');
  assert.equal(healWorld.player.maxHp, 5, 'Curse Purge must restore +1 compromised maxHp');
  const purify1 = healWorld.upgradeChoices.find((o) => o.serviceKey === 'purify_curse');
  assert.ok(purify1 && (purify1.goldCost ?? 0) > (purify0.goldCost ?? 0), 'Purge price must inflate on reuse');

  // Verify HudSnapshot heroStats powers the [TAB] Build Inspector Drawer cleanly
  const snap = healWorld.buildHudSnapshot('playing', false, 120);
  assert.ok(snap.heroStats.damageMultPct >= 100);
  assert.ok(snap.heroStats.moveSpeed >= 200);
  assert.ok(snap.heroStats.dashCooldownSec > 0);
  assert.equal(typeof snap.heroStats.tagCounts.fire, 'number');
});
