/** The least a browser has to be for a whole `GameController` to run in Node. Only for tests. */
import type { WebSocketLike } from '../../engine/net/netReconnect';
import type { IGameRenderer } from '../../renderer/rendererContract';
import { GameController, type MpNotice } from '../GameController';

export const DT = 1 / 60;
export const VIEW = { width: 1280, height: 720 } as const;

type Listener = (ev: unknown) => void;

/** One end of the wire: what this machine sends is picked up by whoever moves the frames. */
export class FakeSocket implements WebSocketLike {
  static last: FakeSocket | null = null;
  public readyState = 0;
  public onopen: Listener | null = null;
  public onmessage: ((ev: { data: unknown }) => void) | null = null;
  public onerror: Listener | null = null;
  public onclose: Listener | null = null;
  public readonly sent: string[] = [];

  constructor(readonly url: string) {
    FakeSocket.last = this;
    queueMicrotask(() => {
      this.readyState = 1;
      this.onopen?.({});
    });
  }

  public send(data: string): void {
    this.sent.push(data);
  }

  public close(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.onclose?.({});
  }
}

/** Time only moves when a machine steps: the limits per second then mean what they mean in a real game. */
export const clock = { ms: 1_700_000_000_000 };

const windowListeners = new Map<string, Set<Listener>>();
let installed = false;

export function installFakeBrowser(): void {
  if (installed) return;
  installed = true;
  const store = new Map<string, string>();
  const target = {
    addEventListener: (type: string, fn: Listener) => {
      const list = windowListeners.get(type) ?? new Set();
      list.add(fn);
      windowListeners.set(type, list);
    },
    removeEventListener: (type: string, fn: Listener) => void windowListeners.get(type)?.delete(fn),
  };
  const fakes: Record<string, unknown> = {
    ...target,
    location: { protocol: 'http:', host: 'localhost:3000', hostname: 'localhost', search: '', href: 'http://localhost:3000/' },
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
    document: { ...target, hidden: false, activeElement: null, documentElement: { style: {} } },
    ResizeObserver: class { observe(): void {} disconnect(): void {} },
    HTMLElement: class {},
    matchMedia: () => ({ matches: false, ...target }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => undefined,
    WebSocket: FakeSocket,
  };
  for (const [key, value] of Object.entries(fakes)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true, writable: true });
  Date.now = () => clock.ms;
  // The music keeps its own beat: it must not keep the test alive when everything else is over.
  const everyBeat = globalThis.setInterval;
  globalThis.setInterval = ((fn: () => void, ms?: number) => everyBeat(fn, ms).unref()) as typeof setInterval;
}

const key = (type: 'keydown' | 'keyup', code: string): void => {
  const ev = { code, repeat: false, target: null, preventDefault: () => undefined };
  for (const fn of [...(windowListeners.get(type) ?? [])]) fn(ev);
};

export interface Machine {
  readonly ctrl: GameController;
  /** Every sound asked of this machine, by the name of its `AudioEngine` method. */
  readonly sounds: string[];
  readonly notices: MpNotice[];
  press(code: string): void;
  release(code: string): void;
  step(): void;
}

export function makeMachine(seed: string): Machine {
  installFakeBrowser();
  const canvas = {
    addEventListener: () => undefined, removeEventListener: () => undefined, style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, ...VIEW }),
  } as unknown as HTMLCanvasElement;
  const renderer = {
    backend: 'canvas', viewportWidth: VIEW.width, viewportHeight: VIEW.height,
    mount: () => undefined, resize: () => undefined, render: () => undefined, clearRoomCaches: () => undefined,
    getViewportMetrics: () => ({ ...VIEW, dpr: 1 }), dispose: () => undefined,
  } as unknown as IGameRenderer;
  const ctrl = new GameController(canvas, seed, { renderer });
  const sounds: string[] = [];
  const notices: MpNotice[] = [];
  ctrl.subscribeNotice((n) => notices.push(n));
  const audio = ctrl.audio as unknown as Record<string, unknown>;
  for (let proto: object = Object.getPrototypeOf(audio); proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (!name.startsWith('play') || typeof audio[name] !== 'function') continue;
      const real = audio[name] as (...args: unknown[]) => unknown;
      audio[name] = (...args: unknown[]) => {
        sounds.push(name);
        return real.apply(ctrl.audio, args);
      };
    }
  }
  return {
    ctrl, sounds, notices,
    press: (code) => key('keydown', code),
    release: (code) => key('keyup', code),
    step: () => void ctrl.loop.stepFrame(DT + 1e-9),
  };
}
