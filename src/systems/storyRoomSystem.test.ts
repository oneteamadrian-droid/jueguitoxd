import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateStageGraph,
  getForwardCombatNodes, validateStageGraph,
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
  ACT1_STORY_RULES,
  ACT1_STORY_TEXTS,
  type Act1StoryRoomId,
} from '../data/act1StoryRooms';
import { STAGE_NODE_META, type ExpeditionStageIndex } from '../data/expeditionStages';
import { RADIO_COMMS_MAP } from '../data/radioCommsCatalog';
import { ACT1_LAMP_AMBER_HEX, ELEMENTAL_LIGHT_HEX } from '../data/visualPalette';
import { EventBus } from '../engine/EventBus';
import { getRadioBreathTiming } from '../engine/audio/sfxRadioComms';
import { collectDynamicLightsPooled, createDynamicLightPool } from '../renderer/layers/lightingLayer';
import { ARENA_CONFIG, BIOME_PALETTES } from '../core/config';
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
  resolveBarredDoorAnchor,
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

test('1) 100-seed (A-0..A-99) Act 1 stage check: critical-path preference, valid graphs, open exits, clean HUD map', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const stages: readonly ExpeditionStageIndex[] = [1, 2, 3, 4, 5];
  const critCountByStage: Record<ExpeditionStageIndex, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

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
      assert.equal(story.doorReward, undefined);
      assert.equal(story.mutator, undefined);
      if (story.isCriticalPath) critCountByStage[stage] += 1;
      const startNode = graph.nodes[graph.startNodeId];
      assert.ok(getForwardCombatNodes(graph, startNode).length > 0, `${seed} s${stage} start lost its combat door`);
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

      // Enter the story room: zero enemies spawn, all forward/back doors are open immediately on entry and revisit.
      enterStageNode(world, story.id, 'south');
      assert.equal(isInActiveStoryRoom(world), true);
      assert.equal(world.enemies.length, 0);
      assert.equal(world.room.exitGate.unlocked, true);
      const expectedDoors = Object.values(story.neighbors).filter(Boolean).length;
      assert.equal((world.room.routeDoors ?? []).length, expectedDoors);
      if (story.isCriticalPath) {
        assert.ok(expectedDoors >= 2, `${seed} s${stage} critical-path story room must have forward and back doors`);
      }
      for (const door of world.room.routeDoors ?? []) {
        assert.doesNotMatch(door.label, /historia/i);
        assert.doesNotMatch(door.sublabel, /historia/i);
      }
      saveCurrentStageRoomState(world);
      enterStageNode(world, story.id, 'south');
      assert.equal(world.enemies.length, 0);
      assert.equal(world.room.exitGate.unlocked, true);
      assert.equal((world.room.routeDoors ?? []).length, expectedDoors);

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
      assert.equal(validateStageGraph(eg).ok, true, `${seed} full run s${stIdx} graph invalid`);
      const sid = findStoryNodeId(eg);
      if (sid && eg.nodes[sid].storyRoomId) {
        enteredStages.push(stIdx);
        enteredIds.push(eg.nodes[sid].storyRoomId!);
        enterStageNode(enteredWorld, sid, 'south');
        assert.equal(enteredWorld.room.exitGate.unlocked, true);
        assert.equal(enteredWorld.enemies.length, 0);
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

  assert.ok(critCountByStage[1] >= 50, `stage 1 critical-path placement expected >=50/100, got ${critCountByStage[1]}`);
  assert.ok(critCountByStage[3] >= 50, `stage 3 critical-path placement expected >=50/100, got ${critCountByStage[3]}`);
  assert.ok(critCountByStage[5] >= 50, `stage 5 critical-path placement expected >=50/100, got ${critCountByStage[5]}`);

  // Host-authoritative guard: co-op clients, non-Act-1, and incursions never book local story rooms.
  const coopClient = makeSoloWorld('A-0');
  coopClient.netRole = 'client';
  assert.equal(findStoryNodeId(beginStageExpedition(coopClient, 'act_1_bastion', 1)), null);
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

  // Immediately after first knock (before 2.4s pause), second prompt is still locked.
  assert.equal(getStoryRoomInteractPrompt(world), null);
  const lampPoolBefore = createDynamicLightPool();
  const countBefore = collectDynamicLightsPooled(world, BIOME_PALETTES[0], 0, lampPoolBefore);
  const lampBefore = lampPoolBefore.slots.slice(0, countBefore).find(
    (l) => l.color === ACT1_LAMP_AMBER_HEX && l.radius === 220,
  );
  assert.ok(lampBefore);
  assert.ok(Math.abs(lampBefore.alpha - ACT1_STORY_RULES.teoLampBaseAlpha) < 0.01);

  // Advance 2.4s: Teo offers the full joke (replacing prior voice so lines never overlap) and unlocks prompt.
  updateStoryRoomSystem(world, ACT1_STORY_RULES.teoOfferDelaySec);
  assert.equal(inst.secondOffered, true);
  assert.equal(getStoryRoomInteractPrompt(world), ACT1_STORY_PROMPTS.knockTeo);
  const offerVoices: string[] = [];
  world.floatingTexts.forEachActive((ft) => {
    if (ft.category === 'voice') offerVoices.push(ft.text);
  });
  assert.deepEqual(offerVoices, [ACT1_STORY_TEXTS.teoRehearsalOffer]);

  // Second knock: two knocks sound, joke is spoken, lamp brightens 0.24 -> 0.34, NO extra ammo granted.
  const knocks: string[] = [];
  const audio: StoryRoomAudioTarget = { playRadioKnock: (m) => knocks.push(`knock:${m}`) };
  syncStoryRoomAudioFrame(world, audio, 0.05, true); // prime knockSeq = 1
  const reserveBeforeSecond = getAmmoReadout(world, world.player, 'shotgun')!.reserve;
  assert.equal(interactWithStoryRoom(world), true);
  assert.equal(inst.secondDone, true);
  assert.equal(inst.knockSeq, 2);
  syncStoryRoomAudioFrame(world, audio, 0.05, true);
  assert.deepEqual(knocks, ['knock:live']);
  assert.equal(getAmmoReadout(world, world.player, 'shotgun')!.reserve, reserveBeforeSecond);

  const jokeVoices: string[] = [];
  world.floatingTexts.forEachActive((ft) => {
    if (ft.category === 'voice') jokeVoices.push(ft.text);
  });
  assert.deepEqual(jokeVoices, [ACT1_STORY_TEXTS.teoRehearsalJoke]);

  const lampPoolAfter = createDynamicLightPool();
  const countAfter = collectDynamicLightsPooled(world, BIOME_PALETTES[0], 0, lampPoolAfter);
  const lampAfter = lampPoolAfter.slots.slice(0, countAfter).find(
    (l) => l.color === ACT1_LAMP_AMBER_HEX && l.radius === 220,
  );
  assert.ok(lampAfter);
  assert.ok(Math.abs(lampAfter.alpha - ACT1_STORY_RULES.teoLampWarmAlpha) < 0.01);

  // Revisit preserves brightened lamp and does not re-trigger prompt or entry speech.
  saveCurrentStageRoomState(world);
  enterStageNode(world, nodeId, 'south');
  assert.equal(getStoryRoomInteractPrompt(world), null);
  const lampPoolRevisit = createDynamicLightPool();
  const countRevisit = collectDynamicLightsPooled(world, BIOME_PALETTES[0], 0, lampPoolRevisit);
  const lampRevisit = lampPoolRevisit.slots.slice(0, countRevisit).find(
    (l) => l.color === ACT1_LAMP_AMBER_HEX && l.radius === 220,
  );
  assert.ok(lampRevisit && Math.abs(lampRevisit.alpha - ACT1_STORY_RULES.teoLampWarmAlpha) < 0.01);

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
  updateStoryRoomSystem(sac.world, 4.0);
  assert.equal(getStoryRoomInteractPrompt(sac.world), null, 'missing Teo must never unlock joke second interaction');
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

test('4) Room B (barred_post): body, Echo radio, and lifting the bar (cold void light, knocks, Kael radio, wall placement)', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(6));
  const { world, nodeId } = openForcedStoryRoom('STORY-B', 3, 'barred_post');
  const inst = getActiveStoryRoomInstance(world)!;
  assert.equal(world.enemies.length, 0);
  assert.equal(world.runtime.risingCorpses.length, 0);
  assert.equal(inst.radioState, 'static');

  // Barred door picks first free wall in [north, west, east, south], centred 56 px inside.
  const door = resolveBarredDoorAnchor(world.room);
  const usedWalls = new Set((world.room.routeDoors ?? []).map((d) => d.direction));
  const expectedWall = (['north', 'west', 'east', 'south'] as const).find((d) => !usedWalls.has(d)) ?? 'north';
  assert.equal(door.wall, expectedWall);
  if (expectedWall === 'north') assert.equal(door.y, ARENA_CONFIG.wallThickness + 56);
  if (expectedWall === 'west') assert.equal(door.x, ARENA_CONFIG.wallThickness + 56);
  if (expectedWall === 'east') assert.equal(door.x, world.room.width - ARENA_CONFIG.wallThickness - 56);
  if (expectedWall === 'south') assert.equal(door.y, world.room.height - ARENA_CONFIG.wallThickness - 56);

  // All 4 walls occupied fallback: cleanly offset on north without overlapping north route door.
  const allFourRoom = {
    ...world.room,
    routeDoors: (['north', 'east', 'south', 'west'] as const).map((direction) => ({
      id: `d-${direction}`,
      targetNodeId: `t-${direction}`,
      direction,
      x: 0,
      y: 0,
      width: 132,
      height: 54,
      rewardKind: 'gold' as const,
      nodeKind: 'combat' as const,
      riskSkulls: 0 as const,
      label: '',
      sublabel: '',
      glyph: '',
      accentColor: '#ffffff',
    })),
  };
  const fallbackDoor = resolveBarredDoorAnchor(allFourRoom);
  assert.equal(fallbackDoor.wall, 'north');
  assert.equal(fallbackDoor.y, ARENA_CONFIG.wallThickness + 56);
  assert.ok(Math.abs(fallbackDoor.x - world.room.width * 0.5) >= 120, 'north offset must clear the 132px route door');

  // Bar prompt stays locked while radio is still static.
  world.player.x = door.x;
  world.player.y = door.y;
  assert.equal(getStoryRoomInteractPrompt(world), null);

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

  // Interaction 3: Lift the bar on the barred door -> cold void light (r=160), two outside knocks, Kael radio line.
  const outsideKnocks: number[] = [];
  const audio: StoryRoomAudioTarget = { playCorpseKnock: (x) => outsideKnocks.push(x) };
  syncStoryRoomAudioFrame(world, audio, 0.05, true);
  world.player.x = door.x;
  world.player.y = door.y;
  assert.equal(getStoryRoomInteractPrompt(world), ACT1_STORY_PROMPTS.liftBar);
  assert.equal(interactWithStoryRoom(world), true);
  assert.equal(inst.secondDone, true);
  assert.deepEqual(cues, ['act1_story_barred_radio', 'act1_story_radio_off', 'act1_story_barred_door']);
  syncStoryRoomAudioFrame(world, audio, 0.05, true);
  assert.deepEqual(outsideKnocks, [door.x]);

  const kaelComm = selectRadioComm({
    trigger: 'act1_story_barred_door',
    act: 1,
    riftPressure: 0,
    memory: createDefaultNarrativeMemory(),
    log: { playedThisRun: [], lastCommId: null },
  });
  assert.ok(kaelComm);
  assert.equal(kaelComm.speaker, 'kael');
  assert.equal(kaelComm.priority, 95);
  assert.equal(kaelComm.repeats, true);
  assert.equal(kaelComm.text, ACT1_STORY_TEXTS.kaelBarredDoorRadio);

  const hasDoorColdLight = (w: World): boolean => {
    const pool = createDynamicLightPool();
    const count = collectDynamicLightsPooled(w, BIOME_PALETTES[0], 0, pool);
    return pool.slots.slice(0, count).some(
      (l) => l.color === ELEMENTAL_LIGHT_HEX.void && l.radius === 160 && Math.abs(l.x - door.x) < 1 && Math.abs(l.y - door.y) < 1,
    );
  };
  assert.equal(hasDoorColdLight(world), true, 'unbarred door must emit cold void light (radius 160)');
  assert.equal(getStoryRoomInteractPrompt(world), null);

  // Revisit preserves cold void light and keeps bar prompt gone.
  saveCurrentStageRoomState(world);
  enterStageNode(world, nodeId, 'south');
  world.player.x = door.x;
  world.player.y = door.y;
  assert.equal(hasDoorColdLight(world), true);
  assert.equal(getStoryRoomInteractPrompt(world), null);
});

test('5) Room C (wounded_sahri): share water, listen (slowed 5s breath + revisit), shoot after water stops breath & prompt, melee, passive immunity', () => {
  // Outcome A: Share water + Ilsa/Teo/alone lines + Listen second interaction + slowed 5s breathing
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(7));
  const { world, nodeId } = openForcedStoryRoom('STORY-C-WATER', 5, 'wounded_sahri');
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

  // Second interaction: "Escuchar" -> speaks line in room and slows breathing cycle 3.4s -> 5.0s (persists on revisit).
  assert.equal(getStoryRoomInteractPrompt(world), ACT1_STORY_PROMPTS.listenSahri);
  assert.equal(interactWithStoryRoom(world), true);
  assert.equal(inst.secondDone, true);
  assert.equal(getStoryRoomInteractPrompt(world), null);
  const sahriVoices: string[] = [];
  world.floatingTexts.forEachActive((ft) => {
    if (ft.category === 'voice') sahriVoices.push(ft.text);
  });
  assert.deepEqual(sahriVoices, [ACT1_STORY_TEXTS.sahriListenLine]);

  // Verify 5s breath cycle on revisit (no second inhale at 3.8s, second inhale fires at 5.1s).
  saveCurrentStageRoomState(world);
  enterStageNode(world, nodeId, 'south');
  assert.equal(getStoryRoomInteractPrompt(world), null);
  const breathEvents: string[] = [];
  const breathAudio: StoryRoomAudioTarget = {
    playMareaBreath: (_x, note, _v, mode) => breathEvents.push(`breath:${mode}:${note}`),
  };
  syncStoryRoomAudioFrame(world, breathAudio, 0.1, true);
  syncStoryRoomAudioFrame(world, breathAudio, 2.2, true);
  syncStoryRoomAudioFrame(world, breathAudio, 1.5, true); // total 3.8s (> 3.4s, < 5.0s)
  assert.deepEqual(breathEvents, ['breath:broken:0', 'breath:broken:1']);
  syncStoryRoomAudioFrame(world, breathAudio, 1.3, true); // total 5.1s (>= 5.0s)
  assert.deepEqual(breathEvents, ['breath:broken:0', 'breath:broken:1', 'breath:broken:0']);

  // Shooting sahri AFTER sharing water kills him, suppresses "Escuchar", and immediately stops breathing audio.
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(12));
  const afterWaterRun = openForcedStoryRoom('STORY-C-WATER-SHOT', 5, 'wounded_sahri');
  const awInst = getActiveStoryRoomInstance(afterWaterRun.world)!;
  afterWaterRun.world.player.x = awInst.x;
  afterWaterRun.world.player.y = awInst.y + 18;
  assert.equal(interactWithStoryRoom(afterWaterRun.world), true); // share water
  assert.equal(getStoryRoomInteractPrompt(afterWaterRun.world), ACT1_STORY_PROMPTS.listenSahri);
  afterWaterRun.world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: awInst.x - 40,
    y: awInst.y,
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
  updateCollisionSystem(afterWaterRun.world, 0.08);
  assert.equal(awInst.sahriOutcome, 'shot');
  assert.equal(getStoryRoomInteractPrompt(afterWaterRun.world), null, 'dead sahri must suppress Escuchar');
  const deadBreath: string[] = [];
  const deadAudio: StoryRoomAudioTarget = {
    playMareaBreath: (_x, note) => deadBreath.push(`breath:${note}`),
  };
  syncStoryRoomAudioFrame(afterWaterRun.world, deadAudio, 0.2, true);
  syncStoryRoomAudioFrame(afterWaterRun.world, deadAudio, 4.0, true);
  assert.deepEqual(deadBreath, [], 'dead sahri must stop breathing audio immediately');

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

  // Pre-PR save with storyRooms present but missing `secondDone`/`secondOffered` resumes cleanly with false defaults.
  const prePrSave = JSON.parse(JSON.stringify(captured));
  for (const roomEntry of Object.values(prePrSave.storyRooms.rooms) as Array<Record<string, unknown>>) {
    delete roomEntry.secondDone;
    delete roomEntry.secondOffered;
    delete roomEntry.secondOfferTimer;
  }
  const prePrResumed = makeSoloWorld('PRE-PR');
  applyRunSuspendSave(prePrResumed, prePrSave, createRunSessionState());
  const prePrInst = getActiveStoryRoomInstance(prePrResumed)!;
  assert.ok(prePrInst);
  assert.equal(prePrInst.secondDone, false);
  assert.equal(prePrInst.secondOffered, false);
  assert.equal(prePrInst.secondOfferTimer, 0);

  // Resume mid-story-room: preserves completed body interaction, playing radio state, open exit, 0 enemies.
  const resumed = makeSoloWorld('OTHER');
  applyRunSuspendSave(resumed, captured, createRunSessionState());
  const rInst = getActiveStoryRoomInstance(resumed)!;
  assert.ok(rInst);
  assert.equal(rInst.roomId, 'barred_post');
  assert.equal(rInst.bodyDone, true);
  assert.equal(rInst.radioState, 'playing');
  assert.equal(rInst.secondDone, false);
  assert.equal(resumed.room.exitGate.unlocked, true);
  assert.equal(resumed.enemies.length, 0);

  // Also confirm `secondDone = true` survives suspend/resume round-trip.
  interactWithStoryRoom(resumed); // stop radio -> off
  const rDoor = resolveBarredDoorAnchor(resumed.room);
  resumed.player.x = rDoor.x;
  resumed.player.y = rDoor.y;
  interactWithStoryRoom(resumed); // lift bar -> secondDone = true
  const capturedDone = captureRunSuspendSave(resumed, createRunSessionState(), 'save_and_exit', 1500)!;
  const resumedDone = makeSoloWorld('OTHER-2');
  applyRunSuspendSave(resumedDone, capturedDone, createRunSessionState());
  assert.equal(getActiveStoryRoomInstance(resumedDone)?.secondDone, true);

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
