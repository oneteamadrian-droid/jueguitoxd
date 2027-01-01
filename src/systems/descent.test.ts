import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { checkpointCalmRoom, resumeSuspendedRun, saveAndExitRun } from '../core/controller/controllerSaveActions';
import { CAMPAIGN_ROUTE_IDS } from '../core/narrative/narrativeMemory';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import { applyNetFx, bindHostFxCollector } from '../core/net/netFxPipeline';
import type { CampaignRouteId, NetFxEvent, Vec2 } from '../core/types';
import { pickDescentPlan, withDescent } from '../core/worldRegion/descentRegion';
import { getBaseWorldRegionById, setActiveRegionOverride } from '../core/worldRegion/ldtkLoader';
import { addRegionMark, getOpenedDoors, hasRegionMark } from '../core/worldRegion/regionMarks';
import { applyNetWorldRegionSnapshot, buildNetWorldRegionSnapshot, decodeWorldRegionWire, encodeWorldRegionWire } from '../core/worldRegion/worldRegionNetSync';
import { REGION_CELL, type WorldSectorIR } from '../core/worldRegion/worldRegionTypes';
import {
  DESCENT_BELL, DESCENT_BRAKES, DESCENT_CHUTES, DESCENT_CUES, DESCENT_FROM, DESCENT_LINE_LENGTH, DESCENT_LINES, DESCENT_MARKS, DESCENT_QUEUES, DESCENT_REGION_ID, DESCENT_ROOM_IDS, DESCENT_ROOMS,
  DESCENT_ROUTE_VOICES, DESCENT_RULES as RULES, DESCENT_TO, FIRE_DOOR_KEY, type DescentCell, type DescentRoomId,
} from '../data/descent';
import { simulatePredictedStep } from '../engine/net/netPrediction';
import { canDecideFire, getQueue, releaseBrake } from './descent';
import { playDescent } from './descentBot.testkit';
import {
  describeHeldDoor, doTheFallenComeBack, getBreath, getDescentAmmoMult, getDescentDoor, getDescentLampPower, getTiredSpeedMult, hearingPx, isAgainstYou,
  isDescentDoorHeld, isDescentRadioDead, isDescentSilent, isLineAsleep, isSeatedInDescent,
} from './descentState';
import { cellOf, reachFrom } from './regionPaths';
import { areRegionDoorsHeld } from './regionRoomFight';
import { nextLayoutSeedAfterDeath, resolveRegionForOuting } from './regionVariation';
import { getStoryMarkers } from './story/storyBeatDriver';
import { has, listen, makeRig, place, region, tick, tickRaw, useMarker, withFreshSaves, type Rig } from './story/storySceneRig.testkit';
import { isRegionGateUnlocked } from './worldRegionRuntime';

const base = () => getBaseWorldRegionById(DESCENT_REGION_ID)!;
const px = (s: WorldSectorIR, [c, r]: DescentCell): Vec2 => ({ x: (c + 0.5) * s.tileSize, y: (r + 0.5) * s.tileSize });

/** An outing of Act 2, already standing in one of its rooms. */
function goDown(seed: string, room: DescentRoomId | typeof DESCENT_TO | null, route: CampaignRouteId = 'la_linea'): Rig {
  updateNarrativeMemory({ activeRouteId: route });
  const rig = makeRig(seed);
  launchExpeditionFromHub(rig.ctrl, rig.state, 'act_2_crucible');
  tick(rig, 0.2);
  if (room) rig.ctrl.enterWorldRegion(DESCENT_REGION_ID, room);
  return rig;
}

const kill = (rig: Rig): void => { for (const e of [...rig.world.enemies]) if (!e.dying) { e.shield = 0; rig.world.damageEnemy(e, 99999, 1, 0, false); } };
/** Shot and cut: they do not come back. */
const finish = (rig: Rig): void => { kill(rig); rig.world.runtime.risingCorpses.length = 0; };
const atDoor = (rig: Rig): void => { const d = getDescentDoor(region(rig).sector); place(rig, d.x, d.y); };
const state = (rig: Rig) => rig.world.runtime.descent!;

// ---------------------------------------------------------------- the place

test('every plan can be walked: whoever comes in reaches the door, and everything that is used is on the floor', () => {
  for (const def of DESCENT_ROOMS) {
    const seen = new Set<number>();
    for (let i = 0; seen.size < def.plans.length && i < 60; i++) {
      const seed = `PLANO${i}`;
      const plan = pickDescentPlan(def.id, seed);
      if (seen.has(plan)) continue;
      seen.add(plan);
      const s = withDescent(base(), seed).sectorById[def.id];
      const reach = reachFrom(s, null, cellOf(s, s.spawns[0])).px;
      const near = (at: Vec2): boolean => [0, 1, -1, s.cols, -s.cols].some((d) => Number.isFinite(reach[cellOf(s, at) + d]));
      assert.ok(near(getDescentDoor(s)), `${def.id} plan ${plan}: the door`);
      const used: readonly DescentCell[] = def.id === 'descenso_p2' ? DESCENT_BRAKES : def.id === 'descenso_p3' ? [DESCENT_BELL, ...DESCENT_CHUTES] : def.id === 'descenso_p4' ? DESCENT_QUEUES[plan] : [];
      for (const cell of used) {
        const at = px(s, cell);
        assert.equal(s.collisionGrid[cellOf(s, at)], REGION_CELL.EMPTY, `${def.id} plan ${plan}: ${cell}`);
        assert.ok(Number.isFinite(reach[cellOf(s, at)]), `${def.id} plan ${plan}: ${cell} is out of reach`);
      }
    }
    assert.equal(seen.size, def.plans.length, def.id);
  }
});

test('it only goes down, hangs from the gallery and comes out by the fire; a run without an outing does not have it', () => {
  const map = resolveRegionForOuting(base(), 'POZO@la_linea');
  assert.ok(map.sectorById[DESCENT_FROM].gates.some((g) => g.targetSectorId === DESCENT_ROOM_IDS[0]));
  DESCENT_ROOM_IDS.forEach((id, i) => {
    assert.deepEqual(map.sectorById[id].gates.map((g) => g.targetSectorId), [DESCENT_ROOM_IDS[i + 1] ?? DESCENT_TO]);
  });
  assert.ok(!map.sectorById[DESCENT_TO].gates.some((g) => g.targetSectorId.startsWith('descenso')));
  assert.equal(base().sectorById[DESCENT_ROOM_IDS[0]], undefined);
  setActiveRegionOverride(null);
});

test('each route walks other plans, and each fall brings others', () => {
  const plansOf = (seed: string): string => DESCENT_ROOM_IDS.slice(0, 4).map((id) => pickDescentPlan(id, seed)).join('');
  for (const root of ['UNO', 'DOS', 'TRES']) {
    const byRoute = CAMPAIGN_ROUTE_IDS.map((r) => plansOf(`${root}@${r}`));
    assert.equal(new Set(byRoute).size, CAMPAIGN_ROUTE_IDS.length, byRoute.join(' '));
    const first = `${root}@la_orilla`;
    const next = nextLayoutSeedAfterDeath(DESCENT_REGION_ID, first);
    DESCENT_ROOM_IDS.slice(0, 4).forEach((id) => assert.notEqual(pickDescentPlan(id, first), pickDescentPlan(id, next), id));
  }
});

// ---------------------------------------------------------------- floor by floor

test('first floor: a whole fight, and the voice of whoever went down that road with you', () => {
  for (const route of CAMPAIGN_ROUTE_IDS) withFreshSaves(() => {
    const rig = goDown(`PISO1${route}`, 'descenso_p1', route);
    tick(rig, 0.2);
    listen(rig);
    assert.ok([...rig.said].some((l) => l.includes(DESCENT_ROUTE_VOICES[route].text)), `${route}: ${[...rig.said].join(' | ')}`);
    const { sector } = region(rig);
    const [zone] = sector.encounterZones;
    place(rig, zone.x + zone.width / 2, zone.y + zone.height / 2);
    tick(rig, 0.1);
    assert.ok(rig.world.livingEnemyCount() >= 4);
    assert.equal(areRegionDoorsHeld(rig.world), true);
    atDoor(rig);
    tick(rig, 1);
    assert.equal(region(rig).sector.id, 'descenso_p1', 'nobody walks past the first one');
  });
});

test('second floor: two brakes, and then only whoever stands at the door holds it', () => {
  withFreshSaves(() => {
    const rig = goDown('PISO2', 'descenso_p2');
    const { world } = rig;
    tick(rig, 0.2);
    assert.ok(world.livingEnemyCount() >= RULES.coalFirst);
    assert.equal(describeHeldDoor(world, region(rig).sector), DESCENT_LINES.door.brakes);
    finish(rig);
    tick(rig, RULES.doorClearSec[2] + 1);
    assert.equal(isDescentDoorHeld(world), true, 'an empty room is not enough');

    const before = world.enemies.length;
    const [first] = getStoryMarkers(world).filter((m) => m.beatId.startsWith('descent_brake'));
    // Half of the time it takes is nothing: the arms get tired and it goes back.
    place(rig, first.x, first.y);
    rig.ctrl.input.setVirtualInteract(true);
    tick(rig, RULES.brakeHoldSec * 0.6);
    rig.ctrl.input.setVirtualInteract(false);
    assert.ok(!DESCENT_MARKS.brakes.some((m) => hasRegionMark(world.runtime.worldRegion, m)));
    useMarker(rig, first);
    assert.equal(world.enemies.length > before, true, 'the whole floor hears it');
    assert.equal(isDescentDoorHeld(world), true);
    releaseBrake(world, 1);
    const door = getDescentDoor(region(rig).sector);
    for (const e of world.enemies) Object.assign(e, { x: 200, y: 200 });
    assert.ok(world.enemies.some(isAgainstYou));
    tick(rig, RULES.doorClearSec[2] + 0.2);
    assert.equal(isDescentDoorHeld(world), false, 'down with them alive, if they are not at the door');
    Object.assign(world.enemies.find(isAgainstYou)!, { x: door.x, y: door.y - 60 });
    tickRaw(rig);
    assert.equal(isDescentDoorHeld(world), true);
    assert.equal(describeHeldDoor(world, region(rig).sector), DESCENT_LINES.door.crowded);
  });
});

test('second floor: the radio is cut in the middle of a word, and it is Mara if Teo fell', () => {
  for (const fallen of [false, true]) withFreshSaves(() => {
    if (fallen) updateNarrativeMemory({ fallenAllies: ['teo'] });
    const rig = goDown('CORTE', 'descenso_p2');
    listen(rig);
    tick(rig, RULES.lineCutSec + 1);
    listen(rig);
    const said = [...rig.said].join(' | ');
    assert.ok(said.includes(DESCENT_LINES[fallen ? 'mara' : 'teo'][1]), said);
    assert.ok(said.includes(DESCENT_LINES.cut), said);
  });
});

test('third floor: the cage takes its time, whoever is shot gets up again, and the hopper runs dry', () => {
  withFreshSaves(() => {
    const rig = goDown('PISO3', 'descenso_p3');
    const { world } = rig;
    tick(rig, 0.2);
    assert.equal(describeHeldDoor(world, region(rig).sector), DESCENT_LINES.door.bell);
    assert.ok(world.livingEnemyCount() >= RULES.scaleStanding);
    // Shot: the same people are up again.
    kill(rig);
    assert.equal(doTheFallenComeBack(world), true);
    tick(rig, 5);
    assert.ok(world.livingEnemyCount() >= RULES.scaleStanding);

    const bell = getStoryMarkers(world).find((m) => m.beatId === 'descent_bell')!;
    useMarker(rig, bell);
    assert.ok(state(rig).cageIn > RULES.cageSec - 4);
    assert.equal(describeHeldDoor(world, region(rig).sector), DESCENT_LINES.door.cage);
    let shut = 0;
    for (; shut < RULES.cageSec + 10 && isDescentDoorHeld(world); shut++) { finish(rig); tick(rig, 1); }
    assert.ok(shut > RULES.cageSec - 8 && shut < RULES.cageSec + 10, `${shut} s`);

    // It never locks anybody in: cut long enough, nobody else falls.
    let quiet = 0;
    for (let i = 0; i < 300 && quiet < 8; i++) {
      finish(rig);
      tick(rig, 1);
      quiet = world.livingEnemyCount() + world.runtime.risingCorpses.length === 0 ? quiet + 1 : 0;
    }
    assert.equal(state(rig).pool, 0);
    assert.equal(quiet, 8);
  });
});

test('fourth floor: still and slow nobody turns round; panting they do, and one wakes the next', () => {
  withFreshSaves(() => {
    const rig = goDown('PISO4', 'descenso_p4');
    const { world } = rig;
    tickRaw(rig);
    const line = getQueue(region(rig).sector);
    assert.equal(world.enemies.length, line.length);
    assert.ok(line.length > DESCENT_LINE_LENGTH);
    for (let i = 0; i < 600; i++) tickRaw(rig);
    assert.equal(isLineAsleep(world), true, 'ten seconds of standing still');
    assert.equal(world.mortarTelegraphs.length, 0, 'standing still down here is not hiding');
    assert.equal(world.player.hp, world.player.maxHp);

    state(rig).breath[0] = 1;
    assert.ok(getTiredSpeedMult(world, 0) < 1);
    assert.ok(hearingPx(1) > hearingPx(0) * 3);
    const [one] = world.enemies;
    place(rig, one.x - 200, one.y);
    for (let i = 0; i < 12; i++) tickRaw(rig);
    assert.equal(isLineAsleep(world), true, 'first they turn their head');
    for (let i = 0; i < 60; i++) { state(rig).breath[0] = 1; tickRaw(rig); }
    const up = (): number => world.enemies.filter(isAgainstYou).length;
    const early = up();
    assert.ok(early >= 1);
    for (let i = 0; i < 180; i++) tick(rig, 1 / 60);
    assert.ok(up() > early + 3, `${early} -> ${up()}`);
  });
});

test('fourth floor: walking without a rest is heard, stopping quiets it, and a shot wakes the room', () => {
  withFreshSaves(() => {
    const rig = goDown('ALIENTO', 'descenso_p4');
    const { world } = rig;
    rig.ctrl.input.setVirtualMove(1, 0);
    for (let i = 0; i < 50; i++) tickRaw(rig);
    const tired = getBreath(world, 0);
    rig.ctrl.input.setVirtualMove(0, 0);
    assert.ok(tired > 0.1, String(tired));
    for (let i = 0; i < 90; i++) tickRaw(rig);
    assert.ok(getBreath(world, 0) < tired);
    rig.ctrl.input.setVirtualAim(1, 0, true);
    for (let i = 0; i < 60; i++) tick(rig, 1 / 60);
    rig.ctrl.input.setVirtualAim(1, 0, false);
    assert.ok(world.enemies.filter(isAgainstYou).length >= 3);
  });
});

test('fourth floor: the stone only moves with somebody of yours at it, and stops when one of them comes', () => {
  withFreshSaves(() => {
    const rig = goDown('PIEDRA', 'descenso_p4');
    const { world } = rig;
    tick(rig, 0.1);
    world.enemies.length = 0;
    state(rig).pool = 0;
    tick(rig, RULES.doorClearSec[4] + 1);
    assert.equal(isDescentDoorHeld(world), true, 'nobody was pushing');
    atDoor(rig);
    tick(rig, RULES.doorClearSec[4] * 0.5);
    assert.equal(describeHeldDoor(world, region(rig).sector), DESCENT_LINES.door.stone);
    for (let i = 0; i < 40 && region(rig).sector.id === 'descenso_p4'; i++) { atDoor(rig); tick(rig, 0.4); }
    assert.equal(region(rig).sector.id, 'descenso_fogon');
  });
});

test('ammunition, radio, lamp and music run out on the way down, and nothing new heals', () => {
  withFreshSaves(() => {
    const rig = goDown('SE ACABA', null);
    const at = (id: DescentRoomId): readonly unknown[] => {
      rig.ctrl.enterWorldRegion(DESCENT_REGION_ID, id);
      tick(rig, 0.05);
      const { world } = rig;
      assert.equal(region(rig).sector.interactables.length, 0, `${id} has nothing to open`);
      assert.ok(!world.pickups.some((p) => p.kind === 'vitality'), id);
      return [getDescentAmmoMult(world), isDescentRadioDead(world), isDescentSilent(world), getDescentLampPower(world, true)];
    };
    assert.deepEqual(DESCENT_ROOM_IDS.map((id) => at(id)), [
      [1, false, false, 1], [0.5, false, false, 0.82], [0, false, false, 0.66], [0, true, true, 0], [0, false, true, 0],
    ]);
  });
});

// ---------------------------------------------------------------- the bottom

test('the bottom: no prize and no clock. He gets up when he is asked to, and whoever is left sits beside him', () => {
  for (const lost of [false, true]) withFreshSaves(() => {
    if (lost) updateNarrativeMemory({ fallenAllies: ['ilsa'] });
    const rig = goDown('FONDO', 'descenso_fogon');
    const { world } = rig;
    tickRaw(rig);
    assert.equal(isSeatedInDescent(world, 0), true);
    assert.equal(has('act2.descent.done'), true);
    const { x, y } = world.player;
    for (let i = 0; i < 40 * 60; i++) tick(rig, 1 / 60);
    listen(rig);
    assert.deepEqual([world.player.x, world.player.y], [x, y], 'forty seconds later he is still there');
    assert.equal(world.pickups.length, 0);
    const said = [...rig.said];
    assert.ok(said.some((l) => l.includes(DESCENT_LINES.silence)) && said.some((l) => l.includes(DESCENT_LINES.joke)), said.join(' | '));
    rig.ctrl.input.setVirtualMove(1, 0);
    tick(rig, RULES.standIntentSec + RULES.standUpSec + 0.6);
    assert.equal(isSeatedInDescent(world, 0), false);
    assert.ok(world.player.x > x + 20);
  });
});

test('the bottom: walking in with the key held does not stand him up', () => {
  withFreshSaves(() => {
    const rig = goDown('SIN SOLTAR', 'descenso_p4');
    rig.ctrl.input.setVirtualMove(1, 0);
    rig.ctrl.enterWorldRegion(DESCENT_REGION_ID, 'descenso_fogon');
    tick(rig, RULES.secondLineSec);
    assert.equal(isSeatedInDescent(rig.world, 0), true, 'the walk that brought him is not asking to get up');
    rig.ctrl.input.setVirtualMove(0, 0);
    tick(rig, 0.1);
    rig.ctrl.input.setVirtualMove(1, 0);
    tick(rig, RULES.standIntentSec + RULES.standUpSec + 0.2);
    assert.equal(isSeatedInDescent(rig.world, 0), false);
  });
});

test('the fire is decided on the way out, and until then the door of Olmedo does not open', () => {
  withFreshSaves(() => {
    const rig = goDown('FUEGO', null);
    const doors = (): boolean => { const s = region(rig).state; return isRegionGateUnlocked(s, FIRE_DOOR_KEY); };
    rig.ctrl.enterWorldRegion(DESCENT_REGION_ID, DESCENT_TO);
    tick(rig, 0.3);
    listen(rig);
    assert.equal(canDecideFire(rig.world), false);
    assert.equal(getStoryMarkers(rig.world).some((m) => m.beatId === 'fire'), false);
    assert.equal(doors(), false);
    assert.ok([...rig.said].some((l) => l.includes(DESCENT_LINES.fireDoor[1])), 'Korvus says where the way is');

    rig.ctrl.enterWorldRegion(DESCENT_REGION_ID, 'descenso_fogon');
    tick(rig, 0.2);
    rig.ctrl.enterWorldRegion(DESCENT_REGION_ID, DESCENT_TO);
    tick(rig, 0.3);
    listen(rig);
    const fire = getStoryMarkers(rig.world).find((m) => m.beatId === 'fire' && m.choiceId === 'doused')!;
    useMarker(rig, fire);
    tick(rig, 0.2);
    assert.equal(doors(), true);
    assert.ok(getOpenedDoors(region(rig).state).includes(FIRE_DOOR_KEY), 'the map shows it open');
  });
  // A campaign that had already decided finds it open, and does not have to go down.
  withFreshSaves(() => {
    updateNarrativeMemory({ facts: [...getNarrativeMemory().facts, 'act2.forge.burning'] });
    const rig = goDown('YA DECIDIDO', DESCENT_TO);
    tick(rig, 0.2);
    assert.equal(isRegionGateUnlocked(region(rig).state, FIRE_DOOR_KEY), true);
  });
});

// ---------------------------------------------------------------- dying, leaving, and other machines

test('saved half way, each floor begins again with what was carried into it', () => {
  for (const room of DESCENT_ROOM_IDS) withFreshSaves(() => {
    const rig = goDown(`GUARDA${room}`, room);
    tick(rig, 0.4);
    if (room === 'descenso_p2') releaseBrake(rig.world, 0);
    if (room === 'descenso_p3') state(rig).cageIn = 3;
    if (room === 'descenso_p4') state(rig).breath[0] = 0.9;
    const save = JSON.parse(JSON.stringify(captureRunSuspendSave(rig.world, rig.state.session, 'room_entry')));
    const again = makeRig('OTRA MAQUINA');
    applyRunSuspendSave(again.world, save, again.state.session);
    again.ctrl.fsm.forceSet('playing');
    tick(again, 0.5);
    assert.equal(region(again).sector.id, room);
    assert.equal(state(again).floor, DESCENT_ROOM_IDS.indexOf(room) + 1);
    if (room === 'descenso_p2') assert.equal(isDescentDoorHeld(again.world), true);
    if (room === 'descenso_p3') assert.equal(state(again).cageIn, -1);
    if (room === 'descenso_p4') assert.ok(again.world.enemies.length > 0 && getBreath(again.world, 0) < 0.1);
    tick(again, 3);
  });
});

test('leaving from the middle of a floor goes back to its door, however quiet it is', () => {
  for (const room of ['descenso_p2', 'descenso_p3', 'descenso_p4'] as const) withFreshSaves(() => {
    const rig = goDown(`SALE${room}`, room);
    const { world } = rig;
    tick(rig, 0.4);
    const carried = rig.state.roomEntryCheckpoint!;
    if (room === 'descenso_p2') { releaseBrake(world, 0); releaseBrake(world, 1); }
    if (room === 'descenso_p3') state(rig).cageIn = 3;
    finish(rig);
    world.player.hp = 1;
    world.room.exitGate.unlocked = true;
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    Object.assign(rig.ctrl, { returnToTitle: () => undefined });
    assert.equal(checkpointCalmRoom(rig.ctrl, rig.state, store), false, 'a lull in there is not a place to save');
    assert.equal(saveAndExitRun(rig.ctrl, rig.state, 'title', store), true);
    assert.equal(resumeSuspendedRun(rig.ctrl, rig.state, store), true);
    assert.equal(world.player.hp, carried.world.player.hp, 'with the life he came down with');
    tick(rig, 0.2);
    assert.equal(region(rig).sector.id, room);
    assert.equal(DESCENT_MARKS.brakes.some((m) => hasRegionMark(world.runtime.worldRegion, m)), false);
    assert.equal(isDescentDoorHeld(world), true);
  });
});

test('an outing saved before this delivery goes on, and one without a seed keeps its fire', () => {
  withFreshSaves(() => {
    const rig = goDown('ANTERIOR', DESCENT_TO);
    tick(rig, 0.2);
    const save = JSON.parse(JSON.stringify(captureRunSuspendSave(rig.world, rig.state.session, 'room_entry')));
    delete save.world?.runtime?.descent;
    const runtime = (save.world ?? save.data ?? save).runtime;
    if (runtime) {
      delete runtime.descent;
      runtime.act2Descent = { floor: 2, exhaustion: 0.4 };
    }
    const again = makeRig('OTRA');
    applyRunSuspendSave(again.world, save, again.state.session);
    again.ctrl.fsm.forceSet('playing');
    tick(again, 1);
    assert.equal(region(again).sector.id, DESCENT_TO);
    delete again.world.runtime.worldRegion!.layoutSeed;
    assert.equal(canDecideFire(again.world), true);
  });
});

test('a guest stands on the same floor, sees the same door and knows who is sitting', () => {
  for (const room of ['descenso_p3', 'descenso_p4', 'descenso_fogon'] as const) withFreshSaves(() => {
    const host = goDown(`INVITADO${room}`, room);
    tick(host, 0.4);
    if (room === 'descenso_p3') state(host).cageIn = 12.5;
    if (room === 'descenso_p4') state(host).breath[0] = 0.75;
    const wire = JSON.parse(JSON.stringify(encodeWorldRegionWire(buildNetWorldRegionSnapshot(host.world))));
    const grid = region(host).sector.collisionGrid;
    setActiveRegionOverride(null);
    const guest = makeRig('INVITADO').world;
    guest.netRole = 'client';
    applyNetWorldRegionSnapshot(guest, decodeWorldRegionWire(wire));
    const st = guest.runtime.descent!;
    assert.equal(st.sectorId, room);
    assert.deepEqual(resolveRegionForOuting(base(), guest.runtime.worldRegion!.layoutSeed!).sectorById[room].collisionGrid, grid);
    assert.equal(isDescentDoorHeld(guest), room !== 'descenso_fogon');
    if (room === 'descenso_p3') assert.equal(st.cageIn, 12.5);
    if (room === 'descenso_p4') assert.equal(getBreath(guest, 0), 0.75);
    if (room === 'descenso_fogon') assert.equal(isSeatedInDescent(guest, 0), true);
    applyNetWorldRegionSnapshot(guest, undefined);
    setActiveRegionOverride(null);
  });
});

test('a guest moves as the host moves him, hears what he hears and sees who sat down', () => {
  withFreshSaves(() => {
    const rig = goDown('PIERNAS', 'descenso_p4');
    tick(rig, 0.1);
    const host = rig.world;
    host.runtime.descent!.breath[0] = 1;
    const guest = makeRig('INVITADO').world;
    guest.netRole = 'client';
    const step = { moveX: 1, moveY: 0, aimAngle: 0, hasExplicitAim: true, dashPressed: false };
    const pace = (): number => {
      guest.player.vx = 0;
      for (let i = 0; i < 60; i++) simulatePredictedStep(guest, guest.player, step, 1 / 60);
      return guest.player.vx;
    };
    const fresh = pace();
    applyNetWorldRegionSnapshot(guest, decodeWorldRegionWire(JSON.parse(JSON.stringify(encodeWorldRegionWire(buildNetWorldRegionSnapshot(host))))));
    assert.ok(Math.abs(pace() / fresh - getTiredSpeedMult(host, 0)) < 0.02);

    const sink: NetFxEvent[] = [];
    host.netRole = 'host';
    const off = bindHostFxCollector(host, sink, () => true);
    const heard: string[] = [];
    guest.bus.on('descentCue', ({ kind }) => heard.push(kind));
    guest.bus.on('weaponName', () => heard.push('name'));
    for (const kind of DESCENT_CUES) host.bus.emit('descentCue', { kind, x: 10 });
    host.bus.emit('weaponName', { x: 10 });
    for (const ev of JSON.parse(JSON.stringify(sink)) as NetFxEvent[]) applyNetFx(guest, ev);
    applyNetFx(guest, { type: 'cue', cue: 'descentCue', said: { kind: 'nothing of this', x: 1 } });
    assert.deepEqual(heard, [...DESCENT_CUES, 'name']);
    off();
  });
  for (const lost of [false, true]) withFreshSaves(() => {
    if (lost) updateNarrativeMemory({ fallenAllies: ['ilsa'] });
    const host = goDown('QUIEN SE SIENTA', 'descenso_fogon');
    tickRaw(host);
    const wire = JSON.parse(JSON.stringify(encodeWorldRegionWire(buildNetWorldRegionSnapshot(host.world))));
    updateNarrativeMemory({ fallenAllies: lost ? [] : ['ilsa'] });
    const guest = makeRig('INVITADO').world;
    guest.netRole = 'client';
    applyNetWorldRegionSnapshot(guest, decodeWorldRegionWire(wire));
    assert.equal(guest.runtime.descent!.alone, lost, 'as it was for the host, not for the guest');
    const { x } = guest.player;
    for (let i = 0; i < 60; i++) simulatePredictedStep(guest, guest.player, { moveX: 1, moveY: 0, aimAngle: 0, hasExplicitAim: true, dashPressed: true }, 1 / 60);
    assert.equal(guest.player.x, x, 'sitting until the host lets go of him');
    setActiveRegionOverride(null);
  });
});

test('marks of the way down belong to the outing, not to the campaign', () => {
  withFreshSaves(() => {
    const rig = goDown('MARCAS', 'descenso_p2');
    addRegionMark(rig.world.runtime.worldRegion, DESCENT_MARKS.brakes[0]);
    rig.ctrl.returnToCityHub();
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_2_crucible');
    tick(rig, 0.2);
    assert.equal(hasRegionMark(rig.world.runtime.worldRegion, DESCENT_MARKS.brakes[0]), false);
  });
});

// ---------------------------------------------------------------- it can be finished

/** Outings that the machine of `descentBot.testkit.ts` is known to finish in one life. If the numbers move, look for others. */
const FINISHED: readonly (readonly [string, CampaignRouteId])[] = [['C11', 'el_umbral'], ['D15', 'la_linea']];

test('it can be finished in one life with the weapon one starts with', () => {
  let reached = 0;
  for (const [seed, route] of FINISHED) withFreshSaves(() => {
    const rig = goDown(seed, 'descenso_p1', route);
    assert.equal(rig.world.player.activeWeapon, 'flick');
    if (playDescent(rig, 420).floor === 5) reached += 1;
  });
  assert.ok(reached >= 1, 'no known outing reaches the bottom any more');
});

test('every floor can be won on every route', () => {
  for (const [i, room] of DESCENT_ROOM_IDS.slice(0, 4).entries()) {
    for (const route of CAMPAIGN_ROUTE_IDS) {
      let won = false;
      for (let n = 0; n < 14 && !won; n++) withFreshSaves(() => {
        const rig = goDown(`GANA${n}`, room, route);
        won = playDescent(rig, 200, true).floor > i + 1;
      });
      assert.ok(won, `${room} by ${route}`);
    }
  }
});
