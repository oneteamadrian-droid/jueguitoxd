/**
 * Renderer backend preference & selection precedence:
 * 1. Explicit URL query (`?renderer=canvas|hybrid|gpu|pixi`) always wins. `gpu` is on trial and is never stored.
 * 2. Explicit user toggle persisted in localStorage (`jueguitoxd.rendererPreference`).
 * 3. Default is `'hybrid'`.
 * Automatic fallback to canvas is strictly runtime-only and is NEVER persisted as a latch.
 */
import type { RendererBackendId } from './rendererContract';

export const RENDERER_PREFERENCE_STORAGE_KEY = 'jueguitoxd.rendererPreference';

export type RendererPreferenceSource = 'query' | 'preference' | 'default';

export interface RendererStorageLike {
  getItem(key: string): string | null;
  setItem?(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface PreferredRendererResolution {
  readonly backend: RendererBackendId;
  readonly source: RendererPreferenceSource;
}

function getDefaultStorage(): RendererStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    /* blocked storage */
  }
  return null;
}

/** Returns a backend only when `?renderer=` is explicitly present in `search`; otherwise `null`. */
export function parseExplicitRendererQuery(search?: string | null): RendererBackendId | null {
  if (!search || typeof search !== 'string') return null;
  try {
    const normalized = search.startsWith('?') ? search.slice(1) : search;
    if (!normalized) return null;
    const params = new URLSearchParams(normalized);
    if (!params.has('renderer')) return null;
    const raw = params.get('renderer')?.trim().toLowerCase();
    if (raw === 'gpu') return 'gpu';
    if (raw === 'hybrid' || raw === 'pixi') return 'hybrid';
    return 'canvas';
  } catch {
    return 'canvas';
  }
}

/** Accepts only an explicit `'hybrid'` or `'canvas'` user choice; ignores stale/corrupted values. */
export function sanitizeRendererPreference(raw: unknown): RendererBackendId | null {
  if (raw === 'hybrid' || raw === 'canvas') return raw;
  return null;
}

export function readRendererPreference(storage?: RendererStorageLike | null): RendererBackendId | null {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return null;
  try {
    return sanitizeRendererPreference(store.getItem(RENDERER_PREFERENCE_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Persists an explicit user toggle (never call from automatic WebGL fallback). */
export function writeRendererPreference(
  backend: RendererBackendId,
  storage?: RendererStorageLike | null,
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store?.setItem) return;
  try {
    store.setItem(RENDERER_PREFERENCE_STORAGE_KEY, backend);
  } catch {
    /* ignore storage quota/privacy errors */
  }
}

/**
 * Resolves the requested renderer backend with strict precedence:
 * explicit `?renderer=` query > explicit user preference > default `'hybrid'`.
 */
export function resolvePreferredRendererBackend(options?: {
  readonly search?: string | null;
  readonly storedPreference?: RendererBackendId | null;
  readonly storage?: RendererStorageLike | null;
}): PreferredRendererResolution {
  const explicit = parseExplicitRendererQuery(options?.search);
  if (explicit !== null) return { backend: explicit, source: 'query' };

  const stored =
    options?.storedPreference !== undefined
      ? sanitizeRendererPreference(options.storedPreference)
      : readRendererPreference(options?.storage);
  if (stored !== null) return { backend: stored, source: 'preference' };

  return { backend: 'hybrid', source: 'default' };
}

/** Keeps an explicit `?renderer=` query param aligned when the user toggles renderer in settings. */
export function syncRendererUrlQuery(backend: RendererBackendId): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('renderer')) return;
    if (backend === 'hybrid') url.searchParams.delete('renderer');
    else url.searchParams.set('renderer', backend);
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  } catch {
    /* ignore restricted history environments */
  }
}
