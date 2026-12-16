/**
 * Canvas2D Systemic World Overlay & Visual Snapshot Builder (strictly BELOW enemy telegraphs):
 * - Vapor Conductor conductive steam clouds (opacity <= 0.40, 110px radius)
 * - Recovery Echo beacon (50% unsecured shards reclaimable on touch)
 * - Sector A / Sector C Waypoint beacons (activated vs dormant visual cue).
 */
import type { World } from '../../core/World';
import { getCachedWorldSaveV2 } from '../../core/save/worldSaveStore';
import { WORLD_WAYPOINTS, type RecoveryEchoState } from '../../core/save/worldSaveTypes';

export interface SystemicWaypointVisual {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly activated: boolean;
}

/** Read-only snapshot exposed on `IGameRenderer.getSystemicWorldVisualState?()` (Canvas2D below telegraphs). */
export interface SystemicWorldVisualState {
  readonly steamClouds: readonly {
    readonly id: number;
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly opacity: number;
    readonly lifeRatio: number;
  }[];
  readonly recoveryEcho: RecoveryEchoState | null;
  readonly waypoints: readonly SystemicWaypointVisual[];
}

export function buildSystemicWorldVisualState(world: World): SystemicWorldVisualState {
  const sys = world.runtime.systemic;
  const wr = world.runtime.worldRegion;
  const save = getCachedWorldSaveV2();
  const steamClouds = (sys?.steamClouds ?? [])
    .filter((c) => c.life > 0)
    .map((c) => ({
      id: c.id, x: c.x, y: c.y, radius: c.radius,
      opacity: Math.min(0.4, c.opacity),
      lifeRatio: Math.max(0, Math.min(1, c.life / Math.max(0.1, c.maxLife))),
    }));
  const echo =
    wr && save.recoveryEcho && save.recoveryEcho.regionId === wr.regionId && save.recoveryEcho.sectorId === wr.activeSectorId
      ? save.recoveryEcho
      : null;
  const waypoints: SystemicWaypointVisual[] = wr
    ? WORLD_WAYPOINTS.filter((w) => w.regionId === wr.regionId && w.sectorId === wr.activeSectorId).map((w) => ({
        id: w.id, label: w.label, x: w.x, y: w.y, activated: save.discoveredWaypoints.includes(w.id),
      }))
    : [];
  return { steamClouds, recoveryEcho: echo, waypoints };
}

export function drawSystemicWorldLayer(
  ctx: CanvasRenderingContext2D,
  vis: SystemicWorldVisualState,
  pulseClock: number,
): void {
  if (vis.steamClouds.length > 0) {
    ctx.save();
    for (let i = 0; i < vis.steamClouds.length; i++) {
      const c = vis.steamClouds[i];
      const alpha = Math.min(0.4, c.opacity * Math.max(0.25, c.lifeRatio));
      const grad = ctx.createRadialGradient(c.x, c.y, 12, c.x, c.y, c.radius);
      grad.addColorStop(0, `rgba(186, 230, 253, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(56, 189, 248, ${(alpha * 0.65).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(125, 211, 252, ${Math.min(0.38, alpha).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius * (0.94 + 0.04 * Math.sin(pulseClock * 5 + i)), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  if (vis.waypoints.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < vis.waypoints.length; i++) {
      const wp = vis.waypoints[i];
      const pulse = 0.72 + 0.28 * Math.sin(pulseClock * 3.4 + i);
      ctx.strokeStyle = wp.activated ? '#38bdf8' : '#64748b';
      ctx.globalAlpha = wp.activated ? 0.35 * pulse : 0.2;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 34 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = wp.activated ? '#7dd3fc' : '#94a3b8';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(wp.activated ? '✦ PUNTO DE VIAJE [E]' : '◇ PUNTO INACTIVO [E]', wp.x, wp.y + 48);
    }
    ctx.restore();
  }

  const echo = vis.recoveryEcho;
  if (echo) {
    ctx.save();
    ctx.textAlign = 'center';
    const pulse = 0.75 + 0.25 * Math.sin(pulseClock * 5.2);
    ctx.fillStyle = `rgba(253, 224, 71, ${(0.22 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(echo.x, echo.y, 26 + pulse * 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(echo.x, echo.y - 16);
    ctx.lineTo(echo.x + 12, echo.y);
    ctx.lineTo(echo.x, echo.y + 16);
    ctx.lineTo(echo.x - 12, echo.y);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`✦ ECO: ${echo.shards} AU`, echo.x, echo.y - 22);
    ctx.restore();
  }
}
