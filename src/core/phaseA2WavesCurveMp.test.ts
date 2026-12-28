import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_BALANCE } from '../data/balance';
import { getBossConfig } from '../data/bosses';
import { CAMPAIGN_ACTS } from '../data/campaignActs';
import { getExpeditionStageDef } from '../data/expeditionStages';
import { TELEGRAPH_FAIRNESS } from '../data/telegraphRules';
import { getWeaponImpact } from '../data/weaponImpactTable';
import {
  resolveReducedWeaponMpCost,
  WEAPON_LIST,
  WEAPON_META_MAP,
  WEAPON_MP_COST_MULTIPLIER,
} from '../data/weapons';
import { EventBus } from '../engine/EventBus';
import type { InputSnapshot, PlayerInputSource } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy, ENEMY_CONFIGS } from '../entities/Enemy';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { collectEnemyEncounterVisualState } from '../systems/telegraphSystem';
import {
  DEFAULT_REINFORCEMENT_THRESHOLD_PCT,
  hasPendingCombatWaves,
  resolveCombatRoomWaveConfig,
  WAVE_TELEGRAPH_DURATION_SEC,
} from '../systems/waveDirector';
import { updateWeaponSystem } from '../systems/WeaponSystem';
import {
  ACT_HP_MULTIPLIERS,
  computeBossEnemyHpScale,
  computeRegularEnemyHpScale,
  getActHpMultiplier,
  getIntraStageRoomHpMultiplier,
  getStageBossHpFactor,
} from './difficultyCurve';
import { computeUniqueStageRoomNumber } from './expedition/stageRoomBuilder';
import { beginStageExpedition, enterStageNode } from './expedition/stageRoomPersistence';
import { launchExpeditionFromCityHub } from './hub/cityHubSimulation';
import { createEmptyRpgProfile } from './rpg/rpgCharacter';
import { resolveBossVariant } from './rpg/rpgEncounterDirector';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import type { GameEvents, WeaponId } from './types';
import { World } from './World';

class OneShotInput implements PlayerInputSource {
  fired = false;
  private snap: InputSnapshot = {
    moveX: 0,
    moveY: 0,
    dashBuffered: false,
    meleeBuffered: false,
    abilityBuffered: false,
    primaryHeld: false,
    primaryJustPressed: false,
    secondaryHeld: false,
    virtualAimActive: true,
    virtualAimAngle: 0,
    pointer: { screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false },
  };
  tickBuffers(): void {}
  consumeDashBuffer(): boolean { return false; }
  consumeFlickBuffer(): boolean { return false; }
  consumeMeleeBuffer(): boolean { return false; }
  consumeAbilityBuffer(): boolean { return false; }
  getSnapshot(): InputSnapshot {
    this.snap.primaryHeld = !this.fired;
    this.snap.primaryJustPressed = !this.fired;
    return this.snap;
  }
}

test('1. Dynamic multi-wave rooms trigger at <= 35% living (or <= 2), enforce 0.9s telegraph + audio cue, and lock room clear until final wave dies', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const bus = new EventBus<GameEvents>(8);
  const telegraphEvents: Array<{ x: number; y: number; tier?: string }> = [];
  bus.on('enemyTelegraph', (ev) => telegraphEvents.push({ x: ev.x, y: ev.y, tier: ev.tier }));

  const world = new World(bus, 'WAVE_TEST_1');
  launchExpeditionFromCityHub(world, 'act_1_bastion', 'WAVE_TEST_1');

  // Stage 1-1 Room 1: 1 initial wave + 1 fast reinforcement burst (3–4 enemies)
  assert.equal(world.encounter.totalWaves, 2);
  assert.equal(world.encounter.wavesSpawned, 1);
  assert.equal(world.encounter.reinforcementThresholdPct, DEFAULT_REINFORCEMENT_THRESHOLD_PCT);
  assert.equal(hasPendingCombatWaves(world), true);
  assert.equal(world.room.exitGate.unlocked, false);

  // Set deterministic baseline of 10 enemies so >35% (4 living = 40%) does NOT trigger, and <=35% (3 living = 30%) DOES trigger!
  world.encounter.waveLivingBaseline = 10;
  world.enemies = world.enemies.slice(0, 4);
  while (world.enemies.length < 4) {
    world.enemies.push(createEnemy(world.allocId(), 'feinter', { x: 700, y: 420 }, 1, world.rngs.ai));
  }
  updateProgressionSystem(world, 1 / 60);
  assert.equal(world.encounter.pendingWaveTelegraphs?.length ?? 0, 0, '4/10 (40%) living must NOT trigger 35% threshold');
  assert.equal(telegraphEvents.length, 0);

  // Drop to 3/10 (30% <= 35%) while enemies are STILL ALIVE -> immediately telegraphs Wave 2!
  world.enemies.pop();
  assert.equal(world.livingEnemyCount(), 3);
  updateProgressionSystem(world, 1 / 60);

  const pending = world.encounter.pendingWaveTelegraphs ?? [];
  assert.ok(pending.length >= 3 && pending.length <= 4, `Stage 1-1 Room 1 reinforcement burst expected 3-4 enemies, got ${pending.length}`);
  assert.equal(pending[0].timer, WAVE_TELEGRAPH_DURATION_SEC, 'Wave telegraph must start at exact 0.9s');
  assert.equal(telegraphEvents.length, 1, 'Incoming wave must emit spatial enemyTelegraph audio cue');

  // Ground + emissive telegraphs are collected for hybrid renderer visibility and keep >= 220px clearance
  const visualSnap = collectEnemyEncounterVisualState(world);
  assert.ok(visualSnap.telegraphs.length >= pending.length, 'Pending wave telegraphs must be exposed to hybrid renderer');
  for (const tp of pending) {
    const dist = Math.hypot(tp.x - world.player.x, tp.y - world.player.y);
    assert.ok(
      dist >= TELEGRAPH_FAIRNESS.minSpawnClearancePx - 1,
      `Wave spawn (${tp.x},${tp.y}) must stay >= ${TELEGRAPH_FAIRNESS.minSpawnClearancePx}px from player (got ${dist.toFixed(1)}px)`,
    );
  }

  // Respect 0.9s telegraph delay: even if Wave 1's remaining enemies die during the telegraph, room stays LOCKED!
  world.enemies = [];
  updateProgressionSystem(world, 0.45);
  assert.equal(world.livingEnemyCount(), 0, 'Enemies must NOT materialize at 0.45s (< 0.9s)');
  assert.equal(world.room.exitGate.unlocked, false, 'Exit gate must stay LOCKED while wave is telegraphing');
  assert.equal(world.room1RelicDraftOffered, false, 'Room-1 relic draft must stay LOCKED until final wave dies');

  updateProgressionSystem(world, 0.4); // total 0.85s < 0.9s
  assert.equal(world.livingEnemyCount(), 0, 'Enemies must NOT materialize at 0.85s (< 0.9s)');
  assert.equal(world.room.exitGate.unlocked, false);

  // Crossing 0.9s materializes the wave enemies; exit stays locked until they die
  updateProgressionSystem(world, 0.1);
  assert.equal(world.encounter.pendingWaveTelegraphs?.length ?? 0, 0);
  assert.equal(world.encounter.wavesSpawned, 2);
  assert.ok(world.livingEnemyCount() >= 3 && world.livingEnemyCount() <= 4);
  assert.equal(world.room.exitGate.unlocked, false, 'Exit gate must stay LOCKED while Wave 2 enemies live');

  // Clearing final wave unlocks exit gate and triggers Room-1 relic draft
  world.enemies = [];
  updateProgressionSystem(world, 1 / 60);
  assert.equal(hasPendingCombatWaves(world), false);
  assert.equal(world.room.exitGate.unlocked, true, 'Exit gate must unlock once final wave dies');
  assert.equal(world.room1RelicDraftOffered, true);

  // Verify <= 2 living trigger works even on small baseline (e.g., 4 enemies -> 2 living = 50% > 35%, still triggers via <= 2 rule)
  const smallWorld = new World(new EventBus<GameEvents>(4), 'WAVE_SMALL_2');
  launchExpeditionFromCityHub(smallWorld, 'act_1_bastion', 'WAVE_SMALL_2');
  smallWorld.encounter.waveLivingBaseline = 4;
  smallWorld.enemies = smallWorld.enemies.slice(0, 2);
  updateProgressionSystem(smallWorld, 1 / 60);
  assert.ok((smallWorld.encounter.pendingWaveTelegraphs?.length ?? 0) >= 3, '<= 2 living enemies must trigger next wave');

  // Verify wave progression counts across Acts 1–5 and non-interference with Boss / Sanctuary rooms
  assert.equal(
    resolveCombatRoomWaveConfig({ actOrder: 1, stageIndex: 1, isStage1Room1: true, isEliteRoom: false, isBossRoom: false, isBonusRoom: false, mutator: 'none', stageExtraEnemyCount: 0 }).totalWaves,
    2,
  );
  assert.equal(
    resolveCombatRoomWaveConfig({ actOrder: 1, stageIndex: 4, isStage1Room1: false, isEliteRoom: false, isBossRoom: false, isBonusRoom: false, mutator: 'none', stageExtraEnemyCount: 2 }).totalWaves,
    2,
  );
  const act2s2 = resolveCombatRoomWaveConfig({ actOrder: 2, stageIndex: 2, isStage1Room1: false, isEliteRoom: false, isBossRoom: false, isBonusRoom: false, mutator: 'none', stageExtraEnemyCount: 1 });
  const act3s4 = resolveCombatRoomWaveConfig({ actOrder: 3, stageIndex: 4, isStage1Room1: false, isEliteRoom: false, isBossRoom: false, isBonusRoom: false, mutator: 'none', stageExtraEnemyCount: 2 });
  assert.ok(act2s2.totalWaves >= 2 && act2s2.totalWaves <= 3);
  assert.equal(act3s4.totalWaves, 3);
  assert.equal(
    resolveCombatRoomWaveConfig({ actOrder: 4, stageIndex: 1, isStage1Room1: false, isEliteRoom: false, isBossRoom: false, isBonusRoom: false, mutator: 'none', stageExtraEnemyCount: 0 }).totalWaves,
    3,
  );
  assert.equal(
    resolveCombatRoomWaveConfig({ actOrder: 5, stageIndex: 5, isStage1Room1: false, isEliteRoom: true, isBossRoom: false, isBonusRoom: false, mutator: 'none', stageExtraEnemyCount: 2 }).totalWaves,
    3,
  );
  // Boss & Bonus sanctuary rooms keep totalWaves = 1 (never broken)
  assert.equal(
    resolveCombatRoomWaveConfig({ actOrder: 5, stageIndex: 5, isStage1Room1: false, isEliteRoom: false, isBossRoom: true, isBonusRoom: false, mutator: 'none', stageExtraEnemyCount: 2 }).totalWaves,
    1,
  );
  assert.equal(
    resolveCombatRoomWaveConfig({ actOrder: 5, stageIndex: 5, isStage1Room1: false, isEliteRoom: false, isBossRoom: false, isBonusRoom: true, mutator: 'none', stageExtraEnemyCount: 2 }).totalWaves,
    1,
  );
});

test('2. Hostile Act × Stage difficulty curve matches bounds at 1-1, 1-5, and 5-5 (<= 5.6x base, never 60x raw room-ID bloat)', () => {
  // Verify exact Act multipliers, Stage scales, and intra-stage step caps
  assert.deepEqual(ACT_HP_MULTIPLIERS, [1.0, 1.45, 2.0, 2.65, 3.4]);
  assert.equal(getActHpMultiplier(1), 1.0);
  assert.equal(getActHpMultiplier(2), 1.45);
  assert.equal(getActHpMultiplier(3), 2.0);
  assert.equal(getActHpMultiplier(4), 2.65);
  assert.equal(getActHpMultiplier(5), 3.4);

  assert.equal(getIntraStageRoomHpMultiplier(0), 1.0);
  assert.equal(getIntraStageRoomHpMultiplier(1), 1.08);
  assert.equal(getIntraStageRoomHpMultiplier(2), 1.16);
  assert.equal(getIntraStageRoomHpMultiplier(3), 1.24);
  assert.equal(getIntraStageRoomHpMultiplier(9), 1.24, 'Intra-stage room HP bonus must cap at +24%');

  assert.equal(getStageBossHpFactor(1), 1.0);
  assert.equal(getStageBossHpFactor(5), 1.4);

  // Regular enemy HP at Stage 1-1, 1-5, and 5-5
  const rng = new SeededRng('CURVE_CHECK');
  const baseFeinter = ENEMY_CONFIGS.feinter.baseHp;
  const e11 = createEnemy(1, 'feinter', { x: 400, y: 400 }, 1, rng, { actOrder: 1, stageIndex: 1, roomStepFromEntry: 0 });
  const e15 = createEnemy(2, 'feinter', { x: 400, y: 400 }, 45, rng, { actOrder: 1, stageIndex: 5, roomStepFromEntry: 2 });
  const e55Entry = createEnemy(3, 'feinter', { x: 400, y: 400 }, 241, rng, { actOrder: 5, stageIndex: 5, roomStepFromEntry: 0 });
  const e55Max = createEnemy(4, 'feinter', { x: 400, y: 400 }, 247, rng, { actOrder: 5, stageIndex: 5, roomStepFromEntry: 5 });

  assert.equal(e11.maxHp, Math.round(baseFeinter * 1.0));
  assert.equal(e15.maxHp, Math.round(baseFeinter * 1.0 * getExpeditionStageDef(5).enemyHpScale * 1.16));
  assert.equal(e55Entry.maxHp, Math.round(baseFeinter * 3.4 * 1.28 * 1.0));
  assert.equal(e55Max.maxHp, Math.round(baseFeinter * 3.4 * 1.28 * 1.24));
  assert.ok(e55Max.maxHp <= Math.ceil(baseFeinter * 5.6), `5-5 regular enemy HP (${e55Max.maxHp}) must stay <= 5.6x base (${baseFeinter * 5.6}), never 60x`);
  assert.ok(computeRegularEnemyHpScale(5, 5, 3) <= 5.6);

  // Boss HP at Stage 1-1, 1-5, and 5-5 (scales by Act × Stage boss factor, never raw room ID 247)
  const bossBase = ENEMY_CONFIGS.boss.baseHp * getBossConfig('abyss_architect').baseHpMult * BOSS_BALANCE.stage1HpMult;
  const b11 = createEnemy(10, 'boss', { x: 600, y: 240 }, 1, rng, { bossArchetype: 'abyss_architect', actOrder: 1, stageIndex: 1 });
  const b15 = createEnemy(11, 'boss', { x: 600, y: 240 }, 47, rng, { bossArchetype: 'abyss_architect', actOrder: 1, stageIndex: 5 });
  const b55 = createEnemy(12, 'boss', { x: 600, y: 240 }, 247, rng, { bossArchetype: 'abyss_architect', actOrder: 5, stageIndex: 5 });

  assert.equal(b11.maxHp, Math.round(bossBase * computeBossEnemyHpScale(1, 1)));
  assert.equal(b15.maxHp, Math.round(bossBase * computeBossEnemyHpScale(1, 5)));
  assert.equal(b55.maxHp, Math.round(bossBase * computeBossEnemyHpScale(5, 5)));
  assert.ok(b55.maxHp < bossBase * 5.0, `Act 5-5 boss HP (${b55.maxHp}) must stay bounded at 4.76x Stage 1-1 boss`);

  // Live Act 5 Stage 5 expedition test: raw computeUniqueStageRoomNumber is >= 241, yet spawned enemies stay <= 5.6x base!
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const world55 = new World(new EventBus<GameEvents>(4), 'ACT5_S5_LIVE');
  const graph55 = beginStageExpedition(world55, 'act_5_throne', 5);
  assert.ok(computeUniqueStageRoomNumber(graph55, graph55.startNodeId) >= 241, 'Confirm raw room ID is >= 241 in Act 5-5');
  assert.ok(world55.room.roomNumber >= 241);
  assert.ok(world55.enemies.length >= 5);
  assert.equal(world55.encounter.totalWaves, 3, 'Act 5-5 combat rooms must plan 3 relentless waves');
  assert.equal(world55.encounter.reinforcementThresholdPct, CAMPAIGN_ACTS[4].hostile.reinforcementThresholdPct);

  for (const e of world55.enemies) {
    const baseHp = ENEMY_CONFIGS[e.archetype].baseHp;
    assert.ok(
      e.maxHp <= Math.ceil(baseHp * 5.6),
      `Live Act 5-5 ${e.archetype} HP ${e.maxHp} exceeded 5.6x base (${baseHp * 5.6})`,
    );
    assert.ok(e.maxHp >= Math.floor(baseHp * 3.0), `Live Act 5-5 ${e.archetype} HP ${e.maxHp} must reflect Act 5 scaling`);
  }

  // Enter Act 5-5 Boss finale node: boss HP scales by Act × Stage boss factor (plus variant), never raw room ID 247!
  enterStageNode(world55, graph55.exitNodeId, 'south', false);
  const liveBoss55 = world55.getLivingBoss();
  assert.ok(liveBoss55, 'Act 5-5 exit node must spawn Act 5 boss');
  const variant55 = resolveBossVariant(
    world55.room.floorNumber,
    world55.curses,
    world55.room.riskSkulls ?? 3,
    world55.route.biomeOverrideIndex !== null,
  );
  assert.equal(
    liveBoss55.maxHp,
    Math.round(Math.round(bossBase * computeBossEnemyHpScale(5, 5)) * variant55.hpMult),
  );
});

test('3. Weapon MP costs reflect exact -20% reduction (min 1 for non-zero, 0 preserved) and match live MP deduction 100%', () => {
  assert.equal(WEAPON_MP_COST_MULTIPLIER, 0.8);
  assert.equal(resolveReducedWeaponMpCost(0), 0, '0-cost weapons must remain 0');
  assert.equal(resolveReducedWeaponMpCost(1), 1, 'Non-zero costs must floor with min 1');
  assert.equal(resolveReducedWeaponMpCost(4), 3);
  assert.equal(resolveReducedWeaponMpCost(8), 6);
  assert.equal(resolveReducedWeaponMpCost(22), 17);
  assert.equal(resolveReducedWeaponMpCost(30), 24);

  // Verify canonical pre-reduction -> post-reduction mapping across all 32 weapons
  const expectedBeforeCosts: Record<WeaponId, number> = {
    flick: 8,
    shotgun: 16,
    sniper: 22,
    plasma: 18,
    rocket: 28,
    stinger: 11,
    sawblade: 12,
    flamethrower: 5,
    cryo_bow: 15,
    acid_lobber: 19,
    chakram: 15,
    tesla_staff: 20,
    beam_laser: 4,
    railgun: 26,
    reaper_scythe: 10,
    singularity: 30,
    turret_pod: 28,
    blood_siphon: 0,
    brimstone_eye: 24,
    prism_matrix: 5,
    hive_launcher: 22,
    clockwork_bomb: 24,
    void_harvester: 20,
    gauss_repeater: 6,
    sacrificial_chalice: 0,
    rust_cleaver: 0,
    voltaic_katana: 8,
    furnace_hammer: 12,
    cryo_halberd: 10,
    plague_claws: 4,
    astral_lance: 12,
    abyssal_whip: 0,
  };

  assert.equal(WEAPON_LIST.length, Object.keys(expectedBeforeCosts).length);
  for (const w of WEAPON_LIST) {
    const raw = expectedBeforeCosts[w.id];
    const expected = resolveReducedWeaponMpCost(raw);
    assert.equal(w.manaCost, expected, `${w.id}: expected reduced MP cost ${expected} (from ${raw}), got ${w.manaCost}`);
    if (raw === 0) {
      assert.equal(w.manaCost, 0, `${w.id} 0-cost weapon must stay 0`);
    } else {
      assert.ok(w.manaCost >= 1, `${w.id} non-zero weapon must stay >= 1`);
    }
  }

  // Live MP deduction: energy pays its full cost, ballistics pay with a round, and the first melee hit is free
  const testWeapons: WeaponId[] = ['flick', 'shotgun', 'sniper', 'rocket', 'sawblade', 'voltaic_katana', 'blood_siphon', 'rust_cleaver'];
  for (const weaponId of testWeapons) {
    const world = new World(new EventBus<GameEvents>(4), `MP_${weaponId}`);
    world.resetRun(`MP_${weaponId}`, false, 1);
    world.enemies = [];
    world.player.unlockedWeapons = [weaponId];
    world.player.activeWeapon = weaponId;
    world.player.triggerHeat = 0;
    world.player.manaSpendPauseSec = 0;
    world.player.maxMana = 200;
    world.player.mana = 200;
    world.player.stats.manaCostMultiplier = 1;

    const input = new OneShotInput();
    updateWeaponSystem(world, input, 1 / 60);
    const spent = 200 - world.player.mana;
    const expectedMp = getWeaponImpact(weaponId).family === 'energy' ? WEAPON_META_MAP[weaponId].manaCost : 0;
    assert.equal(spent, expectedMp, `${weaponId}: live MP deduction (${spent}) must be ${expectedMp}`);
  }
});
