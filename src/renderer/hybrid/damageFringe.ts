/** Colour split of a hit: a short pulse at the edges of the screen that leaves the middle of the fight clean. */
import { DAMAGE_FRINGE } from '../../data/combatReadability';

export class DamageFringe {
  private leftSec = 0;
  private lastFlash = 0;

  /** Strength of the split, 1 when the blow lands and 0 after `durationSec`. */
  public get strength(): number {
    return this.leftSec / DAMAGE_FRINGE.durationSec;
  }

  /** Follows the hit flash of the hero. A flash that is brighter than in the last frame is a new blow. */
  public step(hitFlash01: number, dtSec: number): number {
    const flash = Number.isFinite(hitFlash01) ? Math.max(0, Math.min(1, hitFlash01)) : 0;
    const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
    this.leftSec = flash > this.lastFlash ? DAMAGE_FRINGE.durationSec : Math.max(0, this.leftSec - dt);
    this.lastFlash = flash;
    return this.strength;
  }

  public clear(): void {
    this.leftSec = 0;
    this.lastFlash = 0;
  }
}

/** Part of the split at a point of the screen (0 to 1 on both axes). The shader does the same sum. */
export function fringeWeightAt(normX: number, normY: number): number {
  const edge = Math.max(Math.abs(normX - 0.5), Math.abs(normY - 0.5)) * 2;
  const t = Math.max(0, Math.min(1, (edge - DAMAGE_FRINGE.cleanHalfAxis) / (1 - DAMAGE_FRINGE.cleanHalfAxis)));
  return t * t * (3 - 2 * t);
}
