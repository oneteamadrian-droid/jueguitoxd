/**
 * Act 1 recorded rooms state types, deterministic factory, suspend-save serialization,
 * strict payload sanitization, and legacy pre-change save migration (headless, zero DOM).
 */
import { ACT1_ROOM_RULES, type Act1PropKind } from '../data/act1Rooms';
import { SeededRng } from '../engine/SeededRng';

const MAX_FALLBACK_COORD_PX = 4096;
const KNOWN_PROP_KINDS: ReadonlySet<string> = new Set<Act1PropKind>([
  'lia_door',
  'battery_switch',
  'ilsa_letter',
  'storeroom',
]);

export interface Act1Prop {
  kind: Act1PropKind;
  x: number;
  y: number;
  /** Seconds someone has stood at it without stepping away. */
  hold: number;
  done: boolean;
}

export interface Act1RoomState {
  props: Act1Prop[];
  revealed: boolean;
}

export interface Act1LetterOverlayState {
  readonly lines: readonly string[];
  readonly remainingSec: number;
  readonly durationSec: number;
}

export interface Act1RoomsRunState {
  /** Combat rooms entered per Act 1 stage this run (`'1'`, `'2'`). */
  combatRoomsByStage: Record<string, number>;
  /** Stable room keys (`${stage}:${nodeId}`) already counted so revisits/resumes never double-count. */
  countedRoomKeys: string[];
  liaRoom: number;
  batteryRoomStage1: number;
  batteryRoomStage2: number;
  brunIsReal: boolean;
  switchesCut: number;
  batteriesChosen: boolean;
  brunCalled: boolean;
  letterDropped: boolean;
  /** Props persisted per stable room identity (`${stage}:${nodeId}`). */
  rooms: Record<string, Act1RoomState>;
  /** One-shot recovery flags granted only when migrating pre-change saves that dropped props. */
  legacyBatteryRetry: boolean;
  legacyBrunRetry: boolean;
  legacyLetterRetry: boolean;
  /** Unpaused game seconds remaining for Ilsa's readable letter panel (0 when hidden). */
  activeLetterSec: number;
  liaVoiceTimer: number;
  liaVoicesLeft: number;
  liaEnemyId: number | null;
  liaRoomKey: string | null;
}

export interface Act1RoomBounds {
  readonly width: number;
  readonly height: number;
  readonly activeRoomKey?: string | null;
}

export function createAct1RoomsRunState(seed: string): Act1RoomsRunState {
  const rng = (key: string) => new SeededRng(`${seed.trim().toUpperCase()}:act1_rooms:${key}`);
  const liaChoices = ACT1_ROOM_RULES.liaRoomChoices;
  return {
    combatRoomsByStage: {},
    countedRoomKeys: [],
    liaRoom: liaChoices[rng('lia').int(0, liaChoices.length - 1)],
    batteryRoomStage1: rng('battery1').int(1, ACT1_ROOM_RULES.batteryStage1Rooms),
    batteryRoomStage2: rng('battery2').int(1, ACT1_ROOM_RULES.batteryStage2Rooms),
    brunIsReal: rng('brun').chance(0.5),
    switchesCut: 0,
    batteriesChosen: false,
    brunCalled: false,
    letterDropped: false,
    rooms: {},
    legacyBatteryRetry: false,
    legacyBrunRetry: false,
    legacyLetterRetry: false,
    activeLetterSec: 0,
    liaVoiceTimer: 0,
    liaVoicesLeft: 0,
    liaEnemyId: null,
    liaRoomKey: null,
  };
}

function sanitizeProp(raw: unknown, maxW: number, maxH: number): Act1Prop | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const p = raw as Partial<Act1Prop>;
  if (typeof p.kind !== 'string' || !KNOWN_PROP_KINDS.has(p.kind)) return null;
  if (typeof p.x !== 'number' || !Number.isFinite(p.x) || p.x < 0 || p.x > maxW) return null;
  if (typeof p.y !== 'number' || !Number.isFinite(p.y) || p.y < 0 || p.y > maxH) return null;
  if (typeof p.done !== 'boolean') return null;
  return { kind: p.kind as Act1PropKind, x: p.x, y: p.y, hold: 0, done: p.done };
}

/** Validates saved Act 1 room state and migrates pre-change saves without soft-locking lost props. */
export function sanitizeAct1RoomsRunState(
  raw: unknown,
  seed: string,
  bounds?: Act1RoomBounds,
): Act1RoomsRunState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Partial<Act1RoomsRunState> & Record<string, unknown>;
  const base = createAct1RoomsRunState(seed);
  const counts: Record<string, number> = {};
  if (r.combatRoomsByStage && typeof r.combatRoomsByStage === 'object' && !Array.isArray(r.combatRoomsByStage)) {
    for (const [k, v] of Object.entries(r.combatRoomsByStage)) {
      if (typeof v === 'number' && Number.isFinite(v)) counts[k] = Math.max(0, Math.floor(v));
    }
  }
  const countedRoomKeys = Array.isArray(r.countedRoomKeys)
    ? r.countedRoomKeys.filter((k): k is string => typeof k === 'string' && k.length > 0)
    : [];
  const switchesCut = Math.max(0, Math.min(ACT1_ROOM_RULES.switchesNeeded, Math.floor(Number(r.switchesCut) || 0)));
  const brunCalled = Boolean(r.brunCalled);
  const letterDropped = Boolean(r.letterDropped);

  const hasPerRoomMap = typeof r.rooms === 'object' && r.rooms !== null && !Array.isArray(r.rooms);
  const rooms: Record<string, Act1RoomState> = {};
  if (hasPerRoomMap) {
    for (const [key, entryRaw] of Object.entries(r.rooms as Record<string, unknown>)) {
      if (!key || typeof entryRaw !== 'object' || entryRaw === null || Array.isArray(entryRaw)) continue;
      const entry = entryRaw as Partial<Act1RoomState>;
      const isCurrent = Boolean(bounds?.activeRoomKey && key === bounds.activeRoomKey);
      const maxW = isCurrent && bounds ? bounds.width : MAX_FALLBACK_COORD_PX;
      const maxH = isCurrent && bounds ? bounds.height : MAX_FALLBACK_COORD_PX;
      const props = Array.isArray(entry.props)
        ? entry.props.map((item) => sanitizeProp(item, maxW, maxH)).filter((p): p is Act1Prop => p !== null)
        : [];
      rooms[key] = { props, revealed: Boolean(entry.revealed) };
    }
  }

  let legacyBatteryRetry = Boolean(r.legacyBatteryRetry);
  let legacyBrunRetry = Boolean(r.legacyBrunRetry);
  let legacyLetterRetry = Boolean(r.legacyLetterRetry);
  if (!hasPerRoomMap) {
    const s1Expected = (counts['1'] ?? 0) >= base.batteryRoomStage1 ? 1 : 0;
    const s2Expected = (counts['2'] ?? 0) >= base.batteryRoomStage2 ? 1 : 0;
    if (switchesCut < ACT1_ROOM_RULES.switchesNeeded && switchesCut < s1Expected + s2Expected) {
      legacyBatteryRetry = true;
    }
    if (brunCalled) legacyBrunRetry = true;
    if (letterDropped) legacyLetterRetry = true;
  }

  const liaEnemyId = typeof r.liaEnemyId === 'number' && Number.isFinite(r.liaEnemyId) ? Math.floor(r.liaEnemyId) : null;
  const liaRoomKey = typeof r.liaRoomKey === 'string' && r.liaRoomKey.length > 0 ? r.liaRoomKey : null;

  return {
    ...base,
    combatRoomsByStage: counts,
    countedRoomKeys,
    switchesCut,
    batteriesChosen: Boolean(r.batteriesChosen),
    brunCalled,
    letterDropped,
    rooms,
    legacyBatteryRetry,
    legacyBrunRetry,
    legacyLetterRetry,
    activeLetterSec: 0,
    liaEnemyId,
    liaRoomKey,
  };
}

/** Builds a clean JSON-safe copy of Act 1 room state for suspend-save serialization. */
export function serializeAct1RoomsRunState(st: Act1RoomsRunState): Act1RoomsRunState {
  const rooms: Record<string, Act1RoomState> = {};
  for (const [key, entry] of Object.entries(st.rooms)) {
    rooms[key] = {
      revealed: entry.revealed,
      props: entry.props.map((p) => ({ kind: p.kind, x: p.x, y: p.y, hold: 0, done: p.done })),
    };
  }
  return {
    ...st,
    combatRoomsByStage: { ...st.combatRoomsByStage },
    countedRoomKeys: [...st.countedRoomKeys],
    rooms,
    activeLetterSec: 0,
    liaVoiceTimer: 0,
    liaVoicesLeft: 0,
  };
}
