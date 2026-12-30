import assert from 'node:assert/strict';
import test from 'node:test';
import { EventBus } from '../../engine/EventBus';
import { InputManager } from '../../engine/InputManager';
import { decodeHubStateWire, encodeHubStateWire } from '../../engine/net/netTacticalCodec';
import { createEmptyRpgProfile } from '../rpg/rpgCharacter';
import type { GameEvents } from '../types';
import { resetRpgProfileCacheForTest, updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { createDefaultWorldSaveV2 } from '../save/worldSaveStore';
import { getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../save/worldSaveStore';
import { World } from '../World';
import { ensureCampaignProfile } from '../rpg/campaignAndContracts';
import { enterCityHubInWorld, updateCityHubSimulation } from './cityHubSimulation';
import { applyNetHubSnapshot, buildNetHubSnapshot, getCityHubState } from './cityHubState';
import { hitHubVisitor, isVisitorAbroad, resolveAmarraFall, SIXTH_BED, unpackHubVisitor } from './hubVisitor';

const ACTS = ['act_1_bastion', 'act_2_crucible', 'act_3_veil', 'act_4_ashes'];

function amarraAfter(acts: number): World {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const profile = ensureCampaignProfile(createEmptyRpgProfile());
  profile.campaignState!.completedActIds = ACTS.slice(0, acts) as never;
  resetRpgProfileCacheForTest(profile);
  updateCachedRpgProfile(profile);
  const world = new World(new EventBus<GameEvents>(3), 'AMARRA05');
  enterCityHubInWorld(world, 'AMARRA05');
  return world;
}

const inputs = new Map([[0, new InputManager()]]);
function run(world: World, sec: number, until: () => boolean = () => false): void {
  for (let t = 0; t < sec && !until(); t += 1 / 30) updateCityHubSimulation(world, inputs, 1 / 30);
}

test('Amarra falls one step per act', () => {
  const none = { facts: [] };
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => resolveAmarraFall(n, none)), ['calm', 'beating_bed', 'nailed_passage', 'nailed_passage', 'nailed_passage']);
  assert.equal(amarraAfter(3).runtime.cityHub?.visitor, null);
});

test('after Act 4 he comes out, hurts nobody, lies down in his bed and never comes again', () => {
  const world = amarraAfter(4);
  const hub = getCityHubState(world)!;
  assert.equal(hub.visitor?.phase, 'waiting');
  run(world, 60, () => hub.visitor!.phase === 'walking');
  assert.ok(isVisitorAbroad(hub.visitor));
  const hp = world.player.hp;
  run(world, 60, () => hub.visitor!.phase === 'lying');
  assert.deepEqual([hub.visitor!.x, hub.visitor!.y], [SIXTH_BED.x, SIXTH_BED.y]);
  run(world, 20, () => hub.visitor!.phase === 'still');
  assert.equal(world.player.hp, hp);
  assert.equal(resolveAmarraFall(4, getNarrativeMemory()), 'lay_down');
  enterCityHubInWorld(world, 'AMARRA05');
  assert.equal(getCityHubState(world)!.visitor, null);
});

test('shot down on the way, and leaving halfway does not bring him back', () => {
  const world = amarraAfter(4);
  const hub = getCityHubState(world)!;
  assert.equal(hitHubVisitor(world, hub, 999), false, 'behind the door nobody can reach him');
  run(world, 60, () => hub.visitor!.phase === 'walking');
  assert.equal(resolveAmarraFall(4, getNarrativeMemory()), 'passage_open');
  enterCityHubInWorld(world, 'AMARRA05');
  assert.equal(getCityHubState(world)!.visitor, null);

  const other = amarraAfter(4);
  const second = getCityHubState(other)!;
  run(other, 60, () => second.visitor!.phase === 'walking');
  assert.equal(hitHubVisitor(other, second, 999), true);
  assert.equal(second.visitor!.phase, 'down');
  assert.equal(resolveAmarraFall(4, getNarrativeMemory()), 'shot_down');
});

test('the guest sees the same visitor, and a broken packet shows nobody', () => {
  const world = amarraAfter(4);
  const hub = getCityHubState(world)!;
  run(world, 60, () => hub.visitor!.phase === 'walking');
  const snap = decodeHubStateWire(encodeHubStateWire(buildNetHubSnapshot(world)))!;
  const guest = new World(new EventBus<GameEvents>(3), 'AMARRA05');
  guest.netRole = 'client';
  applyNetHubSnapshot(guest, snap);
  assert.equal(getCityHubState(guest)!.visitor?.phase, 'walking');
  applyNetHubSnapshot(guest, { ...snap, visitor: undefined });
  assert.equal(getCityHubState(guest)!.visitor, null);
  assert.equal(unpackHubVisitor([99, 1, 1, 1, 0]), null);
  assert.equal(unpackHubVisitor([1, Number.NaN, 1, 1, 0]), null);
});
