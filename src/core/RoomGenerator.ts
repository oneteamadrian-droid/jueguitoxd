import { ARENA_CONFIG, BIOME_PALETTES } from './config';
import type {
  BiomeId,
  BiomeTrapKind,
  BonusAltar,
  ChallengeObelisk,
  ExitDirection,
  ExitGate,
  FloorDetail,
  GashaponMachine,
  HazardKind,
  ObstacleRect,
  ResolvedAesthetic,
  RoomLayout,
  RoomNpcEntity,
  RoomNpcKind,
  RoomShape,
  Vec2,
  WeaponDropEntity,
  WeaponId,
} from './types';
import { SeededRng } from '../engine/SeededRng';

const SHAPE_AESTHETIC_BIAS: Record<RoomShape, ResolvedAesthetic> = {
  octagonal: 'brutalism',
  cross: 'steampunk',
  hourglass: 'futurism',
  l_wing: 'nanopunk',
  cathedral: 'gothic',
};

/**
 * Dynamic aesthetic driven strictly by the Biome + Procedural Map Generation (room shape + seed).
 */
export function pickDynamicMapAesthetic(
  biomeIndex: number,
  shape: RoomShape,
  isBossRoom: boolean,
  isBonusRoom: boolean,
  rng: SeededRng,
): ResolvedAesthetic {
  const palette = BIOME_PALETTES[biomeIndex % BIOME_PALETTES.length];
  if (isBossRoom) {
    return palette.defaultAesthetic;
  }
  if (isBonusRoom) {
    return rng.chance(0.5) ? palette.secondaryAesthetic : 'gothic';
  }
  const roll = rng.next();
  if (roll < 0.5) return palette.defaultAesthetic;
  if (roll < 0.82) return palette.secondaryAesthetic;
  return SHAPE_AESTHETIC_BIAS[shape];
}

const GRID_CELL = ARENA_CONFIG.tileSize;
const ALL_DROP_WEAPONS: readonly WeaponId[] = ['shotgun', 'sniper', 'plasma', 'rocket', 'flick'];

export interface RoomProgressInfo {
  stageNumber: number;
  roomInStage: number;
  roomsInCurrentStage: number;
  isBossRoom: boolean;
  isLastRoomOfStage: boolean;
  isEliteRoom: boolean;
}

export function describeRoomProgress(roomNumber: number): RoomProgressInfo {
  const safeRoom = Math.max(1, Math.floor(roomNumber));
  const roomsPerNormal = ARENA_CONFIG.roomsPerStage; // 4
  const roomsPerBossStage = roomsPerNormal + 1; // 5
  const cycleLen = roomsPerNormal * 2 + roomsPerBossStage; // 13 rooms per 3 stages

  const cycleIdx = Math.floor((safeRoom - 1) / cycleLen);
  const inCycle = (safeRoom - 1) % cycleLen;

  let stageOffset = 0;
  let roomInStage = 1;
  let roomsInCurrentStage: number = roomsPerNormal;

  if (inCycle < roomsPerNormal) {
    stageOffset = 0;
    roomInStage = inCycle + 1;
    roomsInCurrentStage = roomsPerNormal;
  } else if (inCycle < roomsPerNormal * 2) {
    stageOffset = 1;
    roomInStage = inCycle - roomsPerNormal + 1;
    roomsInCurrentStage = roomsPerNormal;
  } else {
    stageOffset = 2;
    roomInStage = inCycle - roomsPerNormal * 2 + 1;
    roomsInCurrentStage = roomsPerBossStage;
  }

  const stageNumber = cycleIdx * ARENA_CONFIG.stagesPerBoss + stageOffset + 1;
  const isBossRoom = roomsInCurrentStage === roomsPerBossStage && roomInStage === roomsPerBossStage;
  const isLastRoomOfStage = roomInStage === roomsInCurrentStage;
  const isEliteRoom = !isBossRoom && safeRoom % 3 === 0;

  return {
    stageNumber,
    roomInStage,
    roomsInCurrentStage,
    isBossRoom,
    isLastRoomOfStage,
    isEliteRoom,
  };
}

/**
 * Bonus Sanctuaries only appear SOMETIMES (~55% chance per completed stage),
 * deterministic for a given run seed + completed stage number.
 */
export function shouldSpawnBonusSanctuary(runSeed: string, completedStage: number): boolean {
  const rng = new SeededRng(`${runSeed}:sanctuary_roll:${completedStage}`);
  return rng.chance(0.55);
}

export function oppositeDirection(dir: ExitDirection): ExitDirection {
  if (dir === 'north') return 'south';
  if (dir === 'south') return 'north';
  if (dir === 'east') return 'west';
  return 'east';
}

function buildExitGate(direction: ExitDirection, width: number, height: number, wall: number): ExitGate {
  const doorSpan = 132;
  if (direction === 'north') {
    return { x: width * 0.5 - doorSpan * 0.5, y: 0, width: doorSpan, height: wall + 6, direction, unlocked: false };
  }
  if (direction === 'south') {
    return {
      x: width * 0.5 - doorSpan * 0.5,
      y: height - wall - 6,
      width: doorSpan,
      height: wall + 6,
      direction,
      unlocked: false,
    };
  }
  if (direction === 'east') {
    return {
      x: width - wall - 6,
      y: height * 0.5 - doorSpan * 0.5,
      width: wall + 6,
      height: doorSpan,
      direction,
      unlocked: false,
    };
  }
  return { x: 0, y: height * 0.5 - doorSpan * 0.5, width: wall + 6, height: doorSpan, direction, unlocked: false };
}

function buildSpawnForEntry(entry: ExitDirection, width: number, height: number, wall: number): Vec2 {
  if (entry === 'north') return { x: width * 0.5, y: wall + 105 };
  if (entry === 'south') return { x: width * 0.5, y: height - wall - 105 };
  if (entry === 'east') return { x: width - wall - 115, y: height * 0.5 };
  return { x: wall + 115, y: height * 0.5 };
}

function buildDoorExclusionZone(dir: ExitDirection, width: number, height: number, wall: number): ObstacleRect {
  if (dir === 'north') return { x: width * 0.5 - 155, y: wall, w: 310, h: 170 };
  if (dir === 'south') return { x: width * 0.5 - 155, y: height - wall - 170, w: 310, h: 170 };
  if (dir === 'east') return { x: width - wall - 190, y: height * 0.5 - 155, w: 190, h: 310 };
  return { x: wall, y: height * 0.5 - 155, w: 190, h: 310 };
}

function buildRoomShapeWallBlocks(
  shape: RoomShape,
  width: number,
  height: number,
  wall: number,
  blockedZones: readonly ObstacleRect[],
): ObstacleRect[] {
  const innerW = width - wall * 2;
  const innerH = height - wall * 2;
  let candidates: ObstacleRect[] = [];

  if (shape === 'cross') {
    const cw = Math.round(innerW * 0.21);
    const ch = Math.round(innerH * 0.22);
    candidates = [
      { x: wall, y: wall, w: cw, h: ch },
      { x: width - wall - cw, y: wall, w: cw, h: ch },
      { x: wall, y: height - wall - ch, w: cw, h: ch },
      { x: width - wall - cw, y: height - wall - ch, w: cw, h: ch },
    ];
  } else if (shape === 'octagonal') {
    const cw1 = 148;
    const ch1 = 104;
    const cw2 = 84;
    const ch2 = 160;
    candidates = [
      { x: wall, y: wall, w: cw1, h: ch1 },
      { x: wall, y: wall, w: cw2, h: ch2 },
      { x: width - wall - cw1, y: wall, w: cw1, h: ch1 },
      { x: width - wall - cw2, y: wall, w: cw2, h: ch2 },
      { x: wall, y: height - wall - ch1, w: cw1, h: ch1 },
      { x: wall, y: height - wall - ch2, w: cw2, h: ch2 },
      { x: width - wall - cw1, y: height - wall - ch1, w: cw1, h: ch1 },
      { x: width - wall - cw2, y: height - wall - ch2, w: cw2, h: ch2 },
    ];
  } else if (shape === 'hourglass') {
    const pinchW = 190;
    const pinchH = 190;
    const midY = Math.round(height * 0.5 - pinchH * 0.5);
    candidates = [
      { x: wall, y: midY, w: pinchW, h: pinchH },
      { x: width - wall - pinchW, y: midY, w: pinchW, h: pinchH },
    ];
  } else if (shape === 'l_wing') {
    candidates = [
      { x: wall, y: wall, w: 280, h: 195 },
      { x: width - wall - 250, y: height - wall - 200, w: 250, h: 200 },
    ];
  } else {
    const bw = 152;
    const bh = 114;
    candidates = [
      { x: wall, y: wall, w: bw, h: bh },
      { x: width - wall - bw, y: wall, w: bw, h: bh },
      { x: wall, y: height - wall - bh, w: bw, h: bh },
      { x: width - wall - bw, y: height - wall - bh, w: bw, h: bh },
    ];
  }

  return candidates.filter((wb) => !blockedZones.some((z) => rectsOverlap(wb, z, 18)));
}

function generateFloorDetails(rng: SeededRng, width: number, height: number, wall: number): FloorDetail[] {
  const details: FloorDetail[] = [];
  const count = 26;
  for (let i = 0; i < count; i++) {
    details.push({
      x: Math.round(rng.range(wall + 40, width - wall - 40)),
      y: Math.round(rng.range(wall + 40, height - wall - 40)),
      size: rng.range(10, 26),
      variant: rng.pick(['stone', 'stone', 'crack', 'speck']),
      rotation: rng.range(0, Math.PI * 2),
    });
  }
  return details;
}

function biomeTrapKindFor(biomeId: BiomeId): BiomeTrapKind {
  if (biomeId === 'lava') return 'lava_vent';
  if (biomeId === 'ice') return 'ice_patch';
  if (biomeId === 'toxic') return 'acid_pool';
  if (biomeId === 'void') return 'void_rift';
  return 'spikes';
}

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

  const gate = layout.exitGate;
  const exitPoint: Vec2 =
    gate.direction === 'north'
      ? { x: gate.x + gate.width * 0.5, y: originY + GRID_CELL * 0.6 }
      : gate.direction === 'south'
        ? { x: gate.x + gate.width * 0.5, y: layout.height - originY - GRID_CELL * 0.6 }
        : gate.direction === 'east'
          ? { x: layout.width - originX - GRID_CELL * 0.6, y: gate.y + gate.height * 0.5 }
          : { x: originX + GRID_CELL * 0.6, y: gate.y + gate.height * 0.5 };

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
    return rng.pick(['explosive', 'explosive', 'crate', 'poison', 'cryo']);
  }
  if (biomeId === 'ice') {
    return rng.pick(['cryo', 'cryo', 'crate', 'explosive', 'poison']);
  }
  if (biomeId === 'toxic') {
    return rng.pick(['poison', 'poison', 'crate', 'explosive', 'cryo']);
  }
  return rng.pick(['explosive', 'crate', 'cryo', 'poison']);
}

function findClearPoint(
  rng: SeededRng,
  width: number,
  height: number,
  wall: number,
  playerSpawn: Vec2,
  allSolids: readonly ObstacleRect[],
  avoidPoints: readonly Vec2[],
  minDistFromSpawn = 160,
  minDistFromOthers = 96,
): Vec2 | null {
  for (let tries = 0; tries < 60; tries++) {
    const x = Math.round(rng.range(wall + 115, width - wall - 115));
    const y = Math.round(rng.range(wall + 115, height - wall - 115));
    if (Math.hypot(x - playerSpawn.x, y - playerSpawn.y) < minDistFromSpawn) continue;
    if (pointInsideObstacles(x, y, 48, allSolids)) continue;
    if (avoidPoints.some((pt) => Math.hypot(pt.x - x, pt.y - y) < minDistFromOthers)) continue;
    return { x, y };
  }
  return null;
}

/**
 * Generates the High-Stakes Sanctuary room between stages.
 * Varied composition: sometimes spawns ONLY 2 of the 3 stations (~65%),
 * and sometimes spawns all 3 (~35%), symmetrically arranged.
 */
export function generateBonusRoomLayout(
  runSeed: string,
  completedRoomNumber: number,
  nextStageNumber: number,
  entryDirection: ExitDirection = 'south',
): RoomLayout {
  const width = ARENA_CONFIG.roomWidth;
  const height = ARENA_CONFIG.roomHeight;
  const wall = ARENA_CONFIG.wallThickness;
  const rng = new SeededRng(`${runSeed}:bonus:${nextStageNumber}`);

  const biomeIndex = (nextStageNumber - 1) % BIOME_PALETTES.length;
  const biomeId = BIOME_PALETTES[biomeIndex].id;

  const exitOptions: ExitDirection[] = (['north', 'east', 'west', 'south'] as ExitDirection[]).filter(
    (d) => d !== entryDirection,
  );
  const exitDirection = rng.pick(exitOptions);
  const playerSpawn = buildSpawnForEntry(entryDirection, width, height, wall);
  const exitGate = buildExitGate(exitDirection, width, height, wall);
  exitGate.unlocked = true;

  const doorZones = [
    buildDoorExclusionZone(entryDirection, width, height, wall),
    buildDoorExclusionZone(exitDirection, width, height, wall),
  ];
  const wallBlocks = buildRoomShapeWallBlocks('octagonal', width, height, wall, doorZones);

  // Choose 2 stations (~65% of the time) OR all 3 stations (~35% of the time)
  const stationPool: Array<'gashapon' | 'altar' | 'obelisk'> = ['gashapon', 'altar', 'obelisk'];
  rng.shuffle(stationPool);
  const stationCount = rng.chance(0.65) ? 2 : 3;
  const chosen = stationPool.slice(0, stationCount);
  const xSlots =
    stationCount === 2
      ? [width * 0.5 - 155, width * 0.5 + 155]
      : [width * 0.5 - 220, width * 0.5, width * 0.5 + 220];

  let gashapon: GashaponMachine | null = null;
  let bonusAltar: BonusAltar | null = null;
  let challengeObelisk: ChallengeObelisk | null = null;

  chosen.forEach((kind, idx) => {
    const sx = xSlots[idx];
    const sy = height * 0.5;
    if (kind === 'gashapon') {
      gashapon = {
        x: sx,
        y: sy,
        radius: 34,
        cost: 30,
        usesLeft: 5,
        exploded: false,
        shakeTimer: 0,
        lastOutcome: 'none',
      };
    } else if (kind === 'altar') {
      bonusAltar = {
        x: sx,
        y: sy,
        radius: 36,
        used: false,
      };
    } else {
      challengeObelisk = {
        x: sx,
        y: sy,
        radius: 34,
        state: 'idle',
        currentWave: 0,
        totalWaves: 3,
        waveDelayTimer: 0,
      };
    }
  });

  return {
    roomNumber: completedRoomNumber,
    floorNumber: nextStageNumber,
    roomInStage: 0,
    roomsInCurrentStage:
      nextStageNumber % ARENA_CONFIG.stagesPerBoss === 0
        ? ARENA_CONFIG.roomsPerStage + 1
        : ARENA_CONFIG.roomsPerStage,
    isBossRoom: false,
    isEliteRoom: false,
    isBonusRoom: true,
    biomeIndex,
    biomeId,
    resolvedAesthetic: pickDynamicMapAesthetic(biomeIndex, 'octagonal', false, true, rng.fork(61)),
    shape: 'octagonal',
    entryDirection,
    width,
    height,
    playerSpawn,
    wallBlocks,
    obstacles: [
      { x: width * 0.5 - 310, y: height * 0.5 - 195, w: 58, h: 58 },
      { x: width * 0.5 + 252, y: height * 0.5 - 195, w: 58, h: 58 },
      { x: width * 0.5 - 310, y: height * 0.5 + 137, w: 58, h: 58 },
      { x: width * 0.5 + 252, y: height * 0.5 + 137, w: 58, h: 58 },
    ],
    hazardSpawns: [
      { kind: 'crate', x: width * 0.5 - 360, y: height * 0.5 - 88 },
      { kind: 'crate', x: width * 0.5 + 360, y: height * 0.5 - 88 },
    ],
    biomeTrapSpawns: [],
    enemySpawns: [
      { x: width * 0.5 - 260, y: height * 0.5 - 120 },
      { x: width * 0.5 + 260, y: height * 0.5 - 120 },
      { x: width * 0.5 - 260, y: height * 0.5 + 120 },
      { x: width * 0.5 + 260, y: height * 0.5 + 120 },
      { x: width * 0.5, y: wall + 120 },
      { x: width * 0.5, y: height - wall - 120 },
    ],
    floorDetails: generateFloorDetails(rng, width, height, wall),
    gashapon,
    bonusAltar,
    challengeObelisk,
    npc: null,
    weaponDrop: null,
    exitGate,
  };
}

export function generateRoomLayout(
  runSeed: string,
  roomNumber: number,
  entryDirection: ExitDirection = 'south',
  forcedNpc?: RoomNpcKind,
): RoomLayout {
  const width = ARENA_CONFIG.roomWidth;
  const height = ARENA_CONFIG.roomHeight;
  const wall = ARENA_CONFIG.wallThickness;

  const progress = describeRoomProgress(roomNumber);
  const floorNumber = progress.stageNumber;
  const biomeIndex = (floorNumber - 1) % BIOME_PALETTES.length;
  const biomeId = BIOME_PALETTES[biomeIndex].id;

  const baseRng = new SeededRng(`${runSeed}:room:${roomNumber}`);
  const floorDetails = generateFloorDetails(baseRng.fork(99), width, height, wall);

  const exitChoices: ExitDirection[] = (['north', 'east', 'west', 'south'] as ExitDirection[]).filter(
    (d) => d !== entryDirection,
  );
  const exitDirection: ExitDirection = progress.isBossRoom
    ? oppositeDirection(entryDirection)
    : baseRng.pick(exitChoices);

  const playerSpawn = buildSpawnForEntry(entryDirection, width, height, wall);
  const exitGate = buildExitGate(exitDirection, width, height, wall);

  const spawnZone = buildDoorExclusionZone(entryDirection, width, height, wall);
  const exitZone = buildDoorExclusionZone(exitDirection, width, height, wall);
  const doorZones = [spawnZone, exitZone];

  const nonBossShapes: RoomShape[] = ['octagonal', 'cross', 'hourglass', 'l_wing'];
  const shape: RoomShape = progress.isBossRoom
    ? 'cathedral'
    : nonBossShapes[(roomNumber + baseRng.int(0, 3)) % nonBossShapes.length];
  const wallBlocks = buildRoomShapeWallBlocks(shape, width, height, wall, doorZones);

  const trapKind = biomeTrapKindFor(biomeId);

  // Boss Arena (Stage 3, 6, 9...)
  if (progress.isBossRoom) {
    const bossObstacles: ObstacleRect[] = [
      { x: 310, y: 245, w: 80, h: 66 },
      { x: width - 390, y: 245, w: 80, h: 66 },
      { x: 310, y: height - 311, w: 80, h: 66 },
      { x: width - 390, y: height - 311, w: 80, h: 66 },
    ];

    const bossHazards = [
      { kind: pickBiomeHazardKind(biomeId, baseRng), x: 235, y: height * 0.5 },
      { kind: pickBiomeHazardKind(biomeId, baseRng), x: width - 235, y: height * 0.5 },
      { kind: 'cryo' as HazardKind, x: width * 0.5 - 190, y: 210 },
      { kind: 'explosive' as HazardKind, x: width * 0.5 + 190, y: 210 },
      { kind: 'crate' as HazardKind, x: width * 0.5 - 230, y: height - 210 },
      { kind: 'crate' as HazardKind, x: width * 0.5 + 230, y: height - 210 },
    ];

    const bossCenter =
      entryDirection === 'north'
        ? { x: width * 0.5, y: height - 250 }
        : entryDirection === 'east'
          ? { x: 310, y: height * 0.5 }
          : entryDirection === 'west'
            ? { x: width - 310, y: height * 0.5 }
            : { x: width * 0.5, y: 250 };

    return {
      roomNumber,
      floorNumber,
      roomInStage: progress.roomInStage,
      roomsInCurrentStage: progress.roomsInCurrentStage,
      isBossRoom: true,
      isEliteRoom: false,
      isBonusRoom: false,
      biomeIndex,
      biomeId,
      resolvedAesthetic: pickDynamicMapAesthetic(biomeIndex, shape, true, false, baseRng.fork(61)),
      shape,
      entryDirection,
      width,
      height,
      playerSpawn,
      wallBlocks,
      obstacles: bossObstacles,
      hazardSpawns: bossHazards,
      biomeTrapSpawns: [
        { kind: trapKind, x: width * 0.5 - 180, y: height * 0.5, radius: 46 },
        { kind: trapKind, x: width * 0.5 + 180, y: height * 0.5, radius: 46 },
      ],
      enemySpawns: [
        bossCenter,
        { x: width * 0.5 - 220, y: height * 0.5 },
        { x: width * 0.5 + 220, y: height * 0.5 },
      ],
      floorDetails,
      bonusAltar: null,
      gashapon: null,
      challengeObelisk: null,
      npc: null,
      weaponDrop: null,
      exitGate,
    };
  }

  for (let attempt = 0; attempt < 8; attempt++) {
    const rng = baseRng.fork(attempt);
    const obstacles: ObstacleRect[] = [];
    const mirrored = shape !== 'l_wing' && rng.chance(0.6);
    const pairCount = rng.int(2, Math.min(4, 2 + Math.floor(roomNumber / 3)));

    for (let i = 0; i < pairCount * 4 && obstacles.length < (mirrored ? pairCount * 2 : pairCount + 2); i++) {
      const w = rng.pick([66, 86, 108]);
      const h = rng.pick([54, 72, 90]);
      const minX = wall + 92;
      const maxX = mirrored ? width * 0.5 - w - 58 : width - wall - w - 92;
      const minY = wall + 100;
      const maxY = height - wall - h - 100;
      if (maxX <= minX || maxY <= minY) continue;

      const x = Math.round(rng.range(minX, maxX));
      const y = Math.round(rng.range(minY, maxY));
      const rect: ObstacleRect = { x, y, w, h };

      if (rectsOverlap(rect, spawnZone, 24) || rectsOverlap(rect, exitZone, 24)) continue;
      if (wallBlocks.some((wb) => rectsOverlap(rect, wb, 58))) continue;
      if (obstacles.some((o) => rectsOverlap(rect, o, 76))) continue;

      obstacles.push(rect);

      if (mirrored) {
        const mirrorRect: ObstacleRect = { x: width - x - w, y, w, h };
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

    // Destructible Crates + Elemental Barrels
    const desiredHazards = rng.int(4, 7);
    const hazardSpawns: Array<{ kind: HazardKind; x: number; y: number }> = [];
    for (let tries = 0; tries < 85 && hazardSpawns.length < desiredHazards; tries++) {
      const hx = Math.round(rng.range(wall + 88, width - wall - 88));
      const hy = Math.round(rng.range(wall + 88, height - wall - 88));
      if (Math.hypot(hx - playerSpawn.x, hy - playerSpawn.y) < 165) continue;
      if (pointInsideObstacles(hx, hy, 42, allSolids)) continue;
      if (hazardSpawns.some((h) => Math.hypot(h.x - hx, h.y - hy) < 110)) continue;
      const kind: HazardKind =
        hazardSpawns.length === 0
          ? 'explosive'
          : hazardSpawns.length === 1
            ? 'crate'
            : hazardSpawns.length === 2
              ? 'crate'
              : hazardSpawns.length === 3
                ? 'cryo'
                : pickBiomeHazardKind(biomeId, rng);
      hazardSpawns.push({ kind, x: hx, y: hy });
    }

    // Biome-specific environmental hazards
    const desiredTraps = rng.int(2, 3);
    const biomeTrapSpawns: Array<{ kind: BiomeTrapKind; x: number; y: number; radius: number }> = [];
    for (let tries = 0; tries < 50 && biomeTrapSpawns.length < desiredTraps; tries++) {
      const tx = Math.round(rng.range(wall + 130, width - wall - 130));
      const ty = Math.round(rng.range(wall + 130, height - wall - 130));
      if (Math.hypot(tx - playerSpawn.x, ty - playerSpawn.y) < 190) continue;
      if (pointInsideObstacles(tx, ty, 58, allSolids)) continue;
      if (biomeTrapSpawns.some((t) => Math.hypot(t.x - tx, t.y - ty) < 170)) continue;
      biomeTrapSpawns.push({
        kind: trapKind,
        x: tx,
        y: ty,
        radius: trapKind === 'ice_patch' || trapKind === 'acid_pool' ? 54 : 42,
      });
    }

    // Occasional Blacksmith (Herrero) or Healer (Curandero) in stage rooms (~40% chance, never every room!)
    const npcRng = baseRng.fork(404);
    let npc: RoomNpcEntity | null = null;
    if (forcedNpc || (roomNumber >= 2 && npcRng.chance(0.42))) {
      const npcKind: RoomNpcKind = forcedNpc ?? (npcRng.chance(0.55) ? 'blacksmith' : 'healer');
      const npcPos = findClearPoint(
        npcRng,
        width,
        height,
        wall,
        playerSpawn,
        allSolids,
        [...hazardSpawns, ...biomeTrapSpawns],
        155,
        85,
      );
      if (npcPos) {
        npc = {
          kind: npcKind,
          x: npcPos.x,
          y: npcPos.y,
          radius: 30,
          usesLeft: 2,
        };
      }
    }

    // Weapon Pedestal drop on Elite rooms (guaranteed) or ~28% chance on non-boss rooms >= 2
    const dropRng = baseRng.fork(707);
    let weaponDrop: WeaponDropEntity | null = null;
    if (progress.isEliteRoom || (roomNumber >= 2 && dropRng.chance(0.28))) {
      const dropPos = findClearPoint(
        dropRng,
        width,
        height,
        wall,
        playerSpawn,
        allSolids,
        [...hazardSpawns, ...biomeTrapSpawns, ...(npc ? [npc] : [])],
        175,
        92,
      );
      if (dropPos) {
        weaponDrop = {
          weaponId: dropRng.pick([...ALL_DROP_WEAPONS.slice(0, 4)]),
          x: dropPos.x,
          y: dropPos.y,
          radius: 26,
          collected: false,
        };
      }
    }

    const desiredSpawns = Math.min(17, 7 + Math.floor(roomNumber * 0.95));
    const enemySpawns: Vec2[] = [];
    for (let tries = 0; tries < 180 && enemySpawns.length < desiredSpawns; tries++) {
      const sx = rng.range(wall + 78, width - wall - 78);
      const sy = rng.range(wall + 78, height - wall - 78);
      if (Math.hypot(sx - playerSpawn.x, sy - playerSpawn.y) < ARENA_CONFIG.safeSpawnRadius) continue;
      if (pointInsideObstacles(sx, sy, 48, allSolids)) continue;
      if (hazardSpawns.some((h) => Math.hypot(h.x - sx, h.y - sy) < 62)) continue;
      if (npc && Math.hypot(npc.x - sx, npc.y - sy) < 80) continue;
      const minSpacing = enemySpawns.length >= 10 ? 64 : 82;
      if (enemySpawns.some((e) => Math.hypot(e.x - sx, e.y - sy) < minSpacing)) continue;
      enemySpawns.push({ x: sx, y: sy });
    }

    const candidate: RoomLayout = {
      roomNumber,
      floorNumber,
      roomInStage: progress.roomInStage,
      roomsInCurrentStage: progress.roomsInCurrentStage,
      isBossRoom: false,
      isEliteRoom: progress.isEliteRoom,
      isBonusRoom: false,
      biomeIndex,
      biomeId,
      resolvedAesthetic: pickDynamicMapAesthetic(biomeIndex, shape, false, false, baseRng.fork(61)),
      shape,
      entryDirection,
      width,
      height,
      playerSpawn,
      wallBlocks,
      obstacles,
      hazardSpawns,
      biomeTrapSpawns,
      enemySpawns,
      floorDetails,
      bonusAltar: null,
      gashapon: null,
      challengeObelisk: null,
      npc,
      weaponDrop,
      exitGate,
    };

    if (enemySpawns.length >= Math.min(3, desiredSpawns) && validateRoomConnectivity(candidate)) {
      return candidate;
    }
  }

  const fallbackWalls = buildRoomShapeWallBlocks('octagonal', width, height, wall, doorZones);
  return {
    roomNumber,
    floorNumber,
    roomInStage: progress.roomInStage,
    roomsInCurrentStage: progress.roomsInCurrentStage,
    isBossRoom: false,
    isEliteRoom: progress.isEliteRoom,
    isBonusRoom: false,
    biomeIndex,
    biomeId,
    resolvedAesthetic: pickDynamicMapAesthetic(biomeIndex, 'octagonal', false, false, baseRng.fork(61)),
    shape: 'octagonal',
    entryDirection,
    width,
    height,
    playerSpawn,
    wallBlocks: fallbackWalls,
    obstacles: [
      { x: 320, y: 260, w: 86, h: 66 },
      { x: width - 406, y: 260, w: 86, h: 66 },
    ],
    hazardSpawns: [
      { kind: 'explosive', x: width * 0.5 - 170, y: height * 0.5 },
      { kind: 'crate', x: width * 0.5 + 170, y: height * 0.5 },
      { kind: 'cryo', x: width * 0.5, y: 250 },
    ],
    biomeTrapSpawns: [{ kind: trapKind, x: width * 0.5, y: height * 0.5 + 90, radius: 44 }],
    enemySpawns: [
      { x: width * 0.5, y: height * 0.5 },
      { x: width * 0.5 - 160, y: 220 },
      { x: width * 0.5 + 160, y: 220 },
    ],
    floorDetails,
    bonusAltar: null,
    gashapon: null,
    challengeObelisk: null,
    npc: forcedNpc ? { kind: forcedNpc, x: width * 0.5 - 240, y: height * 0.5 + 140, radius: 30, usesLeft: 2 } : null,
    weaponDrop: null,
    exitGate,
  };
}
