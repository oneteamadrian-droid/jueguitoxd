/**
 * Zero-Dependency Steam/Electron & Capacitor Android Platform Bridge:
 * - Clean runtime detection (`web` | `electron_steam` | `capacitor_android`) via optional typed globals.
 * - Steam achievement forwarding, Rich Presence updates & optional Cloud Save sync hook.
 * - Capacitor Android hardware Back button (closes topmost modal before pause) & background lifecycle hook.
 * Pure TypeScript with zero new npm dependencies and strict typing.
 */
import type { WorldSaveV2 } from '../save/worldSaveTypes';

export type PlatformRuntimeKind = 'web' | 'electron_steam' | 'capacitor_android';

export interface RichPresencePayload {
  readonly regionId: string;
  readonly sectorId: string;
  readonly crucibleLevel: number;
  readonly partySize: number;
}

export interface SteamBridgeLike {
  unlockAchievement?: (achievementId: string) => void | Promise<unknown>;
  setRichPresence?: (payload: RichPresencePayload) => void | Promise<unknown>;
  cloudSaveSync?: (save: WorldSaveV2) => void | Promise<unknown>;
}

export interface ElectronApiLike {
  isElectron?: boolean;
  cloudSaveSync?: (save: WorldSaveV2) => void | Promise<unknown>;
  setRichPresence?: (payload: RichPresencePayload) => void | Promise<unknown>;
}

export interface CapacitorListenerHandle {
  remove?: () => void | Promise<unknown>;
}

export interface CapacitorAppPluginLike {
  addListener?: (
    eventName: 'backButton' | 'appStateChange',
    listener: (ev: { isActive?: boolean; canGoBack?: boolean }) => void,
  ) => CapacitorListenerHandle | Promise<CapacitorListenerHandle>;
}

export interface CapacitorLike {
  getPlatform?: () => string;
  isNativePlatform?: () => boolean;
  Plugins?: {
    App?: CapacitorAppPluginLike;
  };
}

export interface PlatformGlobalLike {
  steamBridge?: SteamBridgeLike;
  electronAPI?: ElectronApiLike;
  Capacitor?: CapacitorLike;
}

function resolveScope(scope?: PlatformGlobalLike): PlatformGlobalLike | null {
  if (scope) return scope;
  if (typeof window !== 'undefined') return window as PlatformGlobalLike;
  return null;
}

/** Detects active host shell cleanly without external dependencies. */
export function detectPlatformRuntime(scope?: PlatformGlobalLike): PlatformRuntimeKind {
  const s = resolveScope(scope);
  if (!s) return 'web';
  const cap = s.Capacitor;
  if (cap) {
    const plat = typeof cap.getPlatform === 'function' ? cap.getPlatform() : undefined;
    if (plat === 'android') return 'capacitor_android';
    if (typeof cap.isNativePlatform === 'function' && cap.isNativePlatform() && plat !== 'ios') {
      return 'capacitor_android';
    }
  }
  if (s.steamBridge || s.electronAPI) return 'electron_steam';
  return 'web';
}

/** Forwards an unlocked achievement ID to `window.steamBridge.unlockAchievement` when present. */
export function forwardSteamAchievement(achievementId: string, scope?: PlatformGlobalLike): boolean {
  const s = resolveScope(scope);
  if (!s || detectPlatformRuntime(s) === 'capacitor_android') return false;
  const bridge = s.steamBridge;
  if (!bridge || typeof bridge.unlockAchievement !== 'function') return false;
  try {
    void bridge.unlockAchievement(achievementId);
    return true;
  } catch {
    return false;
  }
}

/** Updates Steam/Electron Rich Presence with current region, sector, crucible level & party size. */
export function setPlatformRichPresence(
  payload: RichPresencePayload,
  scope?: PlatformGlobalLike,
): boolean {
  const s = resolveScope(scope);
  if (!s) return false;
  const clean: RichPresencePayload = {
    regionId: String(payload.regionId).slice(0, 64),
    sectorId: String(payload.sectorId).slice(0, 64),
    crucibleLevel: Math.max(0, Math.floor(Number.isFinite(payload.crucibleLevel) ? payload.crucibleLevel : 0)),
    partySize: Math.max(1, Math.floor(Number.isFinite(payload.partySize) ? payload.partySize : 1)),
  };
  let sent = false;
  try {
    if (typeof s.steamBridge?.setRichPresence === 'function') {
      void s.steamBridge.setRichPresence(clean);
      sent = true;
    } else if (typeof s.electronAPI?.setRichPresence === 'function') {
      void s.electronAPI.setRichPresence(clean);
      sent = true;
    }
  } catch {
    return false;
  }
  return sent;
}

/** Optional cloud save sync hook invoked whenever `WorldSaveV2` is persisted. */
export function syncPlatformCloudSave(save: WorldSaveV2, scope?: PlatformGlobalLike): boolean {
  const s = resolveScope(scope);
  if (!s) return false;
  try {
    if (typeof s.steamBridge?.cloudSaveSync === 'function') {
      void s.steamBridge.cloudSaveSync(save);
      return true;
    }
    if (typeof s.electronAPI?.cloudSaveSync === 'function') {
      void s.electronAPI.cloudSaveSync(save);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export interface CapacitorLifecycleHandlers {
  readonly closeTopModal: () => boolean;
  readonly togglePause: () => void;
  readonly pauseAndFlushOnBackground: () => void;
}

/** Binds Capacitor Android hardware Back button & background `appStateChange` lifecycle hooks. */
export function bindCapacitorAndroidLifecycle(
  handlers: CapacitorLifecycleHandlers,
  scope?: PlatformGlobalLike,
): () => void {
  const appPlugin = resolveScope(scope)?.Capacitor?.Plugins?.App;
  if (!appPlugin || typeof appPlugin.addListener !== 'function') {
    return () => undefined;
  }

  const handles: CapacitorListenerHandle[] = [];
  let disposed = false;

  const track = (maybeHandle: CapacitorListenerHandle | Promise<CapacitorListenerHandle>): void => {
    if (maybeHandle && typeof (maybeHandle as Promise<CapacitorListenerHandle>).then === 'function') {
      void (maybeHandle as Promise<CapacitorListenerHandle>).then((h) => {
        if (disposed) void h?.remove?.();
        else if (h) handles.push(h);
      });
    } else if (maybeHandle) {
      handles.push(maybeHandle as CapacitorListenerHandle);
    }
  };

  try {
    track(
      appPlugin.addListener('backButton', () => {
        if (!handlers.closeTopModal()) {
          handlers.togglePause();
        }
      }),
    );
    track(
      appPlugin.addListener('appStateChange', (ev) => {
        if (ev && ev.isActive === false) {
          handlers.pauseAndFlushOnBackground();
        }
      }),
    );
  } catch {
    /* ignore broken native bridge */
  }

  return () => {
    disposed = true;
    for (let i = 0; i < handles.length; i++) {
      try {
        void handles[i].remove?.();
      } catch {
        /* ignore */
      }
    }
    handles.length = 0;
  };
}
