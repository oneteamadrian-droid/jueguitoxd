import assert from 'node:assert/strict';
import test, { afterEach, beforeEach } from 'node:test';
import { TRUCE_SCORE as SCORE } from '../../data/truceScore';
import { EventBus } from '../../engine/EventBus';
import { InputManager } from '../../engine/InputManager';
import { updateCollisionSystem } from '../../systems/CollisionSystem';
import { updateEnemyAISystem } from '../../systems/EnemyAISystem';
import { updateProgressionSystem } from '../../systems/ProgressionSystem';
import { isSceneSilent } from '../../systems/reyesState';
import { isTruceHeld, type TruceRunState } from '../../systems/truceState';
import type { GameController } from '../GameController';
import { syncAdaptiveAudioScene, syncSoundtrack } from '../controller/controllerAtmosphereBridge';
import { beginStageExpedition, enterStageNode } from '../expedition/stageRoomPersistence';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../types';
import { World } from '../World';
import { recordStoryFact } from './storyFacts';
import { isTruceScored, listTruceBreathers, syncTruceAudioFrame, type TruceAudioTarget } from './truceCues';

const DT = 1 / 60;
const BREATH_SEC = SCORE.stepSec * SCORE.stepsPerBreath;
const pointer = new InputManager().pointer;

function freshSave(withReyes = false): void {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  if (!withReyes) recordStoryFact({ netRole: 'solo' }, 'act1.reyes.fallen');
}

beforeEach(() => freshSave());
afterEach(() => resetWorldSaveV2CacheForTest(null));

interface Sound {
  readonly kind: 'breath' | 'drum' | 'theme';
  /** Seconds of real time since Teru stood up. */
  readonly at: number;
  readonly phase: string;
  readonly silent: boolean;
  /** Note and voice of a breath, the stroke of a drum, or Hz, seconds and volume of the theme. */
  readonly what: readonly (number | string)[];
}

interface Stage {
  readonly world: World;
  readonly log: Sound[];
  readonly audio: TruceAudioTarget;
  now: number;
}

const truce = ({ world }: Stage): TruceRunState => world.runtime.truce!;
const soldiers = ({ world }: Stage): EnemyEntity[] => world.enemies.filter((e) => !e.dying && e.faction === 'marea');
const hurt = ({ world }: Stage, e: EnemyEntity): unknown => world.damageEnemy(e, 9999, 0, 0, false);
const of = (s: Stage, kind: Sound['kind']): Sound[] => s.log.filter((l) => l.kind === kind);
const near = (a: number, b: number, why?: string): void => assert.ok(Math.abs(a - b) < DT * 1.5, `${why ?? ''} ${a} is not ${b}`);

function simulate({ world }: Stage): void {
  world.player.invulnTimer = 1;
  updateEnemyAISystem(world, pointer, DT);
  updateCollisionSystem(world, DT);
  updateProgressionSystem(world, DT);
}

function frame(s: Stage, isPlaying = true, dt = DT): void {
  if (isPlaying) simulate(s);
  s.now += dt;
  syncTruceAudioFrame(s.world, s.audio, dt, isPlaying);
}

function runUntil(s: Stage, done: () => boolean, each: () => void = () => undefined, limitSec = 90): void {
  for (let i = 0; i < limitSec / DT; i++) {
    if (done()) return;
    each();
    frame(s);
  }
  assert.fail(`never happened; phase ${truce(s).phase}, clock ${truce(s).clock}`);
}

const runFor = (s: Stage, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds / DT); i++) frame(s);
};

/** The tick on which Teru stands up. */
function toBirth(seed: string): Stage {
  const world = new World(new EventBus<GameEvents>(), seed);
  world.resetRun(seed, false, 1);
  beginStageExpedition(world, 'act_1_bastion', 1);
  assert.ok(enterStageNode(world, world.runtime.stageGraph!.exitNodeId, 'south'));
  const log: Sound[] = [];
  const add = (kind: Sound['kind'], ...what: (number | string)[]): void => {
    log.push({ kind, at: s.now, phase: truce(s).phase, silent: isSceneSilent(world), what });
  };
  const s: Stage = {
    world,
    log,
    now: 0,
    audio: {
      playSahriBreath: (_x, note, voice) => add('breath', note, voice),
      playTruceDrum: (kind) => add('drum', kind),
      playYharaNote: (hz, sec, volume) => add('theme', hz, sec, volume),
    },
  };
  hurt(s, soldiers(s)[0]);
  runUntil(s, () => truce(s).phase === 'ceasefire');
  assert.deepEqual(log, [], 'war and the first body have no score');
  s.now = 0;
  return s;
}

function decided(seed: string, outcome: 'teru_shot' | 'watched' | 'broken'): Stage {
  const s = toBirth(seed);
  runUntil(s, () => truce(s).phase === 'embrace');
  if (outcome !== 'watched') {
    const { teruEnemyId, itheEnemyId } = truce(s);
    s.world.shotsFired += 1;
    hurt(s, s.world.enemies.find((e) => (outcome === 'teru_shot' ? e.id === teruEnemyId : e.faction === 'marea' && e.id !== itheEnemyId))!);
  }
  runUntil(s, () => truce(s).outcome !== null);
  assert.equal(truce(s).outcome, outcome);
  return s;
}

/** The dead fall as soon as they stand, so the minute always reaches its end. */
const putDown = (s: Stage) => (): void => {
  for (const e of [...s.world.enemies]) if (!e.dying && !isTruceHeld(e)) hurt(s, e);
};
const toAftermath = (s: Stage): void => runUntil(s, () => truce(s).phase === 'aftermath', putDown(s));

/** Distinct moments at which somebody began a note of the breath. */
function breathTimes(s: Stage, note: 0 | 1): number[] {
  return [...new Set(of(s, 'breath').filter((l) => l.what[0] === note).map((l) => l.at))];
}

test('1. The five patterns fill the breath and keep its two notes', () => {
  assert.equal(SCORE.drums.length, 5);
  for (const drums of SCORE.drums) {
    assert.match(drums, /^[Ls.]{16}$/);
    for (const step of SCORE.breathSteps) assert.equal(drums[step], 'L');
  }
});

test('2. The Tide breathes from 1.5 s on, every 6.0 s, and nothing else sounds in the silence', () => {
  const s = toBirth('BREATH');
  runUntil(s, () => truce(s).phase === 'embrace');
  runUntil(s, () => truce(s).phase !== 'embrace');
  const [first, second] = breathTimes(s, 0);
  near(first, SCORE.breathFromSec, 'first breath');
  near(breathTimes(s, 1)[0] - first, 1.5, 'second note');
  near(second - first, BREATH_SEC, 'next breath');
  assert.ok(s.log.every((l) => l.kind === 'breath' || l.phase === 'together'));
  assert.deepEqual(s.log.filter((l) => l.at === first).map((l) => l.what), [[0, 0], [0, 1], [0, 2], [0, 3]]);
});

test('3. Yhara goes first, then the nearest, four at most and never the pair', () => {
  const s = toBirth('WHO');
  runFor(s, 1.45);
  const { world } = s;
  const { teruEnemyId, itheEnemyId } = truce(s);
  const held = world.enemies.filter((e) => isTruceHeld(e) && e.faction === 'marea' && e.id !== teruEnemyId && e.id !== itheEnemyId);
  assert.ok(held.length >= 4);
  // Everybody else at the same distance, so the id decides; the pair is nearer than anybody.
  for (const e of world.enemies) Object.assign(e, { x: world.player.x, y: world.player.y + 10 });
  for (const e of held) Object.assign(e, { y: world.player.y + 300 });
  const last = held[held.length - 1];
  last.y = world.player.y + 200;
  const rest = held.filter((e) => e !== last).sort((a, b) => a.id - b.id);
  assert.deepEqual(listTruceBreathers(world), [world.runtime.yhara, last, rest[0], rest[1]]);
  world.runtime.yhara = null;
  assert.deepEqual(listTruceBreathers(world), [last, rest[0], rest[1], rest[2]]);

  world.enemies = world.enemies.filter((e) => e.id === teruEnemyId || e.id === itheEnemyId);
  assert.deepEqual(listTruceBreathers(world), []);
  truce(s).clock = SCORE.breathFromSec;
  syncTruceAudioFrame(world, s.audio, DT, true);
  assert.deepEqual(s.log, []);
});

test('4. The drums follow the waves on the grid of the breath, and the theme sounds in breaths 2 and 5', () => {
  const s = decided('MINUTE', 'teru_shot');
  const from = breathTimes(s, 0)[0];
  const expected: string[] = [];
  const played = (): string[] => of(s, 'drum').map((l) => `${Math.round((l.at - from) / SCORE.stepSec)}:${l.what[0]}`);
  const waves = new Set<number>();
  let step = Math.floor((s.now - from + 1e-6) / SCORE.stepSec);
  s.log.splice(0, s.log.length, ...s.log.filter((l) => l.kind !== 'drum'));
  while (truce(s).phase === 'together') {
    putDown(s)();
    frame(s);
    const next = Math.floor((s.now - from + 1e-6) / SCORE.stepSec);
    if (next === step || truce(s).phase !== 'together') continue;
    step = next;
    waves.add(truce(s).nextWave);
    const stroke = SCORE.drums[truce(s).nextWave][step % SCORE.stepsPerBreath];
    if (stroke !== '.') expected.push(`${step}:${stroke === 'L' ? 'low' : 'stick'}`);
  }
  assert.deepEqual(played(), expected);
  assert.deepEqual([...waves], [0, 1, 2, 3, 4]);

  const scored = breathTimes(s, 0).filter((at) => s.log.some((l) => l.at === at && l.phase === 'together'));
  const inBreath = (n: number): Sound[] =>
    of(s, 'theme').filter((l) => l.phase === 'together' && l.at >= scored[n - 1] && l.at < scored[n - 1] + BREATH_SEC - DT / 2);
  for (const n of [1, 3, 4]) assert.deepEqual(inBreath(n), [], `breath ${n}`);
  for (const n of [2, 5]) {
    assert.deepEqual(inBreath(n).map((l) => l.what), SCORE.theme.map((t) => [t.hz, t.sec, SCORE.themeVolume]));
    inBreath(n).forEach((l, i) => near(l.at - scored[n - 1], SCORE.theme[i].step * SCORE.stepSec));
  }
});

test('5. Without Yhara, as in older saves, the scene keeps its breath and its drums and has no theme', () => {
  const s = decided('ALONE', 'watched');
  s.world.runtime.yhara = null;
  toAftermath(s);
  runUntil(s, () => truce(s).phase === 'done');
  assert.equal(of(s, 'theme').length, 0);
  assert.ok(of(s, 'drum').length > 20 && of(s, 'breath').some((l) => l.phase === 'together'));
});

test('6. The drums wait for the silence of Reyes, and the breath does not', () => {
  freshSave(true);
  const s = decided('REYES', 'teru_shot');
  runUntil(s, () => s.world.runtime.reyes?.phase === 'beating');
  assert.ok(isSceneSilent(s.world));
  runUntil(s, () => !isSceneSilent(s.world));
  runFor(s, 8);
  const inMinute = s.log.filter((l) => l.phase === 'together');
  assert.ok(inMinute.some((l) => l.silent && l.kind === 'breath'));
  assert.ok(inMinute.some((l) => !l.silent && l.kind === 'drum'));
  assert.ok(inMinute.every((l) => !l.silent || l.kind === 'breath'));
});

test('7. She hums five notes if Teru was shot and four if nobody did anything, and nothing else sounds then', () => {
  for (const [outcome, count] of [['teru_shot', 5], ['watched', 4]] as const) {
    freshSave();
    const s = decided('GOODBYE', outcome);
    toAftermath(s);
    s.log.length = 0;
    const from = s.now;
    runUntil(s, () => truce(s).phase === 'done');
    assert.deepEqual(
      s.log.map((l) => [l.kind, ...l.what]),
      SCORE.theme.slice(0, count).map((n) => ['theme', n.hz, n.farewellSec, SCORE.farewellVolume]),
    );
    s.log.forEach((l, i) => assert.ok(Math.abs(l.at - from - SCORE.theme[i].farewellAtSec) < 0.06, `${outcome} ${i}`));
  }
});

test('8. A run that first sees her halfway out plays only what is left', () => {
  const s = decided('HALFWAY', 'teru_shot');
  toAftermath(s);
  runUntil(s, () => s.world.runtime.yhara?.phase === 'leaving');
  // The same scene in another object, as a loaded save brings it.
  s.world.runtime.truce = { ...truce(s) };
  s.world.runtime.yhara!.clock = 2.0;
  s.log.length = 0;
  runUntil(s, () => s.world.runtime.yhara === null);
  assert.deepEqual(s.log.map((l) => l.what[0]), [SCORE.theme[3].hz, SCORE.theme[4].hz]);
});

test('9. Once it is broken nothing else sounds', () => {
  const early = decided('BROKEN', 'broken');
  assert.equal(truce(early).phase, 'done');
  early.log.length = 0;
  runFor(early, 8);
  assert.deepEqual(early.log, []);

  freshSave();
  const late = decided('BROKEN', 'teru_shot');
  runFor(late, 7);
  assert.ok(of(late, 'drum').length > 0);
  truce(late).phase = 'done';
  late.log.length = 0;
  runFor(late, 8);
  assert.deepEqual(late.log, []);
});

test('10. A pause keeps the time that was left, and a gap plays one step and never a burst', () => {
  const s = toBirth('PAUSE');
  runUntil(s, () => s.log.length > 0);
  const first = s.now;
  runFor(s, 1);
  const heard = s.log.length;
  for (let i = 0; i < 300; i++) frame(s, false);
  assert.equal(s.log.length, heard);
  runUntil(s, () => s.log.length > heard, undefined, 2);
  near(s.now - first - 300 * DT, 1.5, 'second note');

  freshSave();
  const minute = decided('PAUSE', 'teru_shot');
  runFor(minute, 1);
  const { log, world, audio } = minute;
  truce(minute).nextWave = 4;
  log.length = 0;
  // Two whole breaths and a bit: one step of the score is all that may sound.
  syncTruceAudioFrame(world, audio, BREATH_SEC * 2 + SCORE.stepSec, true);
  assert.ok(of(minute, 'drum').length <= 1);
  assert.ok(of(minute, 'theme').length <= 1);
  assert.ok(of(minute, 'breath').length <= SCORE.maxVoices);
});

/** Only what the soundtrack touches. */
function stubController(world: World): { ctrl: GameController; calls: string[]; go: (phase: string) => void } {
  const calls: string[] = [];
  const fsm = { phase: 'playing', is: (phase: string): boolean => fsm.phase === phase };
  const ctrl = {
    world,
    fsm,
    audio: {
      setMusicState: (mode: string) => calls.push(mode),
      stopAllMusic: () => calls.push('stop'),
      updateAudioScene: () => undefined,
    },
    renderer: { getViewportMetrics: () => ({ width: 1280, height: 720 }) },
    camera: { x: 0, zoom: 1 },
  } as unknown as GameController;
  return { ctrl, calls, go: (phase) => { fsm.phase = phase; } };
}

test('11. The soundtrack goes silent, leaves the minute to the scene and comes back, once per change', () => {
  const s = toBirth('MUSIC');
  const { ctrl, calls, go } = stubController(s.world);
  const each = (): void => {
    putDown(s)();
    syncAdaptiveAudioScene(ctrl, DT);
  };
  const listen = (): void => syncAdaptiveAudioScene(ctrl, DT);
  runUntil(s, () => truce(s).phase === 'embrace', listen);
  runUntil(s, () => truce(s).phase === 'together', listen);
  listen();
  assert.deepEqual(calls, ['stop', 'scene']);
  assert.ok(isTruceScored(s.world));

  go('paused');
  syncSoundtrack(ctrl);
  go('playing');
  syncSoundtrack(ctrl);
  assert.deepEqual(calls.splice(0), ['stop', 'scene', 'paused', 'scene']);

  runUntil(s, () => truce(s).phase === 'done', each);
  listen();
  listen();
  assert.equal(calls.length, 1);
  assert.ok(calls[0] === 'combat' || calls[0] === 'explore');

  freshSave();
  const broken = decided('MUSIC', 'broken');
  const loud = stubController(broken.world);
  syncSoundtrack(loud.ctrl);
  assert.deepEqual(loud.calls, ['combat']);
});
