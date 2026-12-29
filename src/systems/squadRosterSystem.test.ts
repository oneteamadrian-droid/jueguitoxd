import assert from 'node:assert/strict';
import test from 'node:test';
import {
  beginStageExpedition,
  enterStageNode,
} from '../core/expedition/stageRoomPersistence';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { EventBus } from '../engine/EventBus';
import { getActiveAct1RoomProps, onAct1CombatRoomSpawned } from './act1RoomsSystem';
import { joinReyes } from './reyesSystem';
import {
  chooseActiveSquadAlly,
  getAct1SquadRoster,
  getActiveSquadAllyId,
  getOverwatchSquadAllyId,
  isAllyInAct1Squad,
  recruitAct1SquadAlly,
  resolveSquadBreachDecision,
} from './squadAllySystem';
import { getSquadAllyWound, isSquadAllyRetired, retireSquadAlly } from './squadAllyWounds';
import { getActiveStoryRoomInstance } from './storyRoomSystem';

const memStore = (): RunSaveStorageLike => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
};

test('1) 200 seeds: full Act 1 squad guarantees Ilsa letter AND Teo story room in 100% of campaigns', () => {
  let ilsaOnPoint = 0;
  let teoOnPoint = 0;
  let ilsaLetterCount = 0;
  let teoRehearsalCount = 0;

  for (let i = 0; i < 200; i++) {
    resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100 + i));
    const seed = `FULL-SQUAD-SEED-${i}`;
    const world = new World(new EventBus<GameEvents>(), seed);

    // Stage 1-1: squad forms with both Ilsa and Teo (+ Reyes before Tregua)
    const stage1 = beginStageExpedition(world, 'act_1_bastion', 1);
    const point = getActiveSquadAllyId(world);
    const overwatch = getOverwatchSquadAllyId(world);
    assert.ok(point === 'ilsa' || point === 'teo', `${seed} must have a point ally`);
    assert.ok(overwatch === 'ilsa' || overwatch === 'teo', `${seed} must have an overwatch ally`);
    assert.notEqual(point, overwatch, `${seed} point and overwatch must be distinct`);
    assert.equal(isAllyInAct1Squad(world, 'ilsa'), true);
    assert.equal(isAllyInAct1Squad(world, 'teo'), true);
    if (point === 'ilsa') ilsaOnPoint += 1;
    else teoOnPoint += 1;

    // Reyes fights with you in Stage 1-1 until Tregua
    const roster = getAct1SquadRoster(world);
    assert.equal(roster.pointAllyId, point);
    assert.equal(roster.overwatchAllyId, overwatch);
    assert.equal(roster.reyesActive, true, `${seed} Reyes must join Stage 1-1 before Tregua`);

    // Teo's rehearsal story room must be booked in Stage 1-1 and have Teo present
    const storyNodeId = stage1.nodeOrder.find((id) => stage1.nodes[id].storyRoomId === 'teo_rehearsal');
    assert.ok(storyNodeId, `${seed} must book teo_rehearsal in Stage 1-1`);
    enterStageNode(world, storyNodeId, 'south');
    const inst = getActiveStoryRoomInstance(world);
    assert.ok(inst && inst.roomId === 'teo_rehearsal' && inst.teoPresent === true, `${seed} Teo must be present`);
    teoRehearsalCount += 1;

    // Stage 1-2: Ilsa's letter must appear in 100% of campaigns even when Teo walks point
    beginStageExpedition(world, 'act_1_bastion', 2);
    onAct1CombatRoomSpawned(world);
    const props = getActiveAct1RoomProps(world);
    assert.ok(
      props.some((p) => p.kind === 'ilsa_letter'),
      `${seed} (point=${point}) must spawn ilsa_letter in Stage 1-2`,
    );
    ilsaLetterCount += 1;
  }

  assert.equal(ilsaLetterCount, 200);
  assert.equal(teoRehearsalCount, 200);
  assert.ok(ilsaOnPoint > 40 && teoOnPoint > 40, `Expected both starting points across 200 seeds (ilsa=${ilsaOnPoint}, teo=${teoOnPoint})`);
  resetWorldSaveV2CacheForTest(null);
});

test('2) chooseActiveSquadAlly swaps point/overwatch at refuges and preserves wounds/retire/bandages for non-point ally', () => {
  const store = memStore();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(301));
  updateNarrativeMemory({ bandagedAllies: ['teo'] }, store);

  const bus = new EventBus<GameEvents>();
  const cues: Array<{ allyId: string; cue: string }> = [];
  bus.on('squadAllyWound', (ev) => { cues.push(ev); });
  const world = new World(bus, 'SWAP-REFUGE-1');
  beginStageExpedition(world, 'act_1_bastion', 1);

  // Force Ilsa on point, Teo on overwatch (with bandage carried from NarrativeMemory)
  const firstPoint = getActiveSquadAllyId(world)!;
  if (firstPoint !== 'ilsa') {
    const initSwap = chooseActiveSquadAlly(world, 'ilsa', store);
    assert.equal(initSwap.ok, true);
  }
  assert.equal(getActiveSquadAllyId(world), 'ilsa');
  assert.equal(getOverwatchSquadAllyId(world, store), 'teo');

  // Re-initialize overwatch bandage explicitly from store memory to test swap carryover
  if (world.runtime.squadAlly?.overwatchWound) {
    world.runtime.squadAlly.overwatchWound.bandaged = true;
    world.runtime.squadAlly.overwatchWound.returnLinePending = true;
  }

  // Choosing current point ally is idempotent
  const noop = chooseActiveSquadAlly(world, 'ilsa', store);
  assert.equal(noop.ok, true);
  assert.equal(noop.reason, 'already_point');

  // Swap Teo to point: Teo keeps his bandaged flag; Ilsa moves to overwatch
  const swapToTeo = chooseActiveSquadAlly(world, 'teo', store);
  assert.equal(swapToTeo.ok, true);
  assert.equal(swapToTeo.pointAllyId, 'teo');
  assert.equal(swapToTeo.overwatchAllyId, 'ilsa');
  assert.equal(getActiveSquadAllyId(world), 'teo');
  assert.equal(getOverwatchSquadAllyId(world, store), 'ilsa');
  assert.equal(getSquadAllyWound(world, 'teo')?.bandaged, true);
  assert.equal(getSquadAllyWound(world, 'teo')?.returnLinePending, true);

  // Retire the non-point ally (Ilsa) while on overwatch: bandage persists, event emits, cannot swap her onto point
  assert.equal(retireSquadAlly(world, 'ilsa', store), true);
  assert.equal(isSquadAllyRetired(world, 'ilsa'), true);
  assert.equal(isAllyInAct1Squad(world, 'ilsa', store), false);
  assert.ok(getNarrativeMemory(store).bandagedAllies.includes('ilsa'));
  assert.ok(cues.some((c) => c.allyId === 'ilsa' && c.cue === 'retired'));

  const blockedSwap = chooseActiveSquadAlly(world, 'ilsa', store);
  assert.equal(blockedSwap.ok, false);
  assert.equal(blockedSwap.reason, 'retired');

  // Retiring Teo while on overwatch also hides him in Room A (teo_rehearsal) even if Ilsa walks point
  const w2 = new World(new EventBus<GameEvents>(), 'RETIRED-OVERWATCH-TEO');
  const g2 = beginStageExpedition(w2, 'act_1_bastion', 1);
  chooseActiveSquadAlly(w2, 'ilsa');
  assert.equal(getOverwatchSquadAllyId(w2), 'teo');
  assert.equal(retireSquadAlly(w2, 'teo'), true);
  assert.equal(isSquadAllyRetired(w2, 'teo'), true);
  const storyId = g2.nodeOrder.find((id) => g2.nodes[id].storyRoomId === 'teo_rehearsal')!;
  enterStageNode(w2, storyId, 'south');
  assert.equal(getActiveStoryRoomInstance(w2)?.teoPresent, false, 'Retired overwatch Teo triggers crate note fallback');

  // Sacrificing at the Breach locks swapping for the rest of the run
  const w3 = new World(new EventBus<GameEvents>(), 'BREACH-LOCK-SWAP');
  beginStageExpedition(w3, 'act_1_bastion', 1);
  const overwatchBeforeSac = getOverwatchSquadAllyId(w3)!;
  resolveSquadBreachDecision(w3, 'sacrificed', store);
  const afterSac = chooseActiveSquadAlly(w3, overwatchBeforeSac, store);
  assert.equal(afterSac.ok, false);
  assert.equal(afterSac.reason, 'breach_locked');

  // Co-op client cannot swap point ally
  w3.netRole = 'client';
  assert.equal(chooseActiveSquadAlly(w3, 'ilsa', store).reason, 'client');

  resetWorldSaveV2CacheForTest(null);
});

test('3) Legacy saves, co-op gating unchanged, and Reyes leaves after Tregua fact', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(302));
  const world = new World(new EventBus<GameEvents>(), 'LEGACY-SQUAD-1');
  beginStageExpedition(world, 'act_1_bastion', 1);
  const session = createRunSessionState();
  const saved = captureRunSuspendSave(world, session, 'room_calm', 1000)!;
  assert.ok(saved, 'RunSuspendSave captured for active Act 1 stage');

  // Strip new optional overwatch fields to simulate a pre-PR3 save
  const legacy = JSON.parse(JSON.stringify(saved));
  delete legacy.squadAlly.overwatchAllyId;
  delete legacy.squadAlly.overwatchWound;
  delete legacy.world.runtime.squadAlly.overwatchAllyId;
  delete legacy.world.runtime.squadAlly.overwatchWound;

  const restored = new World(new EventBus<GameEvents>(), 'OTHER');
  applyRunSuspendSave(restored, legacy, createRunSessionState());
  const point = getActiveSquadAllyId(restored)!;
  const overwatch = getOverwatchSquadAllyId(restored);
  assert.ok(overwatch !== null && overwatch !== point, 'Legacy save still resolves surviving overwatch ally');
  assert.equal(isAllyInAct1Squad(restored, 'ilsa'), true);
  assert.equal(isAllyInAct1Squad(restored, 'teo'), true);

  // Co-op client does not locally spawn Act 1 story rooms or Ilsa letter (host is authoritative)
  const coopClient = new World(new EventBus<GameEvents>(), 'COOP-CLIENT-UNCHANGED');
  coopClient.netRole = 'client';
  const coopStage1 = beginStageExpedition(coopClient, 'act_1_bastion', 1);
  assert.equal(
    coopStage1.nodeOrder.some((id) => coopStage1.nodes[id].storyRoomId === 'teo_rehearsal'),
    false,
  );
  beginStageExpedition(coopClient, 'act_1_bastion', 2);
  onAct1CombatRoomSpawned(coopClient);
  assert.equal(getActiveAct1RoomProps(coopClient).length, 0);

  // Once Reyes has fallen in the Tregua, she no longer joins Act 1 Stage 1
  updateNarrativeMemory({ facts: ['act1.reyes.fallen'] });
  const postTregua = new World(new EventBus<GameEvents>(), 'POST-TREGUA');
  beginStageExpedition(postTregua, 'act_1_bastion', 1);
  joinReyes(postTregua);
  assert.equal(getAct1SquadRoster(postTregua).reyesActive, false);

  resetWorldSaveV2CacheForTest(null);
});
