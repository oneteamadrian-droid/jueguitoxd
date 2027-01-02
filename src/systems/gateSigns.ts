/**
 * What a door says about the room behind it, from the plan of the outing: nobody writes it, somebody left it there.
 * A refuge never lies, and a room that is over says so. Pure: host, guest and renderer read the same.
 */
import type { SectorGateEntityIR, WorldRegionIR, WorldRegionRuntimeState } from '../core/worldRegion/worldRegionTypes';
import { getDescentFloor } from '../data/descent';
import { CLEAN_ROOMS } from '../data/infection';
import type { RoomClimaxKind } from '../data/roomClimax';
import { getRouteRoom } from '../data/routeRooms';
import { planActClimaxes } from './climaxPlan';

/** Two chalk strokes, one stroke, planks nailed across, plates bent from inside, a hand, shoes in a row, a helmet on a nail. */
export type GateSign = 'refuge' | 'over' | 'planks' | 'plates' | 'hand' | 'shoes' | 'helmet';

const BY_CLIMAX: Readonly<Record<RoomClimaxKind, GateSign>> = {
  siege: 'planks', boss: 'plates', flight: 'plates', stalk: 'hand', rescue: 'hand', quiet: 'shoes', squad: 'helmet', duel: 'helmet', scene: 'helmet',
};

export function readGateSign(region: WorldRegionIR, state: Pick<WorldRegionRuntimeState, 'clearedZoneIds' | 'layoutSeed'>, gate: Pick<SectorGateEntityIR, 'targetSectorId'>): GateSign | null {
  const target = region.sectorById[gate.targetSectorId];
  // Nobody came back up to leave a sign.
  if (!target || (getDescentFloor(target.id) ?? 0) > 1) return null;
  const route = getRouteRoom(target.id)?.route;
  if (route === 'la_orilla') return 'shoes';
  if (route === 'el_umbral') return 'hand';
  if (CLEAN_ROOMS.has(target.id)) return 'refuge';
  if (target.encounterZones.length === 0) return null;
  const left = target.encounterZones.filter((z) => !state.clearedZoneIds.includes(z.zoneId));
  if (left.length === 0) return 'over';
  if (left.some((z) => z.bossId)) return 'plates';
  const plan = planActClimaxes(region.regionId, state.layoutSeed ?? '').filter((c) => c.sectorId === target.id);
  const next = plan.find((c) => left.some((z) => z.zoneId === c.zoneId)) ?? plan[0];
  return next ? BY_CLIMAX[next.kind] : 'helmet';
}
