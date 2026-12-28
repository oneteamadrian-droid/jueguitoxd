/** Compact wire codec for the bodies that beat. Like the rest of the encounter wire, an absent key means "none". */
import type { NetRisingCorpse } from '../../core/factionTypes';
import type { EnemyArchetype } from '../../core/types';
import { q1, q2 } from './netProtocol';

/** [id, archetype, x, y, angle, radius, elite(0|1), elapsed] */
export type CompactWireCorpse = [number, EnemyArchetype, number, number, number, number, 0 | 1, number];

export function encodeCorpsesWire(corpses: readonly NetRisingCorpse[] | undefined): CompactWireCorpse[] | undefined {
  if (!corpses || corpses.length === 0) return undefined;
  return corpses.map((c) => [c.id, c.archetype, q1(c.x), q1(c.y), q2(c.angle), q1(c.radius), c.isElite ? 1 : 0, q2(c.elapsed)]);
}

export function decodeCorpsesWire(wire: readonly CompactWireCorpse[] | undefined): { risingCorpses?: NetRisingCorpse[] } {
  if (!wire) return {};
  return {
    risingCorpses: wire.map(([id, archetype, x, y, angle, radius, elite, elapsed]) => (
      { id, archetype, x, y, angle, radius, isElite: elite === 1, elapsed }
    )),
  };
}
