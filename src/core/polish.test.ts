import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRun, dailyKey, dailySeed, emptyProfile, formatPlayTime, sanitizeProfile } from './profile';
import { GamepadAdapter, type PadLike } from '../engine/GamepadAdapter';
import { InputManager } from '../engine/InputManager';

test('daily seed: identical for everyone on the same day, different on another day, always 6 chars', () => {
  const a = dailySeed(new Date(2026, 11, 2, 3, 0));
  const b = dailySeed(new Date(2026, 11, 2, 23, 59));
  const c = dailySeed(new Date(2026, 11, 3, 0, 1));
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9A-Z]{6}$/);
  assert.equal(dailyKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('profile survives corrupted storage and never produces NaN/negatives', () => {
  assert.deepEqual(sanitizeProfile(null), emptyProfile());
  assert.deepEqual(sanitizeProfile('hola'), emptyProfile());
  const p = sanitizeProfile({ runs: -5, kills: 'x', bestStage: 7.9, daily: { '2026-01-01': 10, basura: 5, '2026-01-02': -1 } });
  assert.equal(p.runs, 0);
  assert.equal(p.kills, 0);
  assert.equal(p.bestStage, 7);
  assert.deepEqual(p.daily, { '2026-01-01': 10, '2026-01-02': 0 });
});

test('applyRun accumulates totals, detects records and keeps only 30 daily entries', () => {
  let prof = emptyProfile();
  let r = applyRun(prof, { stage: 2, roomInStage: 3, kills: 40, seconds: 300, coop: false, score: 5000, dailyKey: null });
  prof = r.profile;
  assert.equal(prof.runs, 1);
  assert.equal(prof.bestStage, 2);
  assert.ok(r.records.some((x) => x.includes('etapa')));
  r = applyRun(prof, { stage: 1, roomInStage: 4, kills: 10, seconds: 60, coop: true, score: 100, dailyKey: null });
  assert.equal(r.records.length, 0, 'a worse run is not a record');
  assert.equal(r.profile.bestStage, 2);
  assert.equal(r.profile.coopRuns, 1);
  assert.equal(r.profile.kills, 50);
  assert.equal(prof.runs, 1, 'applyRun is pure');
  for (let i = 1; i <= 40; i++) {
    const key = `2026-02-${String(i).padStart(2, '0')}`;
    prof = applyRun(prof, { stage: 1, roomInStage: 1, kills: 0, seconds: 0, coop: false, score: i, dailyKey: key }).profile;
  }
  assert.ok(Object.keys(prof.daily).length <= 30);
  assert.equal(formatPlayTime(59 * 60), '59 min');
  assert.equal(formatPlayTime(125 * 60), '2 h 5 min');
});

function pad(overrides: Partial<{ axes: number[]; pressed: number[]; values: Record<number, number> }> = {}): PadLike {
  const pressed = new Set(overrides.pressed ?? []);
  return {
    connected: true,
    axes: overrides.axes ?? [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.has(i), value: overrides.values?.[i] ?? (pressed.has(i) ? 1 : 0) })),
  };
}

test('gamepad: sticks move/aim, triggers fire, buttons fire once per press, deadzone ignores drift', () => {
  const input = new InputManager();
  let current: PadLike | null = pad({ axes: [0.05, -0.1, 0, 0] }); // stick drift only
  const calls: string[] = [];
  const actions = { interact: () => calls.push('interact'), cycleWeapon: (d: 1 | -1) => calls.push(`cycle${d}`), togglePause: () => calls.push('pause') };
  const gp = new GamepadAdapter(() => [current]);

  assert.equal(gp.poll(input, actions), true);
  assert.equal(input.getSnapshot().moveX, 0, 'drift inside the deadzone must not move the hero');

  current = pad({ axes: [1, 0, 0, -1], values: { 7: 1 }, pressed: [7] });
  gp.poll(input, actions);
  let s = input.getSnapshot();
  assert.ok(s.moveX > 0.9);
  assert.equal(s.virtualAimActive, true);
  assert.ok(Math.abs(s.virtualAimAngle - -Math.PI / 2) < 0.01, 'right stick up aims up');
  assert.equal(s.primaryHeld, true, 'RT fires');

  // dash on button A: edge triggered (holding it must not re-trigger)
  current = pad({ axes: [1, 0, 0, -1], pressed: [0] });
  gp.poll(input, actions);
  assert.equal(input.consumeDashBuffer(), true);
  gp.poll(input, actions);
  assert.equal(input.consumeDashBuffer(), false);

  current = pad({ pressed: [3, 15, 14, 9] });
  gp.poll(input, actions);
  assert.deepEqual(calls, ['interact', 'cycle-1', 'cycle1', 'pause']);

  // unplugging releases everything (no stuck running)
  current = null;
  assert.equal(gp.poll(input, actions), false);
  s = input.getSnapshot();
  assert.equal(s.moveX, 0);
  assert.equal(s.primaryHeld, false);
});

test('gamepad: shooting while running aims along the movement direction', () => {
  const input = new InputManager();
  const gp = new GamepadAdapter(() => [pad({ axes: [-1, 0, 0, 0], values: { 7: 1 }, pressed: [7] })]);
  gp.poll(input, { interact: () => undefined, cycleWeapon: () => undefined, togglePause: () => undefined });
  const s = input.getSnapshot();
  assert.equal(s.virtualAimActive, true);
  assert.ok(Math.abs(Math.abs(s.virtualAimAngle) - Math.PI) < 0.01);
  assert.equal(s.primaryHeld, true);
});
