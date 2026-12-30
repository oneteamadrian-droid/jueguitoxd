import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../engine/EventBus';
import { ACT1_LAMP_AMBER_HEX, ACT1_LAMP_HOT_HEX } from '../../data/visualPalette';
import type { GameEvents } from '../types';
import { World } from '../World';
import {
  BASTION_ENTRY_SECTOR_ID,
  BASTION_LANDMARK_IDS,
  BASTION_ORDERED_ROUTE,
  BASTION_REFUGE_IDS,
  BASTION_REGION_ID,
  BASTION_SHORTCUT_IDS,
  BASTION_STORY_SLOTS,
  BASTION_STRETCH_IDS,
  getBastionAct1Region,
  getBastionSectorRole,
  getBastionStorySlotsForSector,
  isBastionLandmarkSector,
  isBastionRefugeSector,
  isBastionStretchSector,
  validateBastionAct1Region,
  type BastionStoryBeatId,
} from './bastionAct1Loader';
import {
  CRUCIBLE_REGION_1_ID,
  PILOT_REGION_ID,
  VOLTAIC_SANCTUM_2_ID,
  getCrucibleRegion1,
  getPilotWorldRegion,
  getVoltaicSanctumRegion2,
  getWorldRegionById,
} from './ldtkLoader';
import { REGION_CELL } from './worldRegionTypes';
import {
  enterWorldRegion,
  interactWorldRegionNearby,
  isRegionGateUnlocked,
  updateWorldRegionRuntime,
} from '../../systems/worldRegionRuntime';

test('bastionAct1.ldtk.json loads cleanly alongside the 3 existing maps without altering them', () => {
  const bastion = getBastionAct1Region();
  assert.equal(bastion.regionId, BASTION_REGION_ID);
  assert.equal(bastion.entrySectorId, BASTION_ENTRY_SECTOR_ID);
  assert.equal(bastion.sectors.length, 10);
  assert.equal(getWorldRegionById(BASTION_REGION_ID), bastion);

  // Existing 3 region maps remain intact
  assert.equal(getPilotWorldRegion().sectors.length, 3);
  assert.equal(getCrucibleRegion1().sectors.length, 9);
  assert.equal(getVoltaicSanctumRegion2().sectors.length, 8);
  assert.equal(getWorldRegionById(PILOT_REGION_ID)?.regionId, PILOT_REGION_ID);
  assert.equal(getWorldRegionById(CRUCIBLE_REGION_1_ID)?.regionId, CRUCIBLE_REGION_1_ID);
  assert.equal(getWorldRegionById(VOLTAIC_SANCTUM_2_ID)?.regionId, VOLTAIC_SANCTUM_2_ID);
});

test('validateBastionAct1Region proves every Act 1 story beat, refuge, landmark, shortcut & sodium-amber light', () => {
  const bastion = getBastionAct1Region();
  const report = validateBastionAct1Region(bastion);
  assert.equal(report.ok, true, `Validation errors: ${report.errors.join('; ')}`);
  assert.equal(report.reachableSectorIds.length, 10);

  const requiredBeats: readonly BastionStoryBeatId[] = [
    'rollcall',
    'tregua',
    'lia',
    'historia_s1',
    'battery_switch_1',
    'trapped_crate',
    'brun',
    'ilsa_letter',
    'historia_s2',
    'historia_r2',
    'battery_switch_2',
    'compuerta',
    'antechamber',
    'centinela',
  ];
  for (const beat of requiredBeats) {
    assert.ok(report.reachableBeatIds.includes(beat), `Story beat "${beat}" must be reachable`);
  }
  assert.equal(BASTION_STORY_SLOTS.length, requiredBeats.length);
  assert.deepEqual(report.shortcutIds, [...BASTION_SHORTCUT_IDS].sort());
  assert.ok(BASTION_ORDERED_ROUTE.filter((e) => e.kind === 'spine').length === 9);
  assert.ok(BASTION_ORDERED_ROUTE.filter((e) => e.kind === 'shortcut').length === 4);

  // Roles & refuges
  assert.equal(BASTION_REFUGE_IDS.length, 2);
  assert.equal(BASTION_LANDMARK_IDS.length, 5);
  assert.equal(BASTION_STRETCH_IDS.length, 3);
  for (const id of BASTION_REFUGE_IDS) {
    assert.equal(getBastionSectorRole(id), 'refuge');
    assert.equal(isBastionRefugeSector(id), true);
    assert.equal(bastion.sectorById[id].encounterZones.length, 0);
  }
  for (const id of BASTION_LANDMARK_IDS) {
    assert.equal(isBastionLandmarkSector(id), true);
  }
  for (const id of BASTION_STRETCH_IDS) {
    assert.equal(isBastionStretchSector(id), true);
  }
  assert.equal(getBastionSectorRole('unknown_sector'), null);
  assert.ok(getBastionStorySlotsForSector('bastion_b2_patio_municion').some((s) => s.beatId === 'battery_switch_1'));
  assert.ok(getBastionStorySlotsForSector('bastion_b2_patio_municion').some((s) => s.beatId === 'trapped_crate'));
  assert.ok(bastion.sectorById.bastion_b3_galeria_pistones.collisionGrid.includes(REGION_CELL.SECRET_WALL));

  // All Bastión lights stay strictly within the Act 1 sodium-amber palette
  for (const sec of bastion.sectors) {
    assert.ok(sec.lights.length >= 3, `Sector ${sec.id} should have sodium lights`);
    for (const light of sec.lights) {
      assert.ok(
        light.color === ACT1_LAMP_AMBER_HEX || light.color === ACT1_LAMP_HOT_HEX,
        `Light ${light.id} in ${sec.id} uses unexpected color ${light.color}`,
      );
    }
  }
});

test('Bastión permanent bulkhead ShortcutSwitch unlocks gate and links B2 back to Refuge R1', () => {
  const world = new World(new EventBus<GameEvents>(2), 'BASTION_SW');
  const st = enterWorldRegion(world, BASTION_REGION_ID, 'bastion_b2_patio_municion', 'from_s1');
  const b2 = getBastionAct1Region().sectorById.bastion_b2_patio_municion;
  const sw = b2.switches.find((s) => s.shortcutId === 'shortcut_r1_patio')!;
  assert.ok(sw);
  assert.equal(isRegionGateUnlocked(st, 'shortcut_r1_patio'), false);

  world.player.x = sw.x;
  world.player.y = sw.y;
  const inter = interactWorldRegionNearby(world, world.player);
  assert.equal(inter.kind, 'shortcut_unlocked');
  assert.equal(isRegionGateUnlocked(st, 'shortcut_r1_patio'), true);

  const gate = b2.gates.find((g) => g.lockKey === 'shortcut_r1_patio')!;
  world.runtime.worldRegion!.clearedZoneIds.push(...b2.encounterZones.map((z) => z.zoneId));
  world.player.x = gate.x + gate.width * 0.5;
  world.player.y = gate.y + gate.height * 0.5;
  const step = updateWorldRegionRuntime(world, 0.016);
  assert.equal(step.transitionedToSectorId, 'bastion_r1_casamata_sur');
});
