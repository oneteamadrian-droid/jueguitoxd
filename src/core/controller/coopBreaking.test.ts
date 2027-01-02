import assert from 'node:assert/strict';
import test from 'node:test';
import { getCompanion } from '../../systems/companions';
import { isCompanionLost } from '../../systems/companionFate';
import { getLine } from '../../systems/lineSoldierTypes';
import { getStoryMarkers } from '../../systems/story/storyBeatDriver';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { ensureAct4StoryState } from '../../systems/act4StorySystem';
import { DEPOSITO_ASSAULTS, FALSE_VOICE_ROOM } from '../../data/deposito';
import { TwoMachines } from '../coopRig/twoMachines.testkit';
import { hasStoryFact, recordStoryFact, type StoryFactId } from '../narrative/storyFacts';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest, updateNarrativeMemory } from '../save/worldSaveStore';
import type { Vec2 } from '../types';
import type { World } from '../World';
import type { CampaignActId } from '../../data/campaignActs';
import type { ControllerState } from './controllerState';
import { enterWorldRegionInController } from './controllerWorldRegion';

const ROADS: readonly StoryFactId[] = ['inter.diques.done', 'inter.cal.done', 'inter.pozo.done'];
const launch = async (seed: string, actId: CampaignActId, before: (world: World) => void): Promise<TwoMachines> => {
  const rig = await TwoMachines.open(seed, { host: (m) => { resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100)); before(m.ctrl.world); } });
  rig.tap('host', 'Escape');
  rig.host.ctrl.launchExpeditionFromHub(actId);
  rig.steps(6);
  return rig;
};
const enter = (rig: TwoMachines, regionId: string, room: string): void => {
  enterWorldRegionInController(rig.host.ctrl, (rig.host.ctrl as unknown as { state: ControllerState }).state, regionId, room);
  rig.steps(6);
};
const open = async (seed: string, room: string, ...facts: StoryFactId[]): Promise<TwoMachines> => {
  const rig = await launch(seed, 'act_4_ashes', (world) => { for (const f of [...ROADS, ...facts]) recordStoryFact(world, f); });
  ensureAct4StoryState(rig.host.ctrl.world).warningDecisions.fake_kael_voice = 'believe';
  enter(rig, 'cenizasAct4', room);
  return rig;
};
const put = (rig: TwoMachines, slot: number, at: Vec2): void => {
  Object.assign(rig.host.ctrl.world.getPlayerBySlot(slot)!, { x: at.x, y: at.y, prevX: at.x, prevY: at.y, vx: 0, vy: 0 });
};
const wait = (rig: TwoMachines, seconds: number, each: () => void, until = (): boolean => false): void => {
  for (let i = 0; i < seconds * 60 && !until(); i++) { each(); rig.step(); }
};
const has = (fact: StoryFactId): boolean => hasStoryFact(getNarrativeMemory(), fact);
/** What is on the guest's own screen. */
const guestSees = (rig: TwoMachines) => rig.guest((m) => {
  const { line, companions } = m.ctrl.world.runtime;
  return {
    props: (line?.props ?? []).map((p) => ({ kind: p.kind, amount: p.amount })),
    companions: (companions?.field ?? []).map((c) => ({ id: c.id, up: c.up, lit: c.lit, wound: c.wound.state })),
  };
});

test('Two people under the tower: the guest sees it lean and fall, and only Tres relieves her', async () => {
  const rig = await open('TORRE', 'cenizas_l6_deposito', 'act2.nadir.joined');
  try {
    const { world } = rig.host.ctrl;
    const spots = [{ x: 8.5 * 64, y: 9.8 * 64 }, { x: 7.6 * 64, y: 10.6 * 64 }];
    const stay = (): void => {
      for (const p of world.players) { p.hp = p.maxHp; p.invulnTimer = 1; }
      const her = getCompanion(world, 'nadir');
      if (her) her.wound.aguante = 6;
      spots.forEach((at, slot) => put(rig, slot, at));
    };
    let isLast = false;
    wait(rig, 150, () => {
      stay();
      // Somebody of the last assault has to be left, or the room ends and Kael relieves her.
      if (isLast) for (const e of world.enemies) e.hp = e.maxHp = 1e6;
      isLast ||= world.encounter.bossTaunt === DEPOSITO_ASSAULTS[DEPOSITO_ASSAULTS.length - 1].order;
      if (getCompanion(world, 'nadir')?.up && !isLast) world.enemies.length = 0;
    }, () => Boolean(getLine(world)?.towerBreak));
    assert.ok(getLine(world)!.towerBreak);
    wait(rig, 0.4, stay);
    const leaning = guestSees(rig);
    assert.ok(leaning.props.some((p) => p.kind === 'tower' && p.amount > 0 && p.amount < 1));
    assert.ok(leaning.companions.some((c) => c.id === 'nadir' && c.up));
    const mark = getStoryMarkers(world).find((m) => m.beatId === 'deposito_tower_break' && m.choiceId!.startsWith('relieve'))!;
    spots[1] = mark;
    wait(rig, 0.1, stay);
    for (const p of world.players) p.invulnTimer = 30;
    rig.hold('guest', 'KeyE', 340);
    assert.ok(!has('act4.nadir.relieved'), 'a guest holds the floor for her, and does not give the order');
    getLine(world)!.towerBreak!.left = 20;
    [spots[0], spots[1]] = [mark, { x: 8.5 * 64, y: 9.8 * 64 }];
    wait(rig, 0.1, stay);
    for (const p of world.players) p.invulnTimer = 30;
    rig.hold('host', 'KeyE', Math.ceil(mark.holdSec! * 60) + 12);
    assert.ok(has('act4.nadir.relieved'));
    wait(rig, 4, stay);
    const fallen = guestSees(rig);
    assert.ok(fallen.props.some((p) => p.kind === 'tower' && p.amount === 1));
    assert.ok(fallen.companions.some((c) => c.id === 'nadir' && !c.up));
  } finally {
    await rig.close();
  }
});

test('Two people among the nine: the guest holds him up, and sees the lantern that is left', async () => {
  const rig = await open('NUEVE', FALSE_VOICE_ROOM, 'act3.anhel.joined', 'act4.watch.enlisted');
  try {
    const { world } = rig.host.ctrl;
    const { sector, state } = getActiveWorldRegion(world)!;
    for (const z of sector.encounterZones) { state.clearedZoneIds.push(z.zoneId); state.triggeredZoneIds.push(z.zoneId); }
    state.activeEncounterZoneId = null;
    world.enemies.length = 0;
    const safe = (): void => { for (const p of world.players) { p.hp = p.maxHp; p.invulnTimer = 1; } };
    const stand = () => world.runtime.companions?.stand;
    wait(rig, 30, () => { safe(); world.enemies.length = 0; }, () => stand()?.phase === 'names');
    const him = getCompanion(world, 'anhel')!;
    wait(rig, 8, () => { safe(); him.wound.aguante = 6; }, () => world.enemies.length >= 3);
    rig.steps(6);
    assert.ok(rig.guest((m) => m.ctrl.world.enemies.length) >= 3, 'the same dead for both');
    world.enemies.length = 0;
    Object.assign(him.wound, { state: 'wounded', aguante: 0, retireTimer: 8, coverProgress: 0 });
    wait(rig, 4, () => { safe(); put(rig, 0, { x: him.x + 400, y: him.y }); put(rig, 1, { x: him.x + 20, y: him.y }); world.enemies.length = 0; }, () => him.wound.state === 'active');
    assert.equal(him.wound.state, 'active');
    Object.assign(him.wound, { state: 'wounded', aguante: 0, retireTimer: 1, coverProgress: 0 });
    wait(rig, 2, () => { safe(); for (const slot of [0, 1]) put(rig, slot, { x: him.x + 400, y: him.y }); });
    assert.ok(isCompanionLost(getNarrativeMemory(), 'anhel'));
    const seen = guestSees(rig);
    assert.deepEqual(seen.companions, []);
    assert.ok(seen.props.some((p) => p.kind === 'lantern'));
  } finally {
    await rig.close();
  }
});

test('Two people before the same echo: he calls one and then the other by their name, and the guest can let him rest', async () => {
  const rig = await launch('LISTA', 'act_2_crucible', (world) => {
    for (const f of ROADS) recordStoryFact(world, f);
    updateNarrativeMemory({ fallenAllies: ['anhel'] });
  });
  try {
    const { world } = rig.host.ctrl;
    world.runtime.fallenEcho!.targetEligibleRoom = 0;
    enter(rig, 'crucible_region_1', 'ruined_courtyard');
    const echo = () => world.enemies.find((e) => e.fallenEchoAllyId === 'anhel' && !e.dying);
    const safe = (): void => { for (const p of world.players) { p.hp = p.maxHp; p.invulnTimer = 1; } };
    wait(rig, 6, safe, () => Boolean(echo()));
    const him = echo()!;
    getActiveWorldRegion(world)!.state.activeEncounterWaves = null;
    const called = new Set<string>();
    const seen = new Set<string>();
    wait(rig, 14, () => {
      safe();
      world.enemies = world.enemies.filter((e) => e.fallenEchoAllyId);
      put(rig, 0, { x: him.x + 150, y: him.y });
      put(rig, 1, { x: him.x - 150, y: him.y });
      for (const c of world.runtime.fallenEcho!.pendingCharges) called.add(c.name!);
      for (const name of rig.guest((m) => (m.ctrl.world.runtime.fallenEcho?.pendingCharges ?? []).map((c) => c.name ?? ''))) seen.add(name);
    }, () => seen.has('Ana') && seen.has('Leo'));
    for (const name of ['Sivane', 'Efrén', 'Ana', 'Leo']) assert.ok(called.has(name) && seen.has(name), `${name} is on both screens`);
    assert.equal(rig.guest((m) => m.ctrl.world.enemies.find((e) => e.fallenEchoAllyId)?.fallenEchoAllyId), 'anhel');
    world.damageEnemy(him, 1e6, 1, 0, false);
    for (const p of world.players) p.invulnTimer = 30;
    put(rig, 0, { x: him.x + 400, y: him.y });
    put(rig, 1, { x: him.x + 40, y: him.y });
    rig.steps(4);
    rig.hold('guest', 'KeyE', 90);
    assert.deepEqual(getNarrativeMemory().restedNames, ['anhel']);
    rig.steps(8);
    assert.equal(rig.guest((m) => m.ctrl.world.enemies.some((e) => e.fallenEchoAllyId)), false);
  } finally {
    await rig.close();
  }
});
