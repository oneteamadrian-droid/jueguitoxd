import { rollRoomMutator } from '../../data/encounters';
import type { HazardKind, ObstacleRect, RoomLayout, Vec2 } from '../types';
import { addVolatileArenaBarrels, type CombatRoomBuildContext } from './combatRoomBuilder';
import { pickDynamicMapAesthetic } from './roomConnectivity';
import { buildRoomShapeWallBlocks, pickBiomeHazardKind, pointInsideObstacles } from './roomGeometry';
import { generateRoomTacticalProps, pickRoomVisualTheme } from '../world/tacticalRoomProps';

export function buildBossRoomLayout(ctx: CombatRoomBuildContext): RoomLayout {
  const { width, height, biomeId, baseRng, entryDirection, progress, trapKind, wallBlocks } = ctx;

  // Spacious 4-pillar tactical cover ring proportioned for the 1680x1040 octagonal Boss Arena
  const pxLeft = Math.round(width * 0.25);
  const pxRight = Math.round(width * 0.75 - 88);
  const pyTop = Math.round(height * 0.27);
  const pyBot = Math.round(height * 0.73 - 74);

  const bossObstacles: ObstacleRect[] = [
    { x: pxLeft, y: pyTop, w: 88, h: 74 },
    { x: pxRight, y: pyTop, w: 88, h: 74 },
    { x: pxLeft, y: pyBot, w: 88, h: 74 },
    { x: pxRight, y: pyBot, w: 88, h: 74 },
  ];

  const allSolids = [...wallBlocks, ...bossObstacles];
  const rawBossHazards: Array<{ kind: HazardKind; x: number; y: number }> = [
    { kind: pickBiomeHazardKind(biomeId, baseRng), x: Math.round(width * 0.19), y: Math.round(height * 0.5) },
    { kind: pickBiomeHazardKind(biomeId, baseRng), x: Math.round(width * 0.81), y: Math.round(height * 0.5) },
    { kind: 'cryo', x: Math.round(width * 0.5 - 230), y: Math.round(height * 0.22) },
    { kind: 'explosive', x: Math.round(width * 0.5 + 230), y: Math.round(height * 0.22) },
    { kind: 'crate', x: Math.round(width * 0.5 - 260), y: Math.round(height * 0.78) },
    { kind: 'crate', x: Math.round(width * 0.5 + 260), y: Math.round(height * 0.78) },
  ];
  const bossHazards = rawBossHazards.filter((h) => !pointInsideObstacles(h.x, h.y, 44, allSolids));

  const bossCenter: Vec2 =
    entryDirection === 'north'
      ? { x: Math.round(width * 0.5), y: Math.round(height * 0.72) }
      : entryDirection === 'east'
        ? { x: Math.round(width * 0.27), y: Math.round(height * 0.5) }
        : entryDirection === 'west'
          ? { x: Math.round(width * 0.73), y: Math.round(height * 0.5) }
          : { x: Math.round(width * 0.5), y: Math.round(height * 0.28) };

  const bossTraps = [
    { kind: trapKind, x: Math.round(width * 0.5 - 220), y: Math.round(height * 0.5), radius: 50 },
    { kind: trapKind, x: Math.round(width * 0.5 + 220), y: Math.round(height * 0.5), radius: 50 },
  ];
  const bossSpawns: Vec2[] = [
    bossCenter,
    { x: Math.round(width * 0.5 - 260), y: Math.round(height * 0.5) },
    { x: Math.round(width * 0.5 + 260), y: Math.round(height * 0.5) },
  ];
  const bossProps = generateRoomTacticalProps({
    biomeId,
    roomNumber: ctx.roomNumber,
    isBossRoom: true,
    isBonusRoom: false,
    width,
    height,
    wall: ctx.wall,
    playerSpawn: ctx.playerSpawn,
    doorZones: ctx.doorZones,
    wallBlocks,
    obstacles: bossObstacles,
    avoidPoints: [...bossHazards, ...bossTraps, ...bossSpawns],
    rng: baseRng.fork(521),
  });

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
    roomVisualTheme: pickRoomVisualTheme(biomeId, ctx.roomNumber, ctx.shape, false, baseRng.fork(541)),
    shape: ctx.shape,
    entryDirection,
    width,
    height,
    playerSpawn: ctx.playerSpawn,
    wallBlocks,
    obstacles: bossObstacles,
    hazardSpawns: bossHazards,
    biomeTrapSpawns: bossTraps,
    tacticalPropSpawns: bossProps,
    enemySpawns: bossSpawns,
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
  const { width, height, wall, doorZones, progress, trapKind, baseRng, forcedNpc, entryDirection, exitGate } = ctx;
  const fallbackWalls = buildRoomShapeWallBlocks(
    'octagonal',
    width,
    height,
    wall,
    doorZones,
    entryDirection,
    exitGate.direction,
  );
  const obstacles: ObstacleRect[] = [
    { x: Math.round(width * 0.28), y: Math.round(height * 0.3), w: 86, h: 70 },
    { x: Math.round(width * 0.72 - 86), y: Math.round(height * 0.3), w: 86, h: 70 },
  ];
  const allSolids = [...fallbackWalls, ...obstacles];
  const rawSpawns: Vec2[] = [
    { x: Math.round(width * 0.5), y: Math.round(height * 0.5) },
    { x: Math.round(width * 0.5 - 210), y: Math.round(height * 0.28) },
    { x: Math.round(width * 0.5 + 210), y: Math.round(height * 0.28) },
    { x: Math.round(width * 0.5 - 210), y: Math.round(height * 0.68) },
  ].filter((pt) => !pointInsideObstacles(pt.x, pt.y, 44, allSolids));
  const hazardSpawns: RoomLayout['hazardSpawns'] = [
    { kind: 'explosive', x: Math.round(width * 0.5 - 190), y: Math.round(height * 0.5) },
    { kind: 'crate', x: Math.round(width * 0.5 + 190), y: Math.round(height * 0.5) },
    { kind: 'cryo', x: Math.round(width * 0.5), y: Math.round(height * 0.27) },
  ];
  const mutatorRng = baseRng.fork(909);
  const mutator = ctx.options?.mutator ?? rollRoomMutator(mutatorRng, ctx.roomNumber, false, false);
  if (mutator === 'volatile_arena') {
    addVolatileArenaBarrels(mutatorRng, ctx, hazardSpawns, allSolids, rawSpawns, null);
  }

  return {
    roomNumber: ctx.roomNumber,
    floorNumber: ctx.floorNumber,
    roomInStage: progress.roomInStage,
    roomsInCurrentStage: progress.roomsInCurrentStage,
    isBossRoom: false,
    isEliteRoom: progress.isEliteRoom,
    isBonusRoom: false,
    mutator,
    riskSkulls: progress.isEliteRoom ? 2 : 1,
    biomeIndex: ctx.biomeIndex,
    biomeId: ctx.biomeId,
    resolvedAesthetic: pickDynamicMapAesthetic(ctx.biomeIndex, 'octagonal', false, false, baseRng.fork(61)),
    roomVisualTheme: pickRoomVisualTheme(ctx.biomeId, ctx.roomNumber, 'octagonal', false, baseRng.fork(541)),
    shape: 'octagonal',
    entryDirection,
    width,
    height,
    playerSpawn: ctx.playerSpawn,
    wallBlocks: fallbackWalls,
    obstacles,
    hazardSpawns,
    biomeTrapSpawns: [{ kind: trapKind, x: Math.round(width * 0.5), y: Math.round(height * 0.5 + 100), radius: 46 }],
    enemySpawns: rawSpawns,
    floorDetails: ctx.floorDetails,
    bonusAltar: null,
    gashapon: null,
    challengeObelisk: null,
    npc: forcedNpc
      ? { kind: forcedNpc, x: Math.round(width * 0.5 - 260), y: Math.round(height * 0.5 + 150), radius: 30, usesLeft: 3 }
      : null,
    weaponDrop: null,
    secretWall: null,
    narrativeLandmark: null,
    exitGate,
  };
}
