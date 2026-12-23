/**
 * Physical Route Doors (2-3 distinct perimeter doors validated via BFS against room cutouts),
 * Biome Fork Portals (after Boss #2 & Boss #4), Proximity Tooltips,
 * and Co-op Safe 8-Second Majority / Host-Tiebreak Door Voting (Block 2).
 */
import { RPG_FACTION_META, type RpgFactionId } from '../../data/rpgCore';
import { DOOR_GEOMETRY } from '../../data/roomTemplates';
import type { RoomMutatorId } from '../../data/encounters';
import { ARENA_CONFIG } from '../config';
import { pointInsideObstacles, rectsOverlap } from '../room/roomGeometry';
import type { ExitDirection, ObstacleRect, PlayerEntity, RoomLayout, Vec2 } from '../types';
import type { ActNodeKind, ActRouteNode, BiomeForkChoice, DoorRewardKind } from './runMap';

export const DOOR_VOTE_DURATION_SEC = 8.0;

export interface PhysicalRouteDoor {
  readonly id: string;
  readonly targetNodeId: string;
  readonly direction: ExitDirection;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rewardKind: DoorRewardKind;
  readonly nodeKind: ActNodeKind;
  readonly riskSkulls: 0 | 1 | 2 | 3;
  readonly label: string;
  readonly sublabel: string;
  readonly glyph: string;
  readonly accentColor: string;
  /** Exact combat reward promise, printed under the medallion (uncleared combat/elite rooms only). */
  readonly rewardLabel?: string;
  /** Danger of the room behind the door; absent when it has no mutator. */
  readonly mutatorId?: Exclude<RoomMutatorId, 'none'>;
  readonly biomeForkIndex?: number;
  readonly biomeForkName?: string;
  readonly factionAffinity?: RpgFactionId;
}

export interface DoorVoteState {
  active: boolean;
  timeLeftSec: number;
  votesBySlot: Record<number, string>;
  hostSlot: number;
  options: string[];
  resolvedDoorId?: string | null;
}

export const DOOR_REWARD_META: Readonly<
  Record<DoorRewardKind, { glyph: string; label: string; accentColor: string }>
> = {
  gold: { glyph: '◈', label: 'ORO', accentColor: '#c9973e' },
  relic: { glyph: '✦', label: 'RELIQUIA', accentColor: '#c084fc' },
  weapon: { glyph: '⚔', label: 'ARMA', accentColor: '#e5dfd2' },
  forge: { glyph: '⚒', label: 'FORJA', accentColor: '#c26c38' },
  heal: { glyph: '✚', label: 'CURACIÓN', accentColor: '#2ea893' },
  elite: { glyph: '☠', label: 'ÉLITE', accentColor: '#d92638' },
  event: { glyph: '?', label: 'EVENTO', accentColor: '#a855f7' },
  shop: { glyph: '⚖', label: 'TIENDA', accentColor: '#eab308' },
  boss: { glyph: '♛', label: 'JEFE', accentColor: '#ef4444' },
};

function buildBfsReachableSet(layout: RoomLayout): {
  cols: number;
  rows: number;
  cell: number;
  originX: number;
  originY: number;
  visited: Uint8Array;
} {
  const wall = ARENA_CONFIG.wallThickness;
  const cell = ARENA_CONFIG.tileSize;
  const cols = Math.max(1, Math.floor((layout.width - wall * 2) / cell));
  const rows = Math.max(1, Math.floor((layout.height - wall * 2) / cell));
  const blocked = new Uint8Array(cols * rows);
  const solids = [...layout.wallBlocks, ...layout.obstacles];
  const idx = (c: number, r: number) => r * cols + c;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = wall + c * cell;
      const cy = wall + r * cell;
      for (let i = 0; i < solids.length; i++) {
        const obs = solids[i];
        if (cx + cell - 6 > obs.x && cx + 6 < obs.x + obs.w && cy + cell - 6 > obs.y && cy + 6 < obs.y + obs.h) {
          blocked[idx(c, r)] = 1;
          break;
        }
      }
    }
  }

  const startC = Math.max(0, Math.min(cols - 1, Math.floor((layout.playerSpawn.x - wall) / cell)));
  const startR = Math.max(0, Math.min(rows - 1, Math.floor((layout.playerSpawn.y - wall) / cell)));
  const visited = new Uint8Array(cols * rows);
  const qC: number[] = [startC];
  const qR: number[] = [startR];
  visited[idx(startC, startR)] = 1;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let head = 0;
  while (head < qC.length) {
    const c = qC[head];
    const r = qR[head];
    head += 1;
    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const ni = idx(nc, nr);
      if (visited[ni] || blocked[ni]) continue;
      visited[ni] = 1;
      qC.push(nc);
      qR.push(nr);
    }
  }
  return { cols, rows, cell, originX: wall, originY: wall, visited };
}

function buildDoorRectOnWall(
  dir: ExitDirection,
  offsetFrac: number,
  width: number,
  height: number,
  wall: number,
): { x: number; y: number; width: number; height: number; approachPt: Vec2 } {
  const { doorSpan, gateOverhang } = DOOR_GEOMETRY;
  const clampFrac = Math.max(0.22, Math.min(0.78, offsetFrac));
  if (dir === 'north') {
    const x = Math.round(width * clampFrac - doorSpan * 0.5);
    return { x, y: 0, width: doorSpan, height: wall + gateOverhang, approachPt: { x: x + doorSpan * 0.5, y: wall + 28 } };
  }
  if (dir === 'south') {
    const x = Math.round(width * clampFrac - doorSpan * 0.5);
    return {
      x,
      y: height - wall - gateOverhang,
      width: doorSpan,
      height: wall + gateOverhang,
      approachPt: { x: x + doorSpan * 0.5, y: height - wall - 28 },
    };
  }
  if (dir === 'east') {
    const y = Math.round(height * clampFrac - doorSpan * 0.5);
    return {
      x: width - wall - gateOverhang,
      y,
      width: wall + gateOverhang,
      height: doorSpan,
      approachPt: { x: width - wall - 28, y: y + doorSpan * 0.5 },
    };
  }
  const y = Math.round(height * clampFrac - doorSpan * 0.5);
  return { x: 0, y, width: wall + gateOverhang, height: doorSpan, approachPt: { x: wall + 28, y: y + doorSpan * 0.5 } };
}

function findValidatedWallDoorRect(
  layout: RoomLayout,
  dir: ExitDirection,
  bfs: ReturnType<typeof buildBfsReachableSet>,
): { x: number; y: number; width: number; height: number } | null {
  const wall = ARENA_CONFIG.wallThickness;
  const solids = [...layout.wallBlocks, ...layout.obstacles];
  const candidateFracs = [0.5, 0.34, 0.66, 0.25, 0.75];

  for (const frac of candidateFracs) {
    const cand = buildDoorRectOnWall(dir, frac, layout.width, layout.height, wall);
    const doorBox: ObstacleRect = { x: cand.x, y: cand.y, w: cand.width, h: cand.height };
    if (layout.wallBlocks.some((wb) => rectsOverlap(doorBox, wb, 8))) continue;
    if (pointInsideObstacles(cand.approachPt.x, cand.approachPt.y, 18, solids)) continue;

    const pc = Math.max(0, Math.min(bfs.cols - 1, Math.floor((cand.approachPt.x - bfs.originX) / bfs.cell)));
    const pr = Math.max(0, Math.min(bfs.rows - 1, Math.floor((cand.approachPt.y - bfs.originY) / bfs.cell)));
    if (bfs.visited[pr * bfs.cols + pc]) {
      return { x: cand.x, y: cand.y, width: cand.width, height: cand.height };
    }
  }
  return null;
}

function findValidatedFallbackDoorRect(
  layout: RoomLayout,
  preferredDir: ExitDirection,
  bfs: ReturnType<typeof buildBfsReachableSet>,
  existingRects: readonly { x: number; y: number; width: number; height: number }[],
): { dir: ExitDirection; rect: { x: number; y: number; width: number; height: number } } {
  const wall = ARENA_CONFIG.wallThickness;
  const solids = [...layout.wallBlocks, ...layout.obstacles];
  const dirs: ExitDirection[] = [
    preferredDir,
    ...(['north', 'east', 'west', 'south'] as const).filter(
      (d) => d !== layout.entryDirection && d !== preferredDir,
    ),
  ];
  const fracs = [0.28, 0.72, 0.32, 0.68, 0.24, 0.76, 0.5];
  const overlapsExisting = (rect: { x: number; y: number; width: number; height: number }): boolean => {
    const box: ObstacleRect = { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
    return existingRects.some((ex) =>
      rectsOverlap(box, { x: ex.x, y: ex.y, w: ex.width, h: ex.height }, 12),
    );
  };

  for (const dir of dirs) {
    for (const frac of fracs) {
      const cand = buildDoorRectOnWall(dir, frac, layout.width, layout.height, wall);
      const rect = { x: cand.x, y: cand.y, width: cand.width, height: cand.height };
      const doorBox: ObstacleRect = { x: cand.x, y: cand.y, w: cand.width, h: cand.height };
      if (overlapsExisting(rect)) continue;
      if (layout.wallBlocks.some((wb) => rectsOverlap(doorBox, wb, 8))) continue;
      if (pointInsideObstacles(cand.approachPt.x, cand.approachPt.y, 18, solids)) continue;

      const pc = Math.max(0, Math.min(bfs.cols - 1, Math.floor((cand.approachPt.x - bfs.originX) / bfs.cell)));
      const pr = Math.max(0, Math.min(bfs.rows - 1, Math.floor((cand.approachPt.y - bfs.originY) / bfs.cell)));
      if (bfs.visited[pr * bfs.cols + pc]) {
        return { dir, rect };
      }
    }
  }

  const fallbackCand = buildDoorRectOnWall(preferredDir, 0.28, layout.width, layout.height, wall);
  return {
    dir: preferredDir,
    rect: { x: fallbackCand.x, y: fallbackCand.y, width: fallbackCand.width, height: fallbackCand.height },
  };
}

/**
 * Places 1 to 3 physical route doors on distinct perimeter walls, validated by BFS against cutouts.
 * When `biomeForks` is passed (post-Boss #2 / #4), places 2 dual Biome Portals with distinct bosses & factions.
 */
export function placeRouteDoorsForRoom(
  layout: RoomLayout,
  nextNodes: readonly ActRouteNode[],
  biomeForks?: readonly [BiomeForkChoice, BiomeForkChoice] | null,
): PhysicalRouteDoor[] {
  const bfs = buildBfsReachableSet(layout);
  const preferredOrder: ExitDirection[] = [
    layout.exitGate.direction,
    ...((['north', 'east', 'west', 'south'] as const).filter(
      (d) => d !== layout.entryDirection && d !== layout.exitGate.direction,
    )),
  ];

  // Validate usable distinct walls first
  const validWalls: Array<{ dir: ExitDirection; rect: { x: number; y: number; width: number; height: number } }> = [];
  for (const dir of preferredOrder) {
    if (dir === layout.entryDirection) continue;
    const rect = findValidatedWallDoorRect(layout, dir, bfs);
    if (rect) validWalls.push({ dir, rect });
  }
  if (validWalls.length === 0) {
    validWalls.push({
      dir: layout.exitGate.direction,
      rect: { x: layout.exitGate.x, y: layout.exitGate.y, width: layout.exitGate.width, height: layout.exitGate.height },
    });
  }

  // Dual Biome Portals after Boss #2 and Boss #4
  if (biomeForks && biomeForks.length === 2) {
    const portals: PhysicalRouteDoor[] = [];
    for (let i = 0; i < 2; i++) {
      const fork = biomeForks[i];
      const slot =
        validWalls[i] ?? findValidatedFallbackDoorRect(layout, validWalls[0].dir, bfs, portals);
      const factionName = RPG_FACTION_META[fork.factionAffinity].shortName;
      portals.push({
        id: `portal-${fork.biomeId}`,
        targetNodeId: `biome:${fork.biomeIndex}`,
        direction: slot.dir,
        x: slot.rect.x,
        y: slot.rect.y,
        width: slot.rect.width,
        height: slot.rect.height,
        rewardKind: 'boss',
        nodeKind: 'start',
        riskSkulls: fork.riskSkulls,
        label: fork.biomeName,
        sublabel: `Jefe: ${fork.boss.name} · ${factionName}`,
        glyph: '❖',
        accentColor: fork.accentColor,
        biomeForkIndex: fork.biomeIndex,
        biomeForkName: fork.biomeName,
        factionAffinity: fork.factionAffinity,
      });
    }
    return portals;
  }

  const doors: PhysicalRouteDoor[] = [];
  const count = Math.min(3, Math.max(1, nextNodes.length));
  for (let i = 0; i < count; i++) {
    const node = nextNodes[i];
    const rmeta = DOOR_REWARD_META[node.rewardKind];
    const slot =
      validWalls[i] ?? findValidatedFallbackDoorRect(layout, validWalls[0].dir, bfs, doors);
    const skullsStr = node.riskSkulls > 0 ? '☠'.repeat(node.riskSkulls) : 'SEGURA';
    doors.push({
      id: `door-${node.id}`,
      targetNodeId: node.id,
      direction: slot.dir,
      x: slot.rect.x,
      y: slot.rect.y,
      width: slot.rect.width,
      height: slot.rect.height,
      rewardKind: node.rewardKind,
      nodeKind: node.kind,
      riskSkulls: node.riskSkulls,
      label: node.label,
      sublabel: `${rmeta.label} · ${skullsStr}`,
      glyph: rmeta.glyph,
      accentColor: rmeta.accentColor,
      factionAffinity: node.factionAffinity,
    });
  }
  return doors;
}

/** Finds the closest unlocked physical route door within tooltip proximity (~135px). */
export function findNearRouteDoor(
  player: PlayerEntity,
  doors: readonly PhysicalRouteDoor[],
  maxDist = 135,
): PhysicalRouteDoor | null {
  let best: PhysicalRouteDoor | null = null;
  let bestDist = maxDist;
  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    const cx = d.x + d.width * 0.5;
    const cy = d.y + d.height * 0.5;
    const dist = Math.hypot(player.x - cx, player.y - cy);
    if (dist <= bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

/** Checks if any living squad member stepped into any unlocked physical route door threshold. */
export function findSteppedRouteDoor(
  players: readonly PlayerEntity[],
  doors: readonly PhysicalRouteDoor[],
  roomWidth: number,
  roomHeight: number,
  wall: number,
): { door: PhysicalRouteDoor; slot: number } | null {
  for (let di = 0; di < doors.length; di++) {
    const gate = doors[di];
    for (let pi = 0; pi < players.length; pi++) {
      const p = players[pi];
      if (p.hp <= 0) continue;
      let entered = false;
      if (gate.direction === 'north') {
        entered = p.x > gate.x + 8 && p.x < gate.x + gate.width - 8 && p.y < wall + p.radius + 8;
      } else if (gate.direction === 'south') {
        entered = p.x > gate.x + 8 && p.x < gate.x + gate.width - 8 && p.y > roomHeight - wall - p.radius - 8;
      } else if (gate.direction === 'east') {
        entered = p.y > gate.y + 8 && p.y < gate.y + gate.height - 8 && p.x > roomWidth - wall - p.radius - 8;
      } else {
        entered = p.y > gate.y + 8 && p.y < gate.y + gate.height - 8 && p.x < wall + p.radius + 8;
      }
      if (entered) {
        return { door: gate, slot: p.slot };
      }
    }
  }
  return null;
}

// =============================================================================
// CO-OP 8-SECOND DOOR VOTING (MAJORITY WINS, HOST BREAKS TIES, INSTANT UNANIMOUS)
// =============================================================================

export function createDoorVoteState(doorIds: readonly string[], hostSlot = 0): DoorVoteState {
  return {
    active: true,
    timeLeftSec: DOOR_VOTE_DURATION_SEC,
    votesBySlot: {},
    hostSlot,
    options: [...doorIds],
    resolvedDoorId: null,
  };
}

/** Resolves a co-op door vote deterministically: majority wins, tie is broken by host's vote. */
export function resolveDoorVote(state: DoorVoteState): string {
  if (state.options.length === 0) return '';
  const counts = new Map<string, number>();
  for (const opt of state.options) counts.set(opt, 0);
  for (const doorId of Object.values(state.votesBySlot)) {
    if (counts.has(doorId)) {
      counts.set(doorId, (counts.get(doorId) ?? 0) + 1);
    }
  }
  let maxVotes = -1;
  let leaders: string[] = [];
  for (const opt of state.options) {
    const c = counts.get(opt) ?? 0;
    if (c > maxVotes) {
      maxVotes = c;
      leaders = [opt];
    } else if (c === maxVotes) {
      leaders.push(opt);
    }
  }
  if (leaders.length === 1) return leaders[0];
  const hostVote = state.votesBySlot[state.hostSlot];
  if (hostVote && leaders.includes(hostVote)) {
    return hostVote;
  }
  return leaders[0] ?? state.options[0];
}

/** Records a player's vote for a door; closes immediately if all living players agree on the same door. */
export function castDoorVote(
  state: DoorVoteState,
  slot: number,
  doorId: string,
  livingSlots: readonly number[],
): { resolvedDoorId: string | null } {
  if (!state.active || !state.options.includes(doorId)) {
    return { resolvedDoorId: null };
  }
  state.votesBySlot[slot] = doorId;

  if (livingSlots.length > 0) {
    const unanimous = livingSlots.every((s) => state.votesBySlot[s] === doorId);
    if (unanimous) {
      state.active = false;
      state.timeLeftSec = 0;
      state.resolvedDoorId = doorId;
      return { resolvedDoorId: doorId };
    }
  }
  return { resolvedDoorId: null };
}

/** Advances the 8-second co-op vote timer; resolves automatically at 0. */
export function tickDoorVote(state: DoorVoteState, dt: number): { resolvedDoorId: string | null } {
  if (!state.active) return { resolvedDoorId: null };
  state.timeLeftSec = Math.max(0, state.timeLeftSec - dt);
  if (state.timeLeftSec <= 0) {
    state.active = false;
    const resolved = resolveDoorVote(state);
    state.resolvedDoorId = resolved;
    return { resolvedDoorId: resolved };
  }
  return { resolvedDoorId: null };
}
