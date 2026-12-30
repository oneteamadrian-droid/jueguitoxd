import assert from 'node:assert/strict';
import test from 'node:test';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import type { CampaignActId } from '../data/campaignActs';
import { ACT_CLIMAXES } from '../data/roomClimax';
import { FOLLOWER_LINES, FOLLOWER_MET_LINES, FOLLOWER_RULES as RULES } from '../data/follower';
import { EventBus } from '../engine/EventBus';
import { createEnemy } from '../entities/Enemy';
import { ensureSovereignNarrativeState } from './enemyAI/bosses/sovereignNarrativeAI';
import { FOLLOWER_HEARD_MARK, FOLLOWER_SEEN_MARK, getFollowerWeapon, planFollowerRoute, tickFollower, type FollowerState } from './follower';
import { initLevantadoLoopState, resolveWornHabitAngle, stepLevantadoBehavior } from './levantadoBehavior';
import { activateRegionLayout } from './regionVariation';
import { updateStoryLinePlayer } from './story/storyLinePlayer';
import { enterWorldRegion, getActiveWorldRegion } from './worldRegionRuntime';

const DT = 1 / 60;
const ACTS: Readonly<Record<string, CampaignActId>> = { bastionAct1: 'act_1_bastion', crucible_region_1: 'act_2_crucible', voltaic_sanctum_2: 'act_3_veil', cenizasAct4: 'act_4_ashes' };

test.after(() => activateRegionLayout('bastionAct1', undefined));

interface Rig { world: World; steps: number[]; said: Set<string> }

/** A room of the act after its fights, with enough rooms behind. */
function quietRoom(regionId: string, sectorId: string, seed = 'SIGUE'): Rig {
  updateNarrativeMemory({ facts: [] });
  const world = new World(new EventBus<GameEvents>(), seed);
  const ctx = getWorldCampaignContext(world);
  ctx.inCampaignExpedition = true;
  ctx.actId = ACTS[regionId];
  const steps: number[] = [];
  world.bus.on('followerStep', ({ x }) => steps.push(x));
  enterWorldRegion(world, regionId, sectorId, undefined, seed);
  const { sector, state } = getActiveWorldRegion(world)!;
  for (const z of sector.encounterZones) state.clearedZoneIds.push(z.zoneId);
  state.clearedZoneIds.push('a', 'b', 'c');
  return { world, steps, said: new Set() };
}

function run(rig: Rig, seconds: number, each?: (st: FollowerState | null) => void): void {
  const { world } = rig;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const { sector, state } = getActiveWorldRegion(world)!;
    tickFollower(world, sector, state, DT);
    updateStoryLinePlayer(world, DT);
    world.encounter.bossTauntTimer = Math.max(0, world.encounter.bossTauntTimer - DT);
    if (world.encounter.bossTaunt) rig.said.add(world.encounter.bossTaunt);
    each?.(world.runtime.follower);
  }
}

const marks = (rig: Rig): readonly string[] => getActiveWorldRegion(rig.world)!.state.usedInteractableIds;

function untilThere(rig: Rig): FollowerState {
  marks(rig).includes(FOLLOWER_HEARD_MARK) || getActiveWorldRegion(rig.world)!.state.usedInteractableIds.push(FOLLOWER_HEARD_MARK);
  for (let i = 0; i < 60 && rig.world.runtime.follower?.phase !== 'there'; i++) run(rig, 0.5);
  assert.equal(rig.world.runtime.follower?.phase, 'there');
  return rig.world.runtime.follower!;
}

test('first it is only heard: your steps come late, and one more when you stop', () => {
  const rig = quietRoom('bastionAct1', 'bastion_b3_galeria_pistones');
  run(rig, RULES.quietSec + 0.1);
  assert.equal(rig.steps.length, 0, 'whoever stands still hears nothing');
  rig.world.player.vx = 200;
  run(rig, 3.2);
  const walked = rig.steps.length;
  assert.ok(walked >= RULES.echoesToRemember, `${walked}`);
  assert.ok(rig.steps.every((x) => x < rig.world.player.x), 'they come from behind');
  rig.world.player.vx = 0;
  run(rig, 3);
  assert.ok(rig.steps.length > walked, 'one more after you stop');
  const stopped = rig.steps.length;
  run(rig, 3);
  assert.equal(rig.steps.length, stopped);
  assert.ok(rig.said.has(FOLLOWER_LINES.heard));
  assert.ok(marks(rig).includes(FOLLOWER_HEARD_MARK));
  assert.equal(rig.world.runtime.follower!.prints.length, 0, 'heard and seen are different rooms');
});

test('then the prints come in alone, and only after the last one it is there', () => {
  const rig = quietRoom('bastionAct1', 'bastion_s3_pasarela_compuerta');
  let printsBefore = 0;
  const order: string[] = [];
  getActiveWorldRegion(rig.world)!.state.usedInteractableIds.push(FOLLOWER_HEARD_MARK);
  run(rig, 25, (st) => {
    if (st && st.phase !== order.at(-1)) order.push(st.phase);
    if (st?.phase === 'prints') {
      assert.ok(st.prints.length - printsBefore <= 1, 'one at a time');
      printsBefore = st.prints.length;
    }
  });
  assert.deepEqual(order.slice(0, 4), ['quiet', 'prints', 'waiting', 'there']);
  assert.ok(printsBefore >= 6);
  assert.ok(rig.said.has(FOLLOWER_LINES.prints));
});

test('it does nothing to you, leaves when you come close and does not come back in this outing', () => {
  const rig = quietRoom('bastionAct1', 'bastion_s3_pasarela_compuerta');
  const st = untilThere(rig);
  const { world } = rig;
  const hp = world.player.hp;
  assert.ok(Math.hypot(st.x - world.player.x, st.y - world.player.y) >= RULES.nearestPx - 1);
  const [x, y] = [st.x, st.y];
  world.player.aimAngle = Math.atan2(world.player.y - y, world.player.x - x);
  world.player.vx = 150;
  run(rig, 1);
  assert.deepEqual([st.x, st.y], [x, y], 'in Act 1 it stands still');
  world.player.vx = 0;
  world.player.x = x + 60;
  world.player.y = y;
  run(rig, 0.1);
  assert.equal(world.runtime.follower!.phase, 'leaving');
  run(rig, 14);
  assert.equal(world.runtime.follower!.phase, 'quiet');
  assert.ok(world.runtime.follower!.prints.length > 0, 'the prints stay');
  assert.ok(marks(rig).includes(FOLLOWER_SEEN_MARK));
  assert.ok(rig.said.has(FOLLOWER_LINES.left.still));
  assert.equal(world.player.hp, hp);
  assert.ok(hasStoryFact(getNarrativeMemory(), 'follower.seen'));
  assert.equal(world.enemies.length, 0, 'it was never an enemy');
});

test('in Act 2 it does what you did, late and the wrong way round, and learns from a shot', () => {
  const rig = quietRoom('crucible_region_1', 'foundry_watch');
  const { world } = rig;
  const st = untilThere(rig);
  world.player.aimAngle = Math.atan2(world.player.y - st.y, world.player.x - st.x);
  let moved = 0;
  for (const vx of [140, -140]) {
    world.player.vx = vx;
    const x = st.x;
    run(rig, 0.2);
    if (vx === 140) assert.equal(st.x, x, 'late');
    run(rig, 0.7);
    if (Math.sign(st.x - x) === -Math.sign(vx)) moved += 1;
  }
  assert.ok(moved >= 1, 'the wrong way round');
  world.player.vx = 0;
  run(rig, 1);
  assert.equal(st.phase, 'there');
  world.spawnProjectile({ owner: 'player', kind: 'bullet', x: st.x - 70, y: st.y, vx: 900, vy: 0, radius: 4, damage: 1, damageAmount: 1, maxLife: 1, pierceLeft: 0, color: '#fff' } as never);
  run(rig, 0.05);
  assert.equal(world.runtime.follower!.phase, 'leaving');
  run(rig, 14);
  assert.ok(hasStoryFact(getNarrativeMemory(), 'follower.shot'));

  const boss = createEnemy(900, 'boss', { x: 500, y: 300 }, 5, world.rngs.ai, { bossArchetype: 'glass_sovereign' });
  assert.equal(ensureSovereignNarrativeState(world, boss).metLine, FOLLOWER_MET_LINES.shot);
});

test('a fight sends it away, nobody follows two people, and only Acts 1 and 2 have it', () => {
  const rig = quietRoom('crucible_region_1', 'foundry_watch');
  untilThere(rig);
  rig.world.enemies.push(createEnemy(901, 'bulwark', { x: 400, y: 300 }, 5, rig.world.rngs.ai));
  run(rig, 0.05);
  assert.equal(rig.world.runtime.follower!.phase, 'quiet');
  rig.world.enemies.length = 0;
  rig.world.runtime.follower!.weaponSec.shotgun = 40;
  assert.equal(getFollowerWeapon(rig.world.runtime.follower!, 'pistol' as never), 'shotgun');
  rig.world.netRole = 'host';
  run(rig, 0.05);
  assert.equal(rig.world.runtime.follower, null);
  const act4 = quietRoom('cenizasAct4', 'cenizas_l1_trinchera_caidos');
  run(act4, 5);
  assert.equal(act4.world.runtime.follower, null);
});

test('most fighting rooms of both acts have a place for it, whatever their shape', () => {
  for (const regionId of ['bastionAct1', 'crucible_region_1']) {
    let ok = 0;
    let all = 0;
    for (const sectorId of new Set(ACT_CLIMAXES[regionId].rooms.map((r) => r.sectorId))) {
      for (const seed of ['S1', 'S2', 'S3', 'S4']) {
        const { world } = quietRoom(regionId, sectorId, seed);
        const { sector, state } = getActiveWorldRegion(world)!;
        all += 1;
        const route = planFollowerRoute(sector, state, world.player);
        if (!route) continue;
        ok += 1;
        const end = route.at(-1)!;
        const d = Math.hypot(end.x - world.player.x, end.y - world.player.y);
        assert.ok(d >= RULES.nearestPx && d <= RULES.farthestPx, `${sectorId} ${seed}: ${d}`);
      }
    }
    assert.ok(ok >= all * 0.8, `${regionId}: ${ok} of ${all}`);
  }
});

test('in Act 4 one in three of the risen has one habit of yours and does it when it is hit', () => {
  const rig = quietRoom('cenizasAct4', 'cenizas_l1_trinchera_caidos');
  const { world } = rig;
  updateNarrativeMemory({ copiedHabit: 'flank_left' });
  const risen = [900, 901, 902].map((id) => {
    const e = createEnemy(id, 'bulwark', { x: world.player.x + 260, y: world.player.y }, 5, world.rngs.ai);
    e.risenFromCorpseId = 1;
    return { e, loop: initLevantadoLoopState(world, e, 'hold_line') };
  });
  assert.equal(risen.filter(({ loop }) => loop.wearsHabit).length, 1);
  const { e, loop } = risen.find((r) => r.loop.wearsHabit)!;
  loop.interrupted = true;
  e.hp -= 1;
  stepLevantadoBehavior(world, e, world.player, DT, 1);
  const want = resolveWornHabitAngle('flank_left', Math.atan2(world.player.y - e.y, world.player.x - e.x));
  assert.ok(Math.abs(Math.sin(Math.atan2(e.vy, e.vx) - want)) < 0.05);
  for (let i = 0; i < 20; i++) stepLevantadoBehavior(world, e, world.player, DT, 1);
  assert.equal(loop.habitStepSec, 0);
  updateNarrativeMemory({ copiedHabit: null });
});
