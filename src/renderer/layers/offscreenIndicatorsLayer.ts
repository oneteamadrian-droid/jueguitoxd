import type { World } from '../../core/World';
import { isHiddenInDark } from '../../data/stalkRoom';
import type { Camera } from '../../engine/Camera';
import { getHudMode } from '../../systems/screenClarity';
import { INK } from './drawUtils';

export interface OffscreenIndicator {
  readonly kind: 'enemy' | 'elite' | 'boss' | 'exit';
  readonly screenX: number;
  readonly screenY: number;
  readonly angle: number;
  readonly distance: number;
  readonly urgent: boolean;
  readonly color: string;
}

export interface IndicatorPadding {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const DEFAULT_PADDING: IndicatorPadding = {
  left: 26,
  right: 26,
  top: 64,
  bottom: 68,
};

const MAX_ENEMY_INDICATORS = 10;

function projectToScreenEdge(
  worldX: number,
  worldY: number,
  camera: Camera,
  viewportWidth: number,
  viewportHeight: number,
  padding: IndicatorPadding,
): { screenX: number; screenY: number; angle: number; distance: number } | null {
  const zoom = Math.max(0.5, camera.zoom);
  const cx = viewportWidth * 0.5;
  const cy = viewportHeight * 0.5;
  const sx = cx + (worldX - camera.x) * zoom;
  const sy = cy + (worldY - camera.y) * zoom;

  // Entity is already inside visible screen bounds -> do NOT show an offscreen arrow
  const visMargin = 10;
  if (
    sx >= visMargin &&
    sx <= viewportWidth - visMargin &&
    sy >= visMargin &&
    sy <= viewportHeight - visMargin
  ) {
    return null;
  }

  const dx = sx - cx;
  const dy = sy - cy;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return null;

  const halfW = Math.max(20, cx - Math.max(padding.left, padding.right));
  const halfHTop = Math.max(20, cy - padding.top);
  const halfHBot = Math.max(20, cy - padding.bottom);

  const tx = Math.abs(dx) > 1e-4 ? halfW / Math.abs(dx) : Infinity;
  const ty = Math.abs(dy) > 1e-4 ? (dy < 0 ? halfHTop : halfHBot) / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);

  const clampedX = Math.max(padding.left, Math.min(viewportWidth - padding.right, cx + dx * t));
  const clampedY = Math.max(padding.top, Math.min(viewportHeight - padding.bottom, cy + dy * t));

  return {
    screenX: clampedX,
    screenY: clampedY,
    angle: Math.atan2(dy, dx),
    distance: Math.hypot(worldX - camera.x, worldY - camera.y),
  };
}

/**
 * Pure, headless-testable calculation of discrete Y2K perimeter threat & exit indicators
 * strictly for active enemies and unlocked exit portals outside the current zoomed viewport.
 */
export function computeOffscreenIndicators(
  world: World,
  camera: Camera,
  viewportWidth: number,
  viewportHeight: number,
  padding: IndicatorPadding = DEFAULT_PADDING,
): OffscreenIndicator[] {
  const enemyIndicators: OffscreenIndicator[] = [];

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || isHiddenInDark(e)) continue;
    const proj = projectToScreenEdge(e.x, e.y, camera, viewportWidth, viewportHeight, padding);
    if (!proj) continue;

    const kind: OffscreenIndicator['kind'] = e.isBoss ? 'boss' : e.isElite ? 'elite' : 'enemy';
    const isLongRangeTelegraph =
      (e.archetype === 'sniper' || e.archetype === 'mortar' || e.isBoss) && e.attackState === 'windup';
    const color = kind === 'enemy' ? '#d92638' : '#c9973e';

    enemyIndicators.push({
      kind,
      screenX: proj.screenX,
      screenY: proj.screenY,
      angle: proj.angle,
      distance: proj.distance,
      urgent: isLongRangeTelegraph,
      color,
    });
  }

  enemyIndicators.sort((a, b) => {
    if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
    const rank = (k: OffscreenIndicator['kind']) => (k === 'boss' ? 0 : k === 'elite' ? 1 : 2);
    const rDiff = rank(a.kind) - rank(b.kind);
    if (rDiff !== 0) return rDiff;
    return a.distance - b.distance;
  });

  const result = enemyIndicators.slice(0, MAX_ENEMY_INDICATORS);

  // Open exit portal indicator when room is cleared and portal sits offscreen
  if (world.room.exitGate.unlocked) {
    const g = world.room.exitGate;
    const gx = g.x + g.width * 0.5;
    const gy = g.y + g.height * 0.5;
    const proj = projectToScreenEdge(gx, gy, camera, viewportWidth, viewportHeight, padding);
    if (proj) {
      result.push({
        kind: 'exit',
        screenX: proj.screenX,
        screenY: proj.screenY,
        angle: proj.angle,
        distance: proj.distance,
        urgent: false,
        color: world.room.isBonusRoom ? '#c9973e' : '#34d399',
      });
    }
  }

  return result;
}

/**
 * Renders crisp discrete Y2K perimeter threat chevrons & open-portal pointers in screen space.
 */
export function drawOffscreenIndicators(
  ctx: CanvasRenderingContext2D,
  world: World,
  camera: Camera,
  viewportWidth: number,
  viewportHeight: number,
  pulseClock: number,
): void {
  // The clean HUD points only at a shot that is coming, the boss, the way out, and the last one still hiding
  const clean = getHudMode() === 'clean';
  const lastOneHiding = world.livingEnemyCount() === 1;
  const indicators = computeOffscreenIndicators(world, camera, viewportWidth, viewportHeight).filter(
    (ind) => !clean || ind.urgent || ind.kind === 'boss' || ind.kind === 'exit' || lastOneHiding,
  );
  if (indicators.length === 0) return;

  ctx.save();
  for (let i = 0; i < indicators.length; i++) {
    const ind = indicators[i];
    const fastPulse = 0.5 + 0.5 * Math.sin(pulseClock * (ind.urgent ? 18 : 6.5) + i * 0.7);
    const size = ind.kind === 'boss' ? 11 : ind.kind === 'exit' ? 10 : ind.kind === 'elite' ? 9.5 : 8;

    ctx.save();
    ctx.translate(ind.screenX, ind.screenY);

    // Urgent warning ring for telegraphing offscreen Sniper / Mortar / Boss
    if (ind.urgent) {
      ctx.strokeStyle = fastPulse > 0.5 ? '#fde047' : '#d92638';
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.55 + fastPulse * 0.45;
      ctx.beginPath();
      ctx.arc(0, 0, size + 5 + fastPulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.rotate(ind.angle);

    // Sharp Y2K directional chevron with heavy #060609 ink casing
    ctx.fillStyle = ind.urgent && fastPulse > 0.55 ? '#fde047' : ind.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(size * 1.15, 0);
    ctx.lineTo(-size * 0.72, -size * 0.78);
    ctx.lineTo(-size * 0.3, 0);
    ctx.lineTo(-size * 0.72, size * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bone pip for Boss / Elite / Exit hierarchy
    if (ind.kind === 'boss' || ind.kind === 'elite' || ind.kind === 'exit') {
      ctx.fillStyle = '#e5dfd2';
      ctx.fillRect(-2.2, -1.6, 4.4, 3.2);
    }

    ctx.restore();

    // Subtle compact micro-tag for Exit portal or Urgent sniper/mortar telegraph
    if (clean) continue;
    if (ind.kind === 'exit') {
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.fillStyle = ind.color;
      const tx = ind.screenX - Math.cos(ind.angle) * 18;
      const ty = ind.screenY - Math.sin(ind.angle) * 18 + 3;
      ctx.strokeText('SALIDA', tx, ty);
      ctx.fillText('SALIDA', tx, ty);
    } else if (ind.urgent) {
      ctx.font = '800 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.4;
      ctx.fillStyle = '#fde047';
      const tx = ind.screenX - Math.cos(ind.angle) * 16;
      const ty = ind.screenY - Math.sin(ind.angle) * 16 + 3.5;
      ctx.strokeText('!', tx, ty);
      ctx.fillText('!', tx, ty);
    }
  }
  ctx.restore();
}
