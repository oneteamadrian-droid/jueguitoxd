/**
 * Persistent Run Codex (headless-safe): tracks discovered relics, tag synergies,
 * weapons, enemies, bosses, narrative events, and secret rooms across runs.
 */

export interface CodexState {
  relics: string[];
  synergies: string[];
  fantasies: string[];
  catalysts: string[];
  peakMoments: string[];
  weapons: string[];
  enemies: string[];
  affixes: string[];
  bosses: string[];
  events: string[];
  secretRoomsFound: number;
}

const CODEX_STORAGE_KEY = 'jueguitoxd.codex.v1';

export function emptyCodex(): CodexState {
  return {
    relics: [],
    synergies: [],
    fantasies: [],
    catalysts: [],
    peakMoments: [],
    weapons: ['flick'],
    enemies: [],
    affixes: [],
    bosses: [],
    events: [],
    secretRoomsFound: 0,
  };
}

function cleanList(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < val.length; i++) {
    const item = val[i];
    if (typeof item === 'string' && item.trim().length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function sanitizeCodex(raw: unknown): CodexState {
  const base = emptyCodex();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const weapons = cleanList(r.weapons);
  if (!weapons.includes('flick')) weapons.unshift('flick');
  return {
    relics: cleanList(r.relics),
    synergies: cleanList(r.synergies),
    fantasies: cleanList(r.fantasies),
    catalysts: cleanList(r.catalysts),
    peakMoments: cleanList(r.peakMoments),
    weapons,
    enemies: cleanList(r.enemies),
    affixes: cleanList(r.affixes),
    bosses: cleanList(r.bosses),
    events: cleanList(r.events),
    secretRoomsFound:
      typeof r.secretRoomsFound === 'number' && Number.isFinite(r.secretRoomsFound) && r.secretRoomsFound >= 0
        ? Math.floor(r.secretRoomsFound)
        : 0,
  };
}

export function loadCodex(): CodexState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return emptyCodex();
    const raw = window.localStorage.getItem(CODEX_STORAGE_KEY);
    return raw ? sanitizeCodex(JSON.parse(raw)) : emptyCodex();
  } catch {
    return emptyCodex();
  }
}

export function saveCodex(codex: CodexState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(codex));
  } catch {
    /* ignore storage quota/privacy errors */
  }
}

export type CodexCategory =
  | 'relics'
  | 'synergies'
  | 'fantasies'
  | 'catalysts'
  | 'peakMoments'
  | 'weapons'
  | 'enemies'
  | 'affixes'
  | 'bosses'
  | 'events';

let cachedCodex: CodexState | null = null;

export function getCodexSnapshot(): CodexState {
  if (!cachedCodex) {
    cachedCodex = loadCodex();
  }
  return {
    relics: [...cachedCodex.relics],
    synergies: [...cachedCodex.synergies],
    fantasies: [...cachedCodex.fantasies],
    catalysts: [...cachedCodex.catalysts],
    peakMoments: [...cachedCodex.peakMoments],
    weapons: [...cachedCodex.weapons],
    enemies: [...cachedCodex.enemies],
    affixes: [...cachedCodex.affixes],
    bosses: [...cachedCodex.bosses],
    events: [...cachedCodex.events],
    secretRoomsFound: cachedCodex.secretRoomsFound,
  };
}

export function recordCodexDiscovery(category: CodexCategory, id: string): boolean {
  if (!id) return false;
  if (!cachedCodex) {
    cachedCodex = loadCodex();
  }
  const list = cachedCodex[category];
  if (list.includes(id)) return false;
  list.push(id);
  saveCodex(cachedCodex);
  return true;
}

export function recordCodexSecretRoom(): number {
  if (!cachedCodex) {
    cachedCodex = loadCodex();
  }
  cachedCodex.secretRoomsFound += 1;
  saveCodex(cachedCodex);
  return cachedCodex.secretRoomsFound;
}

export function resetCodexCacheForTest(next?: CodexState): void {
  cachedCodex = next ? sanitizeCodex(next) : emptyCodex();
}
