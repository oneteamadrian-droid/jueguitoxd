import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../engine/EventBus';
import { createDefaultNarrativeMemory } from '../narrative/narrativeMemory';
import type { GameEvents } from '../types';
import { World } from '../World';
import { getCampaignActById } from '../../data/campaignActs';
import {
  BASTION_REGION_ID,
  CENIZAS_REGION_ID,
  CRUCIBLE_REGION_1_ID,
  PILOT_REGION_ID,
  VOLTAIC_SANCTUM_2_ID,
  getBastionAct1Region,
  getCenizasAct4Region,
  getCrucibleRegion1,
  getPilotWorldRegion,
  getVoltaicSanctumRegion2,
  getWorldRegionById,
} from './ldtkLoader';
import {
  ACT5_TRONO_ACT_ID,
  TRONO_ENTRY_SECTOR_ID,
  TRONO_LANDMARK_IDS,
  TRONO_ORDERED_ROUTE,
  TRONO_REFUGE_IDS,
  TRONO_REGION_ID,
  TRONO_SHORTCUT_IDS,
  TRONO_STORY_SLOTS,
  TRONO_TABLE_LINEN_HEX,
  TRONO_WARM_WHITE_HEX,
  getTronoAct5Region,
  getTronoSectorRole,
  getTronoStorySlotsForSector,
  isTronoLandmarkSector,
  isTronoRefugeSector,
  isTronoRegionId,
  resolveAntesalaSurvivors,
  validateTronoAct5Region,
  type TronoStorySlotId,
} from './act5TronoLoader';
import { REGION_CELL } from './worldRegionTypes';
import {
  enterWorldRegion,
  interactWorldRegionNearby,
  isRegionGateUnlocked,
  updateWorldRegionRuntime,
} from '../../systems/worldRegionRuntime';

test('tronoAct5.ldtk.json loads cleanly with zero regressions on all 5 existing LDtk maps', () => {
  const act5 = getCampaignActById(ACT5_TRONO_ACT_ID);
  assert.equal(act5.id, 'act_5_throne');
  assert.equal(act5.worldRegionId, TRONO_REGION_ID);
  assert.equal(TRONO_REGION_ID, 'tronoAct5');

  const trono = getTronoAct5Region();
  assert.equal(trono.regionId, TRONO_REGION_ID);
  assert.equal(trono.entrySectorId, TRONO_ENTRY_SECTOR_ID);
  assert.equal(trono.entrySpawnId, 'hub_entry');
  assert.equal(trono.sectors.length, 6);
  assert.equal(getWorldRegionById(TRONO_REGION_ID), trono);
  assert.equal(isTronoRegionId(TRONO_REGION_ID), true);
  assert.equal(isTronoRegionId(CENIZAS_REGION_ID), false);

  // Zero regressions on all prior LDtk maps (Acts 1-4 + pilot)
  assert.equal(getBastionAct1Region().sectors.length, 10);
  assert.equal(getCrucibleRegion1().sectors.length, 9);
  assert.equal(getVoltaicSanctumRegion2().sectors.length, 8);
  assert.equal(getCenizasAct4Region().sectors.length, 8);
  assert.equal(getPilotWorldRegion().sectors.length, 3);
  assert.equal(getWorldRegionById(BASTION_REGION_ID)?.regionId, BASTION_REGION_ID);
  assert.equal(getWorldRegionById(CRUCIBLE_REGION_1_ID)?.regionId, CRUCIBLE_REGION_1_ID);
  assert.equal(getWorldRegionById(VOLTAIC_SANCTUM_2_ID)?.regionId, VOLTAIC_SANCTUM_2_ID);
  assert.equal(getWorldRegionById(CENIZAS_REGION_ID)?.regionId, CENIZAS_REGION_ID);
  assert.equal(getWorldRegionById(PILOT_REGION_ID)?.regionId, PILOT_REGION_ID);
});

test('validateTronoAct5Region proves BFS reachability of all 6 sectors, 8 story beats, Antesala refuge & warm-white lighting', () => {
  const trono = getTronoAct5Region();
  const report = validateTronoAct5Region(trono);
  assert.equal(report.ok, true, `Validation errors: ${report.errors.join('; ')}`);
  assert.equal(report.reachableSectorIds.length, 6);
  assert.deepEqual(report.shortcutIds, [...TRONO_SHORTCUT_IDS].sort());

  const expectedSlots: readonly TronoStorySlotId[] = [
    'antesala',
    'three_armies',
    'ishune',
    'campanero_hueco',
    'voss_tape',
    'marga_door',
    'la_mesa',
    'first_echo_turn',
  ];
  assert.deepEqual(report.reachableStorySlotIds, expectedSlots);
  assert.equal(TRONO_STORY_SLOTS.length, expectedSlots.length);
  assert.equal(TRONO_ORDERED_ROUTE.filter((e) => e.kind === 'spine').length, 5);
  assert.equal(TRONO_ORDERED_ROUTE.filter((e) => e.kind === 'shortcut').length, 2);

  // Entry refuge has 0 encounterZones; landmarks have combat encounterZones and cover
  assert.deepEqual(TRONO_REFUGE_IDS, ['trono_r1_antesala']);
  assert.equal(TRONO_LANDMARK_IDS.length, 5);
  for (const id of TRONO_REFUGE_IDS) {
    assert.equal(getTronoSectorRole(id), 'refuge');
    assert.equal(isTronoRefugeSector(id), true);
    assert.equal(isTronoLandmarkSector(id), false);
    assert.equal(trono.sectorById[id].encounterZones.length, 0);
  }
  for (const id of TRONO_LANDMARK_IDS) {
    assert.equal(getTronoSectorRole(id), 'landmark');
    assert.equal(isTronoLandmarkSector(id), true);
    assert.ok(trono.sectorById[id].encounterZones.length >= 1, `${id} should have encounterZone`);
    assert.ok(trono.sectorById[id].collisionGrid.includes(REGION_CELL.COVER), `${id} should have cover`);
  }
  assert.equal(getTronoSectorRole('unknown_sector'), null);
  assert.ok(getTronoStorySlotsForSector('trono_l2_salon_juramentos').some((s) => s.slotId === 'three_armies'));
  assert.ok(getTronoStorySlotsForSector('trono_l2_salon_juramentos').some((s) => s.slotId === 'ishune'));
  assert.ok(getTronoStorySlotsForSector('trono_l3_atrio_vacio').some((s) => s.slotId === 'campanero_hueco'));
  assert.ok(getTronoStorySlotsForSector('trono_l3_atrio_vacio').some((s) => s.slotId === 'voss_tape'));
  assert.ok(getTronoStorySlotsForSector('trono_l5_la_mesa').some((s) => s.slotId === 'la_mesa'));
  assert.ok(getTronoStorySlotsForSector('trono_l5_la_mesa').some((s) => s.slotId === 'first_echo_turn'));

  // All lights adhere strictly to clean warm-white domestic palette (#f4ebd0 / #e8dcc0)
  for (const sec of trono.sectors) {
    assert.ok(sec.lights.length >= 5, `${sec.id} should have warm domestic lights`);
    for (const lt of sec.lights) {
      assert.ok(
        lt.color === TRONO_WARM_WHITE_HEX || lt.color === TRONO_TABLE_LINEN_HEX,
        `Light ${lt.id} in ${sec.id} uses off-palette color ${lt.color}`,
      );
    }
  }
});

test('resolveAntesalaSurvivors strictly populates Antesala ONLY with people saved across Acts 1-4', () => {
  // Worst-case run: 23 civilians lost at gate (Candela absent), no one saved
  const emptySaved = resolveAntesalaSurvivors({
    facts: ['act1.gate.preserved', 'act1.brun.lure', 'act2.forge.burning'],
    savedAllies: [],
    fallenAllies: ['ilsa'],
  });
  assert.equal(emptySaved.survivors.length, 0);
  assert.deepEqual(emptySaved.survivorIds, []);
  assert.equal(emptySaved.isQuietEmptyAntesala, true);
  assert.equal(emptySaved.totalHeadcount, 0);
  assert.equal(emptySaved.hasBrunList, false);
  assert.equal(emptySaved.hasCandelaBread, false);
  assert.equal(emptySaved.hasLealFilters, false);
  assert.equal(emptySaved.hasBrineApprentices, false);
  assert.equal(emptySaved.emptyChairCount, 24);

  // Default untouched memory: Candela present (!act1.gate.preserved), nobody else invented
  const defaultMem = resolveAntesalaSurvivors(createDefaultNarrativeMemory());
  assert.deepEqual(defaultMem.survivorIds, ['candela']);
  assert.equal(defaultMem.hasCandelaBread, true);
  assert.equal(defaultMem.totalHeadcount, 1);

  // Sacrificed Ilsa is excluded even if previously in savedAllies; living Teo stays
  const partial = resolveAntesalaSurvivors({
    facts: ['act1.gate.sacrificed', 'act1.brun.saved', 'act4.leal.spared'],
    savedAllies: ['ilsa', 'teo'],
    fallenAllies: ['ilsa'],
  });
  assert.deepEqual(partial.survivorIds, ['teo', 'brun', 'candela', 'goran_leal']);
  assert.deepEqual(partial.livingSquadAllyIds, ['teo']);
  assert.equal(partial.hasBrunList, true);
  assert.equal(partial.hasCandelaBread, true);
  assert.equal(partial.hasLealFilters, true);
  assert.equal(partial.hasBrineApprentices, false);
  assert.equal(partial.emptyChairCount, 1);

  // Full rescue across Acts 1-4: all 10 groups + 70 brine-well apprentices = 79 people
  const full = resolveAntesalaSurvivors({
    facts: [
      'act1.gate.batteries',
      'act1.brun.saved',
      'act1.truce.teru_shot',
      'act2.forge.rekindled',
      'act2.nadir.joined',
      'act3.anhel.joined',
      'act3.veyra.parley',
      'act4.leal.spared',
    ],
    savedAllies: ['ilsa', 'teo'],
    fallenAllies: [],
  });
  assert.deepEqual(full.survivorIds, [
    'ilsa',
    'teo',
    'brun',
    'candela',
    'ithe',
    'brine_apprentices',
    'nadir',
    'anhel',
    'veyra',
    'goran_leal',
  ]);
  assert.equal(full.totalHeadcount, 79);
  assert.equal(full.hasBrunList, true);
  assert.equal(full.hasCandelaBread, true);
  assert.equal(full.hasLealFilters, true);
  assert.equal(full.hasBrineApprentices, true);
  assert.equal(full.emptyChairCount, 0);
  assert.equal(full.isQuietEmptyAntesala, false);
});

test('Trono entry spawns 0 enemies and permanent ShortcutSwitches link L3 & L4 back to Antesala R1', () => {
  const world = new World(new EventBus<GameEvents>(2), 'TRONO_SW');
  const entryState = enterWorldRegion(world, TRONO_REGION_ID);
  assert.equal(entryState.activeSectorId, TRONO_ENTRY_SECTOR_ID);
  assert.equal(world.enemies.length, 0);

  // Shortcut from L3 Atrio del Vacío -> R1 Antesala
  const l3State = enterWorldRegion(world, TRONO_REGION_ID, 'trono_l3_atrio_vacio', 'from_l2');
  const l3 = getTronoAct5Region().sectorById.trono_l3_atrio_vacio;
  const swAtrio = l3.switches.find((s) => s.shortcutId === 'shortcut_r1_atrio')!;
  assert.ok(swAtrio);
  assert.equal(isRegionGateUnlocked(l3State, 'shortcut_r1_atrio'), false);

  world.player.x = swAtrio.x;
  world.player.y = swAtrio.y;
  const inter = interactWorldRegionNearby(world, world.player);
  assert.equal(inter.kind, 'shortcut_unlocked');
  assert.equal(isRegionGateUnlocked(l3State, 'shortcut_r1_atrio'), true);

  const gate = l3.gates.find((g) => g.lockKey === 'shortcut_r1_atrio')!;
  world.runtime.worldRegion!.clearedZoneIds.push(...l3.encounterZones.map((z) => z.zoneId));
  world.player.x = gate.x + gate.width * 0.5;
  world.player.y = gate.y + gate.height * 0.5;
  const step = updateWorldRegionRuntime(world, 0.016);
  assert.equal(step.transitionedToSectorId, TRONO_ENTRY_SECTOR_ID);

  // Shortcut from L4 Puerta de Marga -> R1 Antesala
  const l4State = enterWorldRegion(world, TRONO_REGION_ID, 'trono_l4_umbral_marga', 'from_l3');
  const l4 = getTronoAct5Region().sectorById.trono_l4_umbral_marga;
  const swMarga = l4.switches.find((s) => s.shortcutId === 'shortcut_r1_marga')!;
  assert.ok(swMarga);
  world.player.x = swMarga.x;
  world.player.y = swMarga.y;
  assert.equal(interactWorldRegionNearby(world, world.player).kind, 'shortcut_unlocked');
  assert.equal(isRegionGateUnlocked(l4State, 'shortcut_r1_marga'), true);
});
