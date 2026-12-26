/**
 * Debug-only entry: `?lineup=act1` replaces the game with the character lineup sheet.
 * Tiny on purpose: `main.tsx` imports it statically, everything else loads on demand.
 */
export const LINEUP_POSES = ['idle', 'move', 'charge', 'hit', 'hurt', 'fall'] as const;
export type LineupPose = (typeof LINEUP_POSES)[number];

export interface LineupRequest {
  readonly pose: LineupPose;
  /** Screen px per world px; null = the real desktop camera zoom. */
  readonly zoom: number | null;
  /** Frozen animation clock in seconds, so two sheets can be compared pixel by pixel. */
  readonly clockSec: number;
  readonly animate: boolean;
}

export function parseLineupRequest(search: string): LineupRequest | null {
  const params = new URLSearchParams(search);
  if (params.get('lineup') !== 'act1') return null;
  const pose = LINEUP_POSES.find((p) => p === params.get('pose')) ?? 'idle';
  const zoom = Number(params.get('zoom'));
  const clockSec = Number(params.get('t') ?? NaN);
  return {
    pose,
    zoom: Number.isFinite(zoom) && zoom > 0 ? Math.min(6, Math.max(0.5, zoom)) : null,
    clockSec: Number.isFinite(clockSec) && clockSec >= 0 ? clockSec : 0.6,
    animate: params.get('play') === '1',
  };
}
