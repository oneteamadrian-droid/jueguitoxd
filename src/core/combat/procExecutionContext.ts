/**
 * Unified Per-World Proc Execution Context (`world.runtime.procContext`):
 * - Replaces module-scoped re-entrancy globals (`inExpandedOnHitBurn`, `activeEquipmentProcDepth`,
 *   `activeRuneDoctrineDepth`) and split per-tick proc budgets (`relicProcsThisTick` vs
 *   `equipmentProcsThisTick`) with a single JSON-serializable, World-owned context.
 * - Enforces unified per-tick proc ceiling, deterministic re-entrancy depth ceiling,
 *   and namespaced per-player-slot internal cooldowns (ICDs).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { clampOffensiveRelicIcd, PROC_AND_CADENCE_CAPS } from './combatCaps';

export const PROC_CONTEXT_LIMITS = {
  /** Unified per-tick proc budget across relics, equipment triggers, runes, and doctrines. */
  maxProcsPerTick: PROC_AND_CADENCE_CAPS.maxRelicProcsPerTick,
  /** Maximum re-entrancy nesting depth (0 = direct action, 1 = inside a proc). */
  maxReentrancyDepth: 1,
} as const;

export interface ProcExecutionContext {
  /** Total procs consumed during the current 60 Hz simulation tick across all proc sources. */
  procsThisTick: number;
  /** Maximum procs allowed per simulation tick. */
  maxProcsPerTick: number;
  /** Active re-entrancy nesting depth (0 = top-level combat action, >= 1 = inside proc). */
  depth: number;
  /** Maximum re-entrancy nesting depth allowed before blocking further nested procs. */
  maxDepth: number;
  /** Per-player-slot internal cooldown timers (seconds remaining), keyed by namespaced proc key. */
  icdsBySlot: Record<number, Record<string, number>>;
}

export function createProcExecutionContext(
  maxProcsPerTick: number = PROC_CONTEXT_LIMITS.maxProcsPerTick,
  maxDepth: number = PROC_CONTEXT_LIMITS.maxReentrancyDepth,
): ProcExecutionContext {
  return {
    procsThisTick: 0,
    maxProcsPerTick,
    depth: 0,
    maxDepth,
    icdsBySlot: {},
  };
}

/** Resets the per-tick proc budget and depth guard deterministically at the start of a simulation tick. */
export function resetProcTickBudget(ctx: ProcExecutionContext): void {
  ctx.procsThisTick = 0;
  ctx.depth = 0;
}

/** Full reset for a fresh run/room initialization (clears budget, depth, and all slot ICDs). */
export function resetProcExecutionContext(ctx: ProcExecutionContext): void {
  ctx.procsThisTick = 0;
  ctx.depth = 0;
  ctx.icdsBySlot = {};
}

/** Clears all stored proc ICDs for a single player slot (e.g. loadout reset). */
export function clearSlotProcCooldowns(ctx: ProcExecutionContext, slot: number, prefix?: string): void {
  const bucket = ctx.icdsBySlot[slot];
  if (!bucket) return;
  if (!prefix) {
    delete ctx.icdsBySlot[slot];
    return;
  }
  const keys = Object.keys(bucket);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].startsWith(prefix)) {
      delete bucket[keys[i]];
    }
  }
}

/** Returns true if a proc is permitted to enter another nesting level. */
export function canEnterProcDepth(ctx: ProcExecutionContext): boolean {
  return ctx.depth < ctx.maxDepth;
}

/** Returns remaining ICD in seconds for a player slot and proc key (0 when ready). */
export function getProcCooldownRemaining(ctx: ProcExecutionContext, slot: number, key: string): number {
  return ctx.icdsBySlot[slot]?.[key] ?? 0;
}

/**
 * Pure pre-check for unified proc eligibility (re-entrancy depth, per-tick budget, and ICD)
 * without mutating state or consuming RNG.
 */
export function canConsumeUnifiedProc(ctx: ProcExecutionContext, slot: number, key: string): boolean {
  if (ctx.depth >= ctx.maxDepth) return false;
  if (ctx.procsThisTick >= ctx.maxProcsPerTick) return false;
  if (getProcCooldownRemaining(ctx, slot, key) > 0) return false;
  return true;
}

/**
 * Commits a proc consumption after any optional probability roll has succeeded.
 * Sets the slot ICD and increments the unified per-tick counter.
 */
export function commitUnifiedProc(
  ctx: ProcExecutionContext,
  slot: number,
  key: string,
  cooldownSec: number,
): number {
  const safeCd = Number.isFinite(cooldownSec) && cooldownSec > 0 ? cooldownSec : 0;
  ctx.procsThisTick += 1;
  if (safeCd > 0) {
    let bucket = ctx.icdsBySlot[slot];
    if (!bucket) {
      bucket = {};
      ctx.icdsBySlot[slot] = bucket;
    }
    bucket[key] = safeCd;
  }
  return safeCd;
}

/**
 * Atomically checks depth, unified per-tick budget, and ICD, then consumes 1 proc slot.
 */
export function tryConsumeUnifiedProc(
  ctx: ProcExecutionContext,
  slot: number,
  key: string,
  cooldownSec: number,
  enforceMinRelicIcd = false,
): boolean {
  if (!canConsumeUnifiedProc(ctx, slot, key)) return false;
  const effectiveCd = enforceMinRelicIcd ? clampOffensiveRelicIcd(cooldownSec) : cooldownSec;
  commitUnifiedProc(ctx, slot, key, effectiveCd);
  return true;
}

/**
 * Executes `fn` inside a re-entrancy depth guard scoped exclusively to this World's context.
 * Returns true if executed, false if blocked because `depth >= maxDepth`.
 */
export function runGuardedProc(ctx: ProcExecutionContext, fn: () => void): boolean {
  if (ctx.depth >= ctx.maxDepth) return false;
  ctx.depth += 1;
  try {
    fn();
  } finally {
    ctx.depth = Math.max(0, ctx.depth - 1);
  }
  return true;
}

/**
 * Advances proc ICD timers for a player slot by `dt` seconds.
 * Optional `prefix` restricts decay to a single subsystem namespace (e.g. `'relic:'`, `'gear:'`, `'rune:'`, `'doc:'`)
 * so independent system ticks never double-decay shared ICDs.
 */
export function tickProcCooldowns(
  ctx: ProcExecutionContext,
  slot: number,
  dt: number,
  prefix?: string,
): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const bucket = ctx.icdsBySlot[slot];
  if (!bucket) return;
  const keys = Object.keys(bucket);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (prefix && !key.startsWith(prefix)) continue;
    const next = bucket[key] - dt;
    if (next <= 0) {
      delete bucket[key];
    } else {
      bucket[key] = next;
    }
  }
}
