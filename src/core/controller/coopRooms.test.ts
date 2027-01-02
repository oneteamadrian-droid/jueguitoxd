import assert from 'node:assert/strict';
import test from 'node:test';
import { WOUNDED_PROMPTS, WOUNDED_RULES } from '../../data/wounded';
import type { Vec2 } from '../types';
import type { World } from '../World';
import { TwoMachines } from '../coopRig/twoMachines.testkit';
import { planWounded } from '../../systems/woundedSystem';
import { CAMPAIGN_ACTS } from '../../data/campaignActs';
import { getPlayerMedkitState } from '../../systems/medkitSystem';
import { getWorldRegionById } from '../worldRegion/ldtkLoader';
import type { ControllerState } from './controllerState';
import { enterWorldRegionInController, launchExpeditionFromHub } from './controllerWorldRegion';

const stateOf = (rig: TwoMachines): ControllerState => (rig.host.ctrl as unknown as { state: ControllerState }).state;

/** The middle of a quiet room, with one thing in it: the guest on top of it and the host far away. */
const standInRoom = (rig: TwoMachines, place: (w: World, at: Vec2) => void, hostToo = false): void => {
  const { ctrl } = rig.host;
  const { world } = ctrl;
  if (!ctrl.fsm.is('playing')) launchExpeditionFromHub(ctrl, stateOf(rig));
  Object.assign(world.runtime, { worldRegion: null, stageGraph: null });
  world.loadBonusRoom();
  Object.assign(world.room, { bonusAltar: null, gashapon: null, challengeObelisk: null, npc: null, weaponDrop: null });
  const at = { x: Math.round(world.room.width / 2), y: Math.round(world.room.height / 2) };
  place(world, at);
  rig.steps(6);
  Object.assign(world.players[0], { x: at.x + (hostToo ? 0 : 300), y: at.y + 20, vx: 0, vy: 0 });
  Object.assign(world.players[1], { x: at.x, y: at.y + 20, vx: 0, vy: 0 });
  world.enemies.length = 0;
  rig.steps(3);
  rig.guest((m) => void m.sounds.splice(0));
  rig.host.sounds.length = 0;
};

const guestSees = (rig: TwoMachines) => rig.guest((m) => {
  const { world } = m.ctrl;
  const isMine = world.modalOwnerSlot === world.localSlot;
  return { phase: m.ctrl.getSnapshot().phase, isMine, choices: world.upgradeChoices.map((c) => c.id), sounds: m.sounds.splice(0) };
});

const open = async (seed: string): Promise<TwoMachines> => {
  const rig = await TwoMachines.open(seed);
  rig.tap('host', 'Escape');
  return rig;
};

const WINDOWS: Readonly<Record<string, (w: World, at: Vec2) => void>> = {
  altar: (w, at) => { w.room.bonusAltar = { ...at, radius: 30, used: false }; },
  dispenser: (w, at) => { w.room.gashapon = { ...at, radius: 30, cost: 10, usesLeft: 3, exploded: false, shakeTimer: 0, lastOutcome: 'none' }; },
  healer: (w, at) => { w.room.npc = { ...at, kind: 'healer', radius: 30, usesLeft: 2 }; },
};

test('In the rooms of an expedition the window is of the guest who opens it', async () => {
  const rig = await open('SALAS');
  try {
    const { ctrl } = rig.host;
    for (const [id, place] of Object.entries(WINDOWS)) {
      ctrl.world.gold = 999;
      standInRoom(rig, place);
      rig.tap('guest', 'KeyE');
      rig.steps(6);
      const seen = guestSees(rig);
      assert.equal(seen.phase, 'upgrade', id);
      assert.ok(seen.isMine && seen.choices.length > 0, `${id}: theirs to choose`);
      assert.ok(seen.sounds.length > 0 && rig.host.sounds.length === 0, `${id}: only they hear it`);
      ctrl.selectUpgrade(seen.choices[0]);
      assert.ok(ctrl.fsm.is('upgrade'), `${id}: the host cannot choose for them`);
      rig.guest((m, pick) => m.ctrl.selectUpgrade(pick), seen.choices[0]);
      rig.steps(6);
      assert.ok(guestSees(rig).sounds.length > 0, `${id}: and their choice sounds to them`);
      for (let i = 0; i < 3 && ctrl.fsm.is('upgrade'); i++) { rig.guest((m) => m.ctrl.skipCursedPact()); rig.steps(4); }
      assert.ok(ctrl.fsm.is('playing'), `${id}: and both go on`);
    }
  } finally {
    await rig.close();
  }
});

test('A weapon on the floor is taken once, and a trial that begins is heard by both', async () => {
  const rig = await open('UNA');
  try {
    const { world } = rig.host.ctrl;
    standInRoom(rig, (w, at) => { w.room.weaponDrop = { ...at, weaponId: 'shotgun', radius: 20, collected: false }; }, true);
    const had = world.players.map((p) => p.unlockedWeapons.length);
    rig.guest((m) => m.ctrl.net.sendAction({ type: 'interact' }));
    rig.tap('host', 'KeyE');
    rig.steps(6);
    assert.deepEqual(world.players.map((p, i) => p.unlockedWeapons.length - had[i]).sort(), [0, 1]);

    standInRoom(rig, (w, at) => { w.room.challengeObelisk = { ...at, radius: 30, state: 'idle', currentWave: 0, totalWaves: 3, waveDelayTimer: 0 }; });
    rig.tap('guest', 'KeyE');
    rig.steps(6);
    assert.equal(world.room.challengeObelisk!.state, 'active');
    assert.ok(guestSees(rig).sounds.includes('playBossIntroStinger') && rig.host.sounds.includes('playBossIntroStinger'));
  } finally {
    await rig.close();
  }
});

test('The guest kneels by somebody on the floor and spends their own bandage', async () => {
  const rig = await open('HERIDO');
  try {
    const { ctrl } = rig.host;
    const { world } = ctrl;
    const regionId = CAMPAIGN_ACTS[1].worldRegionId!;
    enterWorldRegionInController(ctrl, stateOf(rig), regionId);
    const seed = world.runtime.worldRegion!.layoutSeed!;
    const sector = CAMPAIGN_ACTS.flatMap((a) => getWorldRegionById(a.worldRegionId!)!.sectors.map((s) => ({ s, region: a.worldRegionId! }))).find(({ s }) => planWounded(s, seed))!;
    enterWorldRegionInController(ctrl, stateOf(rig), sector.region, sector.s.id);
    const at = planWounded(sector.s, world.runtime.worldRegion!.layoutSeed!)!;
    assert.ok(at, 'somebody lies there');
    const kits = world.players.map((p) => getPlayerMedkitState(world, p));
    for (const kit of kits) kit.charges = 1;
    const calm = (): void => {
      world.enemies.length = 0;
      Object.assign(world.players[1], { x: at.x + 20, y: at.y, vx: 0, vy: 0 });
      Object.assign(world.players[0], { x: at.x + 300, y: at.y, invulnTimer: 9 });
    };
    for (let i = 0; i < 8; i++) { calm(); rig.step(); }
    assert.equal(rig.guest((m) => m.ctrl.getSnapshot().nearStoryPrompt), WOUNDED_PROMPTS.bandage, 'they read what can be done');
    rig.guest((m) => m.ctrl.net.sendAction({ type: 'interact' }));
    for (let i = 0; i < 60 * (WOUNDED_RULES.bandageSec + 0.5); i++) { calm(); rig.step(); }
    assert.deepEqual(kits.map((k) => k.charges), [1, 0]);
    assert.ok(world.runtime.worldRegion!.usedInteractableIds.some((id) => id.endsWith(':tended')));
  } finally {
    await rig.close();
  }
});
