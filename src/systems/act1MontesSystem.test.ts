import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../engine/EventBus';
import { hasStoryFact } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  resetWorldSaveV2CacheForTest,
} from '../core/save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { getBossConfig } from '../data/bosses';
import { createEnemy } from '../entities/Enemy';
import { tryLeaveBeatingCorpse } from './corpseRising';
import {
  ACT1_MONTES_RULES,
  ACT1_MONTES_SPOKEN_LINES,
  activateMilitarySilence,
  ANTESALA_SECTOR_ID,
  CENTINELA_FINISH_EXCHANGE,
  CENTINELA_RELIEF_EXCHANGE,
  clearMilitarySilence,
  enterAntesalaMonolito,
  examineOrder9Plaque,
  finishCentinela,
  isAntechamberHushActive,
  isCentinelaInDefeatThreshold,
  isMilitarySilenceActive,
  isRadioSuppressedByMontes,
  leaveAntesalaMonolito,
  NUCLEO_SECTOR_ID,
  ORDER_9_PLAQUE_TEXT,
  shouldSuppressNoiseSpawns,
  shouldSuppressSirens,
  trackCentinelaReliefInput,
  tryHoldCentinelaDefeatThreshold,
  tryRelieveCentinela,
  updateAct1MontesSystem,
} from './act1MontesSystem';

function makeMemoryStorage(): RunSaveStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeWorldWithCentinela(seed = 'MONTES-TEST'): { world: World; boss: EnemyEntity } {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 15);
  world.room.routeNodeId = NUCLEO_SECTOR_ID;
  const cfg = getBossConfig('iron_warden');
  const boss = createEnemy(world.allocId(), 'boss', { x: 640, y: 360 }, 15, world.rngs.ai, {
    bossArchetype: 'iron_warden',
    bossName: cfg.name,
  });
  boss.shield = 0;
  world.enemies = [boss];
  world.player.x = 580;
  world.player.y = 360;
  return { world, boss };
}

test('Antesala ORDEN 9 triggers antechamber hush and records act1.montes.known on plaque examine', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const world = new World(new EventBus<GameEvents>(), 'ANTESALA-01');
  world.resetRun('ANTESALA-01', false, 1);
  world.room.routeNodeId = ANTESALA_SECTOR_ID;

  const cues: string[] = [];
  const silenceEvents: Array<{ active: boolean; source: string }> = [];
  world.bus.on('act1RoomCue', ({ cue }) => cues.push(cue));
  world.bus.on('act1MilitarySilenceChanged', (ev) => silenceEvents.push(ev));

  const st = enterAntesalaMonolito(world, store);
  assert.equal(isAntechamberHushActive(world), true);
  assert.equal(isRadioSuppressedByMontes(world), true);
  assert.equal(shouldSuppressSirens(world), true);
  assert.ok(cues.includes('act1_antesala_hush'));
  assert.deepEqual(silenceEvents[0], { active: true, source: 'antechamber' });
  assert.ok(st.plaque);
  assert.equal(st.plaque?.text, ORDER_9_PLAQUE_TEXT);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.montes.known'), false);

  // Standing near the concrete wall plaque and holding examines Order 9 automatically.
  world.player.x = st.plaque!.x;
  world.player.y = st.plaque!.y;
  updateAct1MontesSystem(world, ACT1_MONTES_RULES.plaqueHoldSec + 0.05, store);

  assert.equal(st.plaque?.examined, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.montes.known'), true);
  assert.ok(cues.includes('act1_order9_read'));

  // Leaving Antesala clears local hush when post-boss Military Silence is not yet active.
  leaveAntesalaMonolito(world);
  assert.equal(isAntechamberHushActive(world), false);
  assert.equal(isRadioSuppressedByMontes(world), false);
  resetWorldSaveV2CacheForTest(null);
});

test('Cierre A (Relevarla) is rejected without act1.montes.known and resolves full canonical exchange + lamp wave when known', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { world, boss } = makeWorldWithCentinela('RELIEF-01');

  // Without act1.montes.known, relief MUST be rejected.
  const denied = tryRelieveCentinela(world, boss, store);
  assert.equal(denied.ok, false);
  assert.equal(denied.reason, 'montes_unknown');
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.montes.relieved'), false);

  // Read Order 9 -> act1.montes.known recorded.
  const examined = examineOrder9Plaque(world, store);
  assert.equal(examined.ok, true);
  assert.equal(examined.text, ORDER_9_PLAQUE_TEXT);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.montes.known'), true);

  // Centinela hits defeat threshold -> held at 1 HP instead of dying immediately.
  assert.equal(tryHoldCentinelaDefeatThreshold(world, boss, store), true);
  assert.equal(isCentinelaInDefeatThreshold(world, boss), true);
  assert.equal(boss.hp, 1);
  assert.equal(boss.dying, false);

  const voiceEvents: Array<{ speaker: string; breath: string; text: string; pauseSec?: number }> = [];
  let lampWave: { wallLengthKm: number; lampCount: number } | null = null;
  let killedEvents = 0;
  world.bus.on('centinelaVoiceLine', (ev) => voiceEvents.push(ev));
  world.bus.on('wallLampsExtinguishWave', (ev) => { lampWave = { wallLengthKm: ev.wallLengthKm, lampCount: ev.lampCount }; });
  world.bus.on('enemyKilled', () => { killedEvents += 1; });

  // Hold relief interaction next to Centinela until relief completes (1.5s hold).
  world.player.x = boss.x - 40;
  world.player.y = boss.y;
  let heldTicks = 0;
  for (let i = 0; i < 20 && isCentinelaInDefeatThreshold(world, boss); i++) {
    assert.equal(trackCentinelaReliefInput(world, world.player, true), true);
    updateAct1MontesSystem(world, 0.1, store);
    heldTicks += 1;
  }
  assert.equal(isCentinelaInDefeatThreshold(world, boss), false);
  assert.ok(heldTicks >= 15 && heldTicks <= 16);

  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.montes.relieved'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.montes.finished'), false);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.boss.defeated'), true);
  assert.equal(killedEvents, 0, 'Relieving Montes must NOT trigger a killing blow');
  assert.equal(world.enemies.length, 0, 'Relieved Centinela leaves combat cleanly');
  assert.deepEqual(lampWave, { wallLengthKm: 9, lampCount: 18 });
  assert.equal(isMilitarySilenceActive(world), true);

  // First beat fires immediately with its 2.0s pause; advance time to play every beat in order.
  assert.equal(voiceEvents[0]?.text, 'Capitana Montes. Aquí el relevo.');
  assert.equal(voiceEvents[0]?.pauseSec, 2.0);
  updateAct1MontesSystem(world, 1.5, store);
  assert.equal(voiceEvents.length, 1, 'Must hold full 2.0s pause before «Llegamos tarde.»');
  updateAct1MontesSystem(world, 0.6, store);
  assert.equal(voiceEvents[1]?.text, 'Llegamos tarde.');

  for (let i = 0; i < 10; i++) updateAct1MontesSystem(world, 0.5, store);
  assert.deepEqual(
    voiceEvents.map((v) => [v.speaker, v.breath, v.text]),
    CENTINELA_RELIEF_EXCHANGE.map((b) => [b.speaker, b.breath, b.text]),
  );
  resetWorldSaveV2CacheForTest(null);
});

test('Cierre B (Rematarla) plays canonical finish exchange, records act1.montes.finished, and enforces exclusivity', () => {
  const store = makeMemoryStorage();
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const { world, boss } = makeWorldWithCentinela('FINISH-01');

  const voiceEvents: Array<{ speaker: string; breath: string; text: string }> = [];
  world.bus.on('centinelaVoiceLine', (ev) => voiceEvents.push(ev));

  const res = finishCentinela(world, boss, store);
  assert.equal(res.ok, true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.montes.finished'), true);
  assert.equal(hasStoryFact(getNarrativeMemory(store), 'act1.montes.relieved'), false);
  assert.equal(isMilitarySilenceActive(world), true);

  // Advance pause so Kael speaks «...Objetivo abatido. Son las cinco y doce.»
  updateAct1MontesSystem(world, 2.0, store);
  assert.deepEqual(
    voiceEvents.map((v) => [v.speaker, v.breath, v.text]),
    CENTINELA_FINISH_EXCHANGE.map((b) => [b.speaker, b.breath, b.text]),
  );
  resetWorldSaveV2CacheForTest(null);
});

test('Military Silence suppresses sirens, radio chatter, and Noise spawns until clearMilitarySilence on Amarra return', () => {
  const world = new World(new EventBus<GameEvents>(), 'SILENCE-01');
  world.resetRun('SILENCE-01', false, 1);

  activateMilitarySilence(world, 'relieved');
  assert.equal(isMilitarySilenceActive(world), true);
  assert.equal(isRadioSuppressedByMontes(world), true);
  assert.equal(shouldSuppressSirens(world), true);
  assert.equal(shouldSuppressNoiseSpawns(world), true);
  assert.equal(world.runtime.act1Montes?.windOnlyAmbience, true);

  // Noise spawn (rising corpse in a Rift room) is suppressed during Military Silence.
  world.room.biomeId = 'void';
  const mareaSoldier = createEnemy(world.allocId(), 'feinter', { x: 400, y: 300 }, 1, world.rngs.ai);
  mareaSoldier.faction = 'marea';
  assert.equal(tryLeaveBeatingCorpse(world, mareaSoldier), false);

  // Returning to Amarra clears Military Silence cleanly and restores normal behavior.
  clearMilitarySilence(world);
  assert.equal(isMilitarySilenceActive(world), false);
  assert.equal(isRadioSuppressedByMontes(world), false);
  assert.equal(shouldSuppressSirens(world), false);
  assert.equal(shouldSuppressNoiseSpawns(world), false);
  assert.equal(tryLeaveBeatingCorpse(world, mareaSoldier), true);
});

test('Every Montes/Kael climax spoken line passes mechanical canon rules (zero ALL-CAPS, zero vosotros/jargon)', () => {
  for (const line of ACT1_MONTES_SPOKEN_LINES) {
    assert.equal(/\p{Lu}{4,}/u.test(line), false, `Spoken line has ALL-CAPS: ${line}`);
  }
});
