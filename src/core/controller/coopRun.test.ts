import assert from 'node:assert/strict';
import test from 'node:test';
import { getCoopScaling } from '../config';
import { CAMPAIGN_ACTS } from '../../data/campaignActs';
import { createEnemy } from '../../entities/Enemy';
import { EventBus } from '../../engine/EventBus';
import { enterWorldRegion, updateWorldRegionRuntime } from '../../systems/worldRegionRuntime';
import { TwoMachines } from '../coopRig/twoMachines.testkit';
import { getCityHubState } from '../hub/cityHubState';
import { getWorldRegionById } from '../worldRegion/ldtkLoader';
import type { GameEvents } from '../types';
import { World } from '../World';
import type { ControllerState } from './controllerState';
import { enterWorldRegionInController } from './controllerWorldRegion';

const stateOf = (rig: TwoMachines): ControllerState => (rig.host.ctrl as unknown as { state: ControllerState }).state;

const enterAct = (rig: TwoMachines, order: number): void => {
  const region = getWorldRegionById(CAMPAIGN_ACTS[order - 1].worldRegionId!)!;
  enterWorldRegionInController(rig.host.ctrl, stateOf(rig), region.regionId, region.sectors[0].id);
  rig.steps(6);
  rig.host.ctrl.world.enemies.length = 0;
  for (const p of rig.host.ctrl.world.players) p.invulnTimer = 999;
};

const open = async (seed: string, graceMs?: number): Promise<TwoMachines> => {
  const rig = await TwoMachines.open(seed, graceMs === undefined ? undefined : { graceMs });
  rig.tap('host', 'Escape');
  return rig;
};

const progress = (rig: TwoMachines, who: 'host' | 'guest') => {
  const read = (m: TwoMachines['host']) => {
    const p = m.ctrl.world.rpgProfile;
    const runes = Object.values(p.runeInventory ?? {}).reduce((a, b) => a + (b ?? 0), 0);
    return { xp: p.totalXp, level: p.level, slag: p.craftMaterials.slag_shard ?? 0, gear: p.gearInventory.length, runes, ballistic: p.masteries.ballistic.kills };
  };
  return who === 'host' ? read(rig.host) : rig.guest(read);
};

/** Somebody falls, and `slot` is who did it. */
const kill = (rig: TwoMachines, slot: number, kind: { isElite?: boolean; boss?: boolean }): void => {
  const { world } = rig.host.ctrl;
  const by = world.getPlayerBySlot(slot)!;
  const e = createEnemy(world.allocId(), kind.boss ? 'boss' : 'swarmer', { x: by.x + 60, y: by.y }, 2, world.rngs.ai, { isElite: kind.isElite, playerCount: 2, ...(kind.boss ? { bossArchetype: 'iron_warden' as const } : {}) });
  e.hp = 1; e.maxShield = e.shield = 0;
  world.enemies.push(e);
  world.withPlayer(by, () => world.damageEnemy(e, 99_999, 0, 0, false));
  rig.steps(30);
  world.enemies.length = 0;
};

test('What the group kills teaches both, and what one picks up is theirs', async () => {
  const rig = await open('OFICIO');
  try {
    enterAct(rig, 2);
    const before = { host: progress(rig, 'host'), guest: progress(rig, 'guest') };
    for (let i = 0; i < 6; i++) kill(rig, 1, {});
    let host = progress(rig, 'host');
    let guest = progress(rig, 'guest');
    assert.ok(guest.xp > before.guest.xp, 'the guest learns');
    assert.equal(guest.xp - before.guest.xp, host.xp - before.host.xp, 'and as much as the host');
    assert.equal(guest.ballistic - before.guest.ballistic, 6, 'the weapon that killed is theirs');
    assert.equal(host.ballistic, before.host.ballistic);

    kill(rig, 1, { isElite: true });
    assert.ok(progress(rig, 'guest').slag > guest.slag, 'an elite leaves it to whoever brought it down');
    assert.equal(progress(rig, 'host').slag, host.slag);

    host = progress(rig, 'host');
    guest = progress(rig, 'guest');
    kill(rig, 0, { boss: true });
    for (const who of ['host', 'guest'] as const) {
      const was = who === 'host' ? host : guest;
      const now = progress(rig, who);
      assert.ok(now.gear > was.gear && now.slag > was.slag && now.runes > was.runes, `a boss leaves something for the ${who}`);
    }
  } finally {
    await rig.close();
  }
});

test('Each one goes up with their own numbers', async () => {
  const rig = await TwoMachines.open('NIVEL', {
    guest: (m) => { m.ctrl.world.rpgProfile = tools.updateCachedRpgProfile({ ...m.ctrl.world.rpgProfile, level: 6, attributes: { ...m.ctrl.world.rpgProfile.attributes, vigor: 8 } }); },
  });
  rig.tap('host', 'Escape');
  try {
    enterAct(rig, 1);
    const { world } = rig.host.ctrl;
    const maxHp = world.players.map((p) => p.maxHp);
    assert.ok(maxHp[1] > maxHp[0], 'the guest came with more life');
    for (let i = 0; i < 4; i++) kill(rig, 0, { boss: true });
    assert.ok(world.rpgProfile.level > 1, 'the host goes up');
    assert.ok(world.players[1].maxHp >= maxHp[1], 'and does not take the guest’s life away');
    const level = progress(rig, 'guest').level;
    assert.equal(world.squadRoster[1].loadout!.level, level, 'the host fights with what the guest is now');
  } finally {
    await rig.close();
  }
});

test('A pulled cable: nobody waits for them, nothing hurts them, and they come back as they left', async () => {
  const rig = await open('CABLE');
  try {
    enterAct(rig, 2);
    const { world } = rig.host.ctrl;
    const guest = world.getPlayerBySlot(1)!;
    guest.hp = 2;
    guest.relics = { swift_boots: 1 } as never;
    rig.steps(4);
    rig.cut();
    rig.steps(4);
    assert.deepEqual(world.players.map((p) => p.slot), [0], 'the body is not in the place');
    assert.equal(world.playerCount, 2, 'and the fight is still for two');
    // The host goes on to another room meanwhile.
    enterAct(rig, 3);
    rig.seconds(20);
    await rig.mend();
    assert.deepEqual(world.players.map((p) => p.slot), [0, 1]);
    const back = world.getPlayerBySlot(1)!;
    assert.equal(back.hp, 2);
    assert.ok(back.relics.swift_boots);
    assert.ok(Math.hypot(back.x - world.players[0].x, back.y - world.players[0].y) < 120, 'beside Tres');
    const seen = rig.guest((m) => ({ region: m.ctrl.getSnapshot().worldRegion?.regionId, me: m.ctrl.world.getLocalPlayer().slot, all: m.ctrl.world.players.length }));
    assert.deepEqual(seen, { region: world.runtime.worldRegion!.regionId, me: 1, all: 2 }, 'in the room where the squad is now');
    const x = back.x;
    rig.hold('guest', 'KeyD', 20);
    assert.ok(back.x > x, 'and it is their hand again');
  } finally {
    await rig.close();
  }
});

test('Whoever does not come back leaves no body behind, nor in the next outing', async () => {
  const rig = await open('ADIOS', 300);
  try {
    enterAct(rig, 2);
    const { ctrl } = rig.host;
    rig.cut();
    rig.steps(2);
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    rig.steps(4);
    assert.equal(ctrl.world.awayPlayers.length, 0);
    assert.equal(ctrl.world.playerCount, 1);
    ctrl.returnToCityHub();
    rig.steps(4);
    assert.ok(getCityHubState(ctrl.world));
    assert.deepEqual(ctrl.world.players.map((p) => p.slot), [0]);
  } finally {
    await rig.close();
  }
});

test('A guest who is ready at the gate does not take Tres away', async () => {
  const rig = await open('PORTON');
  try {
    rig.guest((m) => m.ctrl.net.sendAction({ type: 'hub_portal_ready' }));
    rig.seconds(5);
    assert.ok(rig.host.ctrl.fsm.is('hub'));
    assert.deepEqual(getCityHubState(rig.host.ctrl.world)!.portal.readySlots, [1]);
    rig.cut();
    rig.steps(2);
    assert.deepEqual(getCityHubState(rig.host.ctrl.world)!.portal.readySlots, []);
  } finally {
    await rig.close();
  }
});


/** Everybody who comes to a fight, wave after wave, with `players` inside. */
function crowdOf(regionId: string, sectorId: string, zoneId: string, players: number, seed: string): number {
  const world = new World(new EventBus<GameEvents>(4), seed);
  world.squadRoster = Array.from({ length: players }, (_, slot) => ({ slot, name: `J${slot}`, appearance: world.appearance }));
  if (players > 1) world.netRole = 'host';
  world.initPlayers();
  enterWorldRegion(world, regionId, sectorId, undefined, seed);
  const zone = getWorldRegionById(regionId)!.sectorById[sectorId].encounterZones.find((z) => z.zoneId === zoneId)!;
  const seen = new Set<number>();
  for (const p of world.players) Object.assign(p, { x: zone.x + zone.width / 2, y: zone.y + zone.height / 2 });
  for (let t = 0; t < 60 * 240; t++) {
    for (const p of world.players) Object.assign(p, { hp: p.maxHp, invulnTimer: 9 });
    updateWorldRegionRuntime(world, 1 / 60);
    for (const e of world.enemies) seen.add(e.id);
    if (t % 30 === 29) world.enemies.length = 0;
    if (world.runtime.worldRegion!.clearedZoneIds.includes(zoneId)) break;
  }
  return seen.size;
}

test('With two, half more come to the fights of every act', () => {
  for (const act of CAMPAIGN_ACTS) {
    const region = getWorldRegionById(act.worldRegionId!)!;
    const total = (players: number): number => region.sectors.reduce((sum, s) => sum + s.encounterZones.filter((z) => !z.bossId)
      .reduce((n, z) => n + ['A1', 'B2', 'C3'].reduce((m, seed) => m + crowdOf(region.regionId, s.id, z.zoneId, players, seed), 0), 0), 0);
    const ratio = total(2) / total(1);
    assert.ok(ratio >= 1.4 && ratio <= 1.6, `act ${act.order}: ${ratio.toFixed(2)}`);
  }
  assert.match(getCoopScaling(2).detail, /^\+50% de hostiles · 1 más ataca a la vez · jefes \+65% de vida$/, 'and the room says it');
});

test('The guest hears the warnings, and each one what is only theirs', async () => {
  const rig = await open('AVISOS');
  try {
    enterAct(rig, 2);
    const heard = () => ({ guest: rig.guest((m) => m.sounds.splice(0)), host: rig.host.sounds.splice(0) });
    const { bus, world } = rig.host.ctrl;
    heard();
    bus.emit('enemyTelegraph', { enemyId: 1, archetype: 'sniper', x: 10, y: 10, tier: 'T2', lockIn: true });
    bus.emit('sluiceDrop', { x: 10 });
    rig.steps(6);
    let now = heard();
    for (const sound of ['playUnifiedTelegraph', 'playSluiceDrop']) assert.ok(now.guest.includes(sound) && now.host.includes(sound), sound);
    for (const slot of [0, 1]) {
      world.withPlayer(world.players[slot], () => { world.players[slot].mana = 0; world.lowManaTextCooldown = 0; world.spendMana(50); });
      rig.steps(6);
      now = heard();
      assert.deepEqual([now.host.includes('playLowMana'), now.guest.includes('playLowMana')], [slot === 0, slot === 1]);
    }
  } finally {
    await rig.close();
  }
});

test('The fight of somebody else’s campaign closes nothing in the guest’s', async () => {
  const rig = await open('AJENA');
  try {
    const book = (): string => rig.guest((m) => {
      const p = m.ctrl.world.rpgProfile;
      return JSON.stringify([p.campaignState, p.activeContracts, p.campaignDecisions, p.factions]);
    });
    const before = book();
    enterAct(rig, 1);
    kill(rig, 0, { isElite: true });
    kill(rig, 1, { boss: true });
    rig.host.ctrl.bus.emit('roomCleared', { roomNumber: 1, floorNumber: 1, isBossRoom: true });
    rig.steps(10);
    assert.equal(book(), before);
  } finally {
    await rig.close();
  }
});
