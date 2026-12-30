/**
 * Act 1 story room rendering and warm/subdued pooled lights across `hybrid`, `?renderer=gpu`, and `?renderer=canvas`.
 * Reuses existing painted figures (`ALLY_FIGURES.teo`, `NOISE_FIGURES.feinter`) with zero atlas cell duplication.
 * Colors come exclusively from `visualPalette.ts` (`getPalette`, `FIGURE_HEX`, `ACT1_LAMP_AMBER_HEX`, `ELEMENTAL_LIGHT_HEX`).
 */
import type { World } from '../../core/World';
import { ACT1_STORY_RULES } from '../../data/act1StoryRooms';
import {
  ACT1_LAMP_AMBER_HEX,
  ELEMENTAL_LIGHT_HEX,
  FIGURE_HEX,
  getPalette,
} from '../../data/visualPalette';
import {
  findNearbyStoryInteractTarget,
  getActiveStoryRoomInstance,
  resolveBarredDoorAnchor,
  type BarredDoorAnchor,
  type StoryRoomInstanceState,
} from '../../systems/storyRoomSystem';
import { drawFigure } from '../atlas/figureBodies';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { personLook } from '../figures/allyFigures';
import { ALLY_FIGURES } from '../figures/allyRoster';
import type { PoseState } from '../figures/figurePose';
import { NOISE_FIGURES } from '../figures/noiseRoster';
import type { DynamicLightCategory } from '../rendererContract';
import { INK } from './drawUtils';
import type { PooledDynamicLightBuffer } from './lightingLayer';
import { appendWoundedYSortItem } from './woundedLayer';

type WriteLight = (
  pool: PooledDynamicLightBuffer,
  x: number,
  y: number,
  radius: number,
  color: string,
  alpha: number,
  priority: number,
  category: DynamicLightCategory,
) => void;

function drawPromptTag(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, accent: string): void {
  ctx.save();
  ctx.font = '700 9.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = INK;
  const text = `[E] ${label}`;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = accent;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawSupplyCrate(ctx: CanvasRenderingContext2D, x: number, y: number, hasNote: boolean, uiColor: string): void {
  ctx.save();
  ctx.translate(x, y);
  drawAnchoredShadow(ctx, 0, 10, 22, 7, 0, 0.65);
  ctx.fillStyle = FIGURE_HEX.crateWood;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.fillRect(-16, -14, 32, 22);
  ctx.strokeRect(-16, -14, 32, 22);
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.fillRect(-14, -14, 4, 22);
  ctx.fillRect(10, -14, 4, 22);
  if (hasNote) {
    ctx.fillStyle = FIGURE_HEX.noisePaper;
    ctx.fillRect(-7, -11, 14, 9);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(-7, -11, 14, 9);
    ctx.strokeStyle = FIGURE_HEX.bloodOld;
    ctx.beginPath();
    ctx.moveTo(-4, -7);
    ctx.lineTo(4, -5);
    ctx.stroke();
    ctx.fillStyle = uiColor;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(-8, -12, 16, 11);
  }
  ctx.restore();
}

function drawGuardLamp(ctx: CanvasRenderingContext2D, x: number, y: number, clock: number, brightened: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  drawAnchoredShadow(ctx, 0, 8, 12, 5, 0, 0.55);
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(-4, -22, 8, 28);
  ctx.strokeRect(-4, -22, 8, 28);
  const pulse = 0.85 + 0.15 * Math.sin(clock * 4.2);
  ctx.fillStyle = ACT1_LAMP_AMBER_HEX;
  if (brightened) {
    ctx.globalAlpha = 0.34 * pulse;
    ctx.beginPath();
    ctx.arc(0, -22, 10.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = brightened ? Math.min(1, pulse + 0.12) : pulse;
  ctx.beginPath();
  ctx.arc(0, -22, brightened ? 6.8 : 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBarredDoor(
  ctx: CanvasRenderingContext2D,
  anchor: BarredDoorAnchor,
  unbarred: boolean,
  clock: number,
): void {
  const rot =
    anchor.wall === 'north'
      ? 0
      : anchor.wall === 'east'
        ? Math.PI * 0.5
        : anchor.wall === 'south'
          ? Math.PI
          : -Math.PI * 0.5;
  ctx.save();
  ctx.translate(anchor.x, anchor.y);
  ctx.rotate(rot);

  // Cold light seeping inward once the wooden/metal bar has been lifted.
  if (unbarred) {
    const shimmer = 0.22 + 0.04 * Math.sin(clock * 2.4);
    ctx.fillStyle = ELEMENTAL_LIGHT_HEX.void;
    ctx.globalAlpha = shimmer;
    ctx.beginPath();
    ctx.moveTo(-18, -10);
    ctx.lineTo(18, -10);
    ctx.lineTo(30, 28);
    ctx.lineTo(-30, 28);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Compact barricaded timber & iron door panel (visually distinct from route exit gates).
  drawAnchoredShadow(ctx, 0, -4, 28, 7, 0, 0.62);
  ctx.fillStyle = FIGURE_HEX.crateWood;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.fillRect(-24, -26, 48, 20);
  ctx.strokeRect(-24, -26, 48, 20);

  // Vertical iron straps and wall brackets.
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.fillRect(-17, -26, 4, 20);
  ctx.fillRect(13, -26, 4, 20);
  ctx.fillRect(-28, -19, 5, 7);
  ctx.fillRect(23, -19, 5, 7);
  ctx.strokeRect(-28, -19, 5, 7);
  ctx.strokeRect(23, -19, 5, 7);

  if (unbarred) {
    // Narrow cold-lit vertical seam where the door cracked open after lifting the bar.
    ctx.fillStyle = ELEMENTAL_LIGHT_HEX.void;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-2, -25, 4, 18);
    ctx.globalAlpha = 1;

    // Dropped bar resting diagonally on the floor in front of the door.
    ctx.save();
    ctx.translate(4, 16);
    ctx.rotate(0.24);
    drawAnchoredShadow(ctx, 0, 4, 28, 4.5, 0, 0.55);
    ctx.fillStyle = FIGURE_HEX.gunmetal;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.fillRect(-26, -3, 52, 6);
    ctx.strokeRect(-26, -3, 52, 6);
    ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
    ctx.fillRect(-22, -1.5, 4, 3);
    ctx.fillRect(18, -1.5, 4, 3);
    ctx.restore();
  } else {
    // Heavy bar seated horizontally across both brackets.
    ctx.fillStyle = FIGURE_HEX.gunmetal;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.fillRect(-27, -18, 54, 6);
    ctx.strokeRect(-27, -18, 54, 6);
    ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
    ctx.fillRect(-23, -16.5, 4, 3);
    ctx.fillRect(19, -16.5, 4, 3);
  }
  ctx.restore();
}

function drawOverturnedTable(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  drawAnchoredShadow(ctx, 0, 10, 34, 8, 0, 0.68);
  ctx.fillStyle = FIGURE_HEX.crateWood;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.fillRect(-30, -14, 60, 22);
  ctx.strokeRect(-30, -14, 60, 22);
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.fillRect(-26, -12, 5, 18);
  ctx.fillRect(21, -12, 5, 18);
  ctx.restore();
}

function drawDeadPactSoldier(ctx: CanvasRenderingContext2D, inst: StoryRoomInstanceState, uiColor: string): void {
  ctx.save();
  ctx.translate(inst.x, inst.y);
  drawAnchoredShadow(ctx, 0, 6, 26, 9, 0, 0.65);
  // Still Pact uniform body (non-Rift, never rises).
  ctx.fillStyle = FIGURE_HEX.brunCoat;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 19, 9, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.beginPath();
  ctx.arc(15, -2, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = FIGURE_HEX.leather;
  ctx.fillRect(-22, -3, 7, 5);
  ctx.fillRect(-21, 3, 7, 5);
  if (!inst.bodyDone) {
    // Dog tags beside the fallen soldier before Tres takes the plate.
    ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
    ctx.fillRect(5, 8, 5, 3.5);
    ctx.strokeStyle = uiColor;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(5, 8, 5, 3.5);
  }
  if (inst.kneelTimer > 0) {
    ctx.strokeStyle = uiColor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFieldRadio(ctx: CanvasRenderingContext2D, inst: StoryRoomInstanceState, clock: number): void {
  ctx.save();
  ctx.translate(inst.secondaryX, inst.secondaryY);
  drawAnchoredShadow(ctx, 0, 9, 14, 5, 0, 0.6);
  ctx.fillStyle = FIGURE_HEX.crateWood;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(-13, -6, 26, 14);
  ctx.strokeRect(-13, -6, 26, 14);
  ctx.fillStyle = FIGURE_HEX.gunmetal;
  ctx.fillRect(-9, -15, 18, 11);
  ctx.strokeRect(-9, -15, 18, 11);
  ctx.strokeStyle = FIGURE_HEX.noiseSteelPale;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(6, -15);
  ctx.lineTo(8, -28);
  ctx.stroke();
  if (inst.radioState !== 'off') {
    const blink = inst.radioState === 'playing' ? 0.65 + 0.35 * Math.sin(clock * 14) : 0.4 + 0.3 * Math.sin(clock * 6);
    ctx.fillStyle = inst.radioState === 'playing' ? ELEMENTAL_LIGHT_HEX.void : ACT1_LAMP_AMBER_HEX;
    ctx.globalAlpha = blink;
    ctx.fillRect(-5, -12, 4, 3);
  }
  ctx.restore();
}

function drawWoundedSahriScene(ctx: CanvasRenderingContext2D, inst: StoryRoomInstanceState, clock: number): void {
  // Out-of-reach weapon lying flat on the floor.
  ctx.save();
  ctx.translate(inst.secondaryX, inst.secondaryY);
  ctx.rotate(0.32);
  ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.fillRect(-13, -2, 22, 4);
  ctx.strokeRect(-13, -2, 22, 4);
  ctx.fillStyle = FIGURE_HEX.noiseRust;
  ctx.fillRect(-17, -3.5, 5, 7);
  ctx.restore();

  // Empty canteen beside the seated sahri.
  ctx.save();
  ctx.translate(inst.decorX, inst.decorY);
  ctx.fillStyle = FIGURE_HEX.noiseSteelPale;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.5, 4, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Seated / slumped Orillero reusing existing `NOISE_FIGURES.feinter` (zero new atlas cell).
  const figure = NOISE_FIGURES.feinter;
  if (!figure) return;
  const pose: PoseState =
    inst.sahriOutcome === 'shot'
      ? { pose: 'fall', clock: 1 }
      : inst.bowTimer > 0
        ? { pose: 'fall', clock: 0.56 }
        : { pose: 'fall', clock: 0.4 };
  const breathCycle = inst.secondDone
    ? ACT1_STORY_RULES.sahriSlowBreathCycleSec
    : ACT1_STORY_RULES.sahriBreathCycleSec;
  const breathY = inst.sahriOutcome === 'shot' ? 0 : Math.sin(clock * ((Math.PI * 2) / breathCycle)) * 0.9;
  ctx.save();
  ctx.translate(inst.x, inst.y + breathY);
  drawAnchoredShadow(ctx, 0, 12, 20, 7, 0, 0.68);
  drawFigure(ctx, {
    figure,
    look: null,
    lookKey: '',
    actor: figure,
    state: pose,
    facing: inst.facing,
    radius: figure.radius,
    x: inst.x,
    y: inst.y,
    scaleX: 1,
    scaleY: 1,
    flash: 0,
  });
  ctx.restore();
}

/** Appends Y-sorted story room props, figures, and in-world `[E]` prompt into `buildRoomYSortQueue`. */
export function appendStoryRoomYSortItems(queue: YSortableItem[], world: World, clock: number): void {
  appendWoundedYSortItem(queue, world, clock);
  const inst = getActiveStoryRoomInstance(world);
  if (!inst) return;
  const uiColor = getPalette(world.room.biomeId).ui;
  const near = findNearbyStoryInteractTarget(world);

  if (inst.roomId === 'teo_rehearsal') {
    queue.push({
      footY: inst.secondaryY + 10,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79960,
      draw: (ctx) => drawGuardLamp(ctx, inst.secondaryX, inst.secondaryY, clock, inst.secondDone),
    });
    queue.push({
      footY: inst.decorY + 10,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79961,
      draw: (ctx) => drawSupplyCrate(ctx, inst.decorX, inst.decorY, !inst.teoPresent && !inst.primaryDone, uiColor),
    });
    if (inst.teoPresent) {
      queue.push({
        footY: inst.y + 14,
        subLayer: SORT_SUBLAYER.actor,
        stableId: 79962,
        draw: (ctx) => {
          const fig = ALLY_FIGURES.teo;
          const pose: PoseState = inst.startleTimer > 0 ? { pose: 'hit', clock: 0.6 } : { pose: 'idle', clock };
          ctx.save();
          ctx.translate(inst.x, inst.y);
          drawAnchoredShadow(ctx, 0, fig.radius * 0.9, fig.radius * 1.35, fig.radius * 0.5, 0, 0.72);
          drawFigure(ctx, {
            figure: fig,
            look: personLook('teo', false),
            lookKey: '',
            actor: fig,
            state: pose,
            facing: inst.facing,
            radius: fig.radius,
            x: inst.x,
            y: inst.y,
            scaleX: 1,
            scaleY: 1,
            flash: 0,
          });
          ctx.restore();
        },
      });
    }
  } else if (inst.roomId === 'barred_post') {
    const door = resolveBarredDoorAnchor(world.room);
    queue.push({
      footY: door.y + 8,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79967,
      draw: (ctx) => drawBarredDoor(ctx, door, inst.secondDone, clock),
    });
    queue.push({
      footY: inst.decorY + 10,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79963,
      draw: (ctx) => drawOverturnedTable(ctx, inst.decorX, inst.decorY),
    });
    queue.push({
      footY: inst.y + 8,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79964,
      draw: (ctx) => drawDeadPactSoldier(ctx, inst, uiColor),
    });
    queue.push({
      footY: inst.secondaryY + 10,
      subLayer: SORT_SUBLAYER.prop,
      stableId: 79965,
      draw: (ctx) => drawFieldRadio(ctx, inst, clock),
    });
  } else if (inst.roomId === 'wounded_sahri') {
    queue.push({
      footY: inst.y + 14,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 79966,
      draw: (ctx) => drawWoundedSahriScene(ctx, inst, clock),
    });
  }

  if (near) {
    queue.push({
      footY: near.y + 28,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 79969,
      draw: (ctx) => drawPromptTag(ctx, near.x, near.y - 36, near.label, uiColor),
    });
  }
}

/** Injects warm/subdued pooled dynamic lights for Act 1 story rooms across all three renderers. */
export function injectStoryRoomLightsPooled(
  world: World,
  pulseClock: number,
  pool: PooledDynamicLightBuffer,
  write: WriteLight,
): void {
  const inst = getActiveStoryRoomInstance(world);
  if (!inst) return;
  if (inst.roomId === 'teo_rehearsal') {
    const baseGlow = inst.secondDone ? ACT1_STORY_RULES.teoLampWarmAlpha : ACT1_STORY_RULES.teoLampBaseAlpha;
    const glow = baseGlow + Math.sin(pulseClock * 3.2) * 0.02;
    write(pool, inst.secondaryX, inst.secondaryY - 12, 220, ACT1_LAMP_AMBER_HEX, glow, 36, 'station');
    return;
  }
  if (inst.roomId === 'barred_post') {
    write(pool, inst.decorX, inst.decorY, 175, ACT1_LAMP_AMBER_HEX, 0.14, 32, 'station');
    if (inst.radioState !== 'off') {
      const col = inst.radioState === 'playing' ? ELEMENTAL_LIGHT_HEX.void : ACT1_LAMP_AMBER_HEX;
      write(pool, inst.secondaryX, inst.secondaryY - 8, 68, col, 0.12, 33, 'station');
    }
    if (inst.secondDone) {
      const door = resolveBarredDoorAnchor(world.room);
      write(
        pool,
        door.x,
        door.y,
        ACT1_STORY_RULES.barredDoorColdLightRadius,
        ELEMENTAL_LIGHT_HEX.void,
        0.24,
        35,
        'station',
      );
    }
    return;
  }
  write(pool, inst.x, inst.y, 170, ACT1_LAMP_AMBER_HEX, 0.15, 32, 'station');
}
