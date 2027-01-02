/**
 * What became of whoever was heard on the radio (`docs/design/ENTREGA_RADIO.md`). It is not a story fact and no ending
 * reads it. Kept in `NarrativeMemory.voices`; saves from before the radio load without it.
 */
import { isVoiceId, type VoiceId } from '../../data/radioVoices';

/**
 * `heard`: alive and waiting. `saved`: in Amarra. `lost`: nobody came, and the voice comes back later as one of the dead.
 * `rested`: at peace, by name or because somebody stayed. The dead who were not lost by the player start with no entry.
 */
export type VoiceFate = 'heard' | 'saved' | 'lost' | 'rested';

export interface VoiceEntry {
  readonly fate: VoiceFate;
  /** Outings that began since they were heard without getting to them. */
  readonly missed?: number;
  /** Outing in which they were lost. */
  readonly lostAt?: number;
}

export interface VoiceLedger {
  /** Outings with the radio on, counted when the voices of each one are chosen. */
  readonly outings: number;
  readonly people: Partial<Record<VoiceId, VoiceEntry>>;
  /** The dead whose memory somebody told in Amarra. */
  readonly told: readonly VoiceId[];
  /** How many times the listening table was visited: its people take turns. */
  readonly visits: number;
}

export const EMPTY_VOICE_LEDGER: VoiceLedger = { outings: 0, people: {}, told: [], visits: 0 };

const FATES: ReadonlySet<unknown> = new Set<VoiceFate>(['heard', 'saved', 'lost', 'rested']);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);

export function sanitizeVoiceLedger(raw: unknown): VoiceLedger | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const r = raw as Partial<Record<keyof VoiceLedger, unknown>>;
  const people: Partial<Record<VoiceId, VoiceEntry>> = {};
  if (typeof r.people === 'object' && r.people !== null && !Array.isArray(r.people)) {
    for (const [id, value] of Object.entries(r.people)) {
      if (!isVoiceId(id) || typeof value !== 'object' || value === null) continue;
      const e = value as Partial<Record<keyof VoiceEntry, unknown>>;
      if (!FATES.has(e.fate)) continue;
      people[id] = {
        fate: e.fate as VoiceFate,
        ...(count(e.missed) > 0 ? { missed: count(e.missed) } : {}),
        ...(count(e.lostAt) > 0 ? { lostAt: count(e.lostAt) } : {}),
      };
    }
  }
  return { outings: count(r.outings), people, told: Array.isArray(r.told) ? [...new Set(r.told.filter(isVoiceId))] : [], visits: count(r.visits) };
}
