import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../../engine/net/netSnapshotCodec';
import { SeededRng } from '../../engine/SeededRng';
import { createEnemy } from '../../entities/Enemy';
import { createLampPanel } from '../../data/roomLight';
import { ACT1_COMPUERTA_ORDER_SCENE, ACT1_ROLL_CALL_SCENE } from '../../data/scenes';
import { beginStageExpedition, enterStageNode } from '../expedition/stageRoomPersistence';
import type { GameController } from '../GameController';
import { dispatchDecisionAction } from '../controller/controllerDecisions';
import type { ControllerState } from '../controller/controllerState';
import {
  getSceneSnapshot,
  resetSceneRuntimeForTest,
  skipActiveScene,
  startScene,
} from '../narrative/sceneDirector';
import { hasStoryFact, recordStoryFact } from '../narrative/storyFacts';
import {
  applyNetSnapshot,
  buildNetSnapshot,
  ClientMirrorState,
} from '../netSnapshot';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
} from '../save/worldSaveStore';
import type { GameEvents, SquadSeat } from '../types';
import { World } from '../World';
import {
  enterAntesalaMonolito,
  examineOrder9Plaque,
  finishCentinela,
  isMilitarySilenceActive,
  tryRelieveCentinela,
} from '../../systems/act1MontesSystem';
import { onAct1CombatRoomSpawned, updateAct1RoomsSystem } from '../../systems/act1RoomsSystem';
import { onCentinelaPhase1Start } from '../../systems/enemyAI/bosses/centinelaNarrativeAI';
import { isDuelRoom } from '../../systems/duelState';
import {
  beginAct1GateStandoff,
  GATE_SCENE_TEXTS,
  getGateSceneState,
  isAct1GateStandoffActive,
  resetGateSceneForTest,
  resolveAct1GateChoice,
  stepAct1GateStandoff,
} from '../../systems/gateSceneSystem';
import { updateReyesSystem } from '../../systems/reyesSystem';
import { assignRoomLight, updateRoomLampsSystem } from '../../systems/roomLamps';
import {
  recruitAct1SquadAlly,
  resolveSquadBreachDecision,
} from '../../systems/squadAllySystem';
import { isStalkRoom } from '../../systems/stalkState';
import { getActiveStoryRoomInstance, interactWithStoryRoom } from '../../systems/storyRoomSystem';
import { activeTruce, layTruceBody } from '../../systems/truceState';
import { spawnTruceSquad, updateTruceSystem } from '../../systems/truceSystem';
import { updateYharaSystem } from '../../systems/yharaSystem';
import {
  applyNetNarrativeSnapshot,
  buildNetNarrativeSnapshot,
  getSyncedNarrativeState,
} from './narrativeNetSync';

function createCoopWorld(seed: string, role: 'host' | 'client', playersCount = 2): World {
  const world = new World(new EventBus<GameEvents>(8), seed);
  const roster: SquadSeat[] = Array.from({ length: playersCount }, (_, i) => ({
    slot: i,
    name: `Escuadra${i + 1}`,
    appearance: { ...world.appearance },
  }));
  world.netRole = role;
  world.localSlot = role === 'host' ? 0 : 1;
  world.squadRoster = roster;
  world.resetRun(seed, false, 1);
  if (role === 'client') world.enterClientMirror();
  return world;
}

function roundTrip<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const noopSceneEffects = {
  playBreath: () => undefined,
  playVoice: () => undefined,
  playKnock: () => undefined,
};

test('1) Co-op host (2 players) runs Truce, Reyes, Yhara, Act 1 story rooms, lamps, stalk, duel, Compuerta, Order 9, and Centinela', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const host = createCoopWorld('HOST-ACT1-COOP', 'host', 2);
  assert.equal(host.netRole, 'host');
  assert.equal(host.players.length, 2);

  // Stage 1-1: books Truce, joins Reyes, books a story room, and assigns room lighting.
  const graph1 = beginStageExpedition(host, 'act_1_bastion', 1);
  assert.ok(host.runtime.truce, 'host books Truce in 2-player co-op');
  assert.ok(host.runtime.reyes, 'Reyes joins host squad in 2-player co-op');
  const storyNodeId = graph1.nodeOrder.find((id) => graph1.nodes[id].kind === 'historia');
  assert.ok(storyNodeId, 'host books an Act 1 story room in 2-player co-op');

  // Entering story room hydrates instance cleanly on host.
  enterStageNode(host, storyNodeId!, 'south');
  assert.ok(getActiveStoryRoomInstance(host), 'story room instance active on 2-player host');

  // Entering Truce exit room spawns fixed squad; Teru rises and Yhara appears.
  enterStageNode(host, graph1.exitNodeId, 'south');
  assert.ok(activeTruce(host), 'truce active in Stage 1-1 exit room on host');
  if (host.enemies.length === 0) spawnTruceSquad(host);
  assert.ok(host.enemies.length > 0, 'Truce squad spawned on host');
  const firstEnemy = host.enemies[0];
  layTruceBody(host, firstEnemy.id);
  const teru = createEnemy(host.allocId(), 'lancer', { x: 420, y: 360 }, 1, new SeededRng('teru-host'));
  teru.faction = 'levantado';
  teru.risenFromCorpseId = firstEnemy.id;
  host.enemies.push(teru);
  updateTruceSystem(host, 0.05);
  assert.equal(host.runtime.truce?.phase, 'ceasefire');
  assert.equal(host.runtime.truce?.teruEnemyId, teru.id);
  assert.ok(host.runtime.truce?.itheEnemyId !== null, 'Ithe chosen on host');
  updateReyesSystem(host, 0.05);
  updateYharaSystem(host, 0.05);
  assert.ok(host.runtime.yhara, 'Yhara appears during host co-op truce');

  // Stage 1-2: books stalk (`acecho`) & duel (`duelo`), assigns lamps, spawns Act 1 room props, and stages La Compuerta.
  const host2 = createCoopWorld('HOST-ACT1-S2', 'host', 2);
  const graph2 = beginStageExpedition(host2, 'act_1_bastion', 2);
  const stalkNode = graph2.nodeOrder.find((id) => graph2.nodes[id].encounterKind === 'acecho');
  const duelNode = graph2.nodeOrder.find((id) => graph2.nodes[id].encounterKind === 'duelo');
  assert.ok(stalkNode, 'host books stalk room in Stage 1-2');
  assert.ok(duelNode, 'host books duel room in Stage 1-2');
  assignRoomLight(host2, graph2, graph2.nodes[stalkNode!], host2.room);
  assert.equal(host2.room.lightKind, 'oscura');
  assert.equal(isStalkRoom(host2), true);
  graph2.currentNodeId = duelNode!;
  host2.room.lightKind = 'clara';
  assert.equal(isDuelRoom(host2), true);

  // Room lamp cut/relight ticks on 2-player host.
  host2.room.lightKind = 'cambia';
  host2.room.lampPanel = createLampPanel(360, 220);
  host2.room.lampPanel.state = 'failing';
  updateRoomLampsSystem(host2, 2.5);
  assert.equal(host2.room.lampPanel.state, 'off');

  // Act 1 recorded rooms + La Compuerta standoff on 2-player host.
  onAct1CombatRoomSpawned(host2);
  updateAct1RoomsSystem(host2, 0.05);
  recruitAct1SquadAlly(host2, 'act_1_bastion', 1);
  assert.ok(host2.runtime.squadAlly?.activeAlly, 'squad ally recruited on host');
  const standoff = beginAct1GateStandoff(host2);
  assert.ok(standoff, 'Compuerta standoff begins on 2-player host');
  stepAct1GateStandoff(host2, 4.5);
  assert.equal(getGateSceneState(host2)?.phase, 'kael_order_beat2');
  const gateRes = resolveAct1GateChoice(host2, 'preserved');
  assert.equal(gateRes.ok, true);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.gate.preserved'), true);

  // Antesala Order 9 + Centinela Phase 1 + Relief -> Military Silence on 2-player host.
  enterAntesalaMonolito(host2);
  const plaqueRes = examineOrder9Plaque(host2);
  assert.equal(plaqueRes.ok, true);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.montes.known'), true);
  const boss = createEnemy(host2.allocId(), 'boss', { x: 520, y: 320 }, 5, new SeededRng('centinela-host'));
  boss.isBoss = true;
  boss.bossArchetype = 'iron_warden';
  boss.bossPhase = 1;
  host2.enemies.push(boss);
  const p1Cue = onCentinelaPhase1Start(host2, boss);
  assert.ok(p1Cue && p1Cue.text.length > 0);
  const relief = tryRelieveCentinela(host2, boss);
  assert.equal(relief.ok, true);
  assert.equal(isMilitarySilenceActive(host2), true);
  assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.montes.relieved'), true);

  resetGateSceneForTest(host2);
  resetWorldSaveV2CacheForTest(null);
});

test('2) Full snapshot + wire codec round-trip syncs scene, lamps, truce, Compuerta, and Military Silence to client idempotently', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(2));
  const host = createCoopWorld('SYNC-ROUNDTRIP', 'host', 2);
  const client = createCoopWorld('SYNC-ROUNDTRIP', 'client', 2);

  // 1. Active scene on host
  assert.equal(startScene(host, ACT1_ROLL_CALL_SCENE.id, noopSceneEffects), true);

  // 2. Room lamps out
  host.room.lightKind = 'cambia';
  host.room.lampPanel = createLampPanel(300, 180);
  host.room.lampPanel.state = 'off';

  // 3. Truce active with Teru & Ithe held
  const teru = createEnemy(101, 'lancer', { x: 400, y: 300 }, 1, new SeededRng('sync-teru'));
  teru.truceHold = { faceX: 460, faceY: 300, gesture: 'embrace', unarmed: true, fade: 1 };
  const ithe = createEnemy(102, 'sniper', { x: 460, y: 300 }, 1, new SeededRng('sync-ithe'));
  ithe.truceHold = { faceX: 400, faceY: 300, gesture: 'embrace', unarmed: true, fade: 1 };
  host.enemies = [teru, ithe];
  host.runtime.truce = {
    nodeId: 'n_truce', phase: 'embrace', clock: 3.5, teruBodyId: 100, teruEnemyId: 101, itheEnemyId: 102,
    contactClock: 2.5, runSec: 2, attackAgeSec: 4, seenShots: 0, seenMeleeCooldown: 0, seenAbilityCooldown: 0,
    seenSkillCooldown: 0, pendingHit: null, outcome: null, weapon: { x: 500, y: 320 },
    saidName: true, saidWarning: true, saidRadio: false, rally: null, nextWave: 0, strikes: 0,
    saidBehind: false, saidTogetherRadio: false, tossedAmmo: false,
  };

  // 4. Staged La Compuerta standoff active on host
  recruitAct1SquadAlly(host, 'act_1_bastion', 1);
  beginAct1GateStandoff(host);
  stepAct1GateStandoff(host, 4.6);

  // 5. Antesala Order 9 + Centinela line + Military Silence
  enterAntesalaMonolito(host);
  examineOrder9Plaque(host);
  const boss = createEnemy(103, 'boss', { x: 520, y: 260 }, 5, new SeededRng('sync-boss'));
  boss.isBoss = true;
  boss.bossArchetype = 'iron_warden';
  boss.bossPhase = 1;
  host.enemies.push(boss);
  onCentinelaPhase1Start(host, boss);
  host.runtime.act1Montes!.militarySilenceActive = true;

  // Encode through SnapshotDeltaEncoder -> JSON -> SnapshotDeltaDecoder -> applyNetSnapshot!
  const rawSnap = buildNetSnapshot(host, { tick: 10, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  assert.ok(rawSnap.narrative, 'narrative payload attached to world snapshot');
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const wireJson = roundTrip(encoder.encode(rawSnap));
  const decoded = decoder.decode(wireJson);

  const silenceEvents: Array<{ active: boolean; source: string }> = [];
  client.bus.on('act1MilitarySilenceChanged', (ev) => silenceEvents.push(ev));

  const mirror = new ClientMirrorState();
  applyNetSnapshot(client, decoded, mirror, 0.1);

  // Verify synced scene on client (read-only: skippable is false on client!)
  const clientScene = getSceneSnapshot(client);
  assert.equal(clientScene.active, true);
  assert.equal(clientScene.sceneId, 'act1_roll_call');
  assert.equal(clientScene.currentLine?.speaker, 'kael');
  assert.equal(clientScene.currentLine?.text, 'Pase de lista.');
  assert.equal(clientScene.skippable, false, 'guest cannot skip replicated host scene');
  assert.equal(clientScene.awaitingKnock, false, 'guest never owns host knock prompt');

  // Verify lamps & room cue synced
  assert.equal(client.room.lightKind, 'cambia');
  assert.equal(client.room.lampPanel?.state, 'off');
  const synced = getSyncedNarrativeState(client);
  assert.equal(synced?.lampsOut, true);
  assert.equal(synced?.activeRoomCue, 'military_silence');

  // Verify Truce phase & held actors synced onto client enemies
  assert.equal(client.runtime.truce?.phase, 'embrace');
  assert.equal(client.runtime.truce?.teruEnemyId, 101);
  assert.equal(client.runtime.truce?.itheEnemyId, 102);
  const clientTeru = client.enemies.find((e) => e.id === 101);
  const clientIthe = client.enemies.find((e) => e.id === 102);
  assert.equal(clientTeru?.truceHold?.gesture, 'embrace');
  assert.equal(clientIthe?.truceHold?.unarmed, true);

  // Verify Compuerta standoff synced as read-only for guest
  assert.equal(isAct1GateStandoffActive(client), true);
  assert.equal(client.runtime.decisions?.activeModal?.kind, 'squad_breach');
  assert.equal(client.runtime.decisions?.activeModal?.readOnlyForGuest, true);
  assert.equal(client.runtime.decisions?.activeModal?.kaelLine, GATE_SCENE_TEXTS.kaelOrderBeat2);

  // Verify Order 9 + Centinela line + Military Silence synced
  assert.equal(synced?.montesOrderKnown, true);
  assert.ok((synced?.centinelaPhaseLine ?? '').length > 0);
  assert.equal(isMilitarySilenceActive(client), true);
  assert.equal(silenceEvents.length, 1);

  // Idempotency: re-applying the exact same snapshot does NOT emit duplicate silence events
  applyNetSnapshot(client, decoded, mirror, 0.2);
  assert.equal(silenceEvents.length, 1, 'idempotent client apply does not re-emit silence bus event');

  // Clearing narrative on host clears client scene, Compuerta modal, and Military Silence cleanly
  applyNetNarrativeSnapshot(client, undefined);
  assert.equal(getSceneSnapshot(client).active, false);
  assert.equal(client.runtime.decisions?.activeModal ?? null, null);
  assert.equal(isMilitarySilenceActive(client), false);

  resetSceneRuntimeForTest(host);
  resetSceneRuntimeForTest(client);
  resetGateSceneForTest(host);
  resetGateSceneForTest(client);
  resetWorldSaveV2CacheForTest(null);
});

test('3) Co-op client NEVER writes NarrativeMemory / StoryFactId and CANNOT commit host-only decisions', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(3));
  const client = createCoopWorld('CLIENT-READONLY', 'client', 2);
  const initialMemory = JSON.stringify(getNarrativeMemory());

  // Apply a rich replicated narrative snapshot from host onto client
  const hostSnap = roundTrip(
    buildNetNarrativeSnapshot(client, {
      active: true,
      sceneId: ACT1_COMPUERTA_ORDER_SCENE.id,
      mode: 'framing',
      stageMode: 'framing',
      skippable: true,
      blocksGameplay: false, staged: false,
      holdsRadio: true,
      lightLevel: 0,
      currentLine: { id: 'l1', speaker: 'kael', text: GATE_SCENE_TEXTS.kaelOrderBeat1, stealthEcho: false },
      awaitingKnock: false,
      knockPromptLabel: null,
      knocked: false,
      inSilence: false,
      cameraCue: null,
      actorCues: [],
      lampCue: 'dim',
      lampWaveProgress: 0,
      audioState: 'terror',
    })!,
  );
  hostSnap.gateActive = true;
  hostSnap.gateAllyId = 'ilsa';
  hostSnap.choicePending = true;
  hostSnap.kaelLine = GATE_SCENE_TEXTS.kaelOrderBeat1;
  hostSnap.montesOrderKnown = true;
  hostSnap.militarySilenceActive = true;

  applyNetNarrativeSnapshot(client, hostSnap);
  assert.equal(JSON.stringify(getNarrativeMemory()), initialMemory, 'applying host narrative snapshot never touches client save');

  // Direct calls on a client MUST be rejected and leave NarrativeMemory completely untouched
  recordStoryFact(client, 'act1.montes.known');
  recordStoryFact(client, 'act1.gate.sacrificed');
  assert.equal(examineOrder9Plaque(client).ok, false);
  assert.equal(resolveAct1GateChoice(client, 'sacrificed').ok, false);
  assert.equal(resolveAct1GateChoice(client, 'sacrificed').reason, 'client_readonly');
  assert.equal(resolveSquadBreachDecision(client, 'sacrificed').ok, false);
  const fakeBoss = createEnemy(999, 'boss', { x: 400, y: 300 }, 5, new SeededRng('c-boss'));
  fakeBoss.isBoss = true;
  fakeBoss.bossArchetype = 'iron_warden';
  assert.equal(tryRelieveCentinela(client, fakeBoss).ok, false);
  assert.equal(finishCentinela(client, fakeBoss).ok, false);
  assert.equal(interactWithStoryRoom(client), false);
  assert.equal(skipActiveScene(client), false);

  // Controller dispatch on client refuses host-only narrative actions
  const stubCtrl = { world: client } as unknown as GameController;
  const stubState = { clientClock: 0, leadLine: null, noticeListeners: new Set() } as unknown as ControllerState;
  assert.equal(dispatchDecisionAction(stubCtrl, stubState, { kind: 'resolve_squad_breach', choice: 'sacrifice' }).ok, false);
  assert.equal(dispatchDecisionAction(stubCtrl, stubState, { kind: 'skip_scene' }).ok, false);

  assert.equal(JSON.stringify(getNarrativeMemory()), initialMemory, 'client NEVER writes NarrativeMemory or StoryFactId');
  assert.deepEqual(getNarrativeMemory().facts, []);

  resetSceneRuntimeForTest(client);
  resetGateSceneForTest(client);
  resetWorldSaveV2CacheForTest(null);
});
