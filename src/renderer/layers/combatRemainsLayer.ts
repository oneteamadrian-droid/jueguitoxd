/**
 * Fixed-cap grounded combat remains & progressive cover wear (`combatRemainsLayer.ts`):
 * - Dark coagulated blood stains (`MAX_BLOOD_STAINS = 192`, ring buffer overwriting oldest)
 *   sprayed directionally along impact/kill vectors, never competing with threat red or Act accents.
 * - Grounded fallen body outlines & dropped gear pieces (`MAX_FALLEN_IMPRINTS = 40`) so defeated
 *   enemies stay on the floor at near-zero per-frame cost (drawn once per frame in grounded pass).
 * - Beating bodies (`runtime.risingCorpses`): the same silhouette with a chest that swells in two knocks. When one is
 *   cut it becomes a normal fallen imprint; when it gets up it leaves the floor.
 * - Progressive cover & wall wear marks (`MAX_COVER_CHIPS = 96`) recording chips, hairline cracks,
 *   and scorch scuffs directly where shots strike concrete cover.
 * - Honors `getReducedViolencePreference()` (swaps blood for dry concrete dust/oil scuffs).
 * - Strictly GpuPen-compatible primitives (works identically in hybrid, ?renderer=gpu, and canvas).
 */
import type { RisingCorpse } from '../../core/factionTypes';
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { CORPSE_RULES } from '../../data/levantados';
import {
  BLOOD_DARK_HEX,
  BLOOD_DEEP_HEX,
  BLOOD_MID_HEX,
  ELEMENTAL_LIGHT_HEX,
  FIGURE_HEX,
} from '../../data/visualPalette';
import type { WallChipKind } from '../../data/weaponImpactTable';
import { evaluateRiftDoubleBeat } from '../../systems/activeReload';
import { getReducedViolencePreference } from '../../systems/screenClarity';
import { hashVisual32 } from '../depth/depth25DMetrics';

export const MAX_BLOOD_STAINS_HIGH = 192;
export const MAX_BLOOD_STAINS_LOW = 64;
export const MAX_FALLEN_IMPRINTS_HIGH = 40;
export const MAX_FALLEN_IMPRINTS_LOW = 16;
export const MAX_COVER_CHIPS_HIGH = 96;
export const MAX_COVER_CHIPS_LOW = 32;

interface BloodStainEntry {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  rx: number;
  ry: number;
  alpha: number;
  tone: 0 | 1 | 2;
  dropletDx: number;
  dropletDy: number;
  dropletR: number;
}

interface FallenImprintEntry {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  gearDx: number;
  gearDy: number;
  gearAngle: number;
  gearLen: number;
  isBoss: boolean;
}

interface CoverChipEntry {
  active: boolean;
  x: number;
  y: number;
  nx: number;
  ny: number;
  size: number;
  kind: WallChipKind;
  angle: number;
}

export interface CombatRemainsState {
  rngStep: number;
  bloodCursor: number;
  fallenCursor: number;
  chipCursor: number;
  activeBlood: number;
  activeFallen: number;
  activeChips: number;
  readonly blood: BloodStainEntry[];
  readonly fallen: FallenImprintEntry[];
  readonly chips: CoverChipEntry[];
  /** Bodies that were beating in the last frame. */
  beating: readonly RisingCorpse[];
}

function nextDet(state: CombatRemainsState, salt: number): number {
  state.rngStep = (state.rngStep + 1) | 0;
  return (hashVisual32(state.rngStep, salt, 2246822519) & 0x00ffffff) / 0x01000000;
}

export function createCombatRemainsState(): CombatRemainsState {
  return {
    rngStep: 1,
    bloodCursor: 0,
    fallenCursor: 0,
    chipCursor: 0,
    activeBlood: 0,
    activeFallen: 0,
    activeChips: 0,
    blood: Array.from({ length: MAX_BLOOD_STAINS_HIGH }, () => ({
      active: false, x: 0, y: 0, angle: 0, rx: 6, ry: 4, alpha: 0.5, tone: 0,
      dropletDx: 0, dropletDy: 0, dropletR: 2,
    })),
    fallen: Array.from({ length: MAX_FALLEN_IMPRINTS_HIGH }, () => ({
      active: false, x: 0, y: 0, angle: 0, radius: 14, gearDx: 10, gearDy: 4, gearAngle: 0, gearLen: 10, isBoss: false,
    })),
    chips: Array.from({ length: MAX_COVER_CHIPS_HIGH }, () => ({
      active: false, x: 0, y: 0, nx: 1, ny: 0, size: 6, kind: 'dust', angle: 0,
    })),
    beating: [],
  };
}

export function resetCombatRemainsState(state: CombatRemainsState): void {
  state.bloodCursor = 0;
  state.fallenCursor = 0;
  state.chipCursor = 0;
  state.activeBlood = 0;
  state.activeFallen = 0;
  state.activeChips = 0;
  state.beating = [];
  for (let i = 0; i < state.blood.length; i++) state.blood[i].active = false;
  for (let i = 0; i < state.fallen.length; i++) state.fallen[i].active = false;
  for (let i = 0; i < state.chips.length; i++) state.chips[i].active = false;
}

/** Stamps directional dark blood (or dry scuffs in reduced-violence mode) into the fixed ring buffer. */
export function stampBloodSpray(
  state: CombatRemainsState,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  count: number,
  spreadRadius: number,
  lowQuality: boolean,
): void {
  const cap = lowQuality ? MAX_BLOOD_STAINS_LOW : MAX_BLOOD_STAINS_HIGH;
  const n = lowQuality ? Math.max(1, Math.ceil(count * 0.5)) : count;
  const mag = Math.hypot(dirX, dirY);
  const ux = mag > 1e-4 ? dirX / mag : 1;
  const uy = mag > 1e-4 ? dirY / mag : 0;
  const baseAng = Math.atan2(uy, ux);

  for (let i = 0; i < n; i++) {
    const b = state.blood[state.bloodCursor % cap];
    state.bloodCursor = (state.bloodCursor + 1) % cap;
    const dist = (0.2 + nextDet(state, 13 + i) * 0.95) * spreadRadius;
    const ang = baseAng + (nextDet(state, 19 + i) - 0.5) * 0.85;
    b.active = true;
    b.x = x + Math.cos(ang) * dist;
    b.y = y + Math.sin(ang) * dist;
    b.angle = ang;
    const elongated = i === 0 ? 1.55 : 1.15 + nextDet(state, 23 + i) * 0.6;
    b.ry = 3.2 + nextDet(state, 29 + i) * (i === 0 ? 5.8 : 4.2);
    b.rx = b.ry * elongated;
    b.alpha = 0.52 + nextDet(state, 31 + i) * 0.28;
    b.tone = (i % 3) as 0 | 1 | 2;
    b.dropletDx = Math.cos(ang) * (b.rx + 4 + nextDet(state, 37 + i) * 6);
    b.dropletDy = Math.sin(ang) * (b.rx + 4 + nextDet(state, 41 + i) * 6);
    b.dropletR = 1.4 + nextDet(state, 43 + i) * 2.1;
  }
  state.activeBlood = Math.min(cap, state.activeBlood + n);
}

type FallenBody = Pick<EnemyEntity, 'x' | 'y' | 'angle' | 'radius' | 'isElite' | 'isBoss'>;

/** How far along the blow a body ends up, in radii. */
const FALL_OFFSET = 0.38;

/** Stamps a grounded fallen silhouette + dropped weapon piece on enemy death (ring buffer). */
export function stampFallenEnemyRemains(
  state: CombatRemainsState,
  enemy: FallenBody,
  dirX: number,
  dirY: number,
  lowQuality: boolean,
): void {
  const cap = lowQuality ? MAX_FALLEN_IMPRINTS_LOW : MAX_FALLEN_IMPRINTS_HIGH;
  const f = state.fallen[state.fallenCursor % cap];
  state.fallenCursor = (state.fallenCursor + 1) % cap;
  const mag = Math.hypot(dirX, dirY);
  const ux = mag > 1e-4 ? dirX / mag : Math.cos(enemy.angle || 0);
  const uy = mag > 1e-4 ? dirY / mag : Math.sin(enemy.angle || 0);
  const fallAngle = Math.atan2(uy, ux);
  const side = nextDet(state, 53) < 0.5 ? 1 : -1;

  f.active = true;
  f.x = enemy.x + ux * (enemy.radius * FALL_OFFSET);
  f.y = enemy.y + uy * (enemy.radius * FALL_OFFSET);
  f.angle = fallAngle;
  f.radius = fallenRadius(enemy.radius);
  f.gearDx = ux * (f.radius + 7) - uy * side * 9;
  f.gearDy = uy * (f.radius + 7) + ux * side * 9;
  f.gearAngle = fallAngle + side * (0.45 + nextDet(state, 59) * 0.8);
  f.gearLen = Math.max(8, Math.min(18, enemy.radius * 0.72));
  f.isBoss = enemy.isBoss;
  state.activeFallen = Math.min(cap, state.activeFallen + 1);

  stampBloodSpray(
    state,
    f.x,
    f.y,
    ux,
    uy,
    enemy.isBoss ? 8 : enemy.isElite ? 5 : 3,
    enemy.isBoss ? 36 : enemy.radius * 1.45,
    lowQuality,
  );
}

function fallenRadius(radius: number): number {
  return Math.max(10, Math.min(28, radius * 0.82));
}

export function isBodyBeating(state: CombatRemainsState, enemyId: number): boolean {
  return state.beating.some((c) => c.id === enemyId);
}

/** Follows the beating bodies. One that is gone and did not get up was cut: it stays as ordinary remains. */
export function syncBeatingBodies(state: CombatRemainsState, world: World, lowQuality: boolean): void {
  const now = world.runtime.risingCorpses;
  for (const c of state.beating) {
    if (now.some((n) => n.id === c.id) || world.enemies.some((e) => e.risenFromCorpseId === c.id)) continue;
    stampFallenEnemyRemains(state, { ...c, isBoss: false }, Math.cos(c.angle), Math.sin(c.angle), lowQuality);
  }
  state.beating = now.length > 0 ? now.slice() : [];
}

/** The body, its chest swelling with each pair of knocks, and a seam that opens as the 4.11 s run out. */
function drawBeatingBody(ctx: CanvasRenderingContext2D, c: RisingCorpse, reduced: boolean): void {
  const r = fallenRadius(c.radius);
  const beat = evaluateRiftDoubleBeat(c.elapsed / CORPSE_RULES.beatSec);
  const progress = Math.min(1, c.elapsed / CORPSE_RULES.riseSec);
  const swell = 1 + beat * 0.34;
  ctx.save();
  ctx.translate(c.x + Math.cos(c.angle) * c.radius * FALL_OFFSET, c.y + Math.sin(c.angle) * c.radius * FALL_OFFSET);
  ctx.rotate(c.angle);

  ctx.globalAlpha = reduced ? 0.5 : 0.78;
  ctx.fillStyle = FIGURE_HEX.hollow;
  ctx.beginPath();
  ctx.ellipse(0, 1.5, r * 1.2, r * 0.6 * swell, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.86;
  ctx.fillStyle = FIGURE_HEX.noiseCoat;
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, 0, r * 0.62, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = FIGURE_HEX.noiseSteel;
  ctx.beginPath();
  ctx.ellipse(r * 0.08, 0, r * 0.44 * swell, r * 0.42 * swell, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = FIGURE_HEX.noiseSteelDark;
  ctx.beginPath();
  ctx.arc(r * 0.68, -1, r * 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = ELEMENTAL_LIGHT_HEX.void;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.4 + beat * 1.6;
  ctx.globalAlpha = 0.3 + progress * 0.3 + beat * 0.4;
  const seam = r * (0.16 + progress * 0.3);
  ctx.beginPath();
  ctx.moveTo(r * 0.08 - seam, 0);
  ctx.lineTo(r * 0.08 + seam, 0);
  ctx.stroke();
  ctx.restore();
}

/** Records a progressive concrete/glass/scorch chip where a shot hit a wall or cover block. */
export function stampCoverWearChip(
  state: CombatRemainsState,
  x: number,
  y: number,
  nx: number,
  ny: number,
  kind: WallChipKind,
  lowQuality: boolean,
): void {
  const cap = lowQuality ? MAX_COVER_CHIPS_LOW : MAX_COVER_CHIPS_HIGH;
  const c = state.chips[state.chipCursor % cap];
  state.chipCursor = (state.chipCursor + 1) % cap;
  c.active = true;
  c.x = x;
  c.y = y;
  c.nx = nx;
  c.ny = ny;
  c.size = 4.2 + nextDet(state, 67) * 5.2;
  c.kind = kind;
  c.angle = Math.atan2(ny, nx) + (nextDet(state, 71) - 0.5) * 0.9;
  state.activeChips = Math.min(cap, state.activeChips + 1);
}

/** Draws dark blood stains, grounded fallen silhouettes, and cover chips BEFORE Y-sorted actors. */
export function drawCombatRemainsGrounded(
  ctx: CanvasRenderingContext2D,
  state: CombatRemainsState,
  lowQuality: boolean,
): void {
  const reduced = getReducedViolencePreference();
  const bloodCap = lowQuality ? MAX_BLOOD_STAINS_LOW : MAX_BLOOD_STAINS_HIGH;
  const fallenCap = lowQuality ? MAX_FALLEN_IMPRINTS_LOW : MAX_FALLEN_IMPRINTS_HIGH;
  const chipCap = lowQuality ? MAX_COVER_CHIPS_LOW : MAX_COVER_CHIPS_HIGH;

  ctx.save();

  // 1. Dark coagulated blood stains (or dry oil/concrete scuffs when reduced violence is enabled)
  if (state.activeBlood > 0) {
    for (let i = 0; i < bloodCap; i++) {
      const b = state.blood[i];
      if (!b.active) continue;
      ctx.globalAlpha = reduced ? b.alpha * 0.42 : b.alpha;
      ctx.fillStyle = reduced
        ? FIGURE_HEX.noiseSteelDark
        : b.tone === 0
          ? BLOOD_DARK_HEX
          : b.tone === 1
            ? BLOOD_MID_HEX
            : BLOOD_DEEP_HEX;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.rx, b.ry, b.angle, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x + b.dropletDx, b.y + b.dropletDy, b.dropletR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Grounded fallen enemy silhouettes + dropped gear piece (flat on floor, zero AI/sim cost)
  if (state.activeFallen > 0) {
    for (let i = 0; i < fallenCap; i++) {
      const f = state.fallen[i];
      if (!f.active) continue;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);

      // Subtle grounded body contour & coat mass
      ctx.globalAlpha = reduced ? 0.36 : 0.62;
      ctx.fillStyle = FIGURE_HEX.hollow;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, f.radius * 1.15, f.radius * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = reduced ? 0.32 : 0.56;
      ctx.fillStyle = FIGURE_HEX.noiseCoat;
      ctx.beginPath();
      ctx.ellipse(-f.radius * 0.12, 0, f.radius * 0.88, f.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      // Helmet / shoulder plate catch-edge
      ctx.fillStyle = FIGURE_HEX.noiseSteelDark;
      ctx.beginPath();
      ctx.arc(f.radius * 0.52, -1, f.radius * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Dropped weapon / equipment piece resting nearby
      ctx.save();
      ctx.translate(f.x + f.gearDx, f.y + f.gearDy);
      ctx.rotate(f.gearAngle);
      ctx.globalAlpha = 0.68;
      ctx.fillStyle = FIGURE_HEX.gunmetal;
      ctx.fillRect(-f.gearLen * 0.5, -1.6, f.gearLen, 3.2);
      ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
      ctx.fillRect(-f.gearLen * 0.35, -1.3, f.gearLen * 0.45, 1.0);
      ctx.restore();
    }
  }

  // Reyes has her own body (`reyesLayer.ts`).
  for (const c of state.beating) if (!c.risenAs) drawBeatingBody(ctx, c, reduced);

  // 3. Progressive cover & wall wear marks (chips, cracks, glass shards, scorch)
  if (state.activeChips > 0) {
    for (let i = 0; i < chipCap; i++) {
      const c = state.chips[i];
      if (!c.active) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      if (c.kind === 'scorch') {
        ctx.globalAlpha = 0.58;
        ctx.fillStyle = FIGURE_HEX.hollow;
        ctx.beginPath();
        ctx.ellipse(0, 0, c.size * 1.35, c.size * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (c.kind === 'glass' || c.kind === 'frost') {
        ctx.globalAlpha = 0.52;
        ctx.fillStyle = c.kind === 'frost' ? '#bae6fd' : '#cbd5e1';
        ctx.beginPath();
        ctx.moveTo(-c.size * 0.6, -c.size * 0.3);
        ctx.lineTo(c.size * 0.7, 0);
        ctx.lineTo(-c.size * 0.2, c.size * 0.45);
        ctx.closePath();
        ctx.fill();
      } else {
        // Concrete crater + hairline crack + splinter chip
        ctx.globalAlpha = 0.62;
        ctx.fillStyle = FIGURE_HEX.hollow;
        ctx.beginPath();
        ctx.arc(0, 0, c.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = FIGURE_HEX.ink;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-c.size, -c.size * 0.35);
        ctx.lineTo(0, 0);
        ctx.lineTo(c.size * 0.9, c.size * 0.4);
        ctx.stroke();
        ctx.fillStyle = c.kind === 'splinter' ? FIGURE_HEX.crateWood : FIGURE_HEX.noiseSteelPale;
        ctx.globalAlpha = 0.46;
        ctx.fillRect(c.size * 0.3, -c.size * 0.35, c.size * 0.65, 1.8);
      }
      ctx.restore();
    }
  }

  ctx.restore();
}
