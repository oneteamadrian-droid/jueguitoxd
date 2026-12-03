import type {
  BiomeId,
  BiomeTrapKind,
  ExitDirection,
  FloorDetail,
  HazardKind,
  ResolvedAesthetic,
  RoomShape,
  WeaponId,
} from '../core/types';

export const SHAPE_AESTHETIC_BIAS: Record<RoomShape, ResolvedAesthetic> = {
  octagonal: 'brutalism',
  cross: 'steampunk',
  hourglass: 'futurism',
  l_wing: 'nanopunk',
  cathedral: 'gothic',
};

export const ALL_DROP_WEAPONS: readonly WeaponId[] = ['shotgun', 'sniper', 'plasma', 'rocket', 'stinger', 'flick'];

export const EXIT_DIRECTIONS: readonly ExitDirection[] = ['north', 'east', 'west', 'south'];

export const NON_BOSS_SHAPES: readonly RoomShape[] = ['octagonal', 'cross', 'hourglass', 'l_wing'];

export const BIOME_TRAP_BY_BIOME: Record<BiomeId, BiomeTrapKind> = {
  tech: 'spikes',
  lava: 'lava_vent',
  ice: 'ice_patch',
  toxic: 'acid_pool',
  void: 'void_rift',
};

export const BIOME_HAZARD_POOLS: Record<BiomeId, readonly HazardKind[]> = {
  lava: ['explosive', 'explosive', 'crate', 'poison', 'cryo'],
  ice: ['cryo', 'cryo', 'crate', 'explosive', 'poison'],
  toxic: ['poison', 'poison', 'crate', 'explosive', 'cryo'],
  tech: ['explosive', 'crate', 'cryo', 'poison'],
  void: ['explosive', 'crate', 'cryo', 'poison'],
};

export const FLOOR_DETAIL_VARIANTS: readonly FloorDetail['variant'][] = ['stone', 'stone', 'crack', 'speck'];

export const FLOOR_DETAIL_CONFIG = {
  count: 26,
  margin: 40,
  minSize: 10,
  maxSize: 26,
} as const;

export const OBSTACLE_SIZE_CHOICES = {
  widths: [66, 86, 108] as readonly number[],
  heights: [54, 72, 90] as readonly number[],
} as const;

export const DOOR_GEOMETRY = {
  doorSpan: 132,
  gateOverhang: 6,
  spawnOffsetVertical: 105,
  spawnOffsetHorizontal: 115,
  exclusionVerticalHalfW: 155,
  exclusionVerticalW: 310,
  exclusionVerticalH: 170,
  exclusionHorizontalHalfH: 155,
  exclusionHorizontalW: 190,
  exclusionHorizontalH: 310,
} as const;

export const ROOM_SHAPE_DIMENSIONS = {
  crossWidthRatio: 0.21,
  crossHeightRatio: 0.22,
  octagonalOuterW: 148,
  octagonalOuterH: 104,
  octagonalInnerW: 84,
  octagonalInnerH: 160,
  hourglassPinchW: 190,
  hourglassPinchH: 190,
  lWingTopLeftW: 280,
  lWingTopLeftH: 195,
  lWingBottomRightW: 250,
  lWingBottomRightH: 200,
  cathedralCornerW: 152,
  cathedralCornerH: 114,
  doorClearanceMargin: 18,
} as const;

export const BONUS_SANCTUARY_CONSTANTS = {
  spawnChance: 0.55,
  twoStationChance: 0.65,
  stationPool: ['gashapon', 'altar', 'obelisk'] as readonly ('gashapon' | 'altar' | 'obelisk')[],
  twoStationOffsets: [-155, 155] as readonly number[],
  threeStationOffsets: [-220, 0, 220] as readonly number[],
  gashapon: { radius: 34, cost: 45, usesLeft: 5 },
  altar: { radius: 36 },
  obelisk: { radius: 34, totalWaves: 3 },
  pillarSize: 58,
} as const;
