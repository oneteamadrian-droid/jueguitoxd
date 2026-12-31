import assert from 'node:assert/strict';
import test from 'node:test';
import type { RisingCorpse } from '../core/factionTypes';
import { getBaseWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { CAMPAIGN_ROUTE_IDS } from '../core/narrative/narrativeMemory';
import { withDescent } from '../core/worldRegion/descentRegion';
import { withRouteRoom } from '../core/worldRegion/routeRoomRegion';
import { isDescentRoom } from '../data/descent';
import { CLEAN_ROOMS, DESCENT_INFECTION, getInfectionRule, REGION_INFECTION, resolveBodyPhase } from '../data/infection';
import { planInfection } from '../renderer/regionArt/infectionPlan';
import { findFusingCorpses, getSectorInfection } from './infectionState';

const REGIONS = Object.keys(REGION_INFECTION) as (keyof typeof REGION_INFECTION)[];
const sectorsOf = (id: string) => [null, ...CAMPAIGN_ROUTE_IDS].flatMap((route) => withDescent(withRouteRoom(getBaseWorldRegionById(id)!, route), 'A1').sectors);

test('every room of the campaign has the rule of its act, and its refuges are clean', () => {
  for (const id of REGIONS) {
    for (const s of sectorsOf(id)) {
      if (CLEAN_ROOMS.has(s.id)) {
        assert.equal(getSectorInfection(s).phase, 0, s.id);
        assert.deepEqual(planInfection(s, 0), []);
      } else assert.equal(getInfectionRule(s.id), isDescentRoom(s.id) ? DESCENT_INFECTION : REGION_INFECTION[id], s.id);
    }
  }
  const all = new Set(REGIONS.flatMap((id) => sectorsOf(id).map((s) => s.id)));
  for (const id of CLEAN_ROOMS) assert.ok(all.has(id), `${id} exists`);
});

test('the same outing gives the same room; another outing can bring it a phase ahead', () => {
  const seen = new Set<number>();
  for (let i = 0; i < 60; i++) {
    const room = { id: 'foundry_watch', layoutKey: `S${i}` };
    assert.deepEqual(getSectorInfection(room), getSectorInfection({ ...room }));
    seen.add(getSectorInfection(room).phase);
  }
  assert.deepEqual([...seen].sort(), [2, 3]);
});

test('an Act 1 room and an Act 4 room cannot be taken for each other', () => {
  const kinds = (id: string, phase: 1 | 4) => new Set(sectorsOf(id).filter((s) => !CLEAN_ROOMS.has(s.id)).flatMap((s) => planInfection(s, phase).map((p) => p.kind)));
  const first = kinds('bastionAct1', 1);
  const fourth = kinds('cenizasAct4', 4);
  assert.deepEqual([...first], ['sheet']);
  assert.ok(fourth.has('wall_people') && fourth.has('heap'));
  assert.ok(![...first].some((k) => fourth.has(k)));
});

test('nothing covers a door, a lever or whatever can be used', () => {
  for (const id of REGIONS) {
    for (const s of sectorsOf(id)) {
      for (const phase of [1, 2, 3, 4] as const) {
        for (const p of planInfection(s, phase)) {
          if (p.kind === 'door') continue;
          for (const u of [...s.interactables, ...s.switches]) assert.ok(Math.hypot(u.x - p.x, u.y - p.footY) > 80, `${s.id}: ${p.kind} over ${u.id}`);
          for (const g of s.gates) assert.ok(Math.hypot(g.x + g.width / 2 - p.x, g.y + g.height / 2 - p.footY) > 60, `${s.id}: ${p.kind} at a door`);
        }
      }
    }
  }
});

test('only bodies that are close, nameless and still beating are taken along', () => {
  const body = (id: number, x: number, more: Partial<RisingCorpse> = {}): RisingCorpse => ({ id, x, y: 0, ...more }) as RisingCorpse;
  const others = [body(2, 100), body(3, 60), body(4, 200), body(5, 40, { namedEchoId: 'any' as RisingCorpse['namedEchoId'] }), body(6, 900)];
  assert.deepEqual(findFusingCorpses(body(1, 0), others, 1), []);
  assert.deepEqual(findFusingCorpses(body(1, 0), others, 3).map((c) => c.id), [3, 2]);
  assert.deepEqual(findFusingCorpses(body(1, 0), others, 4).map((c) => c.id), [3, 2, 4]);
  assert.equal(resolveBodyPhase(4, 0), 3);
  assert.equal(resolveBodyPhase(4, 3), 4);
});
