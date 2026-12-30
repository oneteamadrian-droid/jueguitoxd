/** Which materials each spot of a room has: its own, or those of the place that got into it in this outing. */
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { routeOfSeed } from '../../core/worldRegion/routeSeed';
import { getRoomBreach, getRoomLook, getRouteBreach } from '../../data/regionRooms';
import { parseBreach, type Breach, type RegionTheme, type RoomLook } from '../../data/regionThemes';
import { pickRegionLayoutIndex } from '../../systems/regionVariation';
import { hashUnitFloat } from '../depth/depth25DMetrics';

type Room = Pick<WorldSectorIR, 'id' | 'layoutKey' | 'widthPx' | 'heightPx'>;

let lastKey = '';
let lastLook: RoomLook | null = null;

/** The look of the room in this outing. The same object while the room does not change. */
export function resolveRoomLook(sector: Pick<WorldSectorIR, 'id' | 'layoutKey'>): RoomLook {
  const key = `${sector.id}:${sector.layoutKey ?? ''}`;
  if (lastLook && lastKey === key) return lastLook;
  const own = getRoomLook(sector.id);
  const shape = sector.layoutKey ? pickRegionLayoutIndex(sector.id, sector.layoutKey) : 0;
  const route = routeOfSeed(sector.layoutKey);
  const text = route ? getRouteBreach(sector.id, shape, route) : getRoomBreach(sector.id, shape);
  lastKey = key;
  lastLook = text ? { ...own, breach: parseBreach(text) } : own;
  return lastLook;
}

/** Share of the room the other place takes at `along` (0 to 1): a torn line, never a straight one. */
function tornReach(breach: Breach, along: number): number {
  const at = along * 7;
  const i = Math.floor(at);
  const f = at - i;
  const s = f * f * (3 - 2 * f);
  return breach.reach + (hashUnitFloat(911, i) * (1 - s) + hashUnitFloat(911, i + 1) * s - 0.5) * 0.2;
}

export function isInBreach(room: Pick<Room, 'widthPx' | 'heightPx'>, look: RoomLook, x: number, y: number): boolean {
  const { breach } = look;
  if (!breach) return false;
  const [fx, fy] = [x / room.widthPx, y / room.heightPx];
  if (breach.side === 'w') return fx < tornReach(breach, fy);
  if (breach.side === 'e') return 1 - fx < tornReach(breach, fy);
  if (breach.side === 'n') return fy < tornReach(breach, fx);
  return 1 - fy < tornReach(breach, fx);
}

export function materialsAt(room: Pick<Room, 'widthPx' | 'heightPx'>, look: RoomLook, x: number, y: number): RegionTheme {
  return look.breach && isInBreach(room, look, x, y) ? look.breach.theme : look;
}

/** Outline of the other place in world px, `grow` px further than it reaches. */
export function breachOutline(room: Pick<Room, 'widthPx' | 'heightPx'>, breach: Breach, grow: number): number[] {
  const { widthPx: w, heightPx: h } = room;
  const tall = breach.side === 'w' || breach.side === 'e';
  const [long, deep] = tall ? [h, w] : [w, h];
  const far = breach.side === 'e' || breach.side === 's';
  const put = (along: number, into: number): number[] => {
    const d = far ? deep - into : into;
    return tall ? [d, along] : [along, d];
  };
  const out = [...put(0, -20), ...put(long, -20)];
  for (let i = 14; i >= 0; i--) out.push(...put((long * i) / 14, tornReach(breach, i / 14) * deep + grow));
  return out;
}
