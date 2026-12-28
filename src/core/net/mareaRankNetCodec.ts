/**
 * Compact wire codec for living Marea ranks, surrender state, and Mudo pre-lunge silence telegraph.
 * Follows `corpseNetCodec.ts`: absent key means "unranked / no Marea morale state".
 */
import { MAREA_MORALE_RULES, MAREA_RANKS, type MareaRank } from '../../data/mareaRanks';
import type { EnemyEntity } from '../entityTypes';

export interface NetMareaRankState {
  rank: MareaRank;
  surrendered?: boolean;
  mudoSilence?: boolean;
}

/** [rankIndex(0..3), flags(bit0=surrendered, bit1=mudoSilence)] */
export type CompactWireMareaRank = [number, number];

const FLAG_SURRENDERED = 1 << 0;
const FLAG_MUDO_SILENCE = 1 << 1;

export function buildNetEnemyMarea(e: EnemyEntity): { marea?: NetMareaRankState } {
  if (!e.mareaRank) return {};
  const surrendered = e.mareaMorale?.phase === 'surrendered';
  const mudoSilence = e.mareaRank === 'mudo' && (e.mareaMorale?.mudoSilenceTimer ?? 0) > 0;
  return {
    marea: {
      rank: e.mareaRank,
      ...(surrendered ? { surrendered: true } : {}),
      ...(mudoSilence ? { mudoSilence: true } : {}),
    },
  };
}

export function applyNetEnemyMarea(enemy: EnemyEntity, net: NetMareaRankState | undefined): void {
  if (!net) {
    delete enemy.mareaRank;
    delete enemy.mareaMorale;
    return;
  }
  enemy.mareaRank = net.rank;
  enemy.mareaMorale = {
    phase: net.surrendered ? 'surrendered' : 'steady',
    hesitationTimer: 0,
    ...(net.mudoSilence ? { mudoSilenceTimer: MAREA_MORALE_RULES.mudoSilenceSec } : {}),
  };
}

export function encodeMareaRankWire(net: NetMareaRankState | undefined): CompactWireMareaRank | undefined {
  if (!net) return undefined;
  const rankIdx = MAREA_RANKS.indexOf(net.rank);
  if (rankIdx < 0) return undefined;
  const flags = (net.surrendered ? FLAG_SURRENDERED : 0) | (net.mudoSilence ? FLAG_MUDO_SILENCE : 0);
  return [rankIdx, flags];
}

export function decodeMareaRankWire(wire: CompactWireMareaRank | undefined): { marea?: NetMareaRankState } {
  if (!wire) return {};
  const rank = MAREA_RANKS[wire[0]];
  if (!rank) return {};
  const flags = wire[1] ?? 0;
  return {
    marea: {
      rank,
      ...((flags & FLAG_SURRENDERED) !== 0 ? { surrendered: true } : {}),
      ...((flags & FLAG_MUDO_SILENCE) !== 0 ? { mudoSilence: true } : {}),
    },
  };
}
