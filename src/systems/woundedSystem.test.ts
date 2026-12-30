import assert from 'node:assert/strict';
import test from 'node:test';
import { World } from '../core/World';
import type { GameEvents } from '../core/types';
import { getWorldRegionById, setActiveRegionOverride } from '../core/worldRegion/ldtkLoader';
import { REGION_CELL } from '../core/worldRegion/worldRegionTypes';
import { FLASHLIGHT_BEATS, FLASHLIGHT_WARNING_SEC } from '../data/flashlightBeats';
import { WOUNDED_RULES } from '../data/wounded';
import { EventBus } from '../engine/EventBus';
import { flashlightPowerAt, getFlashlightPower, stepFlashlight } from './flashlightBeats';
import { getPlayerMedkitState } from './medkitSystem';
import { beginWoundedCare, getActiveWounded, getWoundedPrompt, isBesideWounded, planWounded, tryHitWounded, updateWoundedSystem } from './woundedSystem';
import { enterWorldRegion } from './worldRegionRuntime';

const REGIONS = ['bastionAct1', 'crucible_region_1', 'voltaic_sanctum_2', 'cenizasAct4', 'tronoAct5'];

/** A quiet room with somebody on the floor, and the player beside them. */
function besideWounded(charges: number): { world: World; sectorId: string; other: string } {
  for (let n = 0; n < 60; n++) {
    const seed = `HERIDO${n}`;
    const world = new World(new EventBus<GameEvents>(2), seed);
    enterWorldRegion(world, 'crucible_region_1', undefined, undefined, seed);
    const region = getWorldRegionById('crucible_region_1')!;
    const sector = region.sectors.find((s) => planWounded(s, seed));
    if (!sector) continue;
    enterWorldRegion(world, 'crucible_region_1', sector.id, undefined, seed);
    world.enemies = [];
    const plan = planWounded(sector, seed)!;
    Object.assign(world.player, { x: plan.x + 30, y: plan.y });
    getPlayerMedkitState(world, world.player).charges = charges;
    updateWoundedSystem(world, 0.016);
    return { world, sectorId: sector.id, other: region.sectors.find((s) => s.id !== sector.id)!.id };
  }
  throw new Error('no seed leaves anybody');
}

const run = (world: World, sec: number): void => { for (let t = 0; t < sec; t += 1 / 30) updateWoundedSystem(world, 1 / 30); };

/** Only the sector matters for the wounded; the rest of the entry would start the fight again. */
function visit(world: World, sectorId: string): void {
  world.runtime.worldRegion!.activeSectorId = sectorId;
  world.enemies = [];
  updateWoundedSystem(world, 0.016);
}

test('somebody lies in some rooms of every act, always on open floor and away from what is used', () => {
  for (const id of REGIONS) {
    let people = 0;
    for (let n = 0; n < 12; n++) {
      for (const s of getWorldRegionById(id)!.sectors) {
        const plan = planWounded(s, `SEED${n}`);
        if (!plan) continue;
        people += 1;
        const cell = Math.floor(plan.y / s.tileSize) * s.cols + Math.floor(plan.x / s.tileSize);
        assert.equal(s.collisionGrid[cell], REGION_CELL.EMPTY, `${s.id}`);
        for (const u of [...s.spawns, ...s.interactables, ...s.switches]) assert.ok(Math.hypot(u.x - plan.x, u.y - plan.y) >= WOUNDED_RULES.clearOfUsePx);
        assert.ok(s.encounterZones.every((z) => !z.bossId));
      }
    }
    assert.ok(people / 12 >= 0.6 && people / 12 <= 4.5, `${id}: ${people / 12} per outing`);
  }
});

test('a bandage costs one cure and time; walking away in the middle costs nothing', () => {
  const { world, sectorId, other } = besideWounded(1);
  assert.match(getWoundedPrompt(world)!, /cura/);
  assert.equal(beginWoundedCare(world), true);
  assert.equal(isBesideWounded(world, world.player), true, 'the key that helps must not cut them');
  run(world, 1);
  world.player.x += 300;
  run(world, 0.1);
  assert.equal(getActiveWounded(world)!.fate, 'calling');
  assert.equal(getPlayerMedkitState(world, world.player).charges, 1);
  world.player.x -= 300;
  beginWoundedCare(world);
  run(world, WOUNDED_RULES.bandageSec + 0.1);
  assert.equal(getActiveWounded(world)!.fate, 'tended');
  assert.equal(getPlayerMedkitState(world, world.player).charges, 0);
  visit(world, other);
  visit(world, sectorId);
  assert.equal(getActiveWounded(world), null, 'somebody took them away');
  setActiveRegionOverride(null);
});

test('without a bandage you can only stay; leaving them is found when you come back', () => {
  const stayed = besideWounded(0);
  assert.doesNotMatch(getWoundedPrompt(stayed.world)!, /cura/);
  beginWoundedCare(stayed.world);
  run(stayed.world, WOUNDED_RULES.staySec + 0.1);
  assert.equal(getActiveWounded(stayed.world)!.fate, 'kept');

  const left = besideWounded(1);
  visit(left.world, left.other);
  visit(left.world, left.sectorId);
  assert.equal(getActiveWounded(left.world)!.fate, 'dead');
  assert.equal(getWoundedPrompt(left.world), null);
  setActiveRegionOverride(null);
});

test('a stray shot in a fight never kills them; one in a quiet room does', () => {
  const { world } = besideWounded(1);
  const enemy = { dying: false } as World['enemies'][number];
  world.enemies = [enemy];
  assert.equal(tryHitWounded(world, () => true), false);
  assert.equal(getWoundedPrompt(world), null);
  world.enemies = [];
  assert.equal(tryHitWounded(world, () => true), true);
  assert.equal(getActiveWounded(world)!.fate, 'dead');
  setActiveRegionOverride(null);
});

test('the flashlight fails once in its room, warns first, and a fight brings it back', () => {
  for (const beat of FLASHLIGHT_BEATS) assert.ok([...REGIONS, 'interlude_pozo'].some((id) => getWorldRegionById(id)!.sectorById[beat.sectorId]), beat.sectorId);
  const beat = FLASHLIGHT_BEATS.find((b) => b.sectorId === 'sunken_aqueduct')!;
  assert.equal(flashlightPowerAt(beat, FLASHLIGHT_WARNING_SEC + 1, false), 0);
  const world = new World(new EventBus<GameEvents>(2), 'LINTERNA');
  enterWorldRegion(world, 'crucible_region_1', beat.sectorId, undefined, 'LINTERNA');
  world.enemies = [];
  Object.assign(world.runtime.worldRegion!, { activeEncounterZoneId: null, clearedZoneIds: ['z'] });
  const heard: string[] = [];
  const audio = { playAmmoDryClick: () => heard.push('click'), playLampsDie: () => heard.push('off'), playLampsReturn: () => heard.push('on'), playStalkStep: () => heard.push('step') };
  const step = (sec: number): void => { for (let t = 0; t < sec; t += 1 / 30) stepFlashlight(world, audio, 1 / 30, true); };
  step(beat.afterSec + FLASHLIGHT_WARNING_SEC + 1.6);
  assert.equal(getFlashlightPower(world), 0);
  assert.deepEqual(heard.slice(0, 3), ['click', 'off', 'step']);
  world.enemies = [{ dying: false } as World['enemies'][number]];
  step(0.7);
  assert.equal(getFlashlightPower(world), 1);
  world.enemies = [];
  step(20);
  assert.equal(heard.filter((h) => h === 'off').length, 1);
  setActiveRegionOverride(null);
});
