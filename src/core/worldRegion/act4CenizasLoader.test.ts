import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../engine/EventBus';
import { CAMPAIGN_ROUTE_IDS } from '../narrative/campaignRoutes';
import { createDefaultNarrativeMemory } from '../narrative/narrativeMemory';
import type { GameEvents } from '../types';
import { World } from '../World';
import { getCampaignActById } from '../../data/campaignActs';
import {
  BASTION_REGION_ID,
  CRUCIBLE_REGION_1_ID,
  PILOT_REGION_ID,
  VOLTAIC_SANCTUM_2_ID,
  getBastionAct1Region,
  getCrucibleRegion1,
  getPilotWorldRegion,
  getVoltaicSanctumRegion2,
  getWorldRegionById,
} from './ldtkLoader';
import {
  ACT4_CENIZAS_ACT_ID,
  CENIZAS_ASH_RAIN_HEX,
  CENIZAS_ENTRY_SECTOR_ID,
  CENIZAS_FLARE_RED_HEX,
  CENIZAS_LANDMARK_IDS,
  CENIZAS_ORDERED_ROUTE,
  CENIZAS_REFUGE_IDS,
  CENIZAS_REGION_ID,
  CENIZAS_SHORTCUT_IDS,
  CENIZAS_STORY_SLOTS,
  getCenizasAct4Region,
  getCenizasSectorRole,
  getCenizasStorySlotsForSector,
  isCenizasLandmarkSector,
  isCenizasRefugeSector,
  isCenizasRegionId,
  resolveAct4RouteOpening,
  resolveRefineryValveBypass,
  validateCenizasAct4Region,
  type CenizasStorySlotId,
} from './act4CenizasLoader';
import { REGION_CELL } from './worldRegionTypes';
import {
  enterWorldRegion,
  interactWorldRegionNearby,
  isRegionGateUnlocked,
  updateWorldRegionRuntime,
} from '../../systems/worldRegionRuntime';

test('cenizasAct4.ldtk.json loads cleanly with zero regressions on all 4 existing LDtk maps', () => {
  const act4 = getCampaignActById(ACT4_CENIZAS_ACT_ID);
  assert.equal(act4.id, 'act_4_ashes');
  assert.equal(act4.worldRegionId, CENIZAS_REGION_ID);
  assert.equal(CENIZAS_REGION_ID, 'cenizasAct4');

  const cenizas = getCenizasAct4Region();
  assert.equal(cenizas.regionId, CENIZAS_REGION_ID);
  assert.equal(cenizas.entrySectorId, CENIZAS_ENTRY_SECTOR_ID);
  assert.equal(cenizas.entrySpawnId, 'hub_entry');
  assert.equal(cenizas.sectors.length, 8);
  assert.equal(getWorldRegionById(CENIZAS_REGION_ID), cenizas);
  assert.equal(isCenizasRegionId(CENIZAS_REGION_ID), true);
  assert.equal(isCenizasRegionId(BASTION_REGION_ID), false);

  // Zero regressions on the 4 existing LDtk maps
  assert.equal(getBastionAct1Region().sectors.length, 10);
  assert.equal(getCrucibleRegion1().sectors.length, 9);
  assert.equal(getVoltaicSanctumRegion2().sectors.length, 8);
  assert.equal(getPilotWorldRegion().sectors.length, 3);
  assert.equal(getWorldRegionById(BASTION_REGION_ID)?.regionId, BASTION_REGION_ID);
  assert.equal(getWorldRegionById(CRUCIBLE_REGION_1_ID)?.regionId, CRUCIBLE_REGION_1_ID);
  assert.equal(getWorldRegionById(VOLTAIC_SANCTUM_2_ID)?.regionId, VOLTAIC_SANCTUM_2_ID);
  assert.equal(getWorldRegionById(PILOT_REGION_ID)?.regionId, PILOT_REGION_ID);
});

test('validateCenizasAct4Region proves BFS reachability of all 8 sectors, 8 story beats, 3 routes, refuges & Salinar lighting', () => {
  const cenizas = getCenizasAct4Region();
  const report = validateCenizasAct4Region(cenizas);
  assert.equal(report.ok, true, `Validation errors: ${report.errors.join('; ')}`);
  assert.equal(report.reachableSectorIds.length, 8);
  assert.deepEqual(report.shortcutIds, [...CENIZAS_SHORTCUT_IDS].sort());
  assert.deepEqual(report.resolvedRouteIds, [...CAMPAIGN_ROUTE_IDS]);

  const expectedSlots: readonly CenizasStorySlotId[] = [
    'third_post',
    'echo_warnings',
    'mariscal_leal',
    'km9_confession',
    'los_nueve',
    'tribunal',
    'el_deposito',
    'ada_rivas',
  ];
  assert.deepEqual(report.reachableStorySlotIds, expectedSlots);
  assert.equal(CENIZAS_STORY_SLOTS.length, expectedSlots.length);
  assert.equal(CENIZAS_ORDERED_ROUTE.filter((e) => e.kind === 'spine').length, 7);
  assert.equal(CENIZAS_ORDERED_ROUTE.filter((e) => e.kind === 'shortcut').length, 3);

  // Refuges vs Landmarks & 0 encounterZones in refuges
  assert.deepEqual(CENIZAS_REFUGE_IDS, ['cenizas_r1_tercer_poste', 'cenizas_r2_puesto_lluvia']);
  assert.equal(CENIZAS_LANDMARK_IDS.length, 6);
  for (const id of CENIZAS_REFUGE_IDS) {
    assert.equal(getCenizasSectorRole(id), 'refuge');
    assert.equal(isCenizasRefugeSector(id), true);
    assert.equal(isCenizasLandmarkSector(id), false);
    assert.equal(cenizas.sectorById[id].encounterZones.length, 0);
  }
  for (const id of CENIZAS_LANDMARK_IDS) {
    assert.equal(getCenizasSectorRole(id), 'landmark');
    assert.equal(isCenizasLandmarkSector(id), true);
    assert.ok(cenizas.sectorById[id].encounterZones.length >= 1, `${id} should have combat encounterZone`);
    assert.ok(cenizas.sectorById[id].collisionGrid.includes(REGION_CELL.COVER), `${id} should have destructible covers`);
  }
  assert.equal(getCenizasSectorRole('unknown_sector'), null);
  assert.ok(getCenizasStorySlotsForSector('cenizas_l3_bastion_ceniza').some((s) => s.slotId === 'mariscal_leal'));
  assert.ok(getCenizasStorySlotsForSector('cenizas_l3_bastion_ceniza').some((s) => s.slotId === 'km9_confession'));
  assert.ok(getCenizasStorySlotsForSector('cenizas_l6_deposito').some((s) => s.slotId === 'el_deposito'));
  assert.ok(getCenizasStorySlotsForSector('cenizas_l6_deposito').some((s) => s.slotId === 'ada_rivas'));

  // All lights adhere strictly to Salinar flare-red (#d9534f) & ash-rain (#b5c2b7)
  for (const sec of cenizas.sectors) {
    assert.ok(sec.lights.length >= 4, `${sec.id} should have Salinar lights`);
    for (const lt of sec.lights) {
      assert.ok(
        lt.color === CENIZAS_FLARE_RED_HEX || lt.color === CENIZAS_ASH_RAIN_HEX,
        `Light ${lt.id} in ${sec.id} uses off-palette color ${lt.color}`,
      );
    }
  }
});

test('resolveAct4RouteOpening resolves all 3 Act 4 route chapters and Act 1 broken-truce weapon surrender', () => {
  const base = createDefaultNarrativeMemory();

  // Legacy default -> La línea (Kael)
  const legacy = resolveAct4RouteOpening(base);
  assert.equal(legacy.routeId, 'la_linea');
  assert.equal(legacy.title, 'La línea');
  assert.equal(legacy.guideId, 'kael');
  assert.equal(legacy.requiresWeaponSurrender, false);

  // La otra orilla (Yhara) with truce unbroken vs broken
  const orillaIthe = resolveAct4RouteOpening({ activeRouteId: 'la_orilla', facts: ['act1.truce.teru_shot'] });
  assert.equal(orillaIthe.title, 'La otra orilla');
  assert.equal(orillaIthe.guideId, 'yhara');
  assert.equal(orillaIthe.requiresWeaponSurrender, false);
  assert.equal(orillaIthe.truceCondition, 'ithe_vouch');

  const orillaBroken = resolveAct4RouteOpening({ activeRouteId: 'la_orilla', facts: ['act1.truce.broken'] });
  assert.equal(orillaBroken.title, 'La otra orilla');
  assert.equal(orillaBroken.requiresWeaponSurrender, true);
  assert.equal(orillaBroken.truceCondition, 'surrender_weapon');

  // El tercer poste (Mara)
  const umbral = resolveAct4RouteOpening({ activeRouteId: 'el_umbral', facts: [] });
  assert.equal(umbral.title, 'El tercer poste');
  assert.equal(umbral.guideId, 'mara');
  assert.equal(umbral.requiresWeaponSurrender, false);

  // Refinery second-valve bypass when echo warning 1 believed
  assert.equal(resolveRefineryValveBypass({ facts: [] }).bypassAvailable, false);
  assert.equal(resolveRefineryValveBypass({ facts: ['act4.echo.believed'] }).bypassAvailable, true);
  assert.equal(resolveRefineryValveBypass({ facts: [] }, true).bypassAvailable, true);
});

test('Cenizas permanent ShortcutSwitch unlocks gate and links L3 Bastión de Ceniza back to Refuge R1', () => {
  const world = new World(new EventBus<GameEvents>(2), 'CENIZAS_SW');
  const st = enterWorldRegion(world, CENIZAS_REGION_ID, 'cenizas_l3_bastion_ceniza', 'from_l2');
  const l3 = getCenizasAct4Region().sectorById.cenizas_l3_bastion_ceniza;
  const sw = l3.switches.find((s) => s.shortcutId === 'shortcut_r1_bastion')!;
  assert.ok(sw);
  assert.equal(isRegionGateUnlocked(st, 'shortcut_r1_bastion'), false);

  world.player.x = sw.x;
  world.player.y = sw.y;
  const inter = interactWorldRegionNearby(world, world.player);
  assert.equal(inter.kind, 'shortcut_unlocked');
  assert.equal(isRegionGateUnlocked(st, 'shortcut_r1_bastion'), true);

  const gate = l3.gates.find((g) => g.lockKey === 'shortcut_r1_bastion')!;
  world.runtime.worldRegion!.clearedZoneIds.push(...l3.encounterZones.map((z) => z.zoneId));
  world.player.x = gate.x + gate.width * 0.5;
  world.player.y = gate.y + gate.height * 0.5;
  const step = updateWorldRegionRuntime(world, 0.016);
  assert.equal(step.transitionedToSectorId, 'cenizas_r1_tercer_poste');
});
