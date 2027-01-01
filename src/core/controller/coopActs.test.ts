import assert from 'node:assert/strict';
import test from 'node:test';
import { ORDER_9_NODE_ID } from '../../data/act1CentinelaData';
import { CAMPAIGN_ACTS } from '../../data/campaignActs';
import { asksForHome, asksToGoOn, LEAD_LINES } from '../../data/guestLines';
import { isInertBastionNode } from '../../systems/bastionCentinelaZone';
import { isStoryOwnedNode } from '../../systems/story/storyBeatDriver';
import { TwoMachines } from '../coopRig/twoMachines.testkit';
import { findWaypointForAnchor } from '../save/worldSaveStore';
import type { PlayerEntity } from '../types';
import { getWorldRegionById } from '../worldRegion/ldtkLoader';
import type { ControllerState } from './controllerState';
import { enterWorldRegionInController } from './controllerWorldRegion';

const stateOf = (rig: TwoMachines): ControllerState => (rig.host.ctrl as unknown as { state: ControllerState }).state;

/** Nobody is there and nobody gets hurt: only what is touched counts. */
const calm = (rig: TwoMachines): void => {
  const { world } = rig.host.ctrl;
  world.enemies.length = 0;
  for (const p of world.players) {
    p.hp = p.maxHp;
    p.invulnTimer = 30;
  }
};

const put = (rig: TwoMachines, slot: number, x: number, y: number): PlayerEntity => {
  const p = rig.host.ctrl.world.getPlayerBySlot(slot)!;
  p.x = x; p.y = y; p.vx = p.vy = 0;
  return p;
};

interface GuestSees { modal: string | null; sounds: string[]; notices: string[]; texts: string[]; phase: string }
const guestSees = (rig: TwoMachines): GuestSees => rig.guest((m) => {
  const texts: string[] = [];
  m.ctrl.world.floatingTexts.forEachActive((t) => texts.push(t.text));
  const snap = m.ctrl.getSnapshot();
  return {
    modal: snap.decisions?.activeModal?.kind ?? null, sounds: m.sounds.splice(0), texts, phase: snap.phase,
    notices: m.notices.splice(0).flatMap((n) => (n.kind === 'toast' ? [n.text] : [])),
  };
});

const hostModal = (rig: TwoMachines): string | null => rig.host.ctrl.getSnapshot().decisions?.activeModal?.kind ?? null;
const shutWindows = (rig: TwoMachines): void => {
  Object.assign(rig.host.ctrl.world.runtime.decisions!, { activeModal: null, ownWindows: {} });
};

/** Goes to a place of an act and leaves the guest on top of `node`, with the host far from it. */
const standOn = (rig: TwoMachines, regionId: string, sectorId: string, node: { x: number; y: number }, hostToo = false): void => {
  enterWorldRegionInController(rig.host.ctrl, stateOf(rig), regionId, sectorId);
  rig.steps(6);
  for (let i = 0; i < 4; i++) {
    calm(rig);
    put(rig, 1, node.x, node.y);
    put(rig, 0, node.x + (hostToo ? 0 : 400), node.y);
    rig.step();
  }
  shutWindows(rig);
  guestSees(rig);
  rig.host.notices.length = rig.host.sounds.length = 0;
};

const open = async (seed: string): Promise<TwoMachines> => {
  const rig = await TwoMachines.open(seed);
  rig.tap('host', 'Escape');
  return rig;
};

const MINE: Readonly<Record<string, string>> = { camp_forge: 'camp_forge' };
const OURS: Readonly<Record<string, string>> = { shrine: 'shrine', reactive_event: 'reactive_event', expedition_portal: 'risk_pact' };

test('The five acts: everything that is touched answers the guest who touches it, and nobody else', async () => {
  const rig = await open('ACTOS');
  const kinds = new Set<string>();
  try {
    for (const act of CAMPAIGN_ACTS) {
      const region = getWorldRegionById(act.worldRegionId!)!;
      for (const sector of region.sectors) {
        for (const node of sector.interactables) {
          standOn(rig, region.regionId, sector.id, node);
          const { world } = rig.host.ctrl;
          if (isInertBastionNode(world.runtime.worldRegion!, node.nodeId) || isStoryOwnedNode(world, node.nodeId) || node.nodeId === ORDER_9_NODE_ID) continue;
          const isMap = node.nodeKind === 'npc_hub' && Boolean(node.waypointId ?? findWaypointForAnchor(node.nodeId));
          rig.tap('guest', 'KeyE');
          rig.steps(6);
          const guest = guestSees(rig);
          const at = `act ${act.order}, ${node.nodeId}`;
          kinds.add(isMap ? 'waypoint' : node.nodeKind);
          assert.ok(!guest.sounds.includes('playMeleeSlash'), `${at}: the key does not also swing the blade`);
          if (isMap || MINE[node.nodeKind]) {
            assert.equal(guest.modal, isMap ? 'waypoint' : MINE[node.nodeKind], `${at}: theirs`);
            assert.equal(hostModal(rig), null, `${at}: and the host goes on playing`);
            assert.ok(guest.sounds.length > 0, `${at}: they hear it`);
          } else if (OURS[node.nodeKind]) {
            assert.equal(guest.modal, OURS[node.nodeKind], `${at}: on both screens`);
            assert.equal(hostModal(rig), OURS[node.nodeKind], `${at}: on both screens`);
            assert.ok(guest.sounds.length > 0 && rig.host.sounds.length > 0, `${at}: both hear it`);
          } else {
            assert.equal(guest.modal, null, at);
            assert.equal(rig.host.ctrl.fsm.phase, 'playing', `${at}: a guest does not take everybody away`);
            const asks = node.nodeKind === 'region_portal' ? asksToGoOn('Leo') : asksForHome('Leo');
            assert.ok(rig.host.notices.some((n) => n.kind === 'toast' && n.text === asks), `${at}: Tres is asked`);
          }
        }
      }
    }
    assert.deepEqual([...kinds].sort(), ['camp_forge', 'expedition_portal', 'npc_hub', 'reactive_event', 'region_portal', 'shrine', 'waypoint']);
  } finally {
    await rig.close();
  }
});

const placeOf = (kind: string): { regionId: string; sectorId: string; node: { x: number; y: number; nodeId: string } } => {
  for (const act of CAMPAIGN_ACTS) {
    const region = getWorldRegionById(act.worldRegionId!)!;
    for (const sector of region.sectors) {
      const node = sector.interactables.find((n) => n.nodeKind === kind && (kind !== 'npc_hub' || (n.waypointId ?? findWaypointForAnchor(n.nodeId))));
      if (node) return { regionId: region.regionId, sectorId: sector.id, node };
    }
  }
  throw new Error(`There is no ${kind} in the game.`);
};

test('Each one has their own forge open at the same time, and each one spends their own', async () => {
  const rig = await open('FORJAS');
  try {
    const { regionId, sectorId, node } = placeOf('camp_forge');
    standOn(rig, regionId, sectorId, node, true);
    const { world } = rig.host.ctrl;
    for (const p of world.players) { p.relics = { vampire_fang: 1, glass_cannon: 1, swift_boots: 1 } as never; p.relicOrder = ['vampire_fang', 'glass_cannon', 'swift_boots'] as never; }
    rig.tap('guest', 'KeyE');
    rig.tap('host', 'KeyE');
    rig.steps(8);
    assert.equal(hostModal(rig), 'camp_forge');
    assert.equal(guestSees(rig).modal, 'camp_forge');
    const done = rig.guest((m) => m.ctrl.handleDecisionAction({ kind: 'forge_modulator', modulatorId: 'cool_compact' }));
    assert.equal(done.ok, true);
    rig.steps(8);
    const forges = world.runtime.decisions!.forgeStateBySlot;
    assert.equal(forges[1].usesRemaining, forges[0].usesRemaining - 1, 'only the guest’s forge has one use less');
    assert.ok(forges[1].modulator && !forges[0].modulator);
    rig.guest((m) => m.ctrl.handleDecisionAction({ kind: 'close_modal' }));
    rig.steps(8);
    assert.equal(guestSees(rig).modal, null);
    assert.equal(hostModal(rig), 'camp_forge', 'closing one does not close the other');
  } finally {
    await rig.close();
  }
});

test('What is for the group is voted by both, and it waits for both', async () => {
  const rig = await open('VOTO');
  try {
    const { regionId, sectorId, node } = placeOf('shrine');
    standOn(rig, regionId, sectorId, node);
    rig.tap('guest', 'KeyE');
    rig.steps(6);
    rig.guest((m) => m.ctrl.handleDecisionAction({ kind: 'vote_or_pick', optionId: 'caliz_de_acero' }));
    rig.steps(4);
    assert.equal(hostModal(rig), 'shrine', 'one voice is not enough');
    rig.host.ctrl.handleDecisionAction({ kind: 'vote_or_pick', optionId: 'caliz_de_acero' });
    rig.steps(8);
    assert.equal(hostModal(rig), null);
    assert.equal(guestSees(rig).modal, null);
    assert.equal(rig.host.ctrl.world.runtime.decisions!.activePacts[0]?.pactId, 'caliz_de_acero');
  } finally {
    await rig.close();
  }
});

test('From afar nothing is touched, whatever the other machine says', async () => {
  const rig = await open('LEJOS');
  try {
    const { regionId, sectorId, node } = placeOf('camp_forge');
    standOn(rig, regionId, sectorId, { x: node.x + 400, y: node.y });
    rig.guest((m) => {
      m.ctrl.net.sendAction({ type: 'interact' });
      m.ctrl.net.sendAction({ type: 'decision', decision: { kind: 'forge_modulator', modulatorId: 'cool_compact' } });
      m.ctrl.net.sendAction({ type: 'decision', decision: { kind: 'resolve_squad_breach', choice: 'sacrifice' } });
      m.ctrl.net.sendAction({ type: 'decision', decision: { kind: 'activate_shrine_pact', nodeId: 'x', pactId: 'caliz_de_acero' } });
      m.ctrl.net.sendAction({ type: 'decision', decision: { kind: 'vote_or_pick', optionId: 'caliz_de_acero' } });
    });
    rig.steps(8);
    assert.equal(guestSees(rig).modal, null);
    const ds = rig.host.ctrl.world.runtime.decisions!;
    assert.equal(ds.activePacts.length, 0);
    assert.ok(!ds.forgeStateBySlot[1]?.modulator);
  } finally {
    await rig.close();
  }
});

test('The guest asks for the road and Tres decides it', async () => {
  const rig = await open('CAMINO');
  try {
    const { regionId, sectorId, node } = placeOf('npc_hub');
    standOn(rig, regionId, sectorId, node);
    rig.tap('guest', 'KeyE');
    rig.steps(6);
    assert.ok(rig.guest((m) => m.ctrl.getSnapshot().decisions!.worldBackbone!.fastTravelDestinations!.length) > 1, 'it is the map of this campaign');
    rig.guest((m) => m.ctrl.handleDecisionAction({ kind: 'fast_travel', targetId: 'hub' }));
    rig.steps(8);
    assert.ok(rig.host.ctrl.fsm.is('playing'));
    assert.ok(guestSees(rig).texts.includes(LEAD_LINES.road));
    const proposals = (): number => rig.host.notices.filter((n) => n.kind === 'toast' && n.text.startsWith('Leo propone')).length;
    assert.equal(proposals(), 1);
    // And from the map on [M], next to the same point; away from it there is nothing to propose.
    for (const [away, expected] of [[0, 2], [900, 2]] as const) {
      put(rig, 1, node.x + away, node.y);
      rig.steps(4);
      assert.equal(rig.guest((m) => m.ctrl.getSnapshot().worldRegion!.atWaypoint), away === 0);
      rig.guest((m) => m.ctrl.handleDecisionAction({ kind: 'fast_travel', targetId: 'hub' }));
      rig.steps(6);
      assert.equal(proposals(), expected);
    }
  } finally {
    await rig.close();
  }
});

test('The guest heals with their own hand, and sees how much is left', async () => {
  const rig = await open('CURA');
  try {
    const { regionId, sectorId, node } = placeOf('camp_forge');
    standOn(rig, regionId, sectorId, node);
    const guest = rig.host.ctrl.world.getPlayerBySlot(1)!;
    guest.hp = 1;
    const before = rig.guest((m) => m.ctrl.getSnapshot().medkits!.charges);
    rig.hold('guest', 'KeyH', 60);
    assert.equal(rig.guest((m) => m.ctrl.getSnapshot().medkits!.charges), before, 'letting go spends nothing');
    rig.hold('guest', 'KeyH', 120);
    rig.steps(8);
    assert.ok(guest.hp > 1);
    assert.equal(rig.guest((m) => m.ctrl.getSnapshot().medkits!.charges), before - 1);
  } finally {
    await rig.close();
  }
});
