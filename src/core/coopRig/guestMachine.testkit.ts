/**
 * The guest's machine: a whole game in its own thread, because saves and profile are one per process.
 * It answers one order at a time and only then lets the host go on. Only for tests.
 */
import { type MessagePort, workerData } from 'node:worker_threads';
import { getCityHubState } from '../hub/cityHubState';
import { recordStoryFact } from '../narrative/storyFacts';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { extractSquadLoadoutSnapshot } from '../rpg/squadLoadout';
import { getCachedWorldSaveV2, getNarrativeMemory } from '../save/worldSaveStore';
import { isRainingOn } from '../../systems/corrosiveRain';
import { getStageNow } from '../narrative/sceneDirector';
import { getStageFrame } from '../narrative/stagedScenes';
import { getStoryFigures, getStoryMarkers } from '../../systems/story/storyBeatDriver';
import { clock, FakeSocket, makeMachine, type Machine } from './fakeBrowser.testkit';

/** The code that a test sends travels as text and has no imports of its own: what it may need is here. */
const tools = { extractSquadLoadoutSnapshot, getCachedWorldSaveV2, getCityHubState, getNarrativeMemory, getStageFrame, getStageNow, getStoryFigures, getStoryMarkers, isRainingOn, recordStoryFact, updateCachedRpgProfile };
declare global {
  var tools: GuestTools;
}
export type GuestTools = {
  extractSquadLoadoutSnapshot: typeof extractSquadLoadoutSnapshot;
  getCachedWorldSaveV2: typeof getCachedWorldSaveV2;
  getCityHubState: typeof getCityHubState;
  getNarrativeMemory: typeof getNarrativeMemory;
  getStageFrame: typeof getStageFrame;
  getStageNow: typeof getStageNow;
  getStoryFigures: typeof getStoryFigures;
  getStoryMarkers: typeof getStoryMarkers;
  isRainingOn: typeof isRainingOn;
  recordStoryFact: typeof recordStoryFact;
  updateCachedRpgProfile: typeof updateCachedRpgProfile;
};

export interface GuestOrder {
  readonly kind: 'step' | 'press' | 'release' | 'run' | 'drop';
  readonly clockMs: number;
  /** Frames the server sent since the last order. */
  readonly inbox: readonly string[];
  readonly code?: string;
  readonly source?: string;
  readonly arg?: unknown;
}

export interface GuestAnswer {
  readonly outbox: readonly string[];
  readonly opened: boolean;
  readonly value?: unknown;
  readonly error?: string;
}

const given = workerData as { flag: SharedArrayBuffer; line: MessagePort };
const flag = new Int32Array(given.flag);
// The compiler names inner functions through this helper, and code sent by the test brings the calls along.
(globalThis as unknown as Record<string, unknown>).__name = (fn: unknown) => fn;
globalThis.tools = tools;

let machine: Machine | null = null;
let socket: FakeSocket | null = null;

async function obey(order: GuestOrder): Promise<GuestAnswer> {
  clock.ms = order.clockMs;
  machine ??= makeMachine('GUEST');
  let value: unknown;
  let error: string | undefined;
  try {
    for (const frame of order.inbox) FakeSocket.last?.onmessage?.({ data: frame });
    if (order.kind === 'step') machine.step();
    else if (order.kind === 'press') machine.press(order.code!);
    else if (order.kind === 'release') machine.release(order.code!);
    else if (order.kind === 'drop') FakeSocket.last?.close();
    else value = await (0, eval)(`(${order.source})`)(machine, order.arg);
  } catch (err) {
    error = err instanceof Error ? (err.stack ?? err.message) : String(err);
  }
  await Promise.resolve();
  const opened = FakeSocket.last !== socket;
  socket = FakeSocket.last;
  return { outbox: socket?.sent.splice(0) ?? [], opened, value, ...(error ? { error } : {}) };
}

given.line.on('message', (order: GuestOrder) => {
  void obey(order).then((answer) => {
    given.line.postMessage(answer);
    Atomics.store(flag, 0, 1);
    Atomics.notify(flag, 0);
  });
});
given.line.postMessage('ready');
