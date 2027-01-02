/**
 * Non-Blocking Diegetic First-5-Minutes Onboarding System:
 * - Zero blocking popups or tutorial walls; at most 1 concise diegetic cue (<= 5 words + live input glyph).
 * - Persisted per local player in `WorldSaveV2.onboardingDone[]` (optional/backward-compatible),
 *   resettable in Options, never blocking co-op peers.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { isDinnerLaid } from './endings/endingRunner';
import type { DiegeticCueId, HudOnboardingCueSnapshot } from '../core/hud/hudWorldTypes';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getCachedWorldSaveV2, updateCachedWorldSaveV2 } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import { REGION_CELL, TERRAIN_SURFACE_CODE } from '../core/worldRegion/worldRegionTypes';
import { TELEGRAPH_TIERS } from '../data/telegraphRules';
import { getActiveSectorLookup, getEffectiveCollisionCell } from './worldRegionCollision';
import { isSectorSecretOpened } from './worldRegionSecrets';

export type InputGlyphMode = 'pc' | 'gamepad' | 'touch';
export type InputGlyphToken = 'PARRY' | 'DASH' | 'HEAVY' | 'TERRAIN' | 'M' | 'Q' | 'C' | 'V' | 'E' | 'F' | 'TAB';

export interface DiegeticOnboardingCueDef {
  readonly id: DiegeticCueId;
  readonly text: string;
  readonly glyphToken: 'PARRY' | 'DASH' | 'HEAVY' | 'TERRAIN' | 'M';
  readonly accent: 'gold' | 'crimson' | 'cyan' | 'violet';
  readonly icon: string;
}

export interface DiegeticOnboardingRuntime {
  activeCueId: DiegeticCueId | null;
  activeCueTimer: number;
  heatReachedHigh: boolean;
  mapWaypointPrompted: boolean;
}

export const T3_INTERRUPT_MP_REWARD: number = TELEGRAPH_TIERS.T3.interruptManaRefund;
export const ONBOARDING_HEAT_THRESHOLD = 0.7 as const;
const HEAT_SAFE_COOL_THRESHOLD = 0.35 as const;
const CUE_MIN_DISPLAY_SEC = 4.5 as const;

export const DIEGETIC_ONBOARDING_CUES: readonly DiegeticOnboardingCueDef[] = [
  {
    id: 'first_parry',
    text: '[PARRY] en el destello',
    glyphToken: 'PARRY',
    accent: 'gold',
    icon: '◈',
  },
  {
    id: 'first_heat',
    text: 'Calor alto · [DASH] o suelta',
    glyphToken: 'DASH',
    accent: 'crimson',
    icon: '▲',
  },
  {
    id: 'first_t3_interrupt',
    text: `Corta anillo → +${T3_INTERRUPT_MP_REWARD} MP`,
    glyphToken: 'HEAVY',
    accent: 'cyan',
    icon: '◎',
  },
  {
    id: 'first_terrain_play',
    text: 'Usa fosos, agua y grietas',
    glyphToken: 'TERRAIN',
    accent: 'violet',
    icon: '⬡',
  },
  {
    id: 'first_map_waypoint',
    text: '[M] Mapa y Viaje Rápido',
    glyphToken: 'M',
    accent: 'gold',
    icon: '✦',
  },
] as const;

export const DIEGETIC_ONBOARDING_CUE_MAP: Readonly<Record<DiegeticCueId, DiegeticOnboardingCueDef>> =
  Object.fromEntries(DIEGETIC_ONBOARDING_CUES.map((c) => [c.id, c])) as Readonly<
    Record<DiegeticCueId, DiegeticOnboardingCueDef>
  >;

export const ALL_DIEGETIC_CUE_IDS: readonly DiegeticCueId[] = DIEGETIC_ONBOARDING_CUES.map((c) => c.id);

export function isDiegeticCueId(v: string): v is DiegeticCueId {
  return v in DIEGETIC_ONBOARDING_CUE_MAP;
}

export function resolveInputGlyph(token: InputGlyphToken, mode: InputGlyphMode): string {
  if (mode === 'gamepad') {
    if (token === 'PARRY') return 'RB';
    if (token === 'DASH') return 'LB';
    if (token === 'HEAVY') return 'RB';
    if (token === 'M') return 'D-UP';
    if (token === 'Q') return 'LT';
    if (token === 'C') return 'B';
    if (token === 'V') return 'VIEW';
    if (token === 'E') return 'A';
    if (token === 'F') return 'RB';
    if (token === 'TAB') return 'D-RIGHT';
    return '⬡';
  }
  if (mode === 'touch') {
    if (token === 'PARRY') return 'PARRY';
    if (token === 'DASH') return 'DASH';
    if (token === 'HEAVY') return 'GOLPE';
    if (token === 'M') return 'MAPA';
    if (token === 'Q') return 'HAB';
    if (token === 'C') return 'PULSO';
    if (token === 'V') return 'PING';
    if (token === 'E' || token === 'F') return token;
    return '⬡';
  }
  if (token === 'PARRY') return 'RMB/E';
  if (token === 'DASH') return 'SHIFT';
  if (token === 'HEAVY') return 'RMB';
  if (token === 'M') return 'M';
  if (token === 'Q') return 'Q';
  if (token === 'C') return 'C';
  if (token === 'V') return 'V';
  if (token === 'E' || token === 'F') return token;
  if (token === 'TAB') return 'Tab';
  return '⬡';
}

export function formatCueTextForInput(def: DiegeticOnboardingCueDef, mode: InputGlyphMode): string {
  return def.text
    .replace('[PARRY]', `[${resolveInputGlyph('PARRY', mode)}]`)
    .replace('[DASH]', `[${resolveInputGlyph('DASH', mode)}]`)
    .replace('[M]', `[${resolveInputGlyph('M', mode)}]`);
}

export function createDefaultOnboardingRuntime(): DiegeticOnboardingRuntime {
  return {
    activeCueId: null,
    activeCueTimer: 0,
    heatReachedHigh: false,
    mapWaypointPrompted: false,
  };
}

export function ensureOnboardingRuntime(world: World): DiegeticOnboardingRuntime {
  if (!world.runtime.onboarding) world.runtime.onboarding = createDefaultOnboardingRuntime();
  return world.runtime.onboarding;
}

export function getCompletedOnboardingCues(storage?: RunSaveStorageLike | null): DiegeticCueId[] {
  const save = getCachedWorldSaveV2(storage);
  return (save.onboardingDone ?? []).filter(isDiegeticCueId);
}

export function completeOnboardingCue(
  world: World | null | undefined,
  cueId: DiegeticCueId,
  storage?: RunSaveStorageLike | null,
): DiegeticCueId[] {
  const save = getCachedWorldSaveV2(storage);
  const existing = (save.onboardingDone ?? []).filter(isDiegeticCueId);
  if (!existing.includes(cueId)) {
    const next = [...existing, cueId];
    updateCachedWorldSaveV2({ ...save, savedAt: Date.now(), onboardingDone: next }, storage);
    if (world) {
      const rt = ensureOnboardingRuntime(world);
      if (rt.activeCueId === cueId) {
        rt.activeCueId = null;
        rt.activeCueTimer = 0;
      }
    }
    return next;
  }
  if (world) {
    const rt = ensureOnboardingRuntime(world);
    if (rt.activeCueId === cueId) {
      rt.activeCueId = null;
      rt.activeCueTimer = 0;
    }
  }
  return existing;
}

export function triggerOnboardingCue(
  world: World,
  cueId: DiegeticCueId,
  storage?: RunSaveStorageLike | null,
): HudOnboardingCueSnapshot | null {
  const done = getCompletedOnboardingCues(storage);
  if (done.includes(cueId)) return null;
  const rt = ensureOnboardingRuntime(world);
  if (cueId === 'first_map_waypoint') rt.mapWaypointPrompted = true;
  if (cueId === 'first_heat') rt.heatReachedHigh = true;
  rt.activeCueId = cueId;
  rt.activeCueTimer = CUE_MIN_DISPLAY_SEC;
  return buildCueSnapshot(cueId);
}

export function resetOnboardingProgress(
  world?: World | null,
  storage?: RunSaveStorageLike | null,
): void {
  const save = getCachedWorldSaveV2(storage);
  updateCachedWorldSaveV2({ ...save, savedAt: Date.now(), onboardingDone: [] }, storage);
  if (world) {
    world.runtime.onboarding = createDefaultOnboardingRuntime();
  }
}

function buildCueSnapshot(cueId: DiegeticCueId): HudOnboardingCueSnapshot {
  const def = DIEGETIC_ONBOARDING_CUE_MAP[cueId];
  return {
    id: def.id,
    text: def.text,
    glyphToken: def.glyphToken,
    accent: def.accent,
    icon: def.icon,
  };
}

function isNearInteractiveTerrain(world: World, px: number, py: number): boolean {
  if (world.room.secretWall && !world.room.secretWall.opened) {
    const sw = world.room.secretWall;
    if (Math.hypot(px - (sw.x + sw.w * 0.5), py - (sw.y + sw.h * 0.5)) <= 220) return true;
  }
  const active = getActiveSectorLookup(world);
  if (!active) return false;
  const { sector, state } = active;
  const ts = sector.tileSize;
  const pc = Math.floor(px / ts);
  const pr = Math.floor(py / ts);
  let nearWater = false;
  for (let r = Math.max(0, pr - 2); r <= Math.min(sector.rows - 1, pr + 2); r++) {
    for (let c = Math.max(0, pc - 2); c <= Math.min(sector.cols - 1, pc + 2); c++) {
      const idx = r * sector.cols + c;
      const cell = getEffectiveCollisionCell(sector, state, c, r);
      if (cell === REGION_CELL.PIT) return true;
      if (cell === REGION_CELL.SECRET_WALL && !isSectorSecretOpened(sector, state, idx)) return true;
      if (sector.terrainSurfaceGrid[idx] === TERRAIN_SURFACE_CODE.shallow_water) nearWater = true;
    }
  }
  if (nearWater) {
    for (let i = 0; i < world.statusZones.length; i++) {
      if (world.statusZones[i].kind === 'fire' && world.statusZones[i].life > 0) return true;
    }
  }
  return false;
}

function hasVisibleT3Channel(world: World): boolean {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    if ((e.verbState?.channelTimer ?? 0) > 0) return true;
    if (e.attackState === 'windup' && (e.telegraphTier === 'T3' || e.archetype === 'rift_siphon')) return true;
  }
  return false;
}

function hasNearbyParryableTelegraph(world: World, px: number, py: number): boolean {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.telegraphTier === 'T3' || e.archetype === 'rift_siphon') continue;
    if (e.attackState === 'windup' && e.attackTimer > 0 && Math.hypot(e.x - px, e.y - py) <= 420) return true;
  }
  for (let i = 0; i < world.mortarTelegraphs.length; i++) {
    const m = world.mortarTelegraphs[i];
    if (m.timer > 0 && Math.hypot(m.x - px, m.y - py) <= 280) return true;
  }
  return false;
}

/** Evaluates triggers & auto-completions for local player without ever blocking co-op peers. */
export function evaluateDiegeticOnboarding(
  world: World,
  dt: number,
  storage?: RunSaveStorageLike | null,
): HudOnboardingCueSnapshot | null {
  const local = world.getLocalPlayer();
  if (!local || local.hp <= 0 || isDinnerLaid(world)) return null;
  const rt = ensureOnboardingRuntime(world);
  const save = getCachedWorldSaveV2(storage);
  let done = (save.onboardingDone ?? []).filter(isDiegeticCueId);

  const heat = Math.max(local.triggerHeat ?? 0, local.beamHeat ?? 0);
  if (heat >= ONBOARDING_HEAT_THRESHOLD) rt.heatReachedHigh = true;
  if (rt.heatReachedHigh && !done.includes('first_heat') && heat <= HEAT_SAFE_COOL_THRESHOLD) {
    done = completeOnboardingCue(world, 'first_heat', storage);
  }

  if (rt.activeCueId && done.includes(rt.activeCueId)) {
    rt.activeCueId = null;
    rt.activeCueTimer = 0;
  }

  let candidate: DiegeticCueId | null = null;
  if (!done.includes('first_t3_interrupt') && hasVisibleT3Channel(world)) {
    candidate = 'first_t3_interrupt';
  } else if (!done.includes('first_parry') && hasNearbyParryableTelegraph(world, local.x, local.y)) {
    candidate = 'first_parry';
  } else if (!done.includes('first_heat') && heat >= ONBOARDING_HEAT_THRESHOLD) {
    candidate = 'first_heat';
  } else if (!done.includes('first_terrain_play') && isNearInteractiveTerrain(world, local.x, local.y)) {
    candidate = 'first_terrain_play';
  } else if (
    !done.includes('first_map_waypoint') &&
    (rt.mapWaypointPrompted ||
      (world.runtime.worldRegion &&
        world.runtime.worldRegion.activeSectorId !== 'outpost_gate' &&
        world.runtime.worldRegion.activeSectorId !== 'sector_a'))
  ) {
    candidate = 'first_map_waypoint';
  }

  if (candidate) {
    rt.activeCueId = candidate;
    rt.activeCueTimer = CUE_MIN_DISPLAY_SEC;
  } else if (rt.activeCueId) {
    rt.activeCueTimer = Math.max(0, rt.activeCueTimer - Math.max(0, dt));
    if (rt.activeCueTimer <= 0) rt.activeCueId = null;
  }

  return rt.activeCueId ? buildCueSnapshot(rt.activeCueId) : null;
}

export function getActiveOnboardingCueSnapshot(
  world: World,
  storage?: RunSaveStorageLike | null,
): HudOnboardingCueSnapshot | null {
  const rt = world.runtime.onboarding;
  if (!rt?.activeCueId || isDinnerLaid(world)) return null;
  const done = getCompletedOnboardingCues(storage);
  if (done.includes(rt.activeCueId)) return null;
  return buildCueSnapshot(rt.activeCueId);
}
