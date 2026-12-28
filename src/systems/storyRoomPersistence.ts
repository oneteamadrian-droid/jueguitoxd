/**
 * Act 1 story rooms state types, serialization, strict sanitization, and pre-PR save migration.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import {
  isAct1StoryRoomId,
  type Act1StoryRoomId,
  type StoryRoomRadioState,
  type WoundedSahriOutcome,
} from '../data/act1StoryRooms';

const MAX_FALLBACK_COORD_PX = 4096;

export interface StoryRoomInstanceState {
  readonly roomId: Act1StoryRoomId;
  /** Primary focal anchor (Teo/crate in Room A, body in Room B, wounded sahri in Room C). */
  x: number;
  y: number;
  /** Secondary prop anchor (lamp in Room A, radio in Room B, out-of-reach weapon in Room C). */
  secondaryX: number;
  secondaryY: number;
  /** Tertiary visual anchor (overturned table in Room B, empty canteen in Room C). */
  decorX: number;
  decorY: number;
  /** Facing angle for the seated/standing character. */
  facing: number;
  /** Room A: whether Teo is physically present (false when retired or sacrificed -> note fallback). */
  teoPresent: boolean;
  /** Room A: entry rehearsal line already spoken once. */
  entrySpoken: boolean;
  /** Room A: Teo knocked on or note taken. */
  primaryDone: boolean;
  /** Second interaction completed (Room A joke told, Room B bar lifted, Room C listened). */
  secondDone: boolean;
  /** Room A: Teo offered to tell the full joke after the post-startle pause. */
  secondOffered: boolean;
  /** Room B: fallen Pact soldier's eyes closed / plate taken. */
  bodyDone: boolean;
  /** Room B: buzzing radio state (`static` -> `playing` -> `off`). */
  radioState: StoryRoomRadioState;
  /** Room C: live outcome (`alive` -> `shared_water` | `shot`). */
  sahriOutcome: WoundedSahriOutcome;
  /** Transient visual/dialogue timers (cleared to 0 on serialize). */
  startleTimer: number;
  kneelTimer: number;
  bowTimer: number;
  secondOfferTimer: number;
  /** Monotonic knock counter observed by `storyRoomCues.ts` (Room A knock, Room C two soft floor taps). */
  knockSeq: number;
}

export interface StoryRoomsRunState {
  /** Story room ids already booked in this run so no room ever repeats. */
  seenRoomIds: Act1StoryRoomId[];
  /** Per-room persisted state keyed by `${stage}:${nodeId}`. */
  rooms: Record<string, StoryRoomInstanceState>;
}

export interface StoryRoomBounds {
  readonly width: number;
  readonly height: number;
  readonly activeRoomKey?: string | null;
}

export function createStoryRoomsRunState(): StoryRoomsRunState {
  return {
    seenRoomIds: [],
    rooms: {},
  };
}

function isValidRadioState(value: unknown): value is StoryRoomRadioState {
  return value === 'static' || value === 'playing' || value === 'off';
}

function isValidSahriOutcome(value: unknown): value is WoundedSahriOutcome {
  return value === 'alive' || value === 'shared_water' || value === 'shot';
}

function finiteCoord(value: unknown, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) return null;
  return value;
}

function sanitizeRoomInstance(
  raw: unknown,
  maxW: number,
  maxH: number,
): StoryRoomInstanceState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<StoryRoomInstanceState>;
  if (!isAct1StoryRoomId(r.roomId)) return null;
  const x = finiteCoord(r.x, maxW);
  const y = finiteCoord(r.y, maxH);
  const secondaryX = finiteCoord(r.secondaryX, maxW);
  const secondaryY = finiteCoord(r.secondaryY, maxH);
  const decorX = finiteCoord(r.decorX, maxW);
  const decorY = finiteCoord(r.decorY, maxH);
  if (x === null || y === null || secondaryX === null || secondaryY === null || decorX === null || decorY === null) {
    return null;
  }
  const facing = typeof r.facing === 'number' && Number.isFinite(r.facing) ? r.facing : -Math.PI * 0.5;
  const knockSeq = typeof r.knockSeq === 'number' && Number.isFinite(r.knockSeq) && r.knockSeq >= 0
    ? Math.floor(r.knockSeq)
    : 0;
  return {
    roomId: r.roomId,
    x,
    y,
    secondaryX,
    secondaryY,
    decorX,
    decorY,
    facing,
    teoPresent: r.teoPresent !== false,
    entrySpoken: Boolean(r.entrySpoken),
    primaryDone: Boolean(r.primaryDone),
    secondDone: Boolean(r.secondDone),
    secondOffered: Boolean(r.secondOffered),
    bodyDone: Boolean(r.bodyDone),
    radioState: isValidRadioState(r.radioState) ? r.radioState : 'static',
    sahriOutcome: isValidSahriOutcome(r.sahriOutcome) ? r.sahriOutcome : 'alive',
    startleTimer: 0,
    kneelTimer: 0,
    bowTimer: 0,
    secondOfferTimer: 0,
    knockSeq,
  };
}

/** Validates saved story room state. Returns `null` for absent/pre-PR saves so legacy runs load cleanly. */
export function sanitizeStoryRoomsRunState(
  raw: unknown,
  bounds?: StoryRoomBounds,
): StoryRoomsRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<StoryRoomsRunState>;
  const seenSet = new Set<Act1StoryRoomId>();
  if (Array.isArray(r.seenRoomIds)) {
    for (const item of r.seenRoomIds) {
      if (isAct1StoryRoomId(item)) seenSet.add(item);
    }
  }
  const rooms: Record<string, StoryRoomInstanceState> = {};
  if (typeof r.rooms === 'object' && r.rooms !== null && !Array.isArray(r.rooms)) {
    for (const [key, entryRaw] of Object.entries(r.rooms)) {
      if (!key) continue;
      const isCurrent = Boolean(bounds?.activeRoomKey && key === bounds.activeRoomKey);
      const maxW = isCurrent && bounds ? bounds.width : MAX_FALLBACK_COORD_PX;
      const maxH = isCurrent && bounds ? bounds.height : MAX_FALLBACK_COORD_PX;
      const inst = sanitizeRoomInstance(entryRaw, maxW, maxH);
      if (inst) {
        rooms[key] = inst;
        seenSet.add(inst.roomId);
      }
    }
  }
  return {
    seenRoomIds: [...seenSet],
    rooms,
  };
}

/** Builds a clean JSON-safe copy of Act 1 story room state for suspend-save serialization. */
export function serializeStoryRoomsRunState(st: StoryRoomsRunState): StoryRoomsRunState {
  const rooms: Record<string, StoryRoomInstanceState> = {};
  for (const [key, inst] of Object.entries(st.rooms)) {
    rooms[key] = {
      ...inst,
      startleTimer: 0,
      kneelTimer: 0,
      bowTimer: 0,
      secondOfferTimer: 0,
    };
  }
  return {
    seenRoomIds: [...st.seenRoomIds],
    rooms,
  };
}
