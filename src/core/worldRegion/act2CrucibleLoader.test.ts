import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMPAIGN_ROUTE_IDS } from '../narrative/campaignRoutes';
import { createDefaultNarrativeMemory } from '../narrative/narrativeMemory';
import { getCampaignActById } from '../../data/campaignActs';
import { CRUCIBLE_REGION_1_ID, getCrucibleRegion1, getWorldRegionById } from './ldtkLoader';
import {
  ACT2_CRUCIBLE_ACT_ID,
  ACT2_CRUCIBLE_ENTRY_SECTOR_ID,
  ACT2_CRUCIBLE_LANDMARKS,
  ACT2_CRUCIBLE_REFUGE_IDS,
  ACT2_CRUCIBLE_REGION_ID,
  ACT2_CRUCIBLE_SHORTCUT_IDS,
  ACT2_CRUCIBLE_STORY_SLOTS,
  ACT2_CRUCIBLE_WORLD_REGION_ID,
  getAct2CrucibleRegion,
  getAct2CrucibleSectorRole,
  getAct2LandmarkForSector,
  getAct2StorySlotsForSector,
  isAct2CrucibleRefugeSector,
  isAct2CrucibleRegionId,
  resolveAct2RouteOpening,
  validateAct2CrucibleRegion,
  type Act2LandmarkId,
  type Act2StorySlotId,
} from './act2CrucibleLoader';

test('act2CrucibleLoader folds 9-sector crucibleRegion1 into Act 2 without altering crucibleRegion1 identity', () => {
  const act2 = getCampaignActById(ACT2_CRUCIBLE_ACT_ID);
  assert.equal(act2.worldRegionId, ACT2_CRUCIBLE_WORLD_REGION_ID);
  assert.equal(ACT2_CRUCIBLE_WORLD_REGION_ID, 'crucibleRegion1');
  assert.equal(ACT2_CRUCIBLE_REGION_ID, CRUCIBLE_REGION_1_ID);

  const region = getAct2CrucibleRegion();
  assert.equal(region, getCrucibleRegion1());
  assert.equal(region.regionId, CRUCIBLE_REGION_1_ID);
  assert.equal(region.sectors.length, 9);
  assert.equal(region.entrySectorId, ACT2_CRUCIBLE_ENTRY_SECTOR_ID);

  assert.equal(getWorldRegionById(ACT2_CRUCIBLE_WORLD_REGION_ID), region);
  assert.equal(getWorldRegionById(ACT2_CRUCIBLE_REGION_ID), region);
  assert.equal(isAct2CrucibleRegionId(ACT2_CRUCIBLE_WORLD_REGION_ID), true);
  assert.equal(isAct2CrucibleRegionId(ACT2_CRUCIBLE_REGION_ID), true);
  assert.equal(isAct2CrucibleRegionId('bastionAct1'), false);
});

test('validateAct2CrucibleRegion proves all 5 landmarks, 2 safe refuges, 10 story slots, 3 shortcuts & 3 routes resolve', () => {
  const report = validateAct2CrucibleRegion();
  assert.equal(report.ok, true, `Validation errors: ${report.errors.join('; ')}`);
  assert.equal(report.reachableSectorIds.length, 9);
  assert.deepEqual(report.shortcutIds, [...ACT2_CRUCIBLE_SHORTCUT_IDS].sort());
  assert.deepEqual(report.resolvedRouteIds, [...CAMPAIGN_ROUTE_IDS]);

  const expectedLandmarks: readonly Act2LandmarkId[] = [
    'caldera_del_yunque',
    'galeria_nueve',
    'puente_de_escoria',
    'santuario_igneo',
    'altar_de_fundicion',
  ];
  assert.deepEqual(report.resolvedLandmarkIds, expectedLandmarks);
  assert.equal(ACT2_CRUCIBLE_LANDMARKS.length, 5);
  assert.equal(getAct2LandmarkForSector('foundry_watch')?.name, 'Caldera del Yunque');
  assert.equal(getAct2LandmarkForSector('obsidian_bridge')?.name, 'Puente de Escoria');
  assert.equal(getAct2LandmarkForSector('architect_forge_arena')?.name, 'Altar de Fundición');
  assert.equal(getAct2LandmarkForSector('crucible_sanctum')?.name, 'Santuario Ígneo');
  assert.equal(getAct2LandmarkForSector('flooded_catacomb_entry')?.name, 'Galería Nueve');

  const expectedSlots: readonly Act2StorySlotId[] = [
    'route_opening',
    'nadir_overwatch',
    'olmedo_papers_1',
    'olmedo_papers_2',
    'korvus_confession',
    'galeria_nueve',
    'descent_entry',
    'olmedo_papers_3',
    'fire_decision',
    'olmedo_boss',
  ];
  assert.deepEqual(report.reachableStorySlotIds, expectedSlots);
  assert.equal(ACT2_CRUCIBLE_STORY_SLOTS.length, expectedSlots.length);

  // Refuges contain zero encounter zones
  const region = getAct2CrucibleRegion();
  assert.deepEqual(ACT2_CRUCIBLE_REFUGE_IDS, ['outpost_gate', 'crucible_sanctum']);
  for (const refugeId of ACT2_CRUCIBLE_REFUGE_IDS) {
    assert.equal(isAct2CrucibleRefugeSector(refugeId), true);
    assert.equal(getAct2CrucibleSectorRole(refugeId), 'refuge');
    assert.equal(region.sectorById[refugeId].encounterZones.length, 0);
  }
  assert.equal(getAct2CrucibleSectorRole('unknown_sector'), null);
  assert.ok(getAct2StorySlotsForSector('flooded_catacomb_entry').some((s) => s.slotId === 'descent_entry'));
  assert.ok(getAct2StorySlotsForSector('crucible_sanctum').some((s) => s.slotId === 'fire_decision'));
});

test('resolveAct2RouteOpening maps all 3 routes and all 3 Act 1 truce variants of La Orilla cleanly', () => {
  const base = createDefaultNarrativeMemory();

  // Default fallback (legacy save with no activeRouteId) -> La Línea
  const fallback = resolveAct2RouteOpening(base);
  assert.equal(fallback.routeId, 'la_linea');
  assert.equal(fallback.title, 'El turno de noche');
  assert.equal(fallback.guideId, 'kael');
  assert.match(fallback.premise, /horno/i);

  // Route 1: La Línea (Kael)
  const linea = resolveAct2RouteOpening({ ...base, activeRouteId: 'la_linea' });
  assert.equal(linea.routeId, 'la_linea');
  assert.equal(linea.title, 'El turno de noche');
  assert.equal(linea.guideId, 'kael');
  assert.equal(linea.focusSectorId, 'foundry_watch');

  // Route 2a: La Orilla + act1.truce.teru_shot -> Ithe offers water
  const orillaWater = resolveAct2RouteOpening({
    ...base,
    activeRouteId: 'la_orilla',
    facts: ['act1.truce.teru_shot'],
  });
  assert.equal(orillaWater.routeId, 'la_orilla');
  assert.equal(orillaWater.title, 'La cola del horno');
  assert.equal(orillaWater.guideId, 'yhara');
  assert.equal(orillaWater.truceVariant, 'ithe_offers_water');
  assert.equal(orillaWater.itheOffersWater, true);
  assert.equal(orillaWater.yharaBodiesCount, 1);
  assert.equal(orillaWater.weaponsDrawnSilent, false);

  // Route 2b: La Orilla + act1.truce.watched -> Yhara brings two bodies
  const orillaTwoBodies = resolveAct2RouteOpening({
    ...base,
    activeRouteId: 'la_orilla',
    facts: ['act1.truce.watched'],
  });
  assert.equal(orillaTwoBodies.truceVariant, 'yhara_two_bodies');
  assert.equal(orillaTwoBodies.itheOffersWater, false);
  assert.equal(orillaTwoBodies.yharaBodiesCount, 2);
  assert.equal(orillaTwoBodies.weaponsDrawnSilent, false);

  // Route 2c: La Orilla + act1.truce.broken -> weapons drawn & silent
  const orillaBroken = resolveAct2RouteOpening({
    ...base,
    activeRouteId: 'la_orilla',
    facts: ['act1.truce.broken'],
  });
  assert.equal(orillaBroken.truceVariant, 'weapons_drawn_silent');
  assert.equal(orillaBroken.itheOffersWater, false);
  assert.equal(orillaBroken.weaponsDrawnSilent, true);

  // Route 3: El Umbral (Mara)
  const umbral = resolveAct2RouteOpening({ ...base, activeRouteId: 'el_umbral' });
  assert.equal(umbral.routeId, 'el_umbral');
  assert.equal(umbral.title, 'Las voces de abajo');
  assert.equal(umbral.guideId, 'mara');
  assert.equal(umbral.focusSectorId, 'flooded_catacomb_entry');
  assert.match(umbral.premise, /ardiendo/i);
});
