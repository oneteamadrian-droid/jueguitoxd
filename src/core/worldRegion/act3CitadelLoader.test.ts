import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMPAIGN_ROUTE_IDS } from '../narrative/campaignRoutes';
import { createDefaultNarrativeMemory } from '../narrative/narrativeMemory';
import { getCampaignActById } from '../../data/campaignActs';
import { VOLTAIC_SANCTUM_2_ID, getVoltaicSanctumRegion2, getWorldRegionById } from './ldtkLoader';
import {
  ACT3_CITADEL_ACT_ID,
  ACT3_CITADEL_ENTRY_SECTOR_ID,
  ACT3_CITADEL_LANDMARKS,
  ACT3_CITADEL_REFUGE_IDS,
  ACT3_CITADEL_REGION_ID,
  ACT3_CITADEL_SHARED_TRUTH,
  ACT3_CITADEL_SHORTCUT_IDS,
  ACT3_CITADEL_STORY_SLOTS,
  ACT3_CITADEL_WORLD_REGION_ID,
  getAct3CitadelRegion,
  getAct3CitadelSectorRole,
  getAct3LandmarkForSector,
  getAct3StorySlotsForSector,
  isAct3CitadelRefugeSector,
  isAct3CitadelRegionId,
  resolveAct3RouteConfidant,
  resolveAct3WrongMemoryRoom,
  validateAct3CitadelRegion,
  type Act3LandmarkId,
  type Act3StorySlotId,
} from './act3CitadelLoader';

test('act3CitadelLoader folds 8-sector voltaicSanctum2 into Act 3 without altering voltaic_sanctum_2 identity', () => {
  const act3 = getCampaignActById(ACT3_CITADEL_ACT_ID);
  assert.equal(act3.id, 'act_3_veil');
  assert.equal(act3.worldRegionId, ACT3_CITADEL_WORLD_REGION_ID);
  assert.equal(ACT3_CITADEL_WORLD_REGION_ID, 'voltaicSanctum2');
  assert.equal(ACT3_CITADEL_REGION_ID, VOLTAIC_SANCTUM_2_ID);

  const region = getAct3CitadelRegion();
  assert.equal(region, getVoltaicSanctumRegion2());
  assert.equal(region.regionId, VOLTAIC_SANCTUM_2_ID);
  assert.equal(region.sectors.length, 8);
  assert.equal(region.entrySectorId, ACT3_CITADEL_ENTRY_SECTOR_ID);

  assert.equal(getWorldRegionById(ACT3_CITADEL_WORLD_REGION_ID), region);
  assert.equal(getWorldRegionById(ACT3_CITADEL_REGION_ID), region);
  assert.equal(isAct3CitadelRegionId(ACT3_CITADEL_WORLD_REGION_ID), true);
  assert.equal(isAct3CitadelRegionId(ACT3_CITADEL_REGION_ID), true);
  assert.equal(isAct3CitadelRegionId('crucibleRegion1'), false);
});

test('validateAct3CitadelRegion proves all 4 landmarks, refuge, 10 story slots, 2 shortcuts & 3 route confidants resolve', () => {
  const report = validateAct3CitadelRegion();
  assert.equal(report.ok, true, `Validation errors: ${report.errors.join('; ')}`);
  assert.equal(report.reachableSectorIds.length, 8);
  assert.deepEqual(report.shortcutIds, [...ACT3_CITADEL_SHORTCUT_IDS].sort());
  assert.deepEqual(report.resolvedRouteIds, [...CAMPAIGN_ROUTE_IDS]);

  const expectedLandmarks: readonly Act3LandmarkId[] = [
    'observatorio_helado',
    'claustro_del_silencio',
    'salon_de_prismas',
    'cupula_del_velo',
  ];
  assert.deepEqual(report.resolvedLandmarkIds, expectedLandmarks);
  assert.equal(ACT3_CITADEL_LANDMARKS.length, 4);
  assert.equal(getAct3LandmarkForSector('capacitor_nave')?.name, 'Observatorio Helado');
  assert.equal(getAct3LandmarkForSector('phase_cloister')?.name, 'Claustro del Silencio');
  assert.equal(getAct3LandmarkForSector('static_promenade')?.name, 'Salón de Prismas');
  assert.equal(getAct3LandmarkForSector('resonator_causeway')?.name, 'Cúpula del Velo');

  const expectedSlots: readonly Act3StorySlotId[] = [
    'rehearsed_convo',
    'wrong_memory_room',
    'anhel_lantern',
    'nine_minutes',
    'mara_confession',
    'hundred_bodies',
    'first_echo_mirror',
    'seren_vex_list',
    'nera_dome',
    'sovereign_boss',
  ];
  assert.deepEqual(report.reachableStorySlotIds, expectedSlots);
  assert.equal(ACT3_CITADEL_STORY_SLOTS.length, expectedSlots.length);

  // Refuge contains zero encounter zones
  const region = getAct3CitadelRegion();
  assert.deepEqual(ACT3_CITADEL_REFUGE_IDS, ['sanctum_threshold']);
  for (const refugeId of ACT3_CITADEL_REFUGE_IDS) {
    assert.equal(isAct3CitadelRefugeSector(refugeId), true);
    assert.equal(getAct3CitadelSectorRole(refugeId), 'refuge');
    assert.equal(region.sectorById[refugeId].encounterZones.length, 0);
  }
  assert.equal(getAct3CitadelSectorRole('unknown_sector'), null);
  assert.ok(getAct3StorySlotsForSector('phase_cloister').some((s) => s.slotId === 'nine_minutes'));
  assert.ok(getAct3StorySlotsForSector('clockwork_vault_entry').some((s) => s.slotId === 'hundred_bodies'));
  assert.ok(getAct3StorySlotsForSector('resonator_causeway').some((s) => s.slotId === 'nera_dome'));
  assert.ok(getAct3StorySlotsForSector('sovereign_spire_arena').some((s) => s.slotId === 'sovereign_boss'));
});

test('resolveAct3RouteConfidant tells the same truth through Kael, Yhara, or Mara by active route', () => {
  const base = createDefaultNarrativeMemory();

  // Default fallback for legacy saves without activeRouteId -> La Línea (Kael)
  const fallback = resolveAct3RouteConfidant(base);
  assert.equal(fallback.routeId, 'la_linea');
  assert.equal(fallback.confidantId, 'kael');
  assert.equal(fallback.sharedTruth, ACT3_CITADEL_SHARED_TRUTH);

  const linea = resolveAct3RouteConfidant({ activeRouteId: 'la_linea' });
  const orilla = resolveAct3RouteConfidant({ activeRouteId: 'la_orilla' });
  const umbral = resolveAct3RouteConfidant({ activeRouteId: 'el_umbral' });

  assert.equal(linea.confidantId, 'kael');
  assert.equal(orilla.confidantId, 'yhara');
  assert.equal(umbral.confidantId, 'mara');

  // Same truth told by who trusts you most
  assert.equal(linea.sharedTruth, orilla.sharedTruth);
  assert.equal(orilla.sharedTruth, umbral.sharedTruth);
  assert.notEqual(linea.framingLine, orilla.framingLine);
  assert.notEqual(orilla.framingLine, umbral.framingLine);
});

test('resolveAct3WrongMemoryRoom inverts Act 1 Compuerta facts and handles legacy saves cleanly', () => {
  const base = createDefaultNarrativeMemory();

  // Sacrificed Ilsa -> room remembers holding the gate open and Ilsa thanks you
  const sacIlsa = resolveAct3WrongMemoryRoom({
    ...base,
    facts: ['act1.gate.sacrificed'],
    act1GateSacrificedAllyId: 'ilsa',
  });
  assert.equal(sacIlsa.kind, 'gate_held_open_instead');
  assert.equal(sacIlsa.speaker, 'Ilsa');
  assert.equal(sacIlsa.breath, 'C');
  assert.match(sacIlsa.invertedLine, /no cerrar/i);

  // Sacrificed Teo -> room remembers holding the gate open and Teo thanks you
  const sacTeo = resolveAct3WrongMemoryRoom({
    ...base,
    facts: ['act1.gate.sacrificed'],
    act1GateSacrificedAllyId: 'teo',
  });
  assert.equal(sacTeo.kind, 'gate_held_open_instead');
  assert.equal(sacTeo.speaker, 'Teo');
  assert.match(sacTeo.invertedLine, /aguantar/i);

  // Preserved -> room remembers closing the gate
  const preserved = resolveAct3WrongMemoryRoom({ ...base, facts: ['act1.gate.preserved'] });
  assert.equal(preserved.kind, 'gate_closed_instead');
  assert.match(preserved.invertedLine, /cerrarla/i);

  // Batteries disabled -> room remembers batteries still active
  const batteries = resolveAct3WrongMemoryRoom({ ...base, facts: ['act1.gate.batteries'] });
  assert.equal(batteries.kind, 'batteries_still_firing');
  assert.match(batteries.invertedLine, /baterías activas/i);

  // Legacy save with no Act 1 gate fact -> clean fallback
  const fallback = resolveAct3WrongMemoryRoom(base);
  assert.equal(fallback.kind, 'rollcall_four_living');
  assert.equal(fallback.mirroredFact, null);
});
