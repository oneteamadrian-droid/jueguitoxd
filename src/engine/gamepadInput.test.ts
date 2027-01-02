import assert from 'node:assert/strict';
import test from 'node:test';
import { makeMachine, type Machine } from '../core/coopRig/fakeBrowser.testkit';
import { AIM_DEADZONE, applyRadialDeadzone, GamepadAdapter, MOVE_DEADZONE, PAD, type GamepadActions, type PadLike } from './GamepadAdapter';
import { getModalNavEpoch, hasOpenModalNav, registerModalNav, setModalNavPadSelector } from './input/gamepadNavigation';
import { triggerTactileHaptic } from './input/hapticsFeedback';
import { globalInputDeviceTracker } from './input/inputDeviceTracker';
import { InputManager } from './InputManager';
import { LocalPadInput } from './LocalPadInput';
import { resolveInputGlyph } from '../systems/diegeticOnboarding';

const DT = 1 / 60;
const NO_ACTIONS: GamepadActions = { interact: () => undefined, cycleWeapon: () => undefined, togglePause: () => undefined };

function pad(pressed: number[] = [], axes: number[] = [0, 0, 0, 0]): PadLike {
  return { connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) };
}

/** A pad and the page it lives in, both changed by hand. */
function rig<T extends InputManager | LocalPadInput>(sink: T, padIndex: number | null = null) {
  const env = { pads: [pad()] as Array<PadLike | null>, active: true };
  const calls: string[] = [];
  const log = (name: string) => () => { calls.push(name); };
  const actions: GamepadActions = {
    interact: log('interact'), cycleWeapon: log('cycle'), togglePause: log('pause'), radioKnock: log('knock'), strike: log('strike'),
    toggleMap: log('map'), toggleBuild: log('build'), glance: log('glance'), ping: log('ping'),
  };
  const adapter = new GamepadAdapter({ padIndex, getPads: () => env.pads, isPageActive: () => env.active });
  const say = (state: PadLike | null, epoch?: number): boolean => {
    env.pads = [state];
    return adapter.poll(sink, actions, epoch);
  };
  return { sink, env, calls, actions, adapter, say };
}

function mouseTo(input: InputManager, clientX: number, clientY: number, pointerType = 'mouse'): void {
  const inner = input as unknown as { canvasRect: unknown; handlePointerMove(e: unknown): void };
  inner.canvasRect = { left: 0, top: 0, width: 800, height: 600 };
  inner.handlePointerMove({ clientX, clientY, pointerType });
}

const neutral = (input: InputManager | LocalPadInput): void => {
  const s = input.getSnapshot();
  assert.deepEqual([s.moveX, s.moveY], [0, 0]);
  for (const key of ['primaryHeld', 'secondaryHeld', 'corpseCutHeld', 'interactHeld', 'medkitHeld', 'radioHeld'] as const) assert.equal(Boolean(s[key]), false, key);
  for (const key of ['dashBuffered', 'meleeBuffered', 'abilityBuffered', 'classSkillBuffered', 'reloadBuffered', 'primaryJustPressed'] as const) assert.equal(Boolean(s[key]), false, key);
};

test('the deadzone is a circle and the stick starts from zero at its edge', () => {
  for (const dz of [MOVE_DEADZONE, AIM_DEADZONE]) {
    assert.deepEqual(applyRadialDeadzone(dz * 0.7, dz * 0.7, dz), { x: 0, y: 0 });
    const edge = applyRadialDeadzone(dz + 0.01, 0, dz);
    assert.ok(edge.x > 0 && edge.x < 0.03, 'no jump at the edge');
    // A diagonal that a square deadzone would have swallowed on one axis keeps its angle.
    const gentle = applyRadialDeadzone(0.5, 0.1, dz);
    assert.ok(Math.abs(Math.atan2(gentle.y, gentle.x) - Math.atan2(0.1, 0.5)) < 1e-9);
    const full = applyRadialDeadzone(0.8, 0.8, dz);
    assert.ok(Math.abs(Math.hypot(full.x, full.y) - 1) < 1e-9);
  }
  assert.deepEqual(applyRadialDeadzone(Number.NaN, 0, MOVE_DEADZONE), { x: 0, y: 0 });
});

test('the aim stays where the right stick left it, RT fires there standing still, and only a real mouse move takes it back', () => {
  const { sink: input, say } = rig(new InputManager());
  mouseTo(input, 100, 100);
  say(pad([], [0, 0, 0, -1]));
  say(pad());
  const held = (): void => {
    const s = input.getSnapshot();
    assert.equal(s.virtualAimActive, true);
    assert.ok(Math.abs(s.virtualAimAngle + Math.PI / 2) < 1e-9);
    assert.equal(s.pointer.inside, false, 'the mouse at rest points at nothing');
  };
  held();
  say(pad([PAD.RT]));
  held();
  assert.equal(input.getSnapshot().primaryHeld, true);
  assert.equal(input.consumeFlickBuffer(), true, 'a short pull of the trigger waits like a click');
  say(pad([PAD.RT], [1, 0, 0, 0]));
  held();

  input.clearAll();
  held();
  mouseTo(input, 103, 104);
  held();
  mouseTo(input, 300, 300, 'touch');
  held();
  mouseTo(input, 106, 101);
  const s = input.getSnapshot();
  assert.equal(s.virtualAimActive, false);
  assert.equal(s.pointer.inside, true);
});

test('every action has its own button and answers on the press', () => {
  const taps: Array<[number, (i: InputManager) => boolean]> = [
    [PAD.LB, (i) => i.consumeDashBuffer()], [PAD.LT, (i) => i.consumeClassSkillBuffer()], [PAD.B, (i) => i.consumeAbilityBuffer()],
    [PAD.X, (i) => i.consumeReloadBuffer()], [PAD.RB, (i) => i.consumeMeleeBuffer()],
  ];
  for (const [button, mine] of taps) {
    const { sink: input, say } = rig(new InputManager());
    say(pad([button]));
    for (const [other, taken] of taps) assert.equal(taken(input), other === button, `button ${button}, buffer of ${other}`);
    say(pad([button]));
    assert.equal(mine(input), false, 'held is not pressed again');
  }
  const holds = [[PAD.DOWN, 'medkitHeld'], [PAD.R3, 'secondaryHeld'], [PAD.RB, 'corpseCutHeld'], [PAD.A, 'interactHeld'], [PAD.LEFT, 'radioHeld'], [PAD.RT, 'primaryHeld']] as const;
  for (const [button, key] of holds) {
    const { sink: input, say } = rig(new InputManager());
    say(pad([button]));
    const s = input.getSnapshot();
    for (const [, other] of holds) assert.equal(Boolean(s[other]), other === key, `${key} / ${other}`);
    say(pad());
    neutral({ getSnapshot: () => ({ ...input.getSnapshot(), meleeBuffered: false, primaryJustPressed: false }) } as InputManager);
  }
  const { calls, say } = rig(new InputManager());
  for (const b of [PAD.A, PAD.Y, PAD.START, PAD.LEFT, PAD.UP, PAD.RIGHT, PAD.L3, PAD.VIEW, PAD.RB]) { say(pad([b])); say(pad([b])); say(pad()); }
  assert.deepEqual(calls, ['interact', 'cycle', 'pause', 'knock', 'map', 'build', 'glance', 'ping', 'strike']);
});

test('A is never a blade nor a dash', () => {
  const { sink: input, say } = rig(new InputManager());
  say(pad([PAD.A]));
  assert.equal(input.consumeMeleeBuffer() || input.consumeDashBuffer(), false);
});

test('a second pad writes into its own hands and nobody else\'s', () => {
  const p1 = new InputManager();
  const p2 = new LocalPadInput();
  const pads: Array<PadLike | null> = [pad([PAD.LB], [1, 0, 0, 0]), pad([PAD.RT, PAD.A, PAD.Y, PAD.X], [0, -1, -1, 0])];
  const options = { getPads: () => pads, isPageActive: () => true };
  const first = new GamepadAdapter({ ...options, padIndex: 0 });
  const second = new GamepadAdapter({ ...options, padIndex: 1 });
  first.poll(p1, NO_ACTIONS);
  second.poll(p2, p2);

  const [a, b] = [p1.getSnapshot(), p2.getSnapshot()];
  assert.ok(a.moveX > 0.9 && !a.primaryHeld && !a.interactHeld && !a.virtualAimActive);
  assert.ok(b.moveY < -0.9 && b.primaryHeld && b.interactHeld && b.virtualAimActive);
  assert.ok(Math.abs(Math.abs(b.virtualAimAngle) - Math.PI) < 1e-9);
  assert.equal(p1.consumeReloadBuffer(), false);
  assert.equal(p2.consumeDashBuffer(), false);
  assert.equal(p2.consumeReloadBuffer(), true);
  assert.deepEqual([p2.takeRequest('interact'), p2.takeRequest('interact'), p2.takeRequest('pause')], [true, false, false]);
  assert.deepEqual([p2.takeCycleDelta(), p2.takeCycleDelta()], [1, null]);
  assert.equal(p2.consumeFlickBuffer(), true);
  second.poll(p2, p2);
  assert.equal(p2.consumeFlickBuffer(), false);

  p2.triggerVirtualDash();
  p2.tickBuffers(1);
  assert.equal(p2.consumeDashBuffer(), false);
  p2.clearAll();
  neutral(p2);

  // The pad of player 2 goes away: player 1 does not inherit it, nor the other way round.
  pads[1] = null;
  assert.equal(second.poll(p2, p2), false);
  assert.deepEqual([second.takeDisconnect(), second.takeDisconnect(), first.takeDisconnect()], [true, false, false]);
  pads[0] = null;
  pads[1] = pad([], [1, 0, 0, 0]);
  assert.equal(first.poll(p1, NO_ACTIONS), false);
  neutral({ getSnapshot: () => ({ ...p1.getSnapshot() }) } as InputManager);
  assert.equal(first.connectedIndex, null);
});

test('losing the window or the pad empties the hands, and what was held has to be pressed again', () => {
  const everything = pad([PAD.RT, PAD.LB, PAD.RB, PAD.A, PAD.B, PAD.X, PAD.LT, PAD.DOWN, PAD.LEFT, PAD.R3], [1, 0, 0, 1]);
  for (const make of [() => new InputManager(), () => new LocalPadInput()]) {
    const { sink, env, calls, adapter, say } = rig(make());
    say(everything);
    env.active = false;
    say(everything);
    neutral(sink);
    env.active = true;
    calls.length = 0;
    say(pad([PAD.RT, PAD.B, PAD.A]));
    neutral(sink);
    assert.deepEqual(calls, []);
    say(pad());
    say(pad([PAD.RT, PAD.B, PAD.A]));
    assert.equal(sink.getSnapshot().primaryHeld && sink.consumeAbilityBuffer(), true);
    assert.deepEqual(calls, ['interact']);

    say(everything);
    assert.equal(say(null), false);
    neutral(sink);
    assert.equal(adapter.takeDisconnect(), true);
    say(pad([PAD.RT]));
    neutral(sink);
  }
});

test('a hidden or unfocused document counts as gone, and no document at all does not', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const page = { hidden: false, focused: true, hasFocus: () => page.focused };
  const input = new InputManager();
  const adapter = new GamepadAdapter({ getPads: () => [pad([], [1, 0, 0, 0])] });
  const moves = (): boolean => { adapter.poll(input, NO_ACTIONS); return input.getSnapshot().moveX > 0.9; };
  assert.equal(moves(), true);
  try {
    Object.defineProperty(globalThis, 'document', { value: page, configurable: true, writable: true });
    page.hidden = true;
    assert.equal(moves(), false);
    page.hidden = false;
    assert.equal(moves(), true);
    page.focused = false;
    assert.equal(moves(), false);
  } finally {
    if (before) Object.defineProperty(globalThis, 'document', before);
    else delete (globalThis as { document?: unknown }).document;
  }
});

test('an idle pad leaves the touch sticks and the glyphs alone', () => {
  const { sink: input, adapter, say } = rig(new InputManager());
  input.setVirtualMove(0.6, 0);
  input.setVirtualAim(1, 0, true);
  say(pad([], [0.05, -0.1, 0.02, 0]));
  assert.equal(adapter.isDriving, false);
  const s = input.getSnapshot();
  assert.ok(s.moveX > 0.5 && s.primaryHeld && s.virtualAimActive);
});

test('haptics shake the pad they are told to, and never the phone in its place', () => {
  const shaken: number[] = [];
  let phone = 0;
  const shaker = (i: number) => ({ connected: true, vibrationActuator: { playEffect: () => { shaken.push(i); } } });
  const fire = (padIndex: number | undefined, pads: Array<ReturnType<typeof shaker> | null>): boolean =>
    triggerTactileHaptic('hurt', { intensityScale: 1, padIndex, getPads: () => pads, vibrate: () => { phone += 1; } });
  assert.equal(fire(1, [shaker(0), shaker(1)]), true);
  assert.equal(fire(undefined, [shaker(0), shaker(1)]), true);
  assert.equal(fire(1, [shaker(0), null]), false);
  assert.deepEqual([shaken, phone], [[1, 0], 0]);
});

// ---- With the real controller and the real menu loop ----------------------------------------------------------------

const live = { pads: [] as Array<PadLike | null>, frame: null as ((now: number) => void) | null, now: 1000 };

function startMachine(): Machine {
  const machine = makeMachine('PADTEST');
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => live.pads }, configurable: true, writable: true });
  Object.assign(globalThis, {
    requestAnimationFrame: (fn: (now: number) => void) => { live.frame = fn; return 1; },
    cancelAnimationFrame: () => { live.frame = null; },
  });
  live.pads = [pad()];
  machine.ctrl.startNewRun('PADTEST', false);
  machine.step();
  return machine;
}

/** One frame of the menu loop. */
function menuFrame(...pads: Array<PadLike | null>): void {
  live.pads = pads;
  live.now += 16;
  live.frame?.(live.now);
}

test('closing a menu with B or Start does nothing in the game, and opening it chooses nothing', () => {
  const machine = startMachine();
  const { ctrl } = machine;
  assert.equal(ctrl.fsm.phase, 'playing');
  const close: Array<() => void> = [];
  for (const button of [PAD.B, PAD.START]) {
    let closed = 0;
    const epoch = getModalNavEpoch();
    close[0] = registerModalNav({ id: 't', getContainer: () => null, onClose: () => { closed += 1; close[0](); } });
    menuFrame(pad([button]));
    menuFrame(pad([button]));
    assert.equal(closed, 0, 'the press that opened it is still held');
    menuFrame(pad());
    machine.step();
    menuFrame(pad([button]));
    assert.deepEqual([closed, hasOpenModalNav(), getModalNavEpoch()], [1, false, epoch + 1]);
    const noticesBefore = machine.notices.length;
    for (let i = 0; i < 3; i++) machine.step();
    assert.equal(ctrl.fsm.phase, 'playing', 'Start did not pause');
    assert.equal(ctrl.input.getSnapshot().abilityBuffered, false);
    assert.equal(ctrl.world.getLocalPlayer().abilityCooldownTimer, 0, 'B did not pulse');
    assert.equal(machine.notices.length, noticesBefore);
    live.pads = [pad()];
    machine.step();
  }
  // And a press after letting go is a press.
  live.pads = [pad([PAD.B])];
  machine.step();
  assert.ok(ctrl.world.getLocalPlayer().abilityCooldownTimer > 0);
});

test('coming back from the pause ignores what is still held', () => {
  const machine = startMachine();
  const { ctrl } = machine;
  live.pads = [pad([PAD.START])];
  machine.step();
  assert.equal(ctrl.fsm.phase, 'paused');
  live.pads = [pad([PAD.A, PAD.RT, PAD.LB])];
  ctrl.resume();
  const shots = ctrl.world.shotsFired;
  for (let i = 0; i < 5; i++) machine.step();
  assert.equal(ctrl.world.shotsFired, shots);
  assert.equal(ctrl.world.getLocalPlayer().dashTimer, 0);
  live.pads = [pad()];
  machine.step();
  live.pads = [pad([PAD.RT])];
  for (let i = 0; i < 5; i++) machine.step();
  assert.ok(ctrl.world.shotsFired > shots, 'RT fires standing still');
});

test('the game under an open menu hears nothing, and D-Up and D-Right ask for the map and the build', () => {
  const machine = startMachine();
  const { ctrl } = machine;
  live.pads = [pad([PAD.UP, PAD.RIGHT])];
  machine.step();
  assert.deepEqual(machine.notices.slice(-2).map((n) => n.kind), ['toggle_map', 'toggle_build']);
  live.pads = [pad([PAD.RT], [1, 0, 0, 0])];
  machine.step();
  assert.ok(ctrl.input.getSnapshot().moveX > 0.9);
  const off = registerModalNav({ id: 't', getContainer: () => null, onClose: () => undefined });
  machine.step();
  neutral(ctrl.input);
  off();
});

test('only the owner\'s pad moves the menus, and only player 1 changes the glyphs', () => {
  startMachine();
  const seen: number[] = [];
  const off = registerModalNav({ id: 't', getContainer: () => null, onClose: () => undefined, onTabSwitch: (d) => seen.push(d) });
  setModalNavPadSelector((pads) => pads[1] ?? null);
  menuFrame(pad(), pad());
  menuFrame(pad([PAD.RB]), pad());
  assert.deepEqual(seen, []);
  menuFrame(pad(), pad([PAD.LB]));
  assert.deepEqual(seen, [-1]);
  setModalNavPadSelector(null);
  menuFrame(pad(), pad());
  menuFrame(pad([PAD.RB]), pad());
  assert.deepEqual(seen, [-1, 1]);
  off();

  globalInputDeviceTracker.reportActivity('keyboard_mouse', performance.now() + 10_000);
  const p2 = new LocalPadInput();
  const second = new GamepadAdapter({ padIndex: 1, getPads: () => [null, pad([PAD.RT], [1, 0, 0, 0])], isPageActive: () => true });
  let changes = 0;
  const unsubscribe = globalInputDeviceTracker.subscribe(() => { changes += 1; });
  for (let i = 0; i < 30; i++) { second.poll(p2, p2); p2.tickBuffers(DT); }
  unsubscribe();
  assert.equal(changes, 0);
});

test('the glyphs say the buttons', () => {
  const glyphs = { PARRY: 'RB', DASH: 'LB', HEAVY: 'RB', Q: 'LT', C: 'B', M: 'D-UP', V: 'VIEW', E: 'A', F: 'RB' } as const;
  for (const [token, glyph] of Object.entries(glyphs)) assert.equal(resolveInputGlyph(token as keyof typeof glyphs, 'gamepad'), glyph);
});
