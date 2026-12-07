import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Camera } from '../../engine/Camera';
import { InputManager } from '../../engine/InputManager';
import {
  computeMobileLayout,
  computeTitleLayoutMode,
  computeTouchClusterGeometry,
  LOW_HEIGHT_OVERLAY_MAX_PX,
  MIN_ACTION_GAP_PX,
  MIN_CLUSTER_STICK_GAP_PX,
  MIN_MOBILE_COMBAT_CLEARANCE_RATIO,
  MIN_TOUCH_TARGET_PX,
  parseTouchOverride,
} from './viewportLayout';

function collectTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

test('parseTouchOverride parses ?touch=1, ?touch=0, and auto cleanly', () => {
  assert.equal(parseTouchOverride('?touch=1'), 'force-on');
  assert.equal(parseTouchOverride('?seed=ABC&touch=0'), 'force-off');
  assert.equal(parseTouchOverride('?seed=ABC'), 'auto');
  assert.equal(parseTouchOverride(''), 'auto');
});

test('Desktop viewports and ?touch=0 override keep desktop layout intact and activate 2-col title dashboard', () => {
  const desktopCases = [
    { width: 1280, height: 720, coarsePointer: false, hasTouchPoints: false },
    { width: 1366, height: 768, coarsePointer: false, hasTouchPoints: false },
    { width: 1440, height: 900, coarsePointer: false, hasTouchPoints: false },
    { width: 1920, height: 1080, coarsePointer: false, hasTouchPoints: true }, // Touchscreen laptop
  ];

  for (const vp of desktopCases) {
    const layout = computeMobileLayout({ ...vp, touchOverride: 'auto' });
    assert.equal(layout.mode, 'desktop', `Expected desktop mode for ${vp.width}x${vp.height}`);
    assert.equal(layout.titleLayoutMode, 'desktop-two-col', `Expected 2-col title on ${vp.width}x${vp.height}`);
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
  // Low-height safety flag still protects modals when height <= 500px
  assert.equal(forcedDesktop.isLowHeightOverlay, true);
  assert.equal(forcedDesktop.titleLayoutMode, 'landscape-compact');
});

test('Compact landscape title layout activates for height <= 500px (667x375 through 932x430 & 900x500)', () => {
  assert.equal(LOW_HEIGHT_OVERLAY_MAX_PX, 500);
  const compactLandscapeCases = [
    [667, 375],
    [740, 360],
    [844, 390],
    [915, 412],
    [932, 430],
    [900, 500],
  ] as const;

  for (const [w, h] of compactLandscapeCases) {
    assert.equal(computeTitleLayoutMode(w, h), 'landscape-compact', `Expected landscape-compact for ${w}x${h}`);
    const layout = computeMobileLayout({
      width: w,
      height: h,
      coarsePointer: true,
      hasTouchPoints: true,
      touchOverride: 'auto',
    });
    assert.equal(layout.isLowHeightOverlay, true, `${w}x${h} must set isLowHeightOverlay`);
    assert.equal(layout.titleLayoutMode, 'landscape-compact');
  }

  // Portrait stacks cleanly; 1280x720 / 1366x768 use 2-col desktop
  assert.equal(computeTitleLayoutMode(375, 667), 'stacked');
  assert.equal(computeTitleLayoutMode(390, 844), 'stacked');
  assert.equal(computeTitleLayoutMode(1280, 720), 'desktop-two-col');
  assert.equal(computeTitleLayoutMode(1366, 768), 'desktop-two-col');
});

test('Mobile landscape viewports activate compact HUD, >=75% clearance, >=44px targets, and zero cluster overlap', () => {
  const landscapeDevices = [
    { name: 'iPhone SE', width: 667, height: 375, safe: { left: 0, right: 0, top: 0, bottom: 0 } },
    { name: 'iPhone 14 (notch)', width: 844, height: 390, safe: { left: 44, right: 44, top: 0, bottom: 21 } },
    { name: 'Pixel 7', width: 915, height: 412, safe: { left: 24, right: 24, top: 0, bottom: 16 } },
    { name: 'iPhone 15 Pro Max', width: 932, height: 430, safe: { left: 50, right: 50, top: 0, bottom: 21 } },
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
    assert.equal(layout.isLowHeightOverlay, dev.height <= LOW_HEIGHT_OVERLAY_MAX_PX);
    assert.ok(
      layout.combatClearanceRatio >= MIN_MOBILE_COMBAT_CLEARANCE_RATIO,
      `${dev.name} clearance ${layout.combatClearanceRatio} must be >= ${MIN_MOBILE_COMBAT_CLEARANCE_RATIO}`,
    );
    assert.ok(
      layout.touchMetrics.actionButtonPx >= MIN_TOUCH_TARGET_PX,
      `${dev.name} action button size ${layout.touchMetrics.actionButtonPx} must be >= ${MIN_TOUCH_TARGET_PX}px`,
    );
    assert.ok(
      layout.touchMetrics.utilityButtonPx >= MIN_TOUCH_TARGET_PX,
      `${dev.name} utility button size ${layout.touchMetrics.utilityButtonPx} must be >= ${MIN_TOUCH_TARGET_PX}px`,
    );
    assert.ok(
      layout.touchMetrics.actionGapPx >= MIN_ACTION_GAP_PX,
      `${dev.name} action gap ${layout.touchMetrics.actionGapPx} must be >= ${MIN_ACTION_GAP_PX}px`,
    );
    assert.ok(
      layout.touchMetrics.clusterStickGapPx >= MIN_CLUSTER_STICK_GAP_PX,
      `${dev.name} cluster-to-stick gap ${layout.touchMetrics.clusterStickGapPx} must be >= ${MIN_CLUSTER_STICK_GAP_PX}px`,
    );
    assert.ok(
      layout.touchMetrics.idleOpacity <= 0.65 && layout.touchMetrics.activeOpacity > layout.touchMetrics.idleOpacity,
      `${dev.name} touch controls must use low idle opacity`,
    );

    const geom = computeTouchClusterGeometry(layout, dev.safe);
    assert.equal(geom.hasAnyOverlap, false, `${dev.name} touch clusters must never overlap or clip`);
    assert.ok(
      geom.minRightClusterGapPx >= MIN_ACTION_GAP_PX,
      `${dev.name} min right-cluster gap ${geom.minRightClusterGapPx} must be >= ${MIN_ACTION_GAP_PX}px`,
    );
    assert.ok(
      geom.aimStick.left - geom.actionButtons.dash.right >= MIN_CLUSTER_STICK_GAP_PX,
      `${dev.name} dash-to-fire-stick gap must be >= ${MIN_CLUSTER_STICK_GAP_PX}px`,
    );
    assert.ok(
      geom.centerCorridorWidthPx >= 180,
      `${dev.name} center combat corridor ${geom.centerCorridorWidthPx}px must stay wide open`,
    );
    assert.ok(
      geom.topClearancePx >= 160,
      `${dev.name} vertical clearance ${geom.topClearancePx}px between top HUD and controls`,
    );
  }
});

test('Mobile portrait viewports activate portrait bottom-deck layout with >=44px targets and zero overlap', () => {
  const portraitDevices = [
    { name: 'Compact Android', width: 360, height: 640 },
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
    assert.ok(layout.touchMetrics.actionButtonPx >= MIN_TOUCH_TARGET_PX);
    assert.ok(layout.touchMetrics.utilityButtonPx >= MIN_TOUCH_TARGET_PX);

    const geom = computeTouchClusterGeometry(layout, { top: 44, bottom: 24 });
    assert.equal(geom.hasAnyOverlap, false, `${dev.name} portrait clusters must not overlap`);
    assert.ok(
      geom.minRightClusterGapPx >= MIN_ACTION_GAP_PX,
      `${dev.name} portrait min right-cluster gap ${geom.minRightClusterGapPx} must be >= ${MIN_ACTION_GAP_PX}px`,
    );
    assert.ok(
      geom.centerCorridorWidthPx >= 60,
      `${dev.name} portrait horizontal gap between utility and action cluster (${geom.centerCorridorWidthPx}px) must stay clear`,
    );
  }
});

test('Scrollable overlays and CSS enforce justify-start + modal-scroll-stage + safe-areas (zero y < 0 clipping traps)', () => {
  const cssPath = path.resolve(process.cwd(), 'src/ui/mobile/mobileLayout.css');
  const css = fs.readFileSync(cssPath, 'utf8');

  // CSS invariants: combat canvas uses touch-action: none; scrollable overlays use pan-y + justify-start + safe-area insets
  assert.match(css, /\.app-viewport\s*\{[^}]*touch-action:\s*none;/s);
  assert.match(css, /\.modal-backdrop-scroll\s*\{[^}]*justify-content:\s*flex-start;/s);
  assert.match(css, /\.modal-backdrop-scroll\s*\{[^}]*overflow-y:\s*auto;/s);
  assert.match(css, /\.modal-backdrop-scroll\s*\{[^}]*touch-action:\s*pan-y;/s);
  assert.doesNotMatch(css, /\.modal-backdrop-scroll\s*\{[^}]*justify-content:\s*center/s);
  assert.match(css, /\.modal-scroll-stage\s*\{[^}]*min-height:\s*100%;/s);
  assert.match(css, /\.modal-scroll-stage\s*\{[^}]*var\(--safe-top\)[^}]*var\(--safe-bottom\)/s);
  assert.match(css, /@media\s*\(max-height:\s*500px\)/);
  assert.match(css, /@media\s*\(max-height:\s*500px\)\s*and\s*\(min-width:\s*560px\)/);
  assert.match(css, /@media\s*\(min-width:\s*960px\)\s*and\s*\(min-height:\s*501px\)/);

  // TSX audit across every UI component: no modal-backdrop-scroll container may combine overflow scrolling with justify-center
  const uiDir = path.resolve(process.cwd(), 'src/ui');
  const tsxFiles = collectTsxFiles(uiDir);
  let checkedBackdrops = 0;

  for (const file of tsxFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(process.cwd(), file);
    const classMatches = content.matchAll(/className=(?:"([^"]*modal-backdrop-scroll[^"]*)"|\{`([^`]*modal-backdrop-scroll[^`]*)`\})/g);
    for (const match of classMatches) {
      checkedBackdrops++;
      const cls = match[1] ?? match[2] ?? '';
      assert.doesNotMatch(
        cls,
        /\bjustify-center\b/,
        `${rel}: modal-backdrop-scroll must NOT use justify-center (clips top content to y < 0)`,
      );
      assert.match(
        cls,
        /\bflex-col\b/,
        `${rel}: modal-backdrop-scroll must use flex-col so vertical alignment is controlled by justify-start`,
      );
      assert.match(
        cls,
        /\bjustify-start\b/,
        `${rel}: modal-backdrop-scroll must explicitly use justify-start`,
      );
      assert.ok(
        content.includes('modal-scroll-stage') && content.includes('my-auto'),
        `${rel}: modal-backdrop-scroll must pair with modal-scroll-stage (min-h-full) and inner my-auto`,
      );
    }
  }

  assert.ok(checkedBackdrops >= 8, `Expected at least 8 scrollable overlay backdrops audited, found ${checkedBackdrops}`);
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
