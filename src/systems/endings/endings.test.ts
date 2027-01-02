import assert from 'node:assert/strict';
import test from 'node:test';
import { launchExpeditionFromHub } from '../../core/controller/controllerHubActions';
import { createDefaultNarrativeMemory, sanitizeNarrativeMemory, type NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { missingForTheCount } from '../../core/narrative/peaceLedger';
import type { StoryFactId } from '../../core/narrative/storyFacts';
import { getNarrativeMemory, updateNarrativeMemory } from '../../core/save/worldSaveStore';
import { buildNetWorldRegionSnapshot, decodeWorldRegionWire, encodeWorldRegionWire } from '../../core/worldRegion/worldRegionNetSync';
import { COLONY_LAMPS, ENDING_FACTS, ENDING_IDS, ENDING_ROOM_ID, ENDING_SPOTS, ENDING_VOSS_ZONE, type EndingId } from '../../data/endings';
import { ECHO_NAME_LIST } from '../../data/echoNames';
import { isPlateId, PLATE_IDS } from '../../data/epilogue';
import { PLATE_PAINTINGS } from '../../renderer/epilogue/paintPlate';
import { canStand } from '../regionPaths';
import { getStoryMarkers } from '../story/storyBeatDriver';
import { makeRig, type Rig, tick, withFreshSaves } from '../story/storySceneRig.testkit';
import { enterWorldRegion, getActiveWorldRegion } from '../worldRegionRuntime';
import { COUNT_SEATS } from './countEnding';
import { composePlates, listWallNames } from './epilogue';
import { listDiners, listDoorGuards, listOpenEndings } from './endingRules';
import { chooseWallName, endingFactOf, getEndingPrompt, onEndingKnock, skipPlate, startEnding } from './endingRunner';
import { isNetEnding, packEnding, unpackEnding } from './endingState';
import { DOOR_POSTS } from './lastWatchEnding';
import { lampSide } from './reliefEnding';

/** Enough seeds to draw every plan of the room, turned and not. */
const SEEDS = Array.from({ length: 24 }, (_, i) => `PLAN_${i}`);
const FULL: readonly StoryFactId[] = [
  'act1.lia.rested', 'act1.montes.relieved', 'act2.nadir.joined', 'act2.forge.rekindled', 'act2.rian.rested', 'act2.olmedo.rested', 'act3.anhel.joined',
  'act3.nera.rested', 'act3.mara.confessed', 'act4.leal.spared', 'act4.ada.rested', 'act4.watch.relieved', 'act4.echo.believed', 'inter.diques.named',
];

/** La Mesa with Voss already dead: also what an old save that stopped right there looks like. */
function atTheTable(seed: string, over: Partial<NarrativeMemory> = {}, plan = 'A1'): Rig {
  updateNarrativeMemory(over);
  const rig = makeRig(seed);
  rig.world.rpgProfile.campaignState!.unlockedActIds.push('act_5_throne');
  launchExpeditionFromHub(rig.ctrl, rig.state, 'act_5_throne');
  enterWorldRegion(rig.world, 'tronoAct5', ENDING_ROOM_ID, undefined, plan);
  const here = getActiveWorldRegion(rig.world)!;
  here.state.clearedZoneIds.push(ENDING_VOSS_ZONE);
  here.state.activeEncounterZoneId = null;
  rig.world.enemies.length = 0;
  tick(rig, 0.2);
  return rig;
}

/** Does what the screen asks, or nothing at all. Returns the plates that were shown. */
function live(rig: Rig, plays: boolean, limitSec: number): string[] {
  const { world, ctrl } = rig;
  const plates: string[] = [];
  for (let t = 0; t < limitSec && world.runtime.ending; t += 0.1) {
    const st = world.runtime.ending;
    const prompt = getEndingPrompt(world);
    if (plays && prompt) {
      Object.assign(world.player, { x: prompt.x, y: prompt.y, prevX: prompt.x, prevY: prompt.y });
      if (prompt.knock) onEndingKnock(world);
    }
    ctrl.input.setVirtualInteract(plays);
    const plate = st.plates[st.plate];
    if (plate && plates.at(-1) !== plate) plates.push(plate);
    if (plays && plate === 'count_wall' && !st.word) chooseWallName(world, listWallNames(getNarrativeMemory())[0].name);
    if (plays && plate) skipPlate(world);
    tick(rig, 0.1);
    assert.ok(world.player.hp > 0, 'nobody dies for good in an ending');
  }
  ctrl.input.setVirtualInteract(false);
  return plates;
}

test('two endings are always there, and every route can reach the other three', () => {
  const empty = createDefaultNarrativeMemory();
  assert.deepEqual(listOpenEndings(empty), ['table', 'silence']);
  for (const activeRouteId of ['la_linea', 'la_orilla', 'el_umbral'] as const) {
    const memory = { ...empty, activeRouteId, facts: [...FULL], restedNames: ECHO_NAME_LIST.slice(0, 2).map((e) => e.id) };
    assert.deepEqual(missingForTheCount(memory), []);
    assert.deepEqual(listOpenEndings(memory), [...ENDING_IDS]);
  }
  const lied = { ...empty, facts: [...FULL.filter((f) => f !== 'act4.watch.relieved'), 'act4.watch.deceived' as const] };
  assert.ok(!listOpenEndings(lied).includes('count'), 'whoever lied to the nine does not read the list');
});

test('an old save that stopped after Voss finds the offers, without a name on them', () => {
  withFreshSaves(() => {
    const old = sanitizeNarrativeMemory({ facts: [...FULL], restedNames: [] });
    assert.equal(old.endingsSeen, undefined);
    const rig = atTheTable('END_OLD', { facts: old.facts });
    tick(rig, 25);
    const ids = getStoryMarkers(rig.world).map((m) => m.beatId);
    for (const id of ['ending_sit', 'ending_stop', 'ending_stay', 'ending_let_stay', 'ending_door']) assert.ok(ids.includes(id), `${id} in ${ids.join()}`);
  });
});

const RUNS: readonly (readonly [EndingId, number])[] = [['table', 0], ['silence', 0], ['relief', 0], ['relief', 1], ['lastwatch', 0], ['count', 0]];
for (const [id, variant] of RUNS) {
  test(`${id} ${variant}: runs to Amarra and leaves one fact`, () => {
    withFreshSaves(() => {
      const rig = atTheTable(`END_${id}_${variant}`, { facts: [...FULL, 'end.table.taken'], restedNames: ECHO_NAME_LIST.slice(0, 4).map((e) => e.id).filter((n) => n !== 'ilsa' && n !== 'teo'), activeRouteId: 'la_orilla' });
      startEnding(rig.world, id, variant);
      const st = rig.world.runtime.ending;
      assert.ok(st, 'it starts');
      const fact = endingFactOf(st);
      const plates = live(rig, true, 420);
      assert.equal(rig.world.runtime.ending, null, 'it ends');
      assert.ok(plates.length >= 6 && plates.every(isPlateId), plates.join());
      const memory = getNarrativeMemory();
      assert.deepEqual(memory.facts.filter((f) => (ENDING_FACTS as readonly string[]).includes(f)), [fact]);
      assert.ok(memory.endingsSeen?.includes(fact));
      assert.deepEqual(memory.fallenAllies, [], 'the door takes nobody from the rest of the game');
      if (id === 'lastwatch') assert.ok(memory.lastWatchFallen!.length >= 1 && memory.lastWatchFallen!.length <= 3, String(memory.lastWatchFallen));
      if (id === 'count') assert.ok(memory.rememberedName);
      tick(rig, 1);
      assert.ok(rig.ctrl.fsm.is('hub'));
    });
  });
}

test('the door closes even if nobody helps, and the epilogue turns alone', () => {
  withFreshSaves(() => {
    const rig = atTheTable('END_IDLE', { facts: [...FULL] });
    startEnding(rig.world, 'lastwatch');
    live(rig, false, 700);
    assert.equal(rig.world.runtime.ending, null);
    const dead = getNarrativeMemory().lastWatchFallen ?? [];
    assert.ok(dead.length >= 1 && dead.length <= 3, String(dead));
    assert.ok(dead.length < listDoorGuards(getNarrativeMemory()).length);
  });
});

test('everything that has to be reached is on floor, in every plan of the room', () => {
  withFreshSaves(() => {
    for (const plan of SEEDS) {
      const { world } = atTheTable(`END_PLAN_${plan}`, { facts: [...FULL] }, plan);
      const { sector, state } = getActiveWorldRegion(world)!;
      const { wheel, echo, pendulum, chair } = ENDING_SPOTS;
      const spots = [
        ...COLONY_LAMPS.map((_, i) => lampSide(i)), ...DOOR_POSTS, ...COUNT_SEATS, echo, { x: chair.x, y: chair.y + 40 },
        { x: pendulum.x, y: pendulum.y + 40 }, { x: wheel.x + 50, y: wheel.y + 40 },
      ];
      const blocked = spots.filter((s) => ![[0, 0], [34, 0], [-34, 0], [0, 34], [0, -34]].some(([dx, dy]) => canStand(world, sector, state, s.x + dx, s.y + dy)));
      assert.deepEqual(blocked, [], `plan ${plan}`);
    }
  });
});

test('a guest paints what the host lives, and nothing that is badly made', () => {
  withFreshSaves(() => {
    const rig = atTheTable('END_NET', { facts: [...FULL] });
    startEnding(rig.world, 'lastwatch');
    tick(rig, 3);
    const st = rig.world.runtime.ending!;
    const wire = JSON.parse(JSON.stringify(encodeWorldRegionWire(buildNetWorldRegionSnapshot(rig.world))));
    const got = decodeWorldRegionWire(wire)?.ending;
    assert.ok(got);
    const guest = unpackEnding(got, ENDING_ROOM_ID, null)!;
    assert.equal(guest.id, 'lastwatch');
    assert.deepEqual(guest.cast.map((a) => a.id), st.cast.map((a) => a.id));
    assert.equal(unpackEnding(got, 'other_room', null), null);
    assert.equal(decodeWorldRegionWire({ ...wire, en: { n: [99], a: [] } })?.ending, undefined);
    for (const bad of [null, {}, { n: packEnding(st).n, a: [[999, 0, 0, 0, 0, 0, 0, 0]] }, { ...packEnding(st), w: 'x'.repeat(200) }]) assert.equal(isNetEnding(bad), false);

    rig.world.runtime.ending = null;
    rig.world.netRole = 'client';
    startEnding(rig.world, 'silence');
    assert.equal(rig.world.runtime.ending, null, 'a guest does not choose');
  });
});

test('whoever was lost in the tower or among the nine is not at the door, and is missed', () => {
  const empty = createDefaultNarrativeMemory();
  const lost = { ...empty, fallenAllies: ['nadir' as const, 'anhel' as const], facts: FULL.filter((f) => f !== 'act2.nadir.joined' && f !== 'act3.anhel.joined') };
  const there = listDoorGuards(lost);
  assert.ok(!there.includes('nadir') && !there.includes('anhel'), there.join());
  assert.ok(listDiners(lost).includes('nadir') && listDiners(lost).includes('anhel'), 'La Mesa gives back everybody you miss');
  const plates = composePlates(lost, { id: 'table', variant: 0 });
  assert.ok(plates.includes('nadir_lost') && plates.includes('anhel_lost') && !plates.includes('nadir'));
  assert.ok(missingForTheCount(lost).includes('fallen'), 'the list waits for them');
  assert.ok(!missingForTheCount({ ...lost, restedNames: ['nadir', 'anhel'] }).includes('fallen'));
});

test('the plates tell what was done', () => {
  const memory = createDefaultNarrativeMemory();
  const plain = composePlates(memory, { id: 'table', variant: 0 });
  assert.ok(plain.includes('ilsa_alive') && plain.includes('kael_rain') && plain.includes('mara_six'));
  const lost = composePlates({ ...memory, fallenAllies: ['ilsa'], restedNames: ['ilsa'] }, { id: 'relief', variant: 1 });
  assert.ok(lost.includes('ilsa_rested') && lost.includes('mara_seven') && lost[0] === 'relief_night');
  assert.ok(composePlates(memory, { id: 'silence', variant: 0 }).includes('amarra_dark'));
  assert.ok(!composePlates({ ...memory, facts: [...FULL] }, { id: 'lastwatch', variant: 0 }, ['teo', 'nadir']).some((p) => p === 'teo_alive' || p === 'nadir'));
  assert.deepEqual(PLATE_IDS.filter((id) => !PLATE_PAINTINGS[id]), []);
});

