import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../engine/EventBus';
import { launchExpeditionFromCityHub } from '../hub/cityHubSimulation';
import { createDefaultNarrativeMemory } from '../narrative/narrativeMemory';
import { createEmptyRpgProfile } from '../rpg/rpgCharacter';
import {
  getCachedRpgProfile,
  invalidateRpgProfileCache,
  LEGACY_PROFILE_STORAGE_KEY_V1,
  loadRpgProfile,
  resetRpgProfileCacheForTest,
  RPG_PROFILE_STORAGE_KEY_V2,
  RPG_PROFILE_STORAGE_KEY_V3,
  RPG_PROFILE_STORAGE_KEY_V4,
  saveRpgProfile,
} from '../rpg/rpgPersistence';
import type { GameEvents } from '../types';
import { World } from '../World';
import { createRunSessionState } from '../world/runStateStore';
import {
  ACTIVE_SLOT_STORAGE_KEY,
  CAMPAIGN_SLOT_IDS,
  ensureLegacySlotMigration,
  getActiveCampaignSlotId,
  listCampaignSlotSummaries,
  resetCampaignSlot,
  resolveSlotKey,
  setActiveCampaignSlotId,
  SLOT_MIGRATION_FLAG_KEY,
  startNewCampaignInSlot,
} from './campaignSlots';
import { captureRunSuspendSave } from './runSaveSerializer';
import { loadRunSuspendSave, saveRunSuspendSave } from './runSaveStorage';
import { RUN_SAVE_STORAGE_KEY, type RunSaveStorageLike } from './runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getCachedWorldSaveV2,
  invalidateWorldSaveV2Cache,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  saveWorldSaveV2,
} from './worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from './worldSaveTypes';
import { formatCampaignSlotRow, pickDefaultNewCampaignSlot, resolveTitleMenu } from '../../ui/title/titleMenu';

function createMemStorage(): RunSaveStorageLike & { dump(): Record<string, string> } {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    dump: () => Object.fromEntries(data.entries()),
  };
}

function makeSampleSuspendSave(seed = 'SLOT_TEST_01') {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const w = new World(new EventBus<GameEvents>(3), seed);
  launchExpeditionFromCityHub(w, 'act_2_crucible', seed);
  w.enemies = [];
  const snap = captureRunSuspendSave(w, { ...createRunSessionState(), runKills: 9, runSeconds: 75 }, 'room_calm', 1700001234567);
  assert.ok(snap, 'sample suspend save must be captured');
  return snap;
}

test('legacy 3-store save migrates losslessly and idempotently to slot-1 while preserving global settings', () => {
  const store = createMemStorage();
  const legacyProfile = {
    ...createEmptyRpgProfile(),
    level: 7,
    totalXp: 4200,
    runs: 4,
    campaignState: {
      ...createEmptyRpgProfile().campaignState!,
      selectedActId: 'act_3_veil' as const,
      completedActIds: ['act_1_bastion', 'act_2_crucible'] as const,
    },
  };
  const legacyWorld = {
    ...createDefaultWorldSaveV2(1700000000000),
    securedShards: 480,
    discoveredSectors: ['outpost_gate', 'slag_crossroads'],
    narrativeMemory: {
      ...createDefaultNarrativeMemory(),
      facts: ['reyes.fell', 'act1.brun.saved'],
      knownNames: ['rosa_uran', 'teo_marks'],
      restedNames: ['rosa_uran', 'teo_marks'],
      runsCompleted: 2,
    },
  };
  const legacyRun = makeSampleSuspendSave('LEGACY_MIG01');

  store.setItem(RPG_PROFILE_STORAGE_KEY_V4, JSON.stringify(legacyProfile));
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify(legacyWorld));
  store.setItem(RUN_SAVE_STORAGE_KEY, JSON.stringify(legacyRun));
  store.setItem('jueguitoxd.shakeScale', '0.5');
  store.setItem('jueguitoxd.audio.master', '0.8');

  assert.equal(ensureLegacySlotMigration(store), true);
  assert.equal(store.getItem(SLOT_MIGRATION_FLAG_KEY), '1');
  assert.equal(getActiveCampaignSlotId(store), 'slot-1');

  // Verify all 3 stores load losslessly via slot-1
  const loadedRpg = loadRpgProfile(store);
  const loadedWorld = loadWorldSaveV2(store);
  const loadedRun = loadRunSuspendSave(store);
  assert.equal(loadedRpg.level, 7);
  assert.equal(loadedRpg.runs, 4);
  assert.equal(loadedRpg.campaignState?.selectedActId, 'act_3_veil');
  assert.equal(loadedWorld.securedShards, 480);
  assert.deepEqual(loadedWorld.narrativeMemory?.facts, ['reyes.fell', 'act1.brun.saved']);
  assert.deepEqual(loadedWorld.narrativeMemory?.restedNames, ['rosa_uran', 'teo_marks']);
  assert.equal(loadedRun?.seed, 'LEGACY_MIG01');

  // Global user preferences remain un-slotted and untouched
  assert.equal(store.getItem('jueguitoxd.shakeScale'), '0.5');
  assert.equal(store.getItem('jueguitoxd.audio.master'), '0.8');

  // Summaries reflect slot-1 occupied and slot-2/slot-3 empty
  const summaries = listCampaignSlotSummaries(store);
  assert.deepEqual(summaries.map((s) => s.slotId), [...CAMPAIGN_SLOT_IDS]);
  assert.equal(summaries[0].occupied, true);
  assert.equal(summaries[0].level, 7);
  assert.equal(summaries[0].restedNames, 2);
  assert.equal(summaries[0].hasSuspendedRun, true);
  assert.equal(summaries[0].actId, 'act_2_crucible');
  assert.equal(summaries[1].occupied, false);
  assert.equal(summaries[2].occupied, false);

  // Idempotency: updating slot-1 then re-running migration never overwrites newer slot-1 data
  saveRpgProfile({ ...loadedRpg, level: 9 }, store);
  assert.equal(ensureLegacySlotMigration(store), false);
  assert.equal(loadRpgProfile(store).level, 9);
});

test('starting a new campaign in slot-2 yields clean level 1, empty NarrativeMemory.facts, no suspended run, leaving slot-1 untouched, and switching back restores slot-1', () => {
  const store = createMemStorage();
  const slot1Profile = { ...createEmptyRpgProfile(), level: 6, totalXp: 2800, runs: 3 };
  const slot1World = {
    ...createDefaultWorldSaveV2(1700000100000),
    securedShards: 310,
    narrativeMemory: {
      ...createDefaultNarrativeMemory(),
      facts: ['reyes.fell', 'act1.gate.ilsa'],
      restedNames: ['rosa_uran'],
    },
  };
  const slot1Run = makeSampleSuspendSave('SLOT1_RUN');

  store.setItem(RPG_PROFILE_STORAGE_KEY_V4, JSON.stringify(slot1Profile));
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify(slot1World));
  store.setItem(RUN_SAVE_STORAGE_KEY, JSON.stringify(slot1Run));

  // Start a brand-new campaign in slot-2
  const started = startNewCampaignInSlot('slot-2', store, 1700000999000);
  assert.equal(started.slotId, 'slot-2');
  assert.equal(getActiveCampaignSlotId(store), 'slot-2');
  assert.equal(store.getItem(ACTIVE_SLOT_STORAGE_KEY), 'slot-2');

  // Verify slot-2 is completely clean across all 3 stores
  const slot2Rpg = loadRpgProfile(store);
  const slot2World = loadWorldSaveV2(store);
  const slot2Run = loadRunSuspendSave(store);
  assert.equal(slot2Rpg.level, 1);
  assert.equal(slot2Rpg.totalXp, 0);
  assert.equal(slot2Rpg.runs, 0);
  assert.equal(slot2Rpg.campaignState?.selectedActId, 'act_1_bastion');
  assert.deepEqual(slot2World.narrativeMemory?.facts, []);
  assert.deepEqual(slot2World.narrativeMemory?.restedNames, []);
  assert.equal(slot2World.securedShards, 0);
  assert.equal(slot2Run, null);

  // Mutate slot-2 to verify write isolation
  saveWorldSaveV2(
    {
      ...slot2World,
      securedShards: 42,
      narrativeMemory: { ...createDefaultNarrativeMemory(), facts: ['slot2.only'] },
    },
    store,
  );

  // Switch back to slot-1 and verify all 3 stores are intact
  assert.equal(setActiveCampaignSlotId('slot-1', store), 'slot-1');
  const restoredRpg = loadRpgProfile(store);
  const restoredWorld = loadWorldSaveV2(store);
  const restoredRun = loadRunSuspendSave(store);
  assert.equal(restoredRpg.level, 6);
  assert.equal(restoredRpg.runs, 3);
  assert.equal(restoredWorld.securedShards, 310);
  assert.deepEqual(restoredWorld.narrativeMemory?.facts, ['reyes.fell', 'act1.gate.ilsa']);
  assert.deepEqual(restoredWorld.narrativeMemory?.restedNames, ['rosa_uran']);
  assert.equal(restoredRun?.seed, 'SLOT1_RUN');

  // Switch back to slot-2 and verify slot-2's own progress persisted separately
  setActiveCampaignSlotId('slot-2', store);
  assert.equal(loadWorldSaveV2(store).securedShards, 42);
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory?.facts, ['slot2.only']);
});

test('legacy v3/v2/v1 RPG profiles migrate only to slot-1 and never leak into slot-2 or slot-3', () => {
  const cases = [
    { key: RPG_PROFILE_STORAGE_KEY_V3, payload: { ...createEmptyRpgProfile(), version: 3, level: 5 }, expectedLevel: 5 },
    { key: RPG_PROFILE_STORAGE_KEY_V2, payload: { version: 2, level: 4, xp: 0, totalXp: 500, unspentPoints: 2 }, expectedLevel: 4 },
    { key: LEGACY_PROFILE_STORAGE_KEY_V1, payload: { runs: 8, kills: 120, bestStage: 2, bestRoom: 5, playSeconds: 900, coopRuns: 0, daily: {} }, expectedLevel: 1 },
  ];

  for (const c of cases) {
    const store = createMemStorage();
    store.setItem(c.key, JSON.stringify(c.payload));
    ensureLegacySlotMigration(store);
    assert.equal(loadRpgProfile(store).level, c.expectedLevel, `slot-1 migrated from ${c.key}`);
    if (c.key === LEGACY_PROFILE_STORAGE_KEY_V1) {
      assert.equal(loadRpgProfile(store).runs, 8);
    }

    setActiveCampaignSlotId('slot-2', store);
    const slot2 = loadRpgProfile(store);
    assert.equal(slot2.level, 1);
    assert.equal(slot2.runs, 0);
  }
});

test('resetCampaignSlot wipes slot-1 including legacy keys without affecting slot-2 or global prefs', () => {
  const store = createMemStorage();
  store.setItem(RPG_PROFILE_STORAGE_KEY_V4, JSON.stringify({ ...createEmptyRpgProfile(), level: 8 }));
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify({ ...createDefaultWorldSaveV2(500), securedShards: 999 }));
  store.setItem(RUN_SAVE_STORAGE_KEY, JSON.stringify(makeSampleSuspendSave('TO_WIPE')));
  store.setItem('jueguitoxd.graphicsQuality', 'high');

  startNewCampaignInSlot('slot-2', store, 1700002000000);
  saveRpgProfile({ ...createEmptyRpgProfile(), level: 3 }, store);

  resetCampaignSlot('slot-1', store);
  setActiveCampaignSlotId('slot-1', store);
  assert.equal(loadRpgProfile(store).level, 1);
  assert.equal(loadWorldSaveV2(store).securedShards, 0);
  assert.equal(loadRunSuspendSave(store), null);
  assert.equal(store.getItem(RPG_PROFILE_STORAGE_KEY_V4), null);
  assert.equal(store.getItem(WORLD_SAVE_STORAGE_KEY), null);
  assert.equal(store.getItem(RUN_SAVE_STORAGE_KEY), null);

  // slot-2 and global preferences remain intact
  setActiveCampaignSlotId('slot-2', store);
  assert.equal(loadRpgProfile(store).level, 3);
  assert.equal(store.getItem('jueguitoxd.graphicsQuality'), 'high');
});

test('corrupted JSON in any slot falls back safely without throwing', () => {
  const store = createMemStorage();
  ensureLegacySlotMigration(store);
  for (const slotId of CAMPAIGN_SLOT_IDS) {
    store.setItem(resolveSlotKey(RPG_PROFILE_STORAGE_KEY_V4, slotId), '{not valid json');
    store.setItem(resolveSlotKey(WORLD_SAVE_STORAGE_KEY, slotId), '<<<corrupt>>>');
    store.setItem(resolveSlotKey(RUN_SAVE_STORAGE_KEY, slotId), '{"schemaVersion":1,"broken":');
  }

  const summaries = listCampaignSlotSummaries(store);
  assert.equal(summaries.length, 3);
  for (const summary of summaries) {
    assert.equal(summary.occupied, false);
    assert.equal(summary.level, 1);
    assert.equal(summary.restedNames, 0);
    assert.equal(summary.hasSuspendedRun, false);
    assert.equal(summary.savedAt, 0);
  }

  for (const slotId of CAMPAIGN_SLOT_IDS) {
    setActiveCampaignSlotId(slotId, store);
    assert.equal(loadRpgProfile(store).level, 1);
    assert.equal(loadWorldSaveV2(store).securedShards, 0);
    assert.equal(loadRunSuspendSave(store), null);
  }
});

test('module cache invalidators reset cached RPG and World profiles cleanly', () => {
  resetRpgProfileCacheForTest({ ...createEmptyRpgProfile(), level: 11 });
  assert.equal(getCachedRpgProfile().level, 11);
  invalidateRpgProfileCache();
  assert.equal(getCachedRpgProfile().level, 1);

  resetWorldSaveV2CacheForTest({ ...createDefaultWorldSaveV2(777), securedShards: 650 });
  assert.equal(getCachedWorldSaveV2().securedShards, 650);
  invalidateWorldSaveV2Cache();
  assert.equal(getCachedWorldSaveV2().securedShards, 0);
});

test('title menu slot helpers pick empty slots and format Mara table slot rows cleanly', () => {
  const store = createMemStorage();
  store.setItem(RPG_PROFILE_STORAGE_KEY_V4, JSON.stringify({ ...createEmptyRpgProfile(), level: 4, runs: 2 }));
  store.setItem(
    WORLD_SAVE_STORAGE_KEY,
    JSON.stringify({
      ...createDefaultWorldSaveV2(1700000500000),
      narrativeMemory: { ...createDefaultNarrativeMemory(), restedNames: ['rosa_uran'] },
    }),
  );
  const run = makeSampleSuspendSave('TITLE_SLOT_TEST');
  ensureLegacySlotMigration(store);
  saveRunSuspendSave(run, store);

  const summaries = listCampaignSlotSummaries(store);
  assert.equal(pickDefaultNewCampaignSlot(summaries, 'slot-1'), 'slot-2');
  assert.deepEqual(formatCampaignSlotRow(summaries[0], 0), {
    label: 'Ranura 1',
    detail: 'Acto 2 · Nivel 4 · 1 nombre · En curso',
  });
  assert.deepEqual(formatCampaignSlotRow(summaries[1], 1), {
    label: 'Ranura 2',
    detail: 'Vacía',
  });

  const menu = resolveTitleMenu({ savedRun: null, rpg: undefined, runsPlayed: 0, challenge: null, activeSlot: summaries[0] });
  assert.equal(menu.defaultOption, 'continue');
  assert.equal(menu.options[0].disabled, false);
});
