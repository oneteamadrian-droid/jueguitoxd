/**
 * Canvas2D Co-op Synergy, Tactical Revive, World Pings & Dynamic Arena Boss Hazards Layer.
 * Exposes read-only `CoopAndBossVisualState` via `IGameRenderer.getCoopAndBossVisualState?()`
 * and delegates Canvas2D drawing cleanly in 1 line from `CanvasRenderer.ts`.
 */
import type { World } from '../../core/World';
import type { ArenaBossId } from '../../data/arenaBosses';
import { ARENA_BOSS_PARAMS } from '../../data/arenaBosses';
import { getActiveArenaBossState } from '../../systems/enemyAI/arenaBossAI';
import { REVIVE_BLEEDOUT_SEC, REVIVE_MAX_PER_ENCOUNTER, type CoopReactionKind, type TacticalPingKind } from '../../systems/coopSynergyAndRescue';

export interface CoopSyncArcVisual {
  readonly id: number;
  readonly kind: CoopReactionKind;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly colorA: string;
  readonly colorB: string;
  readonly lifeRatio: number;
}

export interface CoopReviveRingVisual {
  readonly slot: number;
  readonly x: number;
  readonly y: number;
  readonly progress: number;
  readonly bleedoutRatio: number;
  readonly revivesUsed: number;
  readonly maxRevives: number;
  readonly bledOut: boolean;
}

export interface CoopWorldPingVisual {
  readonly id: number;
  readonly slot: number;
  readonly kind: TacticalPingKind;
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly lifeRatio: number;
}

export interface DynamicBossArenaVisual {
  readonly bossId: ArenaBossId;
  readonly phase: 1 | 2 | 3;
  readonly slagPillars: readonly { readonly id: number; readonly x: number; readonly y: number; readonly radius: number; readonly hpRatio: number }[];
  readonly perimeterFlames: { readonly active: boolean; readonly marginPx: number; readonly clearTimerSec: number };
  readonly floodedQuadrants: { readonly active: boolean; readonly parity: 0 | 1 };
  readonly conduitPylons: readonly {
    readonly id: number;
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly hpRatio: number;
    readonly bossX: number;
    readonly bossY: number;
  }[];
  readonly centralVortex: { readonly active: boolean; readonly x: number; readonly y: number; readonly radius: number; readonly lifeRatio: number } | null;
}

export interface CoopAndBossVisualState {
  readonly syncArcs: readonly CoopSyncArcVisual[];
  readonly reviveRings: readonly CoopReviveRingVisual[];
  readonly pings: readonly CoopWorldPingVisual[];
  readonly bossHazards: DynamicBossArenaVisual | null;
}

export function createEmptyCoopAndBossVisualState(): CoopAndBossVisualState {
  return { syncArcs: [], reviveRings: [], pings: [], bossHazards: null };
}

export function buildCoopAndBossVisualState(world: World): CoopAndBossVisualState {
  const coop = world.runtime.coopSynergy;
  const syncArcs: CoopSyncArcVisual[] = (coop?.syncArcs ?? [])
    .filter((a) => a.life > 0)
    .map((a) => ({
      id: a.id, kind: a.kind, x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2,
      colorA: a.colorA, colorB: a.colorB,
      lifeRatio: Math.max(0, Math.min(1, a.life / Math.max(0.05, a.maxLife))),
    }));

  const reviveRings: CoopReviveRingVisual[] = [];
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hp > 0 && !p.downed) continue;
    const rs = coop?.reviveBySlot[p.slot];
    reviveRings.push({
      slot: p.slot, x: p.x, y: p.y,
      progress: Math.max(0, Math.min(1, p.reviveProgress)),
      bleedoutRatio: rs ? Math.max(0, Math.min(1, rs.bleedoutRemainingSec / REVIVE_BLEEDOUT_SEC)) : 1,
      revivesUsed: rs?.revivesUsedThisEncounter ?? 0,
      maxRevives: REVIVE_MAX_PER_ENCOUNTER,
      bledOut: rs?.bledOut ?? false,
    });
  }

  const pings: CoopWorldPingVisual[] = (coop?.pings ?? [])
    .filter((p) => p.life > 0)
    .map((p) => ({
      id: p.id, slot: p.slot, kind: p.kind, x: p.x, y: p.y, label: p.label,
      lifeRatio: Math.max(0, Math.min(1, p.life / Math.max(0.1, p.maxLife))),
    }));

  const ab = getActiveArenaBossState(world);
  let bossHazards: DynamicBossArenaVisual | null = null;
  if (ab) {
    const boss = world.enemies.find((e) => e.id === ab.bossEntityId && !e.dying) ?? null;
    if (boss || ab.slagPillars.some((p) => !p.broken) || ab.conduitPylons.some((p) => p.active)) {
      bossHazards = {
        bossId: ab.bossId,
        phase: ab.phase,
        slagPillars: ab.slagPillars
          .filter((p) => !p.broken)
          .map((p) => ({ id: p.id, x: p.x, y: p.y, radius: p.radius, hpRatio: Math.max(0, p.hp / Math.max(1, p.maxHp)) })),
        perimeterFlames: {
          active: ab.perimeterFlamesActive,
          marginPx: ARENA_BOSS_PARAMS.crucible.perimeterFlameMarginPx,
          clearTimerSec: ab.perimeterClearTimer,
        },
        floodedQuadrants: { active: ab.bossId === 'rift_weaver', parity: ab.floodedQuadrantParity },
        conduitPylons: ab.conduitPylons
          .filter((py) => py.active)
          .map((py) => ({
            id: py.id, x: py.x, y: py.y, radius: py.radius,
            hpRatio: Math.max(0, py.hp / Math.max(1, py.maxHp)),
            bossX: boss ? boss.x : world.room.width * 0.5,
            bossY: boss ? boss.y : world.room.height * 0.5,
          })),
        centralVortex:
          ab.bossId === 'rift_weaver' && ab.vortexActiveTimer > 0
            ? {
                active: true, x: ab.vortexX, y: ab.vortexY, radius: ab.vortexRadius,
                lifeRatio: Math.max(0, Math.min(1, ab.vortexActiveTimer / ARENA_BOSS_PARAMS.riftWeaver.vortexPullDurationSec)),
              }
            : null,
      };
    }
  }

  return { syncArcs, reviveRings, pings, bossHazards };
}

/** Combined build + draw delegate invoked in 1 line from CanvasRenderer.ts. */
export function renderCoopAndBossLayer(
  ctx: CanvasRenderingContext2D,
  world: World,
  pulseClock: number,
): CoopAndBossVisualState {
  const vis = buildCoopAndBossVisualState(world);
  drawCoopAndBossLayer(ctx, vis, pulseClock, world.room.width, world.room.height);
  return vis;
}

export function drawCoopAndBossLayer(
  ctx: CanvasRenderingContext2D,
  vis: CoopAndBossVisualState,
  pulseClock: number,
  roomW: number,
  roomH: number,
): void {
  const bh = vis.bossHazards;
  if (bh) {
    ctx.save();
    if (bh.floodedQuadrants.active) {
      const hw = roomW * 0.5;
      const hh = roomH * 0.5;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
      for (let qy = 0; qy < 2; qy++) {
        for (let qx = 0; qx < 2; qx++) {
          if ((qx + qy) % 2 === bh.floodedQuadrants.parity) ctx.fillRect(qx * hw, qy * hh, hw, hh);
        }
      }
    }
    if (bh.perimeterFlames.active) {
      const m = bh.perimeterFlames.marginPx;
      const pulse = 0.22 + 0.08 * Math.sin(pulseClock * 8);
      ctx.strokeStyle = `rgba(249, 115, 22, ${pulse.toFixed(3)})`;
      ctx.lineWidth = m;
      ctx.strokeRect(m * 0.5, m * 0.5, roomW - m, roomH - m);
    }
    for (let i = 0; i < bh.slagPillars.length; i++) {
      const pl = bh.slagPillars[i];
      ctx.fillStyle = '#431407';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(pl.x - 16, pl.y - pl.radius - 9, 32 * pl.hpRatio, 4);
    }
    for (let i = 0; i < bh.conduitPylons.length; i++) {
      const py = bh.conduitPylons[i];
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.72)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(py.x, py.y);
      ctx.lineTo(py.bossX, py.bossY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(py.x, py.y, py.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (bh.centralVortex?.active) {
      const v = bh.centralVortex;
      ctx.strokeStyle = `rgba(192, 132, 252, ${(0.3 + 0.35 * v.lifeRatio).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      for (let r = 1; r <= 3; r++) {
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.radius * (r / 3) * (0.92 + 0.08 * Math.sin(pulseClock * 9 + r)), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  if (vis.syncArcs.length > 0) {
    ctx.save();
    for (let i = 0; i < vis.syncArcs.length; i++) {
      const a = vis.syncArcs[i];
      ctx.globalAlpha = Math.max(0.15, a.lifeRatio);
      ctx.strokeStyle = a.colorA;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      ctx.lineTo(a.x2, a.y2);
      ctx.stroke();
      ctx.strokeStyle = a.colorB;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      ctx.lineTo(a.x2, a.y2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  if (vis.reviveRings.length > 0) {
    ctx.save();
    for (let i = 0; i < vis.reviveRings.length; i++) {
      const r = vis.reviveRings[i];
      ctx.strokeStyle = r.bledOut ? 'rgba(217, 38, 56, 0.5)' : 'rgba(244, 63, 94, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 32, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * r.bleedoutRatio);
      ctx.stroke();
      if (!r.bledOut && r.progress > 0) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 26, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * r.progress);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  if (vis.pings.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    for (let i = 0; i < vis.pings.length; i++) {
      const p = vis.pings[i];
      const color = p.kind === 'danger' ? '#f43f5e' : p.kind === 'assist' ? '#34d399' : '#fde047';
      const ringR = 16 + (1 - p.lifeRatio) * 18 + Math.sin(pulseClock * 8) * 3;
      ctx.globalAlpha = Math.max(0.25, p.lifeRatio);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`▼ ${p.label}`, p.x, p.y - ringR - 6);
    }
    ctx.restore();
  }
}
