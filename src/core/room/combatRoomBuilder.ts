import { rollRoomMutator } from '../../data/encounters';
import { ALL_DROP_WEAPONS, OBSTACLE_SIZE_CHOICES } from '../../data/roomTemplates';
import { ARENA_CONFIG } from '../config';
import type {
  BiomeId,
  BiomeTrapKind,
  ExitDirection,
  ExitGate,
  FloorDetail,
  HazardKind,
  ObstacleRect,
  RoomLayout,
  RoomNpcEntity,
  RoomNpcKind,
  RoomShape,
  Vec2,
  WeaponDropEntity,
} from '../types';
import { SeededRng } from '../../engine/SeededRng';
import { computeRoomRiskSkulls, rollSecretWallForRoom } from '../world/runMap';
import { pickDynamicMapAesthetic, type RoomProgressInfo } from './roomConnectivity';
import { findClearPoint, pickBiomeHazardKind, pointInsideObstacles, rectsOverlap } from './roomGeometry';

export interface CombatRoomBuildContext {
  roomNumber: number;
  floorNumber: number;
  progress: RoomProgressInfo;
  biomeIndex: number;
  biomeId: BiomeId;
  trapKind: BiomeTrapKind;
  shape: RoomShape;
  entryDirection: ExitDirection;
  width: number;
  height: number;
  wall: number;
  playerSpawn: Vec2;
  exitGate: ExitGate;
  spawnZone: ObstacleRect;
  exitZone: ObstacleRect;
  doorZones: readonly ObstacleRect[];
  wallBlocks: ObstacleRect[];
  floorDetails: FloorDetail[];
  baseRng: SeededRng;
  forcedNpc?: RoomNpcKind;
}

export function buildProceduralCombatCandidate(
  ctx: CombatRoomBuildContext,
  attempt: number,
): { candidate: RoomLayout; desiredSpawns: number } {
  const {
    roomNumber,
    floorNumber,
    progress,
    biomeIndex,
    biomeId,
    trapKind,
    shape,
    entryDirection,
    width,
    height,
    wall,
    playerSpawn,
    exitGate,
    spawnZone,
    exitZone,
    wallBlocks,
    floorDetails,
    baseRng,
    forcedNpc,
  } = ctx;

  const rng = baseRng.fork(attempt);
  const obstacles: ObstacleRect[] = [];
  const mirrored = shape !== 'l_wing' && rng.chance(0.6);
  const pairCount = rng.int(2, Math.min(4, 2 + Math.floor(roomNumber / 3)));

  for (let i = 0; i < pairCount * 4 && obstacles.length < (mirrored ? pairCount * 2 : pairCount + 2); i++) {
    const w = rng.pick(OBSTACLE_SIZE_CHOICES.widths);
    const h = rng.pick(OBSTACLE_SIZE_CHOICES.heights);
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
        weaponId: dropRng.pick([...ALL_DROP_WEAPONS.slice(0, 5)]),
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

  const mutatorRng = baseRng.fork(909);
  const mutator = rollRoomMutator(mutatorRng, roomNumber, false, false);
  if (mutator === 'volatile_arena') {
    let extraAdded = 0;
    for (let tries = 0; tries < 60 && extraAdded < 4; tries++) {
      const hx = Math.round(mutatorRng.range(wall + 96, width - wall - 96));
      const hy = Math.round(mutatorRng.range(wall + 96, height - wall - 96));
      if (Math.hypot(hx - playerSpawn.x, hy - playerSpawn.y) < 175) continue;
      if (pointInsideObstacles(hx, hy, 42, allSolids)) continue;
      if (hazardSpawns.some((h) => Math.hypot(h.x - hx, h.y - hy) < 92)) continue;
      if (npc && Math.hypot(npc.x - hx, npc.y - hy) < 88) continue;
      if (enemySpawns.some((e) => Math.hypot(e.x - hx, e.y - hy) < 58)) continue;
      hazardSpawns.push({ kind: 'explosive', x: hx, y: hy });
      extraAdded += 1;
    }
  }

  const seedTag = `${floorNumber}:${roomNumber}:${biomeId}:${shape}`;
  const riskSkulls = computeRoomRiskSkulls(
    seedTag,
    floorNumber,
    progress.roomInStage,
    false,
    progress.isEliteRoom,
    false,
    mutator !== 'none',
  );
  const secretWall = rollSecretWallForRoom(
    seedTag,
    roomNumber,
    entryDirection,
    exitGate.direction,
    width,
    height,
    wall,
  );

  return {
    desiredSpawns,
    candidate: {
      roomNumber,
      floorNumber,
      roomInStage: progress.roomInStage,
      roomsInCurrentStage: progress.roomsInCurrentStage,
      isBossRoom: false,
      isEliteRoom: progress.isEliteRoom,
      isBonusRoom: false,
      mutator,
      riskSkulls,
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
      secretWall,
      narrativeLandmark: null,
      exitGate,
    },
  };
}
