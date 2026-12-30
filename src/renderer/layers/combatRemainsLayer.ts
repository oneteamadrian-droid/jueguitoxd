/**
 * What a fight leaves on the floor, with fixed caps and drawn once per frame before the actors:
 * - Blood thrown along the blow (`MAX_BLOOD_STAINS`), bodies (`MAX_FALLEN_IMPRINTS`) and severed pieces
 *   (`MAX_SEVERED_PIECES`). All of them are prepared pictures (`remainsArt.ts`); the weapon that kills picks the wound.
 * - They stay in their room: leaving and coming back in the same outing finds them where they fell (`archiveRemains`).
 * - Beating bodies (`runtime.risingCorpses`). When one is cut it becomes ordinary remains; when it gets up it leaves the floor.
 * - Wear marks where shots strike cover and walls.
 * - `getReducedViolencePreference()` keeps every body in its place, whole, and hides blood and flesh.
 */
import type { RisingCorpse } from '../../core/factionTypes';
import type { EnemyArchetype, EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { isHumanoidArchetype } from '../../data/levantados';
import { FIGURE_HEX } from '../../data/visualPalette';
import type { WallChipKind } from '../../data/weaponImpactTable';
import { getReducedViolencePreference } from '../../systems/screenClarity';
import { hashVisual32 } from '../depth/depth25DMetrics';
import {
  getBloodSprite,
  getBodySprite,
  getPieceSprite,
  isInside, stampSprite, visibleRect,
  type BodyCut,
  type PieceKind,
  type RemainsCloth,
} from '../figures/remainsArt';
import { drawRisingCorpse, RISING_CORPSE_FALL_OFFSET } from './corpseRisingLayer';

export const MAX_BLOOD_STAINS_HIGH = 192;
export const MAX_BLOOD_STAINS_LOW = 64;
export const MAX_FALLEN_IMPRINTS_HIGH = 40;
export const MAX_FALLEN_IMPRINTS_LOW = 16;
export const MAX_SEVERED_PIECES_HIGH = 56;
export const MAX_SEVERED_PIECES_LOW = 20;
/** Rooms of the outing that keep their dead. */
export const MAX_ARCHIVED_ROOMS = 12;
export const MAX_COVER_CHIPS_HIGH = 96;
export const MAX_COVER_CHIPS_LOW = 32;

/** What killed somebody, as far as the wound is concerned. */
export type KillingBlow = 'light' | 'heavy' | 'blade' | 'blast';

interface BloodStainEntry {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  scale: number;
  alpha: number;
  shape: number;
}

interface FallenImprintEntry {
  active: boolean;
  x: number;
  y: number;
  angle: number;
  scale: number;
  /** 1 or -1, so two equal wounds do not look like the same picture. */
  mirror: number;
  cloth: RemainsCloth;
  cut: BodyCut;
  /** Seconds until the falling figure has gone and the body takes its place. */
  wait: number;
}

interface SeveredPieceEntry {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  spin: number;
  cloth: RemainsCloth;
  kind: PieceKind;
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

interface ArchivedFloor {
  readonly blood: readonly BloodStainEntry[];
  readonly fallen: readonly FallenImprintEntry[];
  readonly pieces: readonly SeveredPieceEntry[];
  readonly chips: readonly CoverChipEntry[];
}

export interface CombatRemainsState {
  rngStep: number;
  bloodCursor: number;
  pieceCursor: number;
  fallenCursor: number;
  chipCursor: number;
  activeBlood: number;
  activeFallen: number;
  activeChips: number;
  readonly blood: BloodStainEntry[];
  readonly fallen: FallenImprintEntry[];
  readonly chips: CoverChipEntry[];
  readonly pieces: SeveredPieceEntry[];
  /** Floors of the rooms already left in this outing, oldest first. */
  readonly archive: Map<string, ArchivedFloor>;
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
    pieceCursor: 0,
    fallenCursor: 0,
    chipCursor: 0,
    activeBlood: 0,
    activeFallen: 0,
    activeChips: 0,
    blood: Array.from({ length: MAX_BLOOD_STAINS_HIGH }, () => ({
      active: false, x: 0, y: 0, angle: 0, scale: 0.4, alpha: 0.6, shape: 0,
    })),
    fallen: Array.from({ length: MAX_FALLEN_IMPRINTS_HIGH }, (): FallenImprintEntry => ({
      active: false, x: 0, y: 0, angle: 0, scale: 1, mirror: 1, cloth: 'sahri', cut: 'shot', wait: 0,
    })),
    pieces: Array.from({ length: MAX_SEVERED_PIECES_HIGH }, (): SeveredPieceEntry => ({
      active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, angle: 0, spin: 0, cloth: 'sahri', kind: 'arm',
    })),
    archive: new Map(),
    chips: Array.from({ length: MAX_COVER_CHIPS_HIGH }, () => ({
      active: false, x: 0, y: 0, nx: 1, ny: 0, size: 6, kind: 'dust', angle: 0,
    })),
    beating: [],
  };
}

export function resetCombatRemainsState(state: CombatRemainsState): void {
  state.bloodCursor = 0;
  state.pieceCursor = 0;
  state.fallenCursor = 0;
  state.chipCursor = 0;
  state.activeBlood = 0;
  state.activeFallen = 0;
  state.activeChips = 0;
  state.beating = [];
  for (let i = 0; i < state.blood.length; i++) state.blood[i].active = false;
  for (let i = 0; i < state.fallen.length; i++) state.fallen[i].active = false;
  for (const p of state.pieces) p.active = false;
  for (let i = 0; i < state.chips.length; i++) state.chips[i].active = false;
}

/** Keeps the floor of a room that is being left. Does nothing for a floor without a mark. */
export function archiveRemains(state: CombatRemainsState, roomKey: string): void {
  const keep = <T extends { active: boolean }>(list: readonly T[]): T[] => list.filter((e) => e.active).map((e) => ({ ...e }));
  const floor = { blood: keep(state.blood), fallen: keep(state.fallen), pieces: keep(state.pieces), chips: keep(state.chips) };
  if (!roomKey || floor.blood.length + floor.fallen.length + floor.pieces.length + floor.chips.length === 0) return;
  state.archive.delete(roomKey);
  state.archive.set(roomKey, floor);
  for (const oldest of state.archive.keys()) {
    if (state.archive.size <= MAX_ARCHIVED_ROOMS) break;
    state.archive.delete(oldest);
  }
}

/** Puts back what was on the floor of a room. Expects a state that has just been reset. */
export function restoreRemains(state: CombatRemainsState, roomKey: string): void {
  const floor = state.archive.get(roomKey);
  if (!floor) return;
  floor.blood.forEach((e, i) => Object.assign(state.blood[i], e));
  floor.fallen.forEach((e, i) => Object.assign(state.fallen[i], e, { wait: 0 }));
  floor.pieces.forEach((e, i) => Object.assign(state.pieces[i], e, { z: 0, vx: 0, vy: 0, vz: 0, spin: 0 }));
  floor.chips.forEach((e, i) => Object.assign(state.chips[i], e));
  state.bloodCursor = state.activeBlood = floor.blood.length;
  state.fallenCursor = state.activeFallen = floor.fallen.length;
  state.pieceCursor = floor.pieces.length;
  state.chipCursor = state.activeChips = floor.chips.length;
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
    // The spray starts at the wound and is drawn along the blow.
    const dist = (0.2 + nextDet(state, 13 + i) * 0.95) * spreadRadius;
    const ang = baseAng + (nextDet(state, 19 + i) - 0.5) * 0.85;
    b.active = true;
    b.x = x + Math.cos(ang) * dist;
    b.y = y + Math.sin(ang) * dist;
    b.angle = ang;
    b.scale = (i === 0 ? 0.42 : 0.28) + nextDet(state, 29 + i) * 0.26;
    b.alpha = 0.6 + nextDet(state, 31 + i) * 0.3;
    b.shape = Math.floor(nextDet(state, 37 + i) * 6);
  }
  state.activeBlood = Math.min(cap, state.activeBlood + n);
}

type FallenBody = Pick<EnemyEntity, 'x' | 'y' | 'angle' | 'radius' | 'isElite' | 'isBoss'> &
  Partial<Pick<EnemyEntity, 'archetype' | 'faction' | 'deathTimer'>>;

/** How far along the blow a body ends up, in radii. */
const FALL_OFFSET = RISING_CORPSE_FALL_OFFSET;

/** Which uniform an enemy leaves on the floor. */
export function remainsClothOf(archetype: EnemyArchetype | undefined, faction?: EnemyEntity['faction']): RemainsCloth {
  switch (archetype) {
    case 'mortar': case 'censor': case 'bulwark': case 'aegis_warden': case 'cinder_mortar': return 'foundry';
    case 'blinker': case 'arc_weaver': case 'chrono_bulwark': case 'rift_weaver': return 'citadel';
    case 'harrier': case 'phase_stalker': case 'null_sentinel': case 'volatile_husk': return 'noise';
    default: return faction === 'levantado' ? 'pact' : 'sahri';
  }
}

/** Share of the deaths of each kind of blow that end in each wound. The rest is a body with a hole in it. */
const WOUNDS: Readonly<Record<KillingBlow, readonly (readonly [BodyCut, number])[]>> = {
  light: [['back', 0.42]],
  heavy: [['open', 0.3], ['leg', 0.22], ['arm', 0.2], ['back', 0.1]],
  blade: [['arm', 0.38], ['head', 0.2], ['open', 0.24]],
  blast: [['torn', 0.46], ['leg', 0.22], ['open', 0.16], ['arm', 0.16]],
};

export function pickWound(blow: KillingBlow, roll: number): BodyCut {
  let left = roll;
  for (const [cut, share] of WOUNDS[blow]) {
    if (left < share) return cut;
    left -= share;
  }
  return 'shot';
}

const PIECES_OF: Readonly<Partial<Record<BodyCut, readonly PieceKind[]>>> = {
  arm: ['arm'],
  leg: ['leg'],
  head: ['helmet'],
  torn: ['hand', 'boot', 'helmet'],
  open: ['helmet'],
  husk: ['plate', 'plate'],
};

function throwPiece(state: CombatRemainsState, kind: PieceKind, cloth: RemainsCloth, x: number, y: number, angle: number, power: number, lowQuality: boolean): void {
  const cap = lowQuality ? MAX_SEVERED_PIECES_LOW : MAX_SEVERED_PIECES_HIGH;
  const p = state.pieces[state.pieceCursor % cap];
  state.pieceCursor = (state.pieceCursor + 1) % cap;
  const away = angle + (nextDet(state, 61) - 0.5) * 1.9;
  const speed = (70 + nextDet(state, 67) * 90) * power;
  Object.assign(p, {
    active: true, x, y, z: 9, kind, cloth,
    vx: Math.cos(away) * speed, vy: Math.sin(away) * speed, vz: 90 + nextDet(state, 71) * 90,
    angle: nextDet(state, 73) * Math.PI * 2, spin: (nextDet(state, 79) - 0.5) * 16,
  });
}

/** Stamps a body, the pieces the blow took off and its blood on enemy death (ring buffers). */
export function stampFallenEnemyRemains(
  state: CombatRemainsState,
  enemy: FallenBody,
  dirX: number,
  dirY: number,
  lowQuality: boolean,
  blow: KillingBlow = 'light',
): void {
  const cap = lowQuality ? MAX_FALLEN_IMPRINTS_LOW : MAX_FALLEN_IMPRINTS_HIGH;
  const f = state.fallen[state.fallenCursor % cap];
  state.fallenCursor = (state.fallenCursor + 1) % cap;
  const mag = Math.hypot(dirX, dirY);
  const ux = mag > 1e-4 ? dirX / mag : Math.cos(enemy.angle || 0);
  const uy = mag > 1e-4 ? dirY / mag : Math.sin(enemy.angle || 0);
  const fallAngle = Math.atan2(uy, ux);
  const isBody = !enemy.archetype || isHumanoidArchetype(enemy.archetype) || enemy.archetype === 'bulwark';

  f.active = true;
  f.x = enemy.x + ux * (enemy.radius * FALL_OFFSET);
  f.y = enemy.y + uy * (enemy.radius * FALL_OFFSET);
  f.angle = fallAngle + (nextDet(state, 83) - 0.5) * 0.8;
  f.scale = bodyScale(enemy.radius);
  f.mirror = nextDet(state, 53) < 0.5 ? 1 : -1;
  f.cloth = remainsClothOf(enemy.archetype, enemy.faction);
  f.cut = isBody ? pickWound(blow, nextDet(state, 59)) : 'husk';
  f.wait = Math.max(0, enemy.deathTimer ?? 0);
  state.activeFallen = Math.min(cap, state.activeFallen + 1);

  const power = blow === 'blast' ? 1.7 : blow === 'light' ? 0.6 : 1;
  for (const kind of PIECES_OF[f.cut] ?? []) throwPiece(state, kind, f.cloth, enemy.x, enemy.y, fallAngle, power, lowQuality);
  if (isBody) throwPiece(state, 'rifle', f.cloth, enemy.x, enemy.y, fallAngle, power * 0.7, lowQuality);

  stampBloodSpray(
    state,
    f.x,
    f.y,
    ux,
    uy,
    enemy.isBoss ? 8 : enemy.isElite || blow !== 'light' ? 5 : 3,
    enemy.isBoss ? 48 : enemy.radius * (blow === 'light' ? 1.5 : 2.3),
    lowQuality,
  );
}

function bodyScale(radius: number): number {
  return Math.max(0.78, Math.min(1.7, radius / 19));
}

/** Moves what is still in the air. A piece bounces once and then stays. */
export function stepRemains(state: CombatRemainsState, dt: number, minX: number, minY: number, maxX: number, maxY: number): void {
  if (dt <= 0) return;
  for (const f of state.fallen) if (f.wait > 0) f.wait -= dt;
  for (const p of state.pieces) {
    if (!p.active || (p.z <= 0 && p.vz === 0)) continue;
    p.x = Math.max(minX, Math.min(maxX, p.x + p.vx * dt));
    p.y = Math.max(minY, Math.min(maxY, p.y + p.vy * dt));
    p.angle += p.spin * dt;
    p.vz -= 620 * dt;
    p.z += p.vz * dt;
    if (p.z > 0) continue;
    p.z = 0;
    const bounce = p.vz < -70 ? -p.vz * 0.26 : 0;
    p.vz = bounce;
    p.vx *= bounce ? 0.4 : 0;
    p.vy *= bounce ? 0.4 : 0;
    p.spin *= bounce ? 0.35 : 0;
  }
}

export function isBodyBeating(state: CombatRemainsState, enemyId: number): boolean {
  return state.beating.some((c) => c.id === enemyId);
}

/** Follows the beating bodies. One that is gone and did not get up was cut: it stays as ordinary remains. */
export function syncBeatingBodies(state: CombatRemainsState, world: World, lowQuality: boolean): void {
  const now = world.runtime.risingCorpses;
  for (const c of state.beating) {
    if (now.some((n) => n.id === c.id) || world.enemies.some((e) => e.risenFromCorpseId === c.id || e.infection?.fused.includes(c.id))) continue;
    stampFallenEnemyRemains(state, { ...c, isBoss: false }, Math.cos(c.angle), Math.sin(c.angle), lowQuality);
  }
  state.beating = now.length > 0 ? now.slice() : [];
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
  const view = visibleRect(ctx);
  const bloodCap = lowQuality ? MAX_BLOOD_STAINS_LOW : MAX_BLOOD_STAINS_HIGH;
  const fallenCap = lowQuality ? MAX_FALLEN_IMPRINTS_LOW : MAX_FALLEN_IMPRINTS_HIGH;
  const chipCap = lowQuality ? MAX_COVER_CHIPS_LOW : MAX_COVER_CHIPS_HIGH;

  ctx.save();

  // 1. Blood. Reduced violence draws none: the bodies already say what happened here.
  for (let i = 0; i < bloodCap && !reduced; i++) {
    const b = state.blood[i];
    const sprite = b.active && isInside(view, b.x, b.y) ? getBloodSprite(b.shape) : null;
    if (!sprite) continue;
    ctx.save();
    ctx.globalAlpha = b.alpha;
    ctx.translate(b.x, b.y);
    ctx.scale(1, 0.8);
    ctx.rotate(b.angle);
    stampSprite(ctx, sprite, b.scale);
    ctx.restore();
  }

  // 2. Bodies, flattened by the angle of the camera
  ctx.globalAlpha = 1;
  for (let i = 0; i < fallenCap; i++) {
    const f = state.fallen[i];
    if (!f.active || f.wait > 0 || !isInside(view, f.x, f.y)) continue;
    const sprite = getBodySprite(f.cloth, reduced && f.cut !== 'husk' ? 'clean' : f.cut);
    if (!sprite) continue;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(1, 0.84);
    ctx.rotate(f.angle);
    ctx.scale(1, f.mirror);
    stampSprite(ctx, sprite, f.scale);
    ctx.restore();
  }

  // 3. Pieces: what the blow took off and the weapon that fell from the hand
  for (const p of state.pieces) {
    if (!p.active || !isInside(view, p.x, p.y) || (reduced && (p.kind === 'arm' || p.kind === 'leg' || p.kind === 'hand' || p.kind === 'boot'))) continue;
    const sprite = getPieceSprite(p.cloth, p.kind);
    if (!sprite) continue;
    ctx.save();
    ctx.translate(p.x, p.y - p.z);
    ctx.scale(1, 0.84);
    ctx.rotate(p.angle);
    stampSprite(ctx, sprite);
    ctx.restore();
  }

  // Reyes has her own body (`reyesLayer.ts`); every other rising corpse delegates to `corpseRisingLayer.ts`.
  for (const c of state.beating) if (!c.risenAs) drawRisingCorpse(ctx, c, { reducedViolence: reduced });

  // 4. Progressive cover & wall wear marks (chips, cracks, glass shards, scorch)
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
