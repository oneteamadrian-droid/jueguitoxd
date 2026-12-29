import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../engine/EventBus';
import { World } from '../core/World';
import type { GameEvents } from '../core/types';
import {
  createDefaultNarrativeMemory,
  sanitizeNarrativeMemory,
} from '../core/narrative/narrativeMemory';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { beginWorldCampaignExpedition } from '../core/rpg/campaignAndContracts';
import { beginStageExpedition } from '../core/expedition/stageRoomPersistence';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
} from '../core/save/worldSaveStore';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { ACT1_COMPUERTA_ORDER_SCENE } from '../data/scenes';
import type { SquadAllyId } from '../data/squadAllies';
import { createAct1RoomsRunState, getAct1BatteriesExtraElites } from './act1RoomsSystem';
import { getPlayerAmmo } from './ammo';
import {
  beginAct1GateStandoff,
  buildGateOrderSceneDef,
  GATE_SCENE_COUNTS,
  GATE_SCENE_TEXTS,
  GATE_SCENE_TIMING,
  getGateSceneState,
  resetGateSceneForTest,
  resolveAct1GateChoice,
  stepAct1GateStandoff,
} from './gateSceneSystem';
import { getPlayerMedkitState } from './medkitSystem';
import { createSquadAllyEntity } from './squadAllySystem';
import { createSquadAllyWound } from './squadAllyTypes';

function createMemStorage(): RunSaveStorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}

function setupAct1CompuertaWorld(allyId: SquadAllyId, switchesCut = 0) {
  const store = createMemStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const bus = new EventBus<GameEvents>();
  const world = new World(bus, `GATE-${allyId.toUpperCase()}`);
  beginWorldCampaignExpedition(world, 'act_1_bastion', 'balanced_vanguard');
  beginStageExpedition(world, 'act_1_bastion', 2);
  world.runtime.squadAlly = {
    assignedAllyId: allyId,
    activeAlly: createSquadAllyEntity(allyId, world.player.x + 56, world.player.y),
    wound: createSquadAllyWound(),
    pendingCharges: [],
    decision: 'pending',
    decisionPromptPending: true,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };
  const act1Rooms = createAct1RoomsRunState(world.seed);
  act1Rooms.switchesCut = switchesCut;
  world.runtime.act1Rooms = act1Rooms;
  return { world, store };
}

test('1) Compuerta opening stages companion at bulkhead and plays Kael two-beat radio order with 2 s pause', () => {
  const { world, store } = setupAct1CompuertaWorld('ilsa');
  const standoff = beginAct1GateStandoff(world, store);
  assert.ok(standoff);
  assert.equal(standoff.phase, 'kael_order_beat1');
  assert.equal(standoff.allyId, 'ilsa');
  assert.equal(standoff.survivingTeammateId, 'teo');
  assert.equal(world.runtime.squadAlly?.activeAlly?.x, standoff.bulkheadPos.x);

  const sceneDef = buildGateOrderSceneDef(world, 'ilsa');
  assert.equal(sceneDef.mode, 'framing');
  assert.equal(sceneDef.steps.length, 3);
  assert.equal(sceneDef.steps[0]?.kind, 'line');
  assert.equal(sceneDef.steps[0]?.kind === 'line' ? sceneDef.steps[0].text : '', 'Cierre la compuerta. Es una orden.');
  assert.equal(sceneDef.steps[1]?.kind, 'silence');
  assert.equal(sceneDef.steps[1]?.durationMs, 2000);
  assert.equal(sceneDef.steps[2]?.kind, 'line');
  assert.equal(sceneDef.steps[2]?.kind === 'line' ? sceneDef.steps[2].text : '', 'Es una orden mía.');
  assert.ok(sceneDef.camera && typeof sceneDef.camera.targetX === 'number');
  assert.equal(sceneDef.actors?.[0]?.id, 'ilsa');

  // Step through beat 1 (2.4 s) -> 2 s pause -> beat 2 (2.4 s) -> awaiting_choice.
  stepAct1GateStandoff(world, GATE_SCENE_TIMING.kaelBeat1Sec);
  assert.equal(getGateSceneState(world)?.phase, 'kael_order_pause');
  stepAct1GateStandoff(world, GATE_SCENE_TIMING.kaelPauseSec);
  assert.equal(getGateSceneState(world)?.phase, 'kael_order_beat2');
  stepAct1GateStandoff(world, GATE_SCENE_TIMING.kaelBeat2Sec);
  assert.equal(getGateSceneState(world)?.phase, 'awaiting_choice');

  resetGateSceneForTest(world);
  resetWorldSaveV2CacheForTest(null);
});

test('2) Cerrar (sacrificed): tosses medkit + ammo pack BEFORE sealing, records act1GateSacrificedAllyId & Amarra survivor', () => {
  for (const allyId of ['ilsa', 'teo'] as const) {
    const { world, store } = setupAct1CompuertaWorld(allyId);
    const otherId: SquadAllyId = allyId === 'ilsa' ? 'teo' : 'ilsa';
    world.player.activeWeapon = 'shotgun'; // ballistic heavy calibre
    const medkits = getPlayerMedkitState(world, world.player);
    medkits.charges = 0;
    const ammoBefore = getPlayerAmmo(world, world.player).reserve.heavy;
    const pickupsBefore = world.pickups.length;

    beginAct1GateStandoff(world, store);
    const res = resolveAct1GateChoice(world, 'sacrificed', store);

    assert.equal(res.ok, true);
    assert.equal(res.choice, 'sacrificed');
    assert.equal(res.allyId, allyId);
    assert.equal(res.giftTossedBeforeSeal, true, 'medkit & ammo gift tossed BEFORE bulkhead sealed');
    assert.ok(res.medkitsAdded >= 1, 'medkit gift refilled player medkits');
    assert.ok(medkits.charges >= 1);
    assert.ok(res.ammoAdded > 0, 'ammo gift replenished reserve');
    assert.equal(getPlayerAmmo(world, world.player).reserve.heavy, ammoBefore + res.ammoAdded);
    assert.equal(world.pickups.length, pickupsBefore + 1, 'physical ammo pack landed at Tres feet');
    assert.equal(world.runtime.squadAlly?.activeAlly, null, 'bulkhead sealed companion out');
    assert.equal(getGateSceneState(world)?.bulkheadSealed, true);
    assert.equal(res.sacrificedAllyId, allyId);
    assert.equal(res.amarraReactionAllyId, otherId, 'surviving teammate marked for Amarra reaction');
    assert.equal(res.civiliansSaved, GATE_SCENE_COUNTS.evacueesTotal);
    assert.equal(res.civiliansLost, 0);

    // Persisted in NarrativeMemory for Centinela Phase 2 & Amarra.
    const savedMem = loadWorldSaveV2(store).narrativeMemory ?? createDefaultNarrativeMemory();
    assert.equal(hasStoryFact(savedMem, 'act1.gate.sacrificed'), true);
    assert.equal(savedMem.act1GateSacrificedAllyId, allyId);
    assert.ok(savedMem.fallenAllies.includes(allyId));

    resetGateSceneForTest(world);
    resetWorldSaveV2CacheForTest(null);
  }
});

test('3) Aguantar (preserved): companion stays alive at Tres side and 23 civilians are lost', () => {
  const { world, store } = setupAct1CompuertaWorld('teo');
  beginAct1GateStandoff(world, store);
  const res = resolveAct1GateChoice(world, 'preserved', store);

  assert.equal(res.ok, true);
  assert.equal(res.choice, 'preserved');
  assert.equal(world.runtime.squadAlly?.activeAlly?.id, 'teo');
  assert.equal(res.civiliansLost, 23);
  assert.equal(res.civiliansSaved, 41);
  assert.equal(res.sacrificedAllyId, null);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.gate.preserved'), true);
  assert.equal(getNarrativeMemory(store).act1GateSacrificedAllyId, null);

  resetGateSceneForTest(world);
  resetWorldSaveV2CacheForTest(null);
});

test('4) Apagar las baterías (batteries): locked until both switches cut; saves everyone without turret cover & Kael disobeys', () => {
  // With only 1 switch cut, batteries choice is rejected cleanly.
  const locked = setupAct1CompuertaWorld('ilsa', 1);
  beginAct1GateStandoff(locked.world, locked.store);
  const blocked = resolveAct1GateChoice(locked.world, 'batteries', locked.store);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'batteries_locked');
  assert.equal(locked.world.runtime.squadAlly?.decision, 'pending');
  resetGateSceneForTest(locked.world);

  // With both switches cut (2/2), batteries choice succeeds.
  const open = setupAct1CompuertaWorld('ilsa', 2);
  beginAct1GateStandoff(open.world, open.store);
  assert.equal(getGateSceneState(open.world)?.batteriesAvailable, true);
  const res = resolveAct1GateChoice(open.world, 'batteries', open.store);
  assert.equal(res.ok, true);
  assert.equal(res.choice, 'batteries');
  assert.equal(open.world.runtime.squadAlly?.activeAlly?.id, 'ilsa', 'companion survives');
  assert.equal(res.civiliansSaved, 64);
  assert.equal(res.civiliansLost, 0);
  assert.equal(res.turretCoverDisabled, true);
  assert.equal(res.kaelDisobeyedPact, true);
  assert.equal(hasStoryFact(getNarrativeMemory(open.store), 'act1.gate.batteries'), true);
  assert.equal(getAct1BatteriesExtraElites(open.world), 1, 'final stretch runs without turret cover');

  resetGateSceneForTest(open.world);
  resetWorldSaveV2CacheForTest(null);
});

test('5) NarrativeMemory act1GateSacrificedAllyId sanitizes losslessly for legacy saves and valid/invalid values', () => {
  const legacy = sanitizeNarrativeMemory({ runsCompleted: 2, facts: ['intro.seen'] });
  assert.equal(legacy.runsCompleted, 2);
  assert.equal(legacy.act1GateSacrificedAllyId, undefined);

  assert.equal(sanitizeNarrativeMemory({ act1GateSacrificedAllyId: 'ilsa' }).act1GateSacrificedAllyId, 'ilsa');
  assert.equal(sanitizeNarrativeMemory({ act1GateSacrificedAllyId: 'teo' }).act1GateSacrificedAllyId, 'teo');
  assert.equal(sanitizeNarrativeMemory({ act1GateSacrificedAllyId: null }).act1GateSacrificedAllyId, null);
  assert.equal(sanitizeNarrativeMemory({ act1GateSacrificedAllyId: 'bogus' }).act1GateSacrificedAllyId, undefined);
});

test('6) Compuerta staging copy obeys CANON rules and contains zero cold RPG % modifiers', () => {
  const GENDERED_ADDRESS = /bienvenid[oa]s?|(?<!\p{L})(?:sol[oa] tú|tú sol[oa]|ven(?:\.\.\.)? sol[oa])(?!\p{L})/iu;
  const VOSOTROS = /(?<!\p{L})(?!dieciséis|veintiséis)(?:vosotr[oa]s|vuestr[oa]s?|sois|\p{L}+[áé]is|\p{L}{3,}aos)(?!\p{L})/iu;
  const DESIGN_JARGON = /(?<!\p{L})(?:builds?|procs?|endgame|hub|tokens?)(?!\p{L})/iu;

  const lines = [
    GATE_SCENE_TEXTS.eyebrow,
    GATE_SCENE_TEXTS.title,
    GATE_SCENE_TEXTS.kaelOrderBeat1,
    GATE_SCENE_TEXTS.kaelOrderBeat2,
    GATE_SCENE_TEXTS.kaelDisobeysLine,
    GATE_SCENE_TEXTS.standoffContext('Ilsa', 'Escudera'),
    GATE_SCENE_TEXTS.closeLabel,
    GATE_SCENE_TEXTS.closeDesc('Ilsa'),
    GATE_SCENE_TEXTS.holdLabel,
    GATE_SCENE_TEXTS.holdDesc('Teo'),
    GATE_SCENE_TEXTS.batteriesLabel,
    GATE_SCENE_TEXTS.batteriesDesc('Ilsa'),
    GATE_SCENE_TEXTS.noticeClosed('Ilsa'),
    GATE_SCENE_TEXTS.noticeHeld('Teo'),
    GATE_SCENE_TEXTS.noticeBatteries('Ilsa'),
    ...ACT1_COMPUERTA_ORDER_SCENE.steps.flatMap((s) => (s.kind === 'line' ? [s.text] : [])),
  ];

  for (const line of lines) {
    assert.doesNotMatch(line, GENDERED_ADDRESS, line);
    assert.doesNotMatch(line, VOSOTROS, line);
    assert.doesNotMatch(line, DESIGN_JARGON, line);
    assert.doesNotMatch(line, /%|\bCD\b/, `No cold RPG % modifiers in Compuerta copy: ${line}`);
  }
});
