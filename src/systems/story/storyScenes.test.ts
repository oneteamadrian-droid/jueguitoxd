/**
 * Acts 2 to 5 walked from the Hub with the real fixed tick: every scene must be reachable, playable by standing or
 * holding [E] on its mark, and the act must end with its own boss.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { RunStateMachine } from '../../core/RunStateMachine';
import { World } from '../../core/World';
import type { GameController } from '../../core/GameController';
import { launchExpeditionFromHub, returnToCityHub } from '../../core/controller/controllerHubActions';
import { hostFixedUpdate } from '../../core/controller/controllerLoop';
import type { ControllerState } from '../../core/controller/controllerState';
import { interactWorldRegionInController } from '../../core/controller/controllerWorldRegion';
import { enterCityHubInWorld } from '../../core/hub/cityHubSimulation';
import { hasStoryFact } from '../../core/narrative/storyFacts';
import { bindCampaignCombatTracker } from '../../core/rpg/contractTracker';
import { createEmptyRpgProfile } from '../../core/rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from '../../core/rpg/rpgPersistence';
import { applyRunSuspendSave, captureRunSuspendSave } from '../../core/save/runSaveSerializer';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../../core/save/worldSaveStore';
import type { GameEvents } from '../../core/types';
import { createRunSessionState } from '../../core/world/runStateStore';
import type { CampaignActId } from '../../data/campaignActs';
import { EventBus } from '../../engine/EventBus';
import { InputManager } from '../../engine/InputManager';
import { isActFinaleZone } from '../regionActBoss';
import { getActiveWorldRegion, isRegionGateUnlocked } from '../worldRegionRuntime';
import { getStoryMarkers } from './storyBeatDriver';
import type { StoryMarker } from './storyBeatTypes';
import { isStoryTalking } from './storyLinePlayer';

const DT = 1 / 60;

interface Rig {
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

function makeRig(seed: string): Rig {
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
    returnToCityHub: () => returnToCityHub(ctrl, state),
  } as unknown as GameController;
  const clears: boolean[] = [];
  world.bus.on('roomCleared', ({ isBossRoom }) => clears.push(isBossRoom));
  return { world, ctrl, state, clears, said: new Set(), played: [] };
}

function withFreshSaves(fn: () => void): void {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100));
  try {
    fn();
  } finally {
    resetWorldSaveV2CacheForTest(null);
    resetRpgProfileCacheForTest(createEmptyRpgProfile());
  }
}

function tick(rig: Rig, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds / DT); i++) {
    const p = rig.world.player;
    p.hp = p.maxHp;
    hostFixedUpdate(rig.ctrl, rig.state, DT);
    rig.world.updateVisualPools(DT);
    if (rig.world.encounter.bossTaunt) rig.said.add(rig.world.encounter.bossTaunt);
  }
}

function place(rig: Rig, x: number, y: number): void {
  const p = rig.world.player;
  p.x = x; p.y = y; p.prevX = x; p.prevY = y; p.vx = 0; p.vy = 0;
}

const region = (rig: Rig) => getActiveWorldRegion(rig.world)!;
const has = (fact: Parameters<typeof hasStoryFact>[1]): boolean => hasStoryFact(getNarrativeMemory(), fact);
const keyOf = (m: StoryMarker): string => (m.choiceId ? `${m.beatId}:${m.choiceId}` : m.beatId);

function listen(rig: Rig): void {
  for (let s = 0; s < 240 && (isStoryTalking(rig.world) || rig.world.encounter.bossTauntTimer > 0); s++) tick(rig, 0.5);
}

function useMarker(rig: Rig, m: StoryMarker): void {
  rig.played.push(keyOf(m));
  place(rig, m.x, m.y);
  if (m.kind === 'collect') tick(rig, 0.8);
  else if (m.kind === 'hold') {
    rig.ctrl.input.setVirtualInteract(true);
    tick(rig, 1.7);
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
function playMarkers(rig: Rig, picks: readonly string[]): void {
  for (let i = 0; i < 30; i++) {
    listen(rig);
    const open = getStoryMarkers(rig.world).filter((m) => !m.locked && m.beatId !== 'return_home');
    const next = open.find((m) => picks.includes(keyOf(m))) ?? open.find((m) => !open.some((o) => o.beatId === m.beatId && picks.includes(keyOf(o))));
    if (!next) return;
    useMarker(rig, next);
  }
  assert.fail(`scenes never end: ${rig.played.slice(-6).join(', ')}`);
}

function clearZones(rig: Rig): void {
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
function walkAct(rig: Rig, actId: CampaignActId, last: string, picks: readonly string[], onSector?: (id: string) => void): void {
  launchExpeditionFromHub(rig.ctrl, rig.state, actId);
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
    const next = paths.find((p) => p[p.length - 1] !== last) ?? paths[0];
    if (!next) break;
    for (const target of next.slice(1)) {
      const gate = region(rig).sector.gates.find((g) => g.targetSectorId === target && isRegionGateUnlocked(state, g.lockKey))!;
      place(rig, gate.x + gate.width * 0.5, gate.y + gate.height * 0.5);
      tick(rig, 0.1);
      assert.equal(region(rig).sector.id, target);
    }
    visit();
    if (region(rig).sector.id === last) return;
  }
  assert.fail(`${last} was never reached`);
}

function finishAct(rig: Rig, actId: CampaignActId, archetype: string, recognise: boolean): void {
  clearZones(rig);
  const { world, ctrl } = rig;
  const boss = world.getLivingBoss();
  assert.equal(boss?.bossArchetype, archetype);
  listen(rig);
  const hit = (hp: number): void => {
    boss!.shield = 0;
    boss!.phaseTransitionTimer = 0;
    boss!.hp = Math.max(1, hp + 1);
    world.damageEnemy(boss!, hp <= 0 ? 9999 : 1, 1, 0, false);
  };
  for (const ratio of [0.6, 0.3]) { hit(Math.round(boss!.maxHp * ratio)); tick(rig, 1.3); }
  assert.equal(boss!.bossPhase, 3);
  hit(0);
  if (recognise) {
    assert.ok(!boss!.dying, 'the last blow waits for a decision');
    place(rig, boss!.x + 50, boss!.y);
    ctrl.input.setVirtualInteract(true);
    tick(rig, 4);
    ctrl.input.setVirtualInteract(false);
  }
  for (let i = 0; i < 60 && !region(rig).state.clearedZoneIds.includes(region(rig).sector.encounterZones.at(-1)!.zoneId); i++) {
    for (const e of [...world.enemies]) if (!e.dying) { e.shield = 0; world.damageEnemy(e, 99999, 1, 0, false); }
    tick(rig, 0.25);
  }
  assert.equal(rig.clears.filter(Boolean).length, 1, 'one boss clear, announced once');
  const cs = world.rpgProfile.campaignState!;
  assert.ok(cs.completedActIds.includes(actId));
  assert.ok(cs.actBossesDefeated.includes(archetype));
  assert.equal(world.getLivingBoss(), null);
  assert.ok(ctrl.getSnapshot().storyVoice?.text, 'the closing words are on screen without a boss');
  listen(rig);
  tick(rig, 0.1);
  const home = getStoryMarkers(world).find((m) => m.beatId === 'return_home');
  assert.ok(home, `a way home · ${ctrl.fsm.phase} ${world.upgradeMode} ${isStoryTalking(world)} ${world.encounter.bossTauntTimer} ${world.encounter.bossTaunt}`);
  useMarker(rig, home);
  assert.ok(ctrl.fsm.is('hub'));
}

test('Act 2: papers, joke, Korvus, Gallery Nine and the forge with another source, and Olmedo recognised', () => {
  withFreshSaves(() => {
    const rig = makeRig('SCENES_A2');
    walkAct(rig, 'act_2_crucible', 'architect_forge_arena', ['gallery_nine:tell_joke', 'fire:rekindled']);
    for (const fact of ['act2.nadir.joined', 'act2.yield.found', 'act2.joke.found', 'act2.rian.rested', 'act2.forge.rekindled'] as const) {
      assert.ok(has(fact), `${fact} · played ${rig.played.join(', ')}`);
    }
    finishAct(rig, 'act_2_crucible', 'sigil_oracle', true);
    assert.ok(has('act2.olmedo.rested'));
  });
});

test('Act 2: the other two ways out of the fire', () => {
  for (const pick of ['burning', 'doused'] as const) {
    withFreshSaves(() => {
      const rig = makeRig(`SCENES_A2_${pick}`);
      walkAct(rig, 'act_2_crucible', 'architect_forge_arena', ['gallery_nine:finish', `fire:${pick}`]);
      assert.ok(has(pick === 'burning' ? 'act2.forge.burning' : 'act2.forge.doused'));
      assert.ok(has('act2.rian.finished'));
    });
  }
});

test('Act 3: Anhel, Veyra, Mara, the nine minutes, the mirror, the list and Nera, and the Sovereign at the end', () => {
  withFreshSaves(() => {
    const rig = makeRig('SCENES_A3');
    walkAct(rig, 'act_3_veil', 'sovereign_spire_arena', ['nine_minutes:sit_with_osvaldo', 'nera_decision:rested', 'seren_list:tell'], (id) => {
      if (id !== 'phase_cloister') return;
      const node = region(rig).sector.interactables.find((n) => n.nodeId === 'vs2_v3_event')!;
      place(rig, node.x, node.y);
      assert.equal(interactWorldRegionInController(rig.ctrl, rig.state), true);
    });
    for (const fact of ['act3.anhel.joined', 'act3.mara.confessed', 'act3.echo.revealed', 'act3.nera.rested', 'act3.seren.told'] as const) {
      assert.ok(has(fact), `${fact} · played ${rig.played.join(', ')}`);
    }
    for (const scene of ['rehearsal', 'veyra', 'nine_minutes:sit_with_osvaldo']) assert.ok(rig.played.includes(scene), rig.played.join(', '));
    finishAct(rig, 'act_3_veil', 'glass_sovereign', false);
  });
});

test('Act 4: warnings believed, Leal spared, eight memories and the watch relieved, and Ada recognised', () => {
  withFreshSaves(() => {
    const rig = makeRig('SCENES_A4');
    walkAct(rig, 'act_4_ashes', 'cenizas_l6_deposito', ['los_nueve_decision:relieved']);
    for (const fact of ['act4.echo.believed', 'act4.leal.spared', 'act4.kael.confessed', 'act4.watch.relieved'] as const) {
      assert.ok(has(fact), `${fact} · played ${rig.played.join(', ')}`);
    }
    assert.ok(rig.played.includes('valve_bypass:bypass'));
    finishAct(rig, 'act_4_ashes', 'cinder_seraph', true);
    assert.ok(has('act4.ada.rested'));
  });
});

test('Act 5: Ishune freed in time, the tape, Marga, the seats, and Voss at the head of the table', () => {
  withFreshSaves(() => {
    const rig = makeRig('SCENES_A5');
    walkAct(rig, 'act_5_throne', 'trono_l5_la_mesa', []);
    for (const fact of ['act5.ishune.freed', 'act5.tape.found'] as const) assert.ok(has(fact), `${fact} · played ${rig.played.join(', ')}`);
    assert.ok(rig.played.includes('marga') && rig.played.some((p) => p.startsWith('chair_')), rig.played.join(', '));
    finishAct(rig, 'act_5_throne', 'abyss_architect', false);
  });
});

test('Act 1 has no marks, and a resumed run does not say its old lines again', () => {
  withFreshSaves(() => {
    const act1 = makeRig('SCENES_A1');
    launchExpeditionFromHub(act1.ctrl, act1.state, 'act_1_bastion');
    tick(act1, 1);
    assert.equal(getStoryMarkers(act1.world).length, 0);

    const rig = makeRig('SCENES_SAVE');
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_4_ashes');
    tick(rig, 0.5);
    listen(rig);
    assert.ok(rig.said.size > 0);
    const save = captureRunSuspendSave(rig.world, rig.state.session, 'room_entry');
    const again = makeRig('SCENES_SAVE_2');
    applyRunSuspendSave(again.world, save!, again.state.session);
    again.ctrl.fsm.forceSet('playing');
    tick(again, 3);
    for (const line of again.said) assert.ok(!rig.said.has(line), line);
  });
});
