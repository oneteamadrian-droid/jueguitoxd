/**
 * Shapes of the squad ally shared by the simulation, the saves, the network and the renderers, and the cleaning of
 * whatever a save brings. Rules live in `squadAllyWounds.ts` and `squadAllySystem.ts`.
 */
import type { FactionMember } from '../core/factionTypes';
import { SQUAD_ALLY_WOUND_RULES as RULES, type SquadAllyId } from '../data/squadAllies';

export type { SquadAllyId };

export type SquadBreachDecisionOutcome = 'pending' | 'preserved' | 'sacrificed';

/** `retired` lasts for the rest of the run. No state is a death: only the Breach decision takes an ally away. */
export type SquadAllyCondition = 'active' | 'wounded' | 'retired';

export interface SquadAllyWound {
  state: SquadAllyCondition;
  aguante: number;
  /** Seconds left in which another hit does nothing. */
  invulnTimer: number;
  /** Seconds left before a wounded ally retires. Stands still while somebody covers. */
  retireTimer: number;
  /** Seconds of cover gathered since the fall. */
  coverProgress: number;
  /** Seconds each player still needs, after being hit, before covering counts again. */
  coverBlockedBySlot: Record<number, number>;
  /** Retired in an earlier run and came back: wears the bandage for this whole run. */
  bandaged: boolean;
  /** The line about coming back has not been said yet. */
  returnLinePending: boolean;
}

/** What a guest needs to draw the wound. The rest stays with the host. */
export type NetSquadAllyWound = Omit<SquadAllyWound, 'coverBlockedBySlot' | 'returnLinePending'>;

export interface SquadAllyEntity extends FactionMember {
  id: SquadAllyId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  facing: number;
  bobPhase: number;
  actionCooldown: number;
  shieldPulseTimer: number;
  shieldPulseAngle: number;
  /** True while shielding/suppressing nearby threats as Tres channels a manual medkit. */
  coverStanceActive?: boolean;
}

export interface SquadSatchelCharge {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  fuseRemaining: number;
  fuseTotal: number;
  radius: number;
  damage: number;
  stunSec: number;
}

export interface SquadAllyRunState {
  assignedAllyId: SquadAllyId | null;
  /** Null once sacrificed or retired. */
  activeAlly: SquadAllyEntity | null;
  wound: SquadAllyWound;
  /** Surviving Act 1 squadmate holding the refuge/overwatch while `assignedAllyId` walks point. */
  overwatchAllyId?: SquadAllyId | null;
  /** Independent wound/retire/bandage state for the non-point (overwatch) ally. */
  overwatchWound?: SquadAllyWound;
  pendingCharges: SquadSatchelCharge[];
  decision: SquadBreachDecisionOutcome;
  decisionPromptPending: boolean;
  sacrificeDamageBonusPct: number;
  preserveCooldownMult: number;
}

export type SquadAllyWoundCue = 'wounded' | 'retired' | 'return';

/** Bus events of the ally, of Reyes and of the Tide soldiers of the truce, part of `GameEvents`. */
export interface SquadAllyEvents {
  squadAllyWound: { allyId: SquadAllyId; cue: SquadAllyWoundCue };
  reyesShot: { x: number };
  reyesFell: { x: number };
  truceShot: { x: number };
}

/** Attacks of a boss never cost an ally anything, so whatever a boss throws says so. */
export interface HostileOrigin {
  fromBoss?: boolean;
}

export function createSquadAllyWound(bandaged = false): SquadAllyWound {
  return {
    state: 'active',
    aguante: RULES.maxAguante,
    invulnTimer: 0,
    retireTimer: RULES.retireSec,
    coverProgress: 0,
    coverBlockedBySlot: {},
    bandaged,
    returnLinePending: bandaged,
  };
}

function numberIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

/** Runs saved before allies could be hurt have no wound at all: they load standing and whole. */
export function sanitizeSquadAllyWound(raw: unknown): SquadAllyWound {
  const clean = createSquadAllyWound();
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return clean;
  const r = raw as Partial<Record<keyof SquadAllyWound, unknown>>;
  clean.state = r.state === 'wounded' || r.state === 'retired' ? r.state : 'active';
  clean.aguante = clean.state === 'active' ? Math.round(numberIn(r.aguante, 1, RULES.maxAguante, RULES.maxAguante)) : 0;
  clean.invulnTimer = numberIn(r.invulnTimer, 0, RULES.hitInvulnSec, 0);
  clean.retireTimer = numberIn(r.retireTimer, 0, RULES.retireSec, RULES.retireSec);
  clean.coverProgress = numberIn(r.coverProgress, 0, RULES.coverSec, 0);
  if (typeof r.coverBlockedBySlot === 'object' && r.coverBlockedBySlot !== null) {
    for (const [slot, left] of Object.entries(r.coverBlockedBySlot)) {
      const sec = numberIn(left, 0, RULES.coverHitPauseSec, 0);
      if (sec > 0 && Number.isInteger(Number(slot))) clean.coverBlockedBySlot[Number(slot)] = sec;
    }
  }
  clean.bandaged = r.bandaged === true;
  clean.returnLinePending = r.returnLinePending === true;
  return clean;
}
