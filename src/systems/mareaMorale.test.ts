import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { PROTOCOL_VERSION } from '../../serverMultiplayer';
import { beginStageExpedition } from '../core/expedition/stageRoomPersistence';
import { EventBus } from '../engine/EventBus';
import type { PointerState } from '../engine/InputManager';
import { NET_PROTOCOL_VERSION } from '../engine/net/netProtocol';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import {
  deterministicBreathJitter,
  MAREA_BREATH_RULES,
  playMareaCombatBreathSfx,
  resetMareaBreathScheduler,
  syncMareaBreathAudioFrame,
  type MareaBreathAudioTarget,
  type MareaBreathMode,
} from '../engine/audio/sfxMareaBreath';
import type { AudioBusContext } from '../engine/audio/audioUtils';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { applyNetSnapshot, ClientMirrorState } from '../core/net/snapshotApplier';
import { buildNetSnapshot } from '../core/net/snapshotSerializer';
import { decodeMareaRankWire, encodeMareaRankWire } from '../core/net/mareaRankNetCodec';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import { createRunSessionState } from '../core/world/runStateStore';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import type { EnemyArchetype, EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { ANUDADO_CALLOUTS, assignMareaRanksDeterministic, MAREA_MORALE_RULES } from '../data/mareaRanks';
import { createDuelState } from '../data/duelRoom';
import { createLurkState } from '../data/stalkRoom';
import { createEnemy } from '../entities/Enemy';
import { applyChainLightning } from './collisionImpactHelper';
import { updateCollisionSystem } from './CollisionSystem';
import { isRoomPacified } from './corpseRising';
import { isDuelWaiting } from './duelState';
import { updateEnemyAISystem } from './EnemyAISystem';
import { isStalkHunt } from './stalkState';
import { resolveEnemyTarget } from './enemyAI/enemyAITactics';
import { forceUpdateSquadTacticsBrain, getEnemySquadOrder } from './enemyAI/squadTacticsBrain';
import {
  assignRoomMareaRanks,
  isEnemyHesitating,
  isEnemySurrendered,
  isMareaDefensiveOrderActive,
  isMareaUnisonActive,
  updateMareaMoraleSystem,
} from './mareaMorale';
import { updatePetSystem } from './PetSystem';
import { ORBITAL_AEGIS_HOOKS } from './relics/relicMobilityAndOrbitHooks';
import { createReyesRunState } from './reyesState';
import { updateReyesSystem } from './reyesSystem';
import { claimScreenText, resetScreenClarityForTest } from './screenClarity';
import { updateClassSkillRuntime } from './skills/classSkillRuntime';
import { createSquadAllyEntity, updateSquadAllySystem } from './squadAllySystem';
import { createSquadAllyWound } from './squadAllyTypes';
import { updateExoticSummons } from './weapons/weaponExoticMechanics';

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

function makeWorld(seed: string, roomNumber = 1): World {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, roomNumber);
  world.enemies = [];
  world.runtime.risingCorpses = [];
  world.runtime.mareaMorale = null;
  world.room.roomNumber = roomNumber;
  world.room.isBossRoom = false;
  world.room.isBonusRoom = false;
  world.room.isEliteRoom = false;
  world.player.x = 220;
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

test('1) Deterministic rank assignment per seed excludes bosses, machines, Resonantes, Levantados, and Truce actors', () => {
  const buildSquad = (seed: string, roomNumber: number, elite = false) => {
    const w = makeWorld(seed, roomNumber);
    w.room.isEliteRoom = elite;
    addFoe(w, 'censor', 500, 260);
    addFoe(w, 'aegis_lancer', 560, 260);
    addFoe(w, 'phase_stalker', 620, 260);
    addFoe(w, 'feinter', 680, 260);
    addFoe(w, 'sniper', 740, 260);
    // Excluded actors:
    const boss = addFoe(w, 'boss', 400, 200, { isBoss: true });
    const machine = addFoe(w, 'swarmer', 440, 200);
    const resonante = addFoe(w, 'resonante_repetidor', 480, 200, { faction: 'levantado' });
    const levantado = addFoe(w, 'feinter', 520, 200, { faction: 'levantado', risenFromCorpseId: 77 });
    const truceActor = addFoe(w, 'feinter', 560, 200, {
      truceHold: { faceX: 200, faceY: 200, gesture: 'none', unarmed: false, fade: 1 },
    });
    const fallenEcho = addFoe(w, 'feinter', 600, 200, { faction: 'levantado', fallenEchoAllyId: 'ilsa' });
    assignRoomMareaRanks(w);
    return { w, excluded: [boss, machine, resonante, levantado, truceActor, fallenEcho] };
  };

  const a = buildSquad('MAREA-SEED-1', 4);
  const b = buildSquad('MAREA-SEED-1', 4);
  assert.deepEqual(
    a.w.enemies.map((e) => e.mareaRank),
    b.w.enemies.map((e) => e.mareaRank),
    'same seed must assign identical ranks',
  );
  for (const ex of a.excluded) {
    assert.equal(ex.mareaRank, undefined, `${ex.archetype} must never receive a Marea rank`);
  }

  const ranks = a.w.enemies.map((e) => e.mareaRank).filter(Boolean);
  assert.equal(ranks.filter((r) => r === 'acompasador').length, 1);
  assert.equal(ranks.filter((r) => r === 'anudado').length, 1);
  assert.equal(ranks.filter((r) => r === 'mudo').length, 1);
  assert.equal(ranks.filter((r) => r === 'orillero').length, 2);

  // Room 1 non-elite: only Acompasador + Orilleros (no Anudado, no Mudo)
  const r1 = buildSquad('MAREA-R1', 1, false);
  const r1Ranks = r1.w.enemies.map((e) => e.mareaRank).filter(Boolean);
  assert.equal(r1Ranks.filter((r) => r === 'acompasador').length, 1);
  assert.equal(r1Ranks.filter((r) => r === 'anudado').length, 0);
  assert.equal(r1Ranks.filter((r) => r === 'mudo').length, 0);
  assert.equal(r1Ranks.filter((r) => r === 'orillero').length, 4);

  // Room 2 elite: Acompasador + Mudo + Orilleros (no Anudado since room < 3)
  const r2Elite = buildSquad('MAREA-R2E', 2, true);
  const r2Ranks = r2Elite.w.enemies.map((e) => e.mareaRank).filter(Boolean);
  assert.equal(r2Ranks.filter((r) => r === 'acompasador').length, 1);
  assert.equal(r2Ranks.filter((r) => r === 'anudado').length, 0);
  assert.equal(r2Ranks.filter((r) => r === 'mudo').length, 1);

  // < 2 eligible soldiers: no ranks assigned
  const solo = makeWorld('MAREA-SOLO', 4);
  const lone = addFoe(solo, 'feinter', 500, 300);
  assert.equal(assignMareaRanksDeterministic(solo.enemies, new SeededRng('solo'), { roomNumber: 4, isEliteEncounter: false }), 0);
  assert.equal(lone.mareaRank, undefined);
});

test('2) Acompasador holds defensive order at >=50% losses; its death triggers 0.6s hesitation then Orillero surrender without blocking room clear', () => {
  const world = makeWorld('MAREA-MORALE', 2);
  const acomp = addFoe(world, 'censor', 540, 360, { mareaRank: 'acompasador', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const o1 = addFoe(world, 'feinter', 400, 360, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const o2 = addFoe(world, 'feinter', 460, 420, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const o3 = addFoe(world, 'feinter', 500, 300, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });

  updateMareaMoraleSystem(world, 0.05);
  assert.equal(isMareaUnisonActive(world), true);
  assert.equal(isMareaDefensiveOrderActive(world), false);

  // Kill 2 of 4 living Marea (50% losses) while Acompasador lives -> defensive spacing order activates
  finalizeEnemyDeath(world, o2, 999, 1, 0);
  finalizeEnemyDeath(world, o3, 999, 1, 0);
  updateMareaMoraleSystem(world, 0.05);
  assert.equal(isMareaUnisonActive(world), true);
  assert.equal(isMareaDefensiveOrderActive(world), true);
  forceUpdateSquadTacticsBrain(world);
  const order = getEnemySquadOrder(world, o1.id);
  assert.ok(order && order.coverState === 'seeking', 'surviving Orillero shifts to defensive cover/retreat spacing');
  assert.ok(Math.hypot(order.desiredX - world.player.x, order.desiredY - world.player.y) >= 240);

  // Kill Acompasador -> unison breaks immediately and surviving Orillero hesitates for 0.6s
  o1.attackState = 'windup';
  o1.hasAttackToken = true;
  world.activeAttackTokens = 1;
  finalizeEnemyDeath(world, acomp, 999, 1, 0);
  assert.equal(isMareaUnisonActive(world), false);
  assert.equal(isEnemyHesitating(o1), true);
  assert.equal(o1.attackState, 'idle');
  assert.equal(o1.hasAttackToken, false);
  assert.ok(Math.abs((o1.mareaMorale?.hesitationTimer ?? 0) - MAREA_MORALE_RULES.hesitationSec) < 1e-6);

  // During 0.6s hesitation, Orillero does not surrender yet
  updateMareaMoraleSystem(world, 0.3);
  assert.equal(isEnemyHesitating(o1), true);
  assert.equal(isEnemySurrendered(o1), false);

  // After hesitation ends and next 0.5s check ticks, isolated Orillero (<=2 hostiles) surrenders
  updateMareaMoraleSystem(world, 0.35);
  assert.equal(isEnemyHesitating(o1), false);
  updateMareaMoraleSystem(world, 0.5);
  assert.equal(isEnemySurrendered(o1), true);

  // Surrendered Orillero does not attack, does not block room clear, and does not count as living enemy
  assert.equal(world.livingEnemyCount(), 0);
  assert.equal(isRoomPacified(world), true);

  // Also verify HP <= 35% surrender even with > 2 hostiles remaining once unison is broken
  const wHp = makeWorld('MAREA-HP', 2);
  const low = addFoe(wHp, 'feinter', 480, 360, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  addFoe(wHp, 'feinter', 540, 360, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  addFoe(wHp, 'feinter', 600, 360, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  low.hp = Math.floor(low.maxHp * 0.35);
  updateMareaMoraleSystem(wHp, 0.5);
  assert.equal(isEnemySurrendered(low), true, 'Orillero at <=35% HP surrenders without unison even with 3 hostiles');
});

test('3) Shooting a surrendered Orillero silently records marea.surrender.shot (zero HUD notice) and leaves a Rift corpse only if killed', () => {
  // Room 4 is a Rift room
  const world = makeWorld('MAREA-FACT', 4);
  const surrendered = addFoe(world, 'feinter', 500, 360, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'surrendered', hesitationTimer: 0 },
  });

  assert.equal(hasStoryFact(getNarrativeMemory(), 'marea.surrender.shot'), false);
  assert.equal(world.runtime.risingCorpses.length, 0, 'living surrendered Orillero leaves no beating corpse');
  assert.equal(isRoomPacified(world), true);

  world.floatingTexts.clear();
  finalizeEnemyDeath(world, surrendered, 999, 1, 0);

  assert.equal(hasStoryFact(getNarrativeMemory(), 'marea.surrender.shot'), true);
  let activeTexts = 0;
  world.floatingTexts.forEachActive(() => { activeTexts += 1; });
  assert.equal(activeTexts, 0, 'executing a surrendered Orillero emits zero HUD/floating moral text');
  assert.equal(world.runtime.risingCorpses.length, 1, 'actually killing a surrendered Orillero in a Rift room leaves a beating corpse');
});

test('4) Anudado never surrenders and emits verbatim ancestor callout (8s CD, deterministic); Mudo holds breath and punishes Orillero within 220px', () => {
  resetScreenClarityForTest();
  try {
    const world = makeWorld('MAREA-VET', 4);
    const anudado = addFoe(world, 'aegis_lancer', 420, 360, {
      mareaRank: 'anudado',
      mareaMorale: { phase: 'steady', hesitationTimer: 0 },
    });
    const mudo = addFoe(world, 'lancer', 520, 360, {
      mareaRank: 'mudo',
      mareaMorale: { phase: 'steady', hesitationTimer: 0 },
    });
    anudado.hp = 1;
    mudo.hp = 1;

    // Neither Anudado nor Mudo ever hesitates or surrenders, even at 1 HP with no Acompasador
    updateMareaMoraleSystem(world, 1.0);
    assert.equal(isEnemySurrendered(anudado), false);
    assert.equal(isEnemySurrendered(mudo), false);

    // Anudado emits its voice callout deterministically in simulation even if client text lane is claimed
    // (client display gating lives in floatingTextLayer.ts, not simulation).
    claimScreenText('radio', true);
    anudado.attackState = 'idle';
    anudado.attackCooldown = 0;
    world.roomElapsedTime = 2;
    updateEnemyAISystem(world, idlePointer, 0.05);
    const voices: string[] = [];
    world.floatingTexts.forEachActive((ft) => { if (ft.category === 'voice') voices.push(ft.text); });
    assert.equal(voices.length, 1);
    assert.ok(ANUDADO_CALLOUTS.includes(voices[0]), `unexpected callout: ${voices[0]}`);
    claimScreenText('radio', false);

    // 8s room-wide cooldown prevents immediate repeat
    world.floatingTexts.clear();
    anudado.attackState = 'idle';
    anudado.attackCooldown = 0;
    updateEnemyAISystem(world, idlePointer, 0.05);
    let repeatVoices = 0;
    world.floatingTexts.forEachActive((ft) => { if (ft.category === 'voice') repeatVoices += 1; });
    assert.equal(repeatVoices, 0, 'Anudado callout obeys 8s room cooldown');

    // Mudo target priority: surrendered Orillero > 220px is ignored; <= 220px is prioritized over player
    const farOrillero = addFoe(world, 'feinter', mudo.x + 260, mudo.y, {
      mareaRank: 'orillero',
      mareaMorale: { phase: 'surrendered', hesitationTimer: 0 },
    });
    assert.equal(resolveEnemyTarget(world, mudo).slot, world.player.slot, 'beyond 220px Mudo still targets player');

    farOrillero.x = mudo.x + 90;
    farOrillero.y = mudo.y;
    const punishTarget = resolveEnemyTarget(world, mudo);
    assert.equal(punishTarget.slot, -1, 'within 220px Mudo targets surrendered Orillero');
    assert.equal(punishTarget.x, farOrillero.x);

    // Step Mudo punishment -> 0.35s silence telegraph -> lunge kills Orillero WITHOUT recording player conduct fact
    mudo.attackState = 'idle';
    mudo.attackCooldown = 0;
    farOrillero.hp = 10;
    updateEnemyAISystem(world, idlePointer, 0.05);
    assert.ok((mudo.mareaMorale?.mudoSilenceTimer ?? 0) > 0, 'Mudo arms 0.35s silence telegraph before lunge');
    for (let i = 0; i < 40 && !farOrillero.dying; i++) {
      updateEnemyAISystem(world, idlePointer, 0.04);
    }
    assert.equal(farOrillero.dying, true, 'Mudo punishes and kills nearby surrendered Orillero');
    assert.equal(hasStoryFact(getNarrativeMemory(), 'marea.surrender.shot'), false, 'Mudo punishment kill does not blame player');
  } finally {
    resetScreenClarityForTest();
  }
});

test('5) Audio breath cue runs unison vs broken rhythm, cuts for Mudo silence, and is headless no-op safe', () => {
  // Headless no-op safety of direct DSP helper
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
  assert.doesNotThrow(() => playMareaCombatBreathSfx(emptyBus, 0, 0, 0, 'unison'));
  assert.doesNotThrow(() => playMareaCombatBreathSfx(emptyBus, 1, 1, 0.3, 'broken'));

  const world = makeWorld('MAREA-AUDIO', 2);
  const acomp = addFoe(world, 'censor', 480, 360, { mareaRank: 'acompasador', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const o1 = addFoe(world, 'feinter', 540, 360, { mareaRank: 'orillero', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const mudo = addFoe(world, 'lancer', 600, 360, { mareaRank: 'mudo', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  updateMareaMoraleSystem(world, 0.05);

  const plays: Array<{ x: number; note: 0 | 1; mode: MareaBreathMode; isMudo?: boolean }> = [];
  let cuts = 0;
  const target: MareaBreathAudioTarget = {
    playMareaBreath: (x, note, _voice, mode, isMudo) => { plays.push({ x, note, mode, isMudo }); },
    cutMudoBreath: () => { cuts += 1; },
  };

  resetMareaBreathScheduler(world);
  // First unison inhale + exhale within 3.6s cycle
  syncMareaBreathAudioFrame(world, target, 0.1, true);
  assert.ok(plays.length >= 2 && plays.every((p) => p.mode === 'unison' && p.note === 0));
  syncMareaBreathAudioFrame(world, target, MAREA_BREATH_RULES.exhaleOffsetSec, true);
  assert.ok(plays.some((p) => p.mode === 'unison' && p.note === 1));

  // Mudo silence cuts breath cleanly
  mudo.mareaMorale!.mudoSilenceTimer = MAREA_MORALE_RULES.mudoSilenceSec;
  syncMareaBreathAudioFrame(world, target, 0.05, true);
  assert.equal(cuts, 1);

  // Breaking unison switches Orilleros to staggered broken mode
  plays.length = 0;
  finalizeEnemyDeath(world, acomp, 999, 1, 0);
  assert.equal(isMareaUnisonActive(world), false);
  for (let i = 0; i < 20; i++) {
    syncMareaBreathAudioFrame(world, target, 0.1, true);
  }
  assert.ok(plays.some((p) => p.mode === 'broken'), 'broken unison plays staggered lower-volume breaths');
  assert.ok(Math.abs(deterministicBreathJitter(o1.id, 0)) <= MAREA_BREATH_RULES.brokenJitterMaxSec);

  // Boss room mutes combat Marea breath
  plays.length = 0;
  world.room.isBossRoom = true;
  syncMareaBreathAudioFrame(world, target, 0.2, true);
  assert.equal(plays.length, 0);

  // Stalk hunt (oscura + living lurk stalker) mutes combat Marea breath and never cuts stalker breath
  const stalkWorld = makeWorld('MAREA-STALK-MUTE', 2);
  stalkWorld.room.lightKind = 'oscura';
  const s1 = addFoe(stalkWorld, 'phase_stalker', 500, 360, {
    mareaRank: 'mudo',
    mareaMorale: { phase: 'steady', hesitationTimer: 0, mudoSilenceTimer: MAREA_MORALE_RULES.mudoSilenceSec },
    lurk: createLurkState(80, 1),
  });
  const s2 = addFoe(stalkWorld, 'phase_stalker', 620, 360, {
    mareaRank: 'mudo',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
    lurk: createLurkState(80, -1),
  });
  assert.equal(isStalkHunt(stalkWorld), true);
  assert.ok(s1.hp > 0 && s2.hp > 0);
  plays.length = 0;
  cuts = 0;
  resetMareaBreathScheduler(stalkWorld);
  syncMareaBreathAudioFrame(stalkWorld, target, 0.1, true);
  syncMareaBreathAudioFrame(stalkWorld, target, MAREA_BREATH_RULES.exhaleOffsetSec, true);
  assert.equal(plays.length, 0, 'sfxMareaBreath stays silent during isStalkHunt');
  assert.equal(cuts, 0, 'sfxMareaBreath never fires cutMudoBreath during isStalkHunt');

  // Waiting duel room mutes combat Marea breath until the duel actually starts
  const duelWorld = makeWorld('MAREA-DUEL-MUTE', 2);
  const graph = beginStageExpedition(duelWorld, 'act_1_bastion', 4);
  graph.nodes[graph.currentNodeId].encounterKind = 'duelo';
  duelWorld.enemies = [];
  duelWorld.room.isBossRoom = false;
  duelWorld.room.isBonusRoom = false;
  const d1 = addFoe(duelWorld, 'aegis_lancer', 520, 360, {
    mareaRank: 'acompasador',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
    duel: createDuelState(100, true),
  });
  const d2 = addFoe(duelWorld, 'phase_stalker', 620, 360, {
    mareaRank: 'mudo',
    mareaMorale: { phase: 'steady', hesitationTimer: 0, mudoSilenceTimer: MAREA_MORALE_RULES.mudoSilenceSec },
    duel: createDuelState(80, true),
  });
  const d3 = addFoe(duelWorld, 'feinter', 580, 380, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
    duel: createDuelState(60, true),
  });
  updateMareaMoraleSystem(duelWorld, 0.05);
  assert.equal(isDuelWaiting(duelWorld), true);
  plays.length = 0;
  cuts = 0;
  resetMareaBreathScheduler(duelWorld);
  syncMareaBreathAudioFrame(duelWorld, target, 0.1, true);
  assert.equal(plays.length, 0, 'sfxMareaBreath stays silent while isDuelWaiting');
  assert.equal(cuts, 0, 'sfxMareaBreath never cuts breath while isDuelWaiting');

  // Once the duel shifts to fighting, combat Marea breath resumes normally
  d1.duel!.phase = 'fighting';
  d2.duel!.phase = 'fighting';
  d3.duel!.phase = 'fighting';
  assert.equal(isDuelWaiting(duelWorld), false);
  syncMareaBreathAudioFrame(duelWorld, target, 0.1, true);
  assert.ok(plays.length >= 2, 'sfxMareaBreath resumes once duel leaves waiting phase');
  assert.equal(cuts, 1, 'Mudo silence cut resumes once duel leaves waiting phase');
});

test('6) Pre-PR save resumes cleanly without rank/surrender fields; co-op v1.4 snapshot/protocol round-trip replicates rank and surrender', () => {
  assert.equal(NET_PROTOCOL_VERSION, '1.12');
  assert.equal(PROTOCOL_VERSION, NET_PROTOCOL_VERSION);

  // Save/resume: pre-PR save lacking mareaRank/mareaMorale/runtime.mareaMorale
  const solo = makeWorld('MAREA-SAVE', 4);
  beginStageExpedition(solo, 'act_1', 1);
  solo.enemies = [];
  solo.room.roomNumber = 4;
  const ranked = addFoe(solo, 'feinter', 500, 360, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'surrendered', hesitationTimer: 0 },
  });
  const session = createRunSessionState();
  const captured = captureRunSuspendSave(solo, session, 'room_entry', 1000);
  assert.ok(captured, 'solo run save should capture');

  // Post-PR save preserves rank and surrendered state
  const resumedPost = new World(new EventBus<GameEvents>(), 'MAREA-SAVE');
  applyRunSuspendSave(resumedPost, captured);
  assert.equal(resumedPost.enemies[0]?.mareaRank, 'orillero');
  assert.equal(isEnemySurrendered(resumedPost.enemies[0]!), true);

  // Simulate pre-PR save by stripping new fields
  const prePr = JSON.parse(JSON.stringify(captured)) as typeof captured;
  delete (prePr.world.enemies[0] as Partial<EnemyEntity>).mareaRank;
  delete (prePr.world.enemies[0] as Partial<EnemyEntity>).mareaMorale;
  delete (prePr.world.runtime as Partial<typeof prePr.world.runtime>).mareaMorale;

  const resumedPre = new World(new EventBus<GameEvents>(), 'MAREA-SAVE');
  applyRunSuspendSave(resumedPre, prePr);
  assert.equal(resumedPre.enemies[0]?.mareaRank, undefined);
  assert.equal(isEnemySurrendered(resumedPre.enemies[0]!), false);
  assert.equal(resumedPre.runtime.mareaMorale, null);

  // Codec direct round-trip
  const wire = encodeMareaRankWire({ rank: 'mudo', mudoSilence: true });
  assert.deepEqual(decodeMareaRankWire(wire), { marea: { rank: 'mudo', mudoSilence: true } });

  // Full co-op host -> wire -> guest round-trip
  const host = makeWorld('MAREA-COOP', 4);
  host.netRole = 'host';
  const hAcomp = addFoe(host, 'censor', 440, 320, { mareaRank: 'acompasador', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  const hOril = addFoe(host, 'feinter', 500, 320, { mareaRank: 'orillero', mareaMorale: { phase: 'surrendered', hesitationTimer: 0 } });
  const hMudo = addFoe(host, 'lancer', 560, 320, { mareaRank: 'mudo', mareaMorale: { phase: 'steady', hesitationTimer: 0, mudoSilenceTimer: 0.35 } });
  void ranked;

  const guest = new World(new EventBus<GameEvents>(), 'MAREA-COOP');
  guest.localSlot = 1;
  guest.netRole = 'client';
  guest.resetRun('MAREA-COOP', false);
  guest.enterClientMirror();

  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const mirror = new ClientMirrorState();
  const snap = buildNetSnapshot(host, { tick: 10, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  const decoded = decoder.decode(JSON.parse(JSON.stringify(encoder.encode(snap))));
  applyNetSnapshot(guest, decoded, mirror, 1000);

  const gAcomp = guest.enemies.find((e) => e.id === hAcomp.id);
  const gOril = guest.enemies.find((e) => e.id === hOril.id);
  const gMudo = guest.enemies.find((e) => e.id === hMudo.id);
  assert.equal(gAcomp?.mareaRank, 'acompasador');
  assert.equal(gOril?.mareaRank, 'orillero');
  assert.equal(isEnemySurrendered(gOril!), true);
  assert.equal(gMudo?.mareaRank, 'mudo');
  assert.ok((gMudo?.mareaMorale?.mudoSilenceTimer ?? 0) > 0);
  assert.equal(isMareaUnisonActive(guest), true);
});

test('7) Passive/autonomous systems and DoTs never kill a surrendered Orillero; direct player fire still kills and records marea.surrender.shot', () => {
  const world = makeWorld('MAREA-PASSIVE', 2);
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  const victim = addFoe(world, 'feinter', 420, 360, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
  });
  victim.hp = 20;
  victim.burnTimer = 4;
  victim.bleedTimer = 4;
  victim.poisonTimer = 4;

  // Surrendering clears active afflictions immediately
  updateMareaMoraleSystem(world, 0.5);
  assert.equal(isEnemySurrendered(victim), true);
  assert.equal(victim.burnTimer, 0);
  assert.equal(victim.bleedTimer, 0);
  assert.equal(victim.poisonTimer, 0);

  // Even if DoTs were somehow present, neither classSkillRuntime nor EnemyAISystem ticks them on surrendered foes
  victim.burnTimer = 3;
  victim.bleedTimer = 3;
  victim.poisonTimer = 3;
  const hpBefore = victim.hp;
  for (let i = 0; i < 20; i++) {
    updateClassSkillRuntime(world, 0.1);
    updateEnemyAISystem(world, idlePointer, 0.1);
  }
  assert.equal(victim.hp, hpBefore, 'DoTs must not damage surrendered Orillero');

  // Pet (hound adjacent + owl), Reyes, squad ally Teo, turret, orbital aegis, class orbital discs,
  // alchemist cloud, player fire zone, homing stinger, and chain lightning all ignore surrendered Orillero
  world.syncStagePet(2);
  assert.ok(world.pet);
  Object.assign(world.pet, { kind: 'hound', x: victim.x + 8, y: victim.y, actionCooldown: 0 });
  updatePetSystem(world, 0.05);
  assert.equal(victim.hp, hpBefore, 'Pet must ignore surrendered Orillero');
  world.pet = null;

  world.runtime.reyes = createReyesRunState(victim.x - 100, victim.y);
  world.runtime.reyes.shotTimer = 0;
  victim.hp = 60;
  updateReyesSystem(world, 0.05);
  assert.equal(victim.hp, 60, 'Reyes must ignore surrendered Orillero');
  world.runtime.reyes = null;

  const teo = createSquadAllyEntity('teo', victim.x - 40, victim.y);
  teo.actionCooldown = 0;
  world.runtime.squadAlly = {
    assignedAllyId: 'teo',
    activeAlly: teo,
    wound: createSquadAllyWound(),
    pendingCharges: [{ startX: victim.x, startY: victim.y, targetX: victim.x, targetY: victim.y, fuseRemaining: 0.01, fuseTotal: 0.7, radius: 80, damage: 40, stunSec: 0.5 }],
    decision: 'pending',
    decisionPromptPending: false,
    sacrificeDamageBonusPct: 0,
    preserveCooldownMult: 1,
  };
  updateSquadAllySystem(world, 0.05);
  assert.equal(world.runtime.squadAlly.pendingCharges.length, 0, 'pre-existing satchel detonated');
  assert.equal(victim.hp, 60, 'Teo must not target or blast surrendered Orillero');
  world.runtime.squadAlly = null;

  world.turrets.push({
    id: world.allocId(),
    weaponId: 'turret_pod',
    x: victim.x - 80,
    y: victim.y,
    aimAngle: 0,
    fireCooldown: 0,
    fireInterval: 0.4,
    life: 5,
    maxLife: 5,
    damage: 25,
    color: '#38bdf8',
    ownerSlot: world.player.slot,
  });
  updateExoticSummons(world, 0.05);
  let activeProj = 0;
  world.projectiles.forEachActive(() => { activeProj += 1; });
  assert.equal(activeProj, 0, 'Turret must not fire at surrendered Orillero');
  world.turrets = [];

  world.player.x = victim.x - 56;
  world.player.y = victim.y;
  world.player.relicOrbAngle = 0;
  ORBITAL_AEGIS_HOOKS.onTick?.({ world, player: world.player, dt: 0.01 }, 1);
  assert.equal(victim.hp, 60, 'Orbital Aegis must ignore surrendered Orillero');

  world.player.classOrbitalTimer = 4;
  world.classSkillZones.push({
    id: world.allocId(),
    kind: 'alchemist_cloud',
    x: victim.x,
    y: victim.y,
    radius: 80,
    timer: 3,
    maxTimer: 3,
    damage: 25,
    color: '#84cc16',
    secondaryColor: '#4d7c0f',
    ownerSlot: world.player.slot,
    flags: [],
    tickAccum: 0.39,
  });
  for (let i = 0; i < 10; i++) updateClassSkillRuntime(world, 0.05);
  assert.equal(victim.hp, 60, 'Class orbital discs and clouds must ignore surrendered Orillero');
  world.classSkillZones = [];
  world.player.classOrbitalTimer = 0;

  world.statusZones.push({
    id: world.allocId(),
    kind: 'fire',
    x: victim.x,
    y: victim.y,
    radius: 80,
    life: 3,
    maxLife: 3,
    dps: 60,
    tickAccum: 0.34,
    ownerSlot: world.player.slot,
  });
  updateCollisionSystem(world, 0.05);
  assert.equal(victim.hp, 60, 'Player fire zone must ignore surrendered Orillero');
  world.statusZones = [];

  // Chain lightning from another active enemy does not arc to surrendered Orillero
  const hostile = addFoe(world, 'feinter', victim.x + 80, victim.y, { mareaRank: 'anudado' });
  const chainProj = world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: hostile.x,
    y: hostile.y,
    vx: 600,
    vy: 0,
    radius: 4,
    damage: 30,
    manaRefund: 0,
    maxLife: 1,
    pierceLeft: 0,
    chainLeft: 2,
    color: '#c084fc',
  });
  applyChainLightning(world, hostile, chainProj);
  world.projectiles.release(chainProj);
  assert.equal(victim.hp, 60, 'Chain lightning must ignore surrendered Orillero');
  assert.equal(hasStoryFact(getNarrativeMemory(), 'marea.surrender.shot'), false);

  // Direct intentional player fire still hits, kills, and records marea.surrender.shot
  victim.hp = 10;
  world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: victim.x - 16,
    y: victim.y,
    vx: 900,
    vy: 0,
    radius: 6,
    damage: 40,
    manaRefund: 0,
    maxLife: 1,
    pierceLeft: 0,
    color: '#ffffff',
  });
  updateCollisionSystem(world, 0.05);
  assert.equal(victim.dying, true, 'Direct player shot kills surrendered Orillero');
  assert.equal(hasStoryFact(getNarrativeMemory(), 'marea.surrender.shot'), true);
});

test('8) Mudo punish windup aborts cleanly if victim disappears; Mudo punish kill grants zero player rewards/procs and leaves no ghost', () => {
  // Part A: losing victim mid-windup resets attack commit cleanly
  const wAbort = makeWorld('MAREA-MUDO-ABORT', 2);
  const mudoA = addFoe(wAbort, 'lancer', 500, 360, {
    mareaRank: 'mudo',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
  });
  const victimA = addFoe(wAbort, 'feinter', 540, 360, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'surrendered', hesitationTimer: 0 },
  });
  mudoA.attackCooldown = 0;
  updateEnemyAISystem(wAbort, idlePointer, 0.05);
  assert.equal(mudoA.attackState, 'windup');
  assert.equal(mudoA.mareaMorale?.punishTargetId, victimA.id);

  // Victim dies before Mudo finishes windup -> commit state and punishTargetId clear cleanly
  victimA.dying = true;
  victimA.hp = 0;
  wAbort.enemies = [mudoA];
  updateEnemyAISystem(wAbort, idlePointer, 0.05);
  assert.equal(mudoA.attackState, 'idle');
  assert.equal(mudoA.attackTimer, 0);
  assert.equal(mudoA.mareaMorale?.punishTargetId, undefined);
  assert.equal(mudoA.hasAttackToken, false);
  assert.equal(wAbort.activeAttackTokens, 0);

  // Part B: Mudo punish kill grants zero player score/pickups/mastery/bloodSiphon/volatileKills/enemyKilled,
  // never records marea.surrender.shot, and leaves no ghost entity blocking room clear
  const wKill = makeWorld('MAREA-MUDO-KILL', 2);
  wKill.score = 0;
  wKill.pickups = [];
  wKill.player.synergies.volatileKills = true;
  wKill.player.synergies.bloodSiphon = true;
  wKill.player.synergies.killCounter = 0;
  let enemyKilledEvents = 0;
  wKill.bus.on('enemyKilled', () => { enemyKilledEvents += 1; });

  const mudoB = addFoe(wKill, 'lancer', 500, 360, {
    mareaRank: 'mudo',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
  });
  const victimB = addFoe(wKill, 'feinter', 530, 360, {
    mareaRank: 'orillero',
    mareaMorale: { phase: 'surrendered', hesitationTimer: 0 },
  });
  const bystander = addFoe(wKill, 'aegis_lancer', 560, 360, {
    mareaRank: 'anudado',
    mareaMorale: { phase: 'steady', hesitationTimer: 0 },
  });
  const bystanderHp = bystander.hp;
  victimB.hp = 10;
  mudoB.attackCooldown = 0;

  for (let i = 0; i < 30 && !victimB.dying; i++) {
    updateEnemyAISystem(wKill, idlePointer, 0.04);
  }
  assert.equal(victimB.dying, true, 'Mudo killed surrendered victim');
  assert.equal(wKill.score, 0, 'Mudo punish kill awards zero score');
  assert.equal(wKill.pickups.length, 0, 'Mudo punish kill spawns zero loot/ammo/gold');
  assert.equal(wKill.player.synergies.killCounter, 0, 'Mudo punish kill triggers zero bloodSiphon');
  assert.equal(bystander.hp, bystanderHp, 'Mudo punish kill triggers zero volatileKills blast');
  assert.equal(enemyKilledEvents, 0, 'Mudo punish kill emits no player enemyKilled event');
  assert.equal(hasStoryFact(getNarrativeMemory(), 'marea.surrender.shot'), false);

  // Victim dissolves cleanly without leaving a ghost blocking room clear
  wKill.enemies = wKill.enemies.filter((e) => e.id === victimB.id);
  for (let i = 0; i < 30; i++) updateEnemyAISystem(wKill, idlePointer, 0.05);
  assert.equal(wKill.enemies.length, 0, 'killed victim is spliced out after dissolve');
  assert.equal(wKill.livingEnemyCount(), 0);
  assert.equal(isRoomPacified(wKill), true);
});
