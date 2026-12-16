/**
 * Dedicated Co-op Synergy, Tactical Revive, World Ping & Dynamic Arena Boss Wire Codec.
 * Keeps `netSnapshotCodec.ts` lean (< 470 L) while syncing cross-player reactions,
 * bleedout/revive cap state, 3.0s world pings, and dynamic boss arena hazards.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { World } from '../../core/World';
import type { ArenaBossId } from '../../data/arenaBosses';
import {
  ensureCoopSynergyState,
  type CoopReactionKind,
  type CoopTacticalPing,
  type TacticalPingKind,
} from '../../systems/coopSynergyAndRescue';
import { q1, q2 } from './netProtocol';
import {
  applyNetCruciblePayload,
  buildNetCruciblePayload,
  decodeCrucibleWire,
  encodeCrucibleWire,
  type CompactWireCrucible,
  type NetCrucibleEndgameState,
} from './crucibleNetCodec';

export type { CompactWireCrucible, NetCrucibleEndgameState };

export interface NetCoopSyncArc {
  id: number;
  kind: CoopReactionKind;
  fromSlot: number;
  toSlot: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  colorA: string;
  colorB: string;
  life: number;
  maxLife: number;
}

export interface NetCoopReviveState {
  slot: number;
  bleedoutRemainingSec: number;
  revivesUsed: number;
  bledOut: boolean;
  progress: number;
}

export interface NetCoopPing {
  id: number;
  slot: number;
  kind: TacticalPingKind;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface NetArenaBossHazardState {
  bossId: ArenaBossId;
  phase: 1 | 2 | 3;
  perimeterFlamesActive: boolean;
  perimeterClearTimer: number;
  floodedQuadrantParity: 0 | 1;
  vortexActiveTimer: number;
  pillars: Array<{ id: number; x: number; y: number; hp: number; maxHp: number; broken: boolean }>;
  pylons: Array<{ id: number; x: number; y: number; hp: number; maxHp: number; active: boolean }>;
}

export interface CoopBossNetPayload {
  arcs?: NetCoopSyncArc[];
  revives?: NetCoopReviveState[];
  pings?: NetCoopPing[];
  boss?: NetArenaBossHazardState;
  crucible?: NetCrucibleEndgameState;
}

/** Ultra-compact wire tuple schema for CoopBossNetPayload. */
export interface CompactWireCoopBoss {
  /** [id, kindIdx, fromSlot, toSlot, x1, y1, x2, y2, life, maxLife] */
  a?: Array<[number, number, number, number, number, number, number, number, number, number]>;
  /** [slot, bleedoutSec, revivesUsed, bledOut01, progress] */
  r?: Array<[number, number, number, number, number]>;
  /** [id, slot, kindIdx, x, y, life, maxLife] */
  p?: Array<[number, number, number, number, number, number, number]>;
  /** Dynamic arena boss state */
  b?: {
    id: ArenaBossId;
    ph: 1 | 2 | 3;
    pf?: 1;
    pc?: number;
    fq?: 0 | 1;
    vx?: number;
    pl?: Array<[number, number, number, number, number, number]>;
    py?: Array<[number, number, number, number, number, number]>;
  };
  /** Host-authoritative Rift Crisis endgame state */
  c?: CompactWireCrucible;
}

const REACTION_KINDS: readonly CoopReactionKind[] = ['parry_relay', 'cross_ignition', 'shared_network'];
const PING_KINDS: readonly TacticalPingKind[] = ['target', 'danger', 'assist'];
const PING_LABELS: Readonly<Record<TacticalPingKind, string>> = {
  target: 'OBJETIVO',
  danger: 'PELIGRO',
  assist: 'ASISTENCIA',
};
const ARC_COLORS: Readonly<Record<CoopReactionKind, readonly [string, string]>> = {
  parry_relay: ['#fde047', '#22d3ee'],
  cross_ignition: ['#f97316', '#38bdf8'],
  shared_network: ['#38bdf8', '#fde047'],
};

export function buildCoopBossNetPayload(world: World): CoopBossNetPayload | undefined {
  const coop = world.runtime.coopSynergy;
  const boss = world.runtime.arenaBoss;
  const out: CoopBossNetPayload = {};

  if (coop) {
    if (coop.syncArcs.length > 0) {
      out.arcs = coop.syncArcs.map((a) => ({
        id: a.id,
        kind: a.kind,
        fromSlot: a.fromSlot,
        toSlot: a.toSlot,
        x1: Math.round(a.x1),
        y1: Math.round(a.y1),
        x2: Math.round(a.x2),
        y2: Math.round(a.y2),
        colorA: a.colorA,
        colorB: a.colorB,
        life: q2(a.life),
        maxLife: q2(a.maxLife),
      }));
    }
    const revives: NetCoopReviveState[] = [];
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      const rs = coop.reviveBySlot[p.slot];
      if (!rs) continue;
      if (p.downed || rs.revivesUsedThisEncounter > 0 || rs.bledOut) {
        revives.push({
          slot: p.slot,
          bleedoutRemainingSec: q1(rs.bleedoutRemainingSec),
          revivesUsed: rs.revivesUsedThisEncounter,
          bledOut: rs.bledOut,
          progress: q2(p.reviveProgress),
        });
      }
    }
    if (revives.length > 0) out.revives = revives;
    if (coop.pings.length > 0) {
      out.pings = coop.pings.map((p) => ({
        id: p.id,
        slot: p.slot,
        kind: p.kind,
        x: Math.round(p.x),
        y: Math.round(p.y),
        life: q2(p.life),
        maxLife: q2(p.maxLife),
      }));
    }
  }

  if (boss) {
    out.boss = {
      bossId: boss.bossId,
      phase: boss.phase,
      perimeterFlamesActive: boss.perimeterFlamesActive,
      perimeterClearTimer: q2(boss.perimeterClearTimer),
      floodedQuadrantParity: boss.floodedQuadrantParity,
      vortexActiveTimer: q2(boss.vortexActiveTimer),
      pillars: boss.slagPillars.map((pl) => ({
        id: pl.id,
        x: Math.round(pl.x),
        y: Math.round(pl.y),
        hp: Math.round(pl.hp),
        maxHp: Math.round(pl.maxHp),
        broken: pl.broken,
      })),
      pylons: boss.conduitPylons.map((py) => ({
        id: py.id,
        x: Math.round(py.x),
        y: Math.round(py.y),
        hp: Math.round(py.hp),
        maxHp: Math.round(py.maxHp),
        active: py.active,
      })),
    };
  }

  const crucible = buildNetCruciblePayload(world);
  if (crucible) out.crucible = crucible;

  return out.arcs || out.revives || out.pings || out.boss || out.crucible ? out : undefined;
}

export function encodeCoopBossWire(payload?: CoopBossNetPayload): CompactWireCoopBoss | undefined {
  if (!payload) return undefined;
  const wire: CompactWireCoopBoss = {};
  if (payload.arcs && payload.arcs.length > 0) {
    wire.a = payload.arcs.map((a) => [
      a.id,
      Math.max(0, REACTION_KINDS.indexOf(a.kind)),
      a.fromSlot,
      a.toSlot,
      Math.round(a.x1),
      Math.round(a.y1),
      Math.round(a.x2),
      Math.round(a.y2),
      q2(a.life),
      q2(a.maxLife),
    ]);
  }
  if (payload.revives && payload.revives.length > 0) {
    wire.r = payload.revives.map((r) => [
      r.slot,
      q1(r.bleedoutRemainingSec),
      r.revivesUsed,
      r.bledOut ? 1 : 0,
      q2(r.progress),
    ]);
  }
  if (payload.pings && payload.pings.length > 0) {
    wire.p = payload.pings.map((p) => [
      p.id,
      p.slot,
      Math.max(0, PING_KINDS.indexOf(p.kind)),
      Math.round(p.x),
      Math.round(p.y),
      q2(p.life),
      q2(p.maxLife),
    ]);
  }
  if (payload.boss) {
    const b = payload.boss;
    wire.b = {
      id: b.bossId,
      ph: b.phase,
      ...(b.perimeterFlamesActive ? { pf: 1 } : {}),
      ...(b.perimeterClearTimer > 0 ? { pc: q2(b.perimeterClearTimer) } : {}),
      ...(b.bossId === 'rift_weaver' ? { fq: b.floodedQuadrantParity } : {}),
      ...(b.vortexActiveTimer > 0 ? { vx: q2(b.vortexActiveTimer) } : {}),
      ...(b.pillars.length > 0
        ? { pl: b.pillars.map((pl) => [pl.id, Math.round(pl.x), Math.round(pl.y), Math.round(pl.hp), Math.round(pl.maxHp), pl.broken ? 1 : 0]) }
        : {}),
      ...(b.pylons.length > 0
        ? { py: b.pylons.map((py) => [py.id, Math.round(py.x), Math.round(py.y), Math.round(py.hp), Math.round(py.maxHp), py.active ? 1 : 0]) }
        : {}),
    };
  }
  const wireCrucible = encodeCrucibleWire(payload.crucible);
  if (wireCrucible) wire.c = wireCrucible;
  return wire.a || wire.r || wire.p || wire.b || wire.c ? wire : undefined;
}

export function decodeCoopBossWire(wire?: CompactWireCoopBoss): CoopBossNetPayload | undefined {
  if (!wire) return undefined;
  const out: CoopBossNetPayload = {};
  if (wire.a && wire.a.length > 0) {
    out.arcs = wire.a.map((t) => {
      const kind = REACTION_KINDS[t[1]] ?? 'parry_relay';
      const [colorA, colorB] = ARC_COLORS[kind];
      return {
        id: t[0],
        kind,
        fromSlot: t[2],
        toSlot: t[3],
        x1: t[4],
        y1: t[5],
        x2: t[6],
        y2: t[7],
        colorA,
        colorB,
        life: t[8],
        maxLife: t[9],
      };
    });
  }
  if (wire.r && wire.r.length > 0) {
    out.revives = wire.r.map((t) => ({
      slot: t[0],
      bleedoutRemainingSec: t[1],
      revivesUsed: t[2],
      bledOut: t[3] === 1,
      progress: t[4],
    }));
  }
  if (wire.p && wire.p.length > 0) {
    out.pings = wire.p.map((t) => ({
      id: t[0],
      slot: t[1],
      kind: PING_KINDS[t[2]] ?? 'target',
      x: t[3],
      y: t[4],
      life: t[5],
      maxLife: t[6],
    }));
  }
  if (wire.b) {
    const wb = wire.b;
    out.boss = {
      bossId: wb.id,
      phase: wb.ph,
      perimeterFlamesActive: wb.pf === 1,
      perimeterClearTimer: wb.pc ?? 0,
      floodedQuadrantParity: wb.fq ?? 0,
      vortexActiveTimer: wb.vx ?? 0,
      pillars: (wb.pl ?? []).map((p) => ({ id: p[0], x: p[1], y: p[2], hp: p[3], maxHp: p[4], broken: p[5] === 1 })),
      pylons: (wb.py ?? []).map((p) => ({ id: p[0], x: p[1], y: p[2], hp: p[3], maxHp: p[4], active: p[5] === 1 })),
    };
  }
  const decodedCrucible = decodeCrucibleWire(wire.c);
  if (decodedCrucible) out.crucible = decodedCrucible;
  return out.arcs || out.revives || out.pings || out.boss || out.crucible ? out : undefined;
}

/** Applies decoded Co-op synergy, revive, ping, and dynamic arena boss hazard state onto a mirror World. */
export function applyCoopBossNetPayload(world: World, payload?: CoopBossNetPayload): void {
  const coop = ensureCoopSynergyState(world);
  if (!payload) {
    coop.syncArcs = [];
    coop.pings = [];
    return;
  }
  coop.syncArcs = payload.arcs ? payload.arcs.map((a) => ({ ...a })) : [];
  coop.pings = payload.pings
    ? payload.pings.map((p): CoopTacticalPing => ({ ...p, label: PING_LABELS[p.kind] }))
    : [];
  if (payload.revives) {
    for (let i = 0; i < payload.revives.length; i++) {
      const r = payload.revives[i];
      coop.reviveBySlot[r.slot] = {
        bleedoutRemainingSec: r.bleedoutRemainingSec,
        revivesUsedThisEncounter: r.revivesUsed,
        bledOut: r.bledOut,
      };
      const pl = world.getPlayerBySlot(r.slot);
      if (pl) pl.reviveProgress = r.progress;
    }
  }
  if (payload.boss) {
    const b = payload.boss;
    const prev = world.runtime.arenaBoss;
    world.runtime.arenaBoss = {
      bossEntityId: prev?.bossEntityId ?? (world.getLivingBoss()?.id ?? -1),
      bossId: b.bossId,
      phase: b.phase,
      slagPillars: b.pillars.map((pl) => ({ ...pl, radius: 24 })),
      perimeterFlamesActive: b.perimeterFlamesActive,
      perimeterClearTimer: b.perimeterClearTimer,
      perimeterDamageTick: 0,
      bossExposedTimer: prev?.bossExposedTimer ?? 0,
      bossExposedMult: prev?.bossExposedMult ?? 1.4,
      p3ComboStep: prev?.p3ComboStep ?? 0,
      floodedQuadrantParity: b.floodedQuadrantParity,
      floodSwapTimer: prev?.floodSwapTimer ?? 6.5,
      conduitPylons: b.pylons.map((py) => ({ ...py, radius: 22, overloaded: !py.active })),
      vortexCooldown: prev?.vortexCooldown ?? 5.5,
      vortexActiveTimer: b.vortexActiveTimer,
      vortexX: world.room.width * 0.5,
      vortexY: world.room.height * 0.5,
      vortexRadius: 260,
      lastDefeatHitstopMs: prev?.lastDefeatHitstopMs ?? 0,
      lastParryHitstopMs: prev?.lastParryHitstopMs ?? 0,
      lastDefeatedBossId: prev?.lastDefeatedBossId ?? null,
    };
  }
  if (payload.crucible) {
    applyNetCruciblePayload(world, payload.crucible);
  }
}
