import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { applyBossVariantToBoss, resolveBossVariant } from '../core/rpg/rpgEncounterDirector';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { BossPhase, EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import type { StrikeInfo } from '../core/woundTypes';
import { ARENA_BOSS_CATALOG, type ArenaBossId } from '../data/arenaBosses';
import { BOSS_CATALOG, BOSS_MAP, type BossArchetypeId } from '../data/bosses';
import { BOSS_BODIES, BOSS_PART_RULES, placeBossPart, type BossBodyId } from '../data/bossParts';
import { MINIBOSS_BALANCE } from '../data/expeditionStages';
import { EventBus } from '../engine/EventBus';
import type { PointerState } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import {
  armHeldBossTelegraph,
  bossBodyIdOf,
  bossRestMult,
  bossSpeedLeft,
  brokenPartsOf,
  findStruckPart,
  hasBossLost,
  heldBossTier,
  isKneeling,
  strikeBossPart,
} from './bossBreaking';
import { spawnArenaBoss } from './enemyAI/arenaBossAI';
import { pickCurrentBossAttack } from './enemyAI/bossPatterns';
import { voltaicJudgePatterns } from './enemyAI/bosses/voltaicJudgePatterns';
import { updateBossAI } from './enemyAI/enemyBossAI';
import { updateEnemyAISystem } from './EnemyAISystem';
import { spawnRegionBoss } from './regionActBoss';
import { finisherDamage } from './wounds';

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
  world.pickups = [];
  world.statusZones = [];
  world.bossBeams = [];
  world.mortarTelegraphs = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.room.isBossRoom = true;
  world.roomElapsedTime = 2;
  world.player.x = 220;
  world.player.y = 360;
  world.player.hp = 10;
  world.player.maxHp = 10;
  return world;
}

function addActBoss(world: World, bossArchetype: BossArchetypeId, x = 600, y = 360): EnemyEntity {
  const cfg = BOSS_MAP[bossArchetype];
  const boss = createEnemy(world.allocId(), 'boss', { x, y }, 1, new SeededRng(`${world.seed}:${bossArchetype}`), {
    bossArchetype,
    bossName: cfg.name,
    hasShield: false,
  });
  boss.shield = 0;
  boss.maxShield = 0;
  boss.angle = 0;
  world.enemies.push(boss);
  return boss;
}

test('1) Shots along a line crossing one piece break THAT piece after hpShare of max life', () => {
  const world = makeWorld('BOSS-PART-SINGLE');
  const boss = addActBoss(world, 'iron_warden', 600, 360);
  boss.maxHp = 1000;
  boss.hp = 1000;
  boss.angle = 0; // looking right

  const body = BOSS_BODIES.iron_warden;
  const part0 = placeBossPart(body, body.parts[0], boss.radius, false);
  // Vertical line through part 0 (x = +46 in drawing px) misses parts 1 (x = 4) and 2 (x = 0)
  const shotAtPart0: StrikeInfo = {
    x: boss.x + part0.x,
    y: boss.y + part0.y - 160,
    dirX: 0,
    dirY: 1,
    kind: 'shot',
  };
  assert.equal(findStruckPart(boss, shotAtPart0), 0);

  const threshold = boss.maxHp * BOSS_PART_RULES.hpShare; // 130
  let dealt = 0;
  while (dealt + 40 < threshold) {
    const res = world.damageEnemy(boss, 40, 0, 0, false, shotAtPart0);
    dealt += res.finalDamage;
    assert.equal(brokenPartsOf(boss), 0, `must not break before hpShare (${dealt} < ${threshold})`);
  }

  // Final shot crosses threshold
  const remaining = Math.ceil(threshold - dealt) + 5;
  world.damageEnemy(boss, remaining, 0, 0, false, shotAtPart0);
  assert.equal(brokenPartsOf(boss), 1 << 0, 'piece 0 must break once taken >= maxHp * hpShare');
  assert.equal(isKneeling(boss), true, 'boss must kneel when piece breaks');
});

test('2) Front piece covers the piece behind it; once broken, the front piece no longer absorbs', () => {
  const world = makeWorld('BOSS-PART-OCCLUDE');
  // necrotic_hive part 0 (+50, -38) and part 1 (-50, -38) share the same y
  const boss = addActBoss(world, 'necrotic_hive', 600, 360);
  boss.maxHp = 2000;
  boss.hp = 2000;
  boss.angle = 0;

  const body = BOSS_BODIES.necrotic_hive;
  const frontPlace = placeBossPart(body, body.parts[0], boss.radius, false);
  const backPlace = placeBossPart(body, body.parts[1], boss.radius, false);
  assert.equal(frontPlace.y, backPlace.y, 'front and back pieces must be horizontally aligned');
  assert.ok(frontPlace.x > backPlace.x, 'part 0 stands in front for shots coming from the right');

  const shotFromRight: StrikeInfo = {
    x: boss.x + frontPlace.x + 200,
    y: boss.y + frontPlace.y,
    dirX: -1,
    dirY: 0,
    kind: 'shot',
  };
  assert.equal(findStruckPart(boss, shotFromRight), 0, 'front piece must cover the one behind');

  const partHp = Math.ceil(boss.maxHp * BOSS_PART_RULES.hpShare);
  // Break front piece in small hits to avoid single-hit boss clamp
  let guard = 0;
  while (brokenPartsOf(boss) === 0 && guard < 20) {
    guard += 1;
    world.damageEnemy(boss, Math.ceil(partHp / 3), 0, 0, false, shotFromRight);
  }
  assert.equal(brokenPartsOf(boss), 1 << 0, 'front piece breaks first');
  assert.equal(boss.wounds?.taken?.[1] ?? 0, 0, 'back piece absorbed zero damage while covered');

  // Stand boss back up: same shot line now reaches back piece (1)
  boss.wounds!.kneelSec = 0;
  assert.equal(findStruckPart(boss, shotFromRight), 1, 'broken front piece must no longer absorb');

  guard = 0;
  while ((brokenPartsOf(boss) & (1 << 1)) === 0 && guard < 20) {
    guard += 1;
    world.damageEnemy(boss, Math.ceil(partHp / 3), 0, 0, false, shotFromRight);
  }
  assert.equal(brokenPartsOf(boss), (1 << 0) | (1 << 1), 'back piece breaks once front is gone');
});

test('3) Breaking cancels active attack, kneels, and removes stopped attacks from pickCurrentBossAttack across all bosses/phases', () => {
  const world = makeWorld('BOSS-PART-CANCEL');
  const boss = addActBoss(world, 'iron_warden', 600, 360);
  boss.maxHp = 1000;
  boss.hp = 1000;
  boss.attackState = 'windup';
  boss.attackTimer = 0.7;
  boss.bossTelegraphKind = 'charge';
  boss.telegraphTier = 'T2';
  boss.isHeavyTelegraph = true;
  boss.damageAmount = 2;
  boss.verbState = { channelTimer: 1.2 };
  boss.vx = 180;
  boss.vy = -90;

  const part0 = placeBossPart(BOSS_BODIES.iron_warden, BOSS_BODIES.iron_warden.parts[0], boss.radius, false);
  const strike: StrikeInfo = { x: boss.x + part0.x, y: boss.y + part0.y - 120, dirX: 0, dirY: 1, kind: 'shot' };
  const brokenIdx = strikeBossPart(world, boss, boss.maxHp * BOSS_PART_RULES.hpShare + 1, strike);
  assert.equal(brokenIdx, 0);
  assert.equal(boss.attackState, 'idle', 'breaking must cancel active attack');
  assert.equal(boss.attackTimer, 0);
  assert.equal(boss.bossTelegraphKind, undefined);
  assert.equal(boss.telegraphTier, undefined);
  assert.equal(boss.isHeavyTelegraph, false);
  assert.equal(boss.verbState.channelTimer, 0);
  assert.equal(boss.vx, 0);
  assert.equal(boss.vy, 0);
  assert.equal(isKneeling(boss), true);
  assert.equal(boss.wounds?.kneelSec, BOSS_PART_RULES.kneelSec);

  // Verify pickCurrentBossAttack across all 13 act bosses, all masks 1..7, all phases 1..3, indices 0..11
  const phases: readonly BossPhase[] = [1, 2, 3];
  for (const cfg of BOSS_CATALOG) {
    const body = BOSS_BODIES[cfg.id];
    const probe = addActBoss(makeWorld(`PICK-${cfg.id}`), cfg.id);
    for (let mask = 1; mask <= 7; mask++) {
      probe.wounds = { mask, kneelSec: 0 };
      const stopped = new Set<string>();
      body.parts.forEach((p, idx) => {
        if ((mask & (1 << idx)) !== 0) {
          for (const atk of p.stops) stopped.add(atk);
        }
      });
      for (const phase of phases) {
        probe.bossPhase = phase;
        const validForPhase = cfg.phasePatterns[phase];
        for (let patIdx = 0; patIdx < 12; patIdx++) {
          probe.bossPatternIndex = patIdx;
          const picked = pickCurrentBossAttack(cfg, probe);
          assert.ok(
            validForPhase.includes(picked),
            `${cfg.id} mask=${mask} P${phase} idx=${patIdx}: "${picked}" not in phase patterns`,
          );
          assert.ok(
            !stopped.has(picked),
            `${cfg.id} mask=${mask} P${phase} idx=${patIdx}: picked stopped attack "${picked}"`,
          );
        }
      }
    }
  }
});

test('4) Boss part losses slow, tired, and blind each produce their real combat effect', () => {
  // slow: iron_warden part 1 has loss: 'slow'
  const wFast = makeWorld('BOSS-SLOW-A');
  const fastBoss = addActBoss(wFast, 'iron_warden', 640, 360);
  fastBoss.attackCooldown = 10;
  const wSlow = makeWorld('BOSS-SLOW-B');
  const slowBoss = addActBoss(wSlow, 'iron_warden', 640, 360);
  slowBoss.attackCooldown = 10;
  slowBoss.wounds = { mask: 1 << 1, kneelSec: 0 };
  assert.equal(hasBossLost(slowBoss, 'slow'), true);
  assert.equal(bossSpeedLeft(slowBoss), BOSS_PART_RULES.slowMult);
  for (let i = 0; i < 12; i++) {
    wFast.roomElapsedTime += 0.05;
    wSlow.roomElapsedTime += 0.05;
    updateBossAI(wFast, fastBoss, wFast.player, 0.05, false, Math.PI, 1);
    updateBossAI(wSlow, slowBoss, wSlow.player, 0.05, false, Math.PI, 1);
  }
  const fastSpd = Math.hypot(fastBoss.vx, fastBoss.vy);
  const slowSpd = Math.hypot(slowBoss.vx, slowBoss.vy);
  assert.ok(fastSpd > 20, 'intact boss should be moving');
  assert.ok(Math.abs(slowSpd / fastSpd - BOSS_PART_RULES.slowMult) < 0.05, `expected slow ratio ~${BOSS_PART_RULES.slowMult}, got ${slowSpd / fastSpd}`);

  // tired: iron_warden part 2 has loss: 'tired'
  const wRested = makeWorld('BOSS-TIRED-A');
  const restedBoss = addActBoss(wRested, 'iron_warden', 600, 360);
  restedBoss.attackState = 'recovery';
  restedBoss.attackTimer = 0.02;
  const wTired = makeWorld('BOSS-TIRED-B');
  const tiredBoss = addActBoss(wTired, 'iron_warden', 600, 360);
  tiredBoss.attackState = 'recovery';
  tiredBoss.attackTimer = 0.02;
  tiredBoss.wounds = { mask: 1 << 2, kneelSec: 0 };
  assert.equal(hasBossLost(tiredBoss, 'tired'), true);
  assert.equal(bossRestMult(tiredBoss), BOSS_PART_RULES.tiredMult);
  updateBossAI(wRested, restedBoss, wRested.player, 0.05, false, Math.PI, 1);
  updateBossAI(wTired, tiredBoss, wTired.player, 0.05, false, Math.PI, 1);
  assert.equal(restedBoss.attackState, 'idle');
  assert.equal(tiredBoss.attackState, 'idle');
  assert.ok(
    Math.abs(tiredBoss.attackCooldown / restedBoss.attackCooldown - BOSS_PART_RULES.tiredMult) < 0.02,
    `expected tired cooldown ratio ${BOSS_PART_RULES.tiredMult}, got ${tiredBoss.attackCooldown / restedBoss.attackCooldown}`,
  );

  // blind: voltaic_judge part 2 ('la lente') has loss: 'blind'
  const wSighted = makeWorld('BOSS-BLIND-A');
  const sightedBoss = addActBoss(wSighted, 'voltaic_judge', 600, 360);
  sightedBoss.attackState = 'windup';
  sightedBoss.bossTelegraphKind = 'cone';
  sightedBoss.telegraphDuration = 1.0;
  sightedBoss.attackTimer = 0.8;
  sightedBoss.telegraphAngle = 0.2;

  const wBlind = makeWorld('BOSS-BLIND-B');
  const blindBoss = addActBoss(wBlind, 'voltaic_judge', 600, 360);
  blindBoss.attackState = 'windup';
  blindBoss.bossTelegraphKind = 'cone';
  blindBoss.telegraphDuration = 1.0;
  blindBoss.attackTimer = 0.8;
  blindBoss.telegraphAngle = 0.2;
  blindBoss.wounds = { mask: 1 << 2, kneelSec: 0 };
  assert.equal(hasBossLost(blindBoss, 'blind'), true);

  const newAngleToPlayer = 2.1;
  updateBossAI(wSighted, sightedBoss, wSighted.player, 0.05, false, newAngleToPlayer, 1);
  updateBossAI(wBlind, blindBoss, wBlind.player, 0.05, false, newAngleToPlayer, 1);
  assert.equal(sightedBoss.telegraphAngle, newAngleToPlayer, 'sighted boss tracks player during windup');
  assert.equal(blindBoss.telegraphAngle, 0.2, 'blind boss keeps initial aim and does not correct');
});

test('4b) The Judge refills his shield until he loses the plate; then the pulse still comes, and gives nothing back', () => {
  for (const mask of [0, 1]) {
    const world = makeWorld('JUDGE-PLATE');
    const judge = addActBoss(world, 'voltaic_judge', 640, 360);
    judge.maxShield = 1000;
    judge.shield = 200;
    judge.wounds = { mask, kneelSec: 0 };
    let pulses = 0;
    world.bus.on('enemyAttack', ({ variant }) => { if (variant === 'shield_pulse') pulses += 1; });
    voltaicJudgePatterns.release({
      world, boss: judge, player: world.player, cfg: BOSS_MAP.voltaic_judge, attack: 'judge_shield_pulse', chillMult: 1,
    });
    assert.equal(pulses, 1);
    assert.equal(judge.shield, mask ? 200 : 550);
  }
});

test('5) Arena bosses downgrade to T1 when the piece with stopsTier is broken', () => {
  const arenaCases: readonly { id: ArenaBossId; phase: BossPhase; patternIdx: number; tier: 'T2' | 'T3'; partIdx: number }[] = [
    { id: 'crucible_architect', phase: 1, patternIdx: 1, tier: 'T2', partIdx: 0 },
    { id: 'crucible_architect', phase: 2, patternIdx: 0, tier: 'T3', partIdx: 1 },
    { id: 'aether_sovereign', phase: 1, patternIdx: 1, tier: 'T2', partIdx: 0 },
    { id: 'aether_sovereign', phase: 2, patternIdx: 0, tier: 'T3', partIdx: 2 },
    { id: 'rift_weaver', phase: 3, patternIdx: 0, tier: 'T2', partIdx: 0 },
    { id: 'rift_weaver', phase: 2, patternIdx: 0, tier: 'T3', partIdx: 1 },
  ];

  for (const c of arenaCases) {
    const world = makeWorld(`ARENA-TIER-${c.id}-${c.tier}`);
    const boss = spawnArenaBoss(world, c.id, { x: 600, y: 360 });
    assert.equal(BOSS_BODIES[c.id].parts[c.partIdx].stopsTier, c.tier);

    // Intact: keeps wanted tier
    assert.equal(heldBossTier(boss, c.tier), c.tier);
    boss.bossPhase = c.phase;
    boss.bossPatternIndex = c.patternIdx;
    boss.attackCooldown = 0;
    boss.attackState = 'idle';
    updateEnemyAISystem(world, idlePointer, 0.05);
    assert.equal(boss.telegraphTier, c.tier, `${c.id} intact should arm ${c.tier}`);

    // Break stopsTier piece: downgrades to T1 both via helper and via AI windup
    boss.wounds = { mask: 1 << c.partIdx, kneelSec: 0 };
    assert.equal(heldBossTier(boss, c.tier), 'T1');
    boss.attackState = 'idle';
    boss.attackTimer = 0;
    boss.telegraphTier = undefined;
    boss.attackCooldown = 0;
    boss.bossPatternIndex = c.patternIdx;
    updateEnemyAISystem(world, idlePointer, 0.05);
    assert.equal(boss.telegraphTier, 'T1', `${c.id} with ${c.tier} piece broken must downgrade to T1`);

    // Direct helper check too
    boss.attackState = 'idle';
    boss.telegraphTier = undefined;
    armHeldBossTelegraph(world, boss, c.tier, 0.9);
    assert.equal(boss.telegraphTier, 'T1');
  }
});

test('6) Nothing breaks during phaseTransitionTimer', () => {
  const world = makeWorld('BOSS-PHASE-TRANS');
  const boss = addActBoss(world, 'iron_warden', 600, 360);
  boss.maxHp = 1000;
  boss.hp = 1000;
  boss.phaseTransitionTimer = 1.0;

  const part0 = placeBossPart(BOSS_BODIES.iron_warden, BOSS_BODIES.iron_warden.parts[0], boss.radius, false);
  const strike: StrikeInfo = { x: boss.x + part0.x, y: boss.y + part0.y - 120, dirX: 0, dirY: 1, kind: 'shot' };

  // damageEnemy blocks everything during phaseTransitionTimer
  world.damageEnemy(boss, 500, 0, 0, false, strike);
  assert.equal(brokenPartsOf(boss), 0);
  assert.equal(isKneeling(boss), false);

  // Even calling strikeBossPart directly holds the piece until phaseTransitionTimer expires
  const resDuring = strikeBossPart(world, boss, boss.maxHp * BOSS_PART_RULES.hpShare + 50, strike);
  assert.equal(resDuring, -1, 'strikeBossPart must not break a piece while phaseTransitionTimer > 0');
  assert.equal(brokenPartsOf(boss), 0);
  assert.equal(isKneeling(boss), false);

  // Once transition ends, the next blow breaks it
  boss.phaseTransitionTimer = 0;
  const resAfter = strikeBossPart(world, boss, 1, strike);
  assert.equal(resAfter, 0, 'piece should break on next blow after phaseTransitionTimer clears');
  assert.equal(brokenPartsOf(boss), 1);
});

test('7) With all 3 pieces broken, every boss still attacks within 12 simulated seconds', () => {
  const dt = 0.05;
  const maxSteps = Math.ceil(12 / dt); // 240 steps = 12s

  const run12s = (world: World, boss: EnemyEntity, label: string): void => {
    boss.wounds = { mask: 0b111, kneelSec: BOSS_PART_RULES.kneelSec };
    boss.attackCooldown = 0;
    let attacked = false;
    world.bus.on('enemyAttack', () => { attacked = true; });
    for (let step = 0; step < maxSteps && !attacked; step++) {
      world.roomElapsedTime += dt;
      updateEnemyAISystem(world, idlePointer, dt);
      if (boss.attackState === 'active') attacked = true;
    }
    assert.equal(attacked, true, `${label} must still attack within 12s with all 3 pieces broken`);
  };

  for (const cfg of BOSS_CATALOG) {
    const world = makeWorld(`ALL-BROKEN-${cfg.id}`);
    const boss = addActBoss(world, cfg.id, 600, 360);
    run12s(world, boss, cfg.id);
  }
  for (const arena of ARENA_BOSS_CATALOG) {
    const world = makeWorld(`ALL-BROKEN-${arena.id}`);
    const boss = spawnArenaBoss(world, arena.id, { x: 600, y: 360 });
    run12s(world, boss, arena.id);
  }
});

test('8) Boss finisher takes exactly finisherHpShare once and drops one pickup', () => {
  const world = makeWorld('BOSS-FINISHER');
  const boss = addActBoss(world, 'iron_warden', 400, 360);
  boss.maxHp = 2000;
  boss.hp = 2000;
  boss.shield = 0;
  boss.wounds = { mask: 1, kneelSec: BOSS_PART_RULES.kneelSec };

  const expectedFinisher = Math.round(boss.maxHp * BOSS_PART_RULES.finisherHpShare); // 100
  const shotStrike: StrikeInfo = { x: 260, y: 360, dirX: 1, dirY: 0, kind: 'shot' };
  const meleeStrike: StrikeInfo = { x: 340, y: 360, dirX: 1, dirY: 0, kind: 'melee' };

  // Shot does not trigger finisher
  assert.equal(finisherDamage(boss, shotStrike), 0);
  world.pickups = [];
  const hpBeforeShot = boss.hp;
  const shotRes = world.damageEnemy(boss, 20, 0, 0, false, shotStrike);
  assert.equal(hpBeforeShot - boss.hp, shotRes.finalDamage, 'shot deals no finisher bonus');
  assert.equal(world.pickups.length, 0, 'shot drops no finisher pickup');
  assert.equal(isKneeling(boss), true, 'boss stays kneeling after a shot');

  // Melee triggers finisher once
  assert.equal(finisherDamage(boss, meleeStrike), expectedFinisher);
  const hpBeforeMelee = boss.hp;
  const meleeRes = world.damageEnemy(boss, 20, 0, 0, false, meleeStrike);
  assert.equal(
    hpBeforeMelee - boss.hp,
    meleeRes.finalDamage + expectedFinisher,
    'melee finisher must take exactly finisherHpShare on top of strike damage',
  );
  assert.equal(world.pickups.length, 1, 'boss finisher must drop exactly one pickup');
  assert.equal(isKneeling(boss), false, 'boss rises after finisher');

  // Second melee does not repeat finisher or drop another pickup
  assert.equal(finisherDamage(boss, meleeStrike), 0);
  const hpBeforeSecond = boss.hp;
  const secondRes = world.damageEnemy(boss, 20, 0, 0, false, meleeStrike);
  assert.equal(hpBeforeSecond - boss.hp, secondRes.finalDamage, 'second melee must not apply finisher again');
  assert.equal(world.pickups.length, 1, 'second melee must not drop another pickup');
});

test('9) All 16 bosses resolve their body with bossBodyIdOf when created as the game spawns them', () => {
  const resolved = new Set<BossBodyId>();

  for (const cfg of BOSS_CATALOG) {
    // 1. Direct createEnemy (as in worldSpawning.ts)
    const direct = createEnemy(1, 'boss', { x: 400, y: 300 }, 1, new SeededRng(`spawn:${cfg.id}`), {
      bossArchetype: cfg.id,
      bossName: cfg.name,
    });
    assert.equal(bossBodyIdOf(direct), cfg.id, `createEnemy(${cfg.id})`);

    // 2. Miniboss + RPG variant name mutation (as in worldSpawning.ts)
    const mini = createEnemy(2, 'boss', { x: 400, y: 300 }, 3, new SeededRng(`mini:${cfg.id}`), {
      bossArchetype: cfg.id,
      bossName: `${MINIBOSS_BALANCE.titlePrefix} · ${cfg.name}`,
    });
    applyBossVariantToBoss(mini, resolveBossVariant(3, 1, 4, true));
    assert.equal(bossBodyIdOf(mini), cfg.id, `miniboss/variant(${cfg.id})`);

    // 3. spawnRegionBoss (campaign act / region bosses)
    const world = makeWorld(`REGION-BOSS-${cfg.id}`);
    const regionBoss = spawnRegionBoss(world, cfg.id, { x: 500, y: 320 });
    assert.equal(bossBodyIdOf(regionBoss), cfg.id, `spawnRegionBoss(${cfg.id})`);

    resolved.add(cfg.id);
  }

  for (const arena of ARENA_BOSS_CATALOG) {
    const world = makeWorld(`ARENA-BOSS-${arena.id}`);
    const arenaBoss = spawnArenaBoss(world, arena.id, { x: 500, y: 320 });
    assert.equal(bossBodyIdOf(arenaBoss), arena.id, `spawnArenaBoss(${arena.id})`);
    resolved.add(arena.id);
  }

  const expectedIds = Object.keys(BOSS_BODIES) as BossBodyId[];
  assert.equal(resolved.size, 16, 'must resolve all 16 distinct boss bodies');
  assert.deepEqual([...resolved].sort(), [...expectedIds].sort());
});
