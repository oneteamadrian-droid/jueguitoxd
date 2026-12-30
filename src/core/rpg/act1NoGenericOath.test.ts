import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EventBus } from '../../engine/EventBus';
import { HUB_NPCS } from '../../data/hubNpcs';
import {
  CAMPAIGN_CROSSROADS_MAP,
  CROSSROADS_OPTION_MAP,
  isRetiredCrossroadsActId,
} from '../../data/campaignWorldLore';
import type { GameController } from '../GameController';
import type { GameEvents, HudSnapshot } from '../types';
import { World } from '../World';
import { beginStageExpedition, enterStageNode } from '../expedition/stageRoomPersistence';
import { enterCityHubInWorld, launchExpeditionFromCityHub } from '../hub/cityHubSimulation';
import { buildHudCityHubSnapshot } from '../hub/cityHubState';
import {
  bindCampaignCombatTracker,
  commitCrossroadsDecision,
  computeCampaignActCombatModifiers,
  generateCampaignActMap,
  recordCampaignActCompletion,
  resolveHubNpcDialogue,
} from './campaignAndContracts';
import { createEmptyRpgProfile } from './rpgCharacter';
import {
  loadRpgProfile,
  resetRpgProfileCacheForTest,
  RPG_PROFILE_STORAGE_KEY_V4,
  sanitizeRpgProfile,
  type StorageLike,
} from './rpgPersistence';
import { HubOverlayHud } from '../../ui/hub/HubOverlayHud';
import { HubStationModals } from '../../ui/hub/HubStationModals';

const noop = () => undefined;

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

const mockController = {
  getSuspendSavePreview: () => null,
  subscribeNotice: () => noop,
  input: { clearAll: noop, clearTaps: noop },
  audio: { playPageTurn: noop },
} as unknown as GameController;

test('Completing Acts 1-5 unlocks the next act and does NOT queue retired pendingCrossroadsActId', () => {
  assert.equal(isRetiredCrossroadsActId('act_1_bastion'), true);
  assert.equal(isRetiredCrossroadsActId('act_2_crucible'), true);
  assert.equal(isRetiredCrossroadsActId('act_3_veil'), true);
  assert.equal(isRetiredCrossroadsActId('act_4_ashes'), true);
  assert.equal(isRetiredCrossroadsActId('act_5_throne'), true);

  const initial = createEmptyRpgProfile();
  const res = recordCampaignActCompletion(initial, 'act_1_bastion', 'iron_warden');

  assert.equal(res.crossroadsQueued, false);
  assert.equal(res.unlockedNextActId, 'act_2_crucible');
  assert.ok(res.profile.campaignState?.completedActIds.includes('act_1_bastion'));
  assert.ok(res.profile.campaignState?.unlockedActIds.includes('act_2_crucible'));
  assert.equal(res.profile.campaignState?.selectedActId, 'act_2_crucible');
  assert.equal(res.profile.campaignState?.pendingCrossroadsActId, null);

  // Retired generic Act 1, Act 2 & Act 3 oaths cannot be newly sealed
  const attemptIron = commitCrossroadsDecision(res.profile, 'crossroads_act_1', 'oath_iron_tithe');
  const attemptSmuggler = commitCrossroadsDecision(res.profile, 'crossroads_act_1', 'oath_smuggler_tunnels');
  assert.equal(attemptIron.ok, false);
  assert.equal(attemptSmuggler.ok, false);
  assert.deepEqual(attemptIron.profile.campaignDecisions, {});

  const res2 = recordCampaignActCompletion(res.profile, 'act_2_crucible', 'sigil_oracle');
  assert.equal(res2.crossroadsQueued, false);
  assert.equal(res2.unlockedNextActId, 'act_3_veil');
  assert.equal(res2.profile.campaignState?.pendingCrossroadsActId, null);
  assert.equal(commitCrossroadsDecision(res2.profile, 'crossroads_act_2', 'oath_sigil_seal').ok, false);
  assert.equal(commitCrossroadsDecision(res2.profile, 'crossroads_act_2', 'oath_uncharted_flame').ok, false);

  const res3 = recordCampaignActCompletion(res2.profile, 'act_3_veil', 'glass_sovereign');
  assert.equal(res3.crossroadsQueued, false);
  assert.equal(res3.unlockedNextActId, 'act_4_ashes');
  assert.equal(res3.profile.campaignState?.pendingCrossroadsActId, null);
  assert.equal(commitCrossroadsDecision(res3.profile, 'crossroads_act_3', 'oath_shatter_veil').ok, false);
  assert.equal(commitCrossroadsDecision(res3.profile, 'crossroads_act_3', 'oath_wardens_vigil').ok, false);

  const res4 = recordCampaignActCompletion(res3.profile, 'act_4_ashes', 'cinder_seraph');
  assert.equal(res4.crossroadsQueued, false);
  assert.equal(res4.unlockedNextActId, 'act_5_throne');
  assert.equal(res4.profile.campaignState?.pendingCrossroadsActId, null);
  assert.equal(commitCrossroadsDecision(res4.profile, 'crossroads_act_4', 'oath_ashen_truce').ok, false);
  assert.equal(commitCrossroadsDecision(res4.profile, 'crossroads_act_4', 'oath_eclipse_harvest').ok, false);

  const res5 = recordCampaignActCompletion(res4.profile, 'act_5_throne', 'abyss_architect');
  assert.equal(res5.crossroadsQueued, false);
  assert.equal(res5.profile.campaignState?.pendingCrossroadsActId, null);
  assert.equal(commitCrossroadsDecision(res5.profile, 'crossroads_act_5', 'oath_crown_of_iron').ok, false);
  assert.equal(commitCrossroadsDecision(res5.profile, 'crossroads_act_5', 'oath_abyssal_sovereign').ok, false);

  // Boss node hints in Acts 1-5 do not promise a generic Crossroads Oath
  const act1Map = generateCampaignActMap('ACT1CLEAN', 'act_1_bastion', initial);
  const act2Map = generateCampaignActMap('ACT1CLEAN', 'act_2_crucible', res.profile);
  const act3Map = generateCampaignActMap('ACT1CLEAN', 'act_3_veil', res2.profile);
  const act4Map = generateCampaignActMap('ACT1CLEAN', 'act_4_ashes', res3.profile);
  const act5Map = generateCampaignActMap('ACT1CLEAN', 'act_5_throne', res4.profile);
  assert.equal(act1Map.nodeMap[act1Map.bossNodeId].rewardHint.includes('Encrucijada'), false);
  assert.equal(act2Map.nodeMap[act2Map.bossNodeId].rewardHint.includes('Encrucijada'), false);
  assert.equal(act3Map.nodeMap[act3Map.bossNodeId].rewardHint.includes('Encrucijada'), false);
  assert.equal(act4Map.nodeMap[act4Map.bossNodeId].rewardHint.includes('Encrucijada'), false);
  assert.equal(act5Map.nodeMap[act5Map.bossNodeId].rewardHint.includes('Encrucijada'), false);
});

test('Clearing Act 1 finale and returning to Amarra emits no pending crossroads banner in Hub HUD', () => {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'ACT1NOOATH');
  bindCampaignCombatTracker(world);

  enterCityHubInWorld(world, 'ACT1NOOATH');
  launchExpeditionFromCityHub(world, 'act_1_bastion');
  const stage5 = beginStageExpedition(world, 'act_1_bastion', 5);
  enterStageNode(world, stage5.exitNodeId, 'south', false);
  world.bus.emit('roomCleared', { roomNumber: world.room.roomNumber, floorNumber: 5, isBossRoom: true });

  assert.ok(world.rpgProfile.campaignState?.completedActIds.includes('act_1_bastion'));
  assert.equal(world.rpgProfile.campaignState?.pendingCrossroadsActId, null);

  enterCityHubInWorld(world, 'ACT1NOOATH');
  const hubSnap = buildHudCityHubSnapshot(world)!;
  assert.equal(hubSnap.pendingCrossroadsActId, null);

  const hud = world.buildHudSnapshot('hub', false, 0);
  const html = renderToStaticMarkup(
    React.createElement(HubOverlayHud, {
      hud,
      controller: mockController,
      isTouchMode: false,
      dailyBest: 0,
      onOpenBlacksmith: noop,
      onOpenBuildDrawer: noop,
      onOpenCodex: noop,
      onReturnToTitle: noop,
    }),
  );
  assert.equal(html.includes('open-crossroads-banner-button'), false);
  assert.equal(html.includes('✦ Juramento'), false);
});

test('Legacy RpgProfileV4 saves with Act 1 oaths (oath_iron_tithe / oath_smuggler_tunnels) load 100% losslessly', () => {
  assert.ok(CAMPAIGN_CROSSROADS_MAP.crossroads_act_1);
  assert.ok(CROSSROADS_OPTION_MAP.oath_iron_tithe);
  assert.ok(CROSSROADS_OPTION_MAP.oath_smuggler_tunnels);

  const base = createEmptyRpgProfile();
  const legacyIronPayload = {
    ...base,
    campaignState: {
      ...base.campaignState!,
      completedActIds: ['act_1_bastion'],
      unlockedActIds: ['act_1_bastion', 'act_2_crucible'],
      selectedActId: 'act_2_crucible',
      actBossesDefeated: ['iron_warden'],
      pendingCrossroadsActId: null,
    },
    campaignDecisions: {
      crossroads_act_1: 'oath_iron_tithe',
    },
  };

  const storageIron = createMemoryStorage({
    [RPG_PROFILE_STORAGE_KEY_V4]: JSON.stringify(legacyIronPayload),
  });
  const loadedIron = loadRpgProfile(storageIron);
  assert.equal(loadedIron.campaignDecisions?.crossroads_act_1, 'oath_iron_tithe');
  assert.deepEqual(loadedIron.campaignState?.completedActIds, ['act_1_bastion']);
  assert.equal(loadedIron.campaignState?.pendingCrossroadsActId, null);

  // Legacy oath mechanical effects and Korvus reaction dialogue stay intact
  const mods = computeCampaignActCombatModifiers('act_2_crucible', loadedIron);
  assert.equal(mods.activeOathCount, 1);
  assert.ok(mods.extraMaterialDrop >= 1);
  const korvus = HUB_NPCS.find((n) => n.id === 'npc_korvus')!;
  assert.match(resolveHubNpcDialogue(korvus, loadedIron), /diezmo/i);

  const legacySmugglerPayload = {
    ...legacyIronPayload,
    campaignDecisions: {
      crossroads_act_1: 'oath_smuggler_tunnels',
    },
  };
  const loadedSmuggler = sanitizeRpgProfile(legacySmugglerPayload);
  assert.equal(loadedSmuggler.campaignDecisions?.crossroads_act_1, 'oath_smuggler_tunnels');
  const mapWithLegacySmuggler = generateCampaignActMap('LEGACYMAP', 'act_2_crucible', loadedSmuggler);
  assert.equal(mapWithLegacySmuggler.hasSecretRoute, true);
});

test('Legacy profile with stale pendingCrossroadsActId="act_1_bastion" clears obsolete modal without losing progress or decisions', () => {
  const base = createEmptyRpgProfile();
  const staleSave = {
    ...base,
    campaignState: {
      ...base.campaignState!,
      completedActIds: ['act_1_bastion', 'act_2_crucible'],
      unlockedActIds: ['act_1_bastion', 'act_2_crucible', 'act_3_veil'],
      selectedActId: 'act_3_veil',
      actBossesDefeated: ['iron_warden', 'sigil_oracle'],
      pendingCrossroadsActId: 'act_1_bastion',
    },
    campaignDecisions: {
      crossroads_act_2: 'oath_sigil_seal',
    },
  };

  const storage = createMemoryStorage({
    [RPG_PROFILE_STORAGE_KEY_V4]: JSON.stringify(staleSave),
  });
  const loaded = loadRpgProfile(storage);

  assert.equal(loaded.campaignState?.pendingCrossroadsActId, null);
  assert.deepEqual(loaded.campaignState?.completedActIds, ['act_1_bastion', 'act_2_crucible']);
  assert.deepEqual(loaded.campaignState?.actBossesDefeated, ['iron_warden', 'sigil_oracle']);
  assert.equal(loaded.campaignDecisions?.crossroads_act_2, 'oath_sigil_seal');

  // Defense-in-depth: even if stale pendingCrossroadsActId='act_1_bastion' reaches UI/snapshot directly, nothing renders
  const staleHud = {
    phase: 'hub',
    isRemoteClient: false,
    multiplayerMode: 'solo',
    rpg: {
      activeContracts: [],
      campaignState: { ...loaded.campaignState!, pendingCrossroadsActId: 'act_1_bastion' },
    },
    hub: {
      evolutionTier: 2,
      unlockedNpcCount: 3,
      selectedActId: 'act_2_crucible',
      selectedActRoman: 'II',
      selectedActName: 'Crisol Profano',
      selectedActAccent: '#fb923c',
      pendingCrossroadsActId: 'act_1_bastion',
      claimableContractsCount: 0,
      nearStation: null,
      dummy: {
        mode: 'standard',
        dps: 0,
        lastHit: 0,
        lastHitWasClamped: false,
        critRatePct: 0,
        activeRuneCount: 0,
        activeDoctrineNames: [],
        activeStatuses: [],
      },
      portal: { totalPlayers: 1, readySlots: [], countdownSec: 0 },
    },
  } as unknown as HudSnapshot;

  const hudHtml = renderToStaticMarkup(
    React.createElement(HubOverlayHud, {
      hud: staleHud,
      controller: mockController,
      isTouchMode: false,
      dailyBest: 0,
      onOpenBlacksmith: noop,
      onOpenBuildDrawer: noop,
      onOpenCodex: noop,
      onReturnToTitle: noop,
    }),
  );
  assert.equal(hudHtml.includes('open-crossroads-banner-button'), false);

  const modalHtml = renderToStaticMarkup(
    React.createElement(HubStationModals, {
      modal: 'crossroads',
      hud: staleHud,
      controller: mockController,
      dailyBest: 0,
      onOpenAppearance: noop,
      onOpenBlacksmith: noop,
      onClose: noop,
      onSelectAct: noop,
      onSelectRouteStyle: noop,
      onToggleEndgameModifier: noop,
      onLaunchExpedition: noop,
      onAcceptContract: noop,
      onAbandonContract: noop,
      onClaimContract: noop,
      onRerollContracts: noop,
      onCommitCrossroads: noop,
      onOpenCodex: noop,
      notebookPage: 0,
      onTurnNotebook: noop,
    }),
  );
  assert.equal(modalHtml.includes('choose-oath-oath_iron_tithe'), false);
  assert.equal(modalHtml.includes('choose-oath-oath_smuggler_tunnels'), false);
});

test('Legacy Act 2-5 crossroads oaths load 100% losslessly while Act 5 generic Crossroads stays retired across completion, sanitization, and Hub UI', () => {
  assert.ok(CAMPAIGN_CROSSROADS_MAP.crossroads_act_2);
  assert.ok(CROSSROADS_OPTION_MAP.oath_sigil_seal);
  assert.ok(CROSSROADS_OPTION_MAP.oath_uncharted_flame);
  assert.ok(CAMPAIGN_CROSSROADS_MAP.crossroads_act_3);
  assert.ok(CROSSROADS_OPTION_MAP.oath_shatter_veil);
  assert.ok(CROSSROADS_OPTION_MAP.oath_wardens_vigil);
  assert.ok(CAMPAIGN_CROSSROADS_MAP.crossroads_act_4);
  assert.ok(CROSSROADS_OPTION_MAP.oath_ashen_truce);
  assert.ok(CROSSROADS_OPTION_MAP.oath_eclipse_harvest);
  assert.ok(CAMPAIGN_CROSSROADS_MAP.crossroads_act_5);
  assert.ok(CROSSROADS_OPTION_MAP.oath_crown_of_iron);
  assert.ok(CROSSROADS_OPTION_MAP.oath_abyssal_sovereign);

  // Legacy saved Act 2-5 crossroads oaths load losslessly and keep their combat modifiers
  const legacyActs2To5 = sanitizeRpgProfile({
    ...createEmptyRpgProfile(),
    campaignState: {
      ...createEmptyRpgProfile().campaignState!,
      completedActIds: ['act_1_bastion', 'act_2_crucible', 'act_3_veil', 'act_4_ashes', 'act_5_throne'],
      unlockedActIds: ['act_1_bastion', 'act_2_crucible', 'act_3_veil', 'act_4_ashes', 'act_5_throne'],
      selectedActId: 'act_5_throne',
      pendingCrossroadsActId: 'act_5_throne',
    },
    campaignDecisions: {
      crossroads_act_2: 'oath_sigil_seal',
      crossroads_act_3: 'oath_shatter_veil',
      crossroads_act_4: 'oath_eclipse_harvest',
      crossroads_act_5: 'oath_crown_of_iron',
    },
  });
  assert.equal(legacyActs2To5.campaignDecisions?.crossroads_act_2, 'oath_sigil_seal');
  assert.equal(legacyActs2To5.campaignDecisions?.crossroads_act_3, 'oath_shatter_veil');
  assert.equal(legacyActs2To5.campaignDecisions?.crossroads_act_4, 'oath_eclipse_harvest');
  assert.equal(legacyActs2To5.campaignDecisions?.crossroads_act_5, 'oath_crown_of_iron');
  assert.equal(legacyActs2To5.campaignState?.pendingCrossroadsActId, null);
  assert.equal(computeCampaignActCombatModifiers('act_5_throne', legacyActs2To5).activeOathCount, 4);
  assert.equal(generateCampaignActMap('LEGACY5MAP', 'act_5_throne', legacyActs2To5).hasSecretRoute, true);

  let profile = recordCampaignActCompletion(createEmptyRpgProfile(), 'act_1_bastion', 'iron_warden').profile;
  profile = recordCampaignActCompletion(profile, 'act_2_crucible', 'sigil_oracle').profile;
  profile = recordCampaignActCompletion(profile, 'act_3_veil', 'glass_sovereign').profile;
  profile = recordCampaignActCompletion(profile, 'act_4_ashes', 'cinder_seraph').profile;
  const comp5 = recordCampaignActCompletion(profile, 'act_5_throne', 'abyss_architect');
  assert.equal(comp5.crossroadsQueued, false);
  assert.equal(comp5.profile.campaignState?.pendingCrossroadsActId, null);
  assert.equal(commitCrossroadsDecision(comp5.profile, 'crossroads_act_5', 'oath_crown_of_iron').ok, false);

  // Defense-in-depth: stale pendingCrossroadsActId='act_5_throne' renders NO generic Crossroads banner in HubOverlayHud
  const staleAct5Hud = {
    phase: 'hub',
    isRemoteClient: false,
    multiplayerMode: 'solo',
    rpg: { activeContracts: [] },
    hub: {
      evolutionTier: 5,
      unlockedNpcCount: 5,
      selectedActId: 'act_5_throne',
      selectedActRoman: 'V',
      selectedActName: 'El Trono del Fin',
      selectedActAccent: '#e11d48',
      pendingCrossroadsActId: 'act_5_throne',
      claimableContractsCount: 0,
      nearStation: null,
      dummy: {
        mode: 'standard',
        dps: 0,
        lastHit: 0,
        lastHitWasClamped: false,
        critRatePct: 0,
        activeRuneCount: 0,
        activeDoctrineNames: [],
        activeStatuses: [],
      },
      portal: { totalPlayers: 1, readySlots: [], countdownSec: 0 },
    },
  } as unknown as HudSnapshot;

  const html = renderToStaticMarkup(
    React.createElement(HubOverlayHud, {
      hud: staleAct5Hud,
      controller: mockController,
      isTouchMode: false,
      dailyBest: 0,
      onOpenBlacksmith: noop,
      onOpenBuildDrawer: noop,
      onOpenCodex: noop,
      onReturnToTitle: noop,
    }),
  );
  assert.equal(html.includes('open-crossroads-banner-button'), false);
  assert.equal(html.includes('✦ Juramento'), false);
});
