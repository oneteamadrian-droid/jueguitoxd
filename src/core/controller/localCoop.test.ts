import assert from 'node:assert/strict';
import test from 'node:test';
import { FEEL } from '../../data/feel';
import { PAD, type PadLike } from '../../engine/GamepadAdapter';
import { getModalNavEpoch, hasOpenModalNav, registerModalNav } from '../../engine/input/gamepadNavigation';
import { globalInputDeviceTracker } from '../../engine/input/inputDeviceTracker';
import { HEAVY_CORPSE_CUT_HOLD_SEC } from '../../systems/corpseRising';
import { openWindow } from '../../systems/decisionWindows';
import { frameLocalPair, LOCAL_CAMERA, LOCAL_GATE_PULL_SEC, LOCAL_TETHER, localAimWeight, localReach, stepLocalTether } from '../../systems/localCoop';
import { updateProgressionSystem } from '../../systems/ProgressionSystem';
import { grantRelic } from '../../systems/RelicSystem';
import { clock, DT, makeMachine, VIEW, type Machine } from '../coopRig/fakeBrowser.testkit';
import { addScore } from '../world/worldCombat';
import type { PadPairing } from './localCoop';
import type { ControllerState } from './controllerState';
import { isSoloContextLossEligible } from './controllerRenderer';
import { isBlockingSceneActive, skipCurrentScene } from './controllerScenes';

const PADS: PadPairing = { p1: 0, p2: 1 };
const KEYS: PadPairing = { p1: null, p2: 0 };
const live = { pads: [] as Array<PadLike | null>, frame: null as ((now: number) => void) | null, now: 1000 };

function pad(pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): PadLike {
  return { connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) };
}

const stateOf = (m: Machine): ControllerState => (m.ctrl as unknown as { state: ControllerState }).state;
const steps = (m: Machine, n: number): void => { for (let i = 0; i < n; i++) { clock.ms += 1000 * DT; m.step(); } };
const padMenu = (...pads: Array<PadLike | null>): void => {
  live.pads = pads;
  live.now += 16;
  live.frame?.(live.now);
};

/** Two on one machine. Nothing of it may talk to the network. */
function startLocal(pairing: PadPairing, where: 'hub' | 'run' = 'run') {
  const machine = makeMachine('LOCAL2P');
  const { ctrl } = machine;
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => live.pads }, configurable: true, writable: true });
  Object.assign(globalThis, {
    requestAnimationFrame: (fn: (now: number) => void) => { live.frame = fn; return 1; },
    cancelAnimationFrame: () => { live.frame = null; },
  });
  live.pads = [pad(), pad()];
  const sent: string[] = [];
  const net = ctrl.net as unknown as Record<string, unknown>;
  for (const name of ['sendAction', 'sendRoomEvent', 'sendDirect']) net[name] = () => { sent.push(name); };
  assert.equal(ctrl.startLocalCoop(pairing), true);
  assert.equal(ctrl.fsm.phase, 'hub', 'from the title both come in through Amarra');
  if (where === 'run') ctrl.startNewRun('LOCAL2P', false);
  // No scene and nobody shooting: what is measured here is the hands.
  ctrl.world.enemies = [];
  skipCurrentScene(ctrl);
  machine.step();
  assert.equal(isBlockingSceneActive(ctrl.world), false);
  const [p1, p2] = ctrl.world.players;
  return { machine, ctrl, world: ctrl.world, state: stateOf(machine), p1, p2, sent };
}

const still = (m: Machine): readonly number[] => {
  const s = m.ctrl.input.getSnapshot();
  return [s.moveX, s.moveY, Number(s.primaryHeld), Number(s.corpseCutHeld ?? false), Number(s.dashBuffered), Number(s.virtualAimActive)];
};

for (const [name, pairing, mine] of [['keyboard and pad', KEYS, 0], ['pad and pad', PADS, 1]] as const) {
  test(`${name}: the second pad moves the second player and nothing of the first`, () => {
    const { machine, ctrl, p1, p2, world, state, sent } = startLocal(pairing);
    assert.deepEqual([world.netRole, world.multiplayerMode, world.players.length], ['solo', 'local', 2]);
    assert.notEqual(state.slot0PadIndex, state.slot1PadIndex);
    assert.notEqual(p1.appearance.visorColor, p2.appearance.visorColor);
    const device = globalInputDeviceTracker.getDevice();
    const at = [p1.x, p1.y, p2.x];
    live.pads[mine] = pad([PAD.RT, PAD.RB], [1, 0, 0, -1]);
    steps(machine, 20);
    assert.ok(p2.x > at[2] + 20, 'the second one walks');
    assert.ok(Math.abs(p2.aimAngle + Math.PI / 2) < 0.2, 'and looks where their stick says');
    assert.deepEqual([p1.x, p1.y], at.slice(0, 2));
    assert.deepEqual(still(machine), [0, 0, 0, 0, 0, 0]);
    assert.equal(globalInputDeviceTracker.getDevice(), device, 'the glyphs are those of the first one');
    assert.deepEqual(sent, []);
    // Map, build and the rest of the panels are not theirs.
    const notices = machine.notices.length;
    live.pads[mine] = pad([PAD.UP, PAD.RIGHT, PAD.L3, PAD.VIEW]);
    steps(machine, 3);
    assert.equal(machine.notices.length, notices);
    assert.equal(ctrl.fsm.phase, 'playing');
    ctrl.destroy();
  });

  test(`${name}: no menu hears the second pad, and what it held does not reach the game afterwards`, () => {
    const { machine, ctrl, p2, state } = startLocal(pairing);
    let closed = 0;
    const epoch = getModalNavEpoch();
    const close = registerModalNav({ id: 'any', getContainer: () => null, onClose: () => { closed += 1; } });
    const both = (theirs: PadLike): Array<PadLike | null> => (mine === 1 ? [pad(), theirs] : [theirs]);
    padMenu(...both(pad()));
    for (let i = 0; i < 3; i++) { padMenu(...both(pad([PAD.B, PAD.LB]))); padMenu(...both(pad())); }
    assert.equal(closed, 0);
    padMenu(...both(pad([PAD.B, PAD.LB, PAD.RT])));
    steps(machine, 2);
    close();
    assert.deepEqual([hasOpenModalNav(), getModalNavEpoch()], [false, epoch + 1]);
    steps(machine, 3);
    const s = state.localInputs.get(1)!.getSnapshot();
    assert.deepEqual([s.dashBuffered, s.abilityBuffered, s.primaryHeld], [false, false, false]);
    assert.equal(p2.abilityCooldownTimer, 0);
    ctrl.destroy();
  });
}

test('the world moves once per tick, with two as with one', () => {
  const { machine, ctrl, world } = startLocal(PADS);
  const before = world.roomElapsedTime;
  let relicTicks = 0;
  const real = world.updateRevive.bind(world);
  world.updateRevive = (dt: number) => { relicTicks += 1; real(dt); };
  const tick = ctrl.loop.tickCount;
  steps(machine, 30);
  const ticks = ctrl.loop.tickCount - tick;
  assert.equal(relicTicks, ticks);
  assert.ok(Math.abs(world.roomElapsedTime - before - ticks * DT) < 1e-6);
  ctrl.destroy();
});

test('RB held by the second player cuts a heavy body while the first one stands by it', () => {
  const { machine, ctrl, world, p1, p2 } = startLocal(PADS);
  const heavy = { id: 9001, x: p2.x + 20, y: p2.y, radius: 24, archetype: 'tank', timer: 60, duration: 60, risenAs: 'reyes' };
  world.runtime.risingCorpses.push(heavy as unknown as (typeof world.runtime.risingCorpses)[number]);
  const corpse = world.runtime.risingCorpses.at(-1)!;
  p1.x = p1.prevX = p2.x + 60;
  live.pads[1] = pad([PAD.RB]);
  let most = 0;
  for (let i = 0; i < Math.ceil(HEAVY_CORPSE_CUT_HOLD_SEC / DT) + 4; i++) {
    steps(machine, 1);
    most = Math.max(most, corpse.cutHoldSec ?? 0);
  }
  assert.ok(most > HEAVY_CORPSE_CUT_HOLD_SEC * 0.9 || !world.runtime.risingCorpses.includes(corpse), `held for ${most} s`);
  ctrl.destroy();
});

test('it really pauses, from either pad, and a lost picture stops both', () => {
  const { machine, ctrl, world } = startLocal(PADS);
  assert.equal(isSoloContextLossEligible(world), true);
  live.pads[1] = pad([PAD.START]);
  steps(machine, 2);
  assert.equal(ctrl.fsm.phase, 'paused');
  const at = world.roomElapsedTime;
  steps(machine, 10);
  assert.equal(world.roomElapsedTime, at);
  assert.equal(machine.notices.some((n) => n.kind === 'menu'), false, 'not the menu of an online game');
  ctrl.resume();
  steps(machine, 2);
  assert.equal(ctrl.fsm.phase, 'playing', 'Start, still held, does not pause again');
  ctrl.destroy();
});

test('player 1 owns every window, without a clock, and what they pick is for both', () => {
  const { machine, ctrl, world, state, p1, p2 } = startLocal(PADS);
  world.pendingRelicDraft = true;
  steps(machine, 1);
  assert.equal(ctrl.fsm.phase, 'upgrade');
  steps(machine, 60 * 25);
  const hud = ctrl.getSnapshot();
  assert.deepEqual([ctrl.fsm.phase, hud.modalOwnerSlot, hud.modalSecondsLeft], ['upgrade', 0, 0]);
  assert.ok(hud.upgradeChoices.length > 0, 'the choices are on the screen');
  ctrl.selectUpgrade(hud.upgradeChoices[0].id);
  assert.equal(ctrl.fsm.phase, 'playing', 'one turn and no more');
  assert.deepEqual(state.session.draftQueue, []);
  assert.ok(Object.keys(p1.relics).length > 0);
  assert.deepEqual(p2.relics, p1.relics);

  // A pact raises numbers of the body, not a relic: those are for both too.
  const before = JSON.stringify([p2.stats, p2.maxHp]);
  const [pact] = world.rollCursedPacts();
  world.applyUpgradeById(pact.id);
  assert.notEqual(JSON.stringify([p2.stats, p2.maxHp]), before);
  assert.deepEqual(p2.stats, p1.stats);
  assert.equal(p2.maxHp, p1.maxHp);

  // Whoever finds a relic, it is for both, and only once for each.
  grantRelic(world, p2, 'hollow_rounds' in p1.relics ? 'hollow_rounds' : (Object.keys(p1.relics)[0] as never));
  assert.deepEqual(p2.relics, p1.relics);

  world.withPlayer(p2, () => openWindow(world, p2.slot, { kind: 'shrine', nodeId: 'n', vote: null }));
  assert.equal(world.runtime.decisions?.activeModal?.ownerSlot, 0);
  ctrl.destroy();
});

test('player 1 opens the way on: no vote, and the other one is brought along', () => {
  const { ctrl, world, p1, p2 } = startLocal(PADS);
  const { room } = world;
  room.routeDoors = [];
  room.exitGate = { ...room.exitGate, direction: 'north', x: room.width / 2 - 60, y: 0, width: 120, unlocked: true };
  world.roomClearAnnounced = true;
  const middle = { x: room.width / 2, y: room.height / 2 };
  const inGate = { x: room.width / 2, y: 20 };
  const isOut = (): boolean => { const o = updateProgressionSystem(world, DT); return o.advanceDirectRoom || o.enterUpgradeDraft; };

  Object.assign(p1, middle);
  Object.assign(p2, inGate);
  for (let i = 0; i < 200; i++) assert.equal(isOut(), false, 'the second one alone opens nothing');
  Object.assign(p1, inGate);
  Object.assign(p2, middle);
  let waited = 0;
  while (!isOut() && waited < 600) waited += 1;
  assert.ok(Math.abs(waited * DT - LOCAL_GATE_PULL_SEC) < 0.1, `it waited ${waited * DT} s`);
  assert.equal(world.doorVote, null);
  Object.assign(p2, inGate);
  assert.equal(isOut(), true, 'with both in it, at once');
  ctrl.destroy();
});

test('one camera: both in it, never too far, closer to who can still fight', () => {
  const { machine, ctrl, world, p1, p2 } = startLocal(PADS);
  const base = ctrl.camera.computeTargetZoom(VIEW.width, VIEW.height, false);
  const frame = (dx: number, dy = 0) => {
    Object.assign(p1, { x: 1000, y: 800 });
    Object.assign(p2, { x: 1000 + dx, y: 800 + dy });
    return frameLocalPair(world, VIEW, base)!;
  };
  assert.deepEqual([frame(100).x, frame(100).maxZoom], [1050, base]);
  let last = base;
  for (const dx of [300, 600, 900, 1200, 3000]) {
    const { maxZoom } = frame(dx);
    assert.ok(maxZoom <= last && maxZoom >= LOCAL_CAMERA.minZoom && maxZoom >= FEEL.camera.minZoom);
    last = maxZoom;
  }
  assert.equal(localAimWeight(world), 0);
  frame(200);
  assert.equal(localAimWeight(world), 1);
  frame(430);
  assert.ok(Math.abs(localAimWeight(world) - 0.5) < 0.01);

  p2.hp = 0;
  assert.equal(frame(800).x, 1200, 'three quarters towards who is standing');
  assert.equal(frame(200).x, 1100, 'beside the fallen one, both');
  p2.hp = p2.maxHp;

  // At the limit of the leash both are still on the screen.
  const reach = localReach(VIEW, base);
  const far = frame(reach.x * LOCAL_TETHER.hardMult, reach.y * LOCAL_TETHER.hardMult);
  for (const p of [p1, p2]) {
    assert.ok(Math.abs(p.x - far.x) * far.maxZoom < VIEW.width / 2);
    assert.ok(Math.abs(p.y - far.y) * far.maxZoom < VIEW.height / 2);
  }

  // Alone, nothing of this exists.
  ctrl.continueSolo();
  assert.equal(frameLocalPair(world, VIEW, base), null);
  assert.equal(localAimWeight(world), 1);
  machine.ctrl.destroy();
});

test('the leash lets them come back, never drags, and brings who is stuck', () => {
  const { ctrl, world, p1, p2 } = startLocal(PADS);
  const reach = { x: 400, y: 400 };
  const spot = (x: number, y: number) => ({ x, y });
  const place = (x1: number, x2: number, step1: number, step2: number): void => {
    Object.assign(p1, { x: x1 + step1, prevX: x1, y: 500, prevY: 500 });
    Object.assign(p2, { x: x2 + step2, prevX: x2, y: 500, prevY: 500 });
  };
  place(0, 300, -5, 5);
  stepLocalTether(world, DT, reach, spot);
  assert.deepEqual([p1.x, p2.x], [-5, 305], 'free while they are near');
  place(0, 500, -5, 5);
  stepLocalTether(world, DT, reach, spot);
  assert.deepEqual([p1.x, p2.x], [0, 500], 'at the limit, not one step more');
  place(0, 500, 5, 0);
  stepLocalTether(world, DT, reach, spot);
  assert.deepEqual([p1.x, p2.x], [5, 500], 'coming back is free');

  p2.invulnTimer = 0;
  let sec = 0;
  while (sec < 3) {
    place(0, 480, 0, 0);
    sec += DT;
    if (stepLocalTether(world, DT, reach, spot)) break;
  }
  assert.ok(sec > LOCAL_TETHER.stuckSec - 0.1 && sec < LOCAL_TETHER.stuckSec + 0.1);
  assert.ok(Math.abs(p2.x - p1.x) < 80);
  assert.equal(p2.invulnTimer, LOCAL_TETHER.invulnSec);
  ctrl.destroy();
});

test('a pad that goes quiet stops the game, and coming back clears the notice', () => {
  for (const where of ['run', 'hub'] as const) {
    const { machine, ctrl, state } = startLocal(PADS, where);
    const phase = ctrl.fsm.phase;
    live.pads[1] = pad([PAD.RT], [1, 0, 0, 0]);
    steps(machine, 2);
    live.pads = [pad(), null];
    steps(machine, 1);
    assert.deepEqual([ctrl.fsm.phase, ctrl.getSnapshot().padLost], ['paused', 'J2']);
    const s = state.localInputs.get(1)!.getSnapshot();
    assert.deepEqual([s.moveX, s.primaryHeld], [0, false]);
    ctrl.resume();
    assert.equal(ctrl.fsm.phase, 'paused', 'nobody goes on for them');
    live.pads = [pad(), pad()];
    steps(machine, 1);
    assert.deepEqual([ctrl.fsm.phase, ctrl.getSnapshot().padLost], ['paused', null]);
    ctrl.resume();
    assert.equal(ctrl.fsm.phase, phase);

    live.pads = [null, pad()];
    steps(machine, 1);
    assert.deepEqual([ctrl.fsm.phase, ctrl.getSnapshot().padLost], ['paused', 'J1']);
    ctrl.resume();
    assert.deepEqual([ctrl.fsm.phase, ctrl.getPadPairing()], [phase, { p1: null, p2: 1 }], 'player 1 takes the keyboard');
    ctrl.destroy();
  }
});

test('going on alone keeps the run, stands player 1 up and gives back the pads', () => {
  const { machine, ctrl, world, state, p1, p2 } = startLocal(PADS);
  world.shards = 321;
  addScore(world, 50);
  const { room } = world;
  p1.hp = 0;
  p1.downed = true;
  live.pads = [pad(), null];
  steps(machine, 1);
  ctrl.continueSolo();
  assert.deepEqual([ctrl.fsm.phase, world.multiplayerMode, world.players.length, world.shards], ['playing', 'solo', 1, 321]);
  assert.ok(world.room === room && world.player === p1 && p1.hp > 0 && !world.players.includes(p2));
  assert.deepEqual([state.localInputs.size, state.slot1PadIndex, state.gamepad.padIndex], [0, null, null]);
  const x = p1.x;
  live.pads = [pad([], [1, 0, 0, 0])];
  steps(machine, 15);
  assert.ok(p1.x > x, 'any pad is theirs again');
  ctrl.destroy();
});

test('they come in from the title or Amarra, never into a fight, and the title is for one', () => {
  const { ctrl, world } = startLocal(PADS, 'hub');
  ctrl.continueSolo();
  assert.deepEqual([ctrl.fsm.phase, world.players.length], ['hub', 1]);
  const [p1] = world.players;
  assert.equal(ctrl.startLocalCoop({ p1: 0, p2: 0 }), false, 'one pad is not two');
  assert.equal(ctrl.startLocalCoop(KEYS), true);
  assert.equal(world.players[0], p1, 'player 1 does not even move');
  assert.equal(world.players.length, 2);
  ctrl.returnToTitle();
  assert.deepEqual([world.multiplayerMode, world.players.length, ctrl.getPadPairing()], ['solo', 1, null]);
  ctrl.startNewRun('LOCAL2P', false);
  assert.equal(ctrl.startLocalCoop(PADS), false);
  ctrl.destroy();
});

test('with the pad still missing nothing runs again, and another free pad can take its place', () => {
  const { machine, ctrl, state } = startLocal(PADS);
  live.pads = [pad(), null];
  steps(machine, 1);
  ctrl.startNewRun('LOCAL2P', false);
  steps(machine, 1);
  assert.deepEqual([ctrl.fsm.phase, ctrl.getSnapshot().padLost], ['paused', 'J2'], 'a new outing stops too');
  live.pads = [pad(), null, pad()];
  steps(machine, 1);
  assert.equal(state.padLost, 'J2', 'plugged in is not picked up');
  live.pads = [pad(), null, pad([PAD.A])];
  steps(machine, 1);
  assert.deepEqual([state.padLost, ctrl.getPadPairing(), ctrl.fsm.phase], [null, { p1: 0, p2: 2 }, 'paused']);
  live.pads = [pad([PAD.A]), null, null];
  steps(machine, 1);
  assert.deepEqual([state.padLost, state.slot1PadIndex], ['J2', 2], 'nobody takes the pad of the other one');
  ctrl.returnToTitle();
  assert.deepEqual([state.padLost, state.localInputs.size, ctrl.getSnapshot().padLost ?? null], [null, 0, null]);
  ctrl.destroy();
});

test('the second player keeps their own look through rooms, outings and the wardrobe', () => {
  const { ctrl, world, p2 } = startLocal(PADS, 'hub');
  const look = p2.appearance;
  const ownVisor = world.appearance.visorColor;
  const dress = (visorColor: string): void => ctrl.setCharacterAppearance({ ...world.appearance, visorColor });
  // Whoever is acting, it is player 1 who stands at the wardrobe.
  const other = ['#c084fc', '#fb7185', '#f8fafc'].find((hex) => hex !== look.visorColor && hex !== ownVisor)!;
  world.withPlayer(p2, () => dress(other));
  assert.equal(p2.appearance, look);
  assert.equal(world.getLocalPlayer().appearance.visorColor, other);
  ctrl.startNewRun('LOCAL2P', false);
  const partner = (): string => world.getPlayerBySlot(1)!.appearance.visorColor;
  assert.equal(partner(), look.visorColor);
  world.loadNextCombatRoom();
  assert.equal(partner(), look.visorColor);
  assert.equal(world.getLocalPlayer().appearance.visorColor, other);

  dress(look.visorColor);
  assert.notEqual(partner(), look.visorColor, 'two with the same light cannot be told apart');
  assert.equal(world.squadRoster[1].appearance.visorColor, partner(), 'and it lasts');
  dress(ownVisor);
  ctrl.destroy();
});

/** Every pad that shakes, by its index. */
function shakers(count: number): { pads: PadLike[]; take: () => number[] } {
  let felt: number[] = [];
  const pads = Array.from({ length: count }, (_, i) => ({ ...pad(), vibrationActuator: { playEffect: () => { felt.push(i); } } }));
  return { pads, take: () => { const was = felt; felt = []; return was; } };
}

test('each one feels what happens to them in their own hands, and the keyboard feels nothing', () => {
  for (const [pairing, one, two] of [[KEYS, [], [0]], [PADS, [0], [1]]] as const) {
    const { ctrl, world, p1, p2 } = startLocal(pairing);
    const { pads, take } = shakers(2);
    live.pads = pads;
    world.shakeScale = 1;
    world.localHaptics = true;
    const at = { x: 0, y: 0 };
    const hit = { ...at, enemyId: 9, damage: 1, isReflexCrit: true };
    for (const [p, mine] of [[p1, one], [p2, two]] as const) {
      const acts: Array<[string, () => void]> = [
        ['dash', () => world.bus.emit('playerDashed', { ...at, dirX: 1, dirY: 0 })],
        ['parry', () => world.bus.emit('meleeSwung', { ...at, angle: 0, hits: 0, deflected: 1 })],
        ['crit', () => world.bus.emit('enemyHit', hit)],
      ];
      for (const [name, act] of acts) {
        world.withPlayer(p, act);
        assert.deepEqual(take(), mine, `${name} of ${p.name}`);
      }
      // These name whose it is: the enemy acts while they happen.
      world.bus.emit('playerDamaged', { amount: 1, remainingHp: 3, slot: p.slot });
      world.bus.emit('shieldBroken', { ...at, enemyId: 9, slot: p.slot });
      world.bus.emit('enemyChannelInterrupted', { ...at, enemyId: 9, stunnedAllies: 0, manaRefund: 0, slot: p.slot });
      assert.deepEqual(take(), [...mine, ...mine, ...mine], `hurt, shield and interrupt of ${p.name}`);
    }
    world.bus.emit('bossPhaseChanged', { ...at, phase: 2 });
    assert.deepEqual(take(), [...one, ...two], 'the boss is for everybody');

    ctrl.continueSolo();
    world.bus.emit('enemyHit', hit);
    assert.deepEqual(take(), [0], 'alone, the first pad, as always');
    world.bus.emit('playerDamaged', { amount: 1, remainingHp: 3, slot: 0 });
    assert.deepEqual(take(), [], 'alone with the keyboard the pad on the table stays still');
    ctrl.destroy();
  }
});

test('the blow of the second player weighs what their weapon weighs, and stops the picture for both', () => {
  const { ctrl, world, p1, p2 } = startLocal(PADS);
  const stops: number[] = [];
  ctrl.loop.triggerHitstop = (sec: number) => { stops.push(sec); return true; };
  p1.activeWeapon = 'flick';
  p2.activeWeapon = 'furnace_hammer';
  const swing = { x: 0, y: 0, angle: 0, hits: 1, deflected: 0 };
  p1.meleeComboStep = p2.meleeComboStep = 0;
  world.withPlayer(p1, () => world.bus.emit('meleeSwung', swing));
  assert.deepEqual(stops, []);
  world.withPlayer(p2, () => world.bus.emit('meleeSwung', swing));
  assert.deepEqual(stops, [FEEL.hitstop.meleeFinisher]);
  world.bus.emit('playerDamaged', { amount: 1, remainingHp: 3, slot: p2.slot });
  assert.equal(stops.at(-1), FEEL.hitstop.playerHurt);
  ctrl.destroy();
});
