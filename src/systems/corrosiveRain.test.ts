import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity, StoryFactId, Vec2 } from '../core/types';
import { CENIZAS_REFUGE_IDS, getCenizasAct4Region } from '../core/worldRegion/act4CenizasLoader';
import { RAIN_ROOFS, RAIN_RULES as RULES } from '../data/corrosiveRain';
import { createEnemy } from '../entities/Enemy';
import { getCompanion } from './companions';
import { findRoofNear, getRoofGrid, isRainingOn, isRainyRoom, tickCorrosiveRain } from './corrosiveRain';
import { getEnemySquadOrder } from './enemyAI/squadTacticsBrain';
import { cellOf, WALKABLE } from './regionPaths';
import { resolveRegionForOuting } from './regionVariation';
import { DT, makeRig, place, region, tickRaw, withFreshSaves, type Rig } from './story/storySceneRig.testkit';

const PLAYER_PX_PER_SEC = 320;

function outing(room: string, facts: readonly StoryFactId[] = []): Rig {
  updateNarrativeMemory({ facts: [...getNarrativeMemory().facts, ...facts] });
  const rig = makeRig('LLUVIA');
  launchExpeditionFromHub(rig.ctrl, rig.state, 'act_4_ashes');
  tickRaw(rig);
  if (rig.world.runtime.companions) rig.world.runtime.companions.waiting = [];
  rig.ctrl.enterWorldRegion('cenizasAct4', room);
  const { state, sector } = region(rig);
  for (const z of sector.encounterZones) state.clearedZoneIds.push(z.zoneId);
  tickRaw(rig);
  rig.world.player.invulnTimer = 0;
  return rig;
}

/** A floor cell of the room, dry or wet, as near to its middle as there is one. */
function spot(rig: Rig, wet: boolean): Vec2 {
  const { sector } = region(rig);
  const roof = getRoofGrid(sector);
  const middle = { x: sector.widthPx / 2, y: sector.heightPx / 2 };
  let best: Vec2 | null = null;
  sector.collisionGrid.forEach((code, i) => {
    const at = { x: ((i % sector.cols) + 0.5) * sector.tileSize, y: (Math.floor(i / sector.cols) + 0.5) * sector.tileSize };
    if (!WALKABLE.has(code) || (roof !== null && (roof[i] === 0) !== wet)) return;
    if (!best || Math.hypot(at.x - middle.x, at.y - middle.y) < Math.hypot(best.x - middle.x, best.y - middle.y)) best = at;
  });
  return best!;
}

/** Hearts lost standing still there, with nobody around. */
function heartsLost(rig: Rig, at: Vec2, seconds: number): number {
  const p = rig.world.player;
  p.hp = p.maxHp = 20;
  p.poisonTimer = p.poisonExposure = 0;
  for (let i = 0; i < seconds * 60; i++) {
    rig.world.enemies.length = 0;
    place(rig, at.x, at.y);
    tickRaw(rig);
  }
  return 20 - p.hp;
}

test('it burns under the open sky of the six rooms, and never under a roof nor in a refuge', () => {
  for (const room of Object.keys(RAIN_ROOFS).filter((id) => id.startsWith('cenizas'))) withFreshSaves(() => {
    const rig = outing(room);
    assert.equal(isRainyRoom(rig.world), true, room);
    const lost = heartsLost(rig, spot(rig, true), 9);
    assert.ok(lost >= 2 && lost <= 4, `${room}: ${lost} hearts in nine seconds`);
    for (let i = 0; i < 60 * 3; i++) { place(rig, spot(rig, false).x, spot(rig, false).y); rig.world.enemies.length = 0; tickRaw(rig); }
    assert.equal(heartsLost(rig, spot(rig, false), 9), 0, `${room}: dry`);
  });
  for (const room of CENIZAS_REFUGE_IDS) withFreshSaves(() => {
    const rig = outing(room);
    assert.equal(isRainyRoom(rig.world), false, 'a refuge never lies');
    assert.equal(heartsLost(rig, spot(rig, true), 9), 0);
  });
});

test('a bite of the rain is no shield against the next blow, and a dash goes through it', () => {
  withFreshSaves(() => {
    const rig = outing('cenizas_l1_trinchera_caidos');
    const p = rig.world.player;
    const at = spot(rig, true);
    p.hp = p.maxHp = 20;
    for (let i = 0; i < 600 && p.hp === 20; i++) { rig.world.enemies.length = 0; place(rig, at.x, at.y); tickRaw(rig); }
    assert.equal(p.hp, 19);
    assert.equal(p.invulnTimer, 0);
    p.invulnTimer = 30;
    for (let i = 0; i < 600; i++) { rig.world.enemies.length = 0; place(rig, at.x, at.y); tickRaw(rig); }
    assert.equal(p.hp, 19);
  });
});

test('the filter of Leal leaves half of it, on his knees too, and only near him', () => {
  withFreshSaves(() => {
    const rig = outing('cenizas_l4_crater_eclipse', ['act4.leal.spared']);
    const at = spot(rig, true);
    const leal = () => getCompanion(rig.world, 'goran_leal')!;
    assert.ok(leal());
    const alone = (() => {
      leal().wound.state = 'wounded';
      Object.assign(leal(), { x: -2000, y: -2000 });
      leal().wound.retireTimer = 1e6;
      return heartsLost(rig, at, 16);
    })();
    const p = rig.world.player;
    p.hp = p.maxHp = 20;
    p.poisonExposure = 0;
    for (let i = 0; i < 16 * 60; i++) {
      rig.world.enemies.length = 0;
      Object.assign(leal(), { x: at.x + 40, y: at.y });
      Object.assign(leal().wound, { state: 'wounded', retireTimer: 1e6, coverProgress: 0 });
      place(rig, at.x, at.y);
      tickRaw(rig);
    }
    const beside = 20 - p.hp;
    assert.ok(alone >= 5 && beside === Math.floor(alone / 2), `${alone} alone, ${beside} beside him`);
  });
});

function soldier(rig: Rig, at: Vec2, over: Partial<EnemyEntity> = {}): EnemyEntity {
  const e = createEnemy(rig.world.allocId(), 'sniper', at, 1, rig.world.rng, {});
  Object.assign(e, { hp: 200, maxHp: 200, shield: 0, faction: 'marea', ...over });
  return e;
}

test('the living of the other side burn too, down to a limit, and the Noise does not feel it', () => {
  withFreshSaves(() => {
    const rig = outing('cenizas_l1_trinchera_caidos');
    const wet = spot(rig, true);
    const dry = spot(rig, false);
    place(rig, dry.x, dry.y);
    const marea = soldier(rig, wet);
    const noise = soldier(rig, wet, { faction: 'levantado' });
    const boss = soldier(rig, wet, { isBoss: true });
    const covered = soldier(rig, dry);
    const all = [marea, noise, boss, covered];
    rig.world.enemies = [...all];
    const keep = (sec: number): void => { for (let i = 0; i < sec * 60; i++) tickCorrosiveRain(rig.world, DT); };
    keep(6);
    assert.ok(marea.hp < 200);
    assert.deepEqual([noise.hp, boss.hp, covered.hp], [200, 200, 200]);
    keep(40);
    assert.equal(marea.hp, 200 * RULES.soldierFloorShare, 'it weakens them and leaves the rest to you');
  });
});

test('a soldier who gets wet looks for a roof, and one who is dry does not walk out of it', () => {
  withFreshSaves(() => {
    const rig = outing('cenizas_l1_trinchera_caidos');
    const { world } = rig;
    const roof = spot(rig, false);
    place(rig, roof.x + 200, roof.y);
    const e = soldier(rig, spot(rig, true));
    const near = findRoofNear(world, e, RULES.soldierSeekPx);
    assert.ok(near && !isRainingOn(world, near));
    world.enemies = [e];
    let went = false;
    for (let t = 0; t < 12 && !went; t += DT) {
      world.player.hp = world.player.maxHp;
      tickRaw(rig);
      const order = getEnemySquadOrder(world, e.id);
      went = order !== undefined && !isRainingOn(world, { x: order.desiredX, y: order.desiredY });
    }
    assert.ok(went, 'his orders take him under a roof');
  });
});

test('no way that has to be walked is longer under the sky than what the rain allows, in any plan of any route', () => {
  const base = getCenizasAct4Region();
  const seen = new Set<string>();
  for (let n = 0; n < 24; n++) for (const route of ['la_linea', 'la_orilla', 'el_umbral']) {
    for (const s of resolveRegionForOuting(base, `TECHO${n}@${route}`).sectors) {
      const roof = getRoofGrid(s);
      const key = `${s.id}|${s.collisionGrid.join('')}`;
      if (!roof || seen.has(key)) continue;
      seen.add(key);
      const limit = (RULES.longestOpenWaySec * PLAYER_PX_PER_SEC) / s.tileSize;
      // Cells walked since the last roof, and never more than the limit.
      const open = new Float64Array(roof.length).fill(Infinity);
      const start = cellOf(s, s.spawns[0]);
      open[start] = 0;
      const queue = [start];
      while (queue.length > 0) {
        const at = queue.shift()!;
        const isFloor = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < s.cols && r < s.rows && WALKABLE.has(s.collisionGrid[r * s.cols + c]);
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const c = at % s.cols;
          const r = Math.floor(at / s.cols);
          if (!isFloor(c + dc, r + dr) || !isFloor(c + dc, r) || !isFloor(c, r + dr)) continue;
          const i = (r + dr) * s.cols + c + dc;
          const cost = roof[i] ? 0 : open[at] + Math.hypot(dc, dr);
          if (cost > limit || cost >= open[i]) continue;
          open[i] = cost;
          queue.push(i);
        }
      }
      const goals = [...s.gates.map((g) => ({ x: g.x + g.width / 2, y: g.y + g.height / 2 })), ...s.spawns, ...s.interactables, ...s.switches];
      for (const g of goals) assert.ok(Number.isFinite(open[cellOf(s, g)]), `${s.id}: nobody gets dry to ${Math.round(g.x)},${Math.round(g.y)}`);
    }
  }
  assert.ok(seen.size >= 12, `${seen.size} plans`);
});
