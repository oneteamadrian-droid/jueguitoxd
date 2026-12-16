/**
 * Compact Co-op Wire Codec for Rift Crisis Endgame State:
 * Host is authoritative source of truth for seed, Mutators, Rift Pressure,
 * Corrupted Sectors (including Rift Crystal HP/destruction), and Style Score.
 * Keeps `coopBossCodec.ts` comfortably < 420 lines.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { CorruptedSectorEntry, CrucibleStyleMetrics } from '../../core/crucibleEndgameTypes';
import type { World } from '../../core/World';
import { CRUCIBLE_MUTATOR_IDS, type CrucibleMutatorId } from '../../data/crucibleMutators';
import { q1 } from './netProtocol';

export interface NetCrucibleEndgameState {
  seedCode: string;
  isDaily: boolean;
  dailyDateUtc: string | null;
  activeMutators: CrucibleMutatorId[];
  riftPressure: number;
  corruptedSectors: Array<{
    sectorId: string;
    rotatingMutatorId: CrucibleMutatorId;
    purified: boolean;
    heraldZoneId: string | null;
    heraldSpawned: boolean;
    heraldDefeated: boolean;
    crystals: Array<{ id: number; x: number; y: number; hp: number; maxHp: number; destroyed: boolean }>;
  }>;
  purifiedSectorIds: string[];
  style: CrucibleStyleMetrics;
}

export interface CompactWireCrucible {
  /** seedCode */
  s: string;
  /** isDaily (1) */
  d?: 1;
  /** dailyDateUtc */
  dt?: string;
  /** activeMutators bit-indices into CRUCIBLE_MUTATOR_IDS */
  m: number[];
  /** riftPressure 0..5 */
  p: number;
  /** corruptedSectors: [sectorId, mutIdx, flags(1=purified,2=spawned,4=defeated), heraldZoneId|"", crystals[]] */
  cs: Array<[string, number, number, string, Array<[number, number, number, number, number, number]>]>;
  /** purifiedSectorIds */
  ps?: string[];
  /** style: [parries, t3Interrupts, envPitKills, catalysts, elapsedSec, styleScore] */
  st: [number, number, number, number, number, number];
}

export function buildNetCruciblePayload(world: World): NetCrucibleEndgameState | undefined {
  const c = world.runtime.crucible;
  if (!c) return undefined;
  return {
    seedCode: c.seedCode,
    isDaily: c.isDaily,
    dailyDateUtc: c.dailyDateUtc,
    activeMutators: [...c.activeMutators],
    riftPressure: c.riftPressure,
    corruptedSectors: c.corruptedSectors.map((sec) => ({
      sectorId: sec.sectorId,
      rotatingMutatorId: sec.rotatingMutatorId,
      purified: sec.purified,
      heraldZoneId: sec.heraldZoneId,
      heraldSpawned: sec.heraldSpawned,
      heraldDefeated: sec.heraldDefeated,
      crystals: sec.crystals.map((cr) => ({
        id: cr.id,
        x: Math.round(cr.x),
        y: Math.round(cr.y),
        hp: cr.hp,
        maxHp: cr.maxHp,
        destroyed: cr.destroyed,
      })),
    })),
    purifiedSectorIds: [...c.purifiedSectorIds],
    style: { ...c.style },
  };
}

export function encodeCrucibleWire(payload?: NetCrucibleEndgameState): CompactWireCrucible | undefined {
  if (!payload) return undefined;
  return {
    s: payload.seedCode,
    ...(payload.isDaily ? { d: 1 as const } : {}),
    ...(payload.dailyDateUtc ? { dt: payload.dailyDateUtc } : {}),
    m: payload.activeMutators.map((id) => Math.max(0, CRUCIBLE_MUTATOR_IDS.indexOf(id))),
    p: payload.riftPressure,
    cs: payload.corruptedSectors.map((sec) => [
      sec.sectorId,
      Math.max(0, CRUCIBLE_MUTATOR_IDS.indexOf(sec.rotatingMutatorId)),
      (sec.purified ? 1 : 0) | (sec.heraldSpawned ? 2 : 0) | (sec.heraldDefeated ? 4 : 0),
      sec.heraldZoneId ?? '',
      sec.crystals.map((cr) => [cr.id, Math.round(cr.x), Math.round(cr.y), cr.hp, cr.maxHp, cr.destroyed ? 1 : 0]),
    ]),
    ...(payload.purifiedSectorIds.length > 0 ? { ps: [...payload.purifiedSectorIds] } : {}),
    st: [
      payload.style.parries,
      payload.style.t3Interrupts,
      payload.style.envPitKills,
      payload.style.catalysts,
      q1(payload.style.elapsedSec),
      payload.style.styleScore,
    ],
  };
}

export function decodeCrucibleWire(wire?: CompactWireCrucible): NetCrucibleEndgameState | undefined {
  if (!wire) return undefined;
  return {
    seedCode: wire.s,
    isDaily: wire.d === 1,
    dailyDateUtc: wire.dt ?? null,
    activeMutators: wire.m.map((idx) => CRUCIBLE_MUTATOR_IDS[idx] ?? CRUCIBLE_MUTATOR_IDS[0]),
    riftPressure: wire.p,
    corruptedSectors: wire.cs.map((t) => ({
      sectorId: t[0],
      rotatingMutatorId: CRUCIBLE_MUTATOR_IDS[t[1]] ?? CRUCIBLE_MUTATOR_IDS[0],
      purified: (t[2] & 1) !== 0,
      heraldSpawned: (t[2] & 2) !== 0,
      heraldDefeated: (t[2] & 4) !== 0,
      heraldZoneId: t[3] ? t[3] : null,
      crystals: t[4].map((c) => ({
        id: c[0],
        x: c[1],
        y: c[2],
        hp: c[3],
        maxHp: c[4],
        destroyed: c[5] === 1,
      })),
    })),
    purifiedSectorIds: wire.ps ? [...wire.ps] : [],
    style: {
      parries: wire.st[0],
      t3Interrupts: wire.st[1],
      envPitKills: wire.st[2],
      catalysts: wire.st[3],
      elapsedSec: wire.st[4],
      styleScore: wire.st[5],
    },
  };
}

export function applyNetCruciblePayload(world: World, payload?: NetCrucibleEndgameState): void {
  if (!payload) return;
  const prev = world.runtime.crucible;
  const corruptedSectors: CorruptedSectorEntry[] = payload.corruptedSectors.map((sec) => ({
    sectorId: sec.sectorId,
    rotatingMutatorId: sec.rotatingMutatorId,
    purified: sec.purified,
    heraldZoneId: sec.heraldZoneId,
    heraldSpawned: sec.heraldSpawned,
    heraldDefeated: sec.heraldDefeated,
    crystals: sec.crystals.map((cr) => ({
      ...cr,
      radius: 20,
      shockwaveVisualTimer: 0,
    })),
  }));
  world.seed = payload.seedCode;
  world.runtime.crucible = {
    seedCode: payload.seedCode,
    isDaily: payload.isDaily,
    dailyDateUtc: payload.dailyDateUtc,
    activeMutators: [...payload.activeMutators],
    riftPressure: payload.riftPressure,
    corruptedSectors,
    purifiedSectorIds: [...payload.purifiedSectorIds],
    style: { ...payload.style },
    valveCooldownBySlot: prev?.valveCooldownBySlot ?? {},
    chaliceCooldownBySlot: prev?.chaliceCooldownBySlot ?? {},
    markedEliteIdBySector: prev?.markedEliteIdBySector ?? {},
    extraRerollsBySlot: prev?.extraRerollsBySlot ?? {},
    activeHeraldAffixesByEnemyId: prev?.activeHeraldAffixesByEnemyId ?? {},
    coverTrimmedKeys: prev?.coverTrimmedKeys ?? [],
  };
}
