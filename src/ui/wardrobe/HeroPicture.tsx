import React, { useEffect, useRef } from 'react';
import type { CharacterAppearance, WeaponId } from '../../core/types';
import type { RpgClassId } from '../../data/classes';
import { composeHero } from '../../renderer/atlas/heroBody';
import type { HeroLook } from '../../renderer/figures/heroGear';
import { heroLookKey } from '../../renderer/figures/heroFigure';
import { MENU_HEX } from '../../data/visualPalette';

export const FRONT = 0.35;
export const BACK = -Math.PI / 2;
const PREVIEW_FPS = 24;

/** Which part of the body a picture shows: height of its middle over the hit circle, and world px from top to bottom. */
export interface Framing {
  readonly y: number;
  readonly span: number;
  readonly facing: number;
}

export const WHOLE: Framing = { y: -9, span: 60, facing: FRONT };
/** Room for the longest weapon. */
const STAGE: Framing = { y: -11, span: 74, facing: FRONT };

/** Pictures wait their turn, one per frame, so that opening a tab never stops the game. */
const waiting = new Set<() => void>();
let ticking = false;
function paintInTurn(job: () => void): () => void {
  waiting.add(job);
  const next = (): void => {
    const [first] = waiting;
    if (!first) {
      ticking = false;
      return;
    }
    waiting.delete(first);
    first();
    window.requestAnimationFrame(next);
  };
  if (!ticking) {
    ticking = true;
    window.requestAnimationFrame(next);
  }
  return () => {
    waiting.delete(job);
  };
}

let sheet: HTMLCanvasElement | null = null;
function getSheet(): HTMLCanvasElement {
  return (sheet ??= document.createElement('canvas'));
}

/** Boards of the locker room, and the lamp over them. */
function paintLocker(ctx: CanvasRenderingContext2D, w: number, h: number, floor: number): void {
  ctx.fillStyle = MENU_HEX.lockerWall;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = MENU_HEX.lockerSeam;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = w / 10; x < w; x += w / 5) {
    ctx.moveTo(Math.round(x) + 0.5, 0);
    ctx.lineTo(Math.round(x) + 0.5, floor);
  }
  ctx.stroke();
  ctx.fillStyle = MENU_HEX.lockerFloor;
  ctx.fillRect(0, floor, w, h - floor);
  const lamp = ctx.createRadialGradient(w * 0.42, h * 0.1, 0, w * 0.42, h * 0.1, h * 0.95);
  lamp.addColorStop(0, `${MENU_HEX.lamp}4d`);
  lamp.addColorStop(1, `${MENU_HEX.lamp}00`);
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, w, h);
}

function paintHeroIn(ctx: CanvasRenderingContext2D, look: HeroLook, bare: boolean, w: number, h: number, dpr: number, view: Framing, clock: number, backdrop: boolean): void {
  const scale = h / view.span;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (backdrop) paintLocker(ctx, w, h, h / 2 + (12 - view.y) * scale);
  ctx.translate(w / 2, h / 2 - view.y * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = MENU_HEX.shadow;
  ctx.beginPath();
  ctx.ellipse(0, 15, 21, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  composeHero(ctx, getSheet(), look, view.facing, clock, scale * dpr, bare);
}

interface HeroTileProps {
  appearance: CharacterAppearance;
  classId?: RpgClassId;
  weapon?: WeaponId;
  view: Framing;
  width: number;
  height: number;
}

/** A still of Tres wearing something. */
export const HeroTile: React.FC<HeroTileProps> = ({ appearance, classId = 'iron_vanguard', weapon, view, width, height }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const look: HeroLook = { appearance, classId, weapon: weapon ?? 'flick', dashing: false };
  const key = `${heroLookKey(look, false)}|${weapon ?? ''}|${view.y}|${view.span}|${view.facing}|${width}x${height}`;
  const latest = useRef(look);
  latest.current = look;
  useEffect(() => paintInTurn(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    paintHeroIn(ctx, latest.current, !weapon, width, height, dpr, view, 0, false);
    // The key says everything that changes the picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [key]);
  return <canvas ref={ref} style={{ width, aspectRatio: `${width} / ${height}`, maxWidth: '100%' }} className="block mx-auto pointer-events-none" aria-hidden="true" />;
};

interface HeroPreviewCanvasProps {
  appearance: CharacterAppearance;
  width?: number;
  height?: number;
  weapon?: WeaponId;
  bare?: boolean;
  classId?: RpgClassId;
  facing?: number;
  className?: string;
}

/** Tres breathing under the lamp of the locker room. Still for whoever asked for less motion. */
export const HeroPreviewCanvas: React.FC<HeroPreviewCanvasProps> = ({ appearance, width = 148, height = 148, weapon = 'flick', bare = false, classId = 'iron_vanguard', facing = FRONT, className = '' }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const look: HeroLook = { appearance, weapon, classId, dashing: false };
    const paint = (clock: number): void => paintHeroIn(ctx, look, bare, width, height, dpr, { ...STAGE, facing }, clock, true);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      paint(0);
      return;
    }
    let raf = 0;
    let last = -Infinity;
    const frame = (now: number): void => {
      if (now - last >= 1000 / PREVIEW_FPS) {
        last = now;
        paint(now / 1000);
      }
      raf = window.requestAnimationFrame(frame);
    };
    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, [appearance, width, height, weapon, bare, classId, facing]);
  return <canvas ref={ref} style={{ width, height }} className={`block border border-[#4a4e59] ${className}`} aria-label="Vista previa de Tres" />;
};
