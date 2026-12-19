/**
 * 6 Live Gameplay-Wired Achievements persisted in `WorldSaveV2.unlockedAchievements[]`
 * and forwarded to `window.steamBridge.unlockAchievement` when running on Electron/Steam.
 * Zero new dependencies, fully deterministic.
 */
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import { getCachedWorldSaveV2, updateCachedWorldSaveV2 } from '../save/worldSaveStore';
import {
  CRUCIBLE_REGION_1_ID,
  VOLTAIC_SANCTUM_2_ID,
  type WorldSaveV2,
} from '../save/worldSaveTypes';
import { forwardSteamAchievement, type PlatformGlobalLike } from './platformBridge';

export type AchievementId =
  | 'ACH_CONQUER_R1'
  | 'ACH_CONQUER_R2'
  | 'ACH_FIRST_CATALYST'
  | 'ACH_PURIFY_5_SECTORS'
  | 'ACH_CRUCIBLE_LV6'
  | 'ACH_CLUTCH_PARRY_REVIVE';

export interface AchievementDef {
  readonly id: AchievementId;
  readonly title: string;
  readonly description: string;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDef[] = [
  { id: 'ACH_CONQUER_R1', title: 'Señor del Crisol', description: 'Conquista Las Tierras del Crisol (Región I).' },
  { id: 'ACH_CONQUER_R2', title: 'Soberano Voltaico', description: 'Conquista El Sagrario Voltaico (Región II).' },
  { id: 'ACH_FIRST_CATALYST', title: 'Chispa Catalítica', description: 'Activa tu primer Catalizador de sinergia cruzada.' },
  { id: 'ACH_PURIFY_5_SECTORS', title: 'Purificador de la Grieta', description: 'Purifica 5 Sectores Corruptos.' },
  { id: 'ACH_CRUCIBLE_LV6', title: 'Crisol Absoluto', description: 'Completa o purifica un desafío en Crisol Nivel 6.' },
  { id: 'ACH_CLUTCH_PARRY_REVIVE', title: 'Rescate al Límite', description: 'Revive a un aliado caído con un Parry o Interrupción T3.' },
] as const;

export const ALL_ACHIEVEMENT_IDS: readonly AchievementId[] = ACHIEVEMENT_CATALOG.map((a) => a.id);

const ACHIEVEMENT_SET: ReadonlySet<string> = new Set(ALL_ACHIEVEMENT_IDS);

export function isAchievementId(value: string): value is AchievementId {
  return ACHIEVEMENT_SET.has(value);
}

/** Computes all save-derived achievement IDs currently satisfied by `WorldSaveV2`. */
export function evaluateWorldSaveAchievements(save: WorldSaveV2): AchievementId[] {
  const out: AchievementId[] = [];
  if (save.conqueredRegions.includes(CRUCIBLE_REGION_1_ID)) out.push('ACH_CONQUER_R1');
  if (save.conqueredRegions.includes(VOLTAIC_SANCTUM_2_ID)) out.push('ACH_CONQUER_R2');
  if ((save.purifiedSectorsCount ?? 0) >= 5) out.push('ACH_PURIFY_5_SECTORS');
  if ((save.maxCrucibleLevel ?? 0) >= 6) out.push('ACH_CRUCIBLE_LV6');
  return out;
}

/**
 * Purely merges any newly satisfied save-derived achievements into `save.unlockedAchievements[]`
 * and forwards each new unlock to Steam when available.
 */
export function syncSaveDerivedAchievements(
  save: WorldSaveV2,
  scope?: PlatformGlobalLike,
): { save: WorldSaveV2; newlyUnlocked: AchievementId[] } {
  const existing = new Set<string>(save.unlockedAchievements ?? []);
  const satisfied = evaluateWorldSaveAchievements(save);
  const newlyUnlocked: AchievementId[] = [];
  for (let i = 0; i < satisfied.length; i++) {
    const id = satisfied[i];
    if (!existing.has(id)) {
      existing.add(id);
      newlyUnlocked.push(id);
      forwardSteamAchievement(id, scope);
    }
  }
  if (newlyUnlocked.length === 0) return { save, newlyUnlocked };
  return {
    save: { ...save, unlockedAchievements: [...existing] },
    newlyUnlocked,
  };
}

/** Unlocks a gameplay achievement, persists it into `WorldSaveV2.unlockedAchievements[]`, and forwards to Steam. */
export function unlockGameplayAchievement(
  id: AchievementId,
  storage?: RunSaveStorageLike | null,
  scope?: PlatformGlobalLike,
): { unlockedNow: boolean; save: WorldSaveV2 } {
  const current = getCachedWorldSaveV2(storage);
  const existing = current.unlockedAchievements ?? [];
  if (existing.includes(id)) return { unlockedNow: false, save: current };
  const next: WorldSaveV2 = {
    ...current,
    savedAt: Date.now(),
    unlockedAchievements: [...existing, id],
  };
  const saved = updateCachedWorldSaveV2(next, storage);
  forwardSteamAchievement(id, scope);
  return { unlockedNow: true, save: saved };
}
