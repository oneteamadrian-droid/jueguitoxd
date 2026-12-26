/**
 * Combat mask: who is who on the screen, for the shaders that must not lose anybody.
 * Red is a hostile projectile or telegraph, green an enemy and blue the hero and the squad. Half resolution, black
 * where nobody is, and always opaque so the upload cannot change the values.
 */
import type { World } from '../../core/World';
import type { EnemyEncounterVisualSnapshot } from '../../systems/telegraphSystem';
import { drawQueuedSilhouettes, type LiveEntry } from '../atlas/actorFrameQueue';
import { drawBossBeamTelegraphs } from '../layers/bossTelegraphsLayer';
import { drawMortarTelegraphs } from '../layers/combatFieldLayer';
import { lerp } from '../layers/drawUtils';
import { drawResonanteChannelRings } from '../layers/resonantesLayer';
import { drawUnifiedTelegraphsEmissive } from '../layers/unifiedTelegraphLayer';
import { applyBufferCamera, type BufferView } from './bufferCamera';

export const COMBAT_MASK_SCALE = 0.35;

// Channels of a data texture, not colours of the game.
const THREAT_CHANNEL = 'rgb(255, 0, 0)';
const ENEMY_CHANNEL = 'rgb(0, 255, 0)';
const NOBODY = 'rgb(0, 0, 0)';

interface Surface {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
}

export interface CombatMaskState {
  mask: Surface | null;
  /** Where shapes of any colour become flat ones before they join the mask. */
  flat: Surface | null;
}

export function createCombatMaskState(): CombatMaskState {
  return { mask: null, flat: null };
}

function createSurface(factory: () => HTMLCanvasElement): Surface | null {
  const canvas = factory();
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

/** Creates or resizes the buffers. Returns true when the size changed. */
export function ensureCombatMaskSurface(state: CombatMaskState, viewportW: number, viewportH: number, factory?: () => HTMLCanvasElement): boolean {
  const make = factory ?? (typeof document === 'undefined' ? null : () => document.createElement('canvas'));
  if (!make) return false;
  state.mask ??= createSurface(make);
  state.flat ??= createSurface(make);
  const width = Math.max(1, Math.round(viewportW * COMBAT_MASK_SCALE));
  const height = Math.max(1, Math.round(viewportH * COMBAT_MASK_SCALE));
  let changed = false;
  for (const surface of [state.mask, state.flat]) {
    if (!surface || (surface.canvas.width === width && surface.canvas.height === height)) continue;
    surface.canvas.width = width;
    surface.canvas.height = height;
    changed = true;
  }
  return changed;
}

export interface CombatMaskFrame extends BufferView {
  readonly world: World;
  readonly enemyVisualState: EnemyEncounterVisualSnapshot;
  readonly alpha: number;
  readonly timeSec: number;
  readonly isHub: boolean;
}

/** Everything that is about to hurt the hero, in the shapes the scene already shows. */
export function drawThreatShapes(ctx: CanvasRenderingContext2D, { world, enemyVisualState, alpha, timeSec }: CombatMaskFrame): void {
  drawMortarTelegraphs(ctx, world);
  drawBossBeamTelegraphs(ctx, world, timeSec);
  drawUnifiedTelegraphsEmissive(ctx, world, enemyVisualState, timeSec);
  drawResonanteChannelRings(ctx, world, alpha);
  ctx.fillStyle = THREAT_CHANNEL;
  ctx.strokeStyle = THREAT_CHANNEL;
  for (const s of world.slashes) {
    if (!s.hostile) continue;
    ctx.globalAlpha = Math.max(0, s.life / Math.max(0.01, s.maxLife));
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius * 0.9, s.angle - s.arc * 0.48, s.angle + s.arc * 0.48);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'enemy') return;
    const heavy = Boolean(proj.isHeavyTelegraph || proj.damageAmount >= 2);
    ctx.beginPath();
    ctx.arc(lerp(proj.prevX, proj.x, alpha), lerp(proj.prevY, proj.y, alpha), (proj.radius + 1) * (heavy ? 1.5 : 1.35), 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Everything painted so far keeps its shape and takes one colour. */
function flatten({ canvas, ctx }: Surface, color: string): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function begin({ canvas, ctx }: Surface, frame: BufferView): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  applyBufferCamera(ctx, COMBAT_MASK_SCALE, frame);
}

function stamp(ctx: CanvasRenderingContext2D, flat: Surface, operation: GlobalCompositeOperation): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = operation;
  ctx.drawImage(flat.canvas, 0, 0);
  ctx.restore();
}

export function renderCombatMaskFrame(state: CombatMaskState, frame: CombatMaskFrame): void {
  const { mask, flat } = state;
  if (!mask || !flat) return;
  const { ctx } = mask;
  begin(mask, frame);
  drawQueuedSilhouettes(ctx, NOBODY, (entry: LiveEntry) => {
    begin(flat, frame);
    flat.ctx.translate(entry.x, entry.y);
    flat.ctx.scale(entry.scaleX, entry.scaleY);
    entry.paint(flat.ctx);
    flatten(flat, ENEMY_CHANNEL);
    flat.ctx.restore();
    stamp(ctx, flat, 'source-over');
  });
  if (!frame.isHub) {
    begin(flat, frame);
    drawThreatShapes(flat.ctx, frame);
    flatten(flat, THREAT_CHANNEL);
    flat.ctx.restore();
    stamp(ctx, flat, 'lighter');
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = NOBODY;
  ctx.fillRect(0, 0, mask.canvas.width, mask.canvas.height);
  ctx.restore();
}
