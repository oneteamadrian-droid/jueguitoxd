/**
 * Act 1 per-room lighting variation and cuttable lamp panel rules.
 * Pure data and deterministic helpers (no imports from core, systems or renderer).
 */

export type RoomLightKind = 'clara' | 'penumbra' | 'cambia' | 'oscura';

export type LampState = 'on' | 'failing' | 'off' | 'relit';

export interface LampPanelState {
  x: number;
  y: number;
  state: LampState;
  /** Seconds elapsed inside `failing`. */
  clock: number;
  waitSec: number;
  attempts: number;
  cutterId: number | null;
  cutterSec: number;
  /** Soldier lever pull progress (seconds). */
  pull: number;
  /** Player relight hold progress (seconds). */
  hold: number;
}

export const LAMP_RULES = {
  firstCutSec: 6,
  retrySec: 5,
  maxAttempts: 3,
  cutterMaxSec: 10,
  cutterSpeedMult: 1.1,
  cutterReachPx: 34,
  pullSec: 1.2,
  failSec: 2.2,
  relightReachPx: 46,
  relightSec: 1.5,
  panelXFrac: 0.72,
  panelYFrac: 0.2,
  panelRadius: 20,
  floorDarkAlpha: 0.3,
} as const;

export function createLampPanel(x: number, y: number): LampPanelState {
  return {
    x,
    y,
    state: 'on',
    clock: 0,
    waitSec: LAMP_RULES.firstCutSec,
    attempts: 0,
    cutterId: null,
    cutterSec: 0,
    pull: 0,
    hold: 0,
  };
}

/**
 * True while the room's lamps are dark: always in an `oscura` room, throughout `off`, and during two fixed blink windows
 * in `failing` ([0, 0.25) and [0.9, 1.15), fixed for photosensitivity — never add more).
 */
export function areRoomLampsOut(room: { lightKind?: RoomLightKind; lampPanel?: LampPanelState | null }): boolean {
  if (room.lightKind === 'oscura') return true;
  const panel = room.lampPanel;
  if (!panel) return false;
  if (panel.state === 'off') return true;
  if (panel.state === 'failing') {
    return (panel.clock >= 0 && panel.clock < 0.25) || (panel.clock >= 0.9 && panel.clock < 1.15);
  }
  return false;
}
