/** The map of an outing shows the act that is being played, with the rooms of its route. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { HudSnapshot } from '../core/types';
import { chooseRegionMap } from '../core/worldRegion/regionMapView';
import type { CampaignActId } from '../data/campaignActs';
import { ROUTE_ROOMS } from '../data/routeRooms';
import { makeRig, place, region, tick, withFreshSaves, type Rig } from '../systems/story/storySceneRig.testkit';
import { RegionWorldMapModal } from './RegionWorldMapModal';

const ACTS: readonly CampaignActId[] = ['act_1_bastion', 'act_2_crucible', 'act_3_veil', 'act_4_ashes', 'act_5_throne'];
const noop = (): void => undefined;
const draw = (rig: Rig, over: Partial<HudSnapshot> = {}): string =>
  renderToStaticMarkup(createElement(RegionWorldMapModal, { hud: { ...rig.ctrl.getSnapshot(), ...over }, onFastTravel: noop, onClose: noop })).replace(/&amp;/g, '&');

test('in every act [M] opens the map of that act, with where you are, and no other world', () => {
  ACTS.forEach((act, i) => withFreshSaves(() => {
    const rig = makeRig('K7M2QX');
    launchExpeditionFromHub(rig.ctrl, rig.state, act);
    tick(rig, 0.1);
    const html = draw(rig);
    const { region: map, sector } = region(rig);
    assert.ok(html.includes(`Acto ${['I', 'II', 'III', 'IV', 'V'][i]} · Mapa [M] · 1 de ${map.sectors.length} descubiertos`), html.slice(0, 900));
    assert.ok(html.includes(map.title) && html.includes(sector.name));
    assert.equal(html.split('>Aquí<').length, 2);
    assert.ok(!html.includes('world-map-tab-'), 'there is nothing to choose away from a travel point');
    if (i !== 1) assert.ok(!html.includes('Las Tierras del Crisol'));
  }));
});

test('the room of the route is on the map once it is seen, and only the one of that route', () => {
  for (const route of ['la_linea', 'la_orilla', 'el_umbral'] as const) for (const act of [2, 3, 4, 5]) withFreshSaves(() => {
    updateNarrativeMemory({ activeRouteId: route });
    const rig = makeRig('K7M2QX');
    launchExpeditionFromHub(rig.ctrl, rig.state, ACTS[act - 1]);
    tick(rig, 0.1);
    const { region: map } = region(rig);
    const [mine] = ROUTE_ROOMS.filter((r) => r.route === route && r.regionId === map.regionId);
    assert.deepEqual(map.sectors.filter((s) => s.id.startsWith('ruta')).map((s) => s.id), [mine.id]);
    const spots = map.sectors.map((s) => `${s.mapPos?.x}:${s.mapPos?.y}`);
    assert.equal(new Set(spots).size, spots.length, 'no two rooms in the same place');
    assert.ok(!draw(rig).includes(mine.name));
    rig.ctrl.enterWorldRegion(map.regionId, mine.id);
    tick(rig, 0.1);
    assert.ok(draw(rig).includes(mine.name));
  });
});

test('walking through a door leaves both rooms seen, also after coming back in another outing', () => withFreshSaves(() => {
  const rig = makeRig('K7M2QX');
  launchExpeditionFromHub(rig.ctrl, rig.state, ACTS[0]);
  tick(rig, 0.1);
  const gate = region(rig).sector.gates.find((g) => !g.lockKey)!;
  place(rig, gate.x + gate.width / 2, gate.y + gate.height / 2);
  tick(rig, 2);
  assert.equal(region(rig).sector.id, gate.targetSectorId);
  const { name } = region(rig).sector;
  assert.ok(draw(rig).includes('· 2 de 10 descubiertos'));
  rig.ctrl.returnToCityHub();
  tick(rig, 0.1);
  launchExpeditionFromHub(rig.ctrl, rig.state, ACTS[0]);
  tick(rig, 0.1);
  assert.ok(draw(rig).includes(name));
}));

test('at a travel point there is somewhere to go, and in Amarra both regions are there to choose', () => {
  assert.deepEqual(chooseRegionMap('bastionAct1', null, false, true).tabs.map((t) => t.regionId), ['bastionAct1']);
  assert.equal(chooseRegionMap('voltaic_sanctum_2', null, false, false).regionId, 'voltaic_sanctum_2', 'the act you are in is never locked');
  const travel = chooseRegionMap('crucible_region_1', 'voltaic_sanctum_2', true, true);
  assert.deepEqual([travel.regionId, travel.tabs.length], ['voltaic_sanctum_2', 2]);
  const closed = chooseRegionMap(null, 'voltaic_sanctum_2', true, false);
  assert.deepEqual([closed.regionId, closed.tabs.map((t) => Boolean(t.lockedBy))], ['crucible_region_1', [false, true]]);
});
