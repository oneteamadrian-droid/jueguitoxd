/**
 * Living Marea del Retorno ranks (`docs/design/HISTORIA.md`, "El enemigo vivo: la Marea del Retorno"):
 * - Orilleros: rank-and-file soldiers who hesitate when unison breaks and surrender when isolated or wounded.
 * - Acompasadores: sergeants who anchor squad breathing unison and pull surviving Orilleros back at >=50% losses.
 * - Anudados: veterans wearing pale salt-cloth knots who never break morale and call an ancestor's name on charge.
 * - Mudos: assault troops who hold their breath for 0.35s before lunging and punish nearby surrendering Orilleros.
 *
 * Pure data & deterministic selection rules (zero runtime dependencies outside `src/data/`).
 */
import type { EnemyArchetype, EnemyEntity } from '../core/types';
import { isHumanoidArchetype } from './levantados';
import { isResonanteArchetype } from './resonanteEntities';

export type MareaRank = 'orillero' | 'acompasador' | 'anudado' | 'mudo';

export const MAREA_RANKS: readonly MareaRank[] = ['orillero', 'acompasador', 'anudado', 'mudo'] as const;

export type MareaMoralePhase = 'steady' | 'hesitating' | 'surrendered';

export interface MareaMoraleState {
  phase: MareaMoralePhase;
  hesitationTimer: number;
  /** Remaining seconds of Mudo's pre-lunge silent breath telegraph (0.35s). */
  mudoSilenceTimer?: number;
  /** Target enemy id while a Mudo is actively punishing a surrendered Orillero. */
  punishTargetId?: number;
}

export interface MareaMoraleRunState {
  roomNumber: number;
  initialLivingCount: number;
  unisonActive: boolean;
  hadAcompasador: boolean;
  surrenderCheckAccum: number;
  anudadoCalloutCooldown: number;
  calloutIndex: number;
  defensiveOrderActive: boolean;
}

export const MAREA_MORALE_RULES = {
  minSquadSizeForRanks: 2,
  anudadoMinRoom: 3,
  mudoMinRoom: 4,
  defensiveLossFraction: 0.5,
  hesitationSec: 0.6,
  surrenderCheckIntervalSec: 0.5,
  surrenderHpFraction: 0.35,
  surrenderMaxActiveHostiles: 2,
  anudadoCalloutCooldownSec: 8.0,
  mudoSilenceSec: 0.35,
  mudoPunishRangePx: 220,
  mudoPunishStrikeRangePx: 118,
  mudoPunishLungeSec: 0.22,
  mudoPunishRecoverySec: 0.42,
  mudoPunishCooldownSec: 0.9,
} as const;

/** Verbatim ancestor callouts emitted by Anudados on charge when screen text is free. */
export const ANUDADO_CALLOUTS: readonly string[] = [
  '¡Por Naru!',
  '¡Por Sela!',
  '¡Por Keth!',
  '¡Por Tava!',
] as const;

/** Preferred mid/support/ranged soldiers for Acompasadores. */
const ACOMPASADOR_PREFERRED: ReadonlySet<EnemyArchetype> = new Set<EnemyArchetype>([
  'censor',
  'rift_siphon',
  'sniper',
  'cinder_mortar',
  'rift_weaver',
  'feinter',
]);

/** Preferred shield/melee veterans for Anudados. */
const ANUDADO_PREFERRED: ReadonlySet<EnemyArchetype> = new Set<EnemyArchetype>([
  'aegis_lancer',
  'aegis_warden',
  'lancer',
  'feinter',
]);

/** Preferred fast/assault strikers for Mudos. */
const MUDO_PREFERRED: ReadonlySet<EnemyArchetype> = new Set<EnemyArchetype>([
  'phase_stalker',
  'harrier',
  'lancer',
  'zigzag',
  'blinker',
  'feinter',
]);

export interface MareaRankRng {
  int(min: number, max: number): number;
}

/** True if a string is one of the four canonical Marea ranks. */
export function isValidMareaRank(value: unknown): value is MareaRank {
  return value === 'orillero' || value === 'acompasador' || value === 'anudado' || value === 'mudo';
}

/**
 * Only living humanoid `'marea'` soldiers receive ranks.
 * Excludes bosses, machines/non-humanoids, Resonantes, Fallen Echoes, Names, Levantados, and Truce actors.
 */
export function isEligibleForMareaRank(e: EnemyEntity): boolean {
  if (e.dying || e.isBoss || e.faction !== 'marea') return false;
  if (e.risenFromCorpseId !== undefined || e.risenAs !== undefined) return false;
  if (e.echoName !== undefined || e.fallenEchoAllyId !== undefined || e.truceHold !== undefined) return false;
  if (isResonanteArchetype(e.archetype)) return false;
  return isHumanoidArchetype(e.archetype);
}

function pickPreferredFromPool(
  pool: EnemyEntity[],
  preferred: ReadonlySet<EnemyArchetype>,
  rng: MareaRankRng,
): EnemyEntity | null {
  if (pool.length === 0) return null;
  const matches = pool.filter((e) => preferred.has(e.archetype));
  const candidates = matches.length > 0 ? matches : pool;
  const picked = candidates[rng.int(0, candidates.length - 1)] ?? candidates[0];
  const idx = pool.indexOf(picked);
  if (idx >= 0) pool.splice(idx, 1);
  return picked;
}

export interface AssignMareaRanksOptions {
  readonly roomNumber: number;
  readonly isEliteEncounter: boolean;
}

/**
 * Assigns Marea ranks deterministically to eligible living humanoid `'marea'` enemies in a combat room:
 * - Requires >= 2 eligible soldiers.
 * - Exactly 1 `acompasador`, 1 `anudado` on room >= 3, 1 `mudo` on room >= 4 or elite encounter,
 *   and `'orillero'` to all remaining eligible soldiers.
 */
export function assignMareaRanksDeterministic(
  enemies: readonly EnemyEntity[],
  rng: MareaRankRng,
  options: AssignMareaRanksOptions,
): number {
  const pool = enemies.filter(isEligibleForMareaRank).sort((a, b) => a.id - b.id);
  if (pool.length < MAREA_MORALE_RULES.minSquadSizeForRanks) return 0;

  let assigned = 0;
  const setRank = (enemy: EnemyEntity | null, rank: MareaRank): void => {
    if (!enemy) return;
    enemy.mareaRank = rank;
    enemy.mareaMorale = { phase: 'steady', hesitationTimer: 0 };
    assigned += 1;
  };

  setRank(pickPreferredFromPool(pool, ACOMPASADOR_PREFERRED, rng), 'acompasador');
  if (options.roomNumber >= MAREA_MORALE_RULES.anudadoMinRoom && pool.length > 0) {
    setRank(pickPreferredFromPool(pool, ANUDADO_PREFERRED, rng), 'anudado');
  }
  if ((options.roomNumber >= MAREA_MORALE_RULES.mudoMinRoom || options.isEliteEncounter) && pool.length > 0) {
    setRank(pickPreferredFromPool(pool, MUDO_PREFERRED, rng), 'mudo');
  }
  for (const soldier of pool) {
    setRank(soldier, 'orillero');
  }
  return assigned;
}
