/** What comes off a body in a fight, alive or dead: which uniform it had, what killed it and the pieces it loses. */
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { WOUND } from '../../core/woundTypes';
import { BOSS_BODIES, placeBossPart, type BossBodyId } from '../../data/bossParts';
import { getWeaponImpact } from '../../data/weaponImpactTable';
import { remainsClothOf } from '../figures/remainsArt';
import {
  MAX_SEVERED_PIECES_HIGH, MAX_SEVERED_PIECES_LOW, stampBloodSpray, throwPiece,
  type CombatRemainsState, type KillingBlow,
} from './combatRemainsLayer';

/** How somebody died, from what is on screen: a blast that reaches the body, or the weapon in hand. */
export function killingBlowOn(world: World, x: number, y: number): KillingBlow {
  if (world.slashes.some((s) => !s.hostile && Math.hypot(s.x - x, s.y - y) <= s.radius + 24)) return 'blade';
  if (world.shockwaves.some((s) => Math.hypot(s.x - x, s.y - y) <= s.maxRadius)) return 'blast';
  const impact = getWeaponImpact(world.getLocalPlayer().activeWeapon);
  if (impact.family === 'melee') return 'blade';
  return impact.ammoKind === 'explosive' ? 'blast' : impact.ammoKind === 'heavy' ? 'heavy' : 'light';
}

/** Drops on the floor what somebody has just lost and is still alive to miss. */
export function throwLostPieces(state: CombatRemainsState, enemy: EnemyEntity, lost: number, boss: BossBodyId | null, lowQuality: boolean): void {
  const angle = Math.atan2(enemy.lastHitDirY ?? 0, enemy.lastHitDirX ?? 1);
  if (!boss) {
    const cloth = remainsClothOf(enemy.archetype, enemy.faction);
    if (lost & WOUND.arms) {
      throwPiece(state, 'rifle', cloth, enemy.x, enemy.y, angle, 1, lowQuality);
      throwPiece(state, 'arm', cloth, enemy.x, enemy.y, angle, 0.8, lowQuality);
    }
    if (lost & WOUND.legs) for (const kind of ['leg', 'boot'] as const) throwPiece(state, kind, cloth, enemy.x, enemy.y, angle, 0.7, lowQuality);
    if (lost & WOUND.head) throwPiece(state, 'helmet', cloth, enemy.x, enemy.y, angle, 1.2, lowQuality);
    stampBloodSpray(state, enemy.x, enemy.y, Math.cos(angle), Math.sin(angle), 4, enemy.radius * 2, lowQuality);
    return;
  }
  BOSS_BODIES[boss].parts.forEach((part, i) => {
    if (!(lost & (1 << i))) return;
    const at = placeBossPart(BOSS_BODIES[boss], part, enemy.radius, Math.cos(enemy.angle) < 0);
    const floorY = enemy.y + enemy.radius * 0.95;
    throwPiece(state, 'plate', 'foundry', enemy.x + at.x, floorY, angle, 0.7, lowQuality);
    const cap = lowQuality ? MAX_SEVERED_PIECES_LOW : MAX_SEVERED_PIECES_HIGH;
    const piece = state.pieces[(state.pieceCursor + cap - 1) % cap];
    Object.assign(piece, { boss, bossPart: i, z: Math.max(8, floorY - enemy.y - at.y), vz: 60, spin: piece.spin * 0.35 });
    for (let k = 0; k < 2; k++) throwPiece(state, 'plate', 'foundry', enemy.x + at.x, floorY, angle, 1.3, lowQuality);
  });
}
