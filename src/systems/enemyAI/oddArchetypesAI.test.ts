import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity, GameEvents } from '../../core/types';
import { World } from '../../core/World';
import type { StrikeInfo } from '../../core/woundTypes';
import { ODD_BY_REGION, ODD_MIN_SQUAD, ODD_RULES } from '../../data/oddRules';
import { EventBus } from '../../engine/EventBus';
import type { PointerState } from '../../engine/InputManager';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { createPlayer } from '../../entities/Player';
import { updateCollisionSystem } from '../CollisionSystem';
import { updateEnemyAISystem } from '../EnemyAISystem';
import {
  CAMILLERO_LIFTING,
  COMENSAL_ANGRY,
  injectActOddity,
  isBeingAimedAt,
  isCalmComensal,
  isOddHarmless,
  QUIETO_STILL,
  rememberFallen,
  VERTIDO_STATUE,
} from './oddArchetypesAI';

beforeEach(() => resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1)));
afterEach(() => resetWorldSaveV2CacheForTest(null));

const idlePointer: PointerState = {
  screenX: 0,
  screenY: 0,
  worldX: 500,
  worldY: 360,
  inside: false,
  primaryHeld: false,
  secondaryHeld: false,
};

function makeWorld(seed: string): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.statusZones = [];
  world.pickups = [];
  world.runtime.risingCorpses = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.room.isBossRoom = false;
  world.room.isBonusRoom = false;
  world.player.x = 220;
  world.player.y = 360;
  world.player.hp = 10;
  world.player.maxHp = 10;
  world.player.invulnTimer = 0;
  return world;
}

function addEnemy(
  world: World,
  archetype: EnemyArchetype,
  x: number,
  y: number,
  patch: Partial<EnemyEntity> = {},
): EnemyEntity {
  const e = createEnemy(world.allocId(), archetype, { x, y }, 1, new SeededRng(`${world.seed}:${archetype}:${x}:${y}`), {
    noHpBloat: true,
  });
  e.shield = 0;
  e.maxShield = 0;
  Object.assign(e, patch);
  world.enemies.push(e);
  return e;
}

test('1) Camillero lifts a remembered body after liftSec, at most maxLifted, restarts on hit, never damages player', () => {
  const world = makeWorld('ODD-CAMILLERO');
  world.player.x = 120;
  world.player.y = 120;

  const camillero = addEnemy(world, 'camillero', 560, 360);
  camillero.maxHp = 500;
  camillero.hp = 500;

  // Remember one fallen soldier right beside camillero
  const dead1 = createEnemy(world.allocId(), 'feinter', { x: 568, y: 360 }, 1, new SeededRng('dead1'), { noHpBloat: true });
  rememberFallen(world, dead1);

  const countRisen = (): number => world.enemies.filter((e) => e.risenFromCorpseId !== undefined).length;

  // Step 1.8s (< liftSec 2.2s): lifting in progress, not yet raised
  for (let i = 0; i < 36; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(camillero.oddStage, CAMILLERO_LIFTING);
  assert.equal(countRisen(), 0);
  assert.ok((camillero.odd?.liftSec ?? 0) > 1.5);

  // Taking a hit restarts liftSec back to 0
  const shot: StrikeInfo = { x: 200, y: 360, dirX: 1, dirY: 0, kind: 'shot' };
  world.damageEnemy(camillero, 10, 0, 0, false, shot);
  assert.equal(camillero.odd?.liftSec, 0, 'hit must restart camillero lift timer');

  // 1.5s after hit: still not raised (proves timer really reset)
  for (let i = 0; i < 30; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(countRisen(), 0, 'must not finish lifting before full liftSec after hit');

  // Another 0.8s (total 2.3s >= liftSec): raises 1 Levantado
  for (let i = 0; i < 16; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(countRisen(), 1, 'camillero must lift remembered body after liftSec');

  // Remember 5 more bodies; camillero must stop at maxLifted (3 total)
  for (let k = 0; k < 5; k++) {
    const dead = createEnemy(world.allocId(), 'feinter', { x: 565 + k * 2, y: 360 }, 1, new SeededRng(`dead-${k}`), { noHpBloat: true });
    rememberFallen(world, dead);
  }
  for (let i = 0; i < 240; i++) updateEnemyAISystem(world, idlePointer, 0.05); // 12s
  assert.equal(camillero.odd?.lifted, ODD_RULES.camillero.maxLifted);
  assert.equal(countRisen(), ODD_RULES.camillero.maxLifted, 'camillero must lift at most maxLifted bodies');

  // Never damages the player even on direct overlap
  assert.equal(isOddHarmless(camillero), true);
  world.enemies = [camillero];
  world.player.x = camillero.x;
  world.player.y = camillero.y;
  world.player.hp = 10;
  for (let i = 0; i < 20; i++) {
    world.player.invulnTimer = 0;
    updateEnemyAISystem(world, idlePointer, 0.05);
    updateCollisionSystem(world, 0.05);
  }
  assert.equal(world.player.hp, 10, 'camillero must never damage the player');
});

test('2) Vertido leaves fire zones, becomes a statue from shots, resists shots, dies to 1 melee or blast, melts after statueSec', () => {
  const world = makeWorld('ODD-VERTIDO');
  const vertido = addEnemy(world, 'vertido', 620, 360);
  vertido.maxHp = 400;
  vertido.hp = 400;

  // Leaves fire zones as it walks
  for (let i = 0; i < 28; i++) updateEnemyAISystem(world, idlePointer, 0.05); // 1.4s > puddleEverySec (1.15s)
  assert.ok(world.statusZones.some((z) => z.kind === 'fire'), 'vertido must leave fire zones');

  // Sustained shots harden it into a statue without killing it
  const shot: StrikeInfo = { x: 220, y: 360, dirX: 1, dirY: 0, kind: 'shot' };
  let shots = 0;
  while (vertido.oddStage !== VERTIDO_STATUE && shots < 20) {
    shots += 1;
    world.damageEnemy(vertido, 35, 0, 0, false, shot);
  }
  assert.equal(vertido.oddStage, VERTIDO_STATUE, 'sustained shots must turn vertido into a statue');
  assert.equal(vertido.dying, false, 'setting shots must not kill vertido');
  assert.ok(vertido.hp >= 1);

  // Statue takes almost nothing from shots
  vertido.hp = 300;
  const hpBeforeShot = vertido.hp;
  world.damageEnemy(vertido, 100, 0, 0, false, shot);
  const shotLoss = hpBeforeShot - vertido.hp;
  assert.ok(
    shotLoss <= Math.ceil(100 * ODD_RULES.vertido.statueShotMult) + 2,
    `statue should take almost nothing from shots, lost ${shotLoss} of 100`,
  );
  assert.equal(vertido.dying, false);

  // Melts again after statueSec (4.5s)
  for (let i = 0; i < 80; i++) updateEnemyAISystem(world, idlePointer, 0.05); // 4.0s < 4.5s
  assert.equal(vertido.oddStage, VERTIDO_STATUE, 'must remain a statue before statueSec elapses');
  assert.equal(vertido.vx, 0);
  assert.equal(vertido.vy, 0);

  for (let i = 0; i < 16; i++) updateEnemyAISystem(world, idlePointer, 0.05); // +0.8s -> 4.8s > 4.5s
  assert.notEqual(vertido.oddStage, VERTIDO_STATUE, 'statue must melt again after statueSec');

  // Statue dies with one melee strike
  const wMelee = makeWorld('ODD-VERTIDO-MELEE');
  const vMelee = addEnemy(wMelee, 'vertido', 500, 360);
  vMelee.maxHp = 400;
  vMelee.hp = 400;
  while (vMelee.oddStage !== VERTIDO_STATUE) wMelee.damageEnemy(vMelee, 40, 0, 0, false, shot);
  vMelee.hp = 400;
  const meleeRes = wMelee.damageEnemy(vMelee, 10, 0, 0, false, { x: 460, y: 360, dirX: 1, dirY: 0, kind: 'melee' });
  assert.equal(meleeRes.killed, true, 'statue must die to one melee strike');
  assert.equal(vMelee.dying, true);

  // Statue dies with one blast
  const wBlast = makeWorld('ODD-VERTIDO-BLAST');
  const vBlast = addEnemy(wBlast, 'vertido', 500, 360);
  vBlast.maxHp = 400;
  vBlast.hp = 400;
  while (vBlast.oddStage !== VERTIDO_STATUE) wBlast.damageEnemy(vBlast, 40, 0, 0, false, shot);
  vBlast.hp = 400;
  wBlast.detonateExplosion(vBlast.x + 12, vBlast.y, 90, 12, 0, 'explosive', false);
  assert.equal(vBlast.dying, true, 'statue must die to one blast');
});

test('3) Zurdo mirrors sideways movement and shoots only after world.shotsFired grows', () => {
  const world = makeWorld('ODD-ZURDO');
  world.player.x = 240;
  world.player.y = 360;
  const zurdo = addEnemy(world, 'zurdo', 240 + ODD_RULES.zurdo.keepPx, 360);
  zurdo.attackCooldown = 0;

  let mirrorShots = 0;
  world.bus.on('enemyAttack', (ev) => {
    if (ev.variant === 'mirror_shot') mirrorShots += 1;
  });

  // Sideways velocity +y: zurdo mirrors with +y velocity, fires 0 shots while shotsFired stays flat
  world.player.vx = 0;
  world.player.vy = 220;
  for (let i = 0; i < 12; i++) {
    world.player.y += world.player.vy * 0.05;
    updateEnemyAISystem(world, idlePointer, 0.05);
  }
  assert.ok(zurdo.vy > 180, `zurdo should mirror +y sideways step, got vy=${zurdo.vy}`);
  assert.equal(zurdo.attackState, 'idle', 'zurdo must not wind up before shotsFired grows');
  assert.equal(mirrorShots, 0, 'zurdo must not shoot while shotsFired is unchanged');

  // Reverse sideways -y: zurdo mirrors -y
  world.player.vy = -220;
  for (let i = 0; i < 12; i++) {
    world.player.y += world.player.vy * 0.05;
    updateEnemyAISystem(world, idlePointer, 0.05);
  }
  assert.ok(zurdo.vy < -180, `zurdo should mirror -y sideways step, got vy=${zurdo.vy}`);
  assert.equal(mirrorShots, 0);

  // Player fires -> world.shotsFired grows -> zurdo winds up and fires once
  world.player.vy = 0;
  world.shotsFired += 1;
  updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(zurdo.attackState, 'windup', 'zurdo must wind up after world.shotsFired grows');
  for (let i = 0; i < 12; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(mirrorShots, 1, 'zurdo must fire one mirror_shot');

  // Without another player shot, zurdo stays quiet after cooldown
  for (let i = 0; i < 30; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(mirrorShots, 1, 'zurdo must not shoot again until shotsFired grows again');
});

test('4) Quieto freezes while aimed at (including by second player) and moves when not aimed at', () => {
  const world = makeWorld('ODD-QUIETO');
  world.player.x = 220;
  world.player.y = 360;
  world.player.aimAngle = 0; // aiming right, directly at quieto
  const quieto = addEnemy(world, 'quieto', 520, 360);

  // Aimed at by P1 -> frozen
  assert.equal(isBeingAimedAt(world, quieto), true);
  for (let i = 0; i < 16; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(quieto.oddStage, QUIETO_STILL);
  assert.equal(quieto.x, 520, 'quieto must not move while aimed at by P1');
  assert.equal(quieto.y, 360);

  // P1 looks away -> quieto moves toward P1
  world.player.aimAngle = Math.PI;
  assert.equal(isBeingAimedAt(world, quieto), false);
  for (let i = 0; i < 12; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(quieto.oddStage, 0);
  assert.ok(quieto.x < 500, 'quieto must move when nobody aims at it');

  // Second player aims at quieto while P1 still looks away -> quieto freezes again
  const frozenX = quieto.x;
  const frozenY = quieto.y;
  const p2 = createPlayer({ x: frozenX, y: frozenY - 180 }, { slot: 1, name: 'P2' });
  p2.aimAngle = Math.PI / 2; // aiming straight down at quieto
  world.players.push(p2);

  assert.equal(isBeingAimedAt(world, quieto), true, 'second player aiming must freeze quieto');
  for (let i = 0; i < 12; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(quieto.oddStage, QUIETO_STILL);
  assert.equal(quieto.x, frozenX, 'quieto must not move while aimed at by P2');
  assert.equal(quieto.y, frozenY);
});

test('5) Calm Comensal does not count in livingEnemyCount, does not hurt by touch, leaves when others die; hurting one wakes all', () => {
  const world = makeWorld('ODD-COMENSAL');
  const c1 = addEnemy(world, 'comensal', 560, 320);
  const c2 = addEnemy(world, 'comensal', 620, 320);
  const c3 = addEnemy(world, 'comensal', 590, 380);
  const hostile = addEnemy(world, 'feinter', 780, 360);

  assert.equal(isCalmComensal(c1), true);
  assert.equal(isCalmComensal(c2), true);
  assert.equal(isCalmComensal(c3), true);
  assert.equal(world.livingEnemyCount(), 1, 'calm comensales must not count in livingEnemyCount');

  // Touching calm comensal does not hurt player
  world.player.x = c1.x;
  world.player.y = c1.y;
  world.player.hp = 10;
  for (let i = 0; i < 10; i++) {
    world.player.invulnTimer = 0;
    updateCollisionSystem(world, 0.05);
  }
  assert.equal(world.player.hp, 10, 'calm comensal must not hurt player by touch');

  // Move them slightly away from home while hostile lives, then kill hostile -> they return home and leave
  for (let i = 0; i < 10; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  hostile.dying = true;
  hostile.hp = 0;
  assert.equal(world.livingEnemyCount(), 0);
  for (let i = 0; i < 120; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(
    world.enemies.filter((e) => e.archetype === 'comensal').length,
    0,
    'calm comensales must leave once the rest of the room is dead',
  );

  // Hurting one wakes all
  const wWake = makeWorld('ODD-COMENSAL-WAKE');
  const a1 = addEnemy(wWake, 'comensal', 540, 320);
  const a2 = addEnemy(wWake, 'comensal', 620, 320);
  const a3 = addEnemy(wWake, 'comensal', 580, 400);
  assert.equal(wWake.livingEnemyCount(), 0);

  wWake.damageEnemy(a1, 10, 0, 0, false, { x: 220, y: 320, dirX: 1, dirY: 0, kind: 'shot' });
  for (const a of [a1, a2, a3]) {
    assert.equal(a.oddStage, COMENSAL_ANGRY, 'hurting one comensal must wake all');
    assert.equal(isCalmComensal(a), false);
    assert.equal(isOddHarmless(a), false);
  }
  assert.equal(wWake.livingEnemyCount(), 3, 'woken comensales count in livingEnemyCount');
});

test('6) injectActOddity puts the right oddity in each act region and is deterministic by seed', () => {
  const buildSquadWorld = (seed: string, squadSize = ODD_MIN_SQUAD): World => {
    const w = makeWorld(seed);
    for (let i = 0; i < squadSize; i++) {
      addEnemy(w, 'feinter', 420 + i * 70, 340);
    }
    return w;
  };

  const regions = Object.entries(ODD_BY_REGION);
  for (let rIdx = 0; rIdx < regions.length; rIdx++) {
    const [regionId, expected] = regions[rIdx];
    // Small squad (< ODD_MIN_SQUAD) never gets injected
    const small = buildSquadWorld(`SM-${rIdx}`, ODD_MIN_SQUAD - 1);
    injectActOddity(small, regionId);
    assert.equal(small.enemies.some((e) => e.archetype === expected.id), false);

    // Find a deterministic seed (<= 12 chars so World.resetRun keeps it intact) that triggers injection
    let hitSeed: string | null = null;
    for (let n = 0; n < 60; n++) {
      const candidate = `OD-${rIdx}-${n}`;
      const probe = buildSquadWorld(candidate);
      injectActOddity(probe, regionId);
      const added = probe.enemies.filter((e) => e.archetype === expected.id);
      if (added.length > 0) {
        hitSeed = candidate;
        assert.equal(added.length, expected.count, `${regionId}: expected ${expected.count} ${expected.id}`);
        assert.equal(
          probe.enemies.length,
          ODD_MIN_SQUAD - 1 + expected.count,
          `${regionId}: must replace 1 ordinary soldier with ${expected.count} ${expected.id}`,
        );
        break;
      }
    }
    assert.ok(hitSeed, `expected injectActOddity to trigger for region "${regionId}" within 60 seeds`);

    // Determinism check: running the same seed twice yields identical roster and positions
    const runA = buildSquadWorld(hitSeed);
    const runB = buildSquadWorld(hitSeed);
    injectActOddity(runA, regionId);
    injectActOddity(runB, regionId);
    assert.deepEqual(
      runA.enemies.map((e) => [e.archetype, e.x, e.y]),
      runB.enemies.map((e) => [e.archetype, e.x, e.y]),
      `${regionId}: same seed must produce identical injectActOddity output`,
    );
  }
});
