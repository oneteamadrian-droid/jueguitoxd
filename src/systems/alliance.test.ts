import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { StoryFactId } from '../core/types';
import { addRegionMark } from '../core/worldRegion/regionMarks';
import { DEBT_LINES, DEBT_MARK, DEBT_RULES, QUEUE_LINES, QUEUE_RULES } from '../data/allianceScenes';
import { getPlayerAmmo } from './ammo';
import { queuePlace } from './furnaceQueue';
import { getLine } from './lineSoldierTypes';
import { getPlayerMedkitState } from './medkitSystem';
import { getStoryMarkers } from './story/storyBeatDriver';
import { DT, has, makeRig, place, region, tick, useMarker, withFreshSaves, type Rig } from './story/storySceneRig.testkit';

const given = (...facts: StoryFactId[]): void => void updateNarrativeMemory({ facts: [...getNarrativeMemory().facts, ...facts] });

// ---------------------------------------------------------------- the queue

function atTheQueue(seed: string, facts: readonly StoryFactId[], play: (rig: Rig) => void): void {
  withFreshSaves(() => {
    given(...facts);
    const rig = makeRig(seed);
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_2_crucible');
    tick(rig, 0.3);
    assert.equal(region(rig).sector.id, 'outpost_gate');
    play(rig);
  });
}

const join = (rig: Rig): void => {
  const mark = getStoryMarkers(rig.world).find((m) => m.beatId === 'furnace_queue');
  assert.ok(mark && !mark.locked, 'there is a place at the end of the queue');
  useMarker(rig, mark);
};

/** Stands wherever the place is now. `onBeat` is what he does while the body in front beats. */
function stand(rig: Rig, seconds: number, onBeat: (rig: Rig) => void, until: () => boolean): void {
  for (let t = 0; t < seconds && !until(); t += 0.1) {
    const at = getLine(rig.world)?.props.find((p) => p.id === 'place');
    if (at) place(rig, at.x, at.y);
    if (rig.world.runtime.risingCorpses.length > 0 || rig.world.enemies.length > 0) onBeat(rig);
    tick(rig, 0.1);
  }
}

const cutIt = (rig: Rig): void => {
  const [body] = rig.world.runtime.risingCorpses;
  if (!body) return;
  place(rig, body.x - 40, body.y);
  rig.ctrl.input.setVirtualAim(1, 0, false);
  rig.ctrl.input.triggerVirtualMelee();
};
const fire = (rig: Rig, x: number, y: number): void => {
  rig.ctrl.input.setVirtualAim(x, y, true);
  tick(rig, 0.25);
  rig.ctrl.input.setVirtualAim(x, y, false);
};

for (const [name, facts, water] of [
  ['with no truce behind', [], QUEUE_LINES.water.nobody],
  ['after Teru', ['act1.truce.teru_shot'], QUEUE_LINES.water.teru],
  ['after looking on', ['act1.truce.watched'], QUEUE_LINES.water.watched],
] as const) {
  test(`the queue ${name}: standing in it takes its time, a body beats in front of you, and it is kept`, () => {
    atTheQueue('COLA', facts, (rig) => {
      const line = getLine(rig.world)!;
      assert.equal(line.soldiers.length, QUEUE_RULES.ahead);
      assert.ok(new Set(line.soldiers.map((s) => s.faction)).size === 2, 'both armies');
      join(rig);
      assert.ok(!has('act2.queue.kept'));
      stand(rig, 60, cutIt, () => has('act2.queue.kept'));
      assert.ok(has('act2.queue.kept'));
      assert.ok(rig.said.has(water));
      assert.equal(rig.world.enemies.length, 0, 'whoever was cut did not get up');
      tick(rig, 8);
      assert.ok(getStoryMarkers(rig.world).every((m) => m.beatId !== 'furnace_queue'));
    });
  });
}

test('if you do not cut it, it gets up in the middle of the queue, and shooting it breaks nothing', () => {
  atTheQueue('COLA', [], (rig) => {
    join(rig);
    let risen = 0;
    stand(rig, 90, () => {
      const [e] = rig.world.enemies;
      if (!e) return;
      risen += 1;
      place(rig, e.x - 120, e.y);
      fire(rig, 1, 0);
      if (risen > 12) rig.world.damageEnemy(e, 999, 1, 0, false);
    }, () => has('act2.queue.kept'));
    assert.ok(risen > 0);
    assert.ok(has('act2.queue.kept') && !has('act2.queue.broken'));
  });
});

test('the first shot turns every head, the second breaks it: they fight, the named ones leave and the dead stay', () => {
  atTheQueue('COLA', ['act1.truce.watched'], (rig) => {
    tick(rig, 6);
    fire(rig, -1, 0);
    tick(rig, 0.1);
    assert.ok(!has('act2.queue.broken'));
    assert.equal(rig.world.enemies.length, 0);
    tick(rig, 6);
    assert.ok(rig.said.has(QUEUE_LINES.warned));
    fire(rig, -1, 0);
    tick(rig, 0.2);
    assert.ok(has('act2.queue.broken'));
    assert.equal(rig.world.enemies.length, QUEUE_RULES.turnOnYou);
    assert.ok(getLine(rig.world)!.soldiers.every((s) => s.leaves));
    assert.ok(getLine(rig.world)!.soldiers.some((s) => s.kind === 'yhara'), 'she walks out');
    assert.ok(rig.world.runtime.risingCorpses.length > 0);
    tick(rig, 20);
    assert.equal(getLine(rig.world)!.soldiers.length, 0);
  });
});

test('a round through one of them is no warning', () => {
  atTheQueue('COLA', [], (rig) => {
    const s = getLine(rig.world)!.soldiers[4];
    place(rig, s.x - 220, s.y);
    fire(rig, 1, 0);
    tick(rig, 0.3);
    assert.ok(has('act2.queue.broken'));
  });
});

test('walking past writes nothing, and the queue is still there; with the fire decided it is over', () => {
  atTheQueue('COLA', [], (rig) => {
    rig.ctrl.enterWorldRegion('crucible_region_1', 'ruined_courtyard');
    tick(rig, 0.2);
    assert.equal(rig.world.runtime.line, null);
    assert.ok(!has('act2.queue.kept') && !has('act2.queue.broken'));
    rig.ctrl.enterWorldRegion('crucible_region_1', 'outpost_gate');
    tick(rig, 0.2);
    assert.equal(getLine(rig.world)!.soldiers.length, QUEUE_RULES.ahead);
    given('act2.forge.doused');
    rig.ctrl.enterWorldRegion('crucible_region_1', 'outpost_gate');
    tick(rig, 0.2);
    assert.equal(getLine(rig.world), null);
  });
});

test('whoever broke the truce gets a place for a medkit, and with none there is no place', () => {
  atTheQueue('COLA', ['act1.truce.broken'], (rig) => {
    assert.ok(getLine(rig.world)!.soldiers.some((s) => s.armed));
    const kit = getPlayerMedkitState(rig.world, rig.world.player);
    kit.charges = 0;
    tick(rig, 0.1);
    assert.ok(getStoryMarkers(rig.world).find((m) => m.beatId === 'furnace_queue')!.locked);
    kit.charges = 2;
    tick(rig, 0.1);
    join(rig);
    assert.equal(kit.charges, 1);
    stand(rig, 60, cutIt, () => has('act2.queue.kept'));
    assert.ok(has('act2.queue.kept'));
  });
});

test('your place is on free floor in every plan of the room', () => {
  for (let i = 0; i < 12; i++) atTheQueue(`PLANTA${i}`, [], (rig) => {
    const { sector } = region(rig);
    for (let n = 0; n <= QUEUE_RULES.ahead + 2; n++) {
      const at = queuePlace(sector, n);
      assert.equal(sector.collisionGrid[Math.floor(at.y / 64) * sector.cols + Math.floor(at.x / 64)], 0, `${n}`);
    }
  });
});

// ---------------------------------------------------------------- the debt

function underTheRoof(seed: string, facts: readonly StoryFactId[], play: (rig: Rig) => void): void {
  withFreshSaves(() => {
    given(...facts);
    const rig = makeRig(seed);
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_3_veil');
    tick(rig, 0.3);
    rig.ctrl.enterWorldRegion('voltaic_sanctum_2', 'capacitor_nave');
    const { sector, state } = region(rig);
    state.clearedZoneIds.push(...sector.encounterZones.map((z) => z.zoneId));
    state.triggeredZoneIds.push(...sector.encounterZones.map((z) => z.zoneId));
    for (let t = 0; t < 30 && !rig.said.has(DEBT_LINES.pinned); t += 0.1) tick(rig, 0.1);
    assert.ok(rig.said.has(DEBT_LINES.pinned));
    play(rig);
  });
}

test('the roof falls where you are, they come for you, and the weapon is still yours', () => {
  underTheRoof('NAVE', [], (rig) => {
    const { player } = rig.world;
    const at = { x: player.x, y: player.y };
    rig.ctrl.input.setVirtualMove(1, 0);
    tick(rig, 1);
    assert.ok(Math.hypot(player.x - at.x, player.y - at.y) < 2, 'the legs are caught');
    rig.ctrl.input.setVirtualMove(0, 0);
    rig.ctrl.input.setVirtualAim(0, 1, false);
    tick(rig, 0.2);
    assert.ok(Math.abs(player.aimAngle - Math.PI / 2) < 0.1, 'the aim is not');
    assert.equal(getLine(rig.world)!.soldiers.length, 3);
  });
});

test('if nobody shoots they dig you out, hand the weapon back empty, and keeping one alive settles it', () => {
  underTheRoof('NAVE', [], (rig) => {
    const { world } = rig;
    const { player } = world;
    const ammo = getPlayerAmmo(world, player);
    const weapon = player.activeWeapon;
    const had = ammo.rounds[weapon];
    for (let t = 0; t < 40 && world.enemies.length === 0; t += 0.1) tick(rig, 0.1);
    assert.equal(world.enemies.length, DEBT_RULES.risen);
    if (had) {
      assert.equal(ammo.rounds[weapon], 0);
      assert.ok(world.pickups.some((p) => p.kind.startsWith('ammo_') && p.value === had), 'its rounds are on the floor');
    }
    assert.ok(!has('act3.debt.paid'));
    for (const e of [...world.enemies]) world.damageEnemy(e, 999, 1, 0, false);
    world.runtime.risingCorpses.length = 0;
    tick(rig, 1);
    assert.ok(has('act3.debt.paid'));
    tick(rig, 20);
    assert.equal(getLine(world)!.soldiers.length, 0, 'and they go');
  });
});

test('if the noise takes the three of them there is nobody to be at peace with', () => {
  underTheRoof('NAVE', [], (rig) => {
    const { world } = rig;
    for (let t = 0; t < 40 && world.enemies.length === 0; t += 0.1) tick(rig, 0.1);
    for (const s of getLine(world)!.soldiers) s.wound.state = 'retired';
    tick(rig, 0.1);
    for (const e of [...world.enemies]) world.damageEnemy(e, 999, 1, 0, false);
    world.runtime.risingCorpses.length = 0;
    tick(rig, 4);
    assert.ok(!has('act3.debt.paid') && !has('act3.debt.broken'));
  });
});

test('firing at them from the floor breaks it, and you get out on your own', () => {
  underTheRoof('NAVE', ['act1.truce.broken'], (rig) => {
    const { world } = rig;
    for (let t = 0; t < 30 && !has('act3.debt.broken'); t += DT * 6) {
      const s = getLine(world)!.soldiers[0];
      rig.ctrl.input.setVirtualAim(s.x - world.player.x, s.y - world.player.y, true);
      tick(rig, DT * 6);
    }
    rig.ctrl.input.setVirtualAim(1, 0, false);
    assert.ok(has('act3.debt.broken'));
    assert.equal(world.enemies.length, 3);
    tick(rig, DEBT_RULES.aloneSec + 0.2);
    const { x } = world.player;
    rig.ctrl.input.setVirtualMove(1, 0);
    tick(rig, 0.6);
    rig.ctrl.input.setVirtualMove(0, 0);
    assert.ok(Math.abs(world.player.x - x) > 20, 'the legs are his again');
  });
});

test('it falls once in an outing, and never again once it is settled', () => {
  withFreshSaves(() => {
    const rig = makeRig('NAVE');
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_3_veil');
    rig.ctrl.enterWorldRegion('voltaic_sanctum_2', 'capacitor_nave');
    const { sector, state } = region(rig);
    state.clearedZoneIds.push(...sector.encounterZones.map((z) => z.zoneId));
    addRegionMark(state, DEBT_MARK);
    tick(rig, 12);
    assert.equal(getLine(rig.world), null);
  });
});

test('whoever goes round by the Cloister finds the roof in the Promenade instead, and it falls only once', () => {
  withFreshSaves(() => {
    const rig = makeRig('PASEO');
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_3_veil');
    tick(rig, 0.3);
    const enter = (sectorId: string): void => {
      rig.ctrl.enterWorldRegion('voltaic_sanctum_2', sectorId);
      const { sector, state } = region(rig);
      for (const z of sector.encounterZones) { state.clearedZoneIds.push(z.zoneId); state.triggeredZoneIds.push(z.zoneId); }
    };
    enter('static_promenade');
    for (let t = 0; t < 30 && !has('act3.debt.paid'); t += 0.1) {
      tick(rig, 0.1);
      rig.world.player.hp = rig.world.player.maxHp;
      if (rig.world.enemies.length > 0) rig.world.enemies = [];
    }
    assert.ok(has('act3.debt.paid'));
    tick(rig, 3);
    assert.ok(getStoryMarkers(rig.world).some((m) => m.beatId === 'mirror'), 'the mirror was waiting for it');
    enter('capacitor_nave');
    tick(rig, 5);
    assert.equal(getLine(rig.world), null);
  });
});
