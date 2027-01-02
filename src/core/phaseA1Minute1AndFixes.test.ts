import test from 'node:test';
import assert from 'node:assert/strict';
import { BIOME_PALETTES } from '../data/biomes';
import { INCURSION_PROFILE_MAP, type IncursionProfileId } from '../data/incursionProfiles';
import { RELIC_MAP } from '../data/relics';
import { resolveRelicFantasyTags } from '../data/runFantasies';
import { WEAPON_META_MAP } from '../data/weapons';
import { EventBus } from '../engine/EventBus';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { grantRelic, isFlatStatRelic } from '../systems/RelicSystem';
import { retryExpedition } from './controller/controllerHubActions';
import { startNewRun } from './controller/controllerActions';
import { createRunSessionState } from './world/runStateStore';
import { advanceToNextExpeditionStage, enterStageNode } from './expedition/stageRoomPersistence';
import { launchExpeditionFromCityHub } from './hub/cityHubSimulation';
import { getWorldCampaignContext } from './rpg/campaignAndContracts';
import { createEmptyRpgProfile } from './rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import { transmuteCommonRelicsInSanctuary } from './world/worldEvents';
import type { GameController } from './GameController';
import type { ControllerState } from './controller/controllerState';
import type { GameEvents, WeaponId } from './types';
import { World } from './World';

function createMockControllerForWorld(world: World): { ctrl: GameController; state: ControllerState } {
  let phase = 'playing';
  const noop = () => undefined;
  const ctrl = {
    world,
    audio: {
      unlock: noop,
      playPickup: noop,
      playBossIntroStinger: noop,
      setMusicState: noop,
      playHomeMusic: noop,
    },
    input: { clearAll: noop, clearTaps: noop },
    loop: { resetAccumulator: noop, tickCount: 0 },
    camera: { zoom: 1, computeTargetZoom: () => 1, setZoom: noop, snapTo: noop, snapToClamped: noop, updateZoom: noop, addTrauma: noop },
    renderer: {
      getViewportMetrics: () => ({ width: 1280, height: 720 }),
      clearRoomCaches: noop,
    },
    fsm: {
      get phase() {
        return phase;
      },
      is: (p: string) => phase === p,
      forceSet: (p: string) => {
        phase = p;
      },
      transition: (p: string) => {
        phase = p;
      },
    },
    getSnapshot: () => world.buildHudSnapshot('playing', false, 0, false),
    startNewRun: (...args: unknown[]) => {
      void args;
    },
  } as unknown as GameController;

  const state = {
    session: createRunSessionState(),
    pausedFromPhase: 'playing',
    subscribers: new Set(),
    profileListeners: new Set(),
    noticeListeners: new Set(),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, pendingReturn: null },
    lastHudKey: '',
    hudThrottleTimer: 0,
    lastNotice: null,
  } as unknown as ControllerState;

  return { ctrl, state };
}

test('Room 1 clear triggers build-defining 3-relic draft (0 flat-stat, >=1 weapon-tag match) and does not re-trigger', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const weaponsToTest: WeaponId[] = ['flick', 'shotgun', 'sniper', 'plasma', 'rocket', 'stinger'];

  for (let i = 0; i < weaponsToTest.length; i++) {
    const weapon = weaponsToTest[i];
    const seed = `R1W${i}_${weapon.slice(0, 5).toUpperCase()}`;
    const world = new World(new EventBus<GameEvents>(3), seed);
    launchExpeditionFromCityHub(world, 'act_1_bastion', seed);
    world.player.unlockedWeapons = [weapon];
    world.player.activeWeapon = weapon;

    assert.equal(world.room1RelicDraftOffered, false);
    assert.equal(world.pendingRelicDraft, false);

    // Clear Room 1 of stage 1-1 (including fast reinforcement wave 2)
    world.enemies = [];
    for (let step = 0; step < 4 && !world.room.exitGate.unlocked; step++) {
      updateProgressionSystem(world, 0.95);
      world.enemies = [];
    }
    updateProgressionSystem(world, 1 / 60);

    assert.equal(world.room.exitGate.unlocked, true);
    assert.equal(world.room1RelicDraftOffered, true, 'room1RelicDraftOffered must flip to true');
    assert.equal(world.pendingRelicDraft, true, 'Room 1 clear must queue pendingRelicDraft immediately');

    // Roll the Room-1 build-defining draft
    world.pendingRelicDraft = false;
    const offers = world.rollRelicDraft('room1');
    assert.equal(offers.length, 3, `Expected 3 Room-1 relic offers for ${weapon}`);
    const uniqueIds = new Set(offers.map((o) => o.id));
    assert.equal(uniqueIds.size, 3, 'All 3 Room-1 relic offers must be unique');

    const weaponTags = WEAPON_META_MAP[weapon].fantasyTags;
    let weaponMatchCount = 0;
    for (const offer of offers) {
      const def = RELIC_MAP[offer.id];
      assert.ok(def, `Relic ${offer.id} must exist in RELIC_MAP`);
      assert.equal(
        isFlatStatRelic(def),
        false,
        `Room-1 draft must exclude pure flat-stat relic "${def.id}" (${def.name})`,
      );
      const relicTags = resolveRelicFantasyTags(def.id, def.tags);
      if (relicTags.some((t) => weaponTags.includes(t))) {
        weaponMatchCount += 1;
      }
    }
    assert.ok(
      weaponMatchCount >= 1,
      `Room-1 draft for ${weapon} must include >= 1 relic matching weapon tags [${weaponTags.join(', ')}]`,
    );

    // Must not re-trigger on subsequent ticks or after moving to room 2 and clearing it
    updateProgressionSystem(world, 1 / 60);
    assert.equal(world.pendingRelicDraft, false, 'Room 1 draft must not re-trigger on same room');

    const graph = world.runtime.stageGraph!;
    const neighborDoor = world.room.routeDoors!.find((d) => Boolean(graph.nodes[d.targetNodeId]))!;
    world.loadNextCombatRoom(neighborDoor.id);
    world.room.mutator = 'none';
    world.room.encounterSynergyName = '';
    world.enemies = [];
    for (let step = 0; step < 4 && !world.room.exitGate.unlocked; step++) {
      updateProgressionSystem(world, 0.95);
      world.enemies = [];
    }
    updateProgressionSystem(world, 1 / 60);
    assert.equal(world.pendingRelicDraft, false, 'Room 1 draft must not re-trigger on subsequent standard rooms');
  }
});

test('Sanctuary node runs full Challenge Obelisk waves, drops reward, and unlocks altar, gashapon, and transmutation', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());

  // Deterministically locate an expedition sanctuary that spawns all 3 stations (obelisk + altar + gashapon)
  let world: World | null = null;
  for (let i = 0; i < 60; i++) {
    const seed = `SANC_${i}`;
    const candidate = new World(new EventBus<GameEvents>(3), seed);
    launchExpeditionFromCityHub(candidate, 'act_1_bastion', seed);
    const graph = candidate.runtime.stageGraph!;
    const sancNode = Object.values(graph.nodes).find((n) => n.kind === 'sanctuary');
    if (!sancNode) continue;
    enterStageNode(candidate, sancNode.id, 'south', false);
    if (candidate.room.challengeObelisk && candidate.room.bonusAltar && candidate.room.gashapon) {
      world = candidate;
      break;
    }
  }
  assert.ok(world, 'Must find a deterministic expedition sanctuary with obelisk, altar, and gashapon');
  assert.equal(world.room.isBonusRoom, true, 'Expedition sanctuary must set isBonusRoom = true');

  // Common relic transmutation works inside expedition sanctuary
  grantRelic(world, world.player, 'kinetic_ricochet');
  grantRelic(world, world.player, 'volatile_corpse');
  grantRelic(world, world.player, 'necrotic_spores');
  assert.equal(transmuteCommonRelicsInSanctuary(world), true, 'Sanctuary must allow common relic transmutation');

  const obelisk = world.room.challengeObelisk!;
  const altar = world.room.bonusAltar!;
  const gashapon = world.room.gashapon!;

  // Start Challenge Obelisk waves
  const started = world.startChallengeWaves();
  assert.equal(started, true);
  assert.equal(obelisk.state, 'active');
  assert.equal(obelisk.currentWave, 1);
  assert.equal(world.room.exitGate.unlocked, false);
  assert.ok(world.enemies.length > 0, 'Wave 1 must spawn enemies');

  // Altar & gashapon are locked while challenge is active
  world.player.x = altar.x;
  world.player.y = altar.y;
  assert.equal(world.isNearBonusAltar(), false, 'Altar must be locked during active challenge');
  world.player.x = gashapon.x;
  world.player.y = gashapon.y;
  assert.equal(world.isNearGashapon(), false, 'Gashapon must be locked during active challenge');

  const goldBefore = world.gold;
  const weaponsBefore = world.player.unlockedWeapons.length;

  // Clear Wave 1 -> advance to Wave 2
  world.enemies = [];
  updateProgressionSystem(world, 0.9);
  assert.equal(obelisk.currentWave, 2, 'Challenge must advance to Wave 2');
  assert.ok(world.enemies.length > 0, 'Wave 2 must spawn enemies');

  // Clear Wave 2 -> advance to Wave 3
  world.enemies = [];
  updateProgressionSystem(world, 0.9);
  assert.equal(obelisk.currentWave, 3, 'Challenge must advance to Wave 3');
  assert.ok(world.enemies.length > 0, 'Wave 3 must spawn enemies');

  // Clear Wave 3 -> complete challenge and grant rewards
  world.enemies = [];
  updateProgressionSystem(world, 1 / 60);
  assert.equal(obelisk.state, 'completed', 'Challenge obelisk must complete after Wave 3');
  assert.equal(world.room.exitGate.unlocked, true, 'Exit gate must unlock after Wave 3');
  assert.ok(world.gold > goldBefore, 'Completing challenge must award bonus gold');
  assert.ok(
    world.pendingRelicDraft || world.pendingWeaponOffer !== null || world.player.unlockedWeapons.length > weaponsBefore,
    'Completing challenge must drop reward (weapon / relic draft)',
  );

  // Altar & gashapon unlock again after completion
  world.player.x = altar.x;
  world.player.y = altar.y;
  assert.equal(world.isNearBonusAltar(), true, 'Altar must unlock after challenge completion');
  world.player.x = gashapon.x;
  world.player.y = gashapon.y;
  assert.equal(world.isNearGashapon(), true, 'Gashapon must unlock after challenge completion');
});

test('Incursion preserves explicit biome across stages and Expedition Retry relaunches expedition cleanly', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const profiles: IncursionProfileId[] = ['tide_pit', 'abyssal_furnace', 'clockwork_vault'];

  for (const profileId of profiles) {
    const def = INCURSION_PROFILE_MAP[profileId];
    const expectedBiomeId = BIOME_PALETTES[def.biomeIndex].id;
    const seed = `INC_${profileId.slice(0, 6).toUpperCase()}`;
    const world = new World(new EventBus<GameEvents>(3), seed);
    launchExpeditionFromCityHub(world, 'act_1_bastion', seed, profileId);

    assert.equal(world.runtime.activeIncursionProfile, profileId);
    assert.equal(world.runtime.stageGraph?.biomeIndex, def.biomeIndex, `${profileId} stageGraph biomeIndex`);
    assert.equal(world.route.biomeOverrideIndex, def.biomeIndex, `${profileId} route biomeOverrideIndex`);
    assert.equal(world.room.biomeIndex, def.biomeIndex, `${profileId} room biomeIndex`);
    assert.equal(world.room.biomeId, expectedBiomeId, `${profileId} room biomeId`);

    // Stage 2 must also preserve the incursion biome instead of reverting to act_1_bastion's biome (0)
    advanceToNextExpeditionStage(world);
    assert.equal(world.runtime.stageGraph?.stageIndex, 2);
    assert.equal(world.runtime.stageGraph?.biomeIndex, def.biomeIndex, `${profileId} stage 2 graph biomeIndex`);
    assert.equal(world.room.biomeIndex, def.biomeIndex, `${profileId} stage 2 room biomeIndex`);
    assert.equal(world.room.biomeId, expectedBiomeId, `${profileId} stage 2 room biomeId`);
  }

  // Expedition Retry ("Reintentar Directo" / "Reiniciar Expedición") relaunches active expedition cleanly
  const retryWorld = new World(new EventBus<GameEvents>(3), 'RETRY_EXP_01');
  launchExpeditionFromCityHub(retryWorld, 'act_1_bastion', 'RETRY_EXP_01', 'tide_pit');
  retryWorld.addScore(999);
  retryWorld.room1RelicDraftOffered = true;
  retryWorld.player.hp = 1;
  advanceToNextExpeditionStage(retryWorld);
  assert.equal(retryWorld.runtime.stageGraph?.stageIndex, 2);

  const { ctrl, state } = createMockControllerForWorld(retryWorld);
  retryExpedition(ctrl, state);

  assert.ok(retryWorld.runtime.stageGraph, 'Retry must keep expedition stageGraph active (not legacy linear dungeon)');
  assert.equal(retryWorld.runtime.stageGraph?.stageIndex, 1, 'Retry must reset back to stage 1-1');
  assert.equal(getWorldCampaignContext(retryWorld).inCampaignExpedition, true);
  assert.equal(retryWorld.runtime.activeIncursionProfile, 'tide_pit', 'Retry must preserve active incursion profile');
  assert.equal(retryWorld.room.biomeIndex, INCURSION_PROFILE_MAP.tide_pit.biomeIndex, 'Retry must preserve incursion biome');
  assert.equal(retryWorld.room.biomeId, INCURSION_PROFILE_MAP.tide_pit.biomeId);
  assert.equal(retryWorld.room1RelicDraftOffered, false, 'Retry must reset room1RelicDraftOffered');
  assert.equal(retryWorld.score, 0, 'Retry must reset score');
  assert.equal(retryWorld.player.hp, retryWorld.player.maxHp, 'Retry must restore player HP');

  // Default startNewRun() during an active expedition must also route through expedition launcher (no legacy fallback)
  retryWorld.addScore(555);
  startNewRun(ctrl, state);
  assert.ok(retryWorld.runtime.stageGraph, 'Default startNewRun in expedition must not drop into legacy linear dungeon');
  assert.equal(retryWorld.runtime.activeIncursionProfile, 'tide_pit');
  assert.equal(retryWorld.room.biomeId, 'ice');
  assert.equal(retryWorld.score, 0);
});
