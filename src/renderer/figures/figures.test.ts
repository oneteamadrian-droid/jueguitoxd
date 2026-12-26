import assert from 'node:assert/strict';
import test from 'node:test';
import type { EnemyEntity } from '../../core/types';
import { World } from '../../core/World';
import type { GameEvents } from '../../core/types';
import { EventBus } from '../../engine/EventBus';
import { PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { ACT1_CAST, createLineupStage } from '../../debug/lineup/act1Cast';
import { LINEUP_POSES } from '../../debug/lineup/lineupRequest';
import { createPlayer } from '../../entities/Player';
import { createAct1RoomsRunState, getAct1RoomKey } from '../../systems/act1RoomsSystem';
import { HERO_FALL_SEC, resolveHeroPose } from '../atlas/heroBody';
import { drawAct1RoomProp } from '../layers/act1RoomsLayer';
import { lightnessOf, withLightness } from './figureColor';
import { resolveEnemyPose } from './figurePose';

/** Geometry of everything a drawing does, and the plain colours it fills with. */
function record(paint: (ctx: CanvasRenderingContext2D) => void): { ops: string; fills: Set<string> } {
  const ops: string[] = [];
  const fills = new Set<string>();
  let fill = '';
  const gradient = { addColorStop: (_at: number, color: string) => void fills.add(color) };
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop) => {
      if (prop === 'measureText') return () => ({ width: 40 });
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient;
      return (...args: unknown[]) => {
        if (prop === 'fill') fills.add(fill);
        if (prop === 'arcTo' || prop === 'quadraticCurveTo' || prop === 'rotate' || prop === 'translate') {
          ops.push(args.map((v) => (typeof v === 'number' ? v.toFixed(1) : '')).join());
        }
      };
    },
    set: (_t, prop, value) => {
      if (prop === 'fillStyle' && typeof value === 'string') fill = value;
      return true;
    },
  });
  paint(ctx);
  return { ops: ops.join('|'), fills };
}

test('every Act 1 body has six different poses', () => {
  const stage = createLineupStage();
  for (const member of ACT1_CAST) {
    const seen = new Map<string, string>();
    for (const pose of LINEUP_POSES) {
      // Brun cannot stand up: walking and charging are the same seat.
      if (member.id === 'brun' && (pose === 'move' || pose === 'charge')) continue;
      const { ops } = record((ctx) => member.draw(ctx, stage, pose, 0.6, true));
      assert.equal(seen.get(ops), undefined, `${member.id}: ${pose} repeats ${seen.get(ops)}`);
      seen.set(ops, pose);
    }
  }
});

test('no resting body of Act 1 is painted in the threat colour', () => {
  const stage = createLineupStage();
  for (const member of ACT1_CAST) {
    const { fills } = record((ctx) => member.draw(ctx, stage, 'idle', 0.6, true));
    for (const color of fills) {
      if (!/^#[0-9a-f]{6}$/i.test(color)) continue;
      const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
      assert.ok(color !== PLAYER_THREAT_HEX && !(r > 170 && g < 90 && b < 130), `${member.id} fills with ${color}`);
    }
  }
});

test('a pose follows the simulation timers and a warning is never hidden', () => {
  const e = { id: 1, hp: 10, maxHp: 100, vx: 0, vy: 0, hitFlashTimer: 0.05, attackState: 'windup', attackTimer: 0.25, telegraphDuration: 1 } as EnemyEntity;
  assert.deepEqual(resolveEnemyPose(e, 0), { pose: 'charge', clock: 0.75 });
  e.attackState = 'cooldown' as EnemyEntity['attackState'];
  assert.equal(resolveEnemyPose(e, 0).pose, 'hit');
  e.hitFlashTimer = 0;
  assert.equal(resolveEnemyPose(e, 0).pose, 'hurt');
  e.hp = 100;
  assert.equal(resolveEnemyPose(e, 0).pose, 'idle');

  const p = createPlayer({ x: 0, y: 0 });
  p.hp = 0;
  assert.deepEqual(resolveHeroPose(p, 10), { pose: 'fall', clock: 0 });
  assert.ok(resolveHeroPose(p, 10 + HERO_FALL_SEC / 2).clock > 0.45);
  assert.equal(resolveHeroPose(p, 99).clock, 0.999, 'the hero stays on the floor');
});

test('the closed storeroom looks the same whoever calls, and Brun is only behind a real voice', () => {
  const door = (brunIsReal: boolean, done: boolean): string => {
    const world = new World(new EventBus<GameEvents>(), 'STOREROOM');
    world.route.currentNodeId = 'r0';
    const key = getAct1RoomKey(world)!;
    world.runtime.act1Rooms = {
      ...createAct1RoomsRunState('STOREROOM'),
      brunIsReal,
      rooms: { [key]: { revealed: true, props: [{ kind: 'storeroom', x: 200, y: 200, hold: 0, done }] } },
    };
    return record((ctx) => drawAct1RoomProp(ctx, world, 0, 0)).ops;
  };
  assert.equal(door(true, false), door(false, false));
  assert.ok(door(true, true).length > door(false, true).length * 1.5);
});

test('any armour colour reaches the lightness of the hero plates', () => {
  for (const hex of ['#000000', '#be123c', '#1e293b', '#f8fafc', '#22d3ee']) {
    assert.ok(Math.abs(lightnessOf(withLightness(hex, 60)) - 60) < 1, hex);
  }
});
