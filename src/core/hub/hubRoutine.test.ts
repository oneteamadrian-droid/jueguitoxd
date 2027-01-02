import assert from 'node:assert/strict';
import test from 'node:test';
import { NEIGHBOUR_DAYS, OVERHEARD_TALKS, ROUTINE_BEAT_SEC, ROUTINE_WALK_SPEED, type NeighbourId } from '../../data/amarraRoutines';
import { HUB_NPCS } from '../../data/hubNpcs';
import { createEmptyRpgProfile } from '../rpg/rpgCharacter';
import { CITY_HUB_STATION_MAP, CITY_HUB_STATIONS, createCityHubState } from './cityHubState';
import { neighbourSpot, overheardLineSec, overheardNow, ROUTINE_PLACES, routineWay } from './hubRoutine';

const WHO = Object.keys(NEIGHBOUR_DAYS) as NeighbourId[];
const DAY = ROUTINE_BEAT_SEC * NEIGHBOUR_DAYS.npc_korvus.length;

function toSegment(px: number, py: number, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * (b.x - a.x) + (py - a.y) * (b.y - a.y)) / l2));
  return Math.hypot(px - a.x - (b.x - a.x) * t, py - a.y - (b.y - a.y) * t);
}

test('the five start the day at the posts of hubNpcs and keep them most of it', () => {
  for (const npc of HUB_NPCS) {
    const st = CITY_HUB_STATION_MAP[npc.stationId];
    const day = NEIGHBOUR_DAYS[npc.id as NeighbourId];
    const post = Object.entries(ROUTINE_PLACES).find(([, p]) => p.x === st.x + npc.offsetX && p.y === st.y + npc.offsetY)?.[0];
    assert.ok(post, `${npc.id} has a post`);
    assert.ok(day.filter((p) => p === post).length * 2 >= day.length, `${npc.id} is at the post half of the day`);
  }
});

test('nobody walks through a column or a station, and everybody arrives with time to finish talking', () => {
  const hub = createCityHubState(createEmptyRpgProfile());
  const wrong: string[] = [];
  for (const who of WHO) {
    const day = NEIGHBOUR_DAYS[who];
    day.forEach((to, i) => {
      const { points, length } = routineWay(day[(i + day.length - 1) % day.length], to);
      for (let p = 1; p < points.length; p++) {
        for (const ob of hub.obstacles) {
          if (!(toSegment(ob.x + ob.w / 2, ob.y + ob.h / 2, points[p - 1], points[p]) > ob.w / 2 + 8)) wrong.push(`${who} to ${to} hits a column`);
        }
        for (const st of CITY_HUB_STATIONS) {
          if (!(toSegment(st.x, st.y, points[p - 1], points[p]) > st.radius)) wrong.push(`${who} to ${to} hits ${st.id}`);
        }
      }
      for (const talk of OVERHEARD_TALKS.filter((t) => t.between.includes(who))) {
        const sec = talk.lines.reduce((sum, l) => sum + overheardLineSec(l.text), 0.8);
        if (length > 0 && !(length / ROUTINE_WALK_SPEED + sec < ROUTINE_BEAT_SEC)) wrong.push(`${talk.id} does not fit after ${who} walks to ${to}`);
      }
    });
  }
  assert.deepEqual(wrong, []);
});

test('people move without jumps through a whole day', () => {
  for (const who of WHO) {
    let last = neighbourSpot(who, DAY);
    for (let t = DAY + 0.1; t < DAY * 2 + 1; t += 0.1) {
      const now = neighbourSpot(who, t);
      assert.ok(Math.hypot(now.x - last.x, now.y - last.y) < ROUTINE_WALK_SPEED * 0.1 + 0.5, `${who} jumps at ${t}`);
      last = now;
    }
  }
});

test('every talk is heard whole some time in the day, and what has happened changes it', () => {
  const heard = (facts: readonly string[], present = new Set(WHO)): Map<string, Set<string>> => {
    const out = new Map<string, Set<string>>();
    for (let t = DAY; t < DAY * 2; t += 0.2) {
      for (const line of overheardNow(t, present, { facts: facts as never })) {
        if (!out.has(line.id)) out.set(line.id, new Set());
        out.get(line.id)!.add(line.text);
      }
    }
    return out;
  };
  const plain = heard([]);
  for (const talk of OVERHEARD_TALKS) {
    const said = talk.requires ? heard(talk.requires) : plain;
    assert.equal(said.get(talk.id)?.size, talk.lines.length, `${talk.id} is heard whole`);
    if (talk.requires) assert.equal(plain.has(talk.id), false, `${talk.id} waits for its fact`);
  }
  assert.equal(heard([], new Set(WHO.filter((w) => w !== 'npc_vex'))).has('vex_orin_warehouse'), false, 'nobody talks to somebody who is not there');
});
