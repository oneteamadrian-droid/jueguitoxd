import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera } from '../../engine/Camera';
import { InputManager } from '../../engine/InputManager';
import {
  computeMobileLayout,
  LOW_HEIGHT_OVERLAY_MAX_PX,
  MIN_MOBILE_COMBAT_CLEARANCE_RATIO,
  parseTouchOverride,
} from './viewportLayout';

test('parseTouchOverride parses ?touch=1, ?touch=0, and auto cleanly', () => {
  assert.equal(parseTouchOverride('?touch=1'), 'force-on');
  assert.equal(parseTouchOverride('?seed=ABC&touch=0'), 'force-off');
  assert.equal(parseTouchOverride('?seed=ABC'), 'auto');
  assert.equal(parseTouchOverride(''), 'auto');
});

test('Desktop viewports and ?touch=0 override keep desktop layout completely intact', () => {
  const desktopCases = [
    { width: 1280, height: 720, coarsePointer: false, hasTouchPoints: false },
    { width: 1440, height: 900, coarsePointer: false, hasTouchPoints: false },
    { width: 1920, height: 1080, coarsePointer: false, hasTouchPoints: true }, // Touchscreen laptop
  ];

  for (const vp of desktopCases) {
    const layout = computeMobileLayout({ ...vp, touchOverride: 'auto' });
    assert.equal(layout.mode, 'desktop', `Expected desktop mode for ${vp.width}x${vp.height}`);
    assert.equal(layout.isTouchMode, false);
    assert.equal(layout.isMobileCompactHud, false);
    assert.equal(layout.isLowHeightOverlay, false);
    assert.equal(layout.combatClearanceRatio, 1);
  }

  // Explicit ?touch=0 must force desktop even on phone dimensions with coarse pointer
  const forcedDesktop = computeMobileLayout({
    width: 844,
    height: 390,
    coarsePointer: true,
    hasTouchPoints: true,
    touchOverride: 'force-off',
  });
  assert.equal(forcedDesktop.mode, 'desktop');
  assert.equal(forcedDesktop.isTouchMode, false);
  assert.equal(forcedDesktop.isMobileCompactHud, false);
  // Low-height safety flag still protects modals if height <= 430px
  assert.equal(forcedDesktop.isLowHeightOverlay, true);
});

test('Mobile landscape viewports (667x375, 844x390, 915x412, 932x430) activate compact HUD, >=75% clearance & 40-44px targets', () => {
  const landscapeDevices = [
    { name: 'iPhone SE', width: 667, height: 375 },
    { name: 'iPhone 14', width: 844, height: 390 },
    { name: 'Pixel 7', width: 915, height: 412 },
    { name: 'iPhone 15 Pro Max', width: 932, height: 430 },
  ];

  for (const dev of landscapeDevices) {
    const layout = computeMobileLayout({
      width: dev.width,
      height: dev.height,
      coarsePointer: true,
      hasTouchPoints: true,
      touchOverride: 'auto',
    });

    assert.equal(layout.mode, 'mobile-landscape', `${dev.name} must enter mobile-landscape`);
    assert.equal(layout.orientation, 'landscape');
    assert.equal(layout.isTouchMode, true);
    assert.equal(layout.isMobileCompactHud, true);
    assert.equal(
      layout.isLowHeightOverlay,
      dev.height <= LOW_HEIGHT_OVERLAY_MAX_PX,
      `${dev.name} low-height overlay check`,
    );
    assert.ok(
      layout.combatClearanceRatio >= MIN_MOBILE_COMBAT_CLEARANCE_RATIO,
      `${dev.name} (${dev.width}x${dev.height}) clearance ${layout.combatClearanceRatio} must be >= ${MIN_MOBILE_COMBAT_CLEARANCE_RATIO}`,
    );
    assert.ok(
      layout.touchMetrics.actionButtonPx >= 40 && layout.touchMetrics.actionButtonPx <= 44,
      `${dev.name} action button size ${layout.touchMetrics.actionButtonPx} must be 40-44px`,
    );
    assert.ok(
      layout.touchMetrics.utilityButtonPx >= 40 && layout.touchMetrics.utilityButtonPx <= 44,
      `${dev.name} utility button size ${layout.touchMetrics.utilityButtonPx} must be 40-44px`,
    );
    assert.ok(
      layout.touchMetrics.idleOpacity <= 0.65 && layout.touchMetrics.activeOpacity > layout.touchMetrics.idleOpacity,
      `${dev.name} touch controls must use low idle opacity`,
    );
  }
});

test('Mobile portrait viewports (375x667, 390x844, 412x915) activate portrait bottom-deck layout with >=75% clearance', () => {
  const portraitDevices = [
    { name: 'iPhone SE', width: 375, height: 667 },
    { name: 'iPhone 14', width: 390, height: 844 },
    { name: 'Pixel 7', width: 412, height: 915 },
  ];

  for (const dev of portraitDevices) {
    const layout = computeMobileLayout({
      width: dev.width,
      height: dev.height,
      coarsePointer: true,
      hasTouchPoints: true,
      touchOverride: 'auto',
    });

    assert.equal(layout.mode, 'mobile-portrait', `${dev.name} must enter mobile-portrait`);
    assert.equal(layout.orientation, 'portrait');
    assert.equal(layout.isTouchMode, true);
    assert.equal(layout.isMobileCompactHud, true);
    assert.equal(layout.isLowHeightOverlay, false);
    assert.ok(
      layout.combatClearanceRatio >= MIN_MOBILE_COMBAT_CLEARANCE_RATIO,
      `${dev.name} portrait clearance ${layout.combatClearanceRatio} must be >= ${MIN_MOBILE_COMBAT_CLEARANCE_RATIO}`,
    );
    assert.ok(layout.touchMetrics.actionButtonPx >= 40 && layout.touchMetrics.actionButtonPx <= 44);
  }
});

test('Camera adapts zoom cleanly across desktop, mobile landscape, and portrait without distortion or room leakage', () => {
  const cam = new Camera();

  // Desktop zoom stays identical to baseline (1.32x at 1280x720, 1.28x boss)
  assert.equal(cam.computeTargetZoom(1280, 720, false), 1.32);
  assert.equal(cam.computeTargetZoom(1280, 720, true), 1.28);
  assert.ok(cam.computeTargetZoom(1920, 1080, false) > 1.32);

  // Mobile landscape (667x375 & 844x390): zooms out uniformly to preserve ~470 world px vertical sightline
  for (const [w, h] of [
    [667, 375],
    [844, 390],
    [932, 430],
  ] as const) {
    const normalZoom = cam.computeTargetZoom(w, h, false);
    const bossZoom = cam.computeTargetZoom(w, h, true);
    assert.ok(normalZoom < 1.05 && normalZoom >= 0.72, `Landscape ${w}x${h} zoom ${normalZoom} out of range`);
    assert.ok(bossZoom <= normalZoom, `Boss room zoom ${bossZoom} must be <= normal zoom ${normalZoom}`);

    cam.setZoom(normalZoom);
    const vis = cam.getVisibleWorldSize(w, h);
    assert.ok(
      vis.height >= 455 && vis.height <= 500,
      `Landscape ${w}x${h} visible world height ${vis.height.toFixed(1)} should preserve fair vertical sightline`,
    );

    // Strict room clamping in both landscape & rotated portrait orientations
    const roomW = 1520;
    const roomH = 960;
    cam.snapToClamped(120, 120, roomW, roomH, w, h);
    const bounds = cam.getVisibleWorldBounds(w, h);
    assert.ok(bounds.left >= -0.5 && bounds.top >= -0.5);
    assert.ok(bounds.right <= roomW + 0.5 && bounds.bottom <= roomH + 0.5);

    // Uniform zoom inversion preserves 1:1 world aspect (no hitbox deformation)
    const input = new InputManager();
    input.pointer.screenX = w * 0.5 + 80;
    input.pointer.screenY = h * 0.5 - 40;
    input.updateWorldPointer(cam.x, cam.y, w, h, cam.zoom);
    assert.ok(Math.abs((input.pointer.worldX - cam.x) - 80 / cam.zoom) < 1e-6);
    assert.ok(Math.abs((input.pointer.worldY - cam.y) - (-40) / cam.zoom) < 1e-6);
  }

  // Portrait (390x844): zooms uniformly to preserve ~460 world px horizontal sightline
  const portraitZoom = cam.computeTargetZoom(390, 844, false);
  assert.ok(portraitZoom < 1.0 && portraitZoom >= 0.72);
  cam.setZoom(portraitZoom);
  const visPortrait = cam.getVisibleWorldSize(390, 844);
  assert.ok(visPortrait.width >= 445 && visPortrait.width <= 480);

  // Clean rotation transition: portrait -> landscape recalculates smoothly toward landscape target
  const landscapeTarget = cam.computeTargetZoom(844, 390, false);
  for (let i = 0; i < 60; i++) {
    cam.updateZoom(844, 390, false, 1 / 60);
  }
  assert.ok(Math.abs(cam.zoom - landscapeTarget) < 0.01, 'Zoom should converge cleanly after orientation change');
});
