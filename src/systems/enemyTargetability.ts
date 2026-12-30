/**
 * Shared passive/autonomous targeting predicates for enemies that should be left to
 * intentional direct player action: surrendered Orilleros, dark-room stalkers hidden
 * outside the hero's light, waiting bright-room duelists, and Comensales nobody has hurt.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { EnemyEntity } from '../core/types';
import { isWaitingDuelist } from '../data/duelRoom';
import { isHiddenInDark } from '../data/stalkRoom';
import { isCalmComensal } from './enemyAI/oddArchetypesAI';
import { isEnemySurrendered } from './mareaMorale';

/**
 * True when autonomous player systems (pets, squad allies, Reyes, turrets, homing,
 * chain lightning) may acquire this enemy as a target.
 */
export function isEnemyAutoTargetable(e: EnemyEntity): boolean {
  return !e.dying && !isEnemySurrendered(e) && !isCalmComensal(e) && !isHiddenInDark(e) && !isWaitingDuelist(e);
}

/**
 * True when passive or persistent player damage sources (orbitals, skill discs/clouds,
 * player fire/status zones, ally blasts) may hurt this enemy without direct player intent.
 */
export function isEnemyPassiveDamageTarget(e: EnemyEntity): boolean {
  return !e.dying && !isEnemySurrendered(e) && !isCalmComensal(e) && !isHiddenInDark(e) && !isWaitingDuelist(e);
}
