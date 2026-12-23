import { rollRoomMutator, type RoomMutatorId } from '../../data/encounters';
import { OBSTACLE_SIZE_CHOICES } from '../../data/roomTemplates';
import { rollWeightedWeaponDrop } from '../../data/weapons';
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
  SecretWallEntity,
  Vec2,
  WeaponDropEntity,
} from '../types';
import { SeededRng } from '../../engine/SeededRng';
import { computeRoomRiskSkulls, rollSecretWallForRoom } from '../world/runMap';
import { rollValidatedSecretWallForRoom } from '../world/secretRooms';
import { pickDynamicMapAesthetic, type RoomProgressInfo } from './roomConnectivity';
import { findClearPoint, pickBiomeHazardKind, pointInsideObstacles, rectsOverlap } from './roomGeometry';
import { buildGalleryColonnadeObstacles } from './roomShapes';
import { generateRoomTacticalProps, pickRoomVisualTheme } from '../world/tacticalRoomProps';

/**
 * Explicit eligibility for rooms whose `roomNumber` says nothing about their real position (stage graph nodes).
 * `roomNumber` also drives boss/elite detection, so it must never be raised just to unlock mutators or secret walls.
 */
export interface RoomGenerationOptions {
  /** Pre-rolled mutator, used instead of rolling one from `roomNumber`. */
  mutator?: RoomMutatorId;
  /** Rolls a secret wall regardless of `roomNumber`, clear of every listed door. */
  secretWall?: { seed: string; doorDirections: readonly ExitDirection[]; extraChanceBonus: number };
}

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
  options?: RoomGenerationOptions;
}

/** Adds the 4 extra explosive barrels of a `volatile_arena` room to `hazardSpawns`. */
export function addVolatileArenaBarrels(
  rng: SeededRng,
  room: { width: number; height: number; wall: number; playerSpawn: Vec2 },
  hazardSpawns: RoomLayout['hazardSpawns'],
  solids: readonly ObstacleRect[],
  enemySpawns: readonly Vec2[],
  npc: Vec2 | null,
): void {
  const { width, height, wall, playerSpawn } = room;
  let extraAdded = 0;
  for (let tries = 0; tries < 70 && extraAdded < 4; tries++) {
    const hx = Math.round(rng.range(wall + 96, width - wall - 96));
    const hy = Math.round(rng.range(wall + 96, height - wall - 96));
    if (Math.hypot(hx - playerSpawn.x, hy - playerSpawn.y) < 180) continue;
    if (pointInsideObstacles(hx, hy, 46, solids)) continue;
    if (hazardSpawns.some((h) => Math.hypot(h.x - hx, h.y - hy) < 96)) continue;
    if (npc && Math.hypot(npc.x - hx, npc.y - hy) < 90) continue;
    if (enemySpawns.some((e) => Math.hypot(e.x - hx, e.y - hy) < 60)) continue;
    hazardSpawns.push({ kind: 'explosive', x: hx, y: hy });
    extraAdded += 1;
  }
}

function rollEligibleSecretWall(
  ctx: CombatRoomBuildContext,
  eligibility: NonNullable<RoomGenerationOptions['secretWall']>,
): SecretWallEntity | null {
  return rollValidatedSecretWallForRoom({
    runSeed: eligibility.seed,
    stageNumber: ctx.floorNumber,
    roomNumber: 2, // First number open to secret walls; the per-node seed is what makes each roll unique.
    roomInStage: 0, // Stage graph rooms have no fixed order, so none is the "guaranteed" one.
    isBossRoom: false,
    isBonusRoom: false,
    entryDirection: ctx.entryDirection,
    occupiedDirections: eligibility.doorDirections,
    width: ctx.width,
    height: ctx.height,
    wall: ctx.wall,
    wallBlocks: ctx.wallBlocks,
    extraChanceBonus: eligibility.extraChanceBonus,
  });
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
    doorZones,
    wallBlocks,
    floorDetails,
    baseRng,
    forcedNpc,
    options,
  } = ctx;

  const rng = baseRng.fork(attempt);
  const obstacles: ObstacleRect[] =
    shape === 'gallery' ? buildGalleryColonnadeObstacles(width, height, wall, doorZones, wallBlocks) : [];

  if (shape !== 'gallery') {
    const mirrored = shape !== 'l_wing' && rng.chance(0.62);
    const pairCount = rng.int(2, Math.min(4, 2 + Math.floor(roomNumber / 3)));

    for (let i = 0; i < pairCount * 5 && obstacles.length < (mirrored ? pairCount * 2 : pairCount + 3); i++) {
      const w = rng.pick(OBSTACLE_SIZE_CHOICES.widths);
      const h = rng.pick(OBSTACLE_SIZE_CHOICES.heights);
      const minX = wall + 96;
      const maxX = mirrored ? width * 0.5 - w - 64 : width - wall - w - 96;
      const minY = wall + 104;
      const maxY = height - wall - h - 104;
      if (maxX <= minX || maxY <= minY) continue;

      const x = Math.round(rng.range(minX, maxX));
      const y = Math.round(rng.range(minY, maxY));
      const rect: ObstacleRect = { x, y, w, h };

      if (rectsOverlap(rect, spawnZone, 28) || rectsOverlap(rect, exitZone, 28)) continue;
      if (wallBlocks.some((wb) => rectsOverlap(rect, wb, 64))) continue;
      if (obstacles.some((o) => rectsOverlap(rect, o, 82))) continue;

      obstacles.push(rect);

      if (mirrored) {
        const mirrorRect: ObstacleRect = { x: width - x - w, y, w, h };
        if (
          !rectsOverlap(mirrorRect, spawnZone, 28) &&
          !rectsOverlap(mirrorRect, exitZone, 28) &&
          !wallBlocks.some((wb) => rectsOverlap(mirrorRect, wb, 64)) &&
          !obstacles.some((o) => rectsOverlap(mirrorRect, o, 76))
        ) {
          obstacles.push(mirrorRect);
        }
      }
    }
  }

  const allSolids = [...wallBlocks, ...obstacles];

  // Destructible Crates + Elemental Barrels (scaled cleanly for larger arenas)
  const desiredHazards = rng.int(5, 8);
  const hazardSpawns: Array<{ kind: HazardKind; x: number; y: number }> = [];
  for (let tries = 0; tries < 100 && hazardSpawns.length < desiredHazards; tries++) {
    const hx = Math.round(rng.range(wall + 90, width - wall - 90));
    const hy = Math.round(rng.range(wall + 90, height - wall - 90));
    if (Math.hypot(hx - playerSpawn.x, hy - playerSpawn.y) < 175) continue;
    if (pointInsideObstacles(hx, hy, 46, allSolids)) continue;
    if (hazardSpawns.some((h) => Math.hypot(h.x - hx, h.y - hy) < 120)) continue;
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
  const desiredTraps = rng.int(2, 4);
  const biomeTrapSpawns: Array<{ kind: BiomeTrapKind; x: number; y: number; radius: number }> = [];
  for (let tries = 0; tries < 65 && biomeTrapSpawns.length < desiredTraps; tries++) {
    const tx = Math.round(rng.range(wall + 130, width - wall - 130));
    const ty = Math.round(rng.range(wall + 130, height - wall - 130));
    if (Math.hypot(tx - playerSpawn.x, ty - playerSpawn.y) < 195) continue;
    if (pointInsideObstacles(tx, ty, 62, allSolids)) continue;
    if (biomeTrapSpawns.some((t) => Math.hypot(t.x - tx, t.y - ty) < 185)) continue;
    biomeTrapSpawns.push({
      kind: trapKind,
      x: tx,
      y: ty,
      radius: trapKind === 'ice_patch' || trapKind === 'acid_pool' ? 56 : 44,
    });
  }

  // Occasional Blacksmith (Herrero) or Healer (Curandero) in stage rooms (~44% chance, 3 uses for deep gold sinks)
  const npcRng = baseRng.fork(404);
  let npc: RoomNpcEntity | null = null;
  if (forcedNpc || (roomNumber >= 2 && npcRng.chance(0.44))) {
    const npcKind: RoomNpcKind = forcedNpc ?? (npcRng.chance(0.58) ? 'blacksmith' : 'healer');
    const npcPos = findClearPoint(
      npcRng,
      width,
      height,
      wall,
      playerSpawn,
      allSolids,
      [...hazardSpawns, ...biomeTrapSpawns],
      165,
      92,
    );
    if (npcPos) {
      npc = {
        kind: npcKind,
        x: npcPos.x,
        y: npcPos.y,
        radius: 30,
        usesLeft: 3,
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
      180,
      96,
    );
    if (dropPos) {
      weaponDrop = {
        weaponId: rollWeightedWeaponDrop(dropRng, floorNumber, ['flick'], 'pedestal'),
        x: dropPos.x,
        y: dropPos.y,
        radius: 26,
        collected: false,
      };
    }
  }

  const desiredSpawns = Math.min(24, 10 + Math.floor(roomNumber * 1.15));
  const enemySpawns: Vec2[] = [];
  for (let tries = 0; tries < 220 && enemySpawns.length < desiredSpawns; tries++) {
    const sx = rng.range(wall + 84, width - wall - 84);
    const sy = rng.range(wall + 84, height - wall - 84);
    if (Math.hypot(sx - playerSpawn.x, sy - playerSpawn.y) < ARENA_CONFIG.safeSpawnRadius) continue;
    if (pointInsideObstacles(sx, sy, 50, allSolids)) continue;
    if (hazardSpawns.some((h) => Math.hypot(h.x - sx, h.y - sy) < 66)) continue;
    if (npc && Math.hypot(npc.x - sx, npc.y - sy) < 86) continue;
    const minSpacing = enemySpawns.length >= 10 ? 70 : 90;
    if (enemySpawns.some((e) => Math.hypot(e.x - sx, e.y - sy) < minSpacing)) continue;
    enemySpawns.push({ x: sx, y: sy });
  }

  const mutatorRng = baseRng.fork(909);
  const mutator = options?.mutator ?? rollRoomMutator(mutatorRng, roomNumber, false, false);
  if (mutator === 'volatile_arena') {
    addVolatileArenaBarrels(mutatorRng, ctx, hazardSpawns, allSolids, enemySpawns, npc);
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
  const rawSecretWall = options?.secretWall
    ? rollEligibleSecretWall(ctx, options.secretWall)
    : rollSecretWallForRoom(seedTag, roomNumber, entryDirection, exitGate.direction, width, height, wall);
  const secretWall =
    rawSecretWall && !wallBlocks.some((wb) => rectsOverlap(rawSecretWall, wb, 16))
      ? rawSecretWall
      : null;

  const tacticalPropSpawns = generateRoomTacticalProps({
    biomeId,
    roomNumber,
    isBossRoom: false,
    isBonusRoom: false,
    width,
    height,
    wall,
    playerSpawn,
    doorZones,
    wallBlocks,
    obstacles,
    avoidPoints: [
      ...hazardSpawns,
      ...biomeTrapSpawns,
      ...enemySpawns,
      ...(npc ? [npc] : []),
      ...(weaponDrop ? [weaponDrop] : []),
    ],
    rng: baseRng.fork(521 + attempt),
  });
  const roomVisualTheme = pickRoomVisualTheme(biomeId, roomNumber, shape, false, baseRng.fork(541));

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
      roomVisualTheme,
      shape,
      entryDirection,
      width,
      height,
      playerSpawn,
      wallBlocks,
      obstacles,
      hazardSpawns,
      biomeTrapSpawns,
      tacticalPropSpawns,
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
