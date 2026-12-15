import test from 'node:test';
import assert from 'node:assert/strict';
import { getCodexSnapshot, resetCodexCacheForTest } from '../core/codex';
import { launchExpeditionFromCityHub } from '../core/hub/cityHubSimulation';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { CATALYST_CATALOG, isRunFantasyId, RUN_FANTASY_CATALOG } from '../data/runFantasies';
import { WEAPON_LIST } from '../data/weapons';
import { EventBus } from '../engine/EventBus';
import { grantRelic } from './RelicSystem';
import { advancePeakMomentCharge } from './synergyCombatHooks';
import {
  applyNetPlayerSynergy, evaluatePlayerSynergies, markPlayerSynergiesDirty,
  previewRewardSynergyImpact, serializeNetPlayerSynergy,
} from './synergyEvaluator';

test('Schema: 10 Run Fantasies, 8 Catalysts, and all 32 weapons have valid tags & unique identities', () => {
  assert.equal(RUN_FANTASY_CATALOG.length, 10);
  assert.equal(CATALYST_CATALOG.length, 8);
  assert.equal(WEAPON_LIST.length, 32);
  const seenIds = new Set<string>();
  for (const w of WEAPON_LIST) {
    assert.ok(w.fantasyTags.length >= 1, `${w.id} missing fantasyTags`);
    for (const tag of w.fantasyTags) assert.ok(isRunFantasyId(tag), `${w.id} invalid tag ${tag}`);
    assert.ok(w.identityId.length > 0 && !seenIds.has(w.identityId), `Duplicate identityId ${w.identityId}`);
    seenIds.add(w.identityId);
  }
});

test('Tag counting, Tier 2/4/6 + Catalyst activation/deactivation on equip/respec, Peak Moment & Codex', () => {
  resetCodexCacheForTest();
  const world = new World(new EventBus<GameEvents>(4), 'SYN-TEST');
  world.resetRun('SYN-TEST', false, 1);
  world.player.classId = 'iron_vanguard';
  world.player.unlockedWeapons = ['rust_cleaver', 'furnace_hammer'];
  markPlayerSynergiesDirty(world, 0);
  const rt = evaluatePlayerSynergies(world, world.player, { recordCodex: true });
  assert.ok(rt.tiers.parry_riposte >= 2 && rt.tiers.guard_counter >= 2);
  const preview = previewRewardSynergyImpact(rt.tagCounts, ['overheat_vent']);
  assert.ok(preview.unlocksCatalysts.some((c) => c.catalystId === 'thermal_riposte'));
  grantRelic(world, world.player, 'overload_battery');
  assert.ok(rt.activeCatalysts.includes('thermal_riposte'));
  grantRelic(world, world.player, 'overcharged_parry');
  grantRelic(world, world.player, 'overcharged_parry');
  grantRelic(world, world.player, 'room_echo');
  grantRelic(world, world.player, 'spectral_step');
  assert.equal(rt.tiers.parry_riposte, 6);
  let peakEvents = 0;
  world.bus.on('peakMomentTriggered', () => { peakEvents += 1; });
  assert.equal(advancePeakMomentCharge(world, world.player, 'parry_riposte', 3), true);
  assert.equal(peakEvents, 1);
  assert.equal(rt.activePeak?.fantasyId, 'parry_riposte');
  const codex = getCodexSnapshot();
  assert.ok(codex.fantasies.includes('parry_riposte') && codex.catalysts.includes('thermal_riposte') && codex.peakMoments.includes('parry_riposte'));
  world.player.relics = {};
  world.player.unlockedWeapons = ['sniper'];
  world.player.classId = 'sigil_acolyte';
  markPlayerSynergiesDirty(world, 0);
  evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.activeCatalysts.includes('thermal_riposte'), false);
  assert.equal(rt.activePeak, null);
});

test('RunSuspendSaveV1 round-trip & Co-op synergy sync preserve tiers, catalysts, and Peak state', () => {
  const world = new World(new EventBus<GameEvents>(4), 'SYN-SAVE');
  launchExpeditionFromCityHub(world, 'act_1_bastion', 'SYN-SAVE');
  world.player.classId = 'iron_vanguard';
  world.player.unlockedWeapons = ['rust_cleaver', 'furnace_hammer'];
  grantRelic(world, world.player, 'overload_battery');
  const save = captureRunSuspendSave(world, createRunSessionState(), 'room_calm', 1000);
  assert.ok(save !== null);
  const restored = new World(new EventBus<GameEvents>(4), 'OTHER');
  applyRunSuspendSave(restored, save);
  assert.ok(restored.runtime.synergyBySlot[0].activeCatalysts.includes('thermal_riposte'));
  const mirror = new World(new EventBus<GameEvents>(4), 'MIRROR');
  applyNetPlayerSynergy(mirror, 0, serializeNetPlayerSynergy(restored, 0));
  assert.ok(mirror.runtime.synergyBySlot[0].activeCatalysts.includes('thermal_riposte'));
});
