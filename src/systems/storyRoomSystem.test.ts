import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateStageGraph,
  validateStageGraph,
  type StageGraph,
} from '../core/expedition/stageGraphGenerator';
import {
  buildStageMinimapSnapshot,
  generateFreshStageNodeLayout,
} from '../core/expedition/stageRoomBuilder';
import {
  advanceToNextExpeditionStage,
  beginStageExpedition,
  enterStageNode,
  saveCurrentStageRoomState,
} from '../core/expedition/stageRoomPersistence';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { syncStoryRoomAudioFrame, type StoryRoomAudioTarget } from '../core/narrative/storyRoomCues';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import {
  ACT1_STORY_FACT_IDS,
  ACT1_STORY_PROMPTS,
  ACT1_STORY_ROOM_IDS,
  ACT1_STORY_TEXTS,
  type Act1StoryRoomId,
} from '../data/act1StoryRooms';
import { STAGE_NODE_META, type ExpeditionStageIndex } from '../data/expeditionStages';
import { RADIO_COMMS_MAP } from '../data/radioCommsCatalog';
import { EventBus } from '../engine/EventBus';
import { getRadioBreathTiming } from '../engine/audio/sfxRadioComms';
import { collectDynamicLightsPooled, createDynamicLightPool } from '../renderer/layers/lightingLayer';
import { BIOME_PALETTES } from '../core/config';
import { getAmmoReadout, getPlayerAmmo } from './ammo';
import { updateCollisionSystem } from './CollisionSystem';
import { isEnemyAutoTargetable, isEnemyPassiveDamageTarget } from './enemyTargetability';
import { updatePetSystem } from './PetSystem';
import { selectRadioComm } from './radioComms';
import { recruitAct1SquadAlly, updateSquadAllySystem } from './squadAllySystem';
import {
  getActiveStoryRoomInstance,
  getStoryRoomInteractPrompt,
  interactWithStoryRoom,
  isInActiveStoryRoom,
  isNearStoryRoomInteractable,
  isSquadAllyOccupiedByStoryRoom,
  updateStoryRoomSystem,
} from './storyRoomSystem';
import { executeMeleeSlash } from './weapons/weaponMeleeAndAbility';

function makeSoloWorld(seed: string): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  return world;
}

function findStoryNodeId(graph: StageGraph): string | null {
  return graph.nodeOrder.find((id) => graph.nodes[id]?.kind === 'historia') ?? null;
}

function openForcedStoryRoom(
  seed: string,
  stage: ExpeditionStageIndex,
  roomId: Act1StoryRoomId,
  setup?: (world: World) => void,
): { world: World; graph: StageGraph; nodeId: string } {
  const world = makeSoloWorld(seed);
  setup?.(world);
  const graph = beginStageExpedition(world, 'act_1_bastion', stage);
  const nodeId = findStoryNodeId(graph);
  assert.ok(nodeId, `expected a story room node in stage 1-${stage}`);
  graph.nodes[nodeId].storyRoomId = roomId;
  world.runtime.storyRooms!.seenRoomIds = [roomId];
  enterStageNode(world, nodeId, 'south');
  return { world, graph, nodeId };
}

test('1) 100-seed (A-0..A-99) Act 1 stage check: cadence, zero overlap, zero repeats, open exits, clean HUD map', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const stages: readonly ExpeditionStageIndex[] = [1, 2, 3, 4, 5];

  // Ensure STAGE_NODE_META never leaks the explicit word "Historia".
  for (const meta of Object.values(STAGE_NODE_META)) {
    assert.doesNotMatch(meta.label, /historia/i);
    assert.doesNotMatch(meta.shortLabel, /hist/i);
  }

  for (let s = 0; s < 100; s++) {
    const seed = `A-${s}`;

    // Standalone check per stage 1-1..1-5: 1 story room guaranteed, valid graph, zero overlap, open exits.
    for (const stage of stages) {
      const world = makeSoloWorld(seed);
      const graph = beginStageExpedition(world, 'act_1_bastion', stage);
      const val = validateStageGraph(graph);
      assert.equal(val.ok, true, `${seed} s${stage} invalid graph: ${val.errors.join('; ')}`);

      const storyNodes = graph.nodeOrder
        .map((id) => graph.nodes[id])
        .filter((n) => n.kind === 'historia');
      assert.equal(storyNodes.length, 1, `${seed} s${stage} must book exactly 1 story room`);

      const story = storyNodes[0];
      assert.ok(story.storyRoomId, `${seed} s${stage} story node must carry storyRoomId`);
      assert.notEqual(story.id, graph.startNodeId);
      assert.equal(story.isStageExit, false);
      assert.equal(story.encounterKind, undefined);
      assert.notEqual(story.id, world.runtime.truce?.nodeId);
      // Story room attaches within <= 3 combat steps from start (parent dist 0..2 => story dist 1..3).
      assert.ok(
        story.distanceFromStart >= 1 && story.distanceFromStart <= 3,
        `${seed} s${stage} story distance ${story.distanceFromStart} exceeds 3 combat rooms`,
      );

      // Zero overlap with acecho/duelo/cambia/boss/safe and never > 2 dark rooms.
      let darkCount = 0;
      for (const id of graph.nodeOrder) {
        const n = graph.nodes[id];
        const layout = generateFreshStageNodeLayout(world, graph, n, 'south');
        if (layout.lightKind === 'oscura') darkCount += 1;
        if (n.kind === 'historia') {
          assert.equal(layout.lightKind, 'penumbra');
          assert.equal(layout.lampPanel, undefined);
          assert.equal(layout.isBossRoom, false);
          assert.equal(layout.isEliteRoom, false);
        }
      }
      assert.ok(darkCount <= 2, `${seed} s${stage} had ${darkCount} dark rooms`);

      // Enter the story room: zero enemies spawn, exit doors are open immediately, HUD map hides "Historia".
      enterStageNode(world, story.id, 'south');
      assert.equal(isInActiveStoryRoom(world), true);
      assert.equal(world.enemies.length, 0);
      assert.equal(world.room.exitGate.unlocked, true);
      for (const door of world.room.routeDoors ?? []) {
        assert.doesNotMatch(door.label, /historia/i);
        assert.doesNotMatch(door.sublabel, /historia/i);
      }
      const minimap = buildStageMinimapSnapshot(world);
      assert.ok(minimap);
      assert.ok(minimap.nodes.some((n) => n.id === story.id && n.kind === 'historia'));
    }

    // Full 5-stage Act 1 run (entering every booked room): books exactly 1 in stages 1, 3, 5 and none in 2, 4.
    const enteredWorld = makeSoloWorld(seed);
    let eg: StageGraph | null = beginStageExpedition(enteredWorld, 'act_1_bastion', 1);
    const enteredStages: number[] = [];
    const enteredIds: Act1StoryRoomId[] = [];
    for (let stIdx = 1; stIdx <= 5 && eg; stIdx++) {
      const sid = findStoryNodeId(eg);
      if (sid && eg.nodes[sid].storyRoomId) {
        enteredStages.push(stIdx);
        enteredIds.push(eg.nodes[sid].storyRoomId!);
        enterStageNode(enteredWorld, sid, 'south');
      }
      eg = stIdx < 5 ? advanceToNextExpeditionStage(enteredWorld) : null;
    }
    assert.deepEqual(enteredStages, [1, 3, 5], `${seed} entered run must book stages 1, 3, 5 only`);
    assert.deepEqual(enteredIds, [...ACT1_STORY_ROOM_IDS], `${seed} entered run books all 3 unique rooms in order`);

    // Full 5-stage Act 1 run (never entering any story room): still books 1 in every stage 1..5.
    const skippedWorld = makeSoloWorld(seed);
    let sg: StageGraph | null = beginStageExpedition(skippedWorld, 'act_1_bastion', 1);
    const skippedStages: number[] = [];
    for (let stIdx = 1; stIdx <= 5 && sg; stIdx++) {
      const sid = findStoryNodeId(sg);
      if (sid && sg.nodes[sid].storyRoomId) skippedStages.push(stIdx);
      sg = stIdx < 5 ? advanceToNextExpeditionStage(skippedWorld) : null;
    }
    assert.deepEqual(skippedStages, [1, 2, 3, 4, 5], `${seed} skipped run must book a room in every stage 1..5`);
  }

  // Solo-only guard: co-op, non-Act-1, and incursions never book story rooms.
  const coop = makeSoloWorld('A-0');
  coop.netRole = 'host';
  assert.equal(findStoryNodeId(beginStageExpedition(coop, 'act_1_bastion', 1)), null);
  const act2 = makeSoloWorld('A-0');
  assert.equal(findStoryNodeId(beginStageExpedition(act2, 'act_2_crucible', 1)), null);
  const inc = makeSoloWorld('A-0');
  inc.runtime.activeIncursionProfile = 'tide_pit';
  assert.equal(findStoryNodeId(beginStageExpedition(inc, 'act_1_bastion', 1)), null);
});

test('2) Room A (teo_rehearsal): entry line, [E] knock + ballistic +1 mag refill + fact, energy-only gets 0 ammo, revisit does not repeat', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(2));
  const { world, nodeId } = openForcedStoryRoom('STORY-A', 1, 'teo_rehearsal', (w) => {
    w.player.unlockedWeapons = ['flick', 'shotgun'];
    w.player.activeWeapon = 'shotgun';
  });
  const inst = getActiveStoryRoomInstance(world)!;
  assert.equal(inst.teoPresent, true);
  assert.equal(inst.entrySpoken, true);
  const voices: string[] = [];
  world.floatingTexts.forEachActive((ft) => voices.push(ft.text));
  assert.ok(voices.includes(ACT1_STORY_TEXTS.teoRehearsalEntry));

  // If Teo is the active squad ally, duplicate follower Teo is suppressed while inside Room A.
  if (world.runtime.squadAlly?.activeAlly?.id === 'teo') {
    assert.equal(isSquadAllyOccupiedByStoryRoom(world), true);
  }

  // Lower reserve below cap so +1 magazine is observable.
  const ammoState = getPlayerAmmo(world, world.player);
  ammoState.reserve.heavy = 4;
  const beforeReserve = getAmmoReadout(world, world.player, 'shotgun')!.reserve;

  world.player.x = inst.x;
  world.player.y = inst.y + 24;
  assert.equal(getStoryRoomInteractPrompt(world), ACT1_STORY_PROMPTS.knockTeo);
  assert.equal(isNearStoryRoomInteractable(world), true);

  const ok = interactWithStoryRoom(world);
  assert.equal(ok, true);
  assert.equal(inst.primaryDone, true);
  assert.equal(inst.knockSeq, 1);
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.teoJokeHeard), true);
  const afterReserve = getAmmoReadout(world, world.player, 'shotgun')!.reserve;
  assert.equal(afterReserve - beforeReserve, getAmmoReadout(world, world.player, 'shotgun')!.magSize);

  const afterVoices: string[] = [];
  world.floatingTexts.forEachActive((ft) => afterVoices.push(ft.text));
  assert.ok(afterVoices.includes(ACT1_STORY_TEXTS.teoRehearsalStartled));

  // Revisit does not re-trigger prompt or entry speech.
  saveCurrentStageRoomState(world);
  enterStageNode(world, nodeId, 'south');
  assert.equal(getStoryRoomInteractPrompt(world), null);

  // Energy-only player gets no ballistic reserve refill.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(3));
  const energyRun = openForcedStoryRoom('STORY-A-ENERGY', 1, 'teo_rehearsal', (w) => {
    w.player.unlockedWeapons = ['flick'];
    w.player.activeWeapon = 'flick';
  });
  const eInst = getActiveStoryRoomInstance(energyRun.world)!;
  energyRun.world.player.x = eInst.x;
  energyRun.world.player.y = eInst.y + 18;
  assert.equal(interactWithStoryRoom(energyRun.world), true);
  assert.deepEqual(getPlayerAmmo(energyRun.world, energyRun.world.player).reserve, { light: 0, heavy: 0, explosive: 0 });
});

test('3) Room A missing-Teo fallback (retired and sacrificed): crate note triggers Ilsa radio + story.act1.teo_note_kept; skipping records nothing', () => {
  // Sacrificed Teo in NarrativeMemory
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(4));
  updateNarrativeMemory({ fallenAllies: ['teo'] });
  const sac = openForcedStoryRoom('STORY-A-FALL', 2, 'teo_rehearsal');
  const sacInst = getActiveStoryRoomInstance(sac.world)!;
  assert.equal(sacInst.teoPresent, false);

  const cues: string[] = [];
  sac.world.bus.on('act1RoomCue', ({ cue }) => cues.push(cue));
  sac.world.player.x = sacInst.decorX;
  sac.world.player.y = sacInst.decorY + 18;
  assert.equal(getStoryRoomInteractPrompt(sac.world), ACT1_STORY_PROMPTS.takeTeoNote);
  assert.equal(interactWithStoryRoom(sac.world), true);
  assert.deepEqual(cues, ['act1_story_teo_note']);
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.teoNoteKept), true);
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.teoJokeHeard), false);

  const comm = selectRadioComm({
    trigger: 'act1_story_teo_note',
    act: 1,
    riftPressure: 0,
    memory: createDefaultNarrativeMemory(),
    log: { playedThisRun: [], lastCommId: null },
  });
  assert.equal(comm?.speaker, 'ilsa');
  assert.equal(comm?.text, ACT1_STORY_TEXTS.ilsaTeoNoteRadio);

  // Retired Teo in squadAlly wound state; walking out without interacting records nothing.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(5));
  const retWorld = makeSoloWorld('STORY-A-RET');
  const g = beginStageExpedition(retWorld, 'act_1_bastion', 1);
  recruitAct1SquadAlly(retWorld, 'act_1_bastion', 1);
  if (retWorld.runtime.squadAlly) {
    retWorld.runtime.squadAlly.assignedAllyId = 'teo';
    retWorld.runtime.squadAlly.activeAlly = null;
    retWorld.runtime.squadAlly.wound.state = 'retired';
  }
  const sid = findStoryNodeId(g)!;
  g.nodes[sid].storyRoomId = 'teo_rehearsal';
  enterStageNode(retWorld, sid, 'south');
  assert.equal(getActiveStoryRoomInstance(retWorld)!.teoPresent, false);
  // Walk out without pressing [E]: neither fact recorded.
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.teoNoteKept), false);
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.teoJokeHeard), false);
});

test('4) Room B (barred_post): dead Pact body (zero loot + fact), breathless Echo radio + second [E] switches off cleanly', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(6));
  const { world } = openForcedStoryRoom('STORY-B', 2, 'barred_post');
  const inst = getActiveStoryRoomInstance(world)!;
  assert.equal(world.enemies.length, 0);
  assert.equal(world.runtime.risingCorpses.length, 0);
  assert.equal(inst.radioState, 'static');

  const cues: string[] = [];
  world.bus.on('act1RoomCue', ({ cue }) => cues.push(cue));

  // Interaction 1: Body (close eyes / take plate -> ZERO loot reward).
  const goldBefore = world.shards;
  const scoreBefore = world.score;
  const hpBefore = world.player.hp;
  const pickupsBefore = world.pickups.length;
  world.player.x = inst.x;
  world.player.y = inst.y + 18;
  assert.equal(getStoryRoomInteractPrompt(world), ACT1_STORY_PROMPTS.closeEyes);
  assert.equal(interactWithStoryRoom(world), true);
  assert.equal(inst.bodyDone, true);
  assert.ok(inst.kneelTimer > 0);
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.closedEyes), true);
  assert.equal(world.shards, goldBefore);
  assert.equal(world.score, scoreBefore);
  assert.equal(world.player.hp, hpBefore);
  assert.equal(world.pickups.length, pickupsBefore);

  // Interaction 2: Radio (plays breathless Echo recording, second [E] switches off).
  world.player.x = inst.secondaryX;
  world.player.y = inst.secondaryY + 18;
  assert.equal(getStoryRoomInteractPrompt(world), ACT1_STORY_PROMPTS.playBarredRadio);
  assert.equal(interactWithStoryRoom(world), true);
  assert.equal(inst.radioState, 'playing');
  assert.deepEqual(cues, ['act1_story_barred_radio']);

  const echoComm = RADIO_COMMS_MAP.echo_story_barred_radio;
  assert.ok(echoComm);
  assert.equal(echoComm.speaker, 'echo');
  assert.equal(echoComm.text, ACT1_STORY_TEXTS.echoBarredRadio);
  assert.equal(getRadioBreathTiming(echoComm.speaker).breathes, false, 'Echo recording must have zero inhale');

  assert.equal(getStoryRoomInteractPrompt(world), ACT1_STORY_PROMPTS.stopBarredRadio);
  assert.equal(interactWithStoryRoom(world), true);
  assert.equal(inst.radioState, 'off');
  assert.deepEqual(cues, ['act1_story_barred_radio', 'act1_story_radio_off']);
  assert.equal(getStoryRoomInteractPrompt(world), null);
});

test('5) Room C (wounded_sahri): share water (Ilsa/Teo/alone), shoot/melee quietly, walk past, and passive auto-target immunity', () => {
  // Outcome A: Share water + Ilsa/Teo/alone lines + zero loot + two soft floor knocks
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(7));
  const { world } = openForcedStoryRoom('STORY-C-WATER', 3, 'wounded_sahri');
  const inst = getActiveStoryRoomInstance(world)!;
  assert.equal(world.enemies.length, 0);
  assert.equal(world.room.exitGate.unlocked, true);

  // Passive / auto-target systems (pet, squad ally, pet projectile, derived projectile) ignore wounded sahri.
  world.syncStagePet(1);
  if (world.pet) {
    world.pet.x = inst.x + 28;
    world.pet.y = inst.y;
  }
  updatePetSystem(world, 0.5);
  updateSquadAllySystem(world, 0.5);
  world.spawnProjectile({
    owner: 'player',
    kind: 'pet_bolt',
    x: inst.x - 40,
    y: inst.y,
    vx: 600,
    vy: 0,
    radius: 6,
    damage: 25,
    manaRefund: 0,
    maxLife: 0.4,
    pierceLeft: 0,
    bouncesLeft: 0,
    color: '#38bdf8',
  });
  world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    derived: true,
    x: inst.x - 40,
    y: inst.y,
    vx: 600,
    vy: 0,
    radius: 6,
    damage: 25,
    manaRefund: 0,
    maxLife: 0.4,
    pierceLeft: 0,
    bouncesLeft: 0,
    color: '#38bdf8',
  });
  updateCollisionSystem(world, 0.08);
  assert.equal(inst.sahriOutcome, 'alive', 'passive/pet/derived hits must never harm wounded sahri');
  assert.equal(typeof isEnemyAutoTargetable, 'function');
  assert.equal(typeof isEnemyPassiveDamageTarget, 'function');

  const cues: string[] = [];
  world.bus.on('act1RoomCue', ({ cue }) => cues.push(cue));
  const goldBefore = world.shards;
  const scoreBefore = world.score;
  world.player.x = inst.x;
  world.player.y = inst.y + 20;
  assert.equal(getStoryRoomInteractPrompt(world), ACT1_STORY_PROMPTS.shareWater);
  assert.equal(interactWithStoryRoom(world), true);
  assert.equal(inst.sahriOutcome, 'shared_water');
  assert.ok(inst.bowTimer > 0);
  assert.equal(inst.knockSeq, 1);
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.sharedWater), true);
  assert.equal(world.shards, goldBefore);
  assert.equal(world.score, scoreBefore);
  assert.deepEqual(cues, ['act1_story_shared_water']);

  // Verify radio lines for Ilsa, Teo, and alone (silence).
  const ilsaLine = selectRadioComm({
    trigger: 'act1_story_shared_water',
    act: 1,
    riftPressure: 0,
    memory: createDefaultNarrativeMemory(),
    log: { playedThisRun: [], lastCommId: null },
    ally: 'ilsa',
  });
  const teoLine = selectRadioComm({
    trigger: 'act1_story_shared_water',
    act: 1,
    riftPressure: 0,
    memory: createDefaultNarrativeMemory(),
    log: { playedThisRun: [], lastCommId: null },
    ally: 'teo',
  });
  const aloneLine = selectRadioComm({
    trigger: 'act1_story_shared_water',
    act: 1,
    riftPressure: 0,
    memory: createDefaultNarrativeMemory(),
    log: { playedThisRun: [], lastCommId: null },
    ally: null,
  });
  assert.equal(ilsaLine?.text, ACT1_STORY_TEXTS.ilsaSharedWaterRadio);
  assert.equal(teoLine?.text, ACT1_STORY_TEXTS.teoSharedWaterRadio);
  assert.equal(aloneLine, null);

  // Outcome B1: Direct intentional player shot kills quietly (zero score/loot/procs, records fact).
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(8));
  const shotRun = openForcedStoryRoom('STORY-C-SHOT', 4, 'wounded_sahri');
  const sInst = getActiveStoryRoomInstance(shotRun.world)!;
  const sScoreBefore = shotRun.world.score;
  const sPickupsBefore = shotRun.world.pickups.length;
  shotRun.world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: sInst.x - 40,
    y: sInst.y,
    vx: 700,
    vy: 0,
    radius: 5,
    damage: 25,
    manaRefund: 0,
    maxLife: 0.4,
    pierceLeft: 0,
    bouncesLeft: 0,
    color: '#fde047',
  });
  updateCollisionSystem(shotRun.world, 0.08);
  assert.equal(sInst.sahriOutcome, 'shot');
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.shotWoundedSahri), true);
  assert.equal(shotRun.world.score, sScoreBefore);
  assert.equal(shotRun.world.pickups.length, sPickupsBefore);
  assert.equal(shotRun.world.enemies.length, 0);

  // Outcome B2: Direct intentional melee slash kills quietly and records fact.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(9));
  const meleeRun = openForcedStoryRoom('STORY-C-MELEE', 5, 'wounded_sahri');
  const mInst = getActiveStoryRoomInstance(meleeRun.world)!;
  meleeRun.world.player.x = mInst.x - 28;
  meleeRun.world.player.y = mInst.y;
  meleeRun.world.player.aimAngle = 0;
  executeMeleeSlash(meleeRun.world);
  assert.equal(mInst.sahriOutcome, 'shot');
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.shotWoundedSahri), true);

  // Outcome C: Walking past records nothing.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(10));
  openForcedStoryRoom('STORY-C-PASS', 3, 'wounded_sahri');
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.sharedWater), false);
  assert.equal(hasStoryFact(getNarrativeMemory(), ACT1_STORY_FACT_IDS.shotWoundedSahri), false);
});

test('6) Pre-PR save migration, mid-story-room suspend/resume round-trip, audio cues & lighting pool', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(11));
  const { world } = openForcedStoryRoom('STORY-SAVE', 2, 'barred_post');
  const inst = getActiveStoryRoomInstance(world)!;
  world.player.x = inst.x;
  world.player.y = inst.y + 16;
  interactWithStoryRoom(world); // close eyes
  world.player.x = inst.secondaryX;
  world.player.y = inst.secondaryY + 16;
  interactWithStoryRoom(world); // start Echo radio

  const session = createRunSessionState();
  const captured = captureRunSuspendSave(world, session, 'save_and_exit', 1000);
  assert.ok(captured && captured.storyRooms);

  // Resume mid-story-room: preserves completed body interaction, playing radio state, open exit, 0 enemies.
  const resumed = makeSoloWorld('OTHER');
  applyRunSuspendSave(resumed, captured, createRunSessionState());
  const rInst = getActiveStoryRoomInstance(resumed)!;
  assert.ok(rInst);
  assert.equal(rInst.roomId, 'barred_post');
  assert.equal(rInst.bodyDone, true);
  assert.equal(rInst.radioState, 'playing');
  assert.equal(resumed.room.exitGate.unlocked, true);
  assert.equal(resumed.enemies.length, 0);

  // Pre-PR save without `storyRooms` or `storyRoomId` loads cleanly with null default.
  const legacyWorld = makeSoloWorld('LEGACY-SAVE');
  const legacyGraph = generateStageGraph('LEGACY-SAVE', 'act_1_bastion', 1);
  legacyWorld.runtime.stageGraph = legacyGraph;
  const legacySave = captureRunSuspendSave(legacyWorld, createRunSessionState(), 'room_calm', 2000)!;
  delete legacySave.storyRooms;
  (legacySave.world.runtime as unknown as Record<string, unknown>).storyRooms = undefined;
  const hydrated = makeSoloWorld('CLEAN');
  applyRunSuspendSave(hydrated, legacySave, createRunSessionState());
  assert.equal(hydrated.runtime.storyRooms, null);

  // Audio cue & warm lighting pool smoke check.
  const events: string[] = [];
  const audio: StoryRoomAudioTarget = {
    playRadioKnock: (m) => events.push(`knock:${m}`),
    playCorpseKnock: () => events.push('floor_knock'),
    playMareaBreath: (_x, note, _v, mode) => events.push(`breath:${mode}:${note}`),
    playAmmoDryClick: () => events.push('static'),
  };
  const sahriRun = openForcedStoryRoom('STORY-CUE', 3, 'wounded_sahri');
  syncStoryRoomAudioFrame(sahriRun.world, audio, 0.1, true);
  syncStoryRoomAudioFrame(sahriRun.world, audio, 1.6, true);
  assert.ok(events.includes('breath:broken:0') && events.includes('breath:broken:1'));
  updateStoryRoomSystem(sahriRun.world, 0.2);

  const pool = createDynamicLightPool();
  const count = collectDynamicLightsPooled(sahriRun.world, BIOME_PALETTES[0], 1.0, pool);
  assert.ok(count > 0, 'story room should emit subdued warm pooled lighting');
});
