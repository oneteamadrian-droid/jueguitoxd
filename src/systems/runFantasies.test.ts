import test from 'node:test';
import assert from 'node:assert/strict';
import { getCodexSnapshot, resetCodexCacheForTest } from '../core/codex';
import { launchExpeditionFromCityHub } from '../core/hub/cityHubSimulation';
import { applyNetFx, bindHostFxCollector } from '../core/net/netFxPipeline';
import { applyNetSnapshot, applyPrivateState, ClientMirrorState } from '../core/net/snapshotApplier';
import { buildNetSnapshot, buildPrivateState } from '../core/net/snapshotSerializer';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { GameEvents, NetFxEvent } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { CATALYST_CATALOG, isRunFantasyId, RUN_FANTASY_CATALOG } from '../data/runFantasies';
import { WEAPON_LIST } from '../data/weapons';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { captureRngStates } from '../engine/rngStreams';
import { grantRelic } from './RelicSystem';
import {
  advancePeakMomentCharge,
  onSynergyDash,
  onSynergyEnemyKilled,
  tickSynergyCombatRuntime,
} from './synergyCombatHooks';
import {
  applyNetPlayerSynergy,
  buildHudRunSynergySnapshot,
  evaluatePlayerSynergies,
  markPlayerSynergiesDirty,
  previewRewardSynergyImpact,
  previewWeaponSynergyCallout,
  serializeNetPlayerSynergy,
} from './synergyEvaluator';
import { buildRelicDraftOptions } from './relics/relicDraft';
import { SeededRng } from '../engine/SeededRng';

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

test('Tag counting, Tier 2/4/6 + Catalyst activation/deactivation on equip/respec, Peak Moment & Codex auto-unlock', () => {
  resetCodexCacheForTest();
  const world = new World(new EventBus<GameEvents>(4), 'SYN-TEST');
  world.resetRun('SYN-TEST', false, 1);
  world.player.classId = 'iron_vanguard';
  world.player.unlockedWeapons = ['rust_cleaver', 'furnace_hammer'];
  markPlayerSynergiesDirty(world, 0);

  // Even if HUD snapshot reads synergies first (recordCodex: false), next combat tick must auto-unlock Codex!
  const hudBeforeTick = buildHudRunSynergySnapshot(world, world.player);
  assert.ok(hudBeforeTick.topFantasies.some((f) => f.id === 'parry_riposte' && f.tier >= 2));
  assert.equal(getCodexSnapshot().fantasies.includes('parry_riposte'), false);

  tickSynergyCombatRuntime(world, world.player, 0.016);
  assert.equal(getCodexSnapshot().fantasies.includes('parry_riposte'), true);
  assert.equal(getCodexSnapshot().fantasies.includes('guard_counter'), true);

  const rt = evaluatePlayerSynergies(world, world.player, { recordCodex: true });
  const preview = previewRewardSynergyImpact(rt.tagCounts, ['overheat_vent']);
  assert.ok(preview.unlocksCatalysts.some((c) => c.catalystId === 'thermal_riposte'));

  // Loot/reward draft cards expose synergyCallout for matching Fantasies/Catalysts
  const draft = buildRelicDraftOptions(world, world.player, 3, new SeededRng('DRAFT-CALLOUT'));
  assert.equal(draft.length, 3);
  for (const opt of draft) {
    assert.ok(opt.synergyCallout, `Relic draft option ${opt.id} missing synergyCallout`);
    assert.ok(opt.synergyCallout.addedTags.length >= 1);
  }
  const weaponPreview = previewWeaponSynergyCallout(rt.tagCounts, 'flamethrower');
  assert.ok(weaponPreview.addedTags.includes('overheat_vent'));

  let tierEvents = 0;
  let catalystEvents = 0;
  let peakEvents = 0;
  world.bus.on('fantasyTierUnlocked', () => { tierEvents += 1; });
  world.bus.on('catalystTriggered', () => { catalystEvents += 1; });
  world.bus.on('peakMomentTriggered', () => { peakEvents += 1; });

  grantRelic(world, world.player, 'overload_battery');
  assert.ok(rt.activeCatalysts.includes('thermal_riposte'));
  assert.ok(catalystEvents >= 1);

  grantRelic(world, world.player, 'overcharged_parry');
  grantRelic(world, world.player, 'overcharged_parry');
  grantRelic(world, world.player, 'room_echo');
  grantRelic(world, world.player, 'spectral_step');
  assert.equal(rt.tiers.parry_riposte, 5);
  assert.ok(tierEvents >= 1);

  assert.equal(advancePeakMomentCharge(world, world.player, 'parry_riposte', 3), true);
  assert.equal(peakEvents, 1);
  assert.equal(rt.activePeak?.fantasyId, 'parry_riposte');

  const codex = getCodexSnapshot();
  assert.ok(codex.fantasies.includes('parry_riposte'));
  assert.ok(codex.catalysts.includes('thermal_riposte'));
  assert.ok(codex.peakMoments.includes('parry_riposte'));

  // Respec / swap clears deactivated Catalyst & active Peak deterministically
  world.player.relics = {};
  world.player.unlockedWeapons = ['sniper'];
  world.player.classId = 'sigil_acolyte';
  markPlayerSynergiesDirty(world, 0);
  evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.activeCatalysts.includes('thermal_riposte'), false);
  assert.equal(rt.activePeak, null);
});

test('RunSuspendSaveV1 round-trip preserves active fantasy tiers, Catalysts, Peak timers, Codex unlocks, and deterministic respec', () => {
  resetCodexCacheForTest();
  const world = new World(new EventBus<GameEvents>(4), 'SYN-SAVE-FULL');
  launchExpeditionFromCityHub(world, 'act_1_bastion', 'SYN-SAVE-FULL');

  // Build Tier 6 parry_riposte + thermal_riposte Catalyst + active Peak Moment
  world.player.classId = 'iron_vanguard';
  world.player.unlockedWeapons = ['rust_cleaver', 'furnace_hammer'];
  grantRelic(world, world.player, 'overload_battery');
  grantRelic(world, world.player, 'overcharged_parry');
  grantRelic(world, world.player, 'overcharged_parry');
  grantRelic(world, world.player, 'room_echo');
  grantRelic(world, world.player, 'spectral_step');
  assert.equal(advancePeakMomentCharge(world, world.player, 'parry_riposte', 3), true);

  const preSaveRt = world.runtime.synergyBySlot[0];
  assert.equal(preSaveRt.tiers.parry_riposte, 5);
  assert.ok(preSaveRt.activeCatalysts.includes('thermal_riposte'));
  assert.equal(preSaveRt.activePeak?.fantasyId, 'parry_riposte');

  const save = captureRunSuspendSave(world, createRunSessionState(), 'save_and_exit', 42000);
  assert.ok(save !== null);
  assert.ok(save.codexDiscoveries?.fantasies.includes('parry_riposte'));
  assert.ok(save.codexDiscoveries?.catalysts.includes('thermal_riposte'));
  assert.ok(save.codexDiscoveries?.peakMoments.includes('parry_riposte'));

  // Simulate full reload with wiped in-memory Codex cache
  resetCodexCacheForTest();
  assert.equal(getCodexSnapshot().fantasies.length, 0);

  const restored = new World(new EventBus<GameEvents>(4), 'DIFFERENT-SEED');
  applyRunSuspendSave(restored, save);

  const restoredRt = restored.runtime.synergyBySlot[0];
  assert.equal(restoredRt.tiers.parry_riposte, 5);
  assert.ok(restoredRt.activeCatalysts.includes('thermal_riposte'));
  assert.equal(restoredRt.activePeak?.fantasyId, 'parry_riposte');
  assert.deepEqual(captureRngStates(restored.rngs), captureRngStates(world.rngs));

  // Codex discoveries survived Save & Exit -> Reload
  const codexAfterReload = getCodexSnapshot();
  assert.ok(codexAfterReload.fantasies.includes('parry_riposte'));
  assert.ok(codexAfterReload.catalysts.includes('thermal_riposte'));
  assert.ok(codexAfterReload.peakMoments.includes('parry_riposte'));

  // Deterministic respec recalculation after restore
  restored.player.relics = {};
  restored.player.unlockedWeapons = ['flick'];
  restored.player.classId = 'sigil_acolyte';
  markPlayerSynergiesDirty(restored, 0);
  const respecA = evaluatePlayerSynergies(restored, restored.player, { recordCodex: false });
  const countsA = { ...respecA.tagCounts };
  const tiersA = { ...respecA.tiers };
  assert.equal(respecA.tiers.parry_riposte, 0);
  assert.equal(respecA.activeCatalysts.includes('thermal_riposte'), false);
  assert.equal(respecA.activePeak, null);

  // Re-evaluating same state yields identical counts & tiers deterministically
  markPlayerSynergiesDirty(restored, 0);
  const respecB = evaluatePlayerSynergies(restored, restored.player, { recordCodex: false });
  assert.deepEqual(respecB.tagCounts, countsA);
  assert.deepEqual(respecB.tiers, tiersA);
});

test('Co-op wire sync: NetWorldSnapshot + SnapshotDeltaEncoder/Decoder + NetPrivateState + NetFxEvent replicate Fantasies, Catalysts, Peak, and Turret Overdrive', () => {
  const host = new World(new EventBus<GameEvents>(8), 'COOP-SYN-1');
  host.resetRun('COOP-SYN-1', false, 1);
  host.netRole = 'host';
  host.player.classId = 'iron_vanguard';
  host.player.unlockedWeapons = ['rust_cleaver', 'furnace_hammer'];
  grantRelic(host, host.player, 'overload_battery');
  grantRelic(host, host.player, 'overcharged_parry');
  grantRelic(host, host.player, 'overcharged_parry');
  grantRelic(host, host.player, 'room_echo');
  grantRelic(host, host.player, 'spectral_step');

  const fxSink: NetFxEvent[] = [];
  const stopFx = bindHostFxCollector(host, fxSink, () => true);

  assert.equal(advancePeakMomentCharge(host, host.player, 'parry_riposte', 3), true);
  host.bus.emit('fantasyTierUnlocked', {
    slot: 0,
    fantasyId: 'parry_riposte',
    tier: 5,
    name: 'Hoja de Contragolpe',
    color: '#fde047',
    x: host.player.x,
    y: host.player.y,
  });
  host.bus.emit('chaliceDryFire', { slot: 0, x: host.player.x, y: host.player.y });
  host.turrets.push({
    id: host.allocId(),
    ownerSlot: 0,
    weaponId: 'turret_pod',
    x: host.player.x + 80,
    y: host.player.y,
    aimAngle: 0,
    life: 8,
    maxLife: 11,
    fireCooldown: 0.2,
    fireInterval: 0.34,
    overdriveTimer: 1.5,
    damage: 24,
    color: '#10b981',
  });
  stopFx();

  // Encode & decode full snapshot through MultiplayerClient's SnapshotDeltaEncoder / SnapshotDeltaDecoder
  const rawSnap = buildNetSnapshot(host, {
    tick: 120,
    phase: 'playing',
    roomSerial: 1,
    modalSecondsLeft: 0,
    fx: fxSink,
  });
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const wire = encoder.encode(rawSnap);
  const decoded = decoder.decode(wire);

  assert.equal(decoded.players[0].peakFantasyId, 'parry_riposte');
  assert.ok((decoded.players[0].peakRemainingSec ?? 0) > 4.0);
  assert.equal(decoded.turrets?.[0].overdriveTimer, 1.5);

  const guest = new World(new EventBus<GameEvents>(8), 'COOP-SYN-1');
  guest.enterClientMirror();
  const mirrorState = new ClientMirrorState();
  applyNetSnapshot(guest, decoded, mirrorState, 1000);

  const priv = buildPrivateState(host, 0, 0);
  assert.ok(priv !== null);
  applyPrivateState(guest, priv, mirrorState);

  const guestRt = guest.runtime.synergyBySlot[0];
  assert.equal(guestRt.tiers.parry_riposte, 5);
  assert.ok(guestRt.activeCatalysts.includes('thermal_riposte'));
  assert.equal(guestRt.activePeak?.fantasyId, 'parry_riposte');
  assert.equal(guest.turrets[0]?.overdriveTimer, 1.5);

  // Replay compact NetFxEvents on guest bus
  const guestEvents: string[] = [];
  guest.bus.on('fantasyTierUnlocked', () => guestEvents.push('fantasy_tier'));
  guest.bus.on('peakMomentTriggered', () => guestEvents.push('peak_moment'));
  guest.bus.on('chaliceDryFire', () => guestEvents.push('chalice_dry'));
  for (const ev of decoded.fxEvents) applyNetFx(guest, ev);
  assert.ok(guestEvents.includes('fantasy_tier'));
  assert.ok(guestEvents.includes('peak_moment'));
  assert.ok(guestEvents.includes('chalice_dry'));

  // Direct NetPlayerSynergyState round-trip parity
  const mirror2 = new World(new EventBus<GameEvents>(4), 'MIRROR2');
  applyNetPlayerSynergy(mirror2, 0, serializeNetPlayerSynergy(host, 0));
  assert.ok(mirror2.runtime.synergyBySlot[0].activeCatalysts.includes('thermal_riposte'));
  assert.equal(mirror2.runtime.synergyBySlot[0].activePeak?.fantasyId, 'parry_riposte');
});

test('Determinism: identical seeded synergy combat runs yield bit-identical world.rngs and combat state', () => {
  const runScenario = () => {
    const world = new World(new EventBus<GameEvents>(4), 'DET-SYN-SEED');
    world.resetRun('DET-SYN-SEED', false, 1);
    world.player.classId = 'abyss_stalker';
    world.player.unlockedWeapons = ['chakram', 'sawblade'];
    grantRelic(world, world.player, 'spectral_step');
    grantRelic(world, world.player, 'kinetic_ricochet');
    grantRelic(world, world.player, 'kinetic_ricochet');
    grantRelic(world, world.player, 'fractured_prism');

    for (let i = 0; i < 4; i++) {
      world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: world.player.x + 20 + i * 10,
        y: world.player.y,
        vx: 700,
        vy: 0,
        radius: 5,
        damage: 24,
        maxLife: 1.2,
        pierceLeft: 0,
        color: '#38bdf8',
      });
    }
    onSynergyDash(world, world.player, 1, 0);
    tickSynergyCombatRuntime(world, world.player, 0.2);
    if (world.enemies[0]) {
      onSynergyEnemyKilled(world, world.player, world.enemies[0], 40);
    }
    return {
      rngs: captureRngStates(world.rngs),
      root: world.rng.getState(),
      activeProjectiles: world.projectiles.activeCount(),
      tiers: { ...world.runtime.synergyBySlot[0].tiers },
      catalysts: [...world.runtime.synergyBySlot[0].activeCatalysts],
    };
  };

  const a = runScenario();
  const b = runScenario();
  assert.deepEqual(a, b);
});
