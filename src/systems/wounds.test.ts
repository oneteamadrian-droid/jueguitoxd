import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { WOUND, type StrikeInfo } from '../core/woundTypes';
import { WOUND_RULES } from '../data/woundRules';
import { EventBus } from '../engine/EventBus';
import type { PointerState } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { isKneeling } from './bossBreaking';
import { updateCollisionSystem } from './CollisionSystem';
import { isRoomPacified } from './corpseRising';
import { updateEnemyAISystem } from './EnemyAISystem';
import { isEnemySurrendered } from './mareaMorale';
import { canBeFinished, hasWound, woundEnemy } from './wounds';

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

const SHOT_RIGHT: StrikeInfo = { x: 100, y: 360, dirX: 1, dirY: 0, kind: 'shot' };
const MELEE_RIGHT: StrikeInfo = { x: 460, y: 360, dirX: 1, dirY: 0, kind: 'melee' };

function makeWorld(seed: string): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.pickups = [];
  world.runtime.risingCorpses = [];
  world.runtime.mareaMorale = null;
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

function addFoe(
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

test('1) Wound triggers only when life goes under hpShare and only once', () => {
  const world = makeWorld('WOUND-THRESHOLD');
  const foe = addFoe(world, 'feinter', 500, 360);
  const woundsOf = (e: EnemyEntity) => e.wounds;
  foe.maxHp = 200;
  foe.hp = 200;

  // Above hpShare (200 - 80 = 120 -> 0.60 > 0.55): no wound
  world.damageEnemy(foe, 80, 0, 0, false, SHOT_RIGHT);
  assert.ok(foe.hp / foe.maxHp > WOUND_RULES.hpShare);
  assert.equal(woundsOf(foe), undefined, 'must not wound while HP ratio stays above hpShare');

  // Drop under hpShare (120 - 30 = 90 -> 0.45 <= 0.55): wounds once
  world.damageEnemy(foe, 30, 0, 0, false, SHOT_RIGHT);
  assert.ok(foe.hp > 0 && foe.hp / foe.maxHp <= WOUND_RULES.hpShare);
  const w = woundsOf(foe);
  assert.ok(w, 'must wound once HP drops under hpShare');
  const firstMask = w.mask;
  assert.ok(firstMask === WOUND.arms || firstMask === WOUND.legs);
  assert.equal(w.kneelSec, WOUND_RULES.kneelSec);

  // Subsequent strike while alive must not re-wound or reset kneel
  w.kneelSec = 0;
  world.damageEnemy(foe, 15, 0, 0, false, { x: 100, y: 360, dirX: 1, dirY: 0, kind: 'blast' });
  assert.equal(woundsOf(foe)?.mask, firstMask, 'wound mask must not change on later hits');
  assert.equal(woundsOf(foe)?.kneelSec, 0, 'kneel timer must not restart on later hits');
});

test('2) Never wounds bosses, elites, echo names, truce soldiers, or surrendered enemies', () => {
  const world = makeWorld('WOUND-EXCLUSIONS');
  const boss = addFoe(world, 'boss', 500, 200, { isBoss: true, bossArchetype: 'iron_warden', bossName: 'CENTINELA DE HIERRO' });
  const elite = addFoe(world, 'feinter', 500, 260, { isElite: true });
  const echoNamed = addFoe(world, 'feinter', 500, 320, {
    echoName: { nameId: 'lia_estevez', waverRemaining: 0, recognizeSec: 0, wavered: false, anchorX: 500, anchorY: 320 },
  });
  const fallenEcho = addFoe(world, 'feinter', 500, 380, { fallenEchoAllyId: 'ilsa' });
  const truce = addFoe(world, 'feinter', 500, 440, {
    truceHold: { faceX: 220, faceY: 360, gesture: 'none', unarmed: false, fade: 1 },
  });
  const surrendered = addFoe(world, 'feinter', 500, 500, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'surrendered', hesitationTimer: 0 },
  });

  // Bring boss well under WOUND_RULES.hpShare without breaking any part
  boss.maxHp = 1000;
  boss.hp = 400;
  world.damageEnemy(boss, 20, 0, 0, false, SHOT_RIGHT);
  assert.equal(hasWound(boss, WOUND.arms), false);
  assert.equal(hasWound(boss, WOUND.legs), false);
  assert.equal(hasWound(boss, WOUND.head), false);

  for (const target of [elite, echoNamed, fallenEcho, truce, surrendered]) {
    target.maxHp = 200;
    target.hp = 100;
    world.damageEnemy(target, 20, 0, 0, false, SHOT_RIGHT);
    assert.equal(target.wounds, undefined, `excluded enemy (${target.archetype}) must never be wounded`);
  }
});

test('3) Same seed produces identical wounds across enemies and strike kinds', () => {
  const runSeed = (seed: string): number[] => {
    const w = makeWorld(seed);
    const foes = [
      addFoe(w, 'feinter', 420, 260),
      addFoe(w, 'sniper', 480, 300),
      addFoe(w, 'lancer', 540, 340),
      addFoe(w, 'feinter', 600, 380, { faction: 'levantado', risenFromCorpseId: 99 }),
    ];
    const kinds: readonly StrikeInfo['kind'][] = ['shot', 'blast', 'shot', 'shot'];
    foes.forEach((f, idx) => {
      f.maxHp = 200;
      f.hp = 110;
      w.damageEnemy(f, 20, 0, 0, false, { x: 200, y: f.y, dirX: 1, dirY: 0, kind: kinds[idx] });
    });
    return foes.map((f) => f.wounds?.mask ?? 0);
  };

  const a = runSeed('WOUND-DET-SEED');
  const b = runSeed('WOUND-DET-SEED');
  assert.deepEqual(a, b, 'same seed must yield identical wound masks');
  assert.ok(a.every((m) => m > 0), 'every test target should have been wounded');
});

test('4) Armless noise walks to the player and hits only after its warning', () => {
  const world = makeWorld('WOUND-ARMLESS-NOISE');
  const noise = addFoe(world, 'feinter', 520, 360, { faction: 'levantado', risenFromCorpseId: 12 });
  woundEnemy(world, noise, WOUND.arms);
  noise.wounds!.kneelSec = 0;
  noise.attackCooldown = 0;

  // Walks toward player while out of handsStartPx
  const startDist = Math.hypot(noise.x - world.player.x, noise.y - world.player.y);
  for (let i = 0; i < 12; i++) updateEnemyAISystem(world, idlePointer, 0.05);
  const movedDist = Math.hypot(noise.x - world.player.x, noise.y - world.player.y);
  assert.ok(movedDist < startDist - 20, 'armless noise must walk toward the player');
  assert.equal(world.player.hp, world.player.maxHp, 'no damage before closing in and winding up');

  // Position within handsStartPx & handsReachPx, outside contact radius
  noise.x = world.player.x + 56;
  noise.y = world.player.y;
  noise.vx = 0;
  noise.vy = 0;
  noise.attackState = 'idle';
  noise.attackCooldown = 0;

  let handsAttacks = 0;
  world.bus.on('enemyAttack', (ev) => {
    if (ev.variant === 'hands') handsAttacks += 1;
  });

  // First tick arms warning (windup) without damaging player
  updateEnemyAISystem(world, idlePointer, 0.05);
  assert.equal(noise.attackState, 'windup', 'must show windup warning before hitting');
  assert.equal(world.player.hp, world.player.maxHp, 'must not damage player when warning starts');

  // Still winding up before handsWindupSec elapses
  const beforeEndSteps = Math.floor((WOUND_RULES.handsWindupSec - 0.1) / 0.05);
  for (let i = 0; i < beforeEndSteps; i++) {
    updateEnemyAISystem(world, idlePointer, 0.05);
    assert.equal(world.player.hp, world.player.maxHp, 'must not hit player during warning');
  }

  // Completing the warning delivers exactly 1 HP hit
  for (let i = 0; i < 6 && handsAttacks === 0; i++) {
    updateEnemyAISystem(world, idlePointer, 0.05);
  }
  assert.equal(handsAttacks, 1, 'hands attack should release after warning');
  assert.equal(world.player.hp, world.player.maxHp - 1, 'armless hands hit deals 1 HP after warning');
});

test('5) Armless ranked Marea flees and ends surrendered, and the room counts as cleared', () => {
  const world = makeWorld('WOUND-ARMLESS-MAREA');
  // Anudado does not surrender from morale alone, isolating the wound-driven flee -> surrender path
  const soldier = addFoe(world, 'feinter', 420, 360, {
    faction: 'marea',
    mareaRank: 'anudado',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
  });
  woundEnemy(world, soldier, WOUND.arms);
  assert.equal(soldier.wounds?.fleeSec, WOUND_RULES.fleeSec);
  soldier.wounds!.kneelSec = 0;

  const startDist = Math.hypot(soldier.x - world.player.x, soldier.y - world.player.y);
  for (let i = 0; i < 20; i++) updateEnemyAISystem(world, idlePointer, 0.05); // 1.0s < fleeSec (2.4s)
  const midDist = Math.hypot(soldier.x - world.player.x, soldier.y - world.player.y);
  assert.ok(midDist > startDist + 30, 'armless ranked marea must flee away from player');
  assert.equal(isEnemySurrendered(soldier), false, 'must still be fleeing before fleeSec ends');

  for (let i = 0; i < 40; i++) updateEnemyAISystem(world, idlePointer, 0.05); // +2.0s > fleeSec
  assert.equal(isEnemySurrendered(soldier), true, 'fleeing ranked marea must end surrendered');
  assert.equal(world.livingEnemyCount(), 0, 'surrendered enemy must not count as living');
  assert.equal(isRoomPacified(world), true, 'room must count as cleared once soldier surrenders');
});

test('6) Legless enemy moves slower than crawlSpeedMult * 1.1 of baseSpeed and shoots', () => {
  const world = makeWorld('WOUND-LEGLESS');
  const crawler = addFoe(world, 'feinter', 480, 360);
  woundEnemy(world, crawler, WOUND.legs);
  crawler.wounds!.kneelSec = 0;
  crawler.attackCooldown = 0.3;

  const speedCap = crawler.baseSpeed * WOUND_RULES.crawlSpeedMult * 1.1;
  let maxObservedSpeed = 0;
  let crawlShots = 0;
  world.bus.on('enemyAttack', (ev) => {
    if (ev.variant === 'crawl_shot') crawlShots += 1;
  });

  for (let i = 0; i < 60; i++) {
    updateEnemyAISystem(world, idlePointer, 0.05);
    const spd = Math.hypot(crawler.vx, crawler.vy);
    if (spd > maxObservedSpeed) maxObservedSpeed = spd;
  }
  assert.ok(maxObservedSpeed > 1, 'legless enemy should crawl forward');
  assert.ok(
    maxObservedSpeed < speedCap,
    `legless crawl speed (${maxObservedSpeed.toFixed(1)}) must stay below crawlSpeedMult*1.1 (${speedCap.toFixed(1)})`,
  );
  assert.ok(crawlShots >= 1, 'legless enemy must fire crawl_shot');
  let enemyProjectiles = 0;
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'enemy') enemyProjectiles += 1;
  });
  assert.ok(enemyProjectiles >= 1, 'legless shot must spawn an enemy projectile');
});

test('7) Headless goes to lastShotOrigin rather than the player and bleeds out in bleedOutSec', () => {
  const world = makeWorld('WOUND-HEADLESS');
  world.player.x = 220;
  world.player.y = 540;
  world.player.lastShotOriginX = 780;
  world.player.lastShotOriginY = 180;

  const headless = addFoe(world, 'feinter', 500, 360, { faction: 'levantado', risenFromCorpseId: 5 });
  woundEnemy(world, headless, WOUND.head);
  headless.wounds!.kneelSec = 0;

  const distToOrigin0 = Math.hypot(headless.x - 780, headless.y - 180);
  const distToPlayer0 = Math.hypot(headless.x - world.player.x, headless.y - world.player.y);

  for (let i = 0; i < 30; i++) updateEnemyAISystem(world, idlePointer, 0.05); // 1.5s
  const distToOrigin1 = Math.hypot(headless.x - 780, headless.y - 180);
  const distToPlayer1 = Math.hypot(headless.x - world.player.x, headless.y - world.player.y);

  assert.ok(distToOrigin1 < distToOrigin0 - 60, 'headless must walk toward player lastShotOrigin');
  assert.ok(distToPlayer1 > distToPlayer0 + 40, 'headless must not walk toward player');

  // Bleed-out test: fresh wound bleeds out at WOUND_RULES.bleedOutSec (18s)
  const wBleed = makeWorld('WOUND-BLEEDOUT');
  const bleeder = addFoe(wBleed, 'feinter', 500, 360, { faction: 'levantado', risenFromCorpseId: 6 });
  woundEnemy(wBleed, bleeder, WOUND.head);

  const dt = 0.1;
  const beforeSteps = Math.floor((WOUND_RULES.bleedOutSec - 0.5) / dt);
  for (let i = 0; i < beforeSteps; i++) updateEnemyAISystem(wBleed, idlePointer, dt);
  assert.equal(bleeder.dying, false, 'must still be alive before bleedOutSec');

  for (let i = 0; i < 10; i++) updateEnemyAISystem(wBleed, idlePointer, dt);
  assert.equal(bleeder.dying, true, 'wounded body must bleed out in bleedOutSec');
});

test('8) Finisher kills a kneeling soldier and drops a pickup, while a shot does not', () => {
  const world = makeWorld('WOUND-FINISHER');
  const soldier = addFoe(world, 'feinter', 500, 360);
  soldier.maxHp = 1000;
  soldier.hp = 400;
  woundEnemy(world, soldier, WOUND.arms);
  assert.equal(isKneeling(soldier), true);
  assert.equal(canBeFinished(soldier), true);

  // Shot does not finish or drop pickup
  world.pickups = [];
  const shotRes = world.damageEnemy(soldier, 15, 0, 0, false, SHOT_RIGHT);
  assert.equal(shotRes.killed, false);
  assert.equal(soldier.dying, false);
  assert.equal(world.pickups.length, 0);
  assert.equal(isKneeling(soldier), true);

  // Melee finisher kills immediately and drops ammo/mana pickup via tossAmmo
  const meleeRes = world.damageEnemy(soldier, 15, 0, 0, false, MELEE_RIGHT);
  assert.equal(meleeRes.killed, true);
  assert.equal(soldier.dying, true);
  const tossed = world.pickups.filter(
    (p) => p.kind === 'ammo_light' || p.kind === 'ammo_heavy' || p.kind === 'ammo_explosive' || p.kind === 'mana',
  );
  assert.ok(tossed.length >= 1, 'finisher must drop an ammo/mana pickup');
});

test('9) Player HP never changes by more than 1 per hit from wounded attacks', () => {
  const checkMaxDrop = (world: World, stepFn: () => void, label: string): number => {
    let totalDamage = 0;
    let maxSingleHit = 0;
    for (let i = 0; i < 80; i++) {
      world.player.invulnTimer = 0;
      const before = world.player.hp;
      stepFn();
      const drop = before - world.player.hp;
      if (drop > 0) {
        totalDamage += drop;
        if (drop > maxSingleHit) maxSingleHit = drop;
      }
      if (totalDamage >= 1) break;
    }
    assert.ok(totalDamage >= 1, `${label}: expected at least one hit to land`);
    assert.ok(maxSingleHit <= 1, `${label}: single hit dropped ${maxSingleHit} HP (must be <= 1)`);
    return maxSingleHit;
  };

  // Armless hands
  const wHands = makeWorld('DMG-CAP-HANDS');
  const armless = addFoe(wHands, 'feinter', wHands.player.x + 52, wHands.player.y, { faction: 'levantado', risenFromCorpseId: 1 });
  woundEnemy(wHands, armless, WOUND.arms);
  armless.wounds!.kneelSec = 0;
  armless.attackCooldown = 0;
  checkMaxDrop(wHands, () => updateEnemyAISystem(wHands, idlePointer, 0.05), 'armless hands');

  // Legless crawl shot
  const wCrawl = makeWorld('DMG-CAP-CRAWL');
  const legless = addFoe(wCrawl, 'feinter', wCrawl.player.x + 180, wCrawl.player.y);
  woundEnemy(wCrawl, legless, WOUND.legs);
  legless.wounds!.kneelSec = 0;
  legless.attackCooldown = 0;
  checkMaxDrop(
    wCrawl,
    () => {
      updateEnemyAISystem(wCrawl, idlePointer, 0.05);
      updateCollisionSystem(wCrawl, 0.05);
    },
    'legless crawl shot',
  );

  // Headless touch hands
  const wHeadless = makeWorld('DMG-CAP-HEADLESS');
  wHeadless.player.lastShotOriginX = wHeadless.player.x;
  wHeadless.player.lastShotOriginY = wHeadless.player.y;
  const headless = addFoe(wHeadless, 'feinter', wHeadless.player.x + 42, wHeadless.player.y, { faction: 'levantado', risenFromCorpseId: 2 });
  woundEnemy(wHeadless, headless, WOUND.head);
  headless.wounds!.kneelSec = 0;
  headless.attackCooldown = 0;
  checkMaxDrop(wHeadless, () => updateEnemyAISystem(wHeadless, idlePointer, 0.05), 'headless hands');
});
