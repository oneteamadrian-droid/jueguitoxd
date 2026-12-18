/**
 * Voltaic Sanctum Region 2 Canvas2D Presentation Layer (strictly BELOW T1/T2/T3 telegraphs):
 * - Builds read-only `VoltaicTerrainVisualState` for `IGameRenderer.getVoltaicTerrainVisualState?()`.
 * - Renders energized/overloaded IntGrid 6 rails, cycling IntGrid 7 phase gates, `arc_weaver` anchors/tethers,
 *   `chrono_bulwark` stasis domes, `aether_sovereign` phase nodes, and `voltaic_storm` static flashes.
 */
import type { World } from '../../core/World';
import { REGION_CELL } from '../../core/worldRegion/worldRegionTypes';
import { VOLTAIC_STORM_TELEGRAPH_SEC } from '../../systems/atmosphereWeather';
import {
  isPhaseGateClosed,
  PHASE_GATE_CLOSED_SEC,
  PHASE_GATE_CYCLE_SEC,
} from '../../systems/voltaicTerrainSystem';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';

export interface VoltaicTerrainVisualState {
  readonly regionId: string | null;
  readonly sectorId: string | null;
  readonly phaseGatesClosed: boolean;
  readonly phaseCycleProgress: number;
  readonly energizedRails: readonly {
    readonly col: number;
    readonly row: number;
    readonly x: number;
    readonly y: number;
    readonly allied: boolean;
    readonly ratio: number;
  }[];
  readonly overloadedRails: readonly {
    readonly col: number;
    readonly row: number;
    readonly x: number;
    readonly y: number;
    readonly ratio: number;
  }[];
  readonly phaseGates: readonly {
    readonly col: number;
    readonly row: number;
    readonly x: number;
    readonly y: number;
    readonly closed: boolean;
  }[];
  readonly arcTethers: readonly {
    readonly id: number;
    readonly enemyId: number;
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
    readonly progress: number;
  }[];
  readonly stasisDomes: readonly {
    readonly id: number;
    readonly enemyId: number;
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly storedCount: number;
    readonly progress: number;
  }[];
  readonly phaseNodes: readonly {
    readonly id: number;
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly hpRatio: number;
    readonly active: boolean;
  }[];
  readonly stormFlash: {
    readonly x: number;
    readonly y: number;
    readonly progress: number;
  } | null;
}

export function buildVoltaicTerrainVisualState(world: World): VoltaicTerrainVisualState | null {
  const active = getActiveWorldRegion(world);
  const vt = world.runtime.voltaicTerrain;
  const vc = world.runtime.voltaicCombat;
  if (!active && !vt && !vc) return null;

  const phaseGates: Array<{ col: number; row: number; x: number; y: number; closed: boolean }> = [];
  const closed = active ? isPhaseGateClosed(world, active.sector) : false;
  if (active) {
    const { sector } = active;
    const ts = sector.tileSize;
    for (let r = 0; r < sector.rows; r++) {
      for (let c = 0; c < sector.cols; c++) {
        if (sector.collisionGrid[r * sector.cols + c] === REGION_CELL.PHASE_GATE) {
          phaseGates.push({ col: c, row: r, x: c * ts, y: r * ts, closed });
        }
      }
    }
  }

  const clock = vt?.phaseClockSec ?? 0;
  const phase = ((clock % PHASE_GATE_CYCLE_SEC) + PHASE_GATE_CYCLE_SEC) % PHASE_GATE_CYCLE_SEC;
  const phaseCycleProgress = closed
    ? +(phase / PHASE_GATE_CLOSED_SEC).toFixed(3)
    : +((phase - PHASE_GATE_CLOSED_SEC) / (PHASE_GATE_CYCLE_SEC - PHASE_GATE_CLOSED_SEC)).toFixed(3);

  const stormFlash =
    active && vt && vt.stormTelegraphSec > 0 && vt.stormTargetCol >= 0 && vt.stormTargetRow >= 0
      ? {
          x: (vt.stormTargetCol + 0.5) * active.sector.tileSize,
          y: (vt.stormTargetRow + 0.5) * active.sector.tileSize,
          progress: +(1 - vt.stormTelegraphSec / VOLTAIC_STORM_TELEGRAPH_SEC).toFixed(3),
        }
      : null;

  return {
    regionId: active?.region.regionId ?? null,
    sectorId: active?.sector.id ?? null,
    phaseGatesClosed: closed,
    phaseCycleProgress,
    energizedRails: (vt?.energizedConduits ?? []).map((e) => ({
      col: e.col, row: e.row, x: e.x, y: e.y, allied: e.allied,
      ratio: e.maxTimer > 0 ? Math.max(0, Math.min(1, e.timer / e.maxTimer)) : 0,
    })),
    overloadedRails: (vt?.overloadedConduits ?? []).map((o) => ({
      col: o.col, row: o.row, x: o.x, y: o.y,
      ratio: o.maxTimer > 0 ? Math.max(0, Math.min(1, 1 - o.timer / o.maxTimer)) : 1,
    })),
    phaseGates,
    arcTethers: (vc?.arcTethers ?? []).map((t) => ({
      id: t.id, enemyId: t.enemyId, x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2,
      progress: t.maxTimer > 0 ? Math.max(0, Math.min(1, 1 - t.timer / t.maxTimer)) : 1,
    })),
    stasisDomes: (vc?.stasisDomes ?? []).filter((d) => !d.shattered).map((d) => ({
      id: d.id, enemyId: d.enemyId, x: d.x, y: d.y, radius: d.radius, storedCount: d.storedCount,
      progress: d.maxChannelTimer > 0 ? Math.max(0, Math.min(1, 1 - d.channelTimer / d.maxChannelTimer)) : 1,
    })),
    phaseNodes: (vc?.sovereignPhaseNodes ?? []).filter((n) => n.active).map((n) => ({
      id: n.id, x: n.x, y: n.y, radius: n.radius,
      hpRatio: n.maxHp > 0 ? Math.max(0, Math.min(1, n.hp / n.maxHp)) : 0,
      active: n.active,
    })),
    stormFlash,
  };
}

/** Draws Region 2 systemic terrain & combat overlays strictly BELOW T1/T2/T3 telegraphs. */
export function drawVoltaicTerrainLayer(
  ctx: CanvasRenderingContext2D,
  vis: VoltaicTerrainVisualState | null,
  pulseClock: number,
): void {
  if (!vis) return;
  ctx.save();

  // 1. Cycling IntGrid 7 Phase Gates
  for (let i = 0; i < vis.phaseGates.length; i++) {
    const g = vis.phaseGates[i];
    if (g.closed) {
      const shimmer = 0.24 + 0.1 * Math.sin(pulseClock * 8 + i);
      ctx.fillStyle = `rgba(168, 85, 247, ${shimmer.toFixed(2)})`;
      ctx.fillRect(g.x + 6, g.y + 6, 52, 52);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(g.x + 7, g.y + 7, 50, 50);
    } else {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.4;
      ctx.strokeRect(g.x + 10, g.y + 10, 44, 44);
      ctx.setLineDash([]);
    }
  }

  // 2. Energized & Overloaded IntGrid 6 Conduit Rails
  for (let i = 0; i < vis.energizedRails.length; i++) {
    const r = vis.energizedRails[i];
    ctx.fillStyle = `rgba(56, 189, 248, ${(0.32 * r.ratio).toFixed(2)})`;
    ctx.fillRect(r.x - 28, r.y - 28, 56, 56);
    ctx.strokeStyle = `rgba(125, 211, 252, ${(0.85 * r.ratio).toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x - 26, r.y - 26, 52, 52);
  }
  for (let i = 0; i < vis.overloadedRails.length; i++) {
    const o = vis.overloadedRails[i];
    ctx.fillStyle = `rgba(244, 63, 94, ${(0.18 + 0.24 * o.ratio).toFixed(2)})`;
    ctx.fillRect(o.x - 28, o.y - 28, 56, 56);
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(o.x - 26, o.y - 26, 52, 52);
  }

  // 3. `voltaic_storm` 0.7s static flash telegraph on target rail
  if (vis.stormFlash) {
    const sf = vis.stormFlash;
    const rad = 26 + sf.progress * 56;
    ctx.strokeStyle = `rgba(125, 211, 252, ${(0.35 + 0.55 * sf.progress).toFixed(2)})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(sf.x, sf.y, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. `arc_weaver` anchors & tethers
  for (let i = 0; i < vis.arcTethers.length; i++) {
    const t = vis.arcTethers[i];
    ctx.strokeStyle = t.progress > 0.72 ? '#f43f5e' : '#38bdf8';
    ctx.lineWidth = t.progress > 0.72 ? 3.5 : 2;
    ctx.setLineDash(t.progress > 0.72 ? [] : [7, 5]);
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [ax, ay] of [[t.x1, t.y1], [t.x2, t.y2]]) {
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(ax, ay, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // 5. `chrono_bulwark` 130px stasis domes
  for (let i = 0; i < vis.stasisDomes.length; i++) {
    const d = vis.stasisDomes[i];
    ctx.fillStyle = 'rgba(99, 102, 241, 0.16)';
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // 6. `aether_sovereign` Phase Nodes
  for (let i = 0; i < vis.phaseNodes.length; i++) {
    const n = vis.phaseNodes[i];
    ctx.fillStyle = 'rgba(168, 85, 247, 0.34)';
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.radius + 5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * n.hpRatio);
    ctx.stroke();
  }

  ctx.restore();
}
