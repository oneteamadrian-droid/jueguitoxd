/** The trails of the acts and the rooms of each route, played with the real fixed tick. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { launchExpeditionFromHub } from '../../core/controller/controllerHubActions';
import { hasRegionMark } from '../../core/worldRegion/regionMarks';
import { getNarrativeMemory, updateNarrativeMemory } from '../../core/save/worldSaveStore';
import { applyRunSuspendSave, captureRunSuspendSave } from '../../core/save/runSaveSerializer';
import { getBaseWorldRegionById, getWorldRegionById } from '../../core/worldRegion/ldtkLoader';
import { CAMPAIGN_ROUTE_IDS } from '../../core/narrative/narrativeMemory';
import type { CampaignRouteId } from '../../core/types';
import type { CampaignActId } from '../../data/campaignActs';
import { HOME_SCENES, LISTENING_SCENES } from '../../data/routeRoomScenes';
import { ROOM_TRAILS } from '../../data/roomTrails';
import { ROUTE_ROOMS } from '../../data/routeRooms';
import { getAmmoReadout, getPlayerAmmo } from '../ammo';
import { readGateSign } from '../gateSigns';
import { getSectorInfection, restedRoomMark } from '../infectionState';
import { getPlayerMedkitState } from '../medkitSystem';
import { planTrailSpot, trailMark } from '../roomTrail';
import { resolveRegionForOuting } from '../regionVariation';
import { getStoryMarkers } from './storyBeatDriver';
import { clearZones, listen, makeRig, region, tick, useMarker, withFreshSaves, type Rig } from './storySceneRig.testkit';

const ACT_OF: Readonly<Record<string, CampaignActId>> = { bastionAct1: 'act_1_bastion', crucible_region_1: 'act_2_crucible', voltaic_sanctum_2: 'act_3_veil', cenizasAct4: 'act_4_ashes', tronoAct5: 'act_5_throne' };

function start(regionId: string, route: CampaignRouteId = 'la_linea'): Rig {
  updateNarrativeMemory({ activeRouteId: route });
  const rig = makeRig('K7M2QX');
  launchExpeditionFromHub(rig.ctrl, rig.state, ACT_OF[regionId]);
  return rig;
}
const marker = (rig: Rig, key: string) => getStoryMarkers(rig.world).find((m) => m.beatId === key || m.choiceId === key);
function use(rig: Rig, key: string): void {
  listen(rig);
  tick(rig, 0.1);
  const m = marker(rig, key) ?? assert.fail(`${key} · ${getStoryMarkers(rig.world).map((x) => x.beatId + ':' + x.choiceId).join()}`);
  useMarker(rig, m);
}
/** Into another room of the same outing, without walking there. */
function go(rig: Rig, regionId: string, sectorId: string): void {
  const { marks } = rig.world.runtime.worldRegion!;
  rig.ctrl.enterWorldRegion(regionId, sectorId);
  rig.world.runtime.worldRegion!.marks = marks;
}
const cures = (rig: Rig): number => getPlayerMedkitState(rig.world, rig.world.player).charges;

test('each trail has its four scenes in rooms of its act, on floor that is reached, and marks to the next door', () => {
  for (const trail of ROOM_TRAILS) for (const seed of ['A1', 'B2', 'C3', 'D4', 'K7M2QX']) {
    const region_ = resolveRegionForOuting(getBaseWorldRegionById(trail.regionId)!, trail.regionId === 'bastionAct1' ? seed : `${seed}@la_orilla`);
    [...trail.scenes, trail.last].forEach((scene, i) => {
      const spot = planTrailSpot(trail.regionId, region_.sectorById[scene.sectorId]);
      assert.equal(spot?.index, i, `${trail.id} ${i} ${seed}`);
      if (i < 3) assert.ok(spot!.marks.length > 0, `${trail.id} ${i} ${seed} points nowhere`);
    });
  }
});

test('whoever found the three scenes says the name and gets what was kept; whoever did not, does not', () => withFreshSaves(() => {
  for (const found of [3, 2]) for (const trail of [ROOM_TRAILS[0], ROOM_TRAILS[3]]) {
    const rig = start(trail.regionId);
    getPlayerMedkitState(rig.world, rig.world.player).charges = 0;
    trail.scenes.slice(0, found).forEach((scene, i) => {
      go(rig, trail.regionId, scene.sectorId);
      clearZones(rig);
      use(rig, trailMark(trail, i));
      assert.ok(hasRegionMark(rig.world.runtime.worldRegion, trailMark(trail, i)));
    });
    go(rig, trail.regionId, trail.last.sectorId);
    clearZones(rig);
    getPlayerMedkitState(rig.world, rig.world.player).charges = 0;
    rig.said.clear();
    use(rig, trailMark(trail, 3));
    listen(rig);
    assert.equal(rig.said.has(trail.last.known[0]), found === 3);
    assert.equal(rig.said.has(trail.last.lines[1]), found !== 3);
    assert.equal(cures(rig), found === 3 ? 1 : 0);
  }
}));

test('in a home, leaving a cure opens a door of the act and taking theirs does not', () => withFreshSaves(() => {
  for (const home of HOME_SCENES) for (const pick of ['leave', 'take'] as const) {
    const room = ROUTE_ROOMS.find((r) => r.id === home.sectorId)!;
    const rig = start(room.regionId, 'la_orilla');
    rig.ctrl.enterWorldRegion(room.regionId, room.id);
    assert.equal(region(rig).sector.id, room.id);
    assert.ok(getWorldRegionById(room.regionId)!.sectors.some((s) => s.gates.some((g) => g.lockKey === home.leave.opens)), home.leave.opens);
    use(rig, `${room.id}:nota`);
    getPlayerMedkitState(rig.world, rig.world.player).charges = 1;
    use(rig, pick);
    assert.equal(cures(rig), pick === 'leave' ? 0 : 2);
    assert.equal(rig.world.runtime.worldRegion!.unlockedShortcuts.includes(home.leave.opens), pick === 'leave');
    listen(rig);
    assert.equal(getStoryMarkers(rig.world).length, 0);
    assert.equal(rig.world.livingEnemyCount(), 0);
  }
}));

test('with no cure left, nothing can be left behind', () => withFreshSaves(() => {
  const rig = start('crucible_region_1', 'la_orilla');
  rig.ctrl.enterWorldRegion('crucible_region_1', 'ruta2_orilla');
  use(rig, 'ruta2_orilla:nota');
  getPlayerMedkitState(rig.world, rig.world.player).charges = 0;
  listen(rig);
  tick(rig, 0.1);
  assert.ok(marker(rig, 'leave')!.locked && !marker(rig, 'take')!.locked);
}));

test('the right memory quiets the two rooms beside; a wrong one raises the pressure', () => withFreshSaves(() => {
  for (const scene of LISTENING_SCENES) for (const right of [true, false]) {
    const room = ROUTE_ROOMS.find((r) => r.id === scene.sectorId)!;
    const rig = start(room.regionId, 'el_umbral');
    rig.ctrl.enterWorldRegion(room.regionId, room.id);
    use(rig, `${room.id}:pista`);
    const before = getNarrativeMemory().highestRiftPressureSeen;
    use(rig, `m${right ? scene.own : (scene.own + 1) % 3}`);
    const region_ = rig.world.runtime.worldRegion!;
    for (const [next] of room.from) assert.equal(hasRegionMark(region_, restedRoomMark(next)), right);
    assert.equal(getNarrativeMemory().highestRiftPressureSeen > before || (rig.world.runtime.crucible?.riftPressure ?? 0) > 0, !right || before > 0);
    updateNarrativeMemory({ highestRiftPressureSeen: 0 });
  }
}));

test('a position that holds fills everyone', () => withFreshSaves(() => {
  const rig = start('voltaic_sanctum_2', 'la_linea');
  rig.ctrl.enterWorldRegion('voltaic_sanctum_2', 'ruta3_linea');
  getPlayerAmmo(rig.world, rig.world.player).reserve.light = 0;
  clearZones(rig);
  tick(rig, 1);
  listen(rig);
  tick(rig, 0.2);
  assert.ok(getPlayerAmmo(rig.world, rig.world.player).reserve.light > 60, String(getAmmoReadout(rig.world, rig.world.player, rig.world.player.activeWeapon)?.reserve));
}));

test('an outing saved in a room of the route comes back to it, with its route and what was read', () => withFreshSaves(() => {
  const rig = start('cenizasAct4', 'la_orilla');
  rig.ctrl.enterWorldRegion('cenizasAct4', 'ruta4_orilla');
  use(rig, 'ruta4_orilla:nota');
  const save = captureRunSuspendSave(rig.world, rig.state.session, 'room_entry')!;
  // Another route is active by the time it is loaded: the outing keeps its own.
  updateNarrativeMemory({ activeRouteId: 'el_umbral' });
  const later = makeRig('K7M2QX');
  applyRunSuspendSave(later.world, JSON.parse(JSON.stringify(save)) as typeof save, later.state.session);
  assert.equal(region(later).sector.id, 'ruta4_orilla');
  assert.ok(hasRegionMark(later.world.runtime.worldRegion, 'ruta4_orilla:nota'));
  assert.deepEqual(region(later).sector.collisionGrid, region(rig).sector.collisionGrid);
}));

test('a refuge always says so, a cleared room too, and in ten outings every sign is seen', () => {
  const seen = new Set<string>();
  for (const id of Object.keys(ACT_OF)) for (const seed of ['A1', 'B2', 'C3', 'D4', 'E5', 'F6', 'G7', 'H8', 'J9', 'K1']) for (const route of CAMPAIGN_ROUTE_IDS) {
    const layoutSeed = id === 'bastionAct1' ? seed : `${seed}@${route}`;
    const map = resolveRegionForOuting(getBaseWorldRegionById(id)!, layoutSeed);
    for (const s of map.sectors) for (const g of s.gates) {
      const sign = readGateSign(map, { clearedZoneIds: [], layoutSeed }, g);
      if (sign) seen.add(sign);
      const target = map.sectorById[g.targetSectorId];
      if (sign === 'refuge') assert.equal(getSectorInfection(target).phase, 0);
      if (target.encounterZones.length > 0) assert.equal(readGateSign(map, { clearedZoneIds: target.encounterZones.map((z) => z.zoneId), layoutSeed }, g), 'over');
    }
  }
  assert.deepEqual([...seen].sort(), ['hand', 'helmet', 'planks', 'plates', 'refuge', 'shoes']);
});
