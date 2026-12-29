import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMPAIGN_ROUTE_IDS,
  evaluateAct1RouteSeeds,
  getActiveCampaignRoute,
  isCampaignRouteId,
  selectCampaignRoute,
} from './campaignRoutes';
import { createDefaultNarrativeMemory, sanitizeNarrativeMemory } from './narrativeMemory';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import { createDefaultWorldSaveV2, getNarrativeMemory, loadWorldSaveV2, saveWorldSaveV2 } from '../save/worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from '../save/worldSaveTypes';

function createMemoryStorage(): RunSaveStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('CAMPAIGN_ROUTE_IDS exposes exactly the 3 canonical routes and validates ids strictly', () => {
  assert.deepEqual(CAMPAIGN_ROUTE_IDS, ['la_linea', 'la_orilla', 'el_umbral']);
  assert.equal(isCampaignRouteId('la_linea'), true);
  assert.equal(isCampaignRouteId('la_orilla'), true);
  assert.equal(isCampaignRouteId('el_umbral'), true);
  assert.equal(isCampaignRouteId('other_route'), false);
  assert.equal(isCampaignRouteId(null), false);
});

test('evaluateAct1RouteSeeds stays locked before Centinela and opens all 3 natural route seeds after Act 1', () => {
  const pre = evaluateAct1RouteSeeds(createDefaultNarrativeMemory());
  assert.equal(pre.act1Completed, false);
  assert.equal(pre.activeRouteId, null);
  assert.equal(pre.naturalLeadRouteId, 'la_linea');
  for (const id of CAMPAIGN_ROUTE_IDS) {
    assert.equal(pre.routes[id].available, false);
  }

  const postLinea = evaluateAct1RouteSeeds({
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'act1.gate.sacrificed', 'act1.montes.finished', 'act1.brun.saved'],
  });
  assert.equal(postLinea.act1Completed, true);
  assert.equal(postLinea.naturalLeadRouteId, 'la_linea');
  assert.equal(postLinea.routes.la_linea.available, true);
  assert.equal(postLinea.routes.la_linea.naturalLead, true);
  assert.ok(postLinea.routes.la_linea.affinity > postLinea.routes.la_orilla.affinity);

  const postOrilla = evaluateAct1RouteSeeds({
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'story.act1.shared_water', 'act1.truce.watched', 'marea.lamps.relit'],
  });
  assert.equal(postOrilla.naturalLeadRouteId, 'la_orilla');
  assert.equal(postOrilla.routes.la_orilla.stance, 'open');
  assert.equal(postOrilla.routes.la_orilla.guideId, 'yhara');

  const postOrillaStrained = evaluateAct1RouteSeeds({
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'act1.truce.broken', 'story.act1.shot_wounded_sahri'],
  });
  assert.equal(postOrillaStrained.routes.la_orilla.available, true);
  assert.equal(postOrillaStrained.routes.la_orilla.stance, 'strained');
  assert.match(postOrillaStrained.routes.la_orilla.departureLine, /armas/i);

  const postUmbral = evaluateAct1RouteSeeds({
    ...createDefaultNarrativeMemory(),
    facts: ['act1.boss.defeated', 'act1.montes.relieved', 'act1.lia.rested', 'story.act1.closed_eyes'],
    restedNames: ['rosa_uran', 'lia_estevez'],
  });
  assert.equal(postUmbral.naturalLeadRouteId, 'el_umbral');
  assert.equal(postUmbral.routes.el_umbral.stance, 'open');
  assert.equal(postUmbral.routes.el_umbral.guideId, 'mara');
});

test('selectCampaignRoute persists activeRouteId without writing any StoryFactId', () => {
  const store = createMemoryStorage();
  const base = createDefaultWorldSaveV2(10);
  base.narrativeMemory = { ...createDefaultNarrativeMemory(), facts: ['act1.boss.defeated'] };
  saveWorldSaveV2(base, store);

  assert.equal(getActiveCampaignRoute(getNarrativeMemory(store)), null);

  const res = selectCampaignRoute('la_orilla', store);
  assert.equal(res.ok, true);
  assert.equal(res.routeId, 'la_orilla');
  assert.equal(getActiveCampaignRoute(getNarrativeMemory(store)), 'la_orilla');
  assert.deepEqual(getNarrativeMemory(store).facts, ['act1.boss.defeated']);

  const seeds = evaluateAct1RouteSeeds(getNarrativeMemory(store));
  assert.equal(seeds.activeRouteId, 'la_orilla');
});

test('legacy NarrativeMemory without PR 5 optional fields loads losslessly and strips invalid route values', () => {
  const store = createMemoryStorage();
  const legacySave = createDefaultWorldSaveV2(42);
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify({
    ...legacySave,
    narrativeMemory: {
      ...createDefaultNarrativeMemory(),
      runsCompleted: 2,
      facts: ['act1.boss.defeated'],
    },
  }));
  const loaded = loadWorldSaveV2(store).narrativeMemory!;
  assert.deepEqual(loaded, {
    ...createDefaultNarrativeMemory(),
    runsCompleted: 2,
    facts: ['act1.boss.defeated'],
  });
  assert.equal('activeRouteId' in loaded, false);
  assert.equal('amarraBellRung' in loaded, false);
  assert.equal('amarraBed7Seen' in loaded, false);

  const sanitizedBad = sanitizeNarrativeMemory({
    ...createDefaultNarrativeMemory(),
    activeRouteId: 'not_a_route',
    amarraBellRung: 'yes',
    amarraBed7Seen: 1,
  });
  assert.equal(sanitizedBad.activeRouteId, undefined);
  assert.equal(sanitizedBad.amarraBellRung, undefined);
  assert.equal(sanitizedBad.amarraBed7Seen, undefined);

  const sanitizedGood = sanitizeNarrativeMemory({
    ...createDefaultNarrativeMemory(),
    activeRouteId: 'el_umbral',
    amarraBellRung: true,
    amarraBed7Seen: true,
  });
  assert.equal(sanitizedGood.activeRouteId, 'el_umbral');
  assert.equal(sanitizedGood.amarraBellRung, true);
  assert.equal(sanitizedGood.amarraBed7Seen, true);
});
