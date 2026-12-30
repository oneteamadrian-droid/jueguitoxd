import assert from 'node:assert/strict';
import test from 'node:test';
import { BASE_PLAYER_STATS, BIOME_PALETTES } from '../core/config';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { ARENA_BOSS_CATALOG, ARENA_BOSS_PARAMS } from '../data/arenaBosses';
import { FEEL } from '../data/feel';
import { ACT1_LAMP_AMBER_HEX, isDangerHue } from '../data/visualPalette';
import { AETHER_SOVEREIGN_BOSS_DEF, AETHER_SOVEREIGN_PARAMS } from '../data/voltaicEntities';
import { ALL_WEAPON_IDS } from '../data/weapons';
import {
  getCombatRecoilPx,
  getWeaponImpact,
  MELEE_IMPACT_PROFILE,
  PARRY_IMPACT_PROFILE,
  resolveWeaponImpactHitstopSec,
  WEAPON_IMPACT_TABLE,
} from '../data/weaponImpactTable';
import { EventBus } from '../engine/EventBus';
import { createEnemy } from '../entities/Enemy';
import {
  createCombatRemainsState,
  MAX_BLOOD_STAINS_HIGH,
  MAX_COVER_CHIPS_HIGH,
  MAX_FALLEN_IMPRINTS_HIGH,
  stampBloodSpray,
  stampCoverWearChip,
  stampFallenEnemyRemains,
  archiveRemains,
  pickWound,
  resetCombatRemainsState,
  restoreRemains,
} from '../renderer/layers/combatRemainsLayer';
import {
  ACTIVE_RELOAD_CONFIG,
  consumeEmpoweredRound,
  evaluateRiftDoubleBeat,
  getActiveReloadState,
  tickActiveReload,
  triggerActiveReloadPress,
} from './activeReload';
import { spendRound } from './ammo';
import {
  createCameraMoodState,
  isDodgeableAttackActive,
  resolveCameraMoodTarget,
  stepCameraMood,
} from './cameraMood';
import { MOVEMENT_FEEL, recordDashLaunchFeel, stepMovementInertia } from './movementFeel';
import {
  getReducedViolencePreference,
  resetScreenClarityForTest,
  setReducedViolencePreference,
} from './screenClarity';
import { PIT_EXECUTION_HITSTOP_MS } from './systemicInterconnect';
import { PARRY_CONFIG } from './weapons/combatCommitmentAndParry';

function createTestWorld(seed = 'PESA_TEST'): World {
  const world = new World(new EventBus<GameEvents>(4), seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.mortarTelegraphs = [];
  world.bossBeams = [];
  world.projectiles.clear();
  return world;
}

test('1. Unified weapon impact table covers all 32 weapons, distinguishes weapons muted, and gates hitstop', () => {
  assert.equal(Object.keys(WEAPON_IMPACT_TABLE).length, ALL_WEAPON_IDS.length);
  const families = new Set<string>();
  const ammoKinds = new Set<string>();

  for (const id of ALL_WEAPON_IDS) {
    const p = getWeaponImpact(id);
    families.add(p.family);
    if (p.ammoKind) ammoKinds.add(p.ammoKind);
    assert.ok(p.cameraRecoilPx > 0 && p.cameraTrauma > 0, `${id} must declare recoil and trauma`);
    assert.ok(p.enemyYieldPx > 0, `${id} must declare enemy impact yield`);
    assert.equal(getCombatRecoilPx(id), p.cameraRecoilPx, `${id} camera choreography must read unified table`);
  }

  assert.deepEqual(families, new Set(['ballistic', 'energy', 'melee']));
  assert.deepEqual(ammoKinds, new Set(['light', 'heavy', 'explosive']));

  // Two distinct weapons (Pulso Táctico vs Escopeta de Metralla) read unmistakably differently without sound
  const flick = getWeaponImpact('flick');
  const shotgun = getWeaponImpact('shotgun');
  assert.equal(flick.family, 'energy');
  assert.equal(shotgun.family, 'ballistic');
  assert.equal(shotgun.ammoKind, 'heavy');
  assert.ok(shotgun.flashLightRadius > flick.flashLightRadius * 1.5);
  assert.ok(shotgun.cameraRecoilPx > flick.cameraRecoilPx * 1.8);
  assert.ok(shotgun.casingCount > flick.casingCount && shotgun.casingKind === 'brass_shell');

  // Hitstop is reserved for shotgun, melee, parry, and finishers — never routine rapid shots
  assert.equal(resolveWeaponImpactHitstopSec('flick', 'crit'), 0);
  assert.equal(resolveWeaponImpactHitstopSec('flick', 'kill'), 0);
  assert.ok(resolveWeaponImpactHitstopSec('shotgun', 'kill') > 0);
  assert.ok(resolveWeaponImpactHitstopSec('furnace_hammer', 'melee_finisher') > 0);
  assert.ok(resolveWeaponImpactHitstopSec('flick', 'parry') > 0);
  assert.ok(resolveWeaponImpactHitstopSec('flick', 'crit_execute') > 0);
});

test('2. Weighty movement inertia brakes smoothly, flags skids, and preserves BASE_PLAYER_STATS.dashCooldown', () => {
  assert.ok(MOVEMENT_FEEL.brakeRate < MOVEMENT_FEEL.accelRate);
  const launch = stepMovementInertia(0, 0, 320, 0, 1 / 60);
  assert.ok(launch.vx > 60 && !launch.brakingSkid);

  const brake = stepMovementInertia(280, 0, 0, 0, 1 / 60);
  assert.ok(brake.vx > 0 && brake.vx < 280 && brake.brakingSkid, 'Stopping from speed yields grounded skid');

  const reverse = stepMovementInertia(260, 0, -320, 0, 1 / 60);
  assert.equal(reverse.brakingSkid, true, 'Reversing direction at speed flags boot skid');

  const world = createTestWorld('MOVE_WEIGHT');
  recordDashLaunchFeel(world, world.player);
  recordDashLaunchFeel(world, world.player);
  recordDashLaunchFeel(world, world.player);
  assert.equal(world.runtime.movementFeelBySlot[world.player.slot].dashChain, 3);
  assert.equal(BASE_PLAYER_STATS.dashCooldown, 1.0, 'Simulation balance dashCooldown must remain untouched');
});

test('3. Active reload shortens & empowers on sweet spot, jams on miss, and syncs to Rift double-beat', () => {
  const world = createTestWorld('RELOAD_TEST');
  world.player.activeWeapon = 'shotgun';
  world.player.triggerHeat = 0.72;
  spendRound(world, world.player, 'shotgun');

  // Start active reload
  assert.equal(triggerActiveReloadPress(world, world.player), 'started');
  const st = getActiveReloadState(world, world.player.slot, 'shotgun');
  assert.equal(st.active, true);
  assert.equal(st.riftSynced, false);

  // Advance into sweet spot and press [R] -> perfect reload
  const mid = (st.sweetStart + st.sweetEnd) * 0.5;
  tickActiveReload(world, world.player, st.durationSec * mid);
  assert.equal(triggerActiveReloadPress(world, world.player), 'perfect');
  assert.equal(st.active, false);
  assert.equal(world.player.triggerHeat, 0, 'Perfect reload must vent trigger heat');
  assert.ok(st.empoweredRounds >= 2, 'Perfect reload must arm empowered rounds');

  // Consume an empowered round on next shot
  assert.equal(consumeEmpoweredRound(world, world.player), true);

  // Miss timing -> jam extends duration
  spendRound(world, world.player, 'shotgun');
  assert.equal(triggerActiveReloadPress(world, world.player), 'started');
  const durBefore = st.durationSec;
  tickActiveReload(world, world.player, 0.1);
  assert.equal(triggerActiveReloadPress(world, world.player), 'jammed');
  assert.equal(st.jammed, true);
  assert.ok(Math.abs(st.durationSec - (durBefore + ACTIVE_RELOAD_CONFIG.jamPenaltySec)) < 1e-3);

  // Rift-touched room synchronizes reload with double-beat pulse
  const riftWorld = createTestWorld('RELOAD_RIFT');
  riftWorld.room.mutator = 'cursed_bounty';
  riftWorld.player.activeWeapon = 'shotgun';
  spendRound(riftWorld, riftWorld.player, 'shotgun');
  assert.equal(triggerActiveReloadPress(riftWorld, riftWorld.player), 'started');
  assert.equal(getActiveReloadState(riftWorld, riftWorld.player.slot).riftSynced, true);
  assert.ok(evaluateRiftDoubleBeat(0.54) > 0.9 && evaluateRiftDoubleBeat(0.67) > 0.85);
  assert.ok(evaluateRiftDoubleBeat(0.1) < 0.05);
});

test('4. Camera moods resolve all five moments and freeze transitions during dodgeable attacks', () => {
  const world = createTestWorld('CAM_MOOD');
  assert.equal(resolveCameraMoodTarget(world).id, 'exploration');

  // Terror: dramatic room with 1-3 enemies
  world.room.mutator = 'cursed_bounty';
  const stalker = createEnemy(world.allocId(), 'feinter', { x: 640, y: 420 }, 1, world.rng);
  world.enemies = [stalker];
  assert.equal(resolveCameraMoodTarget(world).id, 'terror');

  // Squad: 6 enemies
  world.room.mutator = 'none';
  for (let i = 0; i < 5; i++) {
    world.enemies.push(createEnemy(world.allocId(), 'feinter', { x: 700 + i * 24, y: 420 }, 1, world.rng));
  }
  assert.equal(resolveCameraMoodTarget(world).id, 'squad');

  // Horde: 12+ enemies
  for (let i = 0; i < 7; i++) {
    world.enemies.push(createEnemy(world.allocId(), 'swarmer', { x: 720 + i * 18, y: 460 }, 1, world.rng));
  }
  assert.equal(resolveCameraMoodTarget(world).id, 'horde');

  // Breaking point: wavering named Echo
  stalker.echoName = { nameId: 'lia_estevez', waverRemaining: 3.5, recognizeSec: 0, wavered: false, anchorX: 640, anchorY: 420 };
  assert.equal(resolveCameraMoodTarget(world).id, 'breaking_point');

  // Iron rule: never shift camera mood during a dodgeable windup
  const moodState = createCameraMoodState();
  stalker.attackState = 'windup';
  assert.equal(isDodgeableAttackActive(world), true);
  const prevZoom = moodState.zoomMult;
  stepCameraMood(moodState, world, 0.25, false, false);
  assert.equal(moodState.frozenByThreat, true);
  assert.equal(moodState.zoomMult, prevZoom);

  // Clears freeze when windup ends
  stalker.attackState = 'idle';
  stepCameraMood(moodState, world, 0.25, false, false);
  assert.equal(moodState.frozenByThreat, false);
  assert.notEqual(moodState.zoomMult, prevZoom);
});

test('5. Fixed-cap combat remains, reduced-violence toggle, and Act 1 lamp-amber palette hold invariants', () => {
  const remains = createCombatRemainsState();
  const world = createTestWorld('REMAINS');
  const foe = createEnemy(world.allocId(), 'feinter', { x: 500, y: 400 }, 1, world.rng);

  for (let i = 0; i < 240; i++) stampBloodSpray(remains, 400 + i, 300, 1, 0, 2, 18, false);
  for (let i = 0; i < 60; i++) stampFallenEnemyRemains(remains, foe, 1, 0, false);
  for (let i = 0; i < 130; i++) stampCoverWearChip(remains, 200 + i, 200, 1, 0, 'splinter', false);

  assert.equal(remains.activeBlood, MAX_BLOOD_STAINS_HIGH);
  assert.equal(remains.activeFallen, MAX_FALLEN_IMPRINTS_HIGH);
  assert.equal(remains.activeChips, MAX_COVER_CHIPS_HIGH);

  resetScreenClarityForTest();
  assert.equal(getReducedViolencePreference(), false);
  setReducedViolencePreference(true);
  assert.equal(getReducedViolencePreference(), true);
  setReducedViolencePreference(false);

  // The dead stay in their room, and only in their room
  archiveRemains(remains, 'room-a');
  resetCombatRemainsState(remains);
  restoreRemains(remains, 'room-b');
  assert.equal(remains.activeFallen, 0);
  restoreRemains(remains, 'room-a');
  assert.equal(remains.fallen.filter((f) => f.active).length, MAX_FALLEN_IMPRINTS_HIGH);

  // What is missing depends on what killed them: a pistol never takes an arm off, an explosion never leaves them whole
  const rolls = Array.from({ length: 50 }, (_, i) => i / 50);
  assert.ok(rolls.every((r) => !['arm', 'leg', 'head', 'torn'].includes(pickWound('light', r))));
  assert.ok(rolls.every((r) => !['clean', 'shot', 'back'].includes(pickWound('blast', r))));

  // Act 1 (tech): lamp amber strong accent, never threat red
  const act1 = BIOME_PALETTES[0];
  assert.equal(act1.id, 'tech');
  assert.equal(act1.accent, ACT1_LAMP_AMBER_HEX);
  assert.equal(isDangerHue(act1.accent), false, 'Act 1 accent must not compete with threat hue');
});

test('6. FEEL.hitstop is the single source of truth for weaponImpactTable, PARRY_CONFIG, pit execution, and arena bosses', () => {
  const canonicalHitstopValues = new Set<number>(Object.values(FEEL.hitstop));
  for (const id of ALL_WEAPON_IDS) {
    const p = getWeaponImpact(id);
    assert.ok(canonicalHitstopValues.has(p.hitstopSec), `${id}.hitstopSec (${p.hitstopSec}) must come from FEEL.hitstop`);
  }

  // Exact derivation checks (zero drift across weapon impact table, parry config, pit execution, and boss catalogs)
  assert.equal(PARRY_CONFIG.hitstopSec, FEEL.hitstop.perfectParry);
  assert.equal(PARRY_IMPACT_PROFILE.hitstopSec, FEEL.hitstop.perfectParry);
  assert.equal(MELEE_IMPACT_PROFILE.hitstopSec, FEEL.hitstop.meleeFinisher);
  assert.equal(resolveWeaponImpactHitstopSec('flick', 'parry'), FEEL.hitstop.perfectParry);
  assert.equal(resolveWeaponImpactHitstopSec('flick', 'boss_kill'), FEEL.hitstop.killBoss);
  assert.equal(resolveWeaponImpactHitstopSec('flick', 'elite_kill'), FEEL.hitstop.killElite);
  assert.equal(resolveWeaponImpactHitstopSec('flick', 'crit_execute'), FEEL.hitstop.critExecute);
  assert.equal(resolveWeaponImpactHitstopSec('flick', 'melee_finisher'), FEEL.hitstop.meleeFinisher);
  assert.equal(resolveWeaponImpactHitstopSec('shotgun', 'kill'), FEEL.hitstop.shotgun);
  assert.equal(resolveWeaponImpactHitstopSec('railgun', 'kill'), FEEL.hitstop.heavyFinisher);
  assert.equal(resolveWeaponImpactHitstopSec('rocket', 'kill'), FEEL.hitstop.rocketFinisher);
  assert.equal(resolveWeaponImpactHitstopSec('furnace_hammer', 'melee_finisher'), FEEL.hitstop.furnaceHammer);
  assert.equal(PIT_EXECUTION_HITSTOP_MS, Math.round(FEEL.hitstop.pitExecution * 1000));
  assert.equal(ARENA_BOSS_PARAMS.defeatHitstopMs, Math.round(FEEL.hitstop.killBoss * 1000));
  assert.equal(ARENA_BOSS_PARAMS.crucible.p3ParryHitstopMs, Math.round(FEEL.hitstop.perfectParry * 1000));
  assert.equal(AETHER_SOVEREIGN_PARAMS.p3ParryHitstopMs, Math.round(FEEL.hitstop.perfectParry * 1000));
  assert.equal(AETHER_SOVEREIGN_BOSS_DEF.defeatHitstopMs, Math.round(FEEL.hitstop.killBoss * 1000));
  for (const boss of ARENA_BOSS_CATALOG) {
    assert.equal(boss.defeatHitstopMs, Math.round(FEEL.hitstop.killBoss * 1000));
  }
});
