import assert from 'node:assert/strict';
import test from 'node:test';
import { bindCampaignCombatTracker } from '../core/rpg/contractTracker';
import { getWorldCampaignContext } from '../core/rpg/campaignAndContracts';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import type { CampaignActId } from '../data/campaignActs';
import { BOSS_PATTERN_REGISTRY } from './enemyAI/bosses/bossPatternRegistry';
import { ACT_CLIMAXES, CLIMAX_RULES, MID_BOSS_STORY, type RoomClimaxKind } from '../data/roomClimax';
import { WOUNDED_RULES } from '../data/wounded';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { planBossTrace } from './bossTrace';
import { isClimaxPlanValid, listOutingBosses, planActClimaxes, type PlannedClimax } from './climaxPlan';
import { updateEnemyAISystem } from './EnemyAISystem';
import { ensureAct5StoryState } from './act5StorySystem';
import { getPlayerMedkitState } from './medkitSystem';
import { areRegionDoorsHeld, findReachableCells } from './regionRoomFight';
import { activateRegionLayout, resolveRegionForOuting } from './regionVariation';
import { getBaseWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { findEntryGate, isClimaxPending } from './roomClimax';
import { isDuelRoom } from './duelState';
import { isStalkRoom } from './stalkState';
import { isStoryTalking, updateStoryLinePlayer } from './story/storyLinePlayer';
import { beginWoundedCare, getActiveWounded, planWounded, updateWoundedSystem } from './woundedSystem';
import { enterWorldRegion, getActiveWorldRegion, updateWorldRegionRuntime } from './worldRegionRuntime';

const DT = 1 / 60;
const ACTS: Readonly<Record<string, CampaignActId>> = {
  bastionAct1: 'act_1_bastion', crucible_region_1: 'act_2_crucible', voltaic_sanctum_2: 'act_3_veil', cenizasAct4: 'act_4_ashes', tronoAct5: 'act_5_throne',
};
const SEEDS = Array.from({ length: 60 }, (_, i) => `CLIMAX${i}`);

test.after(() => activateRegionLayout('bastionAct1', undefined));

interface Rig { world: World; plan: PlannedClimax; clears: boolean[]; said: Set<string> }

/** Walks into the first room of the act that ends that way in some outing. */
function openRoom(regionId: string, kind: RoomClimaxKind, wanted: (c: PlannedClimax) => boolean = () => true): Rig {
  for (const seed of SEEDS) {
    const plan = planActClimaxes(regionId, seed).find((c) => c.kind === kind && wanted(c));
    if (!plan) continue;
    const world = new World(new EventBus<GameEvents>(), seed);
    bindCampaignCombatTracker(world);
    const ctx = getWorldCampaignContext(world);
    ctx.inCampaignExpedition = true;
    ctx.actId = ACTS[regionId];
    const clears: boolean[] = [];
    world.bus.on('roomCleared', ({ isBossRoom }) => clears.push(isBossRoom));
    enterWorldRegion(world, regionId, plan.sectorId, undefined, seed);
    ensureAct5StoryState(world).margaDoorwayHeard = true;
    const state = world.runtime.worldRegion!;
    for (const z of getActiveWorldRegion(world)!.sector.encounterZones) {
      if (z.zoneId === plan.zoneId) break;
      state.clearedZoneIds.push(z.zoneId);
      state.triggeredZoneIds.push(z.zoneId);
    }
    return { world, plan, clears, said: new Set() };
  }
  throw new Error(`${regionId} never has ${kind}`);
}

function run(rig: Rig, seconds: number, each?: () => void): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    updateWorldRegionRuntime(rig.world, DT);
    updateStoryLinePlayer(rig.world, DT);
    rig.world.encounter.bossTauntTimer = Math.max(0, rig.world.encounter.bossTauntTimer - DT);
    if (rig.world.encounter.bossTaunt) rig.said.add(rig.world.encounter.bossTaunt);
    each?.();
  }
}

const killAll = (world: World): void => {
  world.runtime.risingCorpses = [];
  for (const e of [...world.enemies]) if (!e.dying) { e.shield = 0; e.phaseTransitionTimer = 0; e.bossRecentDamage = 0; world.damageEnemy(e, 99999, 1, 0, false); }
  world.enemies = world.enemies.filter((e) => !e.dying);
};

test('every act mixes at least four endings, never the same one twice in a row, with one or two of its lost bosses', () => {
  for (const [regionId, act] of Object.entries(ACT_CLIMAXES)) {
    const region = getBaseWorldRegionById(regionId)!;
    for (const r of act.rooms) assert.ok(region.sectorById[r.sectorId]?.encounterZones.some((z) => z.zoneId === r.zoneId), r.zoneId);
    const casts = new Set<string>();
    for (const seed of SEEDS) {
      const plan = planActClimaxes(regionId, seed);
      assert.ok(isClimaxPlanValid(act, plan.map((c) => c.kind)), `${regionId} ${seed}: ${plan.map((c) => c.kind).join(' ')}`);
      assert.deepEqual(planActClimaxes(regionId, `${seed}~3`), plan, 'dying does not change who waits');
      casts.add(listOutingBosses(regionId, seed).join('+'));
    }
    assert.ok(casts.size >= 2, `${regionId}: ${[...casts].join(' | ')}`);
    if (act.minKinds > 0) assert.ok(act.minKinds >= 4);
  }
  const all = new Set(Object.keys(ACT_CLIMAXES).flatMap((id) => SEEDS.flatMap((s) => listOutingBosses(id, s))));
  assert.deepEqual([...all].sort(), Object.keys(MID_BOSS_STORY).sort(), 'every lost boss comes out in some outing');
});

test('the middle of a room with a boss is open floor and its doors still reach each other', () => {
  for (const regionId of Object.keys(ACT_CLIMAXES)) {
    for (const seed of SEEDS.slice(0, 12)) {
      const region = resolveRegionForOuting(getBaseWorldRegionById(regionId)!, seed);
      for (const c of planActClimaxes(regionId, seed)) {
        if (c.kind !== 'boss') continue;
        const s = region.sectorById[c.sectorId];
        const state = { brokenCoverBySector: {}, crackedCoverBySector: {} } as never;
        const open = findReachableCells(s, state, [s.spawns[0]]);
        for (const sp of s.spawns) assert.equal(open[Math.floor(sp.y / s.tileSize) * s.cols + Math.floor(sp.x / s.tileSize)], 1, `${c.sectorId} ${seed}`);
        const cx = Math.floor(s.cols / 2);
        const cy = Math.floor(s.rows / 2);
        let free = 0;
        for (let row = cy - 3; row <= cy + 3; row++) for (let col = cx - 4; col <= cx + 4; col++) free += open[row * s.cols + col];
        assert.ok(free >= 58, `${c.sectorId} ${seed}: only ${free} of 63 cells around the middle`);
      }
    }
  }
});

test('every lost boss stands in its room, lasts less than an act boss, says who it was and closes no act', () => {
  for (const regionId of Object.keys(ACT_CLIMAXES)) {
    for (const bossId of new Set(ACT_CLIMAXES[regionId].rooms.flatMap((r) => (r.boss ? [r.boss] : [])))) {
      const rig = openRoom(regionId, 'boss', (c) => c.boss === bossId);
      const { world } = rig;
      run(rig, 0.2);
      const boss = world.getLivingBoss();
      assert.ok(boss, bossId);
      assert.equal(world.room.isBossRoom, true);
      assert.equal(areRegionDoorsHeld(world), true, `${bossId}: a door is open`);
      assert.ok(Math.hypot(boss.x - world.room.width / 2, boss.y - world.room.height / 2) < 260, `${bossId} far from the middle`);
      const hadShortcuts = [...world.runtime.worldRegion!.unlockedShortcuts];
      for (let i = 0; i < 40 && rig.clears.length === 0; i++) { killAll(world); run(rig, 0.4); }
      assert.deepEqual(rig.clears, [false], `${bossId} must not close the act`);
      assert.equal(world.room.isBossRoom, false);
      assert.deepEqual(world.runtime.worldRegion!.unlockedShortcuts, hadShortcuts, `${bossId} conquers nothing`);
      run(rig, 14);
      assert.ok(rig.said.has(MID_BOSS_STORY[bossId].memory), `${bossId}: ${[...rig.said].join(' | ')}`);
    }
  }
});

test('Marga Soler fights with her body and the floor: no projectile and no beam in any of her attacks', () => {
  const rig = openRoom('tronoAct5', 'boss', (c) => c.boss === 'marga_soler');
  run(rig, 0.2);
  const { world } = rig;
  const boss = world.getLivingBoss()!;
  const seen = new Set<string>();
  for (const phase of [1, 2, 3] as const) {
    boss.bossPhase = phase;
    boss.hp = Math.round(boss.maxHp * (phase === 1 ? 1 : phase === 2 ? 0.6 : 0.3));
    for (let i = 0; i < 60 * 14; i++) {
      world.player.hp = world.player.maxHp;
      // Whoever stands still gets a lance of the room itself, not hers.
      world.player.x = world.room.width / 2 + Math.cos(i / 70) * 420;
      world.player.y = world.room.height / 2 + Math.sin(i / 70) * 300;
      world.roomElapsedTime += DT;
      updateEnemyAISystem(world, new InputManager().pointer, DT);
      if (boss.attackState === 'windup') seen.add(`${phase}:${boss.bossPatternIndex % 2}`);
      world.mortarTelegraphs = world.mortarTelegraphs.filter((m) => (m.timer -= DT) > 0);
    }
  }
  assert.equal(seen.size, 6, [...seen].join(', '));
  world.projectiles.forEachActive((p) => assert.fail(JSON.stringify(p)));
  assert.equal(world.bossBeams.length, 0);
  assert.ok(BOSS_PATTERN_REGISTRY.marga_soler);
});

test('siege: they keep coming through the doors, and it ends when nobody is left to come', () => {
  const rig = openRoom('crucible_region_1', 'siege');
  run(rig, 0.2);
  let total = 0;
  const known = new Set<number>();
  for (let i = 0; i < 200 && rig.clears.length === 0; i++) {
    for (const e of rig.world.enemies) if (!known.has(e.id)) { known.add(e.id); total += 1; }
    killAll(rig.world);
    run(rig, 0.3);
  }
  assert.equal(total, CLIMAX_RULES.siege.waves.reduce((a, b) => a + b, 0));
  assert.deepEqual(rig.clears, [false]);
});

test('flight: only the door behind is shut, the crowd never passes its limit and getting out counts', () => {
  for (const regionId of ['crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5']) {
    const rig = openRoom(regionId, 'flight');
    const { world, plan } = rig;
    run(rig, 0.3);
    let most = 0;
    run(rig, 18, () => { most = Math.max(most, world.livingEnemyCount()); });
    assert.ok(most >= 9 && most <= CLIMAX_RULES.flight.maxAlive + 3, `${regionId}: ${most} at once`);
    assert.equal(rig.clears.length, 0);
    const { sector, state } = getActiveWorldRegion(world)!;
    const entry = findEntryGate(world, sector)!;
    const stand = (g: { x: number; y: number; width: number; height: number }): void => {
      world.player.x = g.x + g.width / 2;
      world.player.y = g.y + g.height / 2;
      run(rig, 0.1);
    };
    stand(entry);
    assert.equal(world.runtime.worldRegion!.activeSectorId, plan.sectorId, 'the way back is full of them');
    const out = sector.gates.find((g) => g !== entry && !g.lockKey)!;
    stand(out);
    assert.equal(world.runtime.worldRegion!.activeSectorId, out.targetSectorId, regionId);
    assert.ok(state.clearedZoneIds.includes(plan.zoneId));
    assert.deepEqual(rig.clears, [false]);
  }
});

test('flight: whoever stays and kills them all also ends it', () => {
  const rig = openRoom('tronoAct5', 'flight');
  for (let i = 0; i < 120 && rig.clears.length === 0; i++) { run(rig, 0.5); killAll(rig.world); }
  assert.deepEqual(rig.clears, [false]);
});

test('quiet: nobody comes, something knocks twice behind the wall and the door opens by itself', () => {
  const rig = openRoom('crucible_region_1', 'quiet');
  let knocks = 0;
  rig.world.bus.on('wallKnock', () => { knocks += 1; });
  run(rig, 1);
  assert.equal(rig.world.livingEnemyCount(), 0);
  assert.equal(areRegionDoorsHeld(rig.world), true);
  run(rig, CLIMAX_RULES.quiet.holdSec);
  assert.deepEqual(rig.clears, [false]);
  assert.equal(knocks, 2);
  assert.equal(areRegionDoorsHeld(rig.world), false);
});

test('stalk and duel leave Act 1 when somebody plays alone', () => {
  const stalk = openRoom('voltaic_sanctum_2', 'stalk');
  assert.ok(isStalkRoom(stalk.world));
  run(stalk, 0.2);
  assert.ok(stalk.world.enemies.length >= 1 && stalk.world.enemies.every((e) => e.lurk));
  const duel = openRoom('cenizasAct4', 'duel');
  assert.ok(isDuelRoom(duel.world));
  run(duel, 0.2);
  assert.ok(duel.world.enemies.length >= 1 && duel.world.enemies.every((e) => e.duel));
});

test('rescue: somebody lies there, bleeds while the others shoot and can be helped before it is over', () => {
  const rescue = (): Rig => openRoom('cenizasAct4', 'rescue');
  const left = rescue();
  run(left, 0.2);
  assert.ok(getActiveWounded(left.world), 'nobody on the floor');
  const tick = (rig: Rig, seconds: number): void => { for (let t = 0; t < seconds; t += DT) updateWoundedSystem(rig.world, DT); };
  tick(left, CLIMAX_RULES.rescue.bleedSec + 1);
  assert.equal(getActiveWounded(left.world)!.fate, 'dead');

  const helped = rescue();
  run(helped, 0.2);
  tick(helped, 5);
  const w = getActiveWounded(helped.world)!;
  helped.world.player.x = w.x + 20;
  helped.world.player.y = w.y;
  getPlayerMedkitState(helped.world, helped.world.player).charges = 1;
  assert.ok(helped.world.livingEnemyCount() > 0);
  assert.equal(beginWoundedCare(helped.world), true);
  tick(helped, WOUNDED_RULES.bandageSec + 0.1);
  assert.equal(getActiveWounded(helped.world)!.fate, 'tended');
  for (const seed of SEEDS.slice(0, 20)) {
    for (const [regionId] of Object.entries(ACT_CLIMAXES)) {
      const region = resolveRegionForOuting(getBaseWorldRegionById(regionId)!, seed);
      for (const c of planActClimaxes(regionId, seed)) if (c.kind === 'rescue') assert.ok(planWounded(region.sectorById[c.sectorId], seed), `${c.sectorId} ${seed}`);
    }
  }
});

test('whoever did not come leaves something in the room, and it is said once', () => {
  let rooms = 0;
  for (const regionId of Object.keys(ACT_CLIMAXES)) {
    for (const seed of SEEDS.slice(0, 12)) {
      const region = resolveRegionForOuting(getBaseWorldRegionById(regionId)!, seed);
      for (const c of planActClimaxes(regionId, seed)) {
        if (!c.boss) continue;
        const trace = planBossTrace(regionId, region.sectorById[c.sectorId]);
        if (c.kind === 'boss') assert.equal(trace, null, `${c.sectorId}: the boss and its remains at once`);
        else { rooms += 1; assert.equal(trace?.bossId, c.boss, `${c.sectorId} ${seed}: no trace`); }
      }
    }
  }
  assert.ok(rooms > 60);
  const rig = openRoom('cenizasAct4', 'duel', (c) => c.boss === 'voltaic_judge');
  const { sector, state } = getActiveWorldRegion(rig.world)!;
  state.clearedZoneIds.push(rig.plan.zoneId);
  state.triggeredZoneIds.push(rig.plan.zoneId);
  const trace = planBossTrace(state.regionId, sector)!;
  rig.world.player.x = trace.x;
  rig.world.player.y = trace.y + 40;
  run(rig, 12);
  assert.ok(rig.said.has(MID_BOSS_STORY.voltaic_judge.trace));
  assert.equal(isStoryTalking(rig.world), false);
  assert.equal(state.usedInteractableIds.filter((id) => id.startsWith('rastro:')).length, 1);
});

test('outside the campaign the rooms fight as they always did', () => {
  const seed = SEEDS.find((s) => planActClimaxes('crucible_region_1', s).some((c) => c.kind === 'boss' && c.sectorId === 'foundry_watch'))!;
  const world = new World(new EventBus<GameEvents>(), seed);
  enterWorldRegion(world, 'crucible_region_1', 'foundry_watch', undefined, seed);
  updateWorldRegionRuntime(world, DT);
  assert.equal(world.getLivingBoss(), null);
  assert.ok(world.livingEnemyCount() > 2);
  assert.equal(isClimaxPending(world, world.runtime.worldRegion!), false);
  assert.ok(getWorldRegionById('crucible_region_1'));
});
