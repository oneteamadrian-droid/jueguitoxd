/**
 * Where the infection shows in a room. Worked out from its walls, doors and objects: nothing covers a door, a lever or
 * a lamp, and nothing that stands takes floor from anybody, because it leans on a wall.
 */
import type { Vec2 } from '../../core/types';
import { REGION_CELL, type WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import type { InfectionPhase } from '../../data/infection';
import { hashUnitFloat } from '../depth/depth25DMetrics';
import { seedOf } from './yardPainter';

export type InfectedKind = 'sheet' | 'bed' | 'rifle' | 'wall_hands' | 'pipe' | 'wall_people' | 'heap' | 'door' | 'floor_hands';

export interface PlacedInfection {
  readonly kind: InfectedKind;
  readonly x: number;
  readonly footY: number;
  readonly variant: number;
  readonly flip: boolean;
}

interface PhasePlan {
  /** On the open floor. */
  readonly floor: readonly InfectedKind[];
  /** Hanging from a wall that looks at the room. */
  readonly wall: readonly InfectedKind[];
  /** Leaning on the foot of one. */
  readonly foot: readonly InfectedKind[];
  /** One column of wall in so many carries something. */
  readonly wallEvery: number;
  readonly doors: number;
}

const PLANS: Readonly<Record<InfectionPhase, PhasePlan>> = {
  1: { floor: ['sheet'], wall: [], foot: [], wallEvery: 0, doors: 0 },
  2: { floor: ['sheet'], wall: [], foot: ['bed', 'rifle', 'rifle'], wallEvery: 0, doors: 0 },
  3: { floor: ['floor_hands', 'floor_hands', 'sheet'], wall: ['wall_hands', 'pipe'], foot: ['bed', 'rifle'], wallEvery: 4, doors: 1 },
  4: { floor: ['floor_hands', 'floor_hands', 'floor_hands', 'floor_hands'], wall: ['wall_people', 'wall_hands', 'wall_people', 'pipe'], foot: ['heap', 'heap', 'heap', 'bed'], wallEvery: 2, doors: 2 },
};

const WALL_GAP_PX = 190;

export function planInfection(sector: WorldSectorIR, phase: InfectionPhase | 0, keepOff: readonly Vec2[] = []): readonly PlacedInfection[] {
  if (phase === 0) return [];
  const plan = PLANS[phase];
  const { cols, rows, tileSize: ts, collisionGrid: grid } = sector;
  const seed = seedOf(`${sector.id}${sector.layoutKey ?? ''}`) + 900;
  const out: PlacedInfection[] = [];
  const put = (kind: InfectedKind, x: number, footY: number, i: number, flip = i % 2 === 1): void => {
    out.push({ kind, x, footY, variant: Math.floor(hashUnitFloat(seed + 1, i + out.length) * 3), flip });
  };
  const nearDoor = (x: number, y: number, r: number): boolean => sector.gates.some((g) => Math.hypot(g.x + g.width / 2 - x, g.y + g.height / 2 - y) < r);
  const nearUse = (x: number, y: number, r: number): boolean =>
    [...sector.interactables, ...sector.switches, ...sector.spawns].some((n) => Math.hypot(n.x - x, n.y - y) < r);

  // Faces of the walls that look at the room, clear of doors, lamps and levers.
  const faces: { readonly x: number; readonly y: number }[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const below = grid[(r + 1) * cols + c];
      if (grid[r * cols + c] !== REGION_CELL.WALL || below === REGION_CELL.WALL || below === REGION_CELL.SECRET_WALL) continue;
      const x = (c + 0.5) * ts;
      const y = (r + 1) * ts;
      if (nearDoor(x, y, ts * 1.7) || nearUse(x, y, 96) || sector.lights.some((l) => Math.abs(l.x - x) < ts * 0.7 && Math.abs(l.y - y) < ts * 1.2)) continue;
      faces.push({ x, y });
    }
  }
  const order = faces.map((f, i) => ({ ...f, i, roll: hashUnitFloat(seed + 2, i) })).sort((a, b) => a.roll - b.roll);
  const taken: Vec2[] = [...keepOff];
  const clear = (x: number, y: number, r: number): boolean => taken.every((t) => Math.hypot(t.x - x, t.y - y) >= r);
  let foot = 0;
  for (const f of order) {
    if (foot >= plan.foot.length) break;
    const floorBelow = grid[Math.floor(f.y / ts + 0.5) * cols + Math.floor(f.x / ts)] === REGION_CELL.EMPTY;
    if (!floorBelow || !clear(f.x, f.y, WALL_GAP_PX)) continue;
    put(plan.foot[foot], f.x, f.y + 9, foot);
    taken.push(f);
    foot++;
  }
  const wanted = plan.wallEvery > 0 ? Math.ceil(faces.length / plan.wallEvery) : 0;
  let hung = 0;
  for (const f of order) {
    if (hung >= wanted) break;
    if (!clear(f.x, f.y, ts * 0.9)) continue;
    put(plan.wall[hung % plan.wall.length], f.x, f.y, hung);
    taken.push(f);
    hung++;
  }

  // Doors in the north wall are the ones seen from the front.
  sector.gates.filter((g) => g.width >= g.height && g.y < ts * 2).slice(0, plan.doors).forEach((g, i) => {
    const footY = Math.max(ts, g.y + g.height);
    put('door', g.x - 2, footY, i, false);
    if (phase === 4) put('door', g.x + g.width + 2, footY, i, true);
  });

  let laid = 0;
  for (let i = 0; i < 240 && laid < plan.floor.length; i++) {
    const x = (1.8 + hashUnitFloat(seed + 3, i) * (cols - 3.6)) * ts;
    const y = (2.2 + hashUnitFloat(seed + 4, i) * (rows - 4)) * ts;
    if (grid[Math.floor(y / ts) * cols + Math.floor(x / ts)] !== REGION_CELL.EMPTY) continue;
    if (nearDoor(x, y, 190) || nearUse(x, y, 130) || !clear(x, y, 170)) continue;
    put(plan.floor[laid], x, y, laid);
    taken.push({ x, y });
    laid++;
  }
  return out;
}
