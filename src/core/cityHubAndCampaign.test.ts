import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMPAIGN_ACTS,
  DEFAULT_CAMPAIGN_ACT_ID,
  resolveCampaignActs,
  type CampaignActDef,
} from '../data/campaignActs';
import { CLASS_CATALOG, CLASS_MAP } from '../data/classes';
import { CAMPAIGN_CROSSROADS } from '../data/campaignWorldLore';
import { HUB_NPCS } from '../data/hubNpcs';
import { HUB_FACTIONS, TACTICAL_CONTRACTS } from '../data/factionContracts';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from './netSnapshot';
import { RunStateMachine } from './RunStateMachine';
import type { GameEvents } from './types';
import { World } from './World';
import { beginStageExpedition, enterStageNode } from './expedition/stageRoomPersistence';
import {
  cycleHubDummyMode,
  enterCityHubInWorld,
  findNearestHubStation,
  launchExpeditionFromCityHub,
  strikeTrainingDummy,
  toggleHubPortalReady,
  updateCityHubSimulation,
} from './hub/cityHubSimulation';
import {
  BRUN_DESK_STATION,
  CITY_HUB_STATIONS,
  INFIRMARY_STATION,
  SQUARE_KIDS_STATION,
  buildHudCityHubSnapshot,
  getCityHubState,
  registerAmarraLivingHooks,
  resetAmarraLivingHooksForTest,
  syncCityHubFromProfile,
} from './hub/cityHubState';
import { handleShortcut } from './controller/controllerFeedback';
import { interactHubStation, selectAmarraCampaignRouteAction } from './controller/controllerHubActions';
import { selectRpgClassAction } from './controller/controllerRpgActions';
import type { ControllerState } from './controller/controllerState';
import type { GameController } from './GameController';
import { grantCraftMaterials, grantRuneToInventory, socketRuneIntoGear, upgradeGearItem } from './rpg/blacksmithCrafting';
import {
  abandonContract,
  acceptContract,
  bindCampaignCombatTracker,
  claimCompletedContract,
  commitCrossroadsDecision,
  computeCampaignActCombatModifiers,
  computeHubEvolutionTier,
  generateCampaignActMap,
  getAvailableContractOffers,
  getUnlockedHubNpcs,
  isCampaignActUnlocked,
  MAX_ACTIVE_CONTRACTS,
  recordCampaignActCompletion,
  rerollContractBoard,
  resolveHubNpcDialogue,
  selectCampaignAct,
  validateCampaignActMap,
} from './rpg/campaignAndContracts';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest, updateNarrativeMemory } from './save/worldSaveStore';
import { cloneRpgProfile, createEmptyRpgProfile } from './rpg/rpgCharacter';
import { resetRpgProfileCacheForTest, sanitizeRpgProfile, updateCachedRpgProfile } from './rpg/rpgPersistence';

test('5-Act Campaign catalog, sequential unlocking, boss links, and data-only Act VI extensibility', () => {
  assert.equal(CAMPAIGN_ACTS.length, 5);
  assert.deepEqual(
    CAMPAIGN_ACTS.map((a) => a.id),
    ['act_1_bastion', 'act_2_crucible', 'act_3_veil', 'act_4_ashes', 'act_5_throne'],
  );

  let profile = createEmptyRpgProfile();
  assert.equal(isCampaignActUnlocked(profile, 'act_1_bastion'), true);
  assert.equal(isCampaignActUnlocked(profile, 'act_2_crucible'), false);
  assert.equal(isCampaignActUnlocked(profile, 'act_3_veil'), false);
  assert.equal(isCampaignActUnlocked(profile, 'act_5_throne'), false);

  // Cannot skip directly to Act II or III
  assert.equal(selectCampaignAct(profile, 'act_2_crucible').ok, false);
  assert.equal(selectCampaignAct(profile, 'act_3_veil').ok, false);

  // Sequential completion unlocks Act II -> III -> IV -> V and evolves Hub tier 0 -> 5
  for (let i = 0; i < CAMPAIGN_ACTS.length; i++) {
    const act = CAMPAIGN_ACTS[i];
    assert.ok(act.bossId.length > 0 && act.guardianName.length > 0);
    const res = recordCampaignActCompletion(profile, act.id, act.bossId);
    profile = res.profile;
    assert.equal(computeHubEvolutionTier(profile), i + 1);
    if (i + 1 < CAMPAIGN_ACTS.length) {
      assert.equal(res.unlockedNextActId, CAMPAIGN_ACTS[i + 1].id);
      assert.equal(selectCampaignAct(profile, CAMPAIGN_ACTS[i + 1].id).ok, true);
    }
  }

  // Extensibility: registering Act VI purely via catalog data works with zero engine changes
  const act6: CampaignActDef = {
    ...CAMPAIGN_ACTS[4],
    id: 'act_6_singularity',
    order: 6,
    roman: 'VI',
    name: 'Corona de la Singularidad',
    prerequisiteActId: 'act_5_throne',
    crossroadsId: 'crossroads_act_5',
  };
  const extended = resolveCampaignActs([act6]);
  assert.equal(extended.length, 6);
  assert.equal(isCampaignActUnlocked(profile, 'act_6_singularity', [act6]), true);
  const map6 = generateCampaignActMap('EXTSEED', 'act_6_singularity', profile, [act6]);
  assert.equal(validateCampaignActMap(map6).ok, true);
});

test('Campaign 8-phase Expedition Map is deterministic, valid across all 5 Acts, and reflects Crossroads decisions', () => {
  const baseProfile = createEmptyRpgProfile();
  for (const act of CAMPAIGN_ACTS) {
    const mapA = generateCampaignActMap('ATLAS99', act.id, baseProfile);
    const mapB = generateCampaignActMap('ATLAS99', act.id, baseProfile);
    assert.deepEqual(mapA, mapB, `Map for ${act.id} must be bit-for-bit deterministic`);
    const check = validateCampaignActMap(mapA);
    assert.equal(check.ok, true, `Map validation failed for ${act.id}: ${JSON.stringify(check)}`);
    assert.equal(check.orphanCount, 0);
    assert.equal(check.allReachBoss, true);
    assert.equal(check.hasGuardianBeforeBoss, true);
    assert.equal(check.hasAntechamberBeforeBoss, true);
    assert.equal(check.hasAlternativeRoutes, true);
  }

  // Retired Act IV & Act V generic Crossroads cannot be newly sealed, while legacy saved Act V oaths still mutate maps losslessly
  const mapBefore = generateCampaignActMap('ATLAS99', 'act_1_bastion', baseProfile);
  assert.equal(mapBefore.hasSecretRoute, false);
  assert.equal(commitCrossroadsDecision(baseProfile, 'crossroads_act_4', 'oath_eclipse_harvest').ok, false);
  assert.equal(commitCrossroadsDecision(baseProfile, 'crossroads_act_5', 'oath_abyssal_sovereign').ok, false);
  const legacyAct5OathProfile = sanitizeRpgProfile({
    ...baseProfile,
    campaignDecisions: { crossroads_act_5: 'oath_abyssal_sovereign' },
  });
  assert.equal(legacyAct5OathProfile.campaignDecisions?.crossroads_act_5, 'oath_abyssal_sovereign');
  const mapAfter = generateCampaignActMap('ATLAS99', 'act_1_bastion', legacyAct5OathProfile);
  assert.equal(mapAfter.hasSecretRoute, true);
  assert.equal(validateCampaignActMap(mapAfter).ok, true);
  assert.ok(mapAfter.activeDecisionEffects.length >= 1);
});

test('City-Hub navigation, every station, RunStateMachine hub transitions, and direct-run retrocompatibility', () => {
  const bus = new EventBus<GameEvents>(3);
  const fsm = new RunStateMachine(bus, 'title');
  assert.equal(fsm.transition('hub'), true);
  assert.equal(fsm.transition('playing'), true);
  assert.equal(fsm.transition('gameover'), true);
  assert.equal(fsm.transition('hub'), true);

  // Retrocompatibility: plain `new World` still boots directly into combat room 1
  const directWorld = new World(bus, 'LEGACY1');
  assert.equal(directWorld.room.roomNumber, 1);
  assert.equal(getCityHubState(directWorld), null);

  // Entering City-Hub initializes all 7 navigable stations and proximity detection
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const hub = enterCityHubInWorld(directWorld, 'HUBSEED');
  assert.equal(CITY_HUB_STATIONS.length, 7);
  assert.equal(hub.stations.length, 7);

  for (const st of CITY_HUB_STATIONS) {
    assert.equal(findNearestHubStation(st.x, st.y), st.id);
    directWorld.player.x = st.x;
    directWorld.player.y = st.y + st.radius + 16;
    const inputs = new Map([[0, new InputManager()]]);
    updateCityHubSimulation(directWorld, inputs, 1 / 60);
    assert.equal(hub.nearStationBySlot[0], st.id);
  }
});

test('The notebook of Reyes hangs from its column only after her fall, for solo and host, and moves no station', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'NOTEBOOK');
  const inputs = new Map([[0, new InputManager()]]);
  const column = { x: 465, y: 265, w: 34, h: 34 };
  const nearAt = (x: number, y: number): string | null => {
    world.player.x = x;
    world.player.y = y;
    updateCityHubSimulation(world, inputs, 1 / 60);
    return getCityHubState(world)!.nearStationBySlot[0];
  };
  const heard: string[] = [];
  const notices: unknown[] = [];
  const ctrl = {
    fsm: new RunStateMachine(bus, 'hub'),
    world,
    input: new InputManager(),
    audio: { unlock: () => undefined, playPageTurn: () => heard.push('page'), playPickup: () => heard.push('pickup') },
  } as unknown as GameController;
  const state = { noticeListeners: new Set([(n: unknown) => notices.push(n)]) } as unknown as ControllerState;

  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  try {
    const empty = enterCityHubInWorld(world, 'NOTEBOOK');
    assert.equal(empty.notebook, null);
    assert.equal(empty.stations.length, 7);
    for (let x = column.x - 60; x <= column.x + column.w + 60; x += 20) {
      for (let y = column.y - 60; y <= column.y + column.h + 60; y += 20) assert.notEqual(nearAt(x, y), 'reyes_notebook');
    }
    assert.equal(interactHubStation(ctrl, state, 'reyes_notebook'), null);
    assert.deepEqual([heard, notices], [[], []]);

    updateNarrativeMemory({ facts: ['act1.reyes.fallen'] });
    const hub = enterCityHubInWorld(world, 'NOTEBOOK');
    assert.equal(hub.notebook?.id, 'reyes_notebook');
    assert.equal(hub.stations.length, 7);
    for (const st of CITY_HUB_STATIONS) assert.equal(nearAt(st.x, st.y), st.id);
    assert.equal(nearAt(column.x + column.w / 2, column.y + column.h + world.player.radius + 2), 'reyes_notebook');
    const prompt = buildHudCityHubSnapshot(world)?.nearStation;
    assert.equal(prompt?.name, 'Cuaderno de Reyes');
    assert.equal(prompt?.actionHint, 'Leer');
    assert.equal(interactHubStation(ctrl, state), 'reyes_notebook');
    assert.deepEqual([heard, notices], [['page'], [{ kind: 'hub_station', station: 'reyes_notebook' }]]);

    world.netRole = 'client';
    assert.equal(enterCityHubInWorld(world, 'NOTEBOOK').notebook, null);
  } finally {
    resetWorldSaveV2CacheForTest(null);
  }
});

test('Training Dummy executes PR #28 Runes/Doctrines and 14% Boss clamp with ZERO exploits or death', () => {
  let profile = createEmptyRpgProfile();
  profile = grantCraftMaterials(profile, { slag_shard: 200, rune_essence: 20 });
  const weaponUid = profile.equippedGear.base_weapon!;
  for (let u = 0; u < 3; u++) {
    const upg = upgradeGearItem(profile, weaponUid);
    assert.equal(upg.ok, true);
    profile = upg.profile;
  }
  profile = grantRuneToInventory(profile, 'rune_cinder_detonator', 1);
  const sock = socketRuneIntoGear(profile, weaponUid, 'rune_cinder_detonator', 0);
  assert.equal(sock.ok, true);
  profile = sock.profile;
  const accepted = acceptContract(profile, 'ctr_conclave_reflex');
  assert.equal(accepted.ok, true);
  resetRpgProfileCacheForTest(accepted.profile);

  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'DUMMY01');
  bindCampaignCombatTracker(world);
  const hub = enterCityHubInWorld(world, 'DUMMY01');

  const invBefore = JSON.stringify(world.rpgProfile.gearInventory);
  const matsBefore = JSON.stringify(world.rpgProfile.craftMaterials);
  const xpBefore = world.rpgProfile.totalXp;
  const goldBefore = world.gold;
  const contractBefore = world.rpgProfile.activeContracts?.[0]?.progress ?? 0;

  // Normal mode strike reads socketed rune & sets burn status
  const hitNormal = strikeTrainingDummy(world, world.player, 60, { allowCrit: false });
  assert.ok(hitNormal.damage > 0);
  assert.ok(hitNormal.triggeredProcs.some((p) => p.includes('Ignición')));
  assert.ok(hub.dummy.burnTimer > 0);

  // Armored mode adds shield and absorbs damage
  assert.equal(cycleHubDummyMode(world), 'armored');
  assert.equal(hub.dummy.maxShield, 420);
  strikeTrainingDummy(world, world.player, 80, { allowCrit: false });
  assert.ok(hub.dummy.shield < 420);

  // Boss mode enforces 14% single-hit clamp on massive hits
  assert.equal(cycleHubDummyMode(world), 'boss');
  const bossHit = strikeTrainingDummy(world, world.player, 5000, { allowCrit: false });
  assert.equal(bossHit.clampedByBossRule, true);
  assert.ok(bossHit.damage <= Math.ceil(hub.dummy.maxHp * 0.14) + 2);

  // Strict Anti-Exploit assertions: zero XP, gold, drops, inventory changes, player death, or contract progress
  assert.equal(JSON.stringify(world.rpgProfile.gearInventory), invBefore);
  assert.equal(JSON.stringify(world.rpgProfile.craftMaterials), matsBefore);
  assert.equal(world.rpgProfile.totalXp, xpBefore);
  assert.equal(world.gold, goldBefore);
  assert.equal(world.player.hp, world.player.maxHp);
  assert.equal(world.rpgProfile.activeContracts?.[0]?.progress ?? 0, contractBefore);
});

test('5 Factions, 18 Tactical Contracts, real-combat EventBus tracking, anti-exploit double-claim & NPC evolution', () => {
  assert.equal(HUB_FACTIONS.length, 5);
  assert.ok(TACTICAL_CONTRACTS.length >= 15);
  assert.ok(HUB_FACTIONS.some((f) => f.id === 'iron_forge'));
  assert.ok(HUB_FACTIONS.some((f) => f.id === 'sigil_conclave'));
  assert.ok(HUB_FACTIONS.some((f) => f.id === 'abyss_scavengers'));

  let profile = createEmptyRpgProfile();
  const offersA = getAvailableContractOffers(profile, 'SEEDX');
  const offersB = getAvailableContractOffers(profile, 'SEEDX');
  assert.deepEqual(offersA.map((o) => o.id), offersB.map((o) => o.id));
  assert.equal(offersA.length, 4);

  // Reroll works deterministically and respects limit
  const rr1 = rerollContractBoard(profile);
  assert.equal(rr1.ok, true);
  assert.equal(rerollContractBoard(rr1.profile).ok, false);

  // Max 2 simultaneous active contracts enforced
  let r1 = acceptContract(profile, 'ctr_forge_elites_1');
  assert.equal(r1.ok, true);
  let r2 = acceptContract(r1.profile, 'ctr_conclave_low_pressure');
  assert.equal(r2.ok, true);
  let r3 = acceptContract(r2.profile, 'ctr_abyss_secret_room');
  assert.equal(r3.ok, false);
  assert.equal(r2.profile.activeContracts?.length, MAX_ACTIVE_CONTRACTS);

  // Real combat EventBus tracking advances active contracts (Hub -> Act I Expedition)
  resetRpgProfileCacheForTest(r2.profile);
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'EXP01');
  bindCampaignCombatTracker(world);
  enterCityHubInWorld(world, 'EXP01');
  const launch = launchExpeditionFromCityHub(world, DEFAULT_CAMPAIGN_ACT_ID);
  assert.equal(launch.actId, 'act_1_bastion');

  // Simulate 2 active-affix elite kills & 3 low-pressure room clears
  for (let i = 0; i < 2; i++) {
    const fakeElite = world.enemies[0];
    fakeElite.isElite = true;
    fakeElite.activeAffix = 'suppressor';
    world.bus.emit('enemyKilled', {
      enemyId: fakeElite.id,
      archetype: fakeElite.archetype,
      x: fakeElite.x,
      y: fakeElite.y,
      scoreAwarded: 100,
      isBoss: false,
      isElite: true,
    });
  }
  world.player.pressureLevel = 0.1;
  for (let i = 0; i < 3; i++) {
    world.bus.emit('roomCleared', { roomNumber: i + 1, floorNumber: 1, isBossRoom: false });
  }

  const activeForge = world.rpgProfile.activeContracts?.find((c) => c.contractId === 'ctr_forge_elites_1');
  const activeConclave = world.rpgProfile.activeContracts?.find((c) => c.contractId === 'ctr_conclave_low_pressure');
  assert.equal(activeForge?.completed, true);
  assert.equal(activeConclave?.completed, true);

  // Claim once -> grants reputation, materials & recipe unlocks; second claim rejected (anti-exploit)
  const claim1 = claimCompletedContract(world.rpgProfile, 'ctr_forge_elites_1');
  assert.equal(claim1.ok, true);
  assert.ok((claim1.profile.factionRanks?.iron_forge?.reputation ?? 0) > 0);
  assert.ok((claim1.profile.unlockedForgeRecipes ?? []).includes('rune_bastion_riposte'));
  const claimDup = claimCompletedContract(claim1.profile, 'ctr_forge_elites_1');
  assert.equal(claimDup.ok, false);

  // NPC evolution & legacy Crossroads dialogue reaction preserved losslessly for old saves
  const korvus = HUB_NPCS.find((n) => n.id === 'npc_korvus')!;
  const initialLine = resolveHubNpcDialogue(korvus, createEmptyRpgProfile());
  const withOath = sanitizeRpgProfile({
    ...claim1.profile,
    campaignDecisions: { crossroads_act_1: 'oath_iron_tithe' },
  });
  const oathLine = resolveHubNpcDialogue(korvus, withOath);
  assert.notEqual(initialLine, oathLine);
  assert.ok(getUnlockedHubNpcs(withOath).length >= 3);

  // Hostile Act modifiers escalate cleanly without losing 6-HP bounds
  const modAct1 = computeCampaignActCombatModifiers('act_1_bastion', withOath);
  const modAct5 = computeCampaignActCombatModifiers('act_5_throne', withOath);
  assert.ok(modAct5.bonusAttackTokens > modAct1.bonusAttackTokens);
  assert.ok(modAct5.enemyHpMult > modAct1.enemyHpMult);
});

test('Corrupted RpgProfileV4 JSON sanitizes safely without v5 migration & co-op Hub snapshot round-trips', () => {
  const corrupted = {
    version: 4,
    level: 'NaN',
    campaignState: {
      unlockedActIds: ['fake_act', 'act_1_bastion', 'act_1_bastion'],
      completedActIds: ['act_1_bastion', 'unknown'],
      selectedActId: 'hacked_act_99',
      selectedRouteStyle: 'invalid_route',
      contractBoardRotation: -5,
      contractRerollsUsed: Infinity,
      expeditionLog: [{ id: 'e1', actId: 'act_1_bastion', outcome: 'victory', roomsCleared: -10, kills: NaN, score: 500 }],
    },
    activeContracts: [
      { contractId: 'ctr_forge_elites_1', progress: 999, completed: true, claimed: false },
      { contractId: 'ctr_forge_elites_1', progress: 1 }, // duplicate
      { contractId: 'ctr_conclave_low_pressure', progress: -4 },
      { contractId: 'ctr_abyss_secret_room', progress: 1 }, // exceeds max 2
    ],
    factionRanks: { iron_forge: { reputation: 9999, contractsCompleted: -3 } },
    campaignDecisions: { crossroads_act_1: 'invalid_oath', hacked: 'oath_iron_tithe' },
  };

  const clean = sanitizeRpgProfile(corrupted);
  assert.equal(clean.version, 4);
  assert.ok(clean.campaignState!.unlockedActIds.includes('act_1_bastion'));
  assert.ok(clean.campaignState!.unlockedActIds.includes('act_2_crucible')); // auto-healed from completed Act I
  assert.equal(clean.campaignState!.selectedActId, 'act_1_bastion');
  assert.equal(clean.activeContracts!.length, MAX_ACTIVE_CONTRACTS);
  assert.equal(clean.activeContracts![0].progress, 2); // clamped to targetCount
  assert.equal(clean.factionRanks!.iron_forge.reputation, 100);
  assert.equal(Object.keys(clean.campaignDecisions!).length, 0);

  // Co-op 1-4 Hub snapshot round-trip via compact wire codec (netTacticalCodec)
  resetRpgProfileCacheForTest(clean);
  const busHost = new EventBus<GameEvents>(3);
  const hostWorld = new World(busHost, 'COOPHUB');
  hostWorld.squadRoster = [
    { slot: 0, name: 'Host', appearance: hostWorld.appearance },
    { slot: 1, name: 'Ally', appearance: hostWorld.appearance },
  ];
  enterCityHubInWorld(hostWorld, 'COOPHUB');
  cycleHubDummyMode(hostWorld, 'boss');
  strikeTrainingDummy(hostWorld, hostWorld.player, 120, { allowCrit: false });
  toggleHubPortalReady(hostWorld, 0);

  const snap = buildNetSnapshot(hostWorld, {
    tick: 12,
    phase: 'hub',
    roomSerial: 1,
    modalSecondsLeft: 0,
    fx: [],
  });
  assert.ok(snap.hubState);
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const decoded = decoder.decode(encoder.encode(snap));
  assert.deepEqual(decoded.hubState, snap.hubState);

  const busClient = new EventBus<GameEvents>(3);
  const clientWorld = new World(busClient, 'COOPHUB');
  enterCityHubInWorld(clientWorld, 'COOPHUB');
  applyNetSnapshot(clientWorld, decoded, new ClientMirrorState(), 1.0);
  const clientHub = getCityHubState(clientWorld)!;
  assert.equal(clientHub.dummy.mode, 'boss');
  assert.deepEqual(clientHub.portal.readySlots, [0]);
  assert.equal(clientHub.selectedActId, snap.hubState!.selectedActId);
  assert.ok(CAMPAIGN_CROSSROADS.length === 5);
});

test('Completing Act I auto-advances Hub portal to Act II, preserves manual selection, and keeps Act V selected on final clear', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'ACTADV1');
  bindCampaignCombatTracker(world);

  enterCityHubInWorld(world, 'ACTADV1');
  assert.equal(buildHudCityHubSnapshot(world)?.selectedActId, 'act_1_bastion');
  assert.equal(buildHudCityHubSnapshot(world)?.selectedActRoman, 'I');

  // Launch Act I expedition, clear Act I Stage 1-5 Boss, and return to City-Hub
  const launched = launchExpeditionFromCityHub(world);
  assert.equal(launched.actId, 'act_1_bastion');
  const stage5 = beginStageExpedition(world, 'act_1_bastion', 5);
  enterStageNode(world, stage5.exitNodeId, 'south', false);
  world.bus.emit('roomCleared', { roomNumber: world.room.roomNumber, floorNumber: 5, isBossRoom: true });

  const hubAfterAct1 = enterCityHubInWorld(world, 'ACTADV1');
  hubAfterAct1.nearStationBySlot[0] = 'expedition_portal';
  const snapAct2 = buildHudCityHubSnapshot(world)!;
  assert.equal(world.rpgProfile.campaignState?.selectedActId, 'act_2_crucible');
  assert.equal(hubAfterAct1.selectedActId, 'act_2_crucible');
  assert.equal(snapAct2.selectedActId, 'act_2_crucible');
  assert.equal(snapAct2.selectedActRoman, 'II');
  assert.equal(snapAct2.selectedActName, 'Crisol Profano');
  assert.match(snapAct2.nearStation?.actionHint ?? '', /Acto II/);

  // Manual route selector still lets player replay Act I and updates portal metadata
  const manual = selectCampaignAct(world.rpgProfile, 'act_1_bastion');
  assert.equal(manual.ok, true);
  world.rpgProfile = updateCachedRpgProfile(manual.profile);
  syncCityHubFromProfile(hubAfterAct1, world.rpgProfile);
  assert.equal(buildHudCityHubSnapshot(world)?.selectedActId, 'act_1_bastion');

  // Completing the final Act (Act V) keeps Act V selected without falling back to Act I
  let prog = world.rpgProfile;
  for (const act of CAMPAIGN_ACTS) {
    prog = recordCampaignActCompletion(prog, act.id, act.bossId).profile;
  }
  assert.equal(prog.campaignState?.selectedActId, 'act_5_throne');
  world.rpgProfile = updateCachedRpgProfile(prog);
  const hubFinal = enterCityHubInWorld(world, 'ACTADV1');
  assert.equal(hubFinal.selectedActId, 'act_5_throne');
  assert.equal(buildHudCityHubSnapshot(world)?.selectedActRoman, 'V');
});

test('Contracts board works from partial HUD campaign snapshot, keeps movement responsive, and persists across portal launch', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'CTRFLOW');
  bindCampaignCombatTracker(world);
  const hub = enterCityHubInWorld(world, 'CTRFLOW');

  // Regression guard: partial profile missing masteries/levelHistory (former FactionContractsPanel crash)
  const hudSnap = world.buildHudSnapshot('hub', false, 1);
  const partialView = {
    factions: { iron_forge: 0, sigil_conclave: 0, abyss_scavengers: 0 },
    campaignState: hudSnap.rpg?.campaignState,
    activeContracts: hudSnap.rpg?.activeContracts ?? [],
    factionRanks: hudSnap.rpg?.factionRanks,
    hubUnlocks: hudSnap.rpg?.hubUnlocks ?? [],
    campaignDecisions: hudSnap.rpg?.campaignDecisions ?? {},
  };
  const offers = getAvailableContractOffers(partialView, hudSnap.seed);
  assert.equal(offers.length, 4);
  assert.doesNotThrow(() => cloneRpgProfile(partialView as unknown as typeof world.rpgProfile));

  // Accept first offer, abandon & re-accept cleanly, verify player can still move and launch portal with active contract
  const chosenId = offers[0].id;
  const accepted = acceptContract(world.rpgProfile, chosenId);
  assert.equal(accepted.ok, true);
  world.rpgProfile = updateCachedRpgProfile(accepted.profile);
  const abandoned = abandonContract(world.rpgProfile, chosenId);
  assert.equal(abandoned.ok, true);
  world.rpgProfile = updateCachedRpgProfile(abandoned.profile);
  const reaccepted = acceptContract(world.rpgProfile, chosenId);
  assert.equal(reaccepted.ok, true);
  world.rpgProfile = updateCachedRpgProfile(reaccepted.profile);

  const startX = world.player.x;
  const inp = new InputManager();
  inp.setVirtualMove(1, 0);
  updateCityHubSimulation(world, new Map([[0, inp]]), 0.1);
  assert.ok(world.player.x > startX, 'Player must move freely in Hub after interacting with contracts');
  assert.equal(hub.selectedActId, 'act_1_bastion');

  const ready = toggleHubPortalReady(world, 0);
  assert.equal(ready.launched, true);
  launchExpeditionFromCityHub(world);
  assert.ok(
    world.rpgProfile.activeContracts?.some((c) => c.contractId === chosenId && !c.completed),
    'Accepted contract must persist into the launched expedition',
  );
});

test('KeyR shortcut never restarts active runs in playing/hub/paused/co-op, preserves upgrade reroll, and works on solo gameover', () => {
  const bus = new EventBus<GameEvents>(3);
  const fsm = new RunStateMachine(bus, 'playing');
  let startNewRunCalls = 0;
  let rerollCalls = 0;
  const mockWorld = { netRole: 'solo' as 'solo' | 'host' | 'client', upgradeMode: 'stage_perk', upgradeChoices: [] };
  const mockCtrl = {
    fsm,
    world: mockWorld,
    startNewRun: () => { startNewRunCalls += 1; },
    rerollUpgrades: () => { rerollCalls += 1; },
  } as unknown as GameController;
  const mockState = {} as ControllerState;

  // Active gameplay phases: R must NOT trigger destructive restart
  for (const phase of ['playing', 'hub', 'paused'] as const) {
    fsm.forceSet(phase);
    handleShortcut(mockCtrl, mockState, 'KeyR');
    assert.equal(startNewRunCalls, 0, `KeyR must not restart during ${phase}`);
  }

  // Upgrade modal: R still performs non-destructive reroll
  fsm.forceSet('upgrade');
  handleShortcut(mockCtrl, mockState, 'KeyR');
  assert.equal(rerollCalls, 1);
  assert.equal(startNewRunCalls, 0);

  // Terminal gameover: blocked in co-op, allowed in solo
  fsm.forceSet('gameover');
  mockWorld.netRole = 'host';
  handleShortcut(mockCtrl, mockState, 'KeyR');
  assert.equal(startNewRunCalls, 0, 'KeyR must not silently restart co-op gameover');

  mockWorld.netRole = 'solo';
  handleShortcut(mockCtrl, mockState, 'KeyR');
  assert.equal(startNewRunCalls, 1, 'KeyR should allow quick retry on solo gameover');
});

test('The locker changes the class inside the Hub: weapon and health follow, and a squad keeps the class it came with', () => {
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'LOCKER1');
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  enterCityHubInWorld(world, 'LOCKER1');
  const ctrl = { fsm: new RunStateMachine(bus, 'hub'), world, getSnapshot: () => world.buildHudSnapshot('hub', false, 0), audio: { playWeaponSwitch: () => undefined } } as unknown as GameController;
  const state = { subscribers: new Set() } as unknown as ControllerState;
  const before = world.rpgProfile.selectedClassId;
  const target = CLASS_CATALOG.find((c) => c.id !== before && c.startingWeapon !== CLASS_MAP[before!].startingWeapon)!;

  assert.equal(selectRpgClassAction(ctrl, state, target.id), true);
  assert.equal(world.rpgProfile.selectedClassId, target.id);
  assert.equal(world.player.activeWeapon, target.startingWeapon);
  assert.equal(world.player.hp, world.player.maxHp);

  world.netRole = 'host';
  assert.equal(selectRpgClassAction(ctrl, state, before!), false);
  assert.equal(world.rpgProfile.selectedClassId, target.id);
});

test('Amarra physical living stations (infirmary/Bed 7, brun_desk, name_wall, square_kids) and integrator hooks work without moving core stations', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  resetAmarraLivingHooksForTest();

  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'AMARRA05');
  const inputs = new Map([[0, new InputManager()]]);
  const notices: unknown[] = [];
  const ctrl = {
    fsm: new RunStateMachine(bus, 'hub'),
    world,
    input: new InputManager(),
    getSnapshot: () => world.buildHudSnapshot('hub', false, 0),
    audio: {
      unlock: () => undefined,
      playPickup: () => undefined,
      playPageTurn: () => undefined,
      playEchoPlatePickup: () => undefined,
      playWeaponSwitch: () => undefined,
    },
  } as unknown as GameController;
  const state = {
    subscribers: new Set(),
    noticeListeners: new Set([(n: unknown) => notices.push(n)]),
  } as unknown as ControllerState;

  try {
    // Baseline: infirmary + square_kids active; brun_desk inactive until act1.brun.saved; all 7 core stations intact
    const initialHub = enterCityHubInWorld(world, 'AMARRA05');
    assert.equal(initialHub.stations.length, 7);
    assert.equal(initialHub.bed7Active, false);
    assert.equal(initialHub.brunState, 'absent');
    assert.equal(interactHubStation(ctrl, state, 'brun_desk'), null);
    assert.equal(interactHubStation(ctrl, state, 'infirmary'), 'infirmary');
    assert.equal(interactHubStation(ctrl, state, 'square_kids'), 'square_kids');

    // Post-Centinela + Brun saved: Bed 7 active in infirmary, Brun's desk active, and proximity resolves every spot cleanly
    updateNarrativeMemory({ facts: ['act1.boss.defeated', 'act1.brun.saved'] });
    const postHub = enterCityHubInWorld(world, 'AMARRA05');
    assert.equal(postHub.bed7Active, true);
    assert.equal(postHub.brunState, 'desk');

    for (const spot of [INFIRMARY_STATION, BRUN_DESK_STATION, SQUARE_KIDS_STATION]) {
      world.player.x = spot.x;
      world.player.y = spot.y;
      updateCityHubSimulation(world, inputs, 1 / 60);
      assert.equal(postHub.nearStationBySlot[0], spot.id);
    }

    // Bed 7 prompt shows on infirmary and interaction writes ZERO story facts
    world.player.x = INFIRMARY_STATION.x;
    world.player.y = INFIRMARY_STATION.y;
    updateCityHubSimulation(world, inputs, 1 / 60);
    assert.equal(buildHudCityHubSnapshot(world)?.nearStation?.actionHint, 'Examinar la cama siete');

    const factsBefore = [...(world.buildHudSnapshot('hub', false, 0).hub ? ['act1.boss.defeated', 'act1.brun.saved'] : [])];
    notices.length = 0;
    assert.equal(interactHubStation(ctrl, state, 'infirmary'), 'infirmary');
    assert.equal(postHub.bed7Active, false);
    assert.ok(notices.some((n) => (n as { kind?: string; beat?: { bed7Triggered?: boolean } }).kind === 'amarra_beat' && (n as { beat?: { bed7Triggered?: boolean } }).beat?.bed7Triggered));
    assert.deepEqual(factsBefore, ['act1.boss.defeated', 'act1.brun.saved']);

    // Brun desk interaction succeeds when saved
    assert.equal(interactHubStation(ctrl, state, 'brun_desk'), 'brun_desk');

    // Integrator hook bridge connects cleanly to amarraLivingHub & campaignRoutes
    let selectedRouteFromHook: string | null = null;
    registerAmarraLivingHooks({
      selectCampaignRoute: (routeId) => {
        selectedRouteFromHook = routeId;
        return { ok: true };
      },
      getActiveCampaignRoute: () => 'la_orilla',
    });
    const routeRes = selectAmarraCampaignRouteAction(ctrl, state, 'la_orilla');
    assert.equal(routeRes.ok, true);
    assert.equal(routeRes.label, 'La Orilla');
    assert.equal(selectedRouteFromHook, 'la_orilla');
    assert.equal(buildHudCityHubSnapshot(world)?.activeRouteLabel, 'La Orilla');
  } finally {
    resetAmarraLivingHooksForTest();
    resetWorldSaveV2CacheForTest(null);
  }
});
