import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import {
  captureRngStates,
  createRngStreams,
  restoreRngStates,
  RNG_DOMAINS,
} from '../engine/rngStreams';
import { SeededRng } from '../engine/SeededRng';
import { getBossConfig } from '../data/bosses';
import { createEnemy } from '../entities/Enemy';
import { updateBossPatternActive } from '../systems/enemyAI/bossPatterns';
import { updateExtraBossPatternActive } from '../systems/enemyAI/bossPatternsExtra';
import { updateFeinterAI } from '../systems/enemyAI/enemySkirmisherAI';
import { resetCampingTracker, updatePlayerCampingState } from '../systems/enemyAI/enemyAITactics';
import { forceUpdateSquadTacticsBrain, registerActiveTokenTask } from '../systems/enemyAI/squadTacticsBrain';
import { openStrictParryWindow } from '../systems/weapons/combatCommitmentAndParry';
import { enterCityHubInWorld } from './hub/cityHubSimulation';
import { getCityHubState } from './hub/cityHubState';
import { beginWorldCampaignExpedition, getWorldCampaignContext } from './rpg/campaignAndContracts';
import type { GameEvents, UpgradeOption } from './types';
import { buildBlacksmithUpgrades, buildHealerServices, STAGE_PERK_POOL } from './upgrades';
import { World } from './World';
import {
  allocDeterministicLogId,
  createRunSessionState,
  resetRunSessionCounters,
  resetRunSessionDraft,
} from './world/runStateStore';
import { getWorldTacticalProps, initWorldTacticalProps } from './world/tacticalRoomProps';
import { openBiomeForkModal, openNarrativeLandmarkModal } from './world/worldEvents';

function makeWorld(seed = 'RNGSTORE01', roomNumber = 2): World {
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, seed);
  world.resetRun(seed, false, roomNumber, false);
  return world;
}

function assertNoFunctions(value: unknown, path = 'root'): void {
  assert.notEqual(typeof value, 'function', `Unexpected function at ${path}`);
  if (value && typeof value === 'object') {
    assert.equal(value instanceof Map, false, `Unexpected Map at ${path}`);
    assert.equal(value instanceof Set, false, `Unexpected Set at ${path}`);
    assert.equal(value instanceof WeakMap, false, `Unexpected WeakMap at ${path}`);
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) assertNoFunctions(value[i], `${path}[${i}]`);
    } else {
      for (const [k, v] of Object.entries(value)) assertNoFunctions(v, `${path}.${k}`);
    }
  }
}

test('SeededRng getState/setState round-trip reproduces exact future outputs including uint32 edge values', () => {
  const rngA = new SeededRng('ROUNDTRIP-42');
  for (let i = 0; i < 17; i++) rngA.next();

  const saved = rngA.getState();
  const expected = Array.from({ length: 12 }, () => rngA.next());

  const rngB = new SeededRng('DIFFERENT-SEED');
  rngB.setState(saved);
  assert.equal(rngB.getState(), saved);
  const actual = Array.from({ length: 12 }, () => rngB.next());
  assert.deepEqual(actual, expected);

  // Zero uint32 edge state must restore verbatim without constructor's zero-guard substitution
  rngB.setState(0);
  assert.equal(rngB.getState(), 0);
  const zeroNext = rngB.next();
  rngB.setState(0);
  assert.equal(rngB.next(), zeroNext);
});

test('RngStreamRegistry captureRngStates/restoreRngStates round-trips and isolates domains', () => {
  const streams = createRngStreams('DOMAIN-ISOLATION');
  for (const domain of RNG_DOMAINS) {
    assert.equal(typeof streams[domain].getState(), 'number');
  }

  // Advance vfx and combat heavily and verify loot and ai states are untouched
  const before = captureRngStates(streams);
  for (let i = 0; i < 64; i++) {
    streams.vfx.next();
    streams.combat.next();
  }
  const after = captureRngStates(streams);
  assert.notEqual(after.vfx, before.vfx);
  assert.notEqual(after.combat, before.combat);
  assert.equal(after.ai, before.ai, 'vfx/combat draws must not mutate ai stream');
  assert.equal(after.loot, before.loot, 'vfx/combat draws must not mutate loot stream');
  assert.equal(after.props, before.props, 'vfx/combat draws must not mutate props stream');

  // Snapshot mid-stream, advance all domains, restore, and verify identical output sequences
  const midSnap = captureRngStates(streams);
  const expectedByDomain = Object.fromEntries(
    RNG_DOMAINS.map((d) => [d, Array.from({ length: 8 }, () => streams[d].next())]),
  );

  restoreRngStates(streams, midSnap);
  assert.deepEqual(captureRngStates(streams), midSnap);
  for (const d of RNG_DOMAINS) {
    const replayed = Array.from({ length: 8 }, () => streams[d].next());
    assert.deepEqual(replayed, expectedByDomain[d], `Restored stream "${d}" must replay identically`);
  }
});

test('Boss charge cosmetic particles in bossPatterns & bossPatternsExtra consume vfx stream, never ai/loot', () => {
  const world = makeWorld('BOSSVFX01', 5);

  // 1. Iron Warden charge in bossPatterns.ts
  const wardenCfg = getBossConfig('iron_warden');
  const warden = createEnemy(world.allocId(), 'boss', { x: 640, y: 380 }, 5, world.rngs.ai, {
    bossArchetype: 'iron_warden',
    bossName: wardenCfg.name,
  });
  warden.bossPhase = 1;
  warden.bossPatternIndex = 0; // warden_charge
  warden.attackState = 'active';
  warden.attackTimer = 0.4;

  const snapBeforeWarden = captureRngStates(world.rngs);
  for (let i = 0; i < 15; i++) {
    warden.attackTimer = 0.4;
    updateBossPatternActive(world, warden, world.player, wardenCfg, 1 / 60);
  }
  const snapAfterWarden = captureRngStates(world.rngs);
  assert.notEqual(snapAfterWarden.vfx, snapBeforeWarden.vfx, 'Boss charge trail particles should use vfx stream');
  assert.equal(snapAfterWarden.ai, snapBeforeWarden.ai, 'Cosmetic boss particles must not mutate ai stream');
  assert.equal(snapAfterWarden.loot, snapBeforeWarden.loot, 'Cosmetic boss particles must not mutate loot stream');

  // 2. Obsidian Pendulum dash in bossPatternsExtra.ts
  const pendCfg = getBossConfig('obsidian_pendulum');
  const pend = createEnemy(world.allocId(), 'boss', { x: 640, y: 380 }, 5, world.rngs.ai, {
    bossArchetype: 'obsidian_pendulum',
    bossName: pendCfg.name,
  });
  pend.attackState = 'active';
  pend.attackTimer = 0.4;

  const snapBeforeExtra = captureRngStates(world.rngs);
  for (let i = 0; i < 15; i++) {
    pend.attackTimer = 0.4;
    updateExtraBossPatternActive(world, pend, pendCfg, 'pendulum_phase_dash');
  }
  const snapAfterExtra = captureRngStates(world.rngs);
  assert.notEqual(snapAfterExtra.vfx, snapBeforeExtra.vfx, 'Extra boss dash particles should use vfx stream');
  assert.equal(snapAfterExtra.ai, snapBeforeExtra.ai, 'Cosmetic extra boss particles must not mutate ai stream');
  assert.equal(snapAfterExtra.loot, snapBeforeExtra.loot, 'Cosmetic extra boss particles must not mutate loot stream');
});

test('world.runtime & RunSessionState serialize cleanly via JSON.stringify with all 6 subsystems active', () => {
  const world = makeWorld('RUNTIMEJSON', 2);

  // Populate all 6 former WeakMap subsystems + deterministic counters
  beginWorldCampaignExpedition(world, 'act_1_citadel', 'balanced_vanguard');
  assert.equal(getWorldCampaignContext(world).inCampaignExpedition, true);

  initWorldTacticalProps(world);
  assert.ok(Array.isArray(getWorldTacticalProps(world)));

  const enemy = createEnemy(world.allocId(), 'feinter', { x: 680, y: 420 }, 2, world.rngs.ai);
  world.enemies.push(enemy);
  forceUpdateSquadTacticsBrain(world, 0.25);
  registerActiveTokenTask(world, enemy, 'flank');

  openStrictParryWindow(world, world.player, 90, 1.1, 35, 0);
  resetCampingTracker(world.player, world);
  updatePlayerCampingState(world.player, 1 / 60, world);

  const logId1 = allocDeterministicLogId(world.runtime, 'exp', world.seed);
  const logId2 = allocDeterministicLogId(world.runtime, 'exp', world.seed);
  assert.equal(logId1, 'exp_runtimejson_1');
  assert.equal(logId2, 'exp_runtimejson_2');

  // Verify JSON round-trip of combat runtime
  assertNoFunctions(world.runtime, 'world.runtime');
  const combatRuntimeJson = JSON.stringify(world.runtime);
  const parsedCombat = JSON.parse(combatRuntimeJson);
  assert.equal(parsedCombat.campaignCtx.actId, 'act_1_citadel');
  assert.ok(parsedCombat.squadBrain.playerHabits['0']);
  assert.ok(parsedCombat.parryRuntime['0']);
  assert.ok(parsedCombat.nextEntityId > 1);
  assert.equal(parsedCombat.nextLogId, 3);

  // Also verify hub runtime serialization
  enterCityHubInWorld(world, 'HUBJSON01');
  assert.ok(getCityHubState(world));
  assertNoFunctions(world.runtime, 'world.runtime(hub)');
  const parsedHub = JSON.parse(JSON.stringify(world.runtime));
  assert.equal(parsedHub.cityHub.width, getCityHubState(world)?.width);

  // Verify RunSessionState serialization & reset helpers
  const session = createRunSessionState();
  session.runKills = 14;
  session.runSeconds = 88.5;
  session.draftQueue = [0, 1];
  session.draftActive = true;
  session.draftIsBoss = true;
  session.draftIsMidRun = true;
  session.modalSecondsLeft = 12.5;
  assert.deepEqual(JSON.parse(JSON.stringify(session)), session);
  resetRunSessionDraft(session);
  assert.deepEqual(session.draftQueue, []);
  assert.equal(session.draftActive, false);
  assert.equal(session.draftIsMidRun, false);
  resetRunSessionCounters(session);
  assert.equal(session.runKills, 0);
  assert.equal(session.runSeconds, 0);
});

test('world.upgradeChoices uses serializable descriptors and produces identical effects after JSON round-trip', () => {
  // 1. Relic draft (stage perk)
  const wDirect = makeWorld('UPGDES01', 2);
  const wCloned = makeWorld('UPGDES01', 2);
  wDirect.rollStagePerks(false);
  wCloned.rollStagePerks(false);
  assertNoFunctions(wDirect.upgradeChoices, 'relicDraft');
  wCloned.upgradeChoices = JSON.parse(JSON.stringify(wCloned.upgradeChoices)) as UpgradeOption[];
  const relicChoiceId = wDirect.upgradeChoices[0].id;
  assert.equal(wDirect.applyUpgradeById(relicChoiceId), true);
  assert.equal(wCloned.applyUpgradeById(relicChoiceId), true);
  assert.deepEqual(wCloned.player.relics, wDirect.player.relics);
  assert.deepEqual(wCloned.appliedUpgrades, wDirect.appliedUpgrades);

  // 2. Cursed pacts
  wDirect.rollCursedPacts();
  wCloned.rollCursedPacts();
  assertNoFunctions(wDirect.upgradeChoices, 'cursedPacts');
  wCloned.upgradeChoices = JSON.parse(JSON.stringify(wCloned.upgradeChoices)) as UpgradeOption[];
  const pactId = wDirect.upgradeChoices[0].id;
  assert.equal(wDirect.applyUpgradeById(pactId), true);
  assert.equal(wCloned.applyUpgradeById(pactId), true);
  assert.equal(wCloned.curses, wDirect.curses);
  assert.deepEqual(wCloned.player.stats, wDirect.player.stats);
  assert.deepEqual(wCloned.player.synergies, wDirect.player.synergies);

  // 3. Legacy STAGE_PERK_POOL descriptors
  assertNoFunctions(STAGE_PERK_POOL, 'STAGE_PERK_POOL');
  wDirect.upgradeChoices = [...STAGE_PERK_POOL];
  wCloned.upgradeChoices = JSON.parse(JSON.stringify(STAGE_PERK_POOL)) as UpgradeOption[];
  wDirect.upgradeMode = 'stage_perk';
  wCloned.upgradeMode = 'stage_perk';
  assert.equal(wDirect.applyUpgradeById('cryo-chamber'), true);
  assert.equal(wCloned.applyUpgradeById('cryo-chamber'), true);
  assert.equal(wCloned.player.synergies.cryoRounds, true);
  assert.equal(wCloned.player.maxMana, wDirect.player.maxMana);

  // 4. Blacksmith & Healer services
  wDirect.gold = 999;
  wCloned.gold = 999;
  wDirect.upgradeMode = 'blacksmith';
  wCloned.upgradeMode = 'blacksmith';
  wDirect.upgradeChoices = buildBlacksmithUpgrades(wDirect.player, 0, 2, 0, 0, wDirect.rpgProfile);
  wCloned.upgradeChoices = JSON.parse(
    JSON.stringify(buildBlacksmithUpgrades(wCloned.player, 0, 2, 0, 0, wCloned.rpgProfile)),
  ) as UpgradeOption[];
  assertNoFunctions(wDirect.upgradeChoices, 'blacksmith');
  const forgeId = wDirect.upgradeChoices[0].id;
  assert.equal(wDirect.applyUpgradeById(forgeId), true);
  assert.equal(wCloned.applyUpgradeById(forgeId), true);
  assert.deepEqual(wCloned.player.weaponLevels, wDirect.player.weaponLevels);
  assert.deepEqual(wCloned.player.stats, wDirect.player.stats);

  wDirect.player.hp = Math.max(1, wDirect.player.maxHp - 2);
  wCloned.player.hp = Math.max(1, wCloned.player.maxHp - 2);
  wDirect.upgradeMode = 'healer';
  wCloned.upgradeMode = 'healer';
  wDirect.upgradeChoices = buildHealerServices(wDirect.player, wDirect.curses, 0, 2, 0);
  wCloned.upgradeChoices = JSON.parse(
    JSON.stringify(buildHealerServices(wCloned.player, wCloned.curses, 0, 2, 0)),
  ) as UpgradeOption[];
  assertNoFunctions(wDirect.upgradeChoices, 'healer');
  assert.equal(wDirect.applyUpgradeById('healer-mend'), true);
  assert.equal(wCloned.applyUpgradeById('healer-mend'), true);
  assert.equal(wCloned.player.hp, wDirect.player.hp);

  // 5. Biome fork modal
  openBiomeForkModal(wDirect);
  openBiomeForkModal(wCloned);
  assertNoFunctions(wDirect.upgradeChoices, 'biomeFork');
  wCloned.upgradeChoices = JSON.parse(JSON.stringify(wCloned.upgradeChoices)) as UpgradeOption[];
  const forkId = wDirect.upgradeChoices[0].id;
  assert.equal(wDirect.applyUpgradeById(forkId), true);
  assert.equal(wCloned.applyUpgradeById(forkId), true);
  assert.equal(wCloned.route.biomeOverrideIndex, wDirect.route.biomeOverrideIndex);

  // 6. Narrative landmark modal
  const wEvA = makeWorld('EVENTDES01', 1);
  const wEvB = makeWorld('EVENTDES01', 1);
  wEvA.enemies = [];
  wEvB.enemies = [];
  wEvA.room.narrativeLandmark = { eventId: 'cursed_merchant', x: 640, y: 400, radius: 24, used: false };
  wEvB.room.narrativeLandmark = { eventId: 'cursed_merchant', x: 640, y: 400, radius: 24, used: false };
  assert.equal(openNarrativeLandmarkModal(wEvA), true);
  assert.equal(openNarrativeLandmarkModal(wEvB), true);
  assertNoFunctions(wEvA.upgradeChoices, 'narrativeEvent');
  wEvB.upgradeChoices = JSON.parse(JSON.stringify(wEvB.upgradeChoices)) as UpgradeOption[];
  const validChoice = wEvA.upgradeChoices.find((c) => !c.disabledReason);
  assert.ok(validChoice, 'Expected at least one selectable narrative event choice');
  assert.equal(wEvA.applyUpgradeById(validChoice.id), true);
  assert.equal(wEvB.applyUpgradeById(validChoice.id), true);
  assert.equal(wEvB.room.narrativeLandmark.used, true);
  assert.equal(wEvB.gold, wEvA.gold);
  assert.equal(wEvB.enemies.length, wEvA.enemies.length);
});

test('enemySkirmisherAI (Feinter) is strictly immune to pointer.inside changes', () => {
  const runSim = (pointerInside: boolean) => {
    const world = makeWorld('FEINTER-PTR', 2);
    world.enemies = [];
    world.player.x = 320;
    world.player.y = 420;
    const feinter = createEnemy(world.allocId(), 'feinter', { x: 620, y: 420 }, 2, world.rngs.ai);
    feinter.evadeCooldown = 0;
    feinter.maneuverTimer = 0.45;
    world.enemies.push(feinter);

    const input = new InputManager();
    input.pointer.inside = pointerInside;

    const dt = 1 / 60;
    for (let tick = 0; tick < 180; tick++) {
      world.roomElapsedTime += dt;
      // Hover pointer directly over feinter to stress the removed pointer.inside leak
      input.pointer.worldX = feinter.x - 12;
      input.pointer.worldY = feinter.y + 8;
      const dx = world.player.x - feinter.x;
      const dy = world.player.y - feinter.y;
      updateFeinterAI(
        world,
        feinter,
        world.player,
        input.pointer,
        dt,
        false,
        Math.hypot(dx, dy),
        Math.atan2(dy, dx),
        1,
        1,
      );
      feinter.x += feinter.vx * dt;
      feinter.y += feinter.vy * dt;
    }

    return {
      rngs: captureRngStates(world.rngs),
      x: feinter.x,
      y: feinter.y,
      vx: feinter.vx,
      vy: feinter.vy,
      angle: feinter.angle,
      angVel: feinter.angVel,
      evadeCooldown: feinter.evadeCooldown,
      feintFlash: feinter.feintFlash,
      maneuverTimer: feinter.maneuverTimer,
    };
  };

  const withPointerInside = runSim(true);
  const withPointerOutside = runSim(false);
  assert.deepEqual(
    withPointerInside,
    withPointerOutside,
    'Feinter AI and RNG streams must be 100% identical regardless of pointer.inside',
  );
});
