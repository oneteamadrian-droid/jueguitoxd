/**
 * Lightweight cross-run memory stored inside `WorldSaveV2.narrativeMemory`.
 * Saves written before this field existed load with the defaults below.
 */
import type { WeaponId } from '../types';

export const CAMPAIGN_ROUTE_IDS = ['la_linea', 'la_orilla', 'el_umbral'] as const;
export type CampaignRouteId = (typeof CAMPAIGN_ROUTE_IDS)[number];

export function isCampaignRouteId(raw: unknown): raw is CampaignRouteId {
  return raw === 'la_linea' || raw === 'la_orilla' || raw === 'el_umbral';
}

export interface WeaponMemoryEntry {
  landmarks: string[];
  witnessed: string[];
}

export type WeaponMemoryMap = Partial<Record<WeaponId, WeaponMemoryEntry>>;

const WEAPON_ID_REGISTRY: Readonly<Record<WeaponId, true>> = {
  flick: true, sniper: true, rocket: true, shotgun: true, plasma: true, stinger: true,
  sawblade: true, flamethrower: true, cryo_bow: true, acid_lobber: true, chakram: true,
  tesla_staff: true, beam_laser: true, railgun: true, reaper_scythe: true, singularity: true,
  turret_pod: true, blood_siphon: true, brimstone_eye: true, prism_matrix: true, hive_launcher: true,
  clockwork_bomb: true, void_harvester: true, gauss_repeater: true, sacrificial_chalice: true,
  rust_cleaver: true, voltaic_katana: true, furnace_hammer: true, cryo_halberd: true,
  plague_claws: true, astral_lance: true, abyssal_whip: true,
};

export function isKnownWeaponId(raw: string): raw is WeaponId {
  return Object.prototype.hasOwnProperty.call(WEAPON_ID_REGISTRY, raw);
}

export type CopiedPlayerHabit =
  | 'flank_left'
  | 'flank_right'
  | 'dash_close'
  | 'long_kite'
  | 'melee_rush';

export const COPIED_PLAYER_HABITS: readonly CopiedPlayerHabit[] = [
  'flank_left',
  'flank_right',
  'dash_close',
  'long_kite',
  'melee_rush',
];

export function isCopiedPlayerHabit(raw: unknown): raw is CopiedPlayerHabit {
  return (
    raw === 'flank_left' ||
    raw === 'flank_right' ||
    raw === 'dash_close' ||
    raw === 'long_kite' ||
    raw === 'melee_rush'
  );
}

export interface NarrativeMemory {
  seenCommsIds: string[];
  /** `boss:<id>`, an enemy archetype id, or `hazard`. */
  lastDeathCause: string | null;
  /** 1..5, or 0 outside the campaign / before the first death. */
  lastDeathAct: number;
  /** Expeditions finished with the Act boss defeated. */
  runsCompleted: number;
  oathsTakenCount: number;
  highestRiftPressureSeen: number;
  savedAllies: string[];
  fallenAllies: string[];
  /** Allies that retired hurt. Each one keeps the bandage until it finishes a run without retiring again. */
  bandagedAllies: string[];
  /** Story facts (`StoryFactId`); write them through `recordStoryFact`. */
  facts: string[];
  /** Echoes whose name the player has learned. */
  knownNames: string[];
  /** Echoes laid to rest. */
  restedNames: string[];
  /** Expeditions started since Sergeant Reyes fell. */
  notebookOutings: number;
  /** How many pages of her notebook, from the first, have been read. */
  notebookPagesRead: number;
  /** Single rotating dominant combat habit copied by Levantados on death (replaces prior, never accumulates). */
  copiedHabit?: CopiedPlayerHabit | null;
  /** Silent per-weapon history (landmarks passed & key Act moments witnessed while equipped). Optional for legacy saves. */
  weaponMemory?: WeaponMemoryMap;
  /** Ally left behind at the Act 1 Compuerta bulkhead (`ilsa` | `teo`), if Cerrar was chosen. Optional for legacy saves. */
  act1GateSacrificedAllyId?: 'ilsa' | 'teo' | null;
  /** Chosen campaign route (`la_linea` | `la_orilla` | `el_umbral`) when departing toward Act 2. Optional for legacy saves. */
  activeRouteId?: CampaignRouteId | null;
  /** True once Amarra's iron bell has rung on the first return after the Centinela. Optional for legacy saves. */
  amarraBellRung?: boolean;
  /** Internal one-time flag for Bed 7 ("La cama que nadie asignó") — NEVER writes a StoryFactId. Optional for legacy saves. */
  amarraBed7Seen?: boolean;
  /** True when Teo stayed and watched Osvaldo Trillo's breath fail in Act 3 Los Nueve Minutos (silent on jokes until Act 5). Optional for legacy saves. */
  teoSilentUntilAct5?: boolean;
  /** What the player wrote in the locker. Nobody says it until La Mesa. */
  soldierName?: string;
  /** Endings already lived (`EndingId`), in order. The last one is the `end.*` fact. */
  endingsSeen?: string[];
  /** Who did not come back from the door. It belongs to that ending: nobody is erased from the rest of the game. */
  lastWatchFallen?: string[];
  /** The only word of the last ending. */
  rememberedName?: string;
}

export const SOLDIER_NAME_MAX = 16;
/** Letters, digits, spaces and the marks of a name; empty when there is nothing left. */
export function cleanSoldierName(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, SOLDIER_NAME_MAX).trim() : '';
}

export function createDefaultNarrativeMemory(): NarrativeMemory {
  return {
    seenCommsIds: [],
    lastDeathCause: null,
    lastDeathAct: 0,
    runsCompleted: 0,
    oathsTakenCount: 0,
    highestRiftPressureSeen: 0,
    savedAllies: [],
    fallenAllies: [],
    bandagedAllies: [],
    facts: [],
    knownNames: [],
    restedNames: [],
    notebookOutings: 0,
    notebookPagesRead: 0,
  };
}

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;

const stringList = (v: unknown): string[] =>
  Array.isArray(v)
    ? [...new Set(v.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))]
    : [];

function sanitizeWeaponMemory(raw: unknown): WeaponMemoryMap | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const clean: WeaponMemoryMap = {};
  let countEntries = 0;
  for (const [key, val] of Object.entries(raw)) {
    if (!isKnownWeaponId(key) || typeof val !== 'object' || val === null || Array.isArray(val)) continue;
    const entry = val as Partial<Record<keyof WeaponMemoryEntry, unknown>>;
    const landmarks = stringList(entry.landmarks);
    const witnessed = stringList(entry.witnessed);
    if (landmarks.length === 0 && witnessed.length === 0) continue;
    clean[key] = { landmarks, witnessed };
    countEntries += 1;
  }
  return countEntries > 0 ? clean : undefined;
}

export function sanitizeNarrativeMemory(raw: unknown): NarrativeMemory {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return createDefaultNarrativeMemory();
  const r = raw as Partial<Record<keyof NarrativeMemory, unknown>>;
  const weaponMemory = sanitizeWeaponMemory(r.weaponMemory);
  const act1GateSacrificedAllyId =
    r.act1GateSacrificedAllyId === 'ilsa' || r.act1GateSacrificedAllyId === 'teo'
      ? r.act1GateSacrificedAllyId
      : r.act1GateSacrificedAllyId === null
        ? null
        : undefined;
  const activeRouteId = isCampaignRouteId(r.activeRouteId)
    ? r.activeRouteId
    : r.activeRouteId === null
      ? null
      : undefined;
  const amarraBellRung = typeof r.amarraBellRung === 'boolean' ? r.amarraBellRung : undefined;
  const amarraBed7Seen = typeof r.amarraBed7Seen === 'boolean' ? r.amarraBed7Seen : undefined;
  const teoSilentUntilAct5 = typeof r.teoSilentUntilAct5 === 'boolean' ? r.teoSilentUntilAct5 : undefined;
  const soldierName = cleanSoldierName(r.soldierName);
  const rememberedName = typeof r.rememberedName === 'string' ? r.rememberedName.slice(0, 40) : '';
  const endingsSeen = stringList(r.endingsSeen);
  const lastWatchFallen = stringList(r.lastWatchFallen);
  return {
    seenCommsIds: stringList(r.seenCommsIds),
    lastDeathCause: typeof r.lastDeathCause === 'string' && r.lastDeathCause.length > 0 ? r.lastDeathCause : null,
    lastDeathAct: count(r.lastDeathAct),
    runsCompleted: count(r.runsCompleted),
    oathsTakenCount: count(r.oathsTakenCount),
    highestRiftPressureSeen: count(r.highestRiftPressureSeen),
    savedAllies: stringList(r.savedAllies),
    fallenAllies: stringList(r.fallenAllies),
    bandagedAllies: stringList(r.bandagedAllies),
    facts: stringList(r.facts),
    knownNames: stringList(r.knownNames),
    restedNames: stringList(r.restedNames),
    notebookOutings: count(r.notebookOutings),
    notebookPagesRead: count(r.notebookPagesRead),
    ...(isCopiedPlayerHabit(r.copiedHabit) ? { copiedHabit: r.copiedHabit } : {}),
    ...(weaponMemory ? { weaponMemory } : {}),
    ...(act1GateSacrificedAllyId !== undefined ? { act1GateSacrificedAllyId } : {}),
    ...(activeRouteId !== undefined ? { activeRouteId } : {}),
    ...(amarraBellRung !== undefined ? { amarraBellRung } : {}),
    ...(amarraBed7Seen !== undefined ? { amarraBed7Seen } : {}),
    ...(teoSilentUntilAct5 !== undefined ? { teoSilentUntilAct5 } : {}),
    ...(soldierName ? { soldierName } : {}),
    ...(rememberedName ? { rememberedName } : {}),
    ...(endingsSeen.length > 0 ? { endingsSeen } : {}),
    ...(lastWatchFallen.length > 0 ? { lastWatchFallen } : {}),
  };
}
