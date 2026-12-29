/**
 * Painted-cast / atmospheric portrait & scene canvas for SceneOverlay (`VISUAL_BIBLE.md`).
 * - Uses `composeFigure` + `ALLY_FIGURES` / `ECHO_FIGURES` for Ilsa and Teo, and `Pen` / `material`
 *   painted silhouettes for Mara, Kael, Orin, Brun, Reyes, and Signal Echo.
 * - Dark wet-concrete & sodium-amber Bastión tone strictly sourced from `src/data/visualPalette.ts`
 *   (ZERO hardcoded hex colors).
 */
import React, { useEffect, useRef } from 'react';
import type { RadioSpeakerId } from '../../data/radioCommsCatalog';
import {
  ACT1_LAMP_AMBER_HEX,
  ACT1_LAMP_HOT_HEX,
  BRUN_ROLE_HEX,
  ELEMENTAL_LIGHT_HEX,
  FIGURE_HEX,
  FRIENDLY_WARM_HEX,
  getPalette,
  PICKUP_ROLE_HEX,
  UI_ROLE_HEX,
} from '../../data/visualPalette';
import { composeFigure } from '../../renderer/atlas/figureBodies';
import { personLook } from '../../renderer/figures/allyFigures';
import { ALLY_FIGURES, ECHO_FIGURES } from '../../renderer/figures/allyRoster';
import { material, Pen } from '../../renderer/figures/figureKit';

export interface ScenePortraitProps {
  readonly speaker: RadioSpeakerId;
  readonly lightLevel: number;
  readonly variant: 'fullscreen' | 'framing';
  readonly stealthEcho?: boolean;
  readonly accentColor?: string;
}

function paintConcreteBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  light: number,
  lampHex: string,
): void {
  const palette = getPalette('tech');
  ctx.fillStyle = FIGURE_HEX.hollow;
  ctx.fillRect(0, 0, w, h);

  // Subtle wet concrete wall joints
  ctx.save();
  ctx.globalAlpha = 0.22 * light;
  ctx.strokeStyle = palette.construct;
  ctx.lineWidth = 1;
  for (let x = Math.round(w * 0.22); x < w; x += Math.round(w * 0.26)) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, Math.round(h * 0.68));
  ctx.lineTo(w, Math.round(h * 0.68));
  ctx.stroke();
  ctx.restore();

  // Sodium-amber overhead lamp cone
  ctx.save();
  ctx.globalAlpha = light;
  const cone = ctx.createRadialGradient(w * 0.5, h * 0.14, 6, w * 0.5, h * 0.48, w * 0.52);
  cone.addColorStop(0, `${ACT1_LAMP_HOT_HEX}55`);
  cone.addColorStop(0.32, `${lampHex}30`);
  cone.addColorStop(0.75, `${palette.world}66`);
  cone.addColorStop(1, `${FIGURE_HEX.hollow}00`);
  ctx.fillStyle = cone;
  ctx.fillRect(0, 0, w, h);

  // Suspended lamp housing & glowing sodium filament
  const lx = w * 0.5;
  ctx.strokeStyle = FIGURE_HEX.noiseSteelDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(lx, 0);
  ctx.lineTo(lx, h * 0.11);
  ctx.stroke();

  ctx.fillStyle = FIGURE_HEX.storeroomFrame;
  ctx.beginPath();
  ctx.moveTo(lx - 26, h * 0.11);
  ctx.lineTo(lx + 26, h * 0.11);
  ctx.lineTo(lx + 38, h * 0.16);
  ctx.lineTo(lx - 38, h * 0.16);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = ACT1_LAMP_HOT_HEX;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(lx - 28, h * 0.165);
  ctx.lineTo(lx + 28, h * 0.165);
  ctx.stroke();
  ctx.restore();
}

function paintBustSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  speaker: RadioSpeakerId,
  accentHex: string,
  scale: number,
): void {
  const isEcho = speaker === 'echo';
  const rim = isEcho ? FIGURE_HEX.nameRim : FIGURE_HEX.allyRim;
  const ink = isEcho ? FIGURE_HEX.nameInk : FIGURE_HEX.ink;
  const coatHex =
    speaker === 'kael'
      ? FIGURE_HEX.noiseCoatOlive
      : speaker === 'mara'
        ? FIGURE_HEX.ilsaApron
        : speaker === 'brun'
          ? FIGURE_HEX.brunCoat
          : speaker === 'reyes'
            ? FIGURE_HEX.reyesCoat
            : speaker === 'echo'
              ? FIGURE_HEX.nameCloth
              : FIGURE_HEX.heroSuit;
  const coat = material(coatHex, isEcho ? 'tape' : 'cloth', isEcho ? 0.5 : 0.85);
  const skin = material(isEcho ? FIGURE_HEX.nameSkin : FIGURE_HEX.skinPale, null, isEcho ? 0.45 : 0.75);
  const metal = material(FIGURE_HEX.gunmetal, 'metal', 0.9);

  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(scale, scale);
  const pen = new Pen(ctx, { rim, ink, rimWidth: 1.4, inkWidth: 1.0, rimShade: 0.35 });
  pen.figure(() => {
    // Broad coat shoulders & collar (Pacto upright silhouette)
    pen.shape(coat, [-24, -4, -18, -26, -7, -30, 7, -30, 18, -26, 24, -4, 14, 0, -14, 0], { round: 3 });
    pen.strap(FIGURE_HEX.leather, 2.2, [-14, -27, 10, -6]);
    // Shoulder radio handset & antenna on Pacto officers (Kael / Mara / Orin / Reyes)
    if (speaker !== 'echo') {
      pen.shape(metal, [-19, -24, -11, -24, -11, -13, -19, -13], { round: 1.4 });
      pen.wire(FIGURE_HEX.noiseSteelPale, 1.1, [-15, -24, -17, -42]);
      pen.dot(accentHex, -15, -17, 1.6, 1.6, 0.95);
    }
    // Neck & head silhouette
    pen.limb(skin, [0, -28, 0, -37], 7, 6);
    pen.oval(skin, 0, -43, 8.2, 9.4);
    // Collar rim highlight catching overhead lamp
    pen.line(accentHex, 1.5, [-11, -28, 0, -25, 11, -28], 0.85);
    if (speaker === 'kael' || speaker === 'reyes') {
      // Field cap brim
      pen.shape(material(FIGURE_HEX.reyesCap, 'cloth', 0.9), [-9.5, -47, 10.5, -47, 8, -53, -8, -53], { round: 2 });
    } else if (speaker === 'mara') {
      // Tied-back hair & clinical lapel stripe
      pen.soft(material(FIGURE_HEX.hairAsh, null, 0.9), [-9, -45, -7, -53, 6, -53, 9, -45, 7, -39, -8, -40]);
      pen.line(UI_ROLE_HEX, 1.4, [-6, -24, -4, -6], 0.7);
      pen.line(UI_ROLE_HEX, 1.4, [6, -24, 4, -6], 0.7);
    } else if (speaker === 'echo') {
      // Scan-cut horizontal offset band for Echo signal
      pen.flat(FIGURE_HEX.nameCut, [-12, -45, 12, -45, 12, -42, -12, -42], 0.65);
    }
  });
  pen.ground(0.55, 18);
  ctx.restore();
}

function paintTableForeground(ctx: CanvasRenderingContext2D, w: number, h: number, light: number): void {
  const palette = getPalette('tech');
  ctx.save();
  ctx.globalAlpha = light;
  const slabTop = h * 0.72;
  const grad = ctx.createLinearGradient(0, slabTop, 0, h);
  grad.addColorStop(0, FIGURE_HEX.storeroomWall);
  grad.addColorStop(1, palette.world);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(w * 0.14, slabTop);
  ctx.lineTo(w * 0.86, slabTop);
  ctx.lineTo(w * 0.94, h);
  ctx.lineTo(w * 0.06, h);
  ctx.closePath();
  ctx.fill();

  // Warm sodium edge bounce along the surgical / bulkhead slab
  ctx.strokeStyle = ACT1_LAMP_AMBER_HEX;
  ctx.globalAlpha = light * 0.65;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.14, slabTop);
  ctx.lineTo(w * 0.86, slabTop);
  ctx.stroke();

  // Subtle brass tag / notebook detail on the surface
  ctx.fillStyle = FIGURE_HEX.brass;
  ctx.globalAlpha = light * 0.4;
  ctx.fillRect(w * 0.64, slabTop + 14, 24, 11);
  ctx.restore();
}

function resolveSpeakerTone(speaker: RadioSpeakerId, fallback?: string): string {
  if (fallback) return fallback;
  if (speaker === 'ilsa') return ELEMENTAL_LIGHT_HEX.frost;
  if (speaker === 'teo') return PICKUP_ROLE_HEX;
  if (speaker === 'brun') return BRUN_ROLE_HEX;
  if (speaker === 'echo') return FIGURE_HEX.nameCut;
  return FRIENDLY_WARM_HEX;
}

export const ScenePortrait: React.FC<ScenePortraitProps> = ({
  speaker,
  lightLevel,
  variant,
  stealthEcho = false,
  accentColor,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clampedLight = Math.max(0, Math.min(1, lightLevel));
  const width = variant === 'fullscreen' ? 560 : 92;
  const height = variant === 'fullscreen' ? 280 : 92;
  const tone = resolveSpeakerTone(speaker, accentColor);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    paintConcreteBackdrop(ctx, width, height, clampedLight, ACT1_LAMP_AMBER_HEX);

    if (clampedLight > 0.02) {
      ctx.save();
      ctx.globalAlpha = clampedLight;
      if ((speaker === 'ilsa' || speaker === 'teo') && typeof document !== 'undefined') {
        const sheet = document.createElement('canvas');
        const echoLook = Boolean(stealthEcho);
        const figure = echoLook ? ECHO_FIGURES[speaker] : ALLY_FIGURES[speaker];
        const look = personLook(speaker, echoLook);
        ctx.save();
        const scale = variant === 'fullscreen' ? 2.4 : 1.25;
        ctx.translate(width * 0.5, variant === 'fullscreen' ? height * 0.68 : height * 0.88);
        ctx.scale(scale, scale);
        composeFigure(
          ctx,
          sheet,
          {
            figure,
            look,
            lookKey: `${speaker}:${echoLook ? 'e' : 'a'}`,
            actor: canvas,
            state: { pose: 'idle', clock: 0.25 },
            facing: 0.2,
            radius: figure.radius,
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            flash: 0,
          },
          2,
        );
        ctx.restore();
      } else {
        const scale = variant === 'fullscreen' ? 2.35 : 1.15;
        const footY = variant === 'fullscreen' ? height * 0.72 : height * 0.94;
        paintBustSilhouette(ctx, width * 0.5, footY, speaker, tone, scale);
      }
      ctx.restore();
    }

    if (variant === 'fullscreen') {
      paintTableForeground(ctx, width, height, clampedLight);
    }
  }, [speaker, clampedLight, variant, stealthEcho, tone, width, height]);

  if (variant === 'framing') {
    return (
      <div
        data-testid="scene-portrait-framing"
        className="shrink-0 overflow-hidden border"
        style={{
          width: 68,
          height: 68,
          borderColor: `${ACT1_LAMP_AMBER_HEX}88`,
          backgroundColor: FIGURE_HEX.hollow,
        }}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          aria-hidden="true"
          className="w-full h-full block"
        />
      </div>
    );
  }

  return (
    <div
      data-testid="scene-portrait-stage"
      className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[56%] w-[min(560px,90vw)] aspect-[2/1] overflow-hidden border"
      style={{
        opacity: clampedLight,
        borderColor: `${ACT1_LAMP_AMBER_HEX}40`,
        backgroundColor: FIGURE_HEX.hollow,
        boxShadow: `0 0 64px ${ACT1_LAMP_AMBER_HEX}22`,
      }}
    >
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        aria-hidden="true"
        className="w-full h-full block"
      />
    </div>
  );
};
