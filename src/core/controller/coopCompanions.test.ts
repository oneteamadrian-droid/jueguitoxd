import assert from 'node:assert/strict';
import test from 'node:test';
import { NADIR_RULES } from '../../data/companions';
import { createEnemy } from '../../entities/Enemy';
import { getCompanion } from '../../systems/companions';
import { isRainingOn, isUnderRoof } from '../../systems/corrosiveRain';
import { getStoryMarkers } from '../../systems/story/storyBeatDriver';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { TwoMachines } from '../coopRig/twoMachines.testkit';
import { recordStoryFact, type StoryFactId } from '../narrative/storyFacts';
import { createDefaultWorldSaveV2, resetWorldSaveV2CacheForTest } from '../save/worldSaveStore';
import type { Vec2 } from '../types';
import type { ControllerState } from './controllerState';
import { enterWorldRegionInController } from './controllerWorldRegion';

const stateOf = (rig: TwoMachines): ControllerState => (rig.host.ctrl as unknown as { state: ControllerState }).state;
const FACTS: readonly StoryFactId[] = ['inter.diques.done', 'inter.cal.done', 'inter.pozo.done', 'act2.nadir.joined', 'act3.anhel.joined', 'act4.leal.spared'];

const openAct4 = async (): Promise<TwoMachines> => {
  const rig = await TwoMachines.open('LLUVIA', { host: (m) => { resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100)); for (const f of FACTS) recordStoryFact(m.ctrl.world, f); } });
  rig.tap('host', 'Escape');
  rig.host.ctrl.launchExpeditionFromHub('act_4_ashes');
  rig.steps(6);
  return rig;
};

const put = (rig: TwoMachines, slot: number, at: Vec2): void => {
  Object.assign(rig.host.ctrl.world.getPlayerBySlot(slot)!, { x: at.x, y: at.y, prevX: at.x, prevY: at.y, vx: 0, vy: 0 });
};
/** Steps with both of them where they are, in an empty room that is already won. */
const wait = (rig: TwoMachines, seconds: number, spots: readonly Vec2[], keep: readonly number[] = []): void => {
  const { world } = rig.host.ctrl;
  for (let i = 0; i < seconds * 60; i++) {
    const { sector, state } = getActiveWorldRegion(world)!;
    for (const z of sector.encounterZones) if (!state.clearedZoneIds.includes(z.zoneId)) state.clearedZoneIds.push(z.zoneId);
    state.activeEncounterZoneId = null;
    world.enemies = world.enemies.filter((e) => keep.includes(e.id));
    spots.forEach((at, slot) => put(rig, slot, at));
    rig.step();
  }
};
const guestCompanions = (rig: TwoMachines) => rig.guest((m) => m.ctrl.world.runtime.companions?.field.map((c) => (
  { id: c.id, x: c.x, y: c.y, lit: c.lit, state: c.wound.state, aguante: c.wound.aguante })) ?? null);

test('Two people under the rain of Act 4, with Nadir and Anhel: both see them, both get wet, and who decides is Tres', async () => {
  const rig = await openAct4();
  try {
    const { world } = rig.host.ctrl;
    enterWorldRegionInController(rig.host.ctrl, stateOf(rig), 'cenizasAct4', 'cenizas_l1_trinchera_caidos');
    rig.steps(6);
    const { sector } = getActiveWorldRegion(world)!;
    const cell = (x: number, y: number): Vec2 => ({ x: (x + 0.5) * sector.tileSize, y: (y + 0.5) * sector.tileSize });
    const dry = cell(2, 9);
    const wet = cell(7, 9);
    assert.deepEqual([isUnderRoof(sector, dry.x, dry.y), isUnderRoof(sector, wet.x, wet.y)], [true, false]);

    for (const p of world.players) { p.hp = p.maxHp = 6; p.invulnTimer = 0; }
    wait(rig, 6, [dry, wet]);
    assert.equal(world.players[0].hp, 6, 'under the roof nothing falls');
    assert.ok(world.players[1].hp <= 4, `the guest in the open has ${world.players[1].hp}`);
    assert.equal(rig.guest((m) => m.ctrl.world.getLocalPlayer().hp), world.players[1].hp, 'and sees it');
    assert.equal(rig.guest((m, at) => tools.isRainingOn(m.ctrl.world, at), wet), isRainingOn(world, wet), 'the same roofs on both machines');

    const seen = guestCompanions(rig)!;
    assert.deepEqual(seen.map((c) => [c.id, c.lit]), [['nadir', false], ['anhel', true]]);
    assert.equal(rig.guest((m) => m.ctrl.world.seed), world.seed, 'so the lantern reads the same names on both machines');
    for (const c of seen) {
      const real = getCompanion(world, c.id)!;
      assert.ok(Math.hypot(real.x - c.x, real.y - c.y) < 40, `${c.id} is where the host has them`);
    }

    // She covers whoever is near: the guest, and it is the guest who pays.
    const guest = world.players[1];
    guest.hp = guest.maxHp = 60;
    guest.unlockedWeapons = ['flick'];
    guest.activeWeapon = 'flick';
    guest.mana = guest.maxMana;
    const nadir = getCompanion(world, 'nadir')!;
    Object.assign(nadir, { x: wet.x, y: wet.y, post: null });
    const foe = createEnemy(world.allocId(), 'sniper', cell(12, 9), 1, world.rng, {});
    Object.assign(foe, { hp: 1e6, maxHp: 1e6, faction: 'marea', stunTimer: 1e6, baseSpeed: 0, speed: 0 });
    world.enemies.push(foe);
    rig.guest((m) => void m.sounds.splice(0));
    const cheapest = { host: world.players[0].mana, guest: guest.mana };
    let low = guest.mana;
    for (let i = 0; i < 6 * 60; i++) { wait(rig, 1 / 60, [dry, wet], [foe.id]); low = Math.min(low, guest.mana); }
    assert.ok(nadir.shots > 0);
    assert.ok(low <= cheapest.guest - NADIR_RULES.manaCost, 'the guest paid');
    assert.ok(rig.guest((m) => m.sounds.splice(0)).includes('playSniperShot'), 'and hears her');

    nadir.wound.aguante = 0;
    nadir.wound.state = 'wounded';
    rig.steps(4);
    assert.equal(guestCompanions(rig)!.find((c) => c.id === 'nadir')!.state, 'wounded');
    Object.assign(nadir, { x: wet.x, y: wet.y });
    wait(rig, 4.5, [dry, wet], [foe.id]);
    assert.equal(guestCompanions(rig)!.find((c) => c.id === 'nadir')!.state, 'active', 'the guest can cover her until she is up');

    enterWorldRegionInController(rig.host.ctrl, stateOf(rig), 'cenizasAct4', 'cenizas_r2_puesto_lluvia');
    rig.steps(12);
    const mark = getStoryMarkers(world).find((m) => m.choiceId === 'swap_nadir' && m.beatId === 'refuge_goran_leal')!;
    put(rig, 1, mark);
    put(rig, 0, { x: mark.x + 260, y: mark.y });
    rig.steps(3);
    rig.hold('guest', 'KeyE', 110);
    assert.deepEqual(world.runtime.companions!.field.map((c) => c.id), ['nadir', 'anhel'], 'a guest does not choose who comes');
    put(rig, 0, mark);
    rig.steps(3);
    rig.hold('host', 'KeyE', 110);
    rig.steps(4);
    assert.deepEqual(guestCompanions(rig)!.map((c) => c.id), ['anhel', 'goran_leal']);
  } finally {
    await rig.close();
  }
});
