import assert from 'node:assert/strict';
import test from 'node:test';
import { REYES_FACT_ID } from '../../data/reyes';
import { countCorrections, REPORT_CORRECTED_FACT_ID, REYES_NOTEBOOK_PAGES } from '../../data/reyesNotebook';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import { GameLoop } from '../../engine/GameLoop';
import { InputManager } from '../../engine/InputManager';
import { launchExpeditionFromHub } from '../controller/controllerHubActions';
import { createControllerState } from '../controller/controllerState';
import type { GameController } from '../GameController';
import { RunStateMachine } from '../RunStateMachine';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
  updateNarrativeMemory,
} from '../save/worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from '../save/worldSaveTypes';
import type { GameEvents } from '../types';
import { World } from '../World';
import { createDefaultNarrativeMemory, type NarrativeMemory } from './narrativeMemory';
import {
  canCorrectReport,
  correctReport,
  countLoosePages,
  getOpeningPage,
  hasUnreadPage,
  noteNotebookOuting,
  readNotebookPage,
} from './reyesNotebook';

const SOLO = { netRole: 'solo' } as const;
const GUEST = { netRole: 'client' } as const;

function freshSave(patch: Partial<NarrativeMemory> = {}): void {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  updateNarrativeMemory(patch);
}
const loose = (): number => countLoosePages(getNarrativeMemory());

function makeController(netRole: 'solo' | 'client'): { launch: () => void } {
  const noop = (): void => undefined;
  const bus = new EventBus<GameEvents>(3);
  const world = new World(bus, 'NOTEBOOK');
  world.netRole = netRole;
  const state = createControllerState({} as HTMLCanvasElement, noop, { requested: 'canvas', active: 'canvas', fallbackReason: null });
  const ctrl = {
    bus,
    world,
    fsm: new RunStateMachine(bus, 'hub'),
    camera: new Camera(),
    input: new InputManager(),
    loop: new GameLoop({ onFixedUpdate: noop, onRender: noop }),
    audio: new Proxy({}, { get: () => noop }),
    renderer: { clearRoomCaches: noop, getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }) },
    getSnapshot: () => world.buildHudSnapshot('playing', false, 0),
  } as unknown as GameController;
  return { launch: () => launchExpeditionFromHub(ctrl, state, 'act_1_bastion') };
}

test('no page is loose before she falls; then two, one more per outing and never more than six', () => {
  freshSave();
  assert.equal(loose(), 0);
  noteNotebookOuting(SOLO);
  assert.equal(getNarrativeMemory().notebookOutings, 0, 'outings before her fall do not count');

  freshSave({ facts: [REYES_FACT_ID] });
  assert.equal(loose(), 2);
  for (const expected of [3, 4, 5, 6, 6, 6]) {
    noteNotebookOuting(SOLO);
    assert.equal(loose(), expected);
  }
  for (let i = 0; i < 120; i++) noteNotebookOuting(SOLO);
  assert.equal(getNarrativeMemory().notebookOutings, 99);
});

test('every expedition launched from the Hub counts once, only after her fall and never for a guest', () => {
  freshSave();
  const solo = makeController('solo');
  solo.launch();
  assert.equal(getNarrativeMemory().notebookOutings, 0);

  updateNarrativeMemory({ facts: [REYES_FACT_ID] });
  solo.launch();
  assert.equal(getNarrativeMemory().notebookOutings, 1);
  solo.launch();
  assert.equal(getNarrativeMemory().notebookOutings, 2);
  makeController('client').launch();
  assert.equal(getNarrativeMemory().notebookOutings, 2);
});

test('only loose pages can be read, the count never goes down and the notebook opens at the first unread one', () => {
  freshSave({ facts: [REYES_FACT_ID] });
  const read = (): number => getNarrativeMemory().notebookPagesRead;
  assert.equal(getOpeningPage(getNarrativeMemory()), 0);
  readNotebookPage(SOLO, 2);
  assert.equal(read(), 0, 'a stuck page');
  readNotebookPage(SOLO, 0);
  readNotebookPage(SOLO, 1);
  assert.equal(read(), 2);
  assert.equal(hasUnreadPage(getNarrativeMemory()), false);
  assert.equal(getOpeningPage(getNarrativeMemory()), 1, 'all read: the last loose one');
  readNotebookPage(SOLO, 0);
  assert.equal(read(), 2);
  noteNotebookOuting(SOLO);
  assert.equal(hasUnreadPage(getNarrativeMemory()), true);
  assert.equal(getOpeningPage(getNarrativeMemory()), 2);
});

test('the report is corrected once, and only after reading the six pages', () => {
  freshSave({ facts: [REYES_FACT_ID], notebookOutings: 4 });
  for (let page = 0; page < REYES_NOTEBOOK_PAGES.length; page++) {
    assert.equal(canCorrectReport(getNarrativeMemory()), false);
    assert.equal(correctReport(SOLO), false);
    readNotebookPage(SOLO, page);
  }
  assert.equal(correctReport(SOLO), true);
  assert.equal(correctReport(SOLO), false);
  assert.deepEqual(getNarrativeMemory().facts, [REYES_FACT_ID, REPORT_CORRECTED_FACT_ID]);
});

test('a guest writes nothing', () => {
  freshSave({ facts: [REYES_FACT_ID], notebookOutings: 4, notebookPagesRead: 5 });
  const before = structuredClone(getNarrativeMemory());
  noteNotebookOuting(GUEST);
  readNotebookPage(GUEST, 5);
  assert.deepEqual(getNarrativeMemory(), before);
  updateNarrativeMemory({ notebookPagesRead: 6 });
  assert.equal(correctReport(GUEST), false);
  assert.deepEqual(getNarrativeMemory().facts, [REYES_FACT_ID]);
});

test('a save from before the notebook keeps everything and opens with two pages; broken numbers become 0', () => {
  const m = new Map<string, string>();
  const store: RunSaveStorageLike = {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
  const load = (narrativeMemory: object): NarrativeMemory => {
    store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify({ ...createDefaultWorldSaveV2(10), narrativeMemory }));
    return loadWorldSaveV2(store).narrativeMemory!;
  };
  const known = { facts: [REYES_FACT_ID, 'act1.brun.saved'], knownNames: ['rosa_uran'], savedAllies: ['ilsa'], fallenAllies: ['teo'] };
  const { notebookOutings: _o, notebookPagesRead: _p, ...old } = { ...createDefaultNarrativeMemory(), ...known };
  const loaded = load(old);
  assert.deepEqual(loaded, { ...createDefaultNarrativeMemory(), ...known });
  assert.equal(countLoosePages(loaded), 2);

  for (const bad of ['3', -2, null, {}]) {
    const broken = load({ ...old, notebookOutings: bad, notebookPagesRead: bad });
    assert.equal(broken.notebookOutings, 0);
    assert.equal(broken.notebookPagesRead, 0);
  }
  resetWorldSaveV2CacheForTest(null);
});

test('the pages have the corrections that Reyes and Kael count aloud', () => {
  const corrections = Object.fromEntries(REYES_NOTEBOOK_PAGES.map((p) => [p.id, countCorrections(p)]));
  assert.equal(corrections.kael_report, 4);
  assert.equal(corrections.ilsa_report, 2);
  assert.equal(corrections.first_report, 3);
});
