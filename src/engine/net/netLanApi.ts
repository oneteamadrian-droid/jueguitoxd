import type { NetworkInfo } from '../../core/types';

export interface LanNetworkInfo extends NetworkInfo {
  bindHost?: string;
  lanEnabled?: boolean;
  canToggleLan?: boolean;
}

export interface DesktopLanStatus {
  embedded: boolean;
  bindHost: string;
  lanEnabled: boolean;
  canToggleLan: boolean;
  port: number;
  lanAddresses: string[];
}

export interface DesktopLanBridge {
  getLanStatus: () => Promise<DesktopLanStatus>;
  setLanEnabled: (enabled: boolean) => Promise<DesktopLanStatus>;
}

export function getDesktopLanBridge(): DesktopLanBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as { desktopLan?: DesktopLanBridge }).desktopLan;
  if (!candidate || typeof candidate.getLanStatus !== 'function' || typeof candidate.setLanEnabled !== 'function') {
    return null;
  }
  return candidate;
}

export async function pingServerHttp(
  httpBase: string,
  fallbackMaxPlayers: number,
): Promise<{ ok: boolean; maxPlayers: number }> {
  try {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${httpBase}/api/health`, { cache: 'no-store', signal: controller.signal });
    globalThis.clearTimeout(timer);
    if (!res.ok) return { ok: false, maxPlayers: 0 };
    const data = (await res.json()) as { ok?: boolean; maxPlayersPerRoom?: number };
    return { ok: Boolean(data.ok), maxPlayers: data.maxPlayersPerRoom ?? fallbackMaxPlayers };
  } catch {
    return { ok: false, maxPlayers: 0 };
  }
}

export async function fetchRoomsHttp<T>(httpBase: string, mode?: 'lan' | 'online'): Promise<T[]> {
  try {
    const qs = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    const res = await fetch(`${httpBase}/api/rooms${qs}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: T[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export async function fetchNetworkInfoHttp<T extends LanNetworkInfo = LanNetworkInfo>(
  httpBase: string,
): Promise<T | null> {
  const bridge = httpBase === '' ? getDesktopLanBridge() : null;
  try {
    const res = await fetch(`${httpBase}/api/network-info`, { cache: 'no-store' });
    if (res.ok) {
      return (await res.json()) as T;
    }
  } catch {
    // Fall through to Electron desktop bridge fallback when available
  }
  if (bridge) {
    try {
      const status = await bridge.getLanStatus();
      return {
        port: status.port,
        lanAddresses: status.lanAddresses,
        originHint: `http://127.0.0.1:${status.port}`,
        bindHost: status.bindHost,
        lanEnabled: status.lanEnabled,
        canToggleLan: status.canToggleLan,
      } as T;
    } catch {
      return null;
    }
  }
  return null;
}

export async function setLocalLanModeHttp(httpBase: string, enabled: boolean): Promise<LanNetworkInfo | null> {
  const bridge = httpBase === '' ? getDesktopLanBridge() : null;
  if (bridge) {
    try {
      const status = await bridge.setLanEnabled(enabled);
      return {
        port: status.port,
        lanAddresses: status.lanAddresses,
        originHint: `http://127.0.0.1:${status.port}`,
        bindHost: status.bindHost,
        lanEnabled: status.lanEnabled,
        canToggleLan: status.canToggleLan,
      };
    } catch {
      // Fall back to loopback HTTP endpoint
    }
  }
  try {
    const res = await fetch(`${httpBase}/api/lan-mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as LanNetworkInfo;
    // Wait briefly for the embedded server to complete its host rebind on 0.0.0.0 <-> 127.0.0.1.
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => globalThis.setTimeout(r, 25));
      const refreshed = await fetchNetworkInfoHttp<LanNetworkInfo>(httpBase);
      if (refreshed && Boolean(refreshed.lanEnabled) === enabled) {
        return refreshed;
      }
    }
    return {
      port: data.port,
      lanAddresses: Array.isArray(data.lanAddresses) ? data.lanAddresses : [],
      originHint: data.originHint ?? `http://127.0.0.1:${data.port}`,
      bindHost: data.bindHost,
      lanEnabled: Boolean(data.lanEnabled),
      canToggleLan: Boolean(data.canToggleLan),
    };
  } catch {
    return null;
  }
}
