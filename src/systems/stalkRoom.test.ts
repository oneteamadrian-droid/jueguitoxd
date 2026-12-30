import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { AESTHETIC_THEMES } from '../core/config';
import type { StageGraph } from '../core/expedition/stageGraphGenerator';
import { generateFreshStageNodeLayout } from '../core/expedition/stageRoomBuilder';
import { beginStageExpedition, enterStageNode, saveCurrentStageRoomState } from '../core/expedition/stageRoomPersistence';
import { syncStalkAudioFrame, type StalkAudioTarget } from '../core/narrative/stalkCues';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { EnemyArchetype, EnemyEntity, GameEvents } from '../core/types';
import { World } from '../core/World';
import { createRunSessionState } from '../core/world/runStateStore';
import { finalizeEnemyDeath } from '../core/world/worldEnemyDeath';
import { buildHudSnapshot } from '../core/world/worldHudSnapshot';
import { BIOME_PALETTES } from '../data/biomes';
import type { ExpeditionStageIndex } from '../data/expeditionStages';
import { areRoomLampsOut, createLampPanel, type RoomLightKind } from '../data/roomLight';
import { createLurkState, isHiddenInDark, STALK_RULES, type LurkState } from '../data/stalkRoom';
import { Camera } from '../engine/Camera';
import { EventBus } from '../engine/EventBus';
import type { PointerState } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { buildRoomYSortQueue } from '../renderer/depth/ySortedWorldLayer';
import { clearActorQueue } from '../renderer/atlas/actorFrameQueue';
import { clearRoomEmissiveBakeCache, renderEmissiveBufferFrame } from '../renderer/hybrid/emissiveBufferPass';
import { drawEnemyClassStatuses } from '../renderer/layers/classSkillsLayer';
import { collectRoomLightSources } from '../renderer/layers/lightingLayer';
import { computeOffscreenIndicators } from '../renderer/layers/offscreenIndicatorsLayer';
import { resolveRoomLightingMood } from '../renderer/layers/roomAtmosphere';
import { applyChainLightning } from './collisionImpactHelper';
import { updateCollisionSystem } from './CollisionSystem';
import { updateEnemyAISystem } from './EnemyAISystem';
import { updatePetSystem } from './PetSystem';
import { updateProgressionSystem } from './ProgressionSystem';
import { createSquadAllyEntity, updateSquadAllySystem } from './squadAllySystem';
import { createSquadAllyWound } from './squadAllyTypes';
import { isInHeroLight, updateStalkSystem } from './stalkRoom';
import { isStalkHunt, isStalkRoom } from './stalkState';
import { updateExoticSummons } from './weapons/weaponExoticMechanics';

beforeEach(() => resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1)));
afterEach(() => resetWorldSaveV2CacheForTest(null));

const DT = 1 / 60;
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

function addFoe(world: World, archetype: EnemyArchetype, x: number, y: number, patch: Partial<EnemyEntity> = {}): EnemyEntity {
  const e = createEnemy(world.allocId(), archetype, { x, y }, 1, new SeededRng(`${world.seed}:foe:${x}:${y}`), {
    noHpBloat: true,
  });
  Object.assign(e, patch);
  world.enemies.push(e);
  return e;
}

/** An open dark room of 1600 x 1200 with the hero in the middle, looking right, and nobody else in it. */
function makeDarkWorld(seed: string): World {
  const world = makeWorld(seed);
  world.room.lightKind = 'oscura';
  delete world.room.lampPanel;
  world.room.width = 1600;
  world.room.height = 1200;
  world.room.mutator = 'none';
  world.hazards = [];
  world.biomeTraps = [];
  world.runtime.tacticalProps.props = [];
  world.pet = null;
  world.runtime.squadAlly = null;
  world.player.x = 800;
  world.player.y = 600;
  world.player.aimAngle = 0;
  world.player.hp = world.player.maxHp = 50;
  world.roomElapsedTime = 1;
  return world;
}

function addStalker(world: World, x: number, y: number, side: 1 | -1 = 1): EnemyEntity & { lurk: LurkState } {
  const e = addFoe(world, 'phase_stalker', x, y, { mareaRank: 'mudo', mareaMorale: { phase: 'steady', hesitationTimer: 0 } });
  return Object.assign(e, { lurk: createLurkState(e.hp, side) });
}

function tick(world: World, dt = DT): void {
  world.roomElapsedTime += dt;
  updateEnemyAISystem(world, idlePointer, dt);
}

const isAttacking = (e: EnemyEntity): boolean => e.attackState !== 'idle' || (e.verbState?.phasedTimer ?? 0) > 0;
const markedIds = (graph: StageGraph): string[] => graph.nodeOrder.filter((id) => graph.nodes[id].encounterKind === 'acecho');

function expedition(seed: string, stage: ExpeditionStageIndex, setup?: (w: World) => void, actId = 'act_1_bastion'): { world: World; graph: StageGraph } {
  const world = makeWorld(seed);
  setup?.(world);
  return { world, graph: beginStageExpedition(world, actId as StageGraph['actId'], stage) };
}

test('1) Stages 2 and 4 of Act 1 book exactly one dark room, always the same one, and nobody else does', () => {
  for (let s = 0; s < 20; s++) {
    const seed = `STALK-SEED-${s}`;
    for (const stage of [1, 2, 3, 4, 5] as const) {
      const { world, graph } = expedition(seed, stage);
      const marked = markedIds(graph);
      if (stage !== 2 && stage !== 4) {
        assert.deepEqual(marked, [], `stage ${stage} has no dark room`);
        continue;
      }
      assert.equal(marked.length, 1, `${seed} stage ${stage}`);
      const node = graph.nodes[marked[0]];
      assert.equal(node.kind, 'combat');
      assert.equal(node.isStageExit, false);
      assert.notEqual(node.id, graph.startNodeId);
      assert.equal(node.mutator, 'none');
      assert.ok(node.doorReward, 'the door keeps its reward');
      assert.deepEqual(markedIds(expedition(seed, stage).graph), marked, 'same seed, same room');

      for (const id of graph.nodeOrder) {
        const layout = generateFreshStageNodeLayout(world, graph, graph.nodes[id], 'south');
        assert.equal(layout.lightKind === 'oscura', id === marked[0]);
        if (id === marked[0]) assert.equal(layout.lampPanel, undefined);
      }
    }
    assert.deepEqual(markedIds(expedition(seed, 2, undefined, 'act_2_crucible').graph), []);
    assert.deepEqual(markedIds(expedition(seed, 2, (w) => { w.netRole = 'client'; }).graph), []);
    assert.deepEqual(markedIds(expedition(seed, 2, (w) => { w.runtime.activeIncursionProfile = 'tide_pit'; }).graph), []);
  }
});

test('2) The booked room holds one stalker in stage 2 and two in stage 4, and one radio cue', () => {
  for (const [stage, count, mult] of [[2, 1, 2.4], [4, 2, 1.6]] as const) {
    const { world, graph } = expedition('STALK-SPAWN', stage);
    const cues: string[] = [];
    world.bus.on('act1RoomCue', ({ cue }) => { if (cue === 'act1_stalk_entry') cues.push(cue); });
    const [id] = markedIds(graph);
    enterStageNode(world, id, 'south');

    assert.equal(world.enemies.length, count);
    assert.equal(world.encounter.totalWaves, 1);
    assert.deepEqual(cues, ['act1_stalk_entry']);
    assert.equal(isStalkHunt(world), true);
    const plain = createEnemy(1, 'phase_stalker', { x: 0, y: 0 }, stage, new SeededRng('plain'), {
      noHpBloat: true,
      playerCount: 1,
      actOrder: graph.actOrder,
      stageIndex: stage,
      roomStepFromEntry: graph.nodes[id].distanceFromStart,
    });
    for (const e of world.enemies) {
      assert.equal(e.archetype, 'phase_stalker');
      assert.equal(e.mareaRank, 'mudo');
      assert.equal(e.isElite, false);
      assert.equal(e.maxHp, Math.round(plain.maxHp * mult));
      assert.equal(e.hp, e.maxHp);
      assert.equal(e.lurk?.phase, 'prowl');
    }
    assert.deepEqual(world.enemies.map((e) => e.lurk?.side), count === 1 ? [1] : [1, -1]);

    // Leaving it uncleared and coming back fills it again, whole
    world.enemies[0].hp = 1;
    saveCurrentStageRoomState(world);
    enterStageNode(world, graph.startNodeId, 'south');
    enterStageNode(world, id, 'south');
    assert.equal(world.room.lightKind, 'oscura');
    assert.equal(world.enemies.length, count);
    assert.ok(world.enemies.every((e) => e.hp === e.maxHp && e.lurk));
  }
});

test('3) He waits 7 s, falls silent for 1.1 s, attacks with the Cazador combo and goes back to prowling', () => {
  const world = makeDarkWorld('STALK-PHASES');
  const e = addStalker(world, 470, 600);
  let t = 0;
  let hushAt = 0;
  let strikeAt = 0;
  while (t < 9 && strikeAt === 0) {
    tick(world);
    t += DT;
    if (hushAt === 0 && e.lurk.phase === 'hush') hushAt = t;
    if (e.lurk.phase === 'strike') strikeAt = t;
    else assert.equal(isAttacking(e), false, `no attack at ${t.toFixed(2)} s`);
  }
  assert.ok(Math.abs(hushAt - 7) < 0.05, `silence starts at 7 s, not ${hushAt}`);
  assert.ok(Math.abs(strikeAt - hushAt - 1.1) < 0.05, 'the silence lasts 1.1 s');
  assert.ok((e.verbState?.phasedTimer ?? 0) > 0, 'the phase-out starts with the strike');

  const variants: string[] = [];
  world.bus.on('enemyAttack', ({ variant }) => { if (variant) variants.push(variant); });
  for (let i = 0; i < 60 * 6 && e.lurk.phase === 'strike'; i++) tick(world);
  assert.equal(e.lurk.phase, 'prowl');
  assert.deepEqual(variants, ['slash_t1', 'slash_t2']);
  assert.equal(e.lurk.strikes, 1);
  assert.equal(e.lurk.side, -1);
  assert.ok(e.lurk.timer >= 4.5 && e.lurk.timer <= 7);
  assert.equal(e.hasAttackToken, false);
  assert.equal(world.activeAttackTokens, 0);
});

test('3b) Two stalkers take turns, a wounded one waits less, and a dead hero freezes the wait', () => {
  const world = makeDarkWorld('STALK-PAIR');
  const a = addStalker(world, 470, 600, 1);
  const b = addStalker(world, 480, 700, -1);
  for (let i = 0; i < 60 * 40; i++) {
    world.player.hp = 50;
    tick(world);
    const committed = [a, b].filter((e) => e.lurk.phase !== 'prowl').length;
    assert.ok(committed <= 1, 'never both in hush or strike');
  }
  assert.ok(a.lurk.strikes >= 1 && b.lurk.strikes >= 1, 'both get to attack');

  const wounded = makeDarkWorld('STALK-WOUNDED');
  const w = addStalker(wounded, 470, 600);
  w.hp = Math.floor(w.maxHp * 0.5);
  for (let i = 0; i < 60 * 14 && w.lurk.strikes === 0; i++) tick(wounded);
  assert.equal(w.lurk.strikes, 1);
  assert.ok(w.lurk.timer >= 2.5 && w.lurk.timer <= 4);

  const lost = makeDarkWorld('STALK-LOST');
  const l = addStalker(lost, 470, 600);
  lost.player.hp = 0;
  for (let i = 0; i < 60; i++) updateStalkSystem(lost, DT);
  assert.equal(l.lurk.timer, STALK_RULES.firstWaitSec);
});

test('4) He keeps his distance from a hero who stands still, and listening is not punished', () => {
  const world = makeDarkWorld('STALK-RING');
  const e = addStalker(world, 1130, 600);
  for (let i = 0; i < 6 * 60; i++) {
    const before = world.player.pressureLevel;
    tick(world);
    assert.ok(Math.hypot(e.x - world.player.x, e.y - world.player.y) >= 200);
    assert.ok(world.player.pressureLevel <= before, 'the pressure of standing still never rises');
  }
  assert.ok(world.roomElapsedTime > 6, 'the clock of the room did advance');
  assert.equal(world.player.pressureLevel, 0);
  assert.equal(world.player.shieldRegenBlockedTimer, 0);
  assert.equal(world.mortarTelegraphs.length, 0);
  assert.ok(e.x < world.player.x, 'from the front he has walked round to the back');

  // Once the room is empty the usual rule is back
  world.enemies = [];
  for (let i = 0; i < 2 * 60; i++) tick(world);
  assert.ok(world.player.pressureLevel > 0);
});

test('5) He is seen in the cone, close, hit or attacking, and is lost 0.45 s after', () => {
  const settle = (world: World, sec: number): void => {
    for (let i = 0; i < Math.round(sec * 60); i++) updateStalkSystem(world, DT);
  };
  const world = makeDarkWorld('STALK-SEEN');
  const e = addStalker(world, 470, 600);
  settle(world, 0.5);
  assert.equal(isHiddenInDark(e), true, 'behind at 330 px');

  const reasons: ReadonlyArray<readonly [string, () => void, () => void]> = [
    ['cone at 280 px', () => { e.x = 1080; }, () => { e.x = 470; }],
    ['140 px behind', () => { e.x = 660; }, () => { e.x = 470; }],
    ['burning', () => { e.burnTimer = 1; }, () => { e.burnTimer = 0; }],
    ['strike', () => { e.lurk.phase = 'strike'; }, () => { e.lurk.phase = 'prowl'; e.lurk.timer = 7; }],
  ];
  for (const [name, start, end] of reasons) {
    start();
    settle(world, 0.1);
    assert.equal(e.lurk.shown, 1, name);
    end();
    settle(world, 0.4);
    assert.equal(isHiddenInDark(e), false, `${name}: still fading`);
    settle(world, 0.1);
    assert.equal(isHiddenInDark(e), true, `${name}: gone`);
  }

  e.hp -= 5;
  settle(world, 0.1);
  assert.equal(e.lurk.shown, 1, 'a hit shows him');
  settle(world, 1);
  assert.equal(e.lurk.shown, 1, 'for 1.2 s');
  settle(world, 0.65);
  assert.equal(isHiddenInDark(e), true);

  assert.equal(isInHeroLight(world, { x: 1120, y: 600 }), false, 'the light reaches 300 px');
  assert.equal(isInHeroLight(world, { x: 960, y: 760 }), false, 'outside the cone');
});

test('6) Hidden he is in no queue, arrow, minimap or status layer, and nobody helps by aiming at him', () => {
  const world = makeDarkWorld('STALK-HIDE');
  const e = addStalker(world, 740, 600);
  e.fractureTimer = 3;
  const camera = new Camera();
  camera.x = 1300;
  camera.y = 1000;
  let marks = 0;
  const pen = new Proxy({} as CanvasRenderingContext2D, {
    get: (_, key) => (key === 'stroke' ? () => { marks += 1; } : () => undefined),
    set: () => true,
  });
  const seenBy = (): Record<string, boolean> => {
    marks = 0;
    drawEnemyClassStatuses(pen, world, 1, 0);
    return {
      queue: buildRoomYSortQueue(world, BIOME_PALETTES[0], AESTHETIC_THEMES.plano, 1, 0).queue.some((q) => q.stableId === 80000 + e.id),
      arrow: computeOffscreenIndicators(world, camera, 800, 600).some((i) => i.kind === 'enemy'),
      minimap: buildHudSnapshot(world, 'playing', false, 0).minimap.enemies.length > 0,
      status: marks > 0,
    };
  };
  const helpersAttack = (): Record<string, boolean> => {
    const teo = createSquadAllyEntity('teo', 800, 650);
    teo.actionCooldown = 0;
    world.runtime.squadAlly = {
      assignedAllyId: 'teo',
      activeAlly: teo,
      wound: createSquadAllyWound(),
      pendingCharges: [],
      decision: 'pending',
      decisionPromptPending: false,
      sacrificeDamageBonusPct: 0,
      preserveCooldownMult: 1,
    };
    world.syncStagePet(2);
    assert.ok(world.pet);
    Object.assign(world.pet, { kind: 'hound', x: e.x + 10, y: e.y, actionCooldown: 0 });
    const hp = e.hp;
    updateSquadAllySystem(world, DT);
    updatePetSystem(world, DT);
    const out = { ally: world.runtime.squadAlly.pendingCharges.length > 0, pet: e.hp < hp };
    world.runtime.squadAlly = null;
    world.pet = null;
    return out;
  };

  e.lurk.shown = 0;
  assert.deepEqual(seenBy(), { queue: false, arrow: false, minimap: false, status: false });
  assert.deepEqual(helpersAttack(), { ally: false, pet: false });
  e.lurk.shown = 1;
  assert.deepEqual(seenBy(), { queue: true, arrow: true, minimap: true, status: true });
  assert.deepEqual(helpersAttack(), { ally: true, pet: true });
});

/** A context that writes down where circles and images are drawn. */
function recordingContext(): { ctx: CanvasRenderingContext2D; arcs: Array<{ x: number; y: number }>; images: unknown[] } {
  const arcs: Array<{ x: number; y: number }> = [];
  const images: unknown[] = [];
  const gradient = { addColorStop: () => undefined };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (target, key) => {
      if (key === 'arc') return (x: number, y: number) => { arcs.push({ x, y }); };
      if (key === 'drawImage') return (image: unknown) => { images.push(image); };
      if (key === 'createImageData') return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (key in target) return target[key];
      return () => gradient;
    },
    set: (target, key, value) => { target[key] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, arcs, images };
}

function paintEmission(world: World): ReturnType<typeof recordingContext> {
  const rec = recordingContext();
  renderEmissiveBufferFrame(
    { ctx: rec.ctx, width: 280, height: 210 },
    {
      world,
      camera: new Camera(),
      cameraView: null,
      viewportWidth: 800,
      viewportHeight: 600,
      enemyVisualState: { telegraphs: [], directionalShields: [], channels: [], tethers: [], eliteAffixes: [] },
      alpha: 1,
      timeSec: 0,
      isHub: false,
      quality: 'off',
    },
  );
  return rec;
}

test('7) No glowing eyes for a hidden stalker, and no amber strips with the lamps out', () => {
  const world = makeDarkWorld('STALK-EMISSION');
  const e = addStalker(world, 470, 600);
  clearActorQueue();
  const eyes = (): number => paintEmission(world).arcs.filter((a) => Math.hypot(a.x - e.x, a.y - e.y) < 70).length;
  e.lurk.shown = 0;
  assert.equal(eyes(), 0);
  e.lurk.shown = 1;
  assert.equal(eyes(), 1);

  const holder = globalThis as { document?: unknown };
  const had = 'document' in globalThis;
  const original = holder.document;
  const baked: unknown[] = [];
  holder.document = {
    createElement: () => {
      const canvas = { width: 0, height: 0, getContext: () => recordingContext().ctx };
      baked.push(canvas);
      return canvas;
    },
  };
  try {
    clearRoomEmissiveBakeCache();
    const drawsRoom = (kind: RoomLightKind): boolean => {
      world.room.lightKind = kind;
      return paintEmission(world).images.some((image) => baked.includes(image));
    };
    assert.equal(drawsRoom('clara'), true);
    assert.equal(drawsRoom('oscura'), false);
    world.room.lampPanel = { ...createLampPanel(600, 200), state: 'off' };
    assert.equal(drawsRoom('cambia'), false);
    world.room.lampPanel.state = 'relit';
    assert.equal(drawsRoom('cambia'), true);
  } finally {
    if (had) holder.document = original;
    else delete holder.document;
    clearRoomEmissiveBakeCache();
  }
});

test('8) Steps and breath while he prowls, one cut and then silence, faster when wounded', () => {
  const log: string[] = [];
  const audio: StalkAudioTarget = {
    playMareaBreath: (_x, note, voice, mode, isMudo) => {
      assert.equal(mode, 'unison');
      assert.equal(isMudo, true);
      log.push(`breath${note}:${voice}`);
    },
    cutMudoBreath: () => log.push('cut'),
    playStalkStep: (x) => log.push(`step@${x}`),
  };
  const world = makeDarkWorld('STALK-AUDIO');
  const e = addStalker(world, 470, 600);
  const hear = (sec: number, playing = true): string[] => {
    log.length = 0;
    for (let i = 0; i < Math.round(sec * 100); i++) syncStalkAudioFrame(world, audio, 0.01, playing);
    return [...log];
  };
  const count = (heard: string[], what: string): number => heard.filter((h) => h.startsWith(what)).length;

  assert.deepEqual(hear(0.5), ['breath0:0']);
  assert.deepEqual(hear(3, false), [], 'a pause is silent');
  assert.deepEqual(hear(0.5), ['breath1:0'], 'and keeps the rhythm');
  assert.equal(count(hear(5.2), 'breath'), 4, 'two cycles of 2.6 s');

  e.vx = 60;
  const walking = hear(2.15);
  assert.equal(count(walking, 'step@470'), 5);
  e.vx = 10;
  assert.equal(count(hear(1), 'step'), 0);

  const other = addStalker(world, 480, 700, -1);
  other.vx = 60;
  assert.ok(count(hear(3), 'breath0:1') >= 1, 'each one has its own breath');
  e.lurk.phase = 'hush';
  assert.deepEqual(hear(1.1), ['cut'], 'not even the other one makes a sound');
  e.lurk.phase = 'strike';
  assert.ok(hear(3).every((h) => h !== 'breath0:0' && h !== 'breath1:0'));
  other.dying = true;
  e.lurk.phase = 'prowl';
  assert.equal(hear(0.02)[0], 'breath0:0', 'after the attack the breath starts again');

  e.hp = e.maxHp * 0.5;
  hear(3);
  assert.equal(count(hear(4.5), 'breath'), 6, 'three cycles of 1.5 s');

  world.enemies = [];
  assert.deepEqual(hear(3), [], 'nothing in a cleared room');
});

test('9) The dark room has no lamps at all, and the other rooms are lit as before', () => {
  const world = makeDarkWorld('STALK-LIGHT');
  const palette = BIOME_PALETTES[0];
  const braziers = (): number => collectRoomLightSources(world, palette, 1.5).filter((l) => l.kind === 'brazier').length;
  assert.equal(areRoomLampsOut(world.room), true);
  assert.equal(resolveRoomLightingMood(world.room), 'dramatic');
  assert.equal(braziers(), 0);
  for (const [kind, mood] of [['clara', 'bright_atrium'], ['penumbra', 'balanced']] as const) {
    world.room.lightKind = kind;
    assert.equal(areRoomLampsOut(world.room), false);
    assert.equal(resolveRoomLightingMood(world.room), mood);
    assert.ok(braziers() >= 4);
  }
});

test('10) A run saved in the dark room resumes with a full wait, whatever the save says', () => {
  const { world, graph } = expedition('STALK-SAVE', 2);
  enterStageNode(world, markedIds(graph)[0], 'south');
  const lurk = world.enemies[0].lurk;
  assert.ok(lurk);
  Object.assign(lurk, { phase: 'strike', strikes: 3, side: -1, shown: 1, timer: 0.2 });
  const captured = captureRunSuspendSave(world, createRunSessionState(), 'room_entry', 1000);
  assert.ok(captured);
  type Save = typeof captured;
  const resume = (edit: (save: Save) => void): World => {
    const save = JSON.parse(JSON.stringify(captured)) as Save;
    edit(save);
    const resumed = new World(new EventBus<GameEvents>(), 'STALK-SAVE');
    applyRunSuspendSave(resumed, save);
    return resumed;
  };
  const setLurk = (save: Save, value: unknown): void => { (save.world.enemies[0] as unknown as Record<string, unknown>).lurk = value; };

  const same = resume(() => undefined);
  const hp = same.enemies[0].hp;
  assert.equal(isStalkHunt(same), true);
  assert.deepEqual(same.enemies[0].lurk, { ...createLurkState(hp, -1), strikes: 3 });

  for (const broken of ['roto', null, { phase: 'x', timer: Number.NaN, strikes: Number.NaN, side: 5 }]) {
    assert.deepEqual(resume((s) => setLurk(s, broken)).enemies[0].lurk, createLurkState(hp, 1));
  }
  assert.equal(resume((s) => { s.world.room.lightKind = 'clara'; }).enemies[0].lurk, undefined);

  const old = resume((s) => {
    delete s.world.room.lightKind;
    delete (s.world.enemies[0] as Partial<EnemyEntity>).lurk;
    for (const n of Object.values(s.world.runtime.stageGraph?.nodes ?? {})) delete n.encounterKind;
  });
  assert.equal(old.enemies.length, 1);
  assert.equal('lurk' in old.enemies[0], false);
  assert.equal(isStalkRoom(old), false);
});

test('11) The hunt ends with the last stalker, the way out opens and the room stays dark', () => {
  const { world, graph } = expedition('STALK-CLEAR', 4);
  const [id] = markedIds(graph);
  enterStageNode(world, id, 'south');
  world.player.hp = world.player.maxHp;
  assert.equal(isStalkHunt(world), true);
  finalizeEnemyDeath(world, world.enemies[0], 999, 1, 0);
  assert.equal(isStalkHunt(world), true, 'one is left');
  assert.equal(world.room.exitGate.unlocked, false);
  finalizeEnemyDeath(world, world.enemies[1], 999, 1, 0);
  world.runtime.risingCorpses = [];
  assert.equal(isStalkHunt(world), false);
  for (let i = 0; i < 120 && !world.room.exitGate.unlocked; i++) {
    tick(world);
    updateProgressionSystem(world, DT);
  }
  assert.equal(world.room.exitGate.unlocked, true);
  assert.equal(areRoomLampsOut(world.room), true);

  // A co-op client never keeps local hidden lurk simulation state
  const coop = makeDarkWorld('STALK-COOP');
  const e: EnemyEntity = addStalker(coop, 470, 600);
  coop.netRole = 'client';
  updateStalkSystem(coop, DT);
  assert.equal(e.lurk, undefined);
});

test('12) Homing stingers, chain lightning, and turrets ignore hidden stalkers until revealed', () => {
  const world = makeDarkWorld('STALK-PASSIVE');
  const stalker = addStalker(world, 600, 600);
  stalker.lurk.shown = 0;
  assert.equal(isHiddenInDark(stalker), true);

  // Stinger homing must not steer toward a hidden stalker
  const needle = world.spawnProjectile({
    owner: 'player',
    kind: 'stinger',
    x: 460,
    y: 520,
    vx: 800,
    vy: 0,
    radius: 4,
    damage: 20,
    manaRefund: 0,
    maxLife: 1,
    pierceLeft: 0,
    color: '#f43f5e',
  });
  updateCollisionSystem(world, 0.05);
  assert.equal(needle.vy, 0, 'stinger must not home toward hidden stalker');
  world.projectiles.release(needle);

  // Chain lightning from a visible enemy must not jump to a hidden stalker
  const visible = addFoe(world, 'feinter', 680, 600);
  const hpBefore = stalker.hp;
  const chainProj = world.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: visible.x,
    y: visible.y,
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
  applyChainLightning(world, visible, chainProj);
  assert.equal(stalker.hp, hpBefore, 'chain lightning must not jump to hidden stalker');

  // Turret must not fire when only a hidden stalker is in range
  world.enemies = [stalker];
  world.turrets.push({
    id: world.allocId(),
    weaponId: 'turret_pod',
    x: 680,
    y: 600,
    aimAngle: 0,
    fireCooldown: 0,
    fireInterval: 0.5,
    life: 5,
    maxLife: 5,
    damage: 25,
    color: '#38bdf8',
    ownerSlot: world.player.slot,
  });
  updateExoticSummons(world, 0.05);
  let shots = 0;
  world.projectiles.forEachActive((p) => { if (p.id !== chainProj.id) shots += 1; });
  assert.equal(shots, 0, 'turret must not fire at hidden stalker');

  // Once revealed, turret acquires and fires, and chain lightning jumps
  stalker.lurk.shown = 1;
  assert.equal(isHiddenInDark(stalker), false);
  updateExoticSummons(world, 0.05);
  shots = 0;
  world.projectiles.forEachActive((p) => { if (p.id !== chainProj.id) shots += 1; });
  assert.ok(shots > 0, 'turret fires once stalker is revealed');

  world.enemies = [visible, stalker];
  applyChainLightning(world, visible, chainProj);
  world.projectiles.release(chainProj);
  assert.ok(stalker.hp < hpBefore, 'chain lightning hits once stalker is revealed');
});
