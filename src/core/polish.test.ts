import test from 'node:test';
import assert from 'node:assert/strict';
import { applyRun, dailyKey, dailySeed, emptyProfile, formatPlayTime, sanitizeProfile } from './profile';
import type { GameEvents } from './types';
import { World } from './World';
import { sanitizeShakeScale } from './world/worldPersistence';
import { FEEL, SHAKE_SCALE_OPTIONS } from '../data/feel';
import { getWeaponImpact } from '../data/weaponImpactTable';
import { Camera } from '../engine/Camera';
import { EventBus } from '../engine/EventBus';
import { GameLoop } from '../engine/GameLoop';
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
  const gp = new GamepadAdapter({ getPads: () => [current] });

  assert.equal(gp.poll(input, actions), true);
  assert.equal(input.getSnapshot().moveX, 0, 'drift inside the deadzone must not move the hero');

  current = pad({ axes: [1, 0, 0, -1], values: { 7: 1 }, pressed: [7] });
  gp.poll(input, actions);
  let s = input.getSnapshot();
  assert.ok(s.moveX > 0.9);
  assert.equal(s.virtualAimActive, true);
  assert.ok(Math.abs(s.virtualAimAngle - -Math.PI / 2) < 0.01, 'right stick up aims up');
  assert.equal(s.primaryHeld, true, 'RT fires');

  // dash on LB: edge triggered (holding it must not re-trigger)
  current = pad({ axes: [1, 0, 0, -1], pressed: [4] });
  gp.poll(input, actions);
  assert.equal(input.consumeDashBuffer(), true);
  gp.poll(input, actions);
  assert.equal(input.consumeDashBuffer(), false);

  current = pad({ pressed: [0, 3, 9] });
  gp.poll(input, actions);
  assert.deepEqual(calls, ['interact', 'cycle1', 'pause']);

  // unplugging releases everything (no stuck running)
  current = null;
  assert.equal(gp.poll(input, actions), false);
  s = input.getSnapshot();
  assert.equal(s.moveX, 0);
  assert.equal(s.primaryHeld, false);
});

test('gamepad: shooting while running aims along the movement direction', () => {
  const input = new InputManager();
  const gp = new GamepadAdapter({ getPads: () => [pad({ axes: [-1, 0, 0, 0], values: { 7: 1 }, pressed: [7] })] });
  gp.poll(input, { interact: () => undefined, cycleWeapon: () => undefined, togglePause: () => undefined });
  const s = input.getSnapshot();
  assert.equal(s.virtualAimActive, true);
  assert.ok(Math.abs(Math.abs(s.virtualAimAngle) - Math.PI) < 0.01);
  assert.equal(s.primaryHeld, true);
});

test('FEEL catalog integrity and Camera shakeScale (1, 0.5, 0) + directional kick', () => {
  assert.deepEqual(
    SHAKE_SCALE_OPTIONS.map((o) => o.value),
    [1, 0.5, 0],
  );
  assert.equal(sanitizeShakeScale('0'), 0);
  assert.equal(sanitizeShakeScale('0.5'), 0.5);
  assert.equal(sanitizeShakeScale('invalid'), 1);

  assert.ok(FEEL.hitFlash.enemySec >= 0.08 && FEEL.hitFlash.enemySec <= 0.12);
  assert.ok(FEEL.hitFlash.shieldSec >= 0.09 && FEEL.hitFlash.shieldSec <= 0.12);
  assert.ok(FEEL.hitFlash.playerSec >= 0.14 && FEEL.hitFlash.playerSec <= 0.2);
  assert.ok(FEEL.slowMo.bossKillScale > 0 && FEEL.slowMo.bossKillScale < 1);
  assert.ok(FEEL.slowMo.roomClearScale > 0 && FEEL.slowMo.roomClearScale < 1);
  assert.ok(FEEL.audio.volumeJitterMin >= 0.85 && FEEL.audio.volumeJitterMax <= 1.15);
  assert.ok(FEEL.audio.volumeJitterMin < 1 && FEEL.audio.volumeJitterMax > 1);

  const camFull = new Camera();
  camFull.setShakeScale(1);
  camFull.addTrauma(0.8);
  camFull.kick(-1, 0, 8);
  camFull.updateShake(0.016);
  const fullMag = Math.hypot(camFull.shakeX, camFull.shakeY);
  assert.ok(fullMag > 1, 'shakeScale=1 must produce noticeable shake + directional kick');

  const camHalf = new Camera();
  camHalf.setShakeScale(0.5);
  camHalf.addTrauma(0.8);
  camHalf.kick(-1, 0, 8);
  camHalf.updateShake(0.016);
  const halfMag = Math.hypot(camHalf.shakeX, camHalf.shakeY);
  assert.ok(Math.abs(halfMag - fullMag * 0.5) < 1e-6, 'shakeScale=0.5 must halve the combined shake offset');

  const camOff = new Camera();
  camOff.setShakeScale(0);
  camOff.addTrauma(1.0);
  camOff.kick(1, -1, 12);
  camOff.updateShake(0.016);
  assert.equal(camOff.shakeX, 0, 'shakeScale=0 must force shakeX to exact 0');
  assert.equal(camOff.shakeY, 0, 'shakeScale=0 must force shakeY to exact 0');
});

test('GameLoop triggerSlowMo scales accumulation smoothly and returns cleanly to 1.0', () => {
  const fixedDts: number[] = [];
  const fixedDt = 1 / 60;
  const loop = new GameLoop(
    {
      onFixedUpdate: (dt) => fixedDts.push(dt),
      onRender: () => {},
    },
    { fixedDt, maxFrameDt: 0.05, maxSubSteps: 5 },
  );

  assert.equal(loop.timeScale, 1);
  loop.triggerSlowMo(0.3, 0.2);
  assert.ok(Math.abs(loop.timeScale - 0.3) < 1e-6, 'slowMo must start at requested scale');

  // Step 0.05s at 0.3x -> only 0.015s accumulated (< 1/60s), so 0 fixed ticks execute
  const early = loop.stepFrame(0.05);
  assert.equal(early.stepsExecuted, 0);
  assert.ok(loop.timeScale < 1, 'slowMo should still be active midway');

  // Advance well past 0.2s total duration; verify timeScale ramps smoothly back to exact 1.0
  for (let i = 0; i < 6; i++) {
    loop.stepFrame(0.04);
  }
  assert.equal(loop.timeScale, 1, 'timeScale must return strictly to 1.0 after slowMo finishes');

  // Every fixed update that ran must have received exact fixedDt
  assert.ok(fixedDts.length > 0);
  for (const dt of fixedDts) {
    assert.ok(Math.abs(dt - fixedDt) < 1e-9);
  }

  // Subsequent normal frame executes full normal cadence without residual slow-mo state
  loop.resetAccumulator();
  const resumed = loop.stepFrame(fixedDt * 2);
  assert.equal(resumed.stepsExecuted, 2);
  assert.equal(loop.timeScale, 1);
});

test('Player and Enemy elastic squashX/squashY recover smoothly to 1 without altering coordinates or radius', () => {
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'FEEL99');
  const player = world.player;
  const enemy = world.enemies[0];
  assert.ok(enemy, 'initial room must have at least one enemy');

  // Initial rest state
  assert.equal(player.squashX, 1);
  assert.equal(player.squashY, 1);
  assert.equal(player.recoilKick, 0);
  assert.equal(enemy.squashX, 1);
  assert.equal(enemy.squashY, 1);
  assert.equal(enemy.recoilKick, 0);

  const origPlayer = { x: player.x, y: player.y, r: player.radius };
  const origEnemy = { x: enemy.x, y: enemy.y, r: enemy.radius };

  player.squashX = FEEL.squash.playerDash.x;
  player.squashY = FEEL.squash.playerDash.y;
  player.recoilKick = getWeaponImpact('sniper').recoilKick;
  enemy.squashX = FEEL.squash.enemyCritHit.x;
  enemy.squashY = FEEL.squash.enemyCritHit.y;
  enemy.recoilKick = getWeaponImpact('sniper').enemyYieldPx;

  // Step visual pools only for 0.6s -> elastic recovery returns cleanly to (1, 1, 0)
  for (let i = 0; i < 36; i++) {
    world.updateVisualPools(1 / 60);
  }

  assert.equal(player.squashX, 1);
  assert.equal(player.squashY, 1);
  assert.equal(player.recoilKick, 0);
  assert.equal(enemy.squashX, 1);
  assert.equal(enemy.squashY, 1);
  assert.equal(enemy.recoilKick, 0);

  // Strictly visual: coordinates and collision radii are untouched
  assert.equal(player.x, origPlayer.x);
  assert.equal(player.y, origPlayer.y);
  assert.equal(player.radius, origPlayer.r);
  assert.equal(enemy.x, origEnemy.x);
  assert.equal(enemy.y, origEnemy.y);
  assert.equal(enemy.radius, origEnemy.r);
});
