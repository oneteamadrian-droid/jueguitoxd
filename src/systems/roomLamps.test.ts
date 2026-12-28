import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { generateStageGraph } from '../core/expedition/stageGraphGenerator';
import { generateFreshStageNodeLayout } from '../core/expedition/stageRoomBuilder';
import {
  beginStageExpedition,
  enterStageNode,
  saveCurrentStageRoomState,
} from '../core/expedition/stageRoomPersistence';
import { syncLampAudioFrame, type LampAudioTarget } from '../core/narrative/lampCues';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity, GameEvents, RoomLayout } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { BIOME_PALETTES } from '../data/biomes';
import type { ExpeditionStageIndex } from '../data/expeditionStages';
import { areRoomLampsOut, createLampPanel, LAMP_RULES, type LampPanelState } from '../data/roomLight';
import { playLampLeverSfx, playLampsDieSfx, playLampsReturnSfx } from '../engine/audio/sfxLamps';
import type { AudioBusContext } from '../engine/audio/audioUtils';
import { EventBus } from '../engine/EventBus';
import type { PointerState } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { createPlayer } from '../entities/Player';
import { collectRoomLightSources } from '../renderer/layers/lightingLayer';
import { resolveRoomLightingMood } from '../renderer/layers/roomAtmosphere';
import { updateEnemyAISystem } from './EnemyAISystem';
import { assignRoomLight, sanitizeRoomLamps, updateRoomLampsSystem } from './roomLamps';
import { reserveTruceRoom } from './truceSystem';

beforeEach(() => resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1)));
afterEach(() => resetWorldSaveV2CacheForTest(null));

const idlePointer: PointerState = {
  screenX: 0,
  screenY: 0,
  worldX: 500,
  worldY: 360,
  inside: false,
  primaryHeld: false,
  secondaryHeld: false,
};

function makeWorld(seed: string, roomNumber = 2): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, roomNumber);
  world.enemies = [];
  world.runtime.risingCorpses = [];
  world.runtime.mareaMorale = null;
  world.room.roomNumber = roomNumber;
  world.room.isBossRoom = false;
  world.room.isBonusRoom = false;
  world.room.isEliteRoom = false;
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.player.x = 180;
  world.player.y = 360;
  return world;
}

function addFoe(
  world: World,
  archetype: EnemyArchetype,
  x: number,
  y: number,
  patch: Partial<EnemyEntity> = {},
): EnemyEntity {
  const e = createEnemy(world.allocId(), archetype, { x, y }, 1, new SeededRng(`${world.seed}:foe:${x}:${y}`), {
    noHpBloat: true,
  });
  Object.assign(e, patch);
  world.enemies.push(e);
  return e;
}

test('1) Assignment over 20 seeds and stages 1-5 of Act 1 is deterministic and respects all room rules', () => {
  const stages: readonly ExpeditionStageIndex[] = [1, 2, 3, 4, 5];
  let sawCambia = 0;

  for (let s = 0; s < 20; s++) {
    const seed = `LAMP-SEED-${s}`;
    for (const stageIndex of stages) {
      const worldA = makeWorld(seed);
      const graphA = generateStageGraph(seed, 'act_1_bastion', stageIndex, 0);
      reserveTruceRoom(worldA, graphA);
      worldA.runtime.stageGraph = graphA;

      const worldB = makeWorld(seed);
      const graphB = generateStageGraph(seed, 'act_1_bastion', stageIndex, 0);
      reserveTruceRoom(worldB, graphB);
      worldB.runtime.stageGraph = graphB;

      let cambiaCount = 0;
      const kindsA: Array<string | undefined> = [];
      const kindsB: Array<string | undefined> = [];
      const hasEligibleCritical = graphA.nodeOrder.some((id) => {
        const n = graphA.nodes[id];
        return (
          n.kind === 'combat' &&
          n.isCriticalPath &&
          !n.isStageExit &&
          n.id !== graphA.startNodeId &&
          n.id !== worldA.runtime.truce?.nodeId &&
          n.encounterKind === undefined &&
          n.mutator !== 'ambush_waves' &&
          n.mutator !== 'cursed_bounty'
        );
      });

      for (const id of graphA.nodeOrder) {
        const nodeA = graphA.nodes[id];
        const nodeB = graphB.nodes[id];
        const layoutA = generateFreshStageNodeLayout(worldA, graphA, nodeA, 'south');
        const layoutB = generateFreshStageNodeLayout(worldB, graphB, nodeB, 'south');
        kindsA.push(layoutA.lightKind);
        kindsB.push(layoutB.lightKind);

        if (nodeA.kind === 'start') {
          assert.equal(layoutA.lightKind, 'clara', 'start node must be clara');
          assert.equal(layoutA.lampPanel, undefined);
        } else if (nodeA.mutator === 'ambush_waves' || nodeA.mutator === 'cursed_bounty') {
          assert.equal(layoutA.lightKind, undefined);
          assert.equal(layoutA.lampPanel, undefined);
        } else if (nodeA.kind === 'elite') {
          assert.equal(layoutA.lightKind, 'penumbra', 'elite without excluded mutator must be penumbra');
          assert.equal(layoutA.lampPanel, undefined);
        } else if (nodeA.kind === 'combat') {
          assert.ok(layoutA.lightKind === 'clara' || layoutA.lightKind === 'penumbra' || layoutA.lightKind === 'cambia');
          if (layoutA.lightKind === 'cambia') {
            cambiaCount += 1;
            sawCambia += 1;
            if (hasEligibleCritical) assert.equal(nodeA.isCriticalPath, true);
            assert.equal(nodeA.isStageExit, false);
            assert.notEqual(nodeA.id, graphA.startNodeId);
            assert.notEqual(nodeA.id, worldA.runtime.truce?.nodeId);
            assert.ok(layoutA.lampPanel, 'cambia room must have a lampPanel');
            assert.equal(layoutA.lampPanel.state, 'on');
            assert.equal(layoutA.lampPanel.waitSec, LAMP_RULES.firstCutSec);
          } else {
            assert.equal(layoutA.lampPanel, undefined);
          }
        } else {
          assert.equal(layoutA.lightKind, undefined);
          assert.equal(layoutA.lampPanel, undefined);
        }
      }

      assert.ok(cambiaCount <= 1, `at most one cambia room per stage, got ${cambiaCount}`);
      assert.deepEqual(kindsA, kindsB, 'same seed must yield identical light assignments');
    }
  }
  assert.ok(sawCambia > 0, 'across 20 seeds and 5 stages at least some stages must have a cambia room');
});

test('2) No fields are assigned for host, multi-player, non-Act-1, or active incursion', () => {
  const checkUnassigned = (setup: (w: World) => void, actId = 'act_1_bastion') => {
    const w = makeWorld('LAMP-GATE');
    setup(w);
    const graph = generateStageGraph('LAMP-GATE', actId, 1, actId === 'act_1_bastion' ? 0 : 1);
    w.runtime.stageGraph = graph;
    for (const id of graph.nodeOrder) {
      const layout = generateFreshStageNodeLayout(w, graph, graph.nodes[id], 'south');
      assert.equal(layout.lightKind, undefined);
      assert.equal(layout.lampPanel, undefined);
    }
  };

  checkUnassigned((w) => { w.netRole = 'host'; });
  checkUnassigned((w) => { w.players.push(createPlayer({ x: 240, y: 360 })); });
  checkUnassigned(() => {}, 'act_2_crucible');
  checkUnassigned((w) => { w.runtime.activeIncursionProfile = 'tide_pit'; });
});

test('3) Idle orillero waits 6s, walks to panel, pulls 1.2s, lamps fail to off with exactly one act1_lamps_out cue', () => {
  const world = makeWorld('LAMP-CUT');
  world.room.lightKind = 'cambia';
  const panel = createLampPanel(680, 220);
  world.room.lampPanel = panel;

  // An Acompasador keeps squad unison steady (and is excluded from being chosen even if closer).
  addFoe(world, 'censor', 650, 220, {
    mareaRank: 'acompasador',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
  });
  const orillero = addFoe(world, 'feinter', 520, 220, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
  });

  const cues: string[] = [];
  world.bus.on('act1RoomCue', ({ cue }) => cues.push(cue));

  // First 5.9s: nobody chosen yet
  for (let i = 0; i < 59; i++) {
    updateRoomLampsSystem(world, 0.1);
  }
  assert.equal(panel.cutterId, null, 'nobody may be chosen before 6s');

  // Crossing 6s chooses the idle orillero
  updateRoomLampsSystem(world, 0.1);
  assert.equal(panel.cutterId, orillero.id);

  // Step full AI until lamps finish failing and reach `off`
  let sawFailing = false;
  for (let i = 0; i < 400 && panel.state !== 'off'; i++) {
    updateEnemyAISystem(world, idlePointer, 0.05);
    if (panel.state === 'failing') sawFailing = true;
  }
  assert.equal(sawFailing, true, 'panel must pass through failing state');
  assert.equal(panel.state, 'off', 'panel must end in off state');
  assert.deepEqual(cues, ['act1_lamps_out'], 'exactly one act1_lamps_out cue must be emitted');

  // Further ticks never emit a second cue
  for (let i = 0; i < 40; i++) updateRoomLampsSystem(world, 0.1);
  assert.equal(cues.length, 1);
});

test('4) Killing or surrendering the cutter keeps lamps on, counts an attempt, waits 5s, and stops after 3 attempts', () => {
  // Case A: killing the cutter
  const wKill = makeWorld('LAMP-STOP-KILL');
  wKill.room.lightKind = 'cambia';
  const pKill = createLampPanel(700, 220);
  wKill.room.lampPanel = pKill;
  const f1 = addFoe(wKill, 'feinter', 600, 220, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const f2 = addFoe(wKill, 'feinter', 560, 220, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const f3 = addFoe(wKill, 'feinter', 520, 220, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const f4 = addFoe(wKill, 'feinter', 480, 220, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });

  updateRoomLampsSystem(wKill, 6.0);
  assert.equal(pKill.cutterId, f1.id);
  finalizeEnemyDeath(wKill, f1, 999, 1, 0);
  updateRoomLampsSystem(wKill, 0.05);
  assert.equal(pKill.state, 'on');
  assert.equal(pKill.cutterId, null);
  assert.equal(pKill.attempts, 1);
  assert.equal(pKill.waitSec, LAMP_RULES.retrySec);

  // Must wait 5s before next cutter
  updateRoomLampsSystem(wKill, 4.9);
  assert.equal(pKill.cutterId, null);
  updateRoomLampsSystem(wKill, 0.1);
  assert.equal(pKill.cutterId, f2.id);

  // Case B: making the cutter surrender
  f2.mareaMorale = { phase: 'surrendered', hesitationTimer: 0 };
  updateRoomLampsSystem(wKill, 0.05);
  assert.equal(pKill.state, 'on');
  assert.equal(pKill.cutterId, null);
  assert.equal(pKill.attempts, 2);
  assert.equal(pKill.waitSec, LAMP_RULES.retrySec);

  // Third attempt interrupted by hesitation -> attempts hits 3, nobody chosen again even after 30s
  updateRoomLampsSystem(wKill, 5.0);
  assert.equal(pKill.cutterId, f3.id);
  f3.mareaMorale = { phase: 'hesitating', hesitationTimer: 0.6 };
  updateRoomLampsSystem(wKill, 0.05);
  assert.equal(pKill.attempts, 3);
  assert.equal(pKill.cutterId, null);
  assert.ok(f4.hp > 0);
  for (let i = 0; i < 60; i++) updateRoomLampsSystem(wKill, 0.5);
  assert.equal(pKill.cutterId, null, 'after 3 attempts nobody tries again');
  assert.equal(pKill.state, 'on');
});

test('5) Mudo, Acompasador, machine, and windup soldier are never chosen', () => {
  const world = makeWorld('LAMP-EXCL');
  world.room.lightKind = 'cambia';
  const panel = createLampPanel(680, 220);
  world.room.lampPanel = panel;

  addFoe(world, 'lancer', 640, 220, { mareaRank: 'mudo', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  addFoe(world, 'censor', 630, 220, { mareaRank: 'acompasador', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  addFoe(world, 'swarmer', 620, 220);
  addFoe(world, 'feinter', 610, 220, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
    attackState: 'windup',
  });

  for (let i = 0; i < 20; i++) updateRoomLampsSystem(world, 0.5);
  assert.equal(panel.cutterId, null);
  assert.equal(panel.waitSec, LAMP_RULES.firstCutSec, 'countdown must not run without eligible candidates');
});

test('6) Relight resets hold on leaving, completes at 1.5s, records marea.lamps.relit silently, and never cuts again', () => {
  const world = makeWorld('LAMP-RELIGHT');
  world.room.lightKind = 'cambia';
  const panel = createLampPanel(640, 240);
  panel.state = 'off';
  world.room.lampPanel = panel;
  addFoe(world, 'feinter', 420, 240, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });

  // Stand within 46px for 1.4s -> still off
  world.player.x = panel.x + 20;
  world.player.y = panel.y;
  for (let i = 0; i < 14; i++) updateRoomLampsSystem(world, 0.1);
  assert.equal(panel.state, 'off');
  assert.ok(panel.hold > 1.3 && panel.hold < 1.5);

  // Step outside 46px -> hold resets to 0
  world.player.x = panel.x + 60;
  updateRoomLampsSystem(world, 0.05);
  assert.equal(panel.hold, 0);

  // Stand 1.5s in a row -> relit + silent story fact
  world.floatingTexts.clear();
  world.player.x = panel.x;
  world.player.y = panel.y + 10;
  for (let i = 0; i < 15; i++) updateRoomLampsSystem(world, 0.1);
  assert.equal(panel.state, 'relit');
  assert.equal(panel.hold, 0);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'marea.lamps.relit'), true);
  let activeTexts = 0;
  world.floatingTexts.forEachActive(() => { activeTexts += 1; });
  assert.equal(activeTexts, 0, 'relighting shows no floating notice');

  // Next 30s -> never cuts again
  for (let i = 0; i < 60; i++) updateRoomLampsSystem(world, 0.5);
  assert.equal(panel.state, 'relit');
  assert.equal(panel.cutterId, null);
});

test('7) Suspend-save round trip keeps off, legacy rooms stay clean, malformed panels drop, dead cutterId clears', () => {
  const solo = makeWorld('LAMP-SAVE');
  beginStageExpedition(solo, 'act_1_bastion', 1);
  solo.enemies = [];
  solo.room.lightKind = 'cambia';
  const panel = createLampPanel(620, 220);
  panel.state = 'off';
  solo.room.lampPanel = panel;

  const session = createRunSessionState();
  const captured = captureRunSuspendSave(solo, session, 'room_entry', 1000);
  assert.ok(captured);

  const resumed = new World(new EventBus<GameEvents>(), 'LAMP-SAVE');
  applyRunSuspendSave(resumed, captured);
  assert.equal(resumed.room.lightKind, 'cambia');
  assert.equal(resumed.room.lampPanel?.state, 'off');

  // Leaving and returning to a room preserves lamp state and clears any cutterId
  saveCurrentStageRoomState(resumed);
  const startId = resumed.runtime.stageGraph!.currentNodeId;
  const neighborId = Object.values(resumed.runtime.stageGraph!.nodes[startId].neighbors)[0]!;
  enterStageNode(resumed, neighborId, 'south');
  enterStageNode(resumed, startId, 'north');
  assert.equal(resumed.room.lampPanel?.state, 'off');

  // Pre-change save without lightKind/lampPanel loads without them
  const legacy = JSON.parse(JSON.stringify(captured)) as typeof captured;
  delete (legacy.world.room as Partial<RoomLayout>).lightKind;
  delete (legacy.world.room as Partial<RoomLayout>).lampPanel;
  const resumedLegacy = new World(new EventBus<GameEvents>(), 'LAMP-SAVE');
  applyRunSuspendSave(resumedLegacy, legacy);
  assert.equal(resumedLegacy.room.lightKind, undefined);
  assert.equal(resumedLegacy.room.lampPanel, undefined);

  // Malformed panel is dropped completely
  const malformed = JSON.parse(JSON.stringify(captured)) as typeof captured;
  (malformed.world.room.lampPanel as unknown as Record<string, unknown>).state = 'broken_state';
  const resumedMalformed = new World(new EventBus<GameEvents>(), 'LAMP-SAVE');
  applyRunSuspendSave(resumedMalformed, malformed);
  assert.equal(resumedMalformed.room.lightKind, undefined);
  assert.equal(resumedMalformed.room.lampPanel, undefined);

  // Missing cutterId clears to null without incrementing attempts, waitSec >= 1
  const missingCutter = JSON.parse(JSON.stringify(captured)) as typeof captured;
  missingCutter.world.room.lampPanel = {
    ...createLampPanel(620, 220),
    state: 'on',
    cutterId: 999999,
    cutterSec: 4,
    pull: 0.7,
    waitSec: 0,
    attempts: 1,
  };
  const resumedMissing = new World(new EventBus<GameEvents>(), 'LAMP-SAVE');
  applyRunSuspendSave(resumedMissing, missingCutter);
  assert.equal(resumedMissing.room.lampPanel?.cutterId, null);
  assert.equal(resumedMissing.room.lampPanel?.cutterSec, 0);
  assert.equal(resumedMissing.room.lampPanel?.pull, 0);
  assert.equal(resumedMissing.room.lampPanel?.attempts, 1);
  assert.ok((resumedMissing.room.lampPanel?.waitSec ?? 0) >= 1);

  // Direct sanitizer check for non-cambia room carrying stray lampPanel
  const strayRoom: RoomLayout = { ...solo.room, lightKind: 'clara', lampPanel: createLampPanel(100, 100) };
  sanitizeRoomLamps(strayRoom, []);
  assert.equal(strayRoom.lightKind, 'clara');
  assert.equal(strayRoom.lampPanel, undefined);
});

test('8) areRoomLampsOut has exactly two dark windows in failing; resolveRoomLightingMood handles lightKind and legacy rooms', () => {
  const panel: LampPanelState = createLampPanel(500, 200);
  panel.state = 'failing';
  let transitionsToDark = 0;
  let prevDark = false;
  for (let ms = 0; ms <= 2200; ms += 10) {
    panel.clock = ms / 1000;
    const dark = areRoomLampsOut({ lampPanel: panel });
    if (dark && !prevDark) transitionsToDark += 1;
    prevDark = dark;
  }
  assert.equal(transitionsToDark, 2, 'failing state must have exactly two fixed dark blink windows');

  const w = makeWorld('LAMP-MOOD');
  w.room.biomeId = 'tech';
  w.room.isBossRoom = false;
  w.room.isBonusRoom = false;
  w.room.isEliteRoom = false;
  w.room.mutator = 'none';

  // Legacy room without lightKind keeps existing behavior
  delete w.room.lightKind;
  delete w.room.lampPanel;
  assert.equal(resolveRoomLightingMood(w.room), 'bright_atrium');
  w.room.isEliteRoom = true;
  assert.equal(resolveRoomLightingMood(w.room), 'balanced');
  w.room.isEliteRoom = false;

  // lightKind overrides for non-boss, non-bonus rooms
  w.room.lightKind = 'penumbra';
  assert.equal(resolveRoomLightingMood(w.room), 'balanced');
  w.room.lightKind = 'clara';
  assert.equal(resolveRoomLightingMood(w.room), 'bright_atrium');

  w.room.lightKind = 'cambia';
  w.room.lampPanel = createLampPanel(500, 200);
  assert.equal(resolveRoomLightingMood(w.room), 'bright_atrium');
  w.room.lampPanel.state = 'off';
  assert.equal(resolveRoomLightingMood(w.room), 'dramatic');
  w.room.lampPanel.state = 'relit';
  assert.equal(resolveRoomLightingMood(w.room), 'bright_atrium');

  // Boss and bonus ignore lightKind
  w.room.isBossRoom = true;
  assert.equal(resolveRoomLightingMood(w.room), 'dramatic');
  w.room.isBossRoom = false;
  w.room.isBonusRoom = true;
  w.room.lightKind = 'penumbra';
  assert.equal(resolveRoomLightingMood(w.room), 'bright_atrium');
});

test('9) collectRoomLightSources removes brazier lights and adds panel pilot light when off, then restores braziers on relit', () => {
  const world = makeWorld('LAMP-LIGHTS');
  const palette = BIOME_PALETTES[world.room.biomeIndex % BIOME_PALETTES.length];
  world.room.lightKind = 'cambia';
  const panel = createLampPanel(640, 220);
  panel.state = 'off';
  world.room.lampPanel = panel;

  const offLights = collectRoomLightSources(world, palette, 1.5);
  assert.equal(offLights.filter((l) => l.kind === 'brazier').length, 0, 'no corner brazier light when lamps are out');
  assert.ok(
    offLights.some((l) => l.kind === 'station' && l.x === panel.x && l.y === panel.y),
    'pilot light must be placed at the panel',
  );

  panel.state = 'relit';
  const relitLights = collectRoomLightSources(world, palette, 1.5);
  assert.ok(relitLights.filter((l) => l.kind === 'brazier').length >= 4, 'corner lamps must return when relit');
});

test('10) syncLampAudioFrame is silent on entering an off room and plays dying/returning once each', () => {
  const emptyBus: AudioBusContext = {
    ctx: null,
    sfxGain: null,
    musicGain: null,
    delaySend: null,
    noiseBuffer: null,
    muted: false,
    musicMuted: false,
    pitchScale: 1,
  };
  assert.doesNotThrow(() => playLampLeverSfx(emptyBus));
  assert.doesNotThrow(() => playLampsDieSfx(emptyBus));
  assert.doesNotThrow(() => playLampsReturnSfx(emptyBus));

  const levers: number[] = [];
  let dies = 0;
  let returns = 0;
  const audio: LampAudioTarget = {
    playLampLever: (x) => levers.push(x),
    playLampsDie: () => { dies += 1; },
    playLampsReturn: () => { returns += 1; },
  };

  // Room already in `off` on first frame -> completely silent
  const wOff = makeWorld('LAMP-AUDIO-OFF');
  wOff.room.lightKind = 'cambia';
  wOff.room.lampPanel = { ...createLampPanel(600, 200), state: 'off' };
  syncLampAudioFrame(wOff, audio, true);
  syncLampAudioFrame(wOff, audio, true);
  assert.equal(levers.length, 0);
  assert.equal(dies, 0);
  assert.equal(returns, 0);

  // Full transition on -> pulling -> failing -> off -> relighting -> relit
  const wFlow = makeWorld('LAMP-AUDIO-FLOW');
  wFlow.room.lightKind = 'cambia';
  const panel = createLampPanel(640, 200);
  wFlow.room.lampPanel = panel;

  syncLampAudioFrame(wFlow, audio, true); // first frame baseline
  panel.pull = 0.45;
  syncLampAudioFrame(wFlow, audio, true);
  panel.pull = 0.85;
  syncLampAudioFrame(wFlow, audio, true);
  assert.deepEqual(levers, [640, 640]);

  panel.pull = 0;
  panel.state = 'failing';
  syncLampAudioFrame(wFlow, audio, true);
  syncLampAudioFrame(wFlow, audio, true);
  assert.equal(dies, 1);

  panel.state = 'off';
  syncLampAudioFrame(wFlow, audio, true);
  panel.hold = 0.55;
  syncLampAudioFrame(wFlow, audio, true);
  assert.equal(levers.length, 3);

  panel.hold = 0;
  panel.state = 'relit';
  syncLampAudioFrame(wFlow, audio, true);
  syncLampAudioFrame(wFlow, audio, true);
  assert.equal(returns, 1);
  assert.equal(dies, 1);
});

test('assignRoomLight does not mutate existing graph or world RNG streams', () => {
  const world = makeWorld('LAMP-RNG-ISO');
  const mirror = new SeededRng('PROBE-RNG');
  world.rng = new SeededRng('PROBE-RNG');
  const graph = generateStageGraph('LAMP-RNG-ISO', 'act_1_bastion', 2, 0);
  const node = graph.nodes[graph.nodeOrder[1]];
  assignRoomLight(world, graph, node, world.room);
  for (let i = 0; i < 6; i++) {
    assert.equal(world.rng.next(), mirror.next());
  }
});

test('11) Integrated beginStageExpedition across 100 seeds (A-0..A-99): cambia falls back to optional combat rooms in stages 1-2 and 1-4 without overlapping acecho/duel', () => {
  const stages: readonly ExpeditionStageIndex[] = [1, 2, 3, 4, 5];
  const spawnsByStage: Record<ExpeditionStageIndex, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  for (const stage of stages) {
    for (let s = 0; s < 100; s++) {
      const seed = `A-${s}`;
      const world = makeWorld(seed);
      const graph = beginStageExpedition(world, 'act_1_bastion', stage);
      const truceNodeId = world.runtime.truce?.nodeId;
      const isExcluded = (m: string | undefined) => m === 'ambush_waves' || m === 'cursed_bounty';

      const eligibleCrit = graph.nodeOrder.filter((id) => {
        const n = graph.nodes[id];
        return (
          n.kind === 'combat' &&
          n.isCriticalPath &&
          !n.isStageExit &&
          n.id !== graph.startNodeId &&
          n.id !== truceNodeId &&
          n.encounterKind === undefined &&
          !isExcluded(n.mutator)
        );
      });
      const eligibleOpt = graph.nodeOrder.filter((id) => {
        const n = graph.nodes[id];
        return (
          n.kind === 'combat' &&
          !n.isCriticalPath &&
          !n.isStageExit &&
          n.id !== graph.startNodeId &&
          n.id !== truceNodeId &&
          n.encounterKind === undefined &&
          !isExcluded(n.mutator)
        );
      });

      let cambiaNodes = 0;
      for (const id of graph.nodeOrder) {
        const node = graph.nodes[id];
        const layout = generateFreshStageNodeLayout(world, graph, node, 'south');
        if (node.encounterKind === 'acecho') {
          assert.equal(layout.lightKind, 'oscura');
          assert.equal(layout.lampPanel, undefined);
        }
        if (node.encounterKind === 'duelo') {
          assert.equal(layout.lightKind, 'clara');
          assert.equal(layout.lampPanel, undefined);
        }
        if (layout.lightKind === 'cambia') {
          cambiaNodes += 1;
          assert.equal(node.kind, 'combat');
          assert.equal(node.isStageExit, false);
          assert.equal(node.encounterKind, undefined);
          assert.notEqual(node.id, graph.startNodeId);
          assert.notEqual(node.id, truceNodeId);
          assert.ok(layout.lampPanel);
          if (eligibleCrit.length > 0) {
            assert.equal(node.isCriticalPath, true, `${seed} s${stage} must prefer critical path when eligible`);
          } else {
            assert.equal(node.isCriticalPath, false, `${seed} s${stage} must fall back to optional branch`);
          }
        }
      }

      const expected = eligibleCrit.length > 0 || eligibleOpt.length > 0 ? 1 : 0;
      assert.equal(cambiaNodes, expected, `${seed} stage 1-${stage} cambia count`);
      spawnsByStage[stage] += cambiaNodes;
    }
  }

  assert.ok(spawnsByStage[2] > 0, `stage 1-2 must spawn cambia via optional combat fallback, got ${spawnsByStage[2]}`);
  assert.ok(spawnsByStage[4] >= 20, `stage 1-4 must spawn cambia reliably via optional fallback, got ${spawnsByStage[4]}`);
});
