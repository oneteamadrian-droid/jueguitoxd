import { ARENA_CONFIG, BIOME_PALETTES } from './config';
import type { BiomeId, HazardKind, ObstacleRect, RoomLayout, RoomShape, Vec2 } from './types';
import { SeededRng } from '../engine/SeededRng';

const GRID_CELL = ARENA_CONFIG.tileSize;

/**
 * Generates structural wall cutouts (`wallBlocks`) so arenas take distinct
 * non-square architectural shapes instead of uniform boxes.
 */
function buildRoomShapeWallBlocks(shape: RoomShape, width: number, height: number, wall: number): ObstacleRect[] {
  const innerW = width - wall * 2;
  const innerH = height - wall * 2;

  if (shape === 'cross') {
    // 4 deep corner cutouts creating a crisp plus/cross battle chamber
    const cw = Math.round(innerW * 0.22);
    const ch = Math.round(innerH * 0.24);
    return [
      { x: wall, y: wall, w: cw, h: ch },
      { x: width - wall - cw, y: wall, w: cw, h: ch },
      { x: wall, y: height - wall - ch, w: cw, h: ch },
      { x: width - wall - cw, y: height - wall - ch, w: cw, h: ch },
    ];
  }

  if (shape === 'octagonal') {
    // Stepped double-corner chamfers creating an octagonal arena feel
    const cw1 = 152;
    const ch1 = 108;
    const cw2 = 88;
    const ch2 = 166;
    return [
      { x: wall, y: wall, w: cw1, h: ch1 },
      { x: wall, y: wall, w: cw2, h: ch2 },
      { x: width - wall - cw1, y: wall, w: cw1, h: ch1 },
      { x: width - wall - cw2, y: wall, w: cw2, h: ch2 },
      { x: wall, y: height - wall - ch1, w: cw1, h: ch1 },
      { x: wall, y: height - wall - ch2, w: cw2, h: ch2 },
      { x: width - wall - cw1, y: height - wall - ch1, w: cw1, h: ch1 },
      { x: width - wall - cw2, y: height - wall - ch2, w: cw2, h: ch2 },
    ];
  }

  if (shape === 'hourglass') {
    // Pinched mid-side bulkheads creating two linked combat basins
    const pinchW = 210;
    const pinchH = 210;
    const midY = Math.round(height * 0.5 - pinchH * 0.5);
    return [
      { x: wall, y: midY, w: pinchW, h: pinchH },
      { x: width - wall - pinchW, y: midY, w: pinchW, h: pinchH },
    ];
  }

  if (shape === 'l_wing') {
    // Asymmetric stepped gallery with opposite corner bulkheads
    return [
      { x: wall, y: wall, w: 300, h: 210 },
      { x: width - wall - 250, y: height - wall - 220, w: 250, h: 220 },
    ];
  }

  // 'cathedral': Grand Boss / Stage-climax arena with wide recessed corner alcoves
  const bw = 160;
  const bh = 120;
  return [
    { x: wall, y: wall, w: bw, h: bh },
    { x: width - wall - bw, y: wall, w: bw, h: bh },
    { x: wall, y: height - wall - bh, w: bw, h: bh },
    { x: width - wall - bw, y: height - wall - bh, w: bw, h: bh },
  ];
}

/**
 * Validates that every walkable tile in the arena—especially between the player spawn,
 * the north exit gate, and all enemy spawns—is connected via open corridors.
 */
export function validateRoomConnectivity(layout: RoomLayout): boolean {
  const cols = Math.floor((layout.width - ARENA_CONFIG.wallThickness * 2) / GRID_CELL);
  const rows = Math.floor((layout.height - ARENA_CONFIG.wallThickness * 2) / GRID_CELL);
  const originX = ARENA_CONFIG.wallThickness;
  const originY = ARENA_CONFIG.wallThickness;

  const blocked = new Uint8Array(cols * rows);
  const idx = (c: number, r: number) => r * cols + c;
  const allSolids = [...layout.wallBlocks, ...layout.obstacles];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellX = originX + c * GRID_CELL;
      const cellY = originY + r * GRID_CELL;
      const pad = 6;
      for (const obs of allSolids) {
        if (
          cellX + GRID_CELL - pad > obs.x &&
          cellX + pad < obs.x + obs.w &&
          cellY + GRID_CELL - pad > obs.y &&
          cellY + pad < obs.y + obs.h
        ) {
          blocked[idx(c, r)] = 1;
          break;
        }
      }
    }
  }

  const toCell = (pt: Vec2): [number, number] => [
    Math.max(0, Math.min(cols - 1, Math.floor((pt.x - originX) / GRID_CELL))),
    Math.max(0, Math.min(rows - 1, Math.floor((pt.y - originY) / GRID_CELL))),
  ];

  const [startC, startR] = toCell(layout.playerSpawn);
  if (blocked[idx(startC, startR)] === 1) return false;

  const visited = new Uint8Array(cols * rows);
  const queueC: number[] = [startC];
  const queueR: number[] = [startR];
  visited[idx(startC, startR)] = 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let head = 0;
  while (head < queueC.length) {
    const c = queueC[head];
    const r = queueR[head];
    head += 1;

    for (const [dc, dr] of dirs) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nextIndex = idx(nc, nr);
      if (visited[nextIndex] || blocked[nextIndex]) continue;
      visited[nextIndex] = 1;
      queueC.push(nc);
      queueR.push(nr);
    }
  }

  const exitPoint: Vec2 = {
    x: layout.exitGate.x + layout.exitGate.width * 0.5,
    y: ARENA_CONFIG.wallThickness + GRID_CELL * 0.6,
  };
  const [exitC, exitR] = toCell(exitPoint);
  if (!visited[idx(exitC, exitR)]) return false;

  for (const spawn of layout.enemySpawns) {
    const [sc, sr] = toCell(spawn);
    if (!visited[idx(sc, sr)]) return false;
  }

  return true;
}

function rectsOverlap(a: ObstacleRect, b: ObstacleRect, margin = 0): boolean {
  return (
    a.x - margin < b.x + b.w &&
    a.x + a.w + margin > b.x &&
    a.y - margin < b.y + b.h &&
    a.y + a.h + margin > b.y
  );
}

function pointInsideObstacles(x: number, y: number, radius: number, obstacles: readonly ObstacleRect[]): boolean {
  for (const obs of obstacles) {
    const closestX = Math.max(obs.x, Math.min(x, obs.x + obs.w));
    const closestY = Math.max(obs.y, Math.min(y, obs.y + obs.h));
    const dx = x - closestX;
    const dy = y - closestY;
    if (dx * dx + dy * dy < radius * radius) return true;
  }
  return false;
}

function pickBiomeHazardKind(biomeId: BiomeId, rng: SeededRng): HazardKind {
  if (biomeId === 'lava') {
    return rng.pick(['explosive', 'explosive', 'explosive', 'poison', 'cryo']);
  }
  if (biomeId === 'ice') {
    return rng.pick(['cryo', 'cryo', 'cryo', 'explosive', 'poison']);
  }
  if (biomeId === 'toxic') {
    return rng.pick(['poison', 'poison', 'poison', 'explosive', 'cryo']);
  }
  return rng.pick(['explosive', 'cryo', 'poison']);
}

/**
 * Deterministic seeded procedural room generator organized into 5-room thematic stages:
 * - Rooms 1-4: Varied non-square shapes (octagonal, cross, hourglass, l_wing) + elemental hazards
 * - Every 3rd room: Elite buffed encounter
 * - Room 5 of each stage: Grand Cathedral Boss Arena, then biome shifts to next stage theme.
 */
export function generateRoomLayout(runSeed: string, roomNumber: number): RoomLayout {
  const width = ARENA_CONFIG.roomWidth;
  const height = ARENA_CONFIG.roomHeight;
  const wall = ARENA_CONFIG.wallThickness;
  const roomsPerStage = ARENA_CONFIG.roomsPerStage;

  const floorNumber = Math.floor((roomNumber - 1) / roomsPerStage) + 1;
  const roomInStage = ((roomNumber - 1) % roomsPerStage) + 1;
  const isBossRoom = roomInStage === roomsPerStage;
  const isEliteRoom = !isBossRoom && roomNumber % 3 === 0;

  const biomeIndex = (floorNumber - 1) % BIOME_PALETTES.length;
  const biomeId = BIOME_PALETTES[biomeIndex].id;

  const playerSpawn: Vec2 = {
    x: width * 0.5,
    y: height - wall - 108,
  };

  const exitGate = {
    x: width * 0.5 - 64,
    y: 0,
    width: 128,
    height: wall + 6,
    unlocked: false,
  };

  const baseRng = new SeededRng(`${runSeed}:room:${roomNumber}`);
  const nonBossShapes: RoomShape[] = ['octagonal', 'cross', 'hourglass', 'l_wing'];
  const shape: RoomShape = isBossRoom ? 'cathedral' : nonBossShapes[(roomNumber + baseRng.int(0, 3)) % nonBossShapes.length];
  const wallBlocks = buildRoomShapeWallBlocks(shape, width, height, wall);

  // Boss Arena uses a curated open cathedral layout with 4 symmetrical cover pillars and 4 elemental hazards
  if (isBossRoom) {
    const bossObstacles: ObstacleRect[] = [
      { x: 310, y: 245, w: 84, h: 68 },
      { x: width - 394, y: 245, w: 84, h: 68 },
      { x: 310, y: height - 315, w: 84, h: 68 },
      { x: width - 394, y: height - 315, w: 84, h: 68 },
    ];

    const hazardKinds: HazardKind[] = [
      pickBiomeHazardKind(biomeId, baseRng),
      pickBiomeHazardKind(biomeId, baseRng),
      'cryo',
      'explosive',
    ];
    const bossHazards = [
      { kind: hazardKinds[0], x: 240, y: height * 0.5 },
      { kind: hazardKinds[1], x: width - 240, y: height * 0.5 },
      { kind: hazardKinds[2], x: width * 0.5 - 190, y: 200 },
      { kind: hazardKinds[3], x: width * 0.5 + 190, y: 200 },
    ];

    return {
      roomNumber,
      floorNumber,
      roomInStage,
      isBossRoom,
      isEliteRoom,
      biomeIndex,
      biomeId,
      shape,
      width,
      height,
      playerSpawn,
      wallBlocks,
      obstacles: bossObstacles,
      hazardSpawns: bossHazards,
      enemySpawns: [
        { x: width * 0.5, y: 240 },
        { x: 340, y: 160 },
        { x: width - 340, y: 160 },
      ],
      exitGate,
    };
  }

  // Try up to 8 deterministic candidates; fallback to clean symmetric pillar layout if needed.
  for (let attempt = 0; attempt < 8; attempt++) {
    const rng = baseRng.fork(attempt);
    const obstacles: ObstacleRect[] = [];
    const mirrored = shape !== 'l_wing' && rng.chance(0.65);
    const pairCount = rng.int(2, Math.min(4, 2 + Math.floor(roomNumber / 3)));

    const spawnZone: ObstacleRect = {
      x: playerSpawn.x - 165,
      y: playerSpawn.y - 140,
      w: 330,
      h: 250,
    };
    const exitZone: ObstacleRect = {
      x: width * 0.5 - 150,
      y: wall,
      w: 300,
      h: 170,
    };

    for (let i = 0; i < pairCount * 4 && obstacles.length < (mirrored ? pairCount * 2 : pairCount + 2); i++) {
      const w = rng.pick([68, 92, 114]);
      const h = rng.pick([54, 74, 96]);
      const minX = wall + 92;
      const maxX = mirrored ? width * 0.5 - w - 58 : width - wall - w - 92;
      const minY = wall + 120;
      const maxY = height - wall - h - 160;
      if (maxX <= minX || maxY <= minY) continue;

      const x = Math.round(rng.range(minX, maxX));
      const y = Math.round(rng.range(minY, maxY));
      const rect: ObstacleRect = { x, y, w, h };

      if (rectsOverlap(rect, spawnZone, 24) || rectsOverlap(rect, exitZone, 24)) continue;
      if (wallBlocks.some((wb) => rectsOverlap(rect, wb, 58))) continue;
      if (obstacles.some((o) => rectsOverlap(rect, o, 76))) continue;

      obstacles.push(rect);

      if (mirrored) {
        const mirrorRect: ObstacleRect = {
          x: width - x - w,
          y,
          w,
          h,
        };
        if (
          !rectsOverlap(mirrorRect, spawnZone, 24) &&
          !rectsOverlap(mirrorRect, exitZone, 24) &&
          !wallBlocks.some((wb) => rectsOverlap(mirrorRect, wb, 58)) &&
          !obstacles.some((o) => rectsOverlap(mirrorRect, o, 68))
        ) {
          obstacles.push(mirrorRect);
        }
      }
    }

    const allSolids = [...wallBlocks, ...obstacles];

    // Generate interactive elemental hazards (Explosive, Cryo, Poison)
    const desiredHazards = rng.int(3, 5);
    const hazardSpawns: Array<{ kind: HazardKind; x: number; y: number }> = [];
    for (let tries = 0; tries < 70 && hazardSpawns.length < desiredHazards; tries++) {
      const hx = Math.round(rng.range(wall + 90, width - wall - 90));
      const hy = Math.round(rng.range(wall + 100, height - wall - 140));
      if (Math.hypot(hx - playerSpawn.x, hy - playerSpawn.y) < 175) continue;
      if (pointInsideObstacles(hx, hy, 42, allSolids)) continue;
      if (hazardSpawns.some((h) => Math.hypot(h.x - hx, h.y - hy) < 130)) continue;
      const kind =
        hazardSpawns.length === 0
          ? 'explosive'
          : hazardSpawns.length === 1
            ? 'cryo'
            : hazardSpawns.length === 2
              ? 'poison'
              : pickBiomeHazardKind(biomeId, rng);
      hazardSpawns.push({ kind, x: hx, y: hy });
    }

    // Generate enemy spawn points outside player safety radius, wall blocks, obstacles, and hazards.
    const desiredSpawns = Math.min(11, 3 + Math.floor(roomNumber * 1.1));
    const enemySpawns: Vec2[] = [];
    for (let tries = 0; tries < 110 && enemySpawns.length < desiredSpawns; tries++) {
      const sx = rng.range(wall + 75, width - wall - 75);
      const sy = rng.range(wall + 75, height - wall - 175);
      const distToPlayer = Math.hypot(sx - playerSpawn.x, sy - playerSpawn.y);
      if (distToPlayer < ARENA_CONFIG.safeSpawnRadius) continue;
      if (pointInsideObstacles(sx, sy, 48, allSolids)) continue;
      if (hazardSpawns.some((h) => Math.hypot(h.x - sx, h.y - sy) < 62)) continue;
      if (enemySpawns.some((e) => Math.hypot(e.x - sx, e.y - sy) < 88)) continue;
      enemySpawns.push({ x: sx, y: sy });
    }

    const candidate: RoomLayout = {
      roomNumber,
      floorNumber,
      roomInStage,
      isBossRoom,
      isEliteRoom,
      biomeIndex,
      biomeId,
      shape,
      width,
      height,
      playerSpawn,
      wallBlocks,
      obstacles,
      hazardSpawns,
      enemySpawns,
      exitGate,
    };

    if (enemySpawns.length >= Math.min(3, desiredSpawns) && validateRoomConnectivity(candidate)) {
      return candidate;
    }
  }

  // Deterministic guaranteed-valid fallback arena with octagonal cutouts.
  const fallbackWalls = buildRoomShapeWallBlocks('octagonal', width, height, wall);
  const fallbackObstacles: ObstacleRect[] = [
    { x: 310, y: 260, w: 92, h: 68 },
    { x: width - 402, y: 260, w: 92, h: 68 },
    { x: width * 0.5 - 50, y: 400, w: 100, h: 60 },
  ];

  return {
    roomNumber,
    floorNumber,
    roomInStage,
    isBossRoom,
    isEliteRoom,
    biomeIndex,
    biomeId,
    shape: 'octagonal',
    width,
    height,
    playerSpawn,
    wallBlocks: fallbackWalls,
    obstacles: fallbackObstacles,
    hazardSpawns: [
      { kind: 'explosive', x: width * 0.5 - 180, y: 430 },
      { kind: 'cryo', x: width * 0.5 + 180, y: 430 },
      { kind: 'poison', x: width * 0.5, y: 240 },
    ],
    enemySpawns: [
      { x: 340, y: 150 },
      { x: width * 0.5, y: 150 },
      { x: width - 340, y: 150 },
      { x: 260, y: 430 },
      { x: width - 260, y: 430 },
    ],
    exitGate,
  };
}
