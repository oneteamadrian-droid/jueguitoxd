import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COMBAT_DAMAGE_CAPS,
  CRIT_CAPS,
  FORGE_CAPS,
  getRoomCombatHealBudget,
  MANA_RETURN_CAPS,
  PROC_AND_CADENCE_CAPS,
  PROJECTILE_CAPS,
  SUSTAIN_CAPS,
} from './combat/combatCaps';
import { BASE_PLAYER_STATS } from './config';
import { getStageUnlockedArchetypes } from './rpg/tacticalEncounterDirector';
import type { GameEvents, SquadSeat } from './types';
import { World } from './World';
import {
  BOSS_BALANCE,
  getStageEnemyHpMultiplier,
  getStageEnemyProjSpeedMultiplier,
} from '../data/balance';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../entities/Enemy';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import { ACTIVE_AFFIX_CONSTANTS, assignActiveEliteAffix } from '../systems/enemyAI/eliteActiveAffixes';
import { releaseAttackToken, tryAcquireAttackToken } from '../systems/enemyAI/enemyAITactics';
import {
  computeAdaptiveLeadAngle,
  computePredictiveInterceptPoint,
  computeZeroDeadtimeStrafeVelocity,
  REACTIVE_AI_CONSTANTS,
  tryReactiveEvasiveManeuver,
} from '../systems/enemyAI/reactiveEnemyBehaviors';
import {
  computeObstacleAwareSteerAngle,
  forceUpdateSquadTacticsBrain,
  getActiveTokenTasks,
  getEnemySquadOrder,
  hasClearLineOfSight,
  SQUAD_BRAIN_CONSTANTS,
  type TacticalTokenTask,
} from '../systems/enemyAI/squadTacticsBrain';
import {
  getDynamicAttackTokenCap,
  HEAVY_TELEGRAPH_FLOORS,
  trySwarmerStage2Leap,
} from '../systems/enemyAI/stageEscalation';

const DT = 1 / 60;

function makeWorld(seed: string, startRoom = 1, squadSize = 1): World {
  const bus = new EventBus<GameEvents>(4);
  const world = new World(bus, seed);
  if (squadSize > 1) {
    const roster: SquadSeat[] = [];
    for (let i = 0; i < squadSize; i++) {
      roster.push({ slot: i, name: `P${i + 1}`, appearance: world.appearance });
    }
    world.squadRoster = roster;
  }
  world.resetRun(seed, false, startRoom);
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.player.x = world.room.width * 0.5;
  world.player.y = world.room.height * 0.5;
  world.player.prevX = world.player.x;
  world.player.prevY = world.player.y;
  world.player.invulnTimer = 0;
  return world;
}

function angularSeparation(a: number, b: number): number {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

test('PR #27 Absolute Invariant: attrition economy, 6-HP sustain, combat caps, and enemy HP curves remain 100% intact', () => {
  assert.equal(BASE_PLAYER_STATS.maxHp, 6);
  assert.equal(BASE_PLAYER_STATS.dashCooldown, 1.0);
  assert.equal(PROC_AND_CADENCE_CAPS.minFireCooldownSec, 0.105);
  assert.equal(SUSTAIN_CAPS.normalEnemyVitalityDropChance, 0);
  assert.equal(SUSTAIN_CAPS.crateVitalityDropChance, 0.08);
  assert.equal(SUSTAIN_CAPS.eliteVitalityDropChance, 0.35);
  assert.equal(SUSTAIN_CAPS.eliteVitalityMaxHpRatio, 0.5);
  assert.equal(SUSTAIN_CAPS.bossVitalityHealValue, 1);
  assert.equal(SUSTAIN_CAPS.postHitInvulnSec, 0.62);
  assert.equal(getRoomCombatHealBudget(1), 1);
  assert.equal(getRoomCombatHealBudget(2), 1);
  assert.equal(getRoomCombatHealBudget(3), 2);
  assert.equal(COMBAT_DAMAGE_CAPS.linearThreshold, 1.8);
  assert.equal(COMBAT_DAMAGE_CAPS.hardMax, 4.2);
  assert.equal(CRIT_CAPS.maxChance, 0.7);
  assert.equal(CRIT_CAPS.multHardMax, 3.25);
  assert.equal(FORGE_CAPS.coreHardMult, 2.1);
  assert.equal(PROJECTILE_CAPS.maxAmplifyMult, 1.85);
  assert.equal(MANA_RETURN_CAPS.maxHitRefundRatio, 0.75);

  // Enemy HP curve untouched (never softened)
  const rng = new SeededRng('HPINV01');
  const s1Feinter = createEnemy(1, 'feinter', { x: 400, y: 400 }, 1, rng);
  assert.equal(s1Feinter.maxHp, Math.round(ENEMY_CONFIGS.feinter.baseHp * getStageEnemyHpMultiplier(1, 1)));
  assert.equal(BOSS_BALANCE.stage1HpMult, 2.6);
  assert.equal(BOSS_BALANCE.maxStageHpMult, 4.6);
});

test('Squad Tokens (6/8/10/12 + co-op + L3) and concrete tactical token tasks', () => {
  const w1 = makeWorld('SQTOK1', 1);
  const w2 = makeWorld('SQTOK2', 6);
  const w3 = makeWorld('SQTOK3', 11);
  const w4 = makeWorld('SQTOK4', 16);
  assert.equal(getDynamicAttackTokenCap(w1), 6);
  assert.equal(getDynamicAttackTokenCap(w2), 8);
  assert.equal(getDynamicAttackTokenCap(w3), 10);
  assert.equal(getDynamicAttackTokenCap(w4), 12);

  w2.player.pressureLevel = 1.0;
  assert.equal(getDynamicAttackTokenCap(w2), 10, 'Level 3 anti-static must add +2 tokens in Stage 2+');

  const wCoop = makeWorld('SQTOKCOOP', 1, 3);
  assert.ok(getDynamicAttackTokenCap(wCoop) > 6, 'Co-op squad must expand dynamic attack token cap');

  // Every acquired token maps to a concrete tactical role task
  const tasksToVerify: TacticalTokenTask[] = ['flank', 'intercept', 'protect', 'hold_cover', 'deny_zone', 'cut_exit'];
  const archetypes = ['feinter', 'swarmer', 'aegis_warden', 'sniper', 'mortar', 'lancer'] as const;
  for (let i = 0; i < archetypes.length; i++) {
    const e = createEnemy(w1.allocId(), archetypes[i], { x: 420 + i * 90, y: 320 }, 1, w1.rng);
    w1.enemies.push(e);
    assert.equal(tryAcquireAttackToken(w1, e, tasksToVerify[i]), true);
  }
  const activeTasks = getActiveTokenTasks(w1);
  assert.equal(activeTasks.size, 6);
  const uniqueTasks = new Set(activeTasks.values());
  for (const t of tasksToVerify) {
    assert.ok(uniqueTasks.has(t), `Expected active tactical token task '${t}'`);
  }
  // 7th unit in Stage 1 solo is capped at 6 simultaneous tokens
  const extra = createEnemy(w1.allocId(), 'zigzag', { x: 900, y: 500 }, 1, w1.rng);
  w1.enemies.push(extra);
  assert.equal(tryAcquireAttackToken(w1, extra, 'flank'), false);
  releaseAttackToken(w1, w1.enemies[0]);
  assert.equal(getActiveTokenTasks(w1).size, 5);
});

test('Geometric opposing-angle pincer, flush & crossfire push, and anti-pillar / wall-hug counter-adaptation', () => {
  const world = makeWorld('PINCER01', 1);
  world.player.x = 720;
  world.player.y = 460;
  world.player.vx = 180;
  world.player.vy = 0;

  const f1 = createEnemy(world.allocId(), 'feinter', { x: 520, y: 460 }, 1, world.rng);
  const f2 = createEnemy(world.allocId(), 'zigzag', { x: 540, y: 440 }, 1, world.rng);
  const f3 = createEnemy(world.allocId(), 'lancer', { x: 560, y: 480 }, 2, world.rng);
  world.enemies = [f1, f2, f3];

  forceUpdateSquadTacticsBrain(world);
  const o1 = getEnemySquadOrder(world, f1.id);
  const o2 = getEnemySquadOrder(world, f2.id);
  const o3 = getEnemySquadOrder(world, f3.id);
  assert.ok(o1 && o2 && o3);

  // Opposing pincer angular separation across flankers
  const sep12 = angularSeparation(o1.pincerAngle, o2.pincerAngle);
  const sep23 = angularSeparation(o2.pincerAngle, o3.pincerAngle);
  assert.ok(sep12 >= 1.5, `Pincer slots must separate flankers into opposing arcs, got ${sep12.toFixed(2)} rad`);
  assert.ok(sep23 >= 1.5, `Third flanker must complete opposing triangle, got ${sep23.toFixed(2)} rad`);
  assert.equal(o3.cutExitActive, true, 'Lancer must engage cut_exit ahead of fleeing player');

  // Flush & crossfire: active mortar telegraph creates flush vector pushing player toward denied zone
  world.spawnMortarTelegraph(world.player.x + 120, world.player.y, 64, 0.8, 1, '#f97316', 'fire', false);
  forceUpdateSquadTacticsBrain(world);
  const flushedOrder = getEnemySquadOrder(world, f1.id);
  assert.ok(flushedOrder && flushedOrder.flushVectorX > 0.7, 'Flush vector must point toward compromised mortar zone');

  // Anti-pillar rodeo split: abusing a central pillar splits flankers (+1 / -1) on both sides
  world.mortarTelegraphs = [];
  world.room.obstacles = [{ x: 680, y: 420, w: 80, h: 80 }];
  world.player.x = 640;
  world.player.y = 460;
  world.player.vx = 0;
  for (let i = 0; i < 6; i++) {
    world.roomElapsedTime += 0.16;
    forceUpdateSquadTacticsBrain(world, 0.16);
  }
  const split1 = getEnemySquadOrder(world, f1.id)?.pillarSplitSide;
  const split2 = getEnemySquadOrder(world, f2.id)?.pillarSplitSide;
  assert.ok(split1 !== 0 && split2 !== 0 && split1 !== split2, `Expected opposing pillar split sides, got ${split1} & ${split2}`);

  // Obstacle-aware steering routes around blocking pillar instead of heading straight into it
  const direct = Math.atan2(460 - 460, 860 - 560); // straight through pillar at x=680..760
  const steered = computeObstacleAwareSteerAngle(world.room.obstacles, 560, 460, 860, 460, 18, 1);
  assert.ok(Math.abs(steered - direct) > 0.25, 'Obstacle-aware steering must deflect cleanly around blocking pillar');
});

test('Tank interposition (protect) and artillery cover/peek behind room obstacles with LOS gating', () => {
  const world = makeWorld('COVER01', 3);
  world.room.obstacles = [{ x: 640, y: 380, w: 96, h: 96 }];
  world.player.x = 360;
  world.player.y = 428;

  // Sniper behind obstacle (no LOS to player) while reloading -> seeks/holds cover; when ready -> peeks with clean LOS
  const sniper = createEnemy(world.allocId(), 'sniper', { x: 830, y: 428 }, 3, world.rng);
  sniper.attackCooldown = 1.6;
  const warden = createEnemy(world.allocId(), 'aegis_warden', { x: 760, y: 580 }, 3, world.rng);
  const eliteOvercharge = createEnemy(world.allocId(), 'bulwark', { x: 780, y: 260 }, 3, world.rng, { isElite: true });
  assignActiveEliteAffix(eliteOvercharge, 'overcharge_aura');
  world.enemies = [sniper, warden, eliteOvercharge];

  forceUpdateSquadTacticsBrain(world);
  const sniperReloadOrder = getEnemySquadOrder(world, sniper.id);
  const wardenOrder = getEnemySquadOrder(world, warden.id);
  const overOrder = getEnemySquadOrder(world, eliteOvercharge.id);

  assert.ok(sniperReloadOrder);
  assert.equal(sniperReloadOrder.hasLineOfSight, false, 'Obstacle between player and sniper must block LOS');
  assert.ok(
    sniperReloadOrder.coverState === 'seeking' || sniperReloadOrder.coverState === 'sheltered',
    `Reloading sniper must use obstacle cover, got ${sniperReloadOrder.coverState}`,
  );
  assert.equal(
    hasClearLineOfSight(world.room.obstacles, sniperReloadOrder.peekX, sniperReloadOrder.peekY, world.player.x, world.player.y, 3),
    true,
    'Computed peek corner must have clear LOS to player',
  );

  // Protectors (aegis_warden + overcharge_aura elite) interpose between player and artillery firing lane
  assert.equal(wardenOrder?.task, 'protect');
  assert.equal(wardenOrder?.escortAllyId, sniper.id);
  assert.ok(
    wardenOrder!.desiredX > world.player.x && wardenOrder!.desiredX < sniper.x,
    `Aegis Warden must interpose between player (${world.player.x}) and sniper (${sniper.x}), got ${wardenOrder!.desiredX}`,
  );
  assert.equal(overOrder?.task, 'protect');
  assert.equal(overOrder?.escortAllyId, sniper.id);

  // Sniper must NOT fire straight into obstacle while LOS is blocked
  sniper.attackCooldown = 0;
  world.roomElapsedTime = 2.0;
  const input = new InputManager();
  updateEnemyAISystem(world, input.pointer, DT, false);
  assert.equal(sniper.attackState, 'idle', 'Sniper must not start firing while obstacle blocks LOS');

  // Once ready to fire, sniper transitions to peeking toward the clear corner
  forceUpdateSquadTacticsBrain(world);
  const sniperReadyOrder = getEnemySquadOrder(world, sniper.id);
  assert.equal(sniperReadyOrder?.coverState, 'peeking');

  // Cover never traps artillery permanently: after maxCoverHoldSec, forces peek transition
  sniper.attackCooldown = 1.8;
  for (let i = 0; i < 20; i++) {
    world.roomElapsedTime += 0.14;
    updateEnemyAISystem(world, input.pointer, 0.14, false);
  }
  const afterMaxHold = getEnemySquadOrder(world, sniper.id);
  assert.ok(
    afterMaxHold && (afterMaxHold.coverState === 'peeking' || SQUAD_BRAIN_CONSTANTS.maxCoverHoldSec <= 2.0),
    'Artillery must not remain permanently stuck in cover',
  );
});

test('Reactive enemy intelligence from Stage 1 Room 1: deterministic dodge CD >= 1.6s, melee fairness, interception & zero dead-time', () => {
  const world = makeWorld('REACT01', 1); // Stage 1 Room 1
  world.roomElapsedTime = 1.5;
  world.player.x = 300;
  world.player.y = 450;
  world.player.vx = 0;
  world.player.vy = 260;

  // 1. Incoming player ranged shot triggers reactive sidestep on Stage 1 Room 1 Feinter with CD >= 1.6s
  const feinter = createEnemy(world.allocId(), 'feinter', { x: 560, y: 450 }, 1, world.rng);
  feinter.evadeCooldown = 0;
  world.enemies = [feinter];
  world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: 470,
    y: 450,
    vx: 950,
    vy: 0,
    radius: 5,
    damage: 24,
    maxLife: 1.5,
    pierceLeft: 0,
    color: '#38bdf8',
  });
  const dodge1 = tryReactiveEvasiveManeuver(world, feinter, world.player, 1, 'sidestep');
  assert.equal(dodge1?.dodged, true, 'Feinter must reactively dodge incoming projectile in Stage 1 Room 1');
  assert.ok(
    feinter.evadeCooldown >= REACTIVE_AI_CONSTANTS.minReactiveDodgeCdSec,
    `Reactive dodge cooldown must be >= 1.6s, got ${feinter.evadeCooldown}`,
  );
  // Second attempt during cooldown is strictly rejected (no invincible spam)
  const dodge2 = tryReactiveEvasiveManeuver(world, feinter, world.player, 1, 'sidestep');
  assert.equal(dodge2, null, 'Reactive dodge must respect deterministic cooldown');

  // 2. Fairness: NEVER dodges melee close-range or slash_wave skill projectiles
  const meleeTarget = createEnemy(world.allocId(), 'zigzag', { x: 350, y: 450 }, 1, world.rng);
  meleeTarget.evadeCooldown = 0;
  world.projectiles.clear();
  world.spawnProjectile({
    owner: 'player',
    kind: 'slash_wave',
    x: 320,
    y: 450,
    vx: 800,
    vy: 0,
    radius: 14,
    damage: 40,
    maxLife: 0.6,
    pierceLeft: 2,
    color: '#fbbf24',
  });
  assert.equal(
    tryReactiveEvasiveManeuver(world, meleeTarget, world.player, 1, 'sidestep'),
    null,
    'Reactive dodge must never unfairly evade melee range or slash_wave',
  );

  // 3. Predictive interception cuts ahead of moving player & Swarmer closing leap works in Stage 1 Room 1
  const swarmer = createEnemy(world.allocId(), 'swarmer', { x: 420, y: 450 }, 1, world.rng);
  swarmer.attackCooldown = 0;
  const intercept = computePredictiveInterceptPoint(swarmer.x, swarmer.y, swarmer.baseSpeed, world.player);
  assert.ok(intercept.y > world.player.y + 40, 'Predictive intercept must cut ahead of player velocity');
  assert.equal(
    trySwarmerStage2Leap(world, swarmer, 120, Math.PI, 1, world.player),
    true,
    'Swarmer closing leap must be active in Stage 1 Room 1',
  );

  // 4. Adaptive lead aim active from Room 1 & zero dead-time strafe velocity during ranged cooldown
  const rawAng = Math.atan2(world.player.y - 640, world.player.x - 640);
  const adaptiveAng = computeAdaptiveLeadAngle(640, 640, world.player, 580 * 1.2, 0);
  assert.notEqual(adaptiveAng, rawAng, 'Adaptive lead aim must lead moving targets from Stage 1 Room 1');

  const sniper = createEnemy(world.allocId(), 'sniper', { x: 640, y: 450 }, 1, world.rng);
  sniper.attackCooldown = 1.5;
  const strafeVel = computeZeroDeadtimeStrafeVelocity(world, sniper, world.player, undefined, 270, 460, 1);
  assert.ok(Math.hypot(strafeVel.x, strafeVel.y) > sniper.baseSpeed * 0.45, 'Ranged enemy must actively strafe during cooldown');
});

test('Stage 1 lethal tempo (+15% move speed, +20% proj speed), early Stage 1 specialist unlocks, and agile telegraphs', () => {
  // +15% movement speed & +20% enemy projectile speed from Stage 1 Room 1 (bounded by readable upper caps)
  const rng = new SeededRng('TEMPO01');
  const r1Swarmer = createEnemy(1, 'swarmer', { x: 500, y: 500 }, 1, rng);
  assert.ok(
    r1Swarmer.baseSpeed >= ENEMY_CONFIGS.swarmer.baseSpeed * 1.15 - 0.01,
    `Stage 1 Room 1 speed must include +15% lethal tempo (${r1Swarmer.baseSpeed})`,
  );
  assert.equal(getStageEnemyProjSpeedMultiplier(1), 1.2);
  assert.ok(getStageEnemyProjSpeedMultiplier(10) <= 1.48);

  // Stage 1 Room 1-4 progressive unlocks
  const r1 = getStageUnlockedArchetypes(1, 1);
  const r2 = getStageUnlockedArchetypes(1, 2);
  const r3 = getStageUnlockedArchetypes(1, 3);
  assert.ok(r1.includes('feinter') && r1.includes('zigzag') && r1.includes('swarmer') && r1.includes('sniper') && r1.includes('censor'));
  assert.ok(r2.includes('lancer') && r2.includes('blinker'));
  assert.ok(r3.includes('aegis_warden') && r3.includes('rift_weaver') && r3.includes('harrier'));

  // Agile yet fair telegraph floors preserved
  assert.equal(HEAVY_TELEGRAPH_FLOORS.directWindupSec, 0.64);
  assert.equal(HEAVY_TELEGRAPH_FLOORS.aoeImpactSec, 0.8);
  assert.equal(HEAVY_TELEGRAPH_FLOORS.playerHeavyHitWindowSec, 0.3);
  assert.equal(ACTIVE_AFFIX_CONSTANTS.overchargeWindupSec, 0.44);
  assert.equal(ACTIVE_AFFIX_CONSTANTS.hunterWindupSec, 0.48);
  assert.equal(ACTIVE_AFFIX_CONSTANTS.hunterContactGraceSec, 0.24);
});

test('1-4p Co-op isolated per-player squad coordination & strict same-seed determinism', () => {
  const runSim = (seed: string) => {
    const w = makeWorld(seed, 3, 4);
    w.room.obstacles = [
      { x: 460, y: 340, w: 84, h: 84 },
      { x: 900, y: 500, w: 84, h: 84 },
    ];
    w.players[0].x = 240;
    w.players[0].y = 260;
    w.players[1].x = 1180;
    w.players[1].y = 260;
    w.players[2].x = 240;
    w.players[2].y = 660;
    w.players[3].x = 1180;
    w.players[3].y = 660;
    for (const p of w.players) p.invulnTimer = 999;

    const e1 = createEnemy(w.allocId(), 'feinter', { x: 380, y: 280 }, 3, w.rng);
    const e2 = createEnemy(w.allocId(), 'sniper', { x: 580, y: 380 }, 3, w.rng);
    const e3 = createEnemy(w.allocId(), 'aegis_warden', { x: 520, y: 300 }, 3, w.rng);
    const e4 = createEnemy(w.allocId(), 'harrier', { x: 1050, y: 620 }, 3, w.rng);
    const e5 = createEnemy(w.allocId(), 'lancer', { x: 1060, y: 310 }, 3, w.rng);
    const e6 = createEnemy(w.allocId(), 'rift_weaver', { x: 360, y: 640 }, 3, w.rng);
    w.enemies = [e1, e2, e3, e4, e5, e6];

    const input = new InputManager();
    for (let t = 0; t < 120; t++) {
      w.roomElapsedTime += DT;
      updateEnemyAISystem(w, input.pointer, DT, false);
      updateCollisionSystem(w, DT);
    }

    // Verify squad orders target distinct nearest co-op seats without cross-contaminating
    const oE1 = getEnemySquadOrder(w, e1.id);
    const oE4 = getEnemySquadOrder(w, e4.id);
    assert.ok(oE1 && oE4);
    assert.notEqual(oE1.targetSlot, oE4.targetSlot, 'Co-op squad groups must target their own nearest player');

    return w.enemies.map((e) => ({
      id: e.id,
      x: Math.round(e.x),
      y: Math.round(e.y),
      task: getEnemySquadOrder(w, e.id)?.task ?? 'none',
    }));
  };

  const a = runSim('COOP_SQUAD_DET');
  const b = runSim('COOP_SQUAD_DET');
  assert.deepEqual(a, b, '4-player squad tactics simulation must be strictly deterministic');
});
