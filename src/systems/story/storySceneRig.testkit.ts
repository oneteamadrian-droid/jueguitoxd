/** Plays the connected acts from the Hub with the real fixed tick. Only for tests. */
import assert from 'node:assert/strict';
import { RunStateMachine } from '../../core/RunStateMachine';
import { World } from '../../core/World';
import type { GameController } from '../../core/GameController';
import { launchExpeditionFromHub, returnToCityHub } from '../../core/controller/controllerHubActions';
import { hostFixedUpdate } from '../../core/controller/controllerLoop';
import { answerRadioComm } from '../../core/controller/controllerRadioComms';
import type { ControllerState } from '../../core/controller/controllerState';
import { enterWorldRegionInController } from '../../core/controller/controllerWorldRegion';
import { enterCityHubInWorld } from '../../core/hub/cityHubSimulation';
import { hasStoryFact, type StoryFactId } from '../../core/narrative/storyFacts';
import { bindCampaignCombatTracker } from '../../core/rpg/contractTracker';
import { createEmptyRpgProfile } from '../../core/rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from '../../core/rpg/rpgPersistence';
import { createDefaultWorldSaveV2, getNarrativeMemory, updateNarrativeMemory, resetWorldSaveV2CacheForTest } from '../../core/save/worldSaveStore';
import type { GameEvents } from '../../core/types';
import { createRunSessionState } from '../../core/world/runStateStore';
import type { CampaignActId } from '../../data/campaignActs';
import { DESCENT_ROOM_IDS, DESCENT_TO, isDescentRoom } from '../../data/descent';
import { EventBus } from '../../engine/EventBus';
import { InputManager } from '../../engine/InputManager';
import { isActFinaleZone } from '../regionActBoss';
import { getActiveWorldRegion, isRegionGateUnlocked } from '../worldRegionRuntime';
import { getStoryMarkers } from './storyBeatDriver';
import type { StoryMarker } from './storyBeatTypes';
import { isStoryTalking } from './storyLinePlayer';

export const DT = 1 / 60;

export interface Rig {
  readonly world: World;
  readonly ctrl: GameController;
  readonly state: ControllerState;
  readonly clears: boolean[];
  readonly said: Set<string>;
  readonly played: string[];
}

function silentPort(over: Record<string, unknown> = {}): unknown {
  return new Proxy(over, { get: (t, k) => (k in t ? t[k as string] : () => undefined) });
}

export function makeRig(seed: string): Rig {
  const world = new World(new EventBus<GameEvents>(2), seed);
  enterCityHubInWorld(world, seed);
  bindCampaignCombatTracker(world);
  const fsm = new RunStateMachine(world.bus, 'hub');
  const state = {
    session: createRunSessionState(), pausedFromPhase: 'playing', roomEntryCheckpoint: null, fxBuffer: [],
    subscribers: new Set(), noticeListeners: new Set(), profileListeners: new Set(), remoteInputs: new Map(),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, squadJoinSent: false, pendingReturn: null },
    scene: { active: null },
    gamepad: { poll: () => false, isDriving: false },
  } as unknown as ControllerState;
  const ctrl: GameController = {
    world, fsm, bus: world.bus, input: new InputManager(),
    loop: silentPort({ timeScale: 1 }),
    camera: silentPort({ computeTargetZoom: () => 1, getAimProjection: () => ({ aimX: 0, aimY: 0, zoom: 1 }) }),
    renderer: silentPort({
      getViewportMetrics: () => ({ width: 1280, height: 720, dpr: 1 }),
      getEffectiveCameraView: () => ({ aimX: 0, aimY: 0, zoom: 1 }),
    }),
    audio: silentPort({ atWorldX: (_x: number, fn: () => void) => fn() }),
    net: silentPort(),
    getSnapshot: () => world.buildHudSnapshot(fsm.phase, false, 0),
    knockRadio: () => answerRadioComm(ctrl, state),
    returnToCityHub: () => returnToCityHub(ctrl, state),
    enterWorldRegion: (...at: [string, string?, string?]) => enterWorldRegionInController(ctrl, state, ...at),
  } as unknown as GameController;
  const clears: boolean[] = [];
  world.bus.on('roomCleared', ({ isBossRoom }) => clears.push(isBossRoom));
  return { world, ctrl, state, clears, said: new Set(), played: [] };
}

const ROADS_WALKED: readonly StoryFactId[] = ['inter.diques.done', 'inter.cal.done', 'inter.pozo.done'];

/** The places between acts are already behind, unless the test asks for them. */
export function withFreshSaves(fn: () => void, roads: readonly StoryFactId[] = ROADS_WALKED): void {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100));
  updateNarrativeMemory({ facts: [...roads] });
  try {
    fn();
  } finally {
    resetWorldSaveV2CacheForTest(null);
    resetRpgProfileCacheForTest(createEmptyRpgProfile());
  }
}

export function tick(rig: Rig, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds / DT); i++) {
    const p = rig.world.player;
    p.hp = p.maxHp;
    hostFixedUpdate(rig.ctrl, rig.state, DT);
    rig.world.updateVisualPools(DT);
    if (rig.world.encounter.bossTaunt) rig.said.add(rig.world.encounter.bossTaunt);
  }
}

/** One step without healing anybody. */
export const tickRaw = (rig: Rig): void => hostFixedUpdate(rig.ctrl, rig.state, DT);

export function place(rig: Rig, x: number, y: number): void {
  const p = rig.world.player;
  p.x = x; p.y = y; p.prevX = x; p.prevY = y; p.vx = 0; p.vy = 0;
}

export const region = (rig: Rig) => getActiveWorldRegion(rig.world)!;
export const has = (fact: Parameters<typeof hasStoryFact>[1]): boolean => hasStoryFact(getNarrativeMemory(), fact);
const keyOf = (m: StoryMarker): string => (m.choiceId ? `${m.beatId}:${m.choiceId}` : m.beatId);

export function listen(rig: Rig): void {
  for (let s = 0; s < 240 && (isStoryTalking(rig.world) || rig.world.encounter.bossTauntTimer > 0); s++) tick(rig, 0.5);
}

export function useMarker(rig: Rig, m: StoryMarker): void {
  rig.played.push(keyOf(m));
  place(rig, m.x, m.y);
  if (m.kind === 'collect') tick(rig, 0.8);
  else if (m.kind === 'hold') {
    rig.ctrl.input.setVirtualInteract(true);
    tick(rig, m.holdSec ? m.holdSec + 0.2 : 1.7);
    rig.ctrl.input.setVirtualInteract(false);
  } else {
    for (let i = 0; i < 2; i++) {
      rig.ctrl.input.setVirtualInteract(true);
      tick(rig, 0.1);
      rig.ctrl.input.setVirtualInteract(false);
      tick(rig, 0.2);
    }
  }
  tick(rig, 0.1);
}

/** Plays everything on offer; of each decision, the option in `picks` or the first that is open. */
export function playMarkers(rig: Rig, picks: readonly string[]): void {
  for (let i = 0; i < 30; i++) {
    listen(rig);
    const open = getStoryMarkers(rig.world).filter((m) => !m.locked && m.beatId !== 'return_home' && !m.beatId.endsWith(':onward'));
    const next = open.find((m) => picks.includes(keyOf(m))) ?? open.find((m) => !open.some((o) => o.beatId === m.beatId && picks.includes(keyOf(o))));
    if (!next) return;
    useMarker(rig, next);
  }
  assert.fail(`scenes never end: ${rig.played.slice(-6).join(', ')}`);
}

export function clearZones(rig: Rig): void {
  const { sector, state } = region(rig);
  for (const z of sector.encounterZones) {
    if (state.clearedZoneIds.includes(z.zoneId)) continue;
    place(rig, z.x + z.width * 0.5, z.y + z.height * 0.5);
    tick(rig, DT);
    if (isActFinaleZone(rig.world, z.zoneId)) return;
    for (let i = 0; i < 400 && !state.clearedZoneIds.includes(z.zoneId); i++) {
      for (const e of [...rig.world.enemies]) if (!e.dying) { e.shield = 0; rig.world.damageEnemy(e, 99999, 1, 0, false); }
      tick(rig, 0.1);
    }
    assert.ok(state.clearedZoneIds.includes(z.zoneId), `${z.zoneId} never clears`);
  }
}

/** Every sector once, through the real gates. The last one is the boss's. */
export function walkAct(rig: Rig, actId: CampaignActId, last: string, picks: readonly string[], onSector?: (id: string) => void, startAct = true): void {
  if (startAct) launchExpeditionFromHub(rig.ctrl, rig.state, actId);
  assert.ok(rig.ctrl.fsm.is('playing'));
  const visited = new Set<string>();
  const visit = (): void => {
    const id = region(rig).sector.id;
    visited.add(id);
    tick(rig, 0.1);
    onSector?.(id);
    playMarkers(rig, picks);
    if (id === last) return;
    clearZones(rig);
    playMarkers(rig, picks);
  };
  visit();
  for (;;) {
    const { region: map, state } = region(rig);
    const queue: string[][] = [[region(rig).sector.id]];
    const seen = new Set(queue[0]);
    const paths: string[][] = [];
    while (queue.length > 0) {
      const path = queue.shift()!;
      const here = path[path.length - 1];
      if (!visited.has(here)) { paths.push(path); continue; }
      for (const g of map.sectorById[here].gates) {
        if (seen.has(g.targetSectorId) || !isRegionGateUnlocked(state, g.lockKey)) continue;
        seen.add(g.targetSectorId);
        queue.push([...path, g.targetSectorId]);
      }
    }
    const ends = (p: string[]): string => p[p.length - 1];
    // The shaft last: it only goes down, and the fire waits for whoever comes out of it.
    const next = paths.find((p) => ends(p) !== last && !isDescentRoom(ends(p))) ?? paths.find((p) => ends(p) !== last) ?? paths[0]
      ?? (region(rig).sector.id === DESCENT_ROOM_IDS[4] ? [DESCENT_ROOM_IDS[4], DESCENT_TO] : undefined);
    if (!next) break;
    for (const target of next.slice(1)) {
      const gate = region(rig).sector.gates.find((g) => g.targetSectorId === target && isRegionGateUnlocked(state, g.lockKey))!;
      place(rig, gate.x + gate.width * 0.5, gate.y + gate.height * 0.5);
      tick(rig, 0.1);
      // Some doors only open with nobody of theirs beside them.
      for (let i = 0; i < 400 && region(rig).sector.id !== target; i++) {
        for (const e of [...rig.world.enemies]) if (!e.dying) rig.world.damageEnemy(e, 99999, 1, 0, false);
        // Cut, or down there they get up again.
        rig.world.runtime.risingCorpses.length = 0;
        place(rig, gate.x + gate.width * 0.5, gate.y + gate.height * 0.5);
        tick(rig, 0.2);
      }
      assert.equal(region(rig).sector.id, target);
    }
    visit();
    if (region(rig).sector.id === last) return;
  }
  assert.fail(`${last} was never reached`);
}
