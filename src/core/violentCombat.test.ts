import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENA_CONFIG, BASE_PLAYER_STATS } from './config';
import { BOSS_BALANCE } from '../data/balance';
import { FEEL } from '../data/feel';
import type { EnemyArchetype, GameEvents, SquadSeat } from './types';
import { World } from './World';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import {
  dispatchRelentlessEnemyPattern,
  fireCoverFlushRicochetPattern,
  fireCrossBurstPattern,
  fireDelayedRingPattern,
  fireMovingGapWallPattern,
  fireStaggeredFanPattern,
} from '../systems/enemyAI/relentlessHuntPatterns';
import {
  forceUpdateSquadTacticsBrain,
  getEnemySquadOrder,
} from '../systems/enemyAI/squadTacticsBrain';
import { getDynamicAttackTokenCap } from '../systems/enemyAI/stageEscalation';
import { executeMeleeSlash, updateWeaponSystem } from '../systems/WeaponSystem';
import {
  computeHeatScaledManaCost,
  getWeaponCommitmentProfile,
  MP_ECONOMY_CONFIG,
  PARRY_CONFIG,
  PASSIVE_PROC_DAMAGE_SCALE,
  scalePassiveProcDamage,
} from '../systems/weapons/combatCommitmentAndParry';

const DT = 1 / 60;

function makeArena(seed: string, room = 1, squadSize = 1): World {
  const bus = new EventBus<GameEvents>(4);
  const world = new World(bus, seed);
  if (squadSize > 1) {
    const roster: SquadSeat[] = [];
    for (let i = 0; i < squadSize; i++) {
      roster.push({ slot: i, name: `P${i + 1}`, appearance: world.appearance });
    }
    world.squadRoster = roster;
  }
  world.resetRun(seed, false, room);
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

test('Pillar 1: Ranged shots grant 0 MP, continuous fire builds trigger heat (+65% MP) and runs dry fast, while pause/cover & melee recover MP', () => {
  const world = makeArena('MP_ECON01', 1);
  const input = new InputManager();
  world.player.aimAngle = 0;
  input.setVirtualAim(1, 0, true);

  // Target directly in front to verify hits NEVER refund ranged MP
  const target = createEnemy(world.allocId(), 'bulwark', { x: world.player.x + 120, y: world.player.y }, 1, world.rng);
  target.hp = 5000;
  target.maxHp = 5000;
  target.shield = 0;
  world.enemies = [target];

  // Hold fire continuously for 2.6s -> trigger heat climbs to 1.0 (+65% MP cost) and empties MP!
  let maxHeatSeen = 0;
  let peakCostSeen = 0;
  let shotsCounted = 0;
  for (let f = 0; f < 156; f++) {
    const before = world.shotsFired;
    updateWeaponSystem(world, input, DT);
    updateCollisionSystem(world, DT);
    maxHeatSeen = Math.max(maxHeatSeen, world.player.triggerHeat ?? 0);
    peakCostSeen = Math.max(peakCostSeen, computeHeatScaledManaCost(world.player, 'flick', 8));
    if (world.shotsFired > before) shotsCounted += 1;
  }

  assert.ok(shotsCounted >= 6 && shotsCounted <= 11, `Continuous fire must run dry quickly, fired ${shotsCounted} shots`);
  assert.ok(maxHeatSeen >= 0.85, `Trigger heat must escalate near max under sustained fire, got ${maxHeatSeen}`);
  assert.ok(peakCostSeen >= 12, `Heated flick MP cost must surge up to ~+65% (>=12), got ${peakCostSeen}`);
  assert.ok(world.player.mana < 13, `Holding 1 button must exhaust MP rapidly, remaining=${world.player.mana}`);

  // Release trigger: heat dissipates cleanly (~0.55s) and NO passive regen happens before 0.85s pause
  input.setVirtualAim(0, 0, false);
  const manaAtRelease = world.player.mana;
  for (let f = 0; f < 45; f++) {
    updateWeaponSystem(world, input, DT);
  }
  assert.equal(world.player.mana, manaAtRelease, 'MP must NOT passively regenerate before 0.85s tactical pause');
  assert.ok((world.player.triggerHeat ?? 1) < 0.25, 'Trigger heat must cool quickly after releasing fire');

  // Continuing pause past 0.85s restores MP; sheltering near cover restores faster than running in the open
  for (let f = 0; f < 60; f++) {
    updateWeaponSystem(world, input, DT);
  }
  const manaAfterOpenPause = world.player.mana;
  assert.ok(manaAfterOpenPause > manaAtRelease + 6, 'Pausing >0.85s must trigger controlled tactical MP recovery');

  // Compare open moving vs near-cover regen rate
  const wOpen = makeArena('MP_OPEN', 1);
  const wCover = makeArena('MP_COV', 1);
  wOpen.player.mana = 20;
  wOpen.player.manaSpendPauseSec = MP_ECONOMY_CONFIG.pauseDelaySec;
  wOpen.player.vx = 240;
  wCover.player.mana = 20;
  wCover.player.manaSpendPauseSec = MP_ECONOMY_CONFIG.pauseDelaySec;
  wCover.room.obstacles = [{ x: wCover.player.x + 22, y: wCover.player.y - 30, w: 64, h: 64 }];
  const idleIn = new InputManager();
  for (let f = 0; f < 60; f++) {
    updateWeaponSystem(wOpen, idleIn, DT);
    updateWeaponSystem(wCover, idleIn, DT);
  }
  assert.ok(
    wCover.player.mana > wOpen.player.mana + 5,
    `Cover pause regen (${wCover.player.mana.toFixed(1)}) must beat open-moving regen (${wOpen.player.mana.toFixed(1)})`,
  );

  // Risky melee hit grants exact +14 MP
  const wMelee = makeArena('MP_MELEE', 1);
  wMelee.player.mana = 10;
  wMelee.player.aimAngle = 0;
  const foe = createEnemy(wMelee.allocId(), 'feinter', { x: wMelee.player.x + 55, y: wMelee.player.y }, 1, wMelee.rng);
  wMelee.enemies = [foe];
  assert.equal(executeMeleeSlash(wMelee), true);
  assert.equal(wMelee.player.mana, 10 + MP_ECONOMY_CONFIG.meleeHitManaGain);
});

test('Pillar 2: Strict 0.16s Parry reflects at 1.75x with guaranteed crit + +28 MP + -0.45s dash + chain reset, while missing applies 0.78s CD', () => {
  assert.equal(PARRY_CONFIG.windowSec, 0.16);
  assert.equal(PARRY_CONFIG.missCooldownSec, 0.78);
  assert.equal(FEEL.hitstop.parry, 0.065);

  const world = makeArena('PARRY01', 1);
  const input = new InputManager();
  world.player.mana = 20;
  world.player.dashCooldownTimer = 0.9;
  world.player.aimAngle = 0;

  // 1. Whiffing melee with no bullet opens 0.16s window and enters 0.78s parryCooldown upon expiry
  assert.equal(executeMeleeSlash(world), true);
  assert.ok((world.player.parryWindowTimer ?? 0) > 0.15 && (world.player.parryWindowTimer ?? 0) <= 0.16);
  for (let f = 0; f < 11; f++) {
    updateWeaponSystem(world, input, DT);
  }
  assert.equal(world.player.parryWindowTimer, 0);
  assert.ok((world.player.parryCooldown ?? 0) >= 0.72, `Missed parry must apply 0.78s cooldown, got ${world.player.parryCooldown}`);

  // 2. While parryCooldown > 0, melee still hits enemies but does NOT block/reflect bullets!
  world.player.meleeCooldownTimer = 0;
  const target = createEnemy(world.allocId(), 'feinter', { x: world.player.x + 60, y: world.player.y }, 1, world.rng);
  const hpBefore = target.hp;
  world.enemies = [target];
  const unblockedBullet = world.spawnProjectile({
    owner: 'enemy',
    x: world.player.x + 44,
    y: world.player.y,
    vx: -300,
    vy: 0,
    radius: 6,
    damage: 1,
    maxLife: 2,
    pierceLeft: 0,
    color: '#f43f5e',
  });
  assert.equal(executeMeleeSlash(world), true);
  assert.ok(target.hp < hpBefore, 'Melee during parry cooldown must still damage enemies');
  assert.equal(unblockedBullet.owner, 'enemy', 'Melee during parry cooldown must NOT block enemy bullets');
  assert.equal(world.player.parryWindowTimer, 0);

  // 3. Wait for parryCooldown to expire, then execute a Perfect Parry inside the 0.16s window!
  world.projectiles.clear();
  for (let f = 0; f < 55; f++) {
    updateWeaponSystem(world, input, DT);
  }
  assert.equal(world.player.parryCooldown, 0);
  world.player.meleeCooldownTimer = 0;
  world.player.mana = 20;
  world.player.dashCooldownTimer = 0.8;

  const incoming = world.spawnProjectile({
    owner: 'enemy',
    x: world.player.x + 76,
    y: world.player.y,
    vx: -400,
    vy: 0,
    radius: 6,
    damage: 1,
    maxLife: 2,
    pierceLeft: 0,
    color: '#f43f5e',
  });
  // Place enemy downrange to verify reflected bolt scores guaranteed crit
  const shooter = createEnemy(world.allocId(), 'sniper', { x: world.player.x + 190, y: world.player.y }, 1, world.rng);
  shooter.shield = 0;
  shooter.reflexWindowTimer = 0;
  world.enemies = [shooter];
  let sawCritHit = false;
  world.bus.on('enemyHit', ({ isReflexCrit }) => {
    if (isReflexCrit) sawCritHit = true;
  });

  // Swing slightly before bullet reaches close range; bullet enters arc within 0.16s window
  assert.equal(executeMeleeSlash(world), true);
  for (let f = 0; f < 4; f++) {
    updateWeaponSystem(world, input, DT);
    updateCollisionSystem(world, DT);
  }

  assert.equal(incoming.owner, 'player', 'Timed parry must reflect enemy bullet');
  assert.equal(incoming.parryReflected, true);
  assert.ok(Math.hypot(incoming.vx, incoming.vy) >= 400 * 1.74, 'Reflected projectile must accelerate to 1.75x speed');
  assert.ok(world.player.mana >= 48, `Perfect parry must grant +28 MP (expected >=48, got ${world.player.mana})`);
  assert.ok(world.player.dashCooldownTimer <= 0.36, `Perfect parry must cut dash CD by 0.45s, got ${world.player.dashCooldownTimer}`);

  // Let parry window finish -> parryCooldown stays 0 (chain-parry ready!)
  for (let f = 0; f < 14; f++) {
    updateWeaponSystem(world, input, DT);
    updateCollisionSystem(world, DT);
  }
  assert.equal(world.player.parryCooldown, 0, 'Successful parry must reset parryCooldown for chaining');
  assert.equal(sawCritHit, true, 'Reflected parry projectile must trigger guaranteed crit respecting combatCaps');
});

test('Pillar 3: Anti-1-shot enemy durability (~2.3x HP), denser Stage 1 Room 1 squads, 8/10/14/16 tokens, 5 geometric patterns & zero hold_cover', () => {
  // 1. Fresh Stage 1 Room 1 combat spawn: denser squad (>=7) and zero 1-shots by base weapon
  const world = new World(new EventBus<GameEvents>(4), 'HUNT_R1');
  world.resetRun('HUNT_R1', false, 1);
  assert.ok(world.enemies.length >= 7, `Stage 1 Room 1 must spawn denser squad (>=7), got ${world.enemies.length}`);
  assert.equal(getDynamicAttackTokenCap(world), 8);

  const normalArchs: EnemyArchetype[] = [
    'swarmer', 'feinter', 'zigzag', 'sniper', 'censor', 'lancer', 'blinker', 'bulwark', 'mortar', 'aegis_warden', 'rift_weaver', 'harrier',
  ];
  for (const arch of normalArchs) {
    const e = createEnemy(999, arch, { x: 500, y: 400 }, 1, new SeededRng(`HP-${arch}`));
    assert.ok(
      e.maxHp > BASE_PLAYER_STATS.flickDamage * 3,
      `${arch} (${e.maxHp} HP) must require >=4 starter flick shots (zero 1-shots)`,
    );
    assert.ok(
      e.maxHp > BASE_PLAYER_STATS.shotgunDamage * BASE_PLAYER_STATS.shotgunPellets,
      `${arch} (${e.maxHp} HP) must survive a single base shotgun blast`,
    );
  }
  assert.equal(BOSS_BALANCE.singleHitMaxHpRatio, 0.14, 'Boss 14% single-hit clamp must remain untouched');

  // 2. All 5 geometric bullet patterns spawn valid deterministic projectiles including 1-bounce cover flush!
  const pWorld = makeArena('PATTERNS01', 1);
  const caster = createEnemy(pWorld.allocId(), 'sniper', { x: 400, y: 400 }, 1, pWorld.rng);
  pWorld.player.x = 760;
  pWorld.player.y = 400;
  pWorld.enemies = [caster];

  assert.equal(fireStaggeredFanPattern(pWorld, caster, 0, 400, 5, 0.6, '#f43f5e'), 5);
  assert.equal(fireMovingGapWallPattern(pWorld, caster, 0, 400, 6, 0.9, 1, '#ec4899'), 5); // 6 slots minus 1 moving gap = 5
  assert.equal(fireDelayedRingPattern(pWorld, caster, 320, 8, 0, '#38bdf8'), 8);
  assert.equal(fireCrossBurstPattern(pWorld, caster, 0, 380, false, '#f97316'), 4);

  pWorld.projectiles.clear();
  const flushCount = fireCoverFlushRicochetPattern(pWorld, caster, pWorld.player, 420, '#fbbf24');
  assert.ok(flushCount >= 2);
  let bouncedEnemyShot = false;
  pWorld.projectiles.forEachActive((proj) => {
    assert.equal(proj.bouncesLeft, 1, 'Cover-flush bank shot must have 1 wall bounce');
    proj.x = ARENA_CONFIG.wallThickness + 2;
    proj.vx = -420;
    proj.vy = 80;
  });
  updateCollisionSystem(pWorld, DT);
  pWorld.projectiles.forEachActive((proj) => {
    if (proj.owner === 'enemy' && proj.bouncesLeft === 0 && proj.vx > 0) bouncedEnemyShot = true;
  });
  assert.equal(bouncedEnemyShot, true, 'Enemy cover-flush projectile must physically bounce off arena wall');

  // 3. Squad brain assigns press_hunt / flush_cover (never passive hold_cover)
  pWorld.player.coverLingerSec = 1.8;
  forceUpdateSquadTacticsBrain(pWorld);
  const order = getEnemySquadOrder(pWorld, caster.id);
  assert.ok(order && order.task === 'flush_cover');
  const volley = dispatchRelentlessEnemyPattern(pWorld, caster, pWorld.player, 0, 1.2, false, 1);
  assert.equal(volley.pattern, 'cover_flush_ricochet');
});

test('Pillar 4: Weapon commitment profiles, passive proc restraint (-35%), determinism & 4p co-op isolation', () => {
  assert.equal(getWeaponCommitmentProfile('flick').family, 'rapid');
  assert.equal(getWeaponCommitmentProfile('shotgun').family, 'heavy');
  assert.equal(getWeaponCommitmentProfile('sniper').family, 'precision');
  assert.equal(getWeaponCommitmentProfile('reaper_scythe').family, 'melee');
  assert.equal(PASSIVE_PROC_DAMAGE_SCALE, 0.65);
  assert.equal(scalePassiveProcDamage(100), 65);

  const runCoopDet = (seed: string) => {
    const w = makeArena(seed, 2, 4);
    for (let i = 0; i < w.players.length; i++) {
      w.players[i].x = 320 + i * 240;
      w.players[i].y = 420;
      w.players[i].invulnTimer = 999;
    }
    w.enemies = [
      createEnemy(w.allocId(), 'feinter', { x: 420, y: 260 }, 2, w.rng),
      createEnemy(w.allocId(), 'sniper', { x: 960, y: 260 }, 2, w.rng),
      createEnemy(w.allocId(), 'censor', { x: 680, y: 660 }, 2, w.rng),
    ];
    const input = new InputManager();
    for (let t = 0; t < 90; t++) {
      w.roomElapsedTime += DT;
      updateEnemyAISystem(w, input.pointer, DT, false);
      updateCollisionSystem(w, DT);
    }
    return w.enemies.map((e) => ({ id: e.id, x: Math.round(e.x), y: Math.round(e.y), hp: e.hp }));
  };

  assert.deepEqual(runCoopDet('VIOLENT_DET'), runCoopDet('VIOLENT_DET'), '4-player violent combat must be strictly deterministic');
});
