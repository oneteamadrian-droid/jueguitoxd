import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_CONFIG } from './config';
import { generateRoomLayout, validateRoomConnectivity } from './RoomGenerator';
import { RunStateMachine } from './RunStateMachine';
import type { GameEvents } from './types';
import { World } from './World';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { segmentIntersectsCircle, updateCollisionSystem } from '../systems/CollisionSystem';
import { updateWeaponSystem } from '../systems/WeaponSystem';

test('RoomGenerator produces deterministic, BFS-connected non-square layouts across 5-room biome stages', () => {
  for (let roomNum = 1; roomNum <= 15; roomNum++) {
    const layoutA = generateRoomLayout('ALPHA9', roomNum);
    const layoutB = generateRoomLayout('ALPHA9', roomNum);

    assert.deepEqual(layoutA, layoutB);
    assert.equal(validateRoomConnectivity(layoutA), true);
    assert.ok(layoutA.wallBlocks.length >= 2, `Room ${roomNum} should have non-square wall cutouts`);
    assert.ok(layoutA.hazardSpawns.length >= 3, `Room ${roomNum} should include elemental hazards`);

    if (!layoutA.isBossRoom) {
      assert.ok(layoutA.enemySpawns.length >= 3);
      for (const spawn of layoutA.enemySpawns) {
        const dist = Math.hypot(spawn.x - layoutA.playerSpawn.x, spawn.y - layoutA.playerSpawn.y);
        assert.ok(
          dist >= ARENA_CONFIG.safeSpawnRadius - 1,
          `Enemy spawn too close to player in room ${roomNum}: ${dist}`,
        );
      }
    }
  }

  // Verify 5-room stages & biome transitions + Boss every 5 rooms + Elite every 3 rooms
  assert.equal(generateRoomLayout('ALPHA9', 1).biomeId, 'tech');
  assert.equal(generateRoomLayout('ALPHA9', 3).isEliteRoom, true);
  assert.equal(generateRoomLayout('ALPHA9', 5).isBossRoom, true);
  assert.equal(generateRoomLayout('ALPHA9', 6).biomeId, 'lava');
  assert.equal(generateRoomLayout('ALPHA9', 6).floorNumber, 2);
  assert.equal(generateRoomLayout('ALPHA9', 11).biomeId, 'ice');
  assert.equal(generateRoomLayout('ALPHA9', 16).biomeId, 'toxic');
  assert.equal(generateRoomLayout('ALPHA9', 21).biomeId, 'void');
});

test('Swept segment-circle collision catches fast projectiles that cross a small enemy', () => {
  assert.equal(segmentIntersectsCircle(0, 0, 100, 0, 50, 4, 14), true);
  assert.equal(segmentIntersectsCircle(0, 0, 100, 0, 50, 40, 14), false);
});

test('World damageEnemy absorbs energy shields first, applies Reflex Crits, and triggers KO state', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'CRIT42');
  world.resetRun('CRIT42', false);

  const target = world.enemies[0];
  assert.ok(target);
  target.shield = 25;
  target.maxShield = 25;
  target.reflexWindowTimer = 0.4;
  target.feintTimestampMs = performance.now() - 180;
  const startingHp = target.hp;

  // 20 * 2.0 Reflex Crit = 40 -> 25 absorbed by shield, 15 to HP
  const hit = world.damageEnemy(target, 20, 0, 0, true);
  assert.equal(hit.isReflexCrit, true);
  assert.equal(hit.finalDamage, 40);
  assert.equal(target.shield, 0);
  assert.equal(target.hp, Math.max(0, startingHp - 15));

  const lethal = world.damageEnemy(target, 999, 0, 0, false);
  assert.equal(lethal.killed, true);
  assert.equal(target.dying, true);
  assert.ok(target.deathTimer > 0);
});

test('Every 3rd room spawns a buffed Elite and every 5th room spawns a shielded Stage Boss', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'STAGE7');

  world.resetRun('STAGE7', false, 3);
  assert.ok(world.enemies.some((e) => e.isElite), 'Room 3 must contain a buffed Elite enemy');

  world.resetRun('STAGE7', false, 5);
  const boss = world.getLivingBoss();
  assert.ok(boss, 'Room 5 must spawn a Stage Boss');
  assert.ok(boss.maxShield > 0, 'Stage Boss should spawn with an energy shield');
  const snap = world.buildHudSnapshot('playing', false, 1);
  assert.ok(snap.boss && snap.boss.name.length > 0);
});

test('Rail Sniper hits instantaneously at cursor and Rocket AoE deals self-damage at close range', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'WEAP99');
  world.resetRun('WEAP99', false, 1);

  const enemy = world.enemies[0];
  enemy.x = world.player.x + 180;
  enemy.y = world.player.y;
  enemy.shield = 0;
  const hpBefore = enemy.hp;

  // Switch to Rail Sniper and fire directly at mouse world coordinates
  world.switchWeapon('sniper');
  const input = new InputManager();
  input.pointer.inside = true;
  input.pointer.worldX = enemy.x;
  input.pointer.worldY = enemy.y;
  world.player.aimAngle = 0;
  input.setVirtualAim(1, 0, true);
  // Simulate desktop cursor hitscan by disabling virtualAim override while keeping primary trigger
  input.setVirtualAim(0, 0, false);
  input.pointer.inside = true;
  (input as unknown as { primaryHeld: boolean }).primaryHeld = true;

  updateWeaponSystem(world, input, 1 / 60);
  assert.ok(enemy.hp < hpBefore, 'Rail Sniper must damage target instantaneously on the same tick');
  assert.ok(world.beamFlashes.length > 0, 'Rail Sniper must emit an instant tracer flash');

  // Rocket self-damage when detonated close to player
  world.player.invulnTimer = 0;
  const playerHpBefore = world.player.hp;
  world.detonateExplosion(world.player.x + 30, world.player.y, 128, 68, 1, 'rocket', false);
  assert.equal(world.player.hp, playerHpBefore - 1, 'Close-range rocket explosion must damage player');
});

test('Cryo and Poison hazards affect enemies and players equally', () => {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, 'HAZARD5');
  world.resetRun('HAZARD5', false, 1);

  const enemy = world.enemies[0];
  enemy.x = 500;
  enemy.y = 400;
  world.player.x = 520;
  world.player.y = 400;

  world.hazards = [
    { id: 9001, kind: 'cryo', x: 510, y: 400, radius: 19, hp: 10, maxHp: 10, hitFlashTimer: 0, detonated: false },
    { id: 9002, kind: 'poison', x: 510, y: 410, radius: 19, hp: 10, maxHp: 10, hitFlashTimer: 0, detonated: false },
  ];

  world.triggerHazard(world.hazards[0]);
  world.triggerHazard(world.hazards[1]);
  updateCollisionSystem(world, 1 / 60);

  assert.ok(enemy.freezeTimer > 0 && world.player.freezeTimer > 0, 'Cryo hazard chills both enemy and player');
  assert.ok(enemy.poisonTimer > 0 && world.player.poisonTimer > 0, 'Poison hazard affects both enemy and player');
});

test('RunStateMachine validates legal transitions and blocks invalid ones', () => {
  const bus = new EventBus<GameEvents>();
  const fsm = new RunStateMachine(bus, 'title');

  assert.equal(fsm.transition('paused'), false);
  assert.equal(fsm.transition('playing'), true);
  assert.equal(fsm.phase, 'playing');

  assert.equal(fsm.transition('paused'), true);
  assert.equal(fsm.phase, 'paused');

  assert.equal(fsm.transition('playing'), true);
  assert.equal(fsm.transition('gameover'), true);
  assert.equal(fsm.phase, 'gameover');
});
