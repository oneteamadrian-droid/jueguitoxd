/**
 * Act 1 finale played end to end without a browser: launched from the Hub, walked gate by gate with the real fixed
 * tick. No test here creates the Centinela: she must come from her own zone.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACT1_MONTES_RULES } from '../../data/act1CentinelaData';
import { EventBus } from '../../engine/EventBus';
import { InputManager } from '../../engine/InputManager';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { areRegionDoorsHeld } from '../../systems/regionRoomFight';
import type { GameController } from '../GameController';
import { RunStateMachine } from '../RunStateMachine';
import { World } from '../World';
import { enterCityHubInWorld } from '../hub/cityHubSimulation';
import { hasStoryFact, recordStoryFact } from '../narrative/storyFacts';
import { createEmptyRpgProfile } from '../rpg/rpgCharacter';
import { resetRpgProfileCacheForTest } from '../rpg/rpgPersistence';
import { captureRunSuspendSave } from '../save/runSaveSerializer';
import { saveRunSuspendSave } from '../save/runSaveStorage';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../save/worldSaveStore';
import type { EnemyEntity, GameEvents } from '../types';
import { createRunSessionState } from '../world/runStateStore';
import { setBastionActiveRegionOverride } from '../worldRegion/bastionAct1Loader';
import { bindCampaignCombatTracker } from '../rpg/contractTracker';
import { launchExpeditionFromHub, returnToCityHub } from './controllerHubActions';
import { hostFixedUpdate } from './controllerLoop';
import { resumeSuspendedRun } from './controllerSaveActions';
import type { ControllerState } from './controllerState';
import { interactWorldRegionInController } from './controllerWorldRegion';

const DT = 1 / 60;
const ANTESALA = 'bastion_b4_antesala_monolito';
const NUCLEO = 'bastion_b4_nucleo_monolito';
const ZONE = 'bz_b4_centinela';

interface Rig {
  readonly world: World;
  readonly ctrl: GameController;
  readonly state: ControllerState;
  readonly clears: boolean[];
}

function memStorage(): RunSaveStorageLike {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

/** Audio, renderer and network are outside these tests: any call on them does nothing. */
function silentPort(over: Record<string, unknown> = {}): unknown {
  return new Proxy(over, { get: (t, k) => (k in t ? t[k as string] : () => undefined) });
}

function makeRig(seed: string): Rig {
  const world = new World(new EventBus<GameEvents>(2), seed);
  enterCityHubInWorld(world, seed);
  bindCampaignCombatTracker(world);
  const fsm = new RunStateMachine(world.bus, 'hub');
  const state = {
    session: createRunSessionState(),
    pausedFromPhase: 'playing',
    roomEntryCheckpoint: null,
    fxBuffer: [],
    subscribers: new Set(),
    noticeListeners: new Set(),
    profileListeners: new Set(),
    remoteInputs: new Map(),
    radio: { playedThisRun: [], lastCommId: null, echoSignalSent: false, squadJoinSent: false, pendingReturn: null },
    scene: { active: null },
    gamepad: { poll: () => false, isDriving: false },
  } as unknown as ControllerState;
  const ctrl: GameController = {
    world,
    fsm,
    bus: world.bus,
    input: new InputManager(),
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
  return { world, ctrl, state, clears };
}

function withFreshSaves(fn: () => void): void {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100));
  setBastionActiveRegionOverride(null);
  try {
    fn();
  } finally {
    setBastionActiveRegionOverride(null);
    resetWorldSaveV2CacheForTest(null);
    resetRpgProfileCacheForTest(createEmptyRpgProfile());
  }
}

function tick(rig: Rig, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds / DT); i++) {
    const p = rig.world.player;
    p.hp = p.maxHp;
    hostFixedUpdate(rig.ctrl, rig.state, DT);
  }
}

function place(rig: Rig, x: number, y: number): void {
  const p = rig.world.player;
  p.x = x; p.y = y; p.prevX = x; p.prevY = y; p.vx = 0; p.vy = 0;
}

const sectorOf = (rig: Rig) => getActiveWorldRegion(rig.world)!.sector;
const nodeOf = (rig: Rig, id: string) => sectorOf(rig).interactables.find((n) => n.nodeId === id)!;
const bosses = (rig: Rig): EnemyEntity[] => rig.world.enemies.filter((e) => e.isBoss && !e.dying);

function pressE(rig: Rig, nodeId: string): boolean {
  const n = nodeOf(rig, nodeId);
  place(rig, n.x, n.y);
  return interactWorldRegionInController(rig.ctrl, rig.state);
}

/** The doors only open once the fight of the room is won. */
function winRoom(rig: Rig): void {
  tick(rig, DT);
  for (let i = 0; i < 400 && areRegionDoorsHeld(rig.world); i++) {
    for (const e of [...rig.world.enemies]) if (!e.dying) { e.shield = 0; rig.world.damageEnemy(e, 99999, 1, 0, false); }
    tick(rig, 0.1);
  }
  assert.equal(areRegionDoorsHeld(rig.world), false, `${sectorOf(rig).id} never opens`);
}

/** Launches Act 1 and crosses real gates (shortest open path) until `target`. */
function travelTo(rig: Rig, target: string): void {
  const region = getActiveWorldRegion(rig.world)!.region;
  const from = sectorOf(rig).id;
  const queue: string[][] = [[from]];
  const seen = new Set([from]);
  let path: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const last = cur[cur.length - 1];
    if (last === target) { path = cur; break; }
    for (const g of region.sectorById[last].gates) {
      if (g.lockKey || seen.has(g.targetSectorId)) continue;
      seen.add(g.targetSectorId);
      queue.push([...cur, g.targetSectorId]);
    }
  }
  assert.ok(path.length > 1 || from === target, `no open path to ${target}`);
  for (const next of path.slice(1)) {
    winRoom(rig);
    const gate = sectorOf(rig).gates.find((g) => g.targetSectorId === next && !g.lockKey)!;
    place(rig, gate.x + gate.width * 0.5, gate.y + gate.height * 0.5);
    tick(rig, DT);
    assert.equal(sectorOf(rig).id, next, `gate to ${next}`);
  }
}

function launchTo(rig: Rig, target: string): void {
  launchExpeditionFromHub(rig.ctrl, rig.state, 'act_1_bastion');
  assert.ok(rig.ctrl.fsm.is('playing'));
  travelTo(rig, target);
}

function startFight(rig: Rig): EnemyEntity {
  const z = sectorOf(rig).encounterZones.find((e) => e.zoneId === ZONE)!;
  place(rig, z.x + 40, z.y + z.height * 0.5);
  tick(rig, DT);
  assert.equal(bosses(rig).length, 1);
  assert.equal(rig.world.enemies.length, 1, 'no squad and no mini-boss beside her');
  const boss = bosses(rig)[0];
  assert.equal(boss.bossArchetype, 'iron_warden');
  return boss;
}

function hit(rig: Rig, boss: EnemyEntity, toHp: number): void {
  boss.shield = 0;
  boss.phaseTransitionTimer = 0;
  boss.hp = Math.max(1, toHp + 1);
  rig.world.damageEnemy(boss, toHp <= 0 ? 9999 : 1, 1, 0, false);
}

/** Through her three phases until the last blow. */
function bringDown(rig: Rig, boss: EnemyEntity): void {
  const phases: number[] = [boss.bossPhase];
  for (const ratio of [0.6, 0.3]) {
    hit(rig, boss, Math.round(boss.maxHp * ratio));
    tick(rig, 1.3);
    phases.push(boss.bossPhase);
  }
  assert.deepEqual(phases, [1, 2, 3]);
  boss.phaseTransitionTimer = 0;
  hit(rig, boss, 0);
}

function assertActClosed(rig: Rig): void {
  const { world, ctrl } = rig;
  assert.ok(world.runtime.worldRegion!.clearedZoneIds.includes(ZONE));
  assert.equal(rig.clears.filter(Boolean).length, 1, 'one boss clear, announced once');
  const cs = world.rpgProfile.campaignState!;
  assert.ok(cs.completedActIds.includes('act_1_bastion'));
  assert.ok(cs.unlockedActIds.includes('act_2_crucible'));
  assert.ok(cs.actBossesDefeated.includes('iron_warden'));

  // Out and back in: she is gone for the rest of the run.
  travelTo(rig, ANTESALA);
  travelTo(rig, NUCLEO);
  const z = sectorOf(rig).encounterZones[0];
  place(rig, z.x + z.width * 0.5, z.y + z.height * 0.5);
  tick(rig, 0.5);
  assert.equal(rig.world.enemies.length, 0);

  assert.equal(pressE(rig, 'bastion_b4_return_amarra'), true);
  assert.ok(ctrl.fsm.is('hub'));
  assert.equal(world.runtime.worldRegion, null);
  assert.ok(world.rpgProfile.campaignState!.expeditionLog.some((l) => l.actId === 'act_1_bastion' && l.outcome === 'victory'));
}

test('Orden 9 is read with [E] or by standing beside it, and no random event opens in the finale sectors', () => {
  for (const mode of ['key', 'proximity'] as const) {
    withFreshSaves(() => {
      const rig = makeRig(`ORDEN9_${mode}`);
      launchTo(rig, ANTESALA);
      const node = nodeOf(rig, 'bastion_b4_orden_9');
      const plaque = rig.world.runtime.act1Montes!.plaque!;
      assert.deepEqual([plaque.x, plaque.y], [node.x, node.y]);
      assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.montes.known'), false);
      if (mode === 'key') {
        assert.equal(pressE(rig, 'bastion_b4_orden_9'), true);
      } else {
        place(rig, node.x + 30, node.y);
        tick(rig, ACT1_MONTES_RULES.plaqueHoldSec + 0.1);
      }
      assert.equal(hasStoryFact(getNarrativeMemory(), 'act1.montes.known'), true);
      assert.equal(rig.world.runtime.decisions?.activeModal ?? null, null);

      travelTo(rig, NUCLEO);
      assert.equal(pressE(rig, 'bastion_b4_consola_montes'), false);
      assert.equal(rig.world.runtime.decisions?.activeModal ?? null, null);
    });
  }
});

test('Relevarla: closes the zone as a boss room, completes Act 1 and opens the way back', () => {
  withFreshSaves(() => {
    const rig = makeRig('RELEVO');
    launchTo(rig, ANTESALA);
    pressE(rig, 'bastion_b4_orden_9');
    travelTo(rig, NUCLEO);
    // Brun's lure makes her call a Portavoz in phase 2: relieving her must not leave him blocking the exit.
    recordStoryFact(rig.world, 'act1.brun.lure');
    const boss = startFight(rig);
    const hud = rig.world.buildHudSnapshot('playing', false, 0).boss!;
    assert.equal(hud.archetype, 'iron_warden');
    assert.ok(hud.maxHp > 0);
    assert.equal(pressE(rig, 'bastion_b4_return_amarra'), false, 'the exit waits for the end of the fight');

    const drops: number[] = [];
    rig.world.bus.on('roomCleared', () => drops.push(...rig.world.pickups.filter((p) => p.kind === 'shard').map((p) => p.value)));
    const scoreBefore = rig.world.score;
    bringDown(rig, boss);
    assert.equal(boss.dying, false, 'she stands at the threshold');
    assert.ok(rig.world.enemies.some((e) => e.archetype === 'resonante_portavoz' && !e.dying));
    place(rig, boss.x + 60, boss.y);
    rig.ctrl.input.setVirtualInteract(true);
    tick(rig, ACT1_MONTES_RULES.reliefHoldSec + 0.1);
    assert.equal(rig.world.runtime.act1Montes!.climaxOutcome, 'relieved');
    tick(rig, DT);
    assert.ok(rig.world.score - scoreBefore >= 1600);
    assert.equal(drops.includes(85), true, 'boss shard drop');
    assertActClosed(rig);
  });
});

test('Rematarla: same ending without the order, and also when attacking her at the threshold', () => {
  for (const known of [false, true]) {
    withFreshSaves(() => {
      const rig = makeRig(`REMATE_${known}`);
      launchTo(rig, ANTESALA);
      if (known) pressE(rig, 'bastion_b4_orden_9');
      travelTo(rig, NUCLEO);
      const boss = startFight(rig);
      bringDown(rig, boss);
      if (known) {
        assert.equal(boss.dying, false);
        tick(rig, ACT1_MONTES_RULES.thresholdGraceSec + 0.1);
        rig.world.damageEnemy(boss, 50, 1, 0, false);
      }
      assert.equal(boss.dying, true);
      assert.equal(rig.world.runtime.act1Montes!.climaxOutcome, 'finished');
      tick(rig, 3);
      assertActClosed(rig);
    });
  }
});

test('Save and resume: Antesala, mid-fight and after the clear', () => {
  withFreshSaves(() => {
    const store = memStorage();
    const rig = makeRig('REANUDA');
    const reload = (): Rig => {
      const save = captureRunSuspendSave(rig.world, rig.state.session, 'save_and_exit', 1);
      assert.ok(save && saveRunSuspendSave(save, store));
      const next = makeRig('REANUDA');
      assert.equal(resumeSuspendedRun(next.ctrl, next.state, store), true);
      return next;
    };
    launchTo(rig, ANTESALA);
    const antesala = reload();
    const plaque = antesala.world.runtime.act1Montes!.plaque!;
    const node = nodeOf(antesala, 'bastion_b4_orden_9');
    assert.deepEqual([plaque.x, plaque.y], [node.x, node.y]);
    travelTo(antesala, NUCLEO);
    startFight(antesala);

    // The worst case: the snapshot itself was taken with her alive at the threshold.
    pressE(rig, 'bastion_b4_orden_9');
    travelTo(rig, NUCLEO);
    bringDown(rig, startFight(rig));
    assert.ok(rig.world.runtime.act1Montes!.defeatThreshold);
    const mid = reload();
    assert.equal(mid.world.enemies.length, 0);
    assert.equal(mid.world.runtime.act1Montes?.defeatThreshold ?? null, null);
    const boss = startFight(mid);
    assert.equal(boss.bossPhase, 1);
    assert.equal(boss.hp, boss.maxHp);
    bringDown(mid, boss);
    tick(mid, ACT1_MONTES_RULES.thresholdGraceSec + 0.1);
    mid.world.damageEnemy(boss, 50, 1, 0, false);
    tick(mid, 2);
    assert.ok(mid.world.rpgProfile.campaignState!.completedActIds.includes('act_1_bastion'));

    // Finish the first run too, then resume it already cleared.
    const first = bosses(rig)[0];
    tick(rig, ACT1_MONTES_RULES.thresholdGraceSec + 0.1);
    rig.world.damageEnemy(first, 50, 1, 0, false);
    tick(rig, 2);
    const done = reload();
    const z = sectorOf(done).encounterZones[0];
    place(done, z.x + z.width * 0.5, z.y + z.height * 0.5);
    tick(done, 0.5);
    assert.equal(done.world.enemies.length, 0);
    assert.equal(pressE(done, 'bastion_b4_return_amarra'), true);
    assert.ok(done.ctrl.fsm.is('hub'));
  });
});
