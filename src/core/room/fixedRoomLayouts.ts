import { rollRoomMutator } from '../../data/encounters';
import type { HazardKind, ObstacleRect, RoomLayout, Vec2 } from '../types';
import type { CombatRoomBuildContext } from './combatRoomBuilder';
import { pickDynamicMapAesthetic } from './roomConnectivity';
import { buildRoomShapeWallBlocks, pickBiomeHazardKind } from './roomGeometry';

export function buildBossRoomLayout(ctx: CombatRoomBuildContext): RoomLayout {
  const { width, height, biomeId, baseRng, entryDirection, progress, trapKind } = ctx;

  const bossObstacles: ObstacleRect[] = [
    { x: 310, y: 245, w: 80, h: 66 },
    { x: width - 390, y: 245, w: 80, h: 66 },
    { x: 310, y: height - 311, w: 80, h: 66 },
    { x: width - 390, y: height - 311, w: 80, h: 66 },
  ];

  const bossHazards: Array<{ kind: HazardKind; x: number; y: number }> = [
    { kind: pickBiomeHazardKind(biomeId, baseRng), x: 235, y: height * 0.5 },
    { kind: pickBiomeHazardKind(biomeId, baseRng), x: width - 235, y: height * 0.5 },
    { kind: 'cryo', x: width * 0.5 - 190, y: 210 },
    { kind: 'explosive', x: width * 0.5 + 190, y: 210 },
    { kind: 'crate', x: width * 0.5 - 230, y: height - 210 },
    { kind: 'crate', x: width * 0.5 + 230, y: height - 210 },
  ];

  const bossCenter: Vec2 =
    entryDirection === 'north'
      ? { x: width * 0.5, y: height - 250 }
      : entryDirection === 'east'
        ? { x: 310, y: height * 0.5 }
        : entryDirection === 'west'
          ? { x: width - 310, y: height * 0.5 }
          : { x: width * 0.5, y: 250 };

  return {
    roomNumber: ctx.roomNumber,
    floorNumber: ctx.floorNumber,
    roomInStage: progress.roomInStage,
    roomsInCurrentStage: progress.roomsInCurrentStage,
    isBossRoom: true,
    isEliteRoom: false,
    isBonusRoom: false,
    mutator: 'none',
    riskSkulls: 3,
    biomeIndex: ctx.biomeIndex,
    biomeId,
    resolvedAesthetic: pickDynamicMapAesthetic(ctx.biomeIndex, ctx.shape, true, false, baseRng.fork(61)),
    shape: ctx.shape,
    entryDirection,
    width,
    height,
    playerSpawn: ctx.playerSpawn,
    wallBlocks: ctx.wallBlocks,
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
    floorDetails: ctx.floorDetails,
    bonusAltar: null,
    gashapon: null,
    challengeObelisk: null,
    npc: null,
    weaponDrop: null,
    secretWall: null,
    narrativeLandmark: null,
    exitGate: ctx.exitGate,
  };
}

export function buildFallbackRoomLayout(ctx: CombatRoomBuildContext): RoomLayout {
  const { width, height, wall, doorZones, progress, trapKind, baseRng, forcedNpc } = ctx;
  const fallbackWalls = buildRoomShapeWallBlocks('octagonal', width, height, wall, doorZones);

  return {
    roomNumber: ctx.roomNumber,
    floorNumber: ctx.floorNumber,
    roomInStage: progress.roomInStage,
    roomsInCurrentStage: progress.roomsInCurrentStage,
    isBossRoom: false,
    isEliteRoom: progress.isEliteRoom,
    isBonusRoom: false,
    mutator: rollRoomMutator(baseRng.fork(909), ctx.roomNumber, false, false),
    riskSkulls: progress.isEliteRoom ? 2 : 1,
    biomeIndex: ctx.biomeIndex,
    biomeId: ctx.biomeId,
    resolvedAesthetic: pickDynamicMapAesthetic(ctx.biomeIndex, 'octagonal', false, false, baseRng.fork(61)),
    shape: 'octagonal',
    entryDirection: ctx.entryDirection,
    width,
    height,
    playerSpawn: ctx.playerSpawn,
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
    floorDetails: ctx.floorDetails,
    bonusAltar: null,
    gashapon: null,
    challengeObelisk: null,
    npc: forcedNpc ? { kind: forcedNpc, x: width * 0.5 - 240, y: height * 0.5 + 140, radius: 30, usesLeft: 2 } : null,
    weaponDrop: null,
    secretWall: null,
    narrativeLandmark: null,
    exitGate: ctx.exitGate,
  };
}
