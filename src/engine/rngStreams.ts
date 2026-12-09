/**
 * Deterministic Domain-Partitioned PRNG Stream Registry.
 * Isolates simulation subsystems (`combat`, `ai`, `loot`, `props`, `vfx`) so cosmetic VFX
 * or combat crits never perturb AI or loot sequences, with lossless state snapshot/restore.
 */
import { SeededRng } from './SeededRng';

export type RngDomain = 'combat' | 'ai' | 'loot' | 'props' | 'vfx';

export const RNG_DOMAINS: readonly RngDomain[] = ['combat', 'ai', 'loot', 'props', 'vfx'] as const;

export interface RngStreamRegistry {
  readonly combat: SeededRng;
  readonly ai: SeededRng;
  readonly loot: SeededRng;
  readonly props: SeededRng;
  readonly vfx: SeededRng;
}

export type RngStreamSnapshot = Record<RngDomain, number>;

export function createRngStreams(rootOrSeed: SeededRng | string | number): RngStreamRegistry {
  const root = rootOrSeed instanceof SeededRng ? rootOrSeed : new SeededRng(rootOrSeed);
  return {
    combat: root.fork('combat'),
    ai: root.fork('ai'),
    loot: root.fork('loot'),
    props: root.fork('props'),
    vfx: root.fork('vfx'),
  };
}

export function captureRngStates(streams: RngStreamRegistry): RngStreamSnapshot {
  return {
    combat: streams.combat.getState(),
    ai: streams.ai.getState(),
    loot: streams.loot.getState(),
    props: streams.props.getState(),
    vfx: streams.vfx.getState(),
  };
}

export function restoreRngStates(
  streams: RngStreamRegistry,
  snapshot: Readonly<RngStreamSnapshot>,
): void {
  streams.combat.setState(snapshot.combat);
  streams.ai.setState(snapshot.ai);
  streams.loot.setState(snapshot.loot);
  streams.props.setState(snapshot.props);
  streams.vfx.setState(snapshot.vfx);
}
