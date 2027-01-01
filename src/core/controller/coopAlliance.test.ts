import assert from 'node:assert/strict';
import test from 'node:test';
import { DEBT_RULES, QUEUE_RULES } from '../../data/allianceScenes';
import { getLine } from '../../systems/lineSoldierTypes';
import { getStoryMarkers } from '../../systems/story/storyBeatDriver';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { TwoMachines } from '../coopRig/twoMachines.testkit';
import { hasStoryFact, recordStoryFact, type StoryFactId } from '../narrative/storyFacts';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../save/worldSaveStore';
import type { Vec2 } from '../types';
import type { ControllerState } from './controllerState';
import { enterWorldRegionInController } from './controllerWorldRegion';

const ROADS: readonly StoryFactId[] = ['inter.diques.done', 'inter.cal.done', 'inter.pozo.done'];
const open = async (seed: string, act: 'act_2_crucible' | 'act_3_veil', ...facts: StoryFactId[]): Promise<TwoMachines> => {
  const rig = await TwoMachines.open(seed, {
    host: (m) => { resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100)); for (const f of [...ROADS, ...facts]) recordStoryFact(m.ctrl.world, f); },
  });
  rig.tap('host', 'Escape');
  rig.host.ctrl.launchExpeditionFromHub(act);
  rig.steps(6);
  return rig;
};
const has = (fact: StoryFactId): boolean => hasStoryFact(getNarrativeMemory(), fact);
const put = (rig: TwoMachines, slot: number, at: Vec2): void => {
  Object.assign(rig.host.ctrl.world.getPlayerBySlot(slot)!, { x: at.x, y: at.y, prevX: at.x, prevY: at.y, vx: 0, vy: 0 });
};
const wait = (rig: TwoMachines, seconds: number, each: () => void, until = (): boolean => false): number => {
  let i = 0;
  for (; i < seconds * 60 && !until(); i++) { each(); rig.step(); }
  return i / 60;
};
/** The line as it is drawn on the guest's own screen. */
const guestLine = (rig: TwoMachines) => rig.guest((m) => {
  const line = m.ctrl.world.runtime.line;
  return line ? {
    soldiers: line.soldiers.map((s) => ({ id: s.id, kind: s.kind, x: s.x, y: s.y, gesture: s.gesture, armed: s.armed })),
    props: line.props.map((p) => ({ id: p.id, kind: p.kind, amount: p.amount })),
  } : null;
});
const assertSameLine = (rig: TwoMachines): void => {
  const real = getLine(rig.host.ctrl.world)!;
  const seen = guestLine(rig)!;
  assert.deepEqual(seen.soldiers.map((s) => [s.id, s.kind, s.armed]), real.soldiers.map((s) => [s.id, s.kind, s.armed]));
  seen.soldiers.forEach((s, i) => assert.ok(Math.hypot(s.x - real.soldiers[i].x, s.y - real.soldiers[i].y) < 40, `${s.id} is where the host has them`));
  assert.deepEqual(seen.props.map((p) => p.id), real.props.map((p) => p.id));
};

test('Two people at the queue of the furnace: the guest sees it, can hold the place, and a round of theirs breaks it', async () => {
  const rig = await open('COLA', 'act_2_crucible', 'act1.truce.watched');
  try {
    const { world } = rig.host.ctrl;
    const line = getLine(world)!;
    assert.equal(line.soldiers.length, QUEUE_RULES.ahead);
    rig.steps(4);
    assertSameLine(rig);

    const mark = getStoryMarkers(world).find((m) => m.beatId === 'furnace_queue')!;
    put(rig, 1, mark);
    put(rig, 0, { x: mark.x - 260, y: mark.y });
    rig.steps(3);
    rig.hold('guest', 'KeyE', 110);
    rig.steps(3);
    assert.ok(getLine(world)!.props.some((p) => p.id === 'place'), 'either of them can ask for the place');
    const before = getLine(world)!.props.find((p) => p.id === 'place')!.amount;
    wait(rig, 1, () => put(rig, 1, getLine(world)!.props.find((p) => p.id === 'place')!));
    assert.ok(getLine(world)!.props.find((p) => p.id === 'place')!.amount > before, 'and stand in it for both');
    assertSameLine(rig);

    // The guest fires at the wall, and then again. Nobody else has touched a trigger.
    const guest = world.getPlayerBySlot(1)!;
    Object.assign(guest, { unlockedWeapons: ['flick'], activeWeapon: 'flick', mana: guest.maxMana });
    const shoot = (): void => {
      rig.guest((m) => m.ctrl.input.setVirtualAim(-1, 0, true));
      rig.steps(14);
      rig.guest((m) => m.ctrl.input.setVirtualAim(-1, 0, false));
      rig.steps(12);
    };
    shoot();
    assert.ok(!has('act2.queue.broken'), 'the first one turns their heads');
    rig.seconds(QUEUE_RULES.warnSec + 0.4);
    shoot();
    assert.ok(has('act2.queue.broken') && !has('act2.queue.kept'));
    assert.ok(world.enemies.length >= QUEUE_RULES.turnOnYou, 'and there are two of you to fight');
    assert.ok(rig.guest((m) => m.ctrl.world.enemies.length) >= QUEUE_RULES.turnOnYou);
  } finally {
    await rig.close();
  }
});

test('Two people under the roof of Act 3: it catches Tres, and the guest who pulls gets them out sooner', async () => {
  const digFor = async (helps: boolean): Promise<number> => {
    const rig = await open('DEUDA', 'act_3_veil');
    try {
      const { world } = rig.host.ctrl;
      enterWorldRegionInController(rig.host.ctrl, stateOf(rig), 'voltaic_sanctum_2', 'capacitor_nave');
      const { sector, state } = getActiveWorldRegion(world)!;
      for (const z of sector.encounterZones) { state.clearedZoneIds.push(z.zoneId); state.triggeredZoneIds.push(z.zoneId); }
      const roof = () => getLine(world)?.props.find((p) => p.id === 'roof');
      const guestAt = (): void => { const r = roof(); if (r) put(rig, 1, { x: r.x + (helps ? 50 : 300), y: r.y }); };
      wait(rig, 30, guestAt, () => (roof()?.amount ?? 0) > 0.05);
      assertSameLine(rig);
      assert.deepEqual(guestLine(rig)!.props.map((p) => p.kind), ['rubble']);
      if (helps) assert.ok(guestLine(rig)!.soldiers.filter((s) => s.gesture === 'work').length >= 2, 'the guest sees their hands under it');
      const spent = wait(rig, 12, guestAt, () => roof()!.amount >= 1);
      if (helps) {
        rig.seconds(6);
        for (const p of world.players) p.invulnTimer = 30;
        assert.ok(world.enemies.length > 0);
        assert.ok(guestLine(rig)!.soldiers.every((s) => s.armed), 'caught in it with you');
        wait(rig, 8, () => { world.enemies.length = 0; }, () => has('act3.debt.paid'));
        assert.ok(has('act3.debt.paid'));
      }
      return spent;
    } finally {
      await rig.close();
    }
  };
  const alone = await digFor(false);
  const helped = await digFor(true);
  assert.ok(helped < alone * 0.85, `${helped.toFixed(1)} s against ${alone.toFixed(1)}`);
  assert.ok(alone <= DEBT_RULES.digSec + 0.5);
});

const stateOf = (rig: TwoMachines): ControllerState => (rig.host.ctrl as unknown as { state: ControllerState }).state;
