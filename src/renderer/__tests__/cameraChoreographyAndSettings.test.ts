import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../../engine/EventBus';
import type { GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { AudioEngine } from '../../engine/AudioEngine';
import {
  applyCombatCameraRecoil, createCombatCameraChoreographyState, resolveCombatCameraView,
  stepCombatCameraChoreography, triggerCombatCameraMicroZoom,
} from '../combatCameraChoreography';
import {
  clampChainPitchStep, computeChainChimePitchMult, createBossSpectacleState,
  recordCombatChainBurst, stepBossSpectacleAndCombo, triggerBossSpectacle,
} from '../layers/bossSpectacleAndComboFeedback';
import {
  DEFAULT_AUDIO_VOLUMES, readGraphicsQualityPref, readMasterVolumePref, readMusicVolumePref,
  readSfxVolumePref, sanitizeGraphicsQuality, sanitizeVolume, writeGraphicsQualityPref,
  writeMasterVolumePref, writeMusicVolumePref, writeSfxVolumePref,
} from '../../core/world/worldPersistence';

test('combatCameraChoreography enforces look-ahead, recoil, zoom bounds and zeroes under reducedMotion', () => {
  const s = createCombatCameraChoreographyState();
  for (let i = 0; i < 40; i++) stepCombatCameraChoreography(s, { dtSec: 0.05, aimDirX: 1, aimDirY: 0, isHub: false, reducedMotion: false });
  assert.ok(Math.hypot(s.lookAheadX, s.lookAheadY) > 30 && Math.hypot(s.lookAheadX, s.lookAheadY) <= 42);
  for (let i = 0; i < 4; i++) applyCombatCameraRecoil(s, 1, 0, 12, false);
  assert.ok(Math.hypot(s.recoilX, s.recoilY) <= 14.0001 && s.recoilX < 0);
  triggerCombatCameraMicroZoom(s, 'boss_phase', false);
  assert.ok(s.zoomScale >= 1.0 && s.zoomScale <= 1.06);
  const view = resolveCombatCameraView(s, { x: 400, y: 300, zoom: 1.25, shakeX: 2, shakeY: -1 });
  assert.ok(Number.isFinite(view.aimX) && Number.isFinite(view.zoom) && view.zoom > 1.25);
  stepCombatCameraChoreography(s, { dtSec: 0.016, aimDirX: 1, aimDirY: 1, isHub: false, reducedMotion: true });
  assert.deepEqual([s.lookAheadX, s.lookAheadY, s.recoilX, s.recoilY, s.zoomScale], [0, 0, 0, 0, 1]);
  stepCombatCameraChoreography(s, { dtSec: 0.1, aimDirX: 1, aimDirY: 0, isHub: true, reducedMotion: false });
  assert.equal(s.lookAheadX, 0);
});

test('boss spectacle and combo chain trackers stay finite and clamp pitch steps 0..6', () => {
  const st = createBossSpectacleState();
  const world = new World(new EventBus<GameEvents>(3), 'SPEC-TEST');
  triggerBossSpectacle(st, { kind: 'phase', title: 'WARDEN', subtitle: 'FASE II', x: 320, y: 240 });
  assert.ok(st.bannerRemainingSec > 0 && st.rings.some((r) => r.active));
  let lastStep = -1;
  for (let i = 0; i < 10; i++) {
    const res = recordCombatChainBurst(st, { kind: 'kill', x: 100 + i * 8, y: 120, angle: 0.4, nowMs: i * 80 });
    assert.ok(res.pitchStep >= 0 && res.pitchStep <= 6);
    lastStep = res.pitchStep;
  }
  assert.equal(lastStep, 6);
  assert.equal(clampChainPitchStep(-5), 0);
  assert.equal(clampChainPitchStep(99), 6);
  assert.ok(computeChainChimePitchMult(6) > computeChainChimePitchMult(0));
  stepBossSpectacleAndCombo(st, world, 0.05);
  assert.ok(st.rings.every((r) => Number.isFinite(r.radius) && Number.isFinite(r.life)));
  assert.ok(st.sparks.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
});

test('worldPersistence round-trips clamped volumes, graphics quality, and mute-safe AudioEngine sliders', () => {
  const prevWin = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    innerWidth: 1920,
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } },
  };
  try {
    assert.deepEqual([readMasterVolumePref(), readMusicVolumePref(), readSfxVolumePref()], [DEFAULT_AUDIO_VOLUMES.masterVolume, DEFAULT_AUDIO_VOLUMES.musicVolume, DEFAULT_AUDIO_VOLUMES.sfxVolume]);
    assert.equal(readGraphicsQualityPref(false), 'high');
    writeMasterVolumePref(1.8); writeMusicVolumePref(-0.4); writeSfxVolumePref(0.45); writeGraphicsQualityPref('low');
    assert.deepEqual([readMasterVolumePref(), readMusicVolumePref(), readSfxVolumePref(), readGraphicsQualityPref(false)], [1, 0, 0.45, 'low']);
    assert.equal(sanitizeVolume('bad', 0.75), 0.75);
    assert.equal(sanitizeGraphicsQuality('invalid', false), 'high');
    const audio = new AudioEngine();
    audio.setMasterVolume(0.6); audio.setMusicVolume(0.4); audio.setSfxVolume(0.8);
    audio.toggleMute(); audio.toggleMusicMute();
    assert.deepEqual([audio.masterVolume, audio.musicVolume, audio.sfxVolume], [0.6, 0.4, 0.8]);
  } finally {
    (globalThis as { window?: unknown }).window = prevWin;
  }
});
