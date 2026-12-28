/** Sides of the war as data of each actor, and the bodies that are about to change side. */
import type { EnemyArchetype } from './types';

/** Pact: players and allies. Tide: living enemies. Levantados: risen bodies, Resonantes and echoes. */
export type ActorFaction = 'pacto' | 'marea' | 'levantado';

export interface FactionMember {
  faction: ActorFaction;
}

export interface EnemyFactionState extends FactionMember {
  /** Set only on a Levantado: id of the body it got up from. */
  risenFromCorpseId?: number;
}

/** A body that beats. Its id is that of the enemy that died. */
export interface RisingCorpse {
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  /** Way it fell. */
  angle: number;
  radius: number;
  isElite: boolean;
  /** Seconds of simulation since it fell. */
  elapsed: number;
  maxHp: number;
  baseSpeed: number;
}

/** What a co-op guest needs to show it. The host keeps the rest. */
export type NetRisingCorpse = Omit<RisingCorpse, 'maxHp' | 'baseSpeed'>;
