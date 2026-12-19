/**
 * Authoritative Co-op Security Guard & 15s Reconnect Grace Window:
 * - Per-client token bucket rate limiter (45 pkt/s sustained, 60 burst, clean disconnect after 3 violation windows).
 * - Strict payload sanitizer (> 8 KB cap, Number.isFinite on coordinates/angles, enum allowlists, <= 64 char identifiers).
 * - Host/server authority gate for SectorGate transitions, Crucible mutators, Corrupted Sector purifications, revives & WorldSaveV2 awards.
 * - 15 s reconnect grace window preserving downed/revive state, carried shards & active build snapshot.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { World } from '../../core/World';
import type { WeaponId } from '../../core/types';
import { CRUCIBLE_MUTATORS } from '../../data/crucibleMutators';

export const NET_RATE_SUSTAINED_PPS = 45 as const;
export const NET_RATE_BURST_CAPACITY = 60 as const;
export const NET_RATE_WINDOW_MS = 1000 as const;
export const NET_RATE_MAX_VIOLATION_WINDOWS = 3 as const;
export const NET_MAX_PACKET_BYTES = 8192 as const;
export const NET_MAX_IDENTIFIER_LEN = 64 as const;
export const RECONNECT_GRACE_WINDOW_MS = 15_000 as const;

export const ALLOWED_PING_KINDS: ReadonlySet<string> = new Set(['target', 'danger', 'assist']);
export const ALLOWED_FORGE_OPS: ReadonlySet<string> = new Set([
  'modulator',
  'reroll',
  'refine',
  'upgrade',
  'socket',
  'unsocket',
  'dismantle',
]);
export const ALLOWED_VOTE_ACTIONS: ReadonlySet<string> = new Set([
  'vote_door',
  'vote_decision',
  'hub_portal_ready',
]);
export const ALLOWED_CRUCIBLE_MUTATOR_IDS: ReadonlySet<string> = new Set(
  CRUCIBLE_MUTATORS.map((m) => m.id),
);

const NUMERIC_COORD_KEYS: ReadonlySet<string> = new Set([
  'x', 'y', 'pingX', 'pingY', 'aimX', 'aimY', 'aimAngle',
  'moveX', 'moveY', 'angle', 'vx', 'vy', 'px', 'py', 'worldX', 'worldY',
]);

const IDENTIFIER_KEYS: ReadonlySet<string> = new Set([
  'playerName', 'name', 'seed', 'seedCode', 'roomCode', 'lobbyId',
  'doorId', 'upgradeId', 'targetId',
]);

export type RateLimitResult =
  | { readonly allowed: true; readonly shouldDisconnect: false; readonly violationWindows: number }
  | { readonly allowed: false; readonly shouldDisconnect: boolean; readonly reason: 'rate_limited' | 'rate_limit_exceeded'; readonly violationWindows: number };

interface BucketState {
  tokens: number;
  lastRefillMs: number;
  windowStartMs: number;
  windowViolated: boolean;
  consecutiveViolationWindows: number;
}

/** Per-client token-bucket rate limiter (45/s sustained, 60 burst, disconnect after 3 violation windows). */
export class NetSecurityGuard {
  private readonly buckets = new Map<string, BucketState>();

  constructor(
    private readonly sustainedPps: number = NET_RATE_SUSTAINED_PPS,
    private readonly burstCapacity: number = NET_RATE_BURST_CAPACITY,
    private readonly windowMs: number = NET_RATE_WINDOW_MS,
    private readonly maxViolationWindows: number = NET_RATE_MAX_VIOLATION_WINDOWS,
  ) {}

  public checkPacket(clientKey: string | number, nowMs: number = Date.now()): RateLimitResult {
    const key = String(clientKey);
    const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = {
        tokens: this.burstCapacity,
        lastRefillMs: safeNow,
        windowStartMs: safeNow,
        windowViolated: false,
        consecutiveViolationWindows: 0,
      };
      this.buckets.set(key, bucket);
    }

    const elapsedMs = Math.max(0, safeNow - bucket.lastRefillMs);
    if (elapsedMs > 0) {
      const refill = (elapsedMs / 1000) * this.sustainedPps;
      bucket.tokens = Math.min(this.burstCapacity, bucket.tokens + refill);
      bucket.lastRefillMs = safeNow;
    }

    if (safeNow - bucket.windowStartMs >= this.windowMs) {
      if (!bucket.windowViolated) {
        bucket.consecutiveViolationWindows = 0;
      }
      bucket.windowViolated = false;
      bucket.windowStartMs = safeNow;
    }

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return { allowed: true, shouldDisconnect: false, violationWindows: bucket.consecutiveViolationWindows };
    }

    if (!bucket.windowViolated) {
      bucket.windowViolated = true;
      bucket.consecutiveViolationWindows += 1;
    }
    const shouldDisconnect = bucket.consecutiveViolationWindows >= this.maxViolationWindows;
    return {
      allowed: false,
      shouldDisconnect,
      reason: shouldDisconnect ? 'rate_limit_exceeded' : 'rate_limited',
      violationWindows: bucket.consecutiveViolationWindows,
    };
  }

  public clearClient(clientKey: string | number): void {
    this.buckets.delete(String(clientKey));
  }

  public getViolationWindows(clientKey: string | number): number {
    return this.buckets.get(String(clientKey))?.consecutiveViolationWindows ?? 0;
  }
}

export type SanitizePacketReason =
  | 'payload_too_large'
  | 'invalid_json'
  | 'non_object_payload'
  | 'non_finite_numeric'
  | 'identifier_too_long'
  | 'invalid_enum';

export type SanitizePacketResult =
  | { readonly ok: true; readonly payload: Record<string, unknown> }
  | { readonly ok: false; readonly reason: SanitizePacketReason; readonly field?: string };

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

function byteLengthOf(value: string): number {
  return utf8Encoder ? utf8Encoder.encode(value).byteLength : value.length;
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validateRecordRecursive(rec: Record<string, unknown>, depth = 0): SanitizePacketResult | null {
  if (depth > 8) return { ok: false, reason: 'non_object_payload' };
  for (const [k, v] of Object.entries(rec)) {
    if (NUMERIC_COORD_KEYS.has(k) && typeof v === 'number' && !Number.isFinite(v)) {
      return { ok: false, reason: 'non_finite_numeric', field: k };
    }
    if (IDENTIFIER_KEYS.has(k) && typeof v === 'string' && v.length > NET_MAX_IDENTIFIER_LEN) {
      return { ok: false, reason: 'identifier_too_long', field: k };
    }
    if (k === 'pingKind' && v !== undefined && (typeof v !== 'string' || !ALLOWED_PING_KINDS.has(v))) {
      return { ok: false, reason: 'invalid_enum', field: k };
    }
    if (k === 'forgeOp' && v !== undefined && (typeof v !== 'string' || !ALLOWED_FORGE_OPS.has(v))) {
      return { ok: false, reason: 'invalid_enum', field: k };
    }
    if (k === 'voteAction' && v !== undefined && (typeof v !== 'string' || !ALLOWED_VOTE_ACTIONS.has(v))) {
      return { ok: false, reason: 'invalid_enum', field: k };
    }
    if (k === 'mutatorId' && v !== undefined && (typeof v !== 'string' || !ALLOWED_CRUCIBLE_MUTATOR_IDS.has(v))) {
      return { ok: false, reason: 'invalid_enum', field: k };
    }
    if (k === 'mutators' && v !== undefined) {
      if (!Array.isArray(v)) return { ok: false, reason: 'invalid_enum', field: k };
      for (let i = 0; i < v.length; i++) {
        if (typeof v[i] !== 'string' || !ALLOWED_CRUCIBLE_MUTATOR_IDS.has(v[i] as string)) {
          return { ok: false, reason: 'invalid_enum', field: k };
        }
      }
    }
    if (isPlainRecord(v)) {
      const nested = validateRecordRecursive(v, depth + 1);
      if (nested) return nested;
    } else if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        if (isPlainRecord(v[i])) {
          const nested = validateRecordRecursive(v[i] as Record<string, unknown>, depth + 1);
          if (nested) return nested;
        }
      }
    }
  }
  return null;
}

/** Validates payload byte size (<= 8 KB), finite coordinates/angles, identifier caps (<= 64), and enum allowlists. */
export function sanitizeNetPacket(rawOrPayload: string | Record<string, unknown>): SanitizePacketResult {
  let payload: Record<string, unknown>;
  if (typeof rawOrPayload === 'string') {
    if (byteLengthOf(rawOrPayload) > NET_MAX_PACKET_BYTES) {
      return { ok: false, reason: 'payload_too_large' };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawOrPayload);
    } catch {
      return { ok: false, reason: 'invalid_json' };
    }
    if (!isPlainRecord(parsed)) {
      return { ok: false, reason: 'non_object_payload' };
    }
    payload = parsed;
  } else {
    if (!isPlainRecord(rawOrPayload)) {
      return { ok: false, reason: 'non_object_payload' };
    }
    try {
      const serialized = JSON.stringify(rawOrPayload);
      if (byteLengthOf(serialized) > NET_MAX_PACKET_BYTES) {
        return { ok: false, reason: 'payload_too_large' };
      }
    } catch {
      return { ok: false, reason: 'invalid_json' };
    }
    payload = rawOrPayload;
  }

  const err = validateRecordRecursive(payload);
  if (err) return err;
  return { ok: true, payload };
}

export type AuthoritativeActionKind =
  | 'sector_gate_transition'
  | 'crucible_mutator_change'
  | 'corrupted_sector_purify'
  | 'revive_complete'
  | 'world_save_award';

export type HostAuthorityResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: 'host_authority_required'; readonly action: AuthoritativeActionKind };

/** Pure authority gate ensuring only host/server/solo applies authoritative world mutations & awards. */
export function validateHostAuthority(
  netRole: 'solo' | 'host' | 'client',
  action: AuthoritativeActionKind,
  isServerAuthoritative = false,
): HostAuthorityResult {
  if (isServerAuthoritative || netRole === 'solo' || netRole === 'host') {
    return { allowed: true };
  }
  return { allowed: false, reason: 'host_authority_required', action };
}

export interface PeerBuildSnapshot {
  readonly hp: number;
  readonly maxHp: number;
  readonly mana: number;
  readonly maxMana: number;
  readonly activeWeapon: WeaponId;
  readonly unlockedWeapons: WeaponId[];
  readonly weaponLevels: Record<string, number>;
  readonly relics: Record<string, number>;
}

export interface PeerReconnectHoldSnapshot {
  readonly slot: number;
  readonly disconnectedAtMs: number;
  readonly expiresAtMs: number;
  readonly downed: boolean;
  readonly reviveProgress: number;
  readonly revivesUsedThisEncounter: number;
  readonly bleedoutRemainingSec: number;
  readonly bledOut: boolean;
  readonly carriedShards: number;
  readonly buildSnapshot: PeerBuildSnapshot;
}

/** 15 s reconnect grace window manager preserving downed/revive state, carried shards & build snapshot. */
export class ReconnectGraceManager {
  private readonly holds = new Map<number, PeerReconnectHoldSnapshot>();

  constructor(private readonly graceWindowMs: number = RECONNECT_GRACE_WINDOW_MS) {}

  public holdDisconnectedPeer(
    slot: number,
    snapshot: Omit<PeerReconnectHoldSnapshot, 'slot' | 'disconnectedAtMs' | 'expiresAtMs'>,
    nowMs: number = Date.now(),
  ): PeerReconnectHoldSnapshot {
    const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
    const held: PeerReconnectHoldSnapshot = {
      ...snapshot,
      slot,
      disconnectedAtMs: safeNow,
      expiresAtMs: safeNow + this.graceWindowMs,
      buildSnapshot: {
        ...snapshot.buildSnapshot,
        unlockedWeapons: [...snapshot.buildSnapshot.unlockedWeapons],
        weaponLevels: { ...snapshot.buildSnapshot.weaponLevels },
        relics: { ...snapshot.buildSnapshot.relics },
      },
    };
    this.holds.set(slot, held);
    return held;
  }

  public claimReconnect(slot: number, nowMs: number = Date.now()): PeerReconnectHoldSnapshot | null {
    const held = this.holds.get(slot);
    if (!held) return null;
    this.holds.delete(slot);
    const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
    if (safeNow > held.expiresAtMs) return null;
    return held;
  }

  public pruneExpired(nowMs: number = Date.now()): number[] {
    const safeNow = Number.isFinite(nowMs) ? nowMs : 0;
    const expired: number[] = [];
    for (const [slot, held] of this.holds.entries()) {
      if (safeNow > held.expiresAtMs) {
        this.holds.delete(slot);
        expired.push(slot);
      }
    }
    return expired;
  }

  public peek(slot: number): PeerReconnectHoldSnapshot | null {
    return this.holds.get(slot) ?? null;
  }
}

export function capturePeerReconnectSnapshot(
  world: World,
  slot: number,
): Omit<PeerReconnectHoldSnapshot, 'slot' | 'disconnectedAtMs' | 'expiresAtMs'> | null {
  const p = world.getPlayerBySlot(slot);
  if (!p) return null;
  const rs = world.runtime.coopSynergy?.reviveBySlot[slot];
  return {
    downed: Boolean(p.downed),
    reviveProgress: p.reviveProgress,
    revivesUsedThisEncounter: rs?.revivesUsedThisEncounter ?? 0,
    bleedoutRemainingSec: rs?.bleedoutRemainingSec ?? 0,
    bledOut: Boolean(rs?.bledOut),
    carriedShards: Math.max(0, Math.floor(world.shards)),
    buildSnapshot: {
      hp: p.hp,
      maxHp: p.maxHp,
      mana: p.mana,
      maxMana: p.maxMana,
      activeWeapon: p.activeWeapon,
      unlockedWeapons: [...p.unlockedWeapons],
      weaponLevels: { ...p.weaponLevels },
      relics: { ...p.relics },
    },
  };
}

export function restorePeerReconnectSnapshot(
  world: World,
  slot: number,
  snapshot: PeerReconnectHoldSnapshot,
): boolean {
  const p = world.getPlayerBySlot(slot);
  if (!p) return false;
  p.downed = snapshot.downed;
  p.reviveProgress = snapshot.reviveProgress;
  p.hp = Math.max(0, Math.min(snapshot.buildSnapshot.maxHp, snapshot.buildSnapshot.hp));
  p.maxHp = Math.max(1, snapshot.buildSnapshot.maxHp);
  p.mana = Math.max(0, Math.min(snapshot.buildSnapshot.maxMana, snapshot.buildSnapshot.mana));
  p.maxMana = Math.max(1, snapshot.buildSnapshot.maxMana);
  p.activeWeapon = snapshot.buildSnapshot.activeWeapon;
  p.unlockedWeapons = [...snapshot.buildSnapshot.unlockedWeapons];
  p.weaponLevels = { ...p.weaponLevels, ...snapshot.buildSnapshot.weaponLevels };
  p.relics = { ...snapshot.buildSnapshot.relics };
  if (world.runtime.coopSynergy) {
    world.runtime.coopSynergy.reviveBySlot[slot] = {
      revivesUsedThisEncounter: snapshot.revivesUsedThisEncounter,
      bleedoutRemainingSec: snapshot.bleedoutRemainingSec,
      bledOut: snapshot.bledOut,
    };
  }
  if (world.shards < snapshot.carriedShards) {
    world.shards = snapshot.carriedShards;
  }
  return true;
}
