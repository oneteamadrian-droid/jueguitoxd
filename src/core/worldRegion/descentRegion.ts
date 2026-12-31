/** Hangs the loading shaft (`src/data/descent.ts`) from the gallery of Act 2. It only goes down, and comes out by the fire. */
import { DESCENT_FROM, DESCENT_HATCH_KEY, DESCENT_REGION_ID, DESCENT_ROOMS, DESCENT_TO, FIRE_DOOR_KEY } from '../../data/descent';
import { SeededRng } from '../../engine/SeededRng';
import { CAMPAIGN_ROUTE_IDS } from '../narrative/narrativeMemory';
import { buildGate, buildSector } from './interludeRegions';
import { routeOfSeed, seedWithoutRoute } from './routeSeed';
import type { WorldRegionIR, WorldSectorIR } from './worldRegionTypes';

/** Wall of the gallery the hatch opens in. */
const HATCH_AT = 's:11';
/** Where whoever comes up stands in the sanctuary: beside the mouth of the furnace. */
const MOUTH_CELL = [22, 11] as const;
const OLMEDO_ROOM = 'architect_forge_arena';

/** Each route goes down through another plan, and each fall brings the next one. */
export function pickDescentPlan(sectorId: string, layoutSeed: string): number {
  const plans = DESCENT_ROOMS.find((r) => r.id === sectorId)?.plans.length ?? 1;
  const [root, falls] = seedWithoutRoute(layoutSeed).split('~');
  const route = routeOfSeed(layoutSeed);
  return (new SeededRng(`${root}:descenso:${sectorId}`).int(0, plans - 1) + Number(falls ?? 0) + (route ? CAMPAIGN_ROUTE_IDS.indexOf(route) : 0)) % plans;
}

export function withDescent(base: WorldRegionIR, layoutSeed: string): WorldRegionIR {
  if (base.regionId !== DESCENT_REGION_ID) return base;
  const host = base.sectorById[DESCENT_FROM];
  const nameOf = (id: string): string => DESCENT_ROOMS.find((r) => r.id === id)?.name ?? base.sectorById[id]?.name.replace(/^\w+ · /, '') ?? id;
  const look = { title: host.subBiomeName ?? base.title, biomeId: host.biomeId, biomeIndex: host.biomeIndex, ambient: '#a59a8c', lamp: '#e08a4a', rooms: DESCENT_ROOMS };
  const added = DESCENT_ROOMS.map((def, i): WorldSectorIR => {
    const sector = buildSector(look, { ...def, stamps: def.plans[pickDescentPlan(def.id, layoutSeed)] }, nameOf);
    const arrival = `from_${i === 0 ? DESCENT_FROM : DESCENT_ROOMS[i - 1].id}`;
    // Nobody comes back up: the only place to arrive at is the one from above.
    const [first] = sector.spawns;
    return { ...sector, spawns: [{ ...first, id: `sp_${def.id}_${arrival}`, spawnId: arrival }] };
  });
  const sectors = base.sectors.map((s): WorldSectorIR => {
    if (s.id === DESCENT_FROM) {
      const hatch = buildGate({ id: s.id, size: [s.cols, s.rows] }, `${HATCH_AT}>${DESCENT_ROOMS[0].id}`, nameOf, new Map());
      return { ...s, gates: [...s.gates, { ...hatch.gate, lockKey: DESCENT_HATCH_KEY }] };
    }
    if (s.id !== DESCENT_TO) return s;
    const last = DESCENT_ROOMS[DESCENT_ROOMS.length - 1].id;
    return {
      ...s,
      gates: s.gates.map((g) => (g.targetSectorId === OLMEDO_ROOM && !g.lockKey ? { ...g, lockKey: FIRE_DOOR_KEY } : g)),
      spawns: [...s.spawns, { kind: 'PlayerSpawn', id: `sp_${s.id}_from_${last}`, spawnId: `from_${last}`, x: (MOUTH_CELL[0] + 0.5) * s.tileSize, y: (MOUTH_CELL[1] + 0.5) * s.tileSize }],
    };
  });
  sectors.push(...added);
  return { ...base, sectors, sectorById: Object.fromEntries(sectors.map((s) => [s.id, s])) };
}
