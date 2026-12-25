import assert from 'node:assert/strict';
import test from 'node:test';
import { beginStageExpedition } from '../core/expedition/stageRoomPersistence';
import {
  applyNetFx,
  applyNetSnapshot,
  bindHostFxCollector,
  buildNetSnapshot,
  capFxEvents,
  ClientMirrorState,
} from '../core/netSnapshot';
import type { EnemyArchetype, EnemyEntity, GameEvents, NetFxEvent } from '../core/types';
import { World } from '../core/World';
import type { CampaignActId } from '../data/campaignActs';
import type { ExpeditionStageIndex } from '../data/expeditionStages';
import { PORTAVOZ_REVEAL_TEXT, RESONANTE_PARAMS, RESONANTE_PHRASES } from '../data/resonanteEntities';
import { ELEMENTAL_LIGHT_HEX, PLAYER_THREAT_HEX } from '../data/visualPalette';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { drawResonanteChannelRings, drawResonanteEnemy, resolveResonanteGlowHex } from '../renderer/layers/resonantesLayer';
import { updateCollisionSystem } from './CollisionSystem';
import { updateEnemyAISystem } from './EnemyAISystem';
import { buildDirectedEncounterPlan, spawnDirectedEncounter } from './encounterDirector';
import { swapFillerForResonante } from './resonanteSpawning';
import { updateClassSkillRuntime } from './skills/classSkillRuntime';
import { collectEnemyEncounterVisualState, isEnemyChannelingT3 } from './telegraphSystem';
import { buildWaveArchetypePool, scheduleNextCombatWave } from './waveDirector';

const DT = 1 / 60;
const POINTER = { worldX: 0, worldY: 0 } as Parameters<typeof updateEnemyAISystem>[1];
type Resonante = 'resonante_repetidor' | 'resonante_portavoz';

function makeWorld(seed: string, role: 'solo' | 'host' | 'client' = 'solo'): World {
  const world = new World(new EventBus<GameEvents>(6), seed);
  if (role !== 'solo') {
    world.netRole = role;
    world.localSlot = role === 'host' ? 0 : 1;
    world.squadRoster = [0, 1].map((slot) => ({ slot, name: `P${slot + 1}`, appearance: world.appearance }));
  }
  world.resetRun(seed, false, 2);
  if (role === 'client') world.enterClientMirror();
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.encounter.totalWaves = 1;
  world.encounter.midRoomReinforcementsSpawned = true;
  world.roomElapsedTime = 2;
  world.players.forEach((p, i) => Object.assign(p, { x: 640, y: 460 + i * 30, prevX: 640, prevY: 460 + i * 30, hp: 6, maxHp: 6, invulnTimer: 0, dashTimer: 0 }));
  world.floatingTexts.clear();
  return world;
}

function addResonante(world: World, archetype: Resonante, distance: number): EnemyEntity {
  const e = createEnemy(world.allocId(), archetype, { x: world.player.x + distance, y: world.player.y }, 1, new SeededRng('resonante'), { noHpBloat: true });
  e.hp = e.maxHp = 5000;
  e.attackCooldown = 0;
  world.enemies.push(e);
  return e;
}

const step = (world: World): void => updateEnemyAISystem(world, POINTER, DT);

function stepUntil(world: World, done: () => boolean, maxTicks = 600): number {
  for (let i = 1; i <= maxTicks; i++) {
    step(world);
    if (done()) return i;
  }
  return assert.fail(`condition not reached in ${maxTicks} ticks`);
}

function texts(world: World): Array<{ text: string; category: string }> {
  const out: Array<{ text: string; category: string }> = [];
  world.floatingTexts.forEachActive((t) => out.push({ text: t.text, category: t.category }));
  return out;
}

/** Records every stroke/fill colour and arc radius a draw call uses. */
function recordDraw(draw: (ctx: CanvasRenderingContext2D) => void): { colors: Set<string>; radii: number[]; points: number } {
  const log = { colors: new Set<string>(), radii: [] as number[], points: 0 };
  const ctx = new Proxy({}, {
    get: (_t, prop) => (...args: number[]) => {
      if (prop === 'arc') log.radii.push(args[2]);
      if (prop === 'lineTo') log.points += 1;
    },
    set: (_t, prop, value) => {
      if (prop === 'fillStyle' || prop === 'strokeStyle') log.colors.add(String(value));
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  draw(ctx);
  return log;
}

test('1) Repetidor: full 1.6s T3 channel, 125px / 1 HP blast, and one single interrupt through the shared T3 path', () => {
  const cfg = RESONANTE_PARAMS.repetidor;
  const world = makeWorld('REP-1');
  const cues: string[] = [];
  world.bus.on('enemyChannelInterrupted', () => cues.push('interrupted'));
  const e = addResonante(world, 'resonante_repetidor', 200);

  step(world);
  assert.equal(isEnemyChannelingT3(e), true);
  assert.equal(e.telegraphTier, 'T3');
  assert.equal(e.verbState?.channelDuration, 1.6, 'the tier window must not clamp the channel');
  assert.ok(texts(world).some((t) => RESONANTE_PHRASES.resonante_repetidor.includes(t.text) && t.category === 'warning'));

  // Uninterrupted: 1.6s later it hits whoever is inside 125px, once, for 1 HP
  e.x = world.player.x + cfg.blastRadiusPx - 1;
  const ticks = stepUntil(world, () => !isEnemyChannelingT3(e));
  assert.ok(Math.abs(ticks * DT - 1.6) <= DT * 1.5, `channel lasted ${(ticks * DT).toFixed(3)}s`);
  assert.equal(world.player.hp, 5);
  assert.ok(world.shockwaves.some((s) => s.maxRadius === 125 && s.color === PLAYER_THREAT_HEX));
  assert.equal(e.attackCooldown, 5);
  assert.deepEqual(cues, []);

  // Outside the radius the blast is harmless
  const rearm = () => {
    Object.assign(e, { attackState: 'idle', attackCooldown: 0, stunTimer: 0, x: world.player.x + 200, y: world.player.y, vx: 0, vy: 0 });
    world.player.invulnTimer = 0;
    step(world);
    assert.equal(isEnemyChannelingT3(e), true);
    world.floatingTexts.clear();
    cues.length = 0;
  };
  rearm();
  stepUntil(world, () => !isEnemyChannelingT3(e));
  assert.equal(world.player.hp, 5);

  const interruptTexts = () => texts(world).filter((t) => t.text.includes('INTERRUMPIDO')).length;

  // Light hits add up: nothing below 28, interrupted at 28
  rearm();
  e.hp -= 27;
  step(world);
  assert.equal(isEnemyChannelingT3(e), true, '27 damage is not enough');
  e.hp -= 1;
  step(world);
  assert.equal(isEnemyChannelingT3(e), false);
  assert.deepEqual([interruptTexts(), cues.length], [1, 1]);
  assert.equal(e.verbState?.exposedTimer, 1.8);
  assert.equal(e.stunTimer, 1.5);
  assert.equal(e.attackCooldown, 5);
  for (let i = 0; i < 115; i++) {
    updateClassSkillRuntime(world, DT);
    step(world);
  }
  assert.equal(e.verbState?.exposedTimer, 0, 'exposed decays');
  assert.equal(world.player.hp, 5, 'an interrupted channel never detonates');

  // A heavy hit is closed by `damageEnemy` itself: still one text, one cue, and the same exposed window
  rearm();
  world.damageEnemy(e, 90, 0, 0, false);
  assert.equal(isEnemyChannelingT3(e), false);
  step(world);
  step(world);
  assert.deepEqual([interruptTexts(), cues.length], [1, 1]);
  assert.ok((e.verbState?.exposedTimer ?? 0) > 1.7);
});

test('2) Portavoz: persistent, damageable lure until < 135px or hurt; then a locked 0.50s T1 lunge of 190px for 1 HP', () => {
  const cfg = RESONANTE_PARAMS.portavoz;
  const world = makeWorld('POR-1');
  const e = addResonante(world, 'resonante_portavoz', 420);
  const luring = (p: EnemyEntity) => (p.verbState?.phasedTimer ?? 0) > 0;
  let feints = 0;
  world.bus.on('enemyFeint', () => { feints += 1; });
  assert.equal(luring(e), true, 'it already lures when it spawns');

  for (let i = 0; i < 900; i++) step(world);
  assert.equal(luring(e), true, 'the lure never expires by itself');
  assert.equal(e.attackState, 'idle');
  assert.ok(e.x - world.player.x >= cfg.revealRangePx, 'it never reveals itself by walking in');
  assert.ok(texts(world).every((t) => t.category === 'warning'));

  // Proximity reveals it and locks the lunge angle
  world.floatingTexts.clear();
  Object.assign(e, { x: world.player.x + 134, y: world.player.y, vx: 0, vy: 0 });
  step(world);
  assert.equal(luring(e), false);
  assert.equal(feints, 1);
  assert.ok(texts(world).some((t) => t.text === PORTAVOZ_REVEAL_TEXT && t.category === 'warning'));
  assert.deepEqual([e.telegraphTier, e.telegraphDuration, e.damageAmount], ['T1', 0.5, 1]);
  const telegraph = collectEnemyEncounterVisualState(world).telegraphs.find((t) => t.enemyId === e.id);
  assert.deepEqual([telegraph?.tier, telegraph?.radius, telegraph?.color], ['T1', cfg.lungeDistancePx, PLAYER_THREAT_HEX]);

  const lockedAngle = e.telegraphAngle;
  const windupTicks = stepUntil(world, () => e.attackState === 'active');
  assert.ok(Math.abs(windupTicks * DT - 0.5) <= DT * 1.5, `windup lasted ${(windupTicks * DT).toFixed(3)}s`);
  const from = { x: e.prevX, y: e.prevY };
  updateCollisionSystem(world, DT);
  stepUntil(world, () => {
    updateCollisionSystem(world, DT);
    return e.attackState !== 'active';
  });
  assert.equal(e.telegraphAngle, lockedAngle);
  assert.ok(Math.abs(Math.hypot(e.x - from.x, e.y - from.y) - 190) < 6, `lunged ${Math.hypot(e.x - from.x, e.y - from.y).toFixed(1)}px`);
  assert.equal(world.player.hp, 5, 'the lunge costs exactly 1 HP');

  // It lures again only after 8.5s and beyond 220px
  Object.assign(e, { x: world.player.x + 500, y: world.player.y });
  for (let i = 0; i < 60; i++) step(world);
  assert.equal(luring(e), false, 'cooldown still running');
  e.verbState!.resonante!.lureCooldown = 0;
  Object.assign(e, { attackState: 'idle', x: world.player.x + 215, y: world.player.y, vx: 0, vy: 0, attackCooldown: 9 });
  step(world);
  assert.equal(luring(e), false, 'too close to lure');
  Object.assign(e, { x: world.player.x + 420, y: world.player.y, vx: 0, vy: 0 });
  step(world);
  assert.equal(luring(e), true);

  // A real projectile hits it while luring, and that damage reveals it from afar
  const hpBefore = e.hp;
  world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: e.x - 6, y: e.y, vx: 300, vy: 0, radius: 6, damage: 10, maxLife: 1, pierceLeft: 0,
    color: ELEMENTAL_LIGHT_HEX.frost,
  });
  updateCollisionSystem(world, DT);
  assert.ok(e.hp < hpBefore, 'a luring Portavoz is targetable and damageable');
  step(world);
  assert.equal(luring(e), false);
  assert.equal(e.attackState, 'windup');
});

test('3) Co-op: lure, channel, phrases, reveal and blast reach the guest identically and draw the same tells', () => {
  const host = makeWorld('RES-COOP', 'host');
  const guest = makeWorld('RES-COOP', 'client');
  guest.applyRemoteRoom(JSON.parse(JSON.stringify(host.room)));
  const fx: NetFxEvent[] = [];
  bindHostFxCollector(host, fx, () => true);
  const encoder = new SnapshotDeltaEncoder();
  const decoder = new SnapshotDeltaDecoder();
  const mirror = new ClientMirrorState();
  let tick = 0;
  const sync = (): NetFxEvent[] => {
    tick += 2;
    const sent = capFxEvents(fx.splice(0));
    const snap = buildNetSnapshot(host, { tick, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: sent });
    const decoded = decoder.decode(JSON.parse(JSON.stringify(encoder.encode(snap))));
    applyNetSnapshot(guest, decoded, mirror, tick / 60);
    for (const ev of decoded.fxEvents) applyNetFx(guest, ev);
    return sent;
  };
  const clear = () => [host, guest].forEach((w) => { w.floatingTexts.clear(); w.shockwaves = []; });
  const mirrored = (e: EnemyEntity) => guest.enemies.find((g) => g.id === e.id)!;

  const rep = addResonante(host, 'resonante_repetidor', 200);
  const por = addResonante(host, 'resonante_portavoz', 400);
  por.y += 160;
  clear();
  for (let i = 0; i < 60; i++) step(host);
  const sent = sync();
  for (const type of ['repetidor_phrase', 'portavoz_phrase'] as const) {
    const ev = sent.find((s) => s.type === type);
    assert.ok(ev && typeof ev.value === 'number' && ev.text === undefined, `${type} sends an index, not the sentence`);
  }
  assert.equal(texts(host).length, 2);
  assert.deepEqual(texts(guest), texts(host));
  assert.equal(mirrored(por).verbState?.phasedTimer, 1);
  assert.equal(mirrored(por).feintFlash, 0);
  assert.ok(Math.abs((mirrored(rep).verbState?.channelTimer ?? 0) - rep.verbState!.channelTimer!) < 0.02);
  assert.equal(mirrored(rep).verbState?.channelDuration, 1.6);

  // Same tells on both sides: threat rings inside the real radius, cyan/violet flicker, crimson once revealed
  for (const world of [host, guest]) {
    const rings = recordDraw((ctx) => drawResonanteChannelRings(ctx, world, 1));
    assert.deepEqual([...rings.colors], [PLAYER_THREAT_HEX]);
    assert.equal(rings.radii.length, 4);
    assert.equal(Math.max(...rings.radii), 125);
    const p = world.enemies.find((x) => x.id === por.id)!;
    const glows = Array.from({ length: 400 }, (_, i) => resolveResonanteGlowHex(p, i * 0.05));
    assert.deepEqual(new Set(glows), new Set([ELEMENTAL_LIGHT_HEX.frost, ELEMENTAL_LIGHT_HEX.void]));
    const glitchShare = glows.filter((g) => g === ELEMENTAL_LIGHT_HEX.void).length / glows.length;
    assert.ok(glitchShare > 0.08 && glitchShare < 0.4, `glitch share ${glitchShare}`);
  }
  const shapes = [rep, por].map((e) => recordDraw((ctx) => assert.equal(drawResonanteEnemy(ctx, e, '#5b6fa8', 0, 1, false), true)));
  assert.ok(shapes[0].radii.length > 0 && shapes[1].radii.length === 0, 'resonator versus split mask');
  assert.ok(shapes.every((s) => s.points > 12));

  // Blast and reveal
  clear();
  por.hp -= 5;
  stepUntil(host, () => !isEnemyChannelingT3(rep));
  sync();
  const waves = (w: World) => w.shockwaves.filter((s) => s.maxRadius === 125).map((s) => [Math.round(s.x), Math.round(s.y), s.color]);
  assert.equal(waves(host).length, 1);
  assert.deepEqual(waves(guest), waves(host));
  assert.equal(texts(guest).filter((t) => t.text === PORTAVOZ_REVEAL_TEXT).length, 1);
  assert.equal(mirrored(por).verbState?.phasedTimer, undefined);
  assert.equal(resolveResonanteGlowHex(mirrored(por), 1), PLAYER_THREAT_HEX);
});

test('4) Production spawning: both archetypes appear when eligible, never earlier, within room caps and without RNG drift', () => {
  const REP: EnemyArchetype = 'resonante_repetidor';
  const POR: EnemyArchetype = 'resonante_portavoz';
  const count = (list: readonly { archetype: EnemyArchetype }[], id: EnemyArchetype) => list.filter((m) => m.archetype === id).length;
  const stages: Array<[CampaignActId, ExpeditionStageIndex, boolean, boolean]> = [
    ['act_1_bastion', 1, false, false],
    ['act_1_bastion', 2, true, false],
    ['act_1_bastion', 3, true, true],
    ['act_2_crucible', 1, true, true],
    ['act_3_veil', 1, true, true],
    ['act_4_ashes', 1, true, true],
    ['act_5_throne', 1, true, true],
  ];
  const SEEDS = 60;

  for (const [actId, stage, repAllowed, porAllowed] of stages) {
    const label = `${actId} stage ${stage}`;
    const seen = { planRep: 0, planPor: 0, poolRep: 0, poolPor: 0 };
    for (let s = 0; s < SEEDS; s++) {
      const world = new World(new EventBus<GameEvents>(), `SPAWN-${s}`);
      world.resetRun(`SPAWN-${s}`, false);
      beginStageExpedition(world, actId, stage);
      world.enemies = [];
      const plan = buildDirectedEncounterPlan(world);
      seen.planRep += count(plan.members, REP);
      seen.planPor += count(plan.members, POR);
      assert.ok(count(plan.members, REP) + count(plan.members, POR) <= 1, 'one filler at most');
      for (const core of plan.composition.coreArchetypes) {
        assert.ok(plan.members.some((m) => m.archetype === core), `${label}: core ${core} survives the swap`);
      }

      const spawned = spawnDirectedEncounter(world, world.room.roomNumber);
      assert.equal(count(world.enemies, REP), count(spawned.members, REP), 'the plan becomes real enemies');
      const pool = buildWaveArchetypePool(world).map((archetype) => ({ archetype }));
      seen.poolRep += count(pool, REP);
      seen.poolPor += count(pool, POR);

      world.encounter.totalWaves = 3;
      world.encounter.wavesSpawned = 1;
      world.encounter.pendingWaveTelegraphs = [];
      world.encounter.waveStageExtraEnemyCount = 8;
      scheduleNextCombatWave(world);
      const inRoom = [...world.enemies, ...world.encounter.pendingWaveTelegraphs];
      assert.ok(count(inRoom, REP) <= 2 && count(inRoom, POR) <= 1, `${label}: room caps`);
      if (!repAllowed) assert.equal(count(inRoom, REP), 0);
      if (!porAllowed) assert.equal(count(inRoom, POR), 0);
    }
    assert.equal(seen.planRep > 0, repAllowed, `${label}: Repetidor in the initial squad (${seen.planRep})`);
    assert.equal(seen.planPor > 0, porAllowed, `${label}: Portavoz in the initial squad (${seen.planPor})`);
    assert.equal(seen.poolRep > 0, repAllowed, `${label}: Repetidor in the wave pool (${seen.poolRep})`);
    assert.equal(seen.poolPor > 0, porAllowed, `${label}: Portavoz in the wave pool (${seen.poolPor})`);
    if (repAllowed) {
      const share = (seen.planRep + seen.planPor) / SEEDS;
      assert.ok(share > 0.3 && share < 0.7, `${label}: about half of the rooms (${share})`);
    }
  }

  // The swap reads its own stream only
  const world = new World(new EventBus<GameEvents>(), 'DRIFT');
  world.resetRun('DRIFT', false);
  beginStageExpedition(world, 'act_2_crucible', 1);
  world.enemies = [];
  const before = world.rngs.ai.getState();
  let swaps = 0;
  for (let room = 1; room <= 20; room++) {
    world.room.roomNumber = room;
    const roster: Exclude<EnemyArchetype, 'boss'>[] = ['aegis_lancer', 'cinder_mortar', 'swarmer', 'feinter'];
    swapFillerForResonante(world, roster, 2, () => 1);
    assert.deepEqual(roster.slice(0, 2), ['aegis_lancer', 'cinder_mortar']);
    if (roster.some((a) => a === REP || a === POR)) swaps += 1;
  }
  assert.ok(swaps > 0 && swaps < 20);
  assert.equal(world.rngs.ai.getState(), before);
});
