/** Puts the room of a route (`src/data/routeRooms.ts`) between its two neighbours, with a door in each of them. */
import { ROUTE_ROOMS } from '../../data/routeRooms';
import type { CampaignRouteId } from '../narrative/narrativeMemory';
import { buildGate, buildSector } from './interludeRegions';
import type { WorldRegionIR, WorldSectorIR } from './worldRegionTypes';

export function withRouteRoom(base: WorldRegionIR, route: CampaignRouteId | null): WorldRegionIR {
  const def = route && ROUTE_ROOMS.find((r) => r.route === route && r.regionId === base.regionId);
  if (!def) return base;
  const host = base.sectorById[def.from[0][0]];
  const nameOf = (id: string): string => base.sectorById[id]?.name.replace(/^\w+ · /, '') ?? def.name;
  const added = buildSector(
    { title: host.subBiomeName ?? base.title, biomeId: host.biomeId, biomeIndex: host.biomeIndex, ambient: host.ambientColor ?? '#b5b0a4', lamp: host.lights[0]?.color ?? '#e0b070', rooms: [def] },
    def, nameOf,
  );
  const sectors = base.sectors.map((s): WorldSectorIR => {
    const at = def.from.find(([id]) => id === s.id)?.[1];
    if (!at) return s;
    const door = buildGate({ id: s.id, size: [s.cols, s.rows] }, `${at}>${def.id}`, nameOf, new Map());
    return {
      ...s,
      gates: [...s.gates, door.gate],
      spawns: [...s.spawns, { kind: 'PlayerSpawn', id: `sp_${s.id}_${door.spawnId}`, spawnId: door.spawnId, x: door.x, y: door.y }],
    };
  });
  sectors.push(added);
  return { ...base, sectors, sectorById: Object.fromEntries(sectors.map((s) => [s.id, s])) };
}
