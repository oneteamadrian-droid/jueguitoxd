/** Shapes of whoever walks with you after Act 1, shared by the simulation, the saves, the network and the renderers. */
import type { FactionMember } from '../core/factionTypes';
import type { Vec2 } from '../core/types';
import type { World } from '../core/World';
import { COMPANION_RULES, COMPANIONS, isCompanionId, type CompanionCue, type CompanionId } from '../data/companions';
import { isDescentRoom } from '../data/descent';
import { createSquadAllyWound, sanitizeSquadAllyWound, type NetSquadAllyWound, type SquadAllyWound } from './squadAllyTypes';

export interface CompanionEntity extends FactionMember {
  readonly id: CompanionId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  facing: number;
  wound: SquadAllyWound;
  /** Place taken for this fight. Nadir only. */
  post: Vec2 | null;
  /** Aguante when the place was taken: losing any makes her look for another. */
  postAguante: number;
  blindSec: number;
  /** On top of the tower of the Deposito. Nadir only. */
  up: boolean;
  shotTimer: number;
  /** Shots of this outing: which ones miss follows from it and from the seed. */
  shots: number;
  streak: number;
  tracer: { toX: number; toY: number; timer: number } | null;
  /** In the minute that is theirs: on their knees with nobody near, this time they do not come back. */
  stands: boolean;
  /** Anhel only: his lantern burns, and he knows whose the bodies are. */
  lit: boolean;
  names: boolean;
}

export interface CompanionRunState {
  /** Two at most, in the order they came. */
  field: CompanionEntity[];
  /** They are in whatever refuge you walk into next. */
  waiting: CompanionId[];
  /** Gone for the rest of the outing. */
  retired: CompanionId[];
  /** Refuge where Leal was last paid. */
  tolledAt: string | null;
  said: string[];
  /** The minute of Anhel (`anhelStand.ts`). Never saved: a loaded run starts it again. */
  stand?: AnhelStand | null;
  standIn?: number;
}

export interface AnhelStand extends Vec2 {
  readonly sectorId: string;
  phase: 'walk' | 'names' | 'farewell';
  clock: number;
  /** Names already said. */
  index: number;
  groupIn: number;
  raised: number;
  /** Nobody is hearing the name he is at. */
  isCut: boolean;
}

/** What a guest needs to draw one. */
export type NetCompanion = Pick<CompanionEntity, 'id' | 'x' | 'y' | 'facing' | 'lit' | 'names' | 'up' | 'stands'> & {
  readonly wound: NetSquadAllyWound;
  readonly shot?: Vec2;
};

export interface CompanionEvents {
  companionWound: { id: CompanionId; cue: CompanionCue };
  companionShot: { id: CompanionId; x: number };
}

/** The maps they walk. They do not go down the shaft of the furnace: its four floors are for whoever breathes with Tres. */
export function areCompanionsHere(world: World): boolean {
  const region = world.runtime.worldRegion;
  return Boolean(region) && !isDescentRoom(region!.activeSectorId) && COMPANIONS.nadir.regions.includes(region!.regionId);
}

export function createCompanion(id: CompanionId, at: Readonly<Vec2>, bandaged = false): CompanionEntity {
  return {
    id, faction: 'pacto', x: at.x, y: at.y, prevX: at.x, prevY: at.y, vx: 0, vy: 0, radius: COMPANIONS[id].radius, facing: 0,
    wound: createSquadAllyWound(bandaged), post: null, postAguante: 0, blindSec: 0, up: false, shotTimer: 0.8, shots: 0, streak: 0,
    tracer: null, stands: false, lit: id === 'anhel', names: false,
  };
}

export const createCompanionRunState = (): CompanionRunState => ({ field: [], waiting: [], retired: [], tolledAt: null, said: [] });

const finite = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const ids = (v: unknown): CompanionId[] => (Array.isArray(v) ? [...new Set(v.filter(isCompanionId))] : []);

/** Runs saved before they came along have none: they join as soon as the act goes on. */
export function sanitizeCompanionRunState(raw: unknown): CompanionRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<Record<keyof CompanionRunState, unknown>>;
  const clean = createCompanionRunState();
  clean.retired = ids(r.retired);
  for (const entry of Array.isArray(r.field) ? (r.field as unknown[]) : []) {
    if (typeof entry !== 'object' || entry === null) continue;
    const c = entry as Partial<CompanionEntity>;
    if (!isCompanionId(c.id) || clean.retired.includes(c.id) || clean.field.some((f) => f.id === c.id) || clean.field.length >= COMPANION_RULES.maxInField) continue;
    const one = createCompanion(c.id, { x: finite(c.x, 0), y: finite(c.y, 0) });
    one.wound = sanitizeSquadAllyWound(c.wound);
    if (one.wound.state === 'retired') continue;
    one.facing = finite(c.facing, 0);
    one.shots = Math.max(0, Math.floor(finite(c.shots, 0)));
    one.streak = Math.max(0, Math.floor(finite(c.streak, 0)));
    clean.field.push(one);
  }
  clean.waiting = ids(r.waiting).filter((id) => !clean.retired.includes(id) && !clean.field.some((f) => f.id === id));
  clean.tolledAt = typeof r.tolledAt === 'string' ? r.tolledAt : null;
  clean.said = Array.isArray(r.said) ? r.said.filter((s): s is string => typeof s === 'string') : [];
  return clean;
}
