import { BIOME_PALETTES } from '../data/biomes';
import { EXIT_DIRECTIONS, NON_BOSS_SHAPES } from '../data/roomTemplates';
import { ARENA_CONFIG } from './config';
import type { ExitDirection, RoomLayout, RoomNpcKind, RoomShape } from './types';
import { SeededRng } from '../engine/SeededRng';
import {
  buildProceduralCombatCandidate,
  type CombatRoomBuildContext,
  type RoomGenerationOptions,
} from './room/combatRoomBuilder';
import { buildBossRoomLayout, buildFallbackRoomLayout } from './room/fixedRoomLayouts';
import { describeRoomProgress, validateRoomConnectivity } from './room/roomConnectivity';
import {
  biomeTrapKindFor,
  buildDoorExclusionZone,
  buildExitGate,
  buildRoomShapeWallBlocks,
  buildSpawnForEntry,
  generateFloorDetails,
  oppositeDirection,
} from './room/roomGeometry';
import { getRoomDimensionsForShape } from './room/roomShapes';

export { generateBonusRoomLayout, shouldSpawnBonusSanctuary } from './room/bonusSanctuary';
export {
  describeRoomProgress,
  pickDynamicMapAesthetic,
  validateRoomConnectivity,
  type RoomProgressInfo,
} from './room/roomConnectivity';
export { oppositeDirection } from './room/roomGeometry';
export { getRoomDimensionsForShape } from './room/roomShapes';

export function generateRoomLayout(
  runSeed: string,
  roomNumber: number,
  entryDirection: ExitDirection = 'south',
  forcedNpc?: RoomNpcKind,
  biomeIndexOverride?: number,
  forcedShape?: RoomShape,
  options?: RoomGenerationOptions,
): RoomLayout {
  const wall = ARENA_CONFIG.wallThickness;

  const progress = describeRoomProgress(roomNumber);
  const floorNumber = progress.stageNumber;
  const biomeIndex =
    biomeIndexOverride !== undefined
      ? ((Math.floor(biomeIndexOverride) % BIOME_PALETTES.length) + BIOME_PALETTES.length) % BIOME_PALETTES.length
      : (floorNumber - 1) % BIOME_PALETTES.length;
  const biomeId = BIOME_PALETTES[biomeIndex].id;

  const baseRng = new SeededRng(`${runSeed}:room:${roomNumber}`);
  const exitChoices: ExitDirection[] = EXIT_DIRECTIONS.filter((d) => d !== entryDirection);
  const exitDirection: ExitDirection = progress.isBossRoom
    ? oppositeDirection(entryDirection)
    : baseRng.pick(exitChoices);

  const shape: RoomShape = forcedShape
    ? forcedShape
    : progress.isBossRoom
      ? 'cathedral'
      : NON_BOSS_SHAPES[(roomNumber + baseRng.int(0, NON_BOSS_SHAPES.length - 1)) % NON_BOSS_SHAPES.length];

  const { width, height } = getRoomDimensionsForShape(shape);
  const playerSpawn = buildSpawnForEntry(entryDirection, width, height, wall);
  const exitGate = buildExitGate(exitDirection, width, height, wall);

  const spawnZone = buildDoorExclusionZone(entryDirection, width, height, wall);
  const exitZone = buildDoorExclusionZone(exitDirection, width, height, wall);
  const doorZones = [spawnZone, exitZone];

  const wallBlocks = buildRoomShapeWallBlocks(
    shape,
    width,
    height,
    wall,
    doorZones,
    entryDirection,
    exitDirection,
    baseRng.fork(37),
  );
  const floorDetails = generateFloorDetails(baseRng.fork(99), width, height, wall, wallBlocks);
  const trapKind = biomeTrapKindFor(biomeId);

  const ctx: CombatRoomBuildContext = {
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
  };

  if (progress.isBossRoom) {
    return buildBossRoomLayout(ctx);
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    const { candidate, desiredSpawns } = buildProceduralCombatCandidate(ctx, attempt);
    if (candidate.enemySpawns.length >= Math.min(3, desiredSpawns) && validateRoomConnectivity(candidate)) {
      return candidate;
    }
  }

  return buildFallbackRoomLayout(ctx);
}
