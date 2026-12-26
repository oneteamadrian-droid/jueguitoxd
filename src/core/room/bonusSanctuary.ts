import { BIOME_PALETTES } from '../../data/biomes';
import { BONUS_SANCTUARY_CONSTANTS, EXIT_DIRECTIONS } from '../../data/roomTemplates';
import { ARENA_CONFIG } from '../config';
import type { BonusAltar, ChallengeObelisk, ExitDirection, GashaponMachine, RoomLayout } from '../types';
import { SeededRng } from '../../engine/SeededRng';
import { rollNarrativeLandmark } from '../world/runMap';
import { pickDynamicMapAesthetic } from './roomConnectivity';
import {
  buildDoorExclusionZone,
  buildExitGate,
  buildRoomShapeWallBlocks,
  buildSpawnForEntry,
  generateFloorDetails,
} from './roomGeometry';

/**
 * Bonus Sanctuaries only appear SOMETIMES (~55% chance per completed stage),
 * deterministic for a given run seed + completed stage number.
 */
export function shouldSpawnBonusSanctuary(runSeed: string, completedStage: number): boolean {
  const rng = new SeededRng(`${runSeed}:sanctuary_roll:${completedStage}`);
  return rng.chance(BONUS_SANCTUARY_CONSTANTS.spawnChance);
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
  biomeIndexOverride?: number,
  actOrder?: number,
): RoomLayout {
  const width = ARENA_CONFIG.roomWidth;
  const height = ARENA_CONFIG.roomHeight;
  const wall = ARENA_CONFIG.wallThickness;
  const rng = new SeededRng(`${runSeed}:bonus:${nextStageNumber}`);

  const biomeIndex =
    biomeIndexOverride !== undefined
      ? ((Math.floor(biomeIndexOverride) % BIOME_PALETTES.length) + BIOME_PALETTES.length) % BIOME_PALETTES.length
      : (nextStageNumber - 1) % BIOME_PALETTES.length;
  const biomeId = BIOME_PALETTES[biomeIndex].id;

  const exitOptions: ExitDirection[] = EXIT_DIRECTIONS.filter((d) => d !== entryDirection);
  const exitDirection = rng.pick(exitOptions);
  const playerSpawn = buildSpawnForEntry(entryDirection, width, height, wall);
  const exitGate = buildExitGate(exitDirection, width, height, wall);
  exitGate.unlocked = true;

  const doorZones = [
    buildDoorExclusionZone(entryDirection, width, height, wall),
    buildDoorExclusionZone(exitDirection, width, height, wall),
  ];
  const wallBlocks = buildRoomShapeWallBlocks('octagonal', width, height, wall, doorZones, entryDirection, exitDirection);

  // Choose 2 stations (~65% of the time) OR all 3 stations (~35% of the time)
  const stationPool = [...BONUS_SANCTUARY_CONSTANTS.stationPool];
  rng.shuffle(stationPool);
  const stationCount = rng.chance(BONUS_SANCTUARY_CONSTANTS.twoStationChance) ? 2 : 3;
  const chosen = stationPool.slice(0, stationCount);
  const xOffsets =
    stationCount === 2
      ? BONUS_SANCTUARY_CONSTANTS.twoStationOffsets
      : BONUS_SANCTUARY_CONSTANTS.threeStationOffsets;

  let gashapon: GashaponMachine | null = null;
  let bonusAltar: BonusAltar | null = null;
  let challengeObelisk: ChallengeObelisk | null = null;

  chosen.forEach((kind, idx) => {
    const sx = width * 0.5 + xOffsets[idx];
    const sy = height * 0.5;
    if (kind === 'gashapon') {
      gashapon = {
        x: sx,
        y: sy,
        radius: BONUS_SANCTUARY_CONSTANTS.gashapon.radius,
        cost: BONUS_SANCTUARY_CONSTANTS.gashapon.cost,
        usesLeft: BONUS_SANCTUARY_CONSTANTS.gashapon.usesLeft,
        exploded: false,
        shakeTimer: 0,
        lastOutcome: 'none',
      };
    } else if (kind === 'altar') {
      bonusAltar = {
        x: sx,
        y: sy,
        radius: BONUS_SANCTUARY_CONSTANTS.altar.radius,
        used: false,
      };
    } else {
      challengeObelisk = {
        x: sx,
        y: sy,
        radius: BONUS_SANCTUARY_CONSTANTS.obelisk.radius,
        state: 'idle',
        currentWave: 0,
        totalWaves: BONUS_SANCTUARY_CONSTANTS.obelisk.totalWaves,
        waveDelayTimer: 0,
      };
    }
  });

  const pillar = BONUS_SANCTUARY_CONSTANTS.pillarSize;
  const obstacles = [
    { x: width * 0.5 - 350, y: height * 0.5 - 215, w: pillar, h: pillar },
    { x: width * 0.5 + 286, y: height * 0.5 - 215, w: pillar, h: pillar },
    { x: width * 0.5 - 350, y: height * 0.5 + 151, w: pillar, h: pillar },
    { x: width * 0.5 + 286, y: height * 0.5 + 151, w: pillar, h: pillar },
  ];
  const resolvedAesthetic = pickDynamicMapAesthetic(biomeIndex, 'octagonal', false, true, rng.fork(61));
  const floorDetails = generateFloorDetails(rng, width, height, wall, wallBlocks);
  const avoidPts = [
    playerSpawn,
    { x: exitGate.x + exitGate.width * 0.5, y: exitGate.y + exitGate.height * 0.5 },
    ...(gashapon ? [{ x: (gashapon as GashaponMachine).x, y: (gashapon as GashaponMachine).y }] : []),
    ...(bonusAltar ? [{ x: (bonusAltar as BonusAltar).x, y: (bonusAltar as BonusAltar).y }] : []),
    ...(challengeObelisk ? [{ x: (challengeObelisk as ChallengeObelisk).x, y: (challengeObelisk as ChallengeObelisk).y }] : []),
  ];
  const narrativeLandmark = rollNarrativeLandmark(
    runSeed,
    nextStageNumber,
    width,
    height,
    avoidPts,
    [...wallBlocks, ...obstacles],
    false,
    actOrder,
  );

  return {
    roomNumber: completedRoomNumber,
    floorNumber: nextStageNumber,
    roomInStage: 0,
    roomsInCurrentStage: ARENA_CONFIG.roomsPerStage,
    isBossRoom: false,
    isEliteRoom: false,
    isBonusRoom: true,
    mutator: 'none',
    riskSkulls: 0,
    biomeIndex,
    biomeId,
    resolvedAesthetic,
    roomVisualTheme: 'sanctuary_courtyard',
    shape: 'octagonal',
    entryDirection,
    width,
    height,
    playerSpawn,
    wallBlocks,
    obstacles,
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
    floorDetails,
    gashapon,
    bonusAltar,
    challengeObelisk,
    npc: null,
    weaponDrop: null,
    secretWall: null,
    narrativeLandmark,
    exitGate,
  };
}
