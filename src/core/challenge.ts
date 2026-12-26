import { GAME_TITLE } from '../data/gameIdentity';

export interface FriendChallenge {
  seed: string;
  targetScore: number | null;
  targetRoom: number | null;
}

/**
 * Parses URL query parameters to restore a shared seed and optional friend challenge score.
 */
export function parseChallengeParams(search: string): FriendChallenge | null {
  const params = new URLSearchParams(search);
  const rawSeed = params.get('seed')?.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
  if (!rawSeed) return null;

  const rawScore = Number(params.get('challengeScore'));
  const rawRoom = Number(params.get('challengeRoom'));

  return {
    seed: rawSeed,
    targetScore: Number.isFinite(rawScore) && rawScore > 0 ? Math.floor(rawScore) : null,
    targetRoom: Number.isFinite(rawRoom) && rawRoom > 0 ? Math.floor(rawRoom) : null,
  };
}

/**
 * Builds a shareable URL locking friends into the exact same procedural dungeon seed.
 */
export function buildChallengeUrl(
  baseOriginAndPath: string,
  seed: string,
  score?: number,
  room?: number,
): string {
  const url = new URL(baseOriginAndPath);
  url.searchParams.set('seed', seed.trim().toUpperCase().slice(0, 12));
  if (score !== undefined && score > 0) {
    url.searchParams.set('challengeScore', String(Math.floor(score)));
  }
  if (room !== undefined && room > 0) {
    url.searchParams.set('challengeRoom', String(Math.floor(room)));
  }
  return url.toString();
}

export function buildChallengeShareText(seed: string, score?: number, room?: number): string {
  if (score !== undefined && score > 0 && room !== undefined && room > 0) {
    return `¿Puedes superar mis ${Math.floor(score).toLocaleString()} pts (Sala ${room}) en ${GAME_TITLE} (Semilla ${seed})?`;
  }
  return `¡Juega conmigo a ${GAME_TITLE} en la misma mazmorra (Semilla ${seed})!`;
}
