/**
 * Pure headless HUD logic for the Forged Crucible commercial HUD:
 * - `computeHudChromeOpacity(inCombat, bossActive)` -> 0.35 for non-essential chrome in combat/boss, 1.0 otherwise
 * - `resolveBossPhaseNotches(...)` -> reads exact phase thresholds from each boss's own data (never hardcoded)
 * Zero DOM, zero Math.random.
 */
import { ARENA_BOSS_CATALOG, ARENA_BOSS_MAP, type ArenaBossId } from '../data/arenaBosses';
import { BOSS_MAP, getBossConfig, type BossArchetypeId } from '../data/bosses';

export const HUD_CHROME_COMBAT_OPACITY = 0.35 as const;
export const HUD_CHROME_SAFE_OPACITY = 1.0 as const;

/**
 * Dynamic combat chrome dimming:
 * Non-essential HUD chrome dims to 0.35 during active combat or boss fights,
 * and returns to 1.0 in Hub, Waypoints, sanctuaries, or cleared/safe rooms.
 */
export function computeHudChromeOpacity(inCombat: boolean, bossActive: boolean): number {
  return inCombat || bossActive ? HUD_CHROME_COMBAT_OPACITY : HUD_CHROME_SAFE_OPACITY;
}

export interface BossPhaseLookupInput {
  archetype?: BossArchetypeId;
  arenaBossId?: ArenaBossId | null;
  name?: string;
  biomeIndex?: number;
}

/**
 * Resolves the exact HP-ratio phase notches from a boss's own definition
 * (`ARENA_BOSS_MAP` for Arena Bosses, `BOSS_MAP` for Biome/Extra Bosses).
 */
export function resolveBossPhaseNotches(input: BossPhaseLookupInput | BossArchetypeId | ArenaBossId | null | undefined): readonly number[] {
  if (!input) return [];
  if (typeof input === 'string') {
    if (input in ARENA_BOSS_MAP) return ARENA_BOSS_MAP[input as ArenaBossId].phaseThresholds;
    if (input in BOSS_MAP) return BOSS_MAP[input as BossArchetypeId].phaseThresholds;
    return [];
  }
  if (input.arenaBossId && input.arenaBossId in ARENA_BOSS_MAP) {
    return ARENA_BOSS_MAP[input.arenaBossId].phaseThresholds;
  }
  if (input.name) {
    const arenaMatch = ARENA_BOSS_CATALOG.find((b) => b.name === input.name);
    if (arenaMatch) return arenaMatch.phaseThresholds;
  }
  if (input.archetype && input.archetype in BOSS_MAP) {
    return BOSS_MAP[input.archetype].phaseThresholds;
  }
  return getBossConfig(input.archetype, input.biomeIndex ?? 0).phaseThresholds;
}
