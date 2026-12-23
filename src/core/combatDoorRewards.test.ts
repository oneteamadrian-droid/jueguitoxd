import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_ACTS } from '../data/campaignActs';
import { computeDoorGoldReward, type CombatDoorReward } from '../data/doorRewards';
import { ROOM_MUTATOR_MAP, type RoomMutatorId } from '../data/encounters';
import { getExpeditionStageDef, type ExpeditionStageIndex } from '../data/expeditionStages';
import { RELIC_MAP, type RelicId } from '../data/relics';
import type { ItemRarityTier } from '../data/rpgItemization';
import { EventBus } from '../engine/EventBus';
import { SnapshotDeltaDecoder, SnapshotDeltaEncoder } from '../engine/net/netSnapshotCodec';
import { drawCombatDoorSign } from '../renderer/layers/combatDoorSign';
import { resolveMidRunDraftContext } from '../systems/combatDoorRewards';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import {
  generateStageGraph,
  getForwardCombatNodes,
  isDoorRewardNode,
  validateStageGraph,
  type StageGraph,
  type StageGraphNode,
} from './expedition/stageGraphGenerator';
import { generateFreshStageNodeLayout } from './expedition/stageRoomBuilder';
import { enterStageNode, transitionStageRoomByDoor } from './expedition/stageRoomPersistence';
import { launchExpeditionFromCityHub } from './hub/cityHubSimulation';
import { applyNetSnapshot, ClientMirrorState } from './net/snapshotApplier';
import { buildNetSnapshot } from './net/snapshotSerializer';
import { rectsOverlap } from './room/roomGeometry';
import { createEmptyRpgProfile } from './rpg/rpgCharacter';
import { rollWeaponItemInstance } from './rpg/rpgItemization';
import { resetRpgProfileCacheForTest } from './rpg/rpgPersistence';
import { SeededRng } from '../engine/SeededRng';
import type { GameEvents } from './types';
import { World } from './World';
import { tryBreachSecretWall } from './world/secretRooms';

const MUTATORS: readonly RoomMutatorId[] = ['none', 'ambush_waves', 'cursed_bounty', 'volatile_arena', 'elite_hunt'];

function forEachGraph(seeds: number, fn: (g: StageGraph, tag: string) => void): void {
  for (let i = 0; i < seeds; i++) {
    for (let s = 1; s <= 5; s++) {
      const act = CAMPAIGN_ACTS[i % CAMPAIGN_ACTS.length];
      fn(generateStageGraph(`DOORS_${i}`, act.id, s as ExpeditionStageIndex), `seed ${i} ${act.id} s${s}`);
    }
  }
}

function launch(seed: string): World {
  resetRpgProfileCacheForTest(createEmptyRpgProfile());
  const world = new World(new EventBus<GameEvents>(3), seed);
  launchExpeditionFromCityHub(world, 'act_1_bastion', seed);
  return world;
}

function clearRoom(world: World): void {
  world.enemies = [];
  for (let step = 0; step < 8 && !world.room.exitGate.unlocked; step++) {
    updateProgressionSystem(world, 0.95);
    world.enemies = [];
  }
  assert.equal(world.room.exitGate.unlocked, true, 'room must clear');
}

/** Enters the first forward combat door of the start room after forcing its promise. */
function enterPromisedRoom(seed: string, reward: CombatDoorReward, mutator: RoomMutatorId): { world: World; node: StageGraphNode } {
  const world = launch(seed);
  clearRoom(world);
  world.pendingRelicDraft = false;
  const graph = world.runtime.stageGraph!;
  const start = graph.nodes[graph.startNodeId];
  const node = getForwardCombatNodes(graph, start)[0];
  node.kind = 'combat';
  node.doorReward = reward;
  node.mutator = mutator;
  world.room.weaponDrop = null;
  enterStageNode(world, node.id, 'south');
  world.room.encounterSynergyName = '';
  return { world, node };
}

test('Every stage has a real fork, distinct sibling rewards and complete door promises across many seeds', () => {
  const mutated = { yes: 0, total: 0 };
  const kinds = new Set<string>();
  forEachGraph(300, (g, tag) => {
    const v = validateStageGraph(g);
    assert.equal(v.ok, true, `${tag}: ${v.errors.join('; ')}`);
    const nodes = Object.values(g.nodes);
    assert.ok(nodes.some((n) => getForwardCombatNodes(g, n).length >= 2), `${tag}: no fork`);
    for (const n of nodes) {
      const rewards = getForwardCombatNodes(g, n).map((f) => f.doorReward);
      assert.equal(new Set(rewards).size, rewards.length, `${tag}: repeated sibling reward`);
      if (!isDoorRewardNode(n)) {
        assert.equal(n.doorReward, undefined);
        assert.equal(n.mutator, undefined);
        continue;
      }
      assert.ok(n.doorReward);
      if (n.kind === 'elite') assert.equal(n.doorReward, 'weapon');
      kinds.add(n.doorReward);
      mutated.total += 1;
      if (n.mutator !== 'none') mutated.yes += 1;
    }
    if (getExpeditionStageDef(g.stageIndex).allowOptionalElite) {
      assert.ok(nodes.some((n) => n.kind === 'elite'), `${tag}: optional elite must survive the fork guarantee`);
    }
  });
  assert.equal(kinds.size, 4);
  const rate = mutated.yes / mutated.total;
  assert.ok(rate > 0.42 && rate < 0.48, `mutator rate ${rate}`);
  assert.deepEqual(
    generateStageGraph('DET', 'act_1_bastion', 2),
    generateStageGraph('DET', 'act_1_bastion', 2),
    'promises must be deterministic',
  );
});

test('The validator rejects graphs without a fork or with repeated sibling rewards', () => {
  const g = generateStageGraph('BROKEN', 'act_1_bastion', 1);
  const fork = Object.values(g.nodes).find((n) => getForwardCombatNodes(g, n).length >= 2)!;
  const [a, b] = getForwardCombatNodes(g, fork);
  b.doorReward = a.doorReward;
  assert.equal(validateStageGraph(g).ok, false);
});

test('Generated rooms consume the stored mutator, never turn into boss/elite by number, and allow secret walls', () => {
  const seen = new Set<RoomMutatorId>();
  let secretWalls = 0;
  let volatileRooms = 0;
  for (let i = 0; i < 60; i++) {
    const world = launch(`ROOMS_${i}`);
    const graph = generateStageGraph(`ROOMS_${i}`, 'act_1_bastion', ((i % 5) + 1) as ExpeditionStageIndex);
    world.runtime.stageGraph = graph;
    for (const node of Object.values(graph.nodes)) {
      if (node.kind !== 'start' && !isDoorRewardNode(node)) continue;
      const layout = generateFreshStageNodeLayout(world, graph, node, 'south');
      assert.equal(layout.isBossRoom, false);
      assert.equal(layout.isEliteRoom, node.kind === 'elite');
      assert.equal(layout.mutator, node.mutator ?? 'none');
      if (node.kind === 'start') {
        assert.ok(!layout.secretWall && !layout.npc && !layout.weaponDrop);
        continue;
      }
      if (node.kind === 'combat') assert.ok(!layout.npc && !layout.weaponDrop, 'normal rooms roll no random NPC/pedestal');
      else assert.ok(layout.weaponDrop, 'elite rooms always hold their promised pedestal');
      seen.add(layout.mutator);
      if (layout.mutator === 'volatile_arena') {
        volatileRooms += 1;
        assert.ok(layout.hazardSpawns.filter((h) => h.kind === 'explosive').length >= 4, 'volatile arena barrels');
      }
      const sw = layout.secretWall;
      if (sw) {
        secretWalls += 1;
        for (const d of layout.routeDoors!) {
          assert.equal(rectsOverlap(sw, { x: d.x, y: d.y, w: d.width, h: d.height }), false, 'secret wall under a door');
        }
      }
    }
  }
  assert.equal(seen.size, 5);
  assert.ok(volatileRooms > 0 && secretWalls > 0);
});

test('Doors show the exact reward and mutator before entry, and the start room promises nothing', () => {
  for (let i = 0; i < 40; i++) {
    const world = launch(`SHOW_${i}`);
    const graph = world.runtime.stageGraph!;
    assert.equal(world.room.mutator, 'none');
    for (const door of world.room.routeDoors!) {
      const target = graph.nodes[door.targetNodeId];
      if (!isDoorRewardNode(target)) {
        assert.equal(door.rewardLabel, undefined);
        continue;
      }
      assert.equal(door.rewardKind, target.doorReward);
      assert.ok(door.rewardLabel);
      assert.equal(door.mutatorId ?? 'none', target.mutator);

      const texts: string[] = [];
      const ctx = new Proxy({} as Record<string, unknown>, {
        get: (t, k) => {
          if (k === 'measureText') return (s: string) => ({ width: s.length * 7 });
          if (k === 'fillText') return (s: string) => texts.push(s);
          return k in t ? t[k as string] : () => undefined;
        },
      }) as unknown as CanvasRenderingContext2D;
      drawCombatDoorSign(ctx, door, 'tech', 100, 100);
      assert.ok(texts.includes(door.rewardLabel));
      if (door.mutatorId) {
        assert.ok(texts.includes(ROOM_MUTATOR_MAP[door.mutatorId].icon));
        assert.ok(texts.some((t) => t.includes(ROOM_MUTATOR_MAP[door.mutatorId!].doorTag)));
      }
    }
  }
});

test('Each promise is delivered exactly once with its mutated upgrade, including after backtracking', () => {
  for (const reward of ['relic', 'weapon', 'forge', 'gold'] as const) {
    for (const mutator of MUTATORS) {
      const tag = `${reward}/${mutator}`;
      const mutated = mutator !== 'none';
      const { world, node } = enterPromisedRoom(`DELIVER_${reward}`, reward, mutator);
      assert.equal(world.room.mutator, mutator, tag);
      const goldBefore = world.shards;
      world.pickups = [];
      updateProgressionSystem(world, 1 / 60);
      assert.ok(!node.doorRewardClaimed, `${tag}: nothing before the final wave`);
      clearRoom(world);

      assert.equal(node.doorRewardClaimed, true, tag);
      assert.equal(world.pendingRelicDraft, reward === 'relic', tag);
      assert.equal(Boolean(world.room.weaponDrop), reward === 'weapon', tag);
      assert.equal(Boolean(world.room.npc), reward === 'forge', tag);
      assert.equal(world.shards - goldBefore, reward === 'gold' ? computeDoorGoldReward(1, mutated) : 0, tag);
      assert.equal(world.pickups.length, 0, `${tag}: no second reward`);
      if (reward === 'forge') {
        assert.equal(world.room.npc!.kind, 'blacksmith');
        assert.equal(world.room.npc!.usesLeft, mutated ? 2 : 1, tag);
        world.room.npc!.usesLeft = 0;
      }
      if (reward === 'weapon') world.room.weaponDrop!.collected = true;
      if (reward === 'relic') {
        const context = resolveMidRunDraftContext(world);
        const rare = (): boolean =>
          world.upgradeChoices.every((o) => ['rare', 'epic'].includes(RELIC_MAP[o.relicId as RelicId].rarity));
        world.rollRelicDraft(context);
        assert.equal(world.upgradeChoices.length, 3);
        if (mutated) assert.ok(rare(), `${tag}: rare/epic only`);
        world.gold = 9999;
        world.rerollUpgradeChoices();
        if (mutated) assert.ok(rare(), `${tag}: reroll keeps the tier`);
        world.gold = goldBefore;
        world.pendingRelicDraft = false;
        world.encounter.doorRelicDraftActive = false;
      }

      // Leave through the way back, return, and tick: nothing may be paid again.
      const goldAfter = world.shards;
      const graph = world.runtime.stageGraph!;
      const back = world.room.routeDoors!.find((d) => d.targetNodeId === graph.startNodeId)!;
      transitionStageRoomByDoor(world, back.id);
      const again = world.room.routeDoors!.find((d) => d.targetNodeId === node.id)!;
      assert.equal(again.rewardLabel, undefined, `${tag}: a cleared door stops promising`);
      transitionStageRoomByDoor(world, again.id);
      for (let k = 0; k < 10; k++) updateProgressionSystem(world, 1 / 60);
      assert.equal(world.room.mutator, mutator, tag);
      assert.equal(world.shards, goldAfter, tag);
      assert.equal(world.pendingRelicDraft, false, tag);
      if (reward === 'forge') assert.equal(world.room.npc!.usesLeft, 0, tag);
      if (reward === 'weapon') assert.equal(world.room.weaponDrop!.collected, true, tag);
    }
  }
});

test('An unclaimed pedestal survives backtracking, and a secret room cannot steal its slot', () => {
  const { world, node } = enterPromisedRoom('SLOT', 'weapon', 'none');
  world.room.secretWall = { x: 300, y: 0, w: 76, h: 40, side: 'north', opened: false, rewardClaimed: false };
  assert.equal(tryBreachSecretWall(world, 330, 30, 80, 'explosion'), true);
  assert.equal(world.room.weaponDrop, null, 'slot stays reserved for the promised weapon');
  world.pendingRelicDraft = false;
  clearRoom(world);
  const promised = structuredClone(world.room.weaponDrop!);
  assert.equal(promised.rolledItem?.originLabel, 'Pedestal');

  const graph = world.runtime.stageGraph!;
  transitionStageRoomByDoor(world, world.room.routeDoors!.find((d) => d.targetNodeId === graph.startNodeId)!.id);
  transitionStageRoomByDoor(world, world.room.routeDoors!.find((d) => d.targetNodeId === node.id)!.id);
  assert.deepEqual(world.room.weaponDrop, promised);
});

test('A Guardian relic and a promised relic are two drafts, not one', () => {
  const { world, node } = enterPromisedRoom('GUARDIAN', 'relic', 'none');
  world.room.encounterSynergyName = 'Guardián del Sector';
  clearRoom(world);
  assert.equal(world.pendingRelicDraft, true);
  assert.ok(!node.doorRewardClaimed, 'door relic waits for the Guardian draft');
  world.pendingRelicDraft = false;
  updateProgressionSystem(world, 1 / 60);
  assert.equal(world.pendingRelicDraft, true);
  assert.equal(node.doorRewardClaimed, true);
});

test('Mutated weapons gain exactly one rarity step', () => {
  const next: Record<ItemRarityTier, ItemRarityTier> = {
    common: 'uncommon', uncommon: 'rare', rare: 'epic', epic: 'legendary', cursed: 'legendary', legendary: 'legendary',
  };
  for (const weaponId of ['flick', 'shotgun', 'sniper', 'plasma', 'rocket'] as const) {
    const base = rollWeaponItemInstance(new SeededRng(weaponId), weaponId, 1);
    const up = rollWeaponItemInstance(new SeededRng(weaponId), weaponId, 1, 0, 0, 'Pedestal', 1);
    assert.equal(up.tier, next[base.tier]);
  }
});

test('Co-op guests mirror doors, mutator, spawned rewards and the claimed flag over the wire', () => {
  for (const reward of ['weapon', 'forge'] as const) {
    const { world: host, node } = enterPromisedRoom(`COOP_${reward}`, reward, 'cursed_bounty');
    const client = launch(`COOP_${reward}`);
    // The `room` event: JSON of layout + graph, sent once on entry, before the reward exists.
    const wire = JSON.parse(JSON.stringify({ layout: host.room, graph: host.runtime.stageGraph }));
    client.applyRemoteRoom(wire.layout);
    client.runtime.stageGraph = wire.graph;
    assert.deepEqual(client.room.routeDoors, JSON.parse(JSON.stringify(host.room.routeDoors)));

    const encoder = new SnapshotDeltaEncoder();
    const decoder = new SnapshotDeltaDecoder();
    const mirror = new ClientMirrorState();
    const sync = (tick: number): void => {
      const snap = buildNetSnapshot(host, { tick, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
      applyNetSnapshot(client, decoder.decode(JSON.parse(JSON.stringify(encoder.encode(snap)))), mirror, tick / 60);
    };
    sync(1);
    const clientNode = client.runtime.stageGraph!.nodes[node.id];
    assert.equal(client.room.mutator, 'cursed_bounty');
    assert.equal(clientNode.doorReward, reward);
    assert.ok(!clientNode.doorRewardClaimed);

    clearRoom(host);
    sync(2);
    assert.equal(clientNode.doorRewardClaimed, true);
    assert.deepEqual(client.room.npc, host.room.npc);
    assert.deepEqual(client.room.weaponDrop, host.room.weaponDrop);

    if (host.room.npc) host.room.npc.usesLeft = 0;
    if (host.room.weaponDrop) host.room.weaponDrop.collected = true;
    sync(3);
    assert.equal(client.room.npc?.usesLeft, host.room.npc?.usesLeft);
    assert.equal(client.room.weaponDrop?.collected, host.room.weaponDrop?.collected);
  }
});
