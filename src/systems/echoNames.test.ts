import assert from 'node:assert/strict';
import test from 'node:test';
import { beginStageExpedition } from '../core/expedition/stageRoomPersistence';
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import { validateWorldSaveV2 } from '../core/save/worldSaveTypes';
import type { EnemyEntity, GameEvents, PlayerInputCommand } from '../core/types';
import { World } from '../core/World';
import { EventBus } from '../engine/EventBus';
import { quantizeInputCommand } from '../engine/net/netProtocol';
import { RemoteInput } from '../engine/RemoteInput';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { maybeNameResonante } from './echoNamesSystem';
import { isEchoWavering } from './echoWavering';
import { updateEnemyAISystem } from './EnemyAISystem';
import { selectFallenEchoAlly } from './fallenEchoSystem';
import { updateProgressionSystem } from './ProgressionSystem';
import { updateClassSkillRuntime } from './skills/classSkillRuntime';
import { updateWeaponSystem } from './WeaponSystem';

const DT = 1 / 60;
const POINTER = { worldX: 0, worldY: 0 } as Parameters<typeof updateEnemyAISystem>[1];
const IDLE: PlayerInputCommand = {
  moveX: 0, moveY: 0, aimAngle: 0, hasExplicitAim: false, primaryHeld: false, primaryJustPressed: false,
  secondaryHeld: false, dashPressed: false, meleePressed: false, abilityPressed: false, interactPressed: false,
};

function setup(memory: Partial<NarrativeMemory>) {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  updateNarrativeMemory(memory);
  const world = new World(new EventBus<GameEvents>(), 'ECHO-NAMES');
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.room.weaponDrop = null;
  world.room.isBonusRoom = false;
  world.room.isBossRoom = false;
  world.room.exitGate.unlocked = false;
  world.encounter.totalWaves = 1;
  world.encounter.midRoomReinforcementsSpawned = true;
  Object.assign(world.player, { x: 640, y: 460, aimAngle: 0, hp: 4, maxHp: 10 });
  const input = new RemoteInput();
  const step = (seconds: number, cmd: Partial<PlayerInputCommand> = {}): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      input.ingest(quantizeInputCommand({ ...IDLE, ...cmd, meleePressed: Boolean(cmd.meleePressed) && i === 0 }));
      updateWeaponSystem(world, input, DT);
      updateEnemyAISystem(world, POINTER, DT);
      updateClassSkillRuntime(world, DT);
    }
  };
  return { world, step };
}

function addResonante(world: World): EnemyEntity {
  const pos = { x: world.player.x + 60, y: world.player.y };
  const e = createEnemy(world.allocId(), 'resonante_repetidor', pos, 1, new SeededRng('names'), { noHpBloat: true });
  maybeNameResonante(world, e);
  world.enemies.push(e);
  return e;
}

test('1) A named echo wavers at 0 HP: finished after 0.5s, recognized by a 1.2s hold, or revived once at 25% HP', () => {
  // Finish: DoT and grace hits do nothing, then any hit is a normal death.
  let { world, step } = setup({ knownNames: ['rosa_uran'] });
  let echo = addResonante(world);
  assert.equal(echo.echoName?.nameId, 'rosa_uran');
  echo.poisonTimer = echo.burnTimer = 9;
  assert.equal(world.damageEnemy(echo, 99999, 300, 0, false).killed, false);
  const { x } = echo;
  step(0.45);
  assert.equal(world.damageEnemy(echo, 99999, 300, 0, false).killed, false, 'grace period must be invulnerable');
  echo.poisonTimer = echo.burnTimer = 9;
  step(0.6);
  assert.ok(isEchoWavering(echo), 'DoT must not finish it');
  assert.equal(echo.x, x);
  const kills: GameEvents['enemyKilled'][] = [];
  world.bus.on('enemyKilled', (ev) => kills.push(ev));
  step(0.2, { meleePressed: true });
  assert.equal(kills[0]?.echoNameId, 'rosa_uran', 'a sword hit from any other button finishes it');
  assert.ok(world.pickups.length > 0, 'a finished echo drops its normal loot');
  assert.deepEqual(getNarrativeMemory().restedNames, []);

  // Recognize: the same [E] that would attack is claimed by the hold, and releasing it resets the progress.
  ({ world, step } = setup({ knownNames: ['rosa_uran'] }));
  echo = addResonante(world);
  world.damageEnemy(echo, 99999, 0, 0, false);
  const rested: GameEvents['echoNameRested'][] = [];
  world.bus.on('echoNameRested', (ev) => rested.push(ev));
  world.bus.on('enemyKilled', () => assert.fail('a recognized echo is not killed'));
  step(0.6);
  step(1.1, { interactHeld: true, meleePressed: true });
  step(DT);
  assert.equal(echo.echoName?.recognizeSec, 0);
  step(1.1, { interactHeld: true, meleePressed: true });
  assert.ok(world.enemies.includes(echo), 'progress must restart after releasing');
  step(0.15, { interactHeld: true });
  assert.deepEqual(world.enemies, []);
  assert.equal(world.player.hp, 6, '+20% max HP');
  assert.equal(world.pickups.length, 0);
  assert.equal(rested[0]?.nameId, 'rosa_uran');
  assert.deepEqual(getNarrativeMemory().restedNames, ['rosa_uran']);

  // Timeout: back at 25% HP, and the next lethal hit is final. Holding out of range never counts.
  ({ world, step } = setup({ knownNames: ['rosa_uran'] }));
  echo = addResonante(world);
  world.damageEnemy(echo, 99999, 0, 0, false);
  world.player.x = echo.x - 91;
  step(3.9, { interactHeld: true });
  assert.ok(isEchoWavering(echo));
  assert.equal(echo.echoName?.recognizeSec, 0);
  step(0.15);
  assert.equal(isEchoWavering(echo), false);
  assert.equal(echo.hp, Math.round(echo.maxHp * 0.25));
  assert.equal(world.damageEnemy(echo, 99999, 0, 0, false).killed, true, 'no second waver');
  resetWorldSaveV2CacheForTest(null);
});

test('2) The room does not count as cleared while an echo is wavering', () => {
  const { world, step } = setup({ knownNames: ['rosa_uran'] });
  const echo = addResonante(world);
  world.damageEnemy(echo, 99999, 0, 0, false);
  step(1);
  updateProgressionSystem(world, DT);
  assert.ok(isEchoWavering(echo));
  assert.equal(world.room.exitGate.unlocked, false);
  world.damageEnemy(echo, 1, 0, 0, false);
  updateProgressionSystem(world, DT);
  assert.equal(world.room.exitGate.unlocked, true);
  resetWorldSaveV2CacheForTest(null);
});

test('3) A rested name never spawns again, and a rested Fallen Echo stays in fallenAllies', () => {
  const { world } = setup({ knownNames: ['rosa_uran'], restedNames: ['rosa_uran', 'ilsa'], fallenAllies: ['ilsa'] });
  assert.equal(addResonante(world).echoName, undefined);
  beginStageExpedition(world, 'act_1_bastion', 3);
  assert.equal(world.enemies.some((e) => e.fallenEchoAllyId), false);
  assert.deepEqual(getNarrativeMemory().fallenAllies, ['ilsa']);
  assert.equal(selectFallenEchoAlly('ANY', { fallenAllies: ['ilsa', 'teo'], restedNames: ['ilsa'] }), 'teo');
  resetWorldSaveV2CacheForTest(null);
});

test('4) A legacy save without knownNames or restedNames loads with empty lists', () => {
  const legacy = JSON.parse(JSON.stringify(createDefaultWorldSaveV2(4)));
  legacy.narrativeMemory.fallenAllies = ['teo'];
  delete legacy.narrativeMemory.knownNames;
  delete legacy.narrativeMemory.restedNames;
  const memory = validateWorldSaveV2(legacy)?.narrativeMemory;
  assert.deepEqual(memory?.knownNames, []);
  assert.deepEqual(memory?.restedNames, []);
  assert.deepEqual(memory?.fallenAllies, ['teo']);
});
