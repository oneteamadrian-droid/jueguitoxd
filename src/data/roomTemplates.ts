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
  l_wing: 'brutalism',
  t_hall: 'futurism',
  cross: 'steampunk',
  gallery: 'y2k',
  octagonal: 'brutalism',
  hourglass: 'nanopunk',
  cathedral: 'gothic',
};

export const ALL_DROP_WEAPONS: readonly WeaponId[] = ['shotgun', 'sniper', 'plasma', 'rocket', 'stinger', 'flick'];

export const EXIT_DIRECTIONS: readonly ExitDirection[] = ['north', 'east', 'west', 'south'];

export const NON_BOSS_SHAPES: readonly RoomShape[] = ['l_wing', 't_hall', 'cross', 'gallery'];

/** Real world dimensions per architecture (1360x880 to 1680x1040) requiring dynamic camera pan. */
export const ROOM_SHAPE_SIZES: Record<RoomShape, { readonly width: number; readonly height: number }> = {
  l_wing: { width: 1520, height: 960 },
  t_hall: { width: 1560, height: 980 },
  cross: { width: 1500, height: 960 },
  gallery: { width: 1660, height: 880 },
  cathedral: { width: 1680, height: 1040 },
  octagonal: { width: 1440, height: 920 },
  hourglass: { width: 1480, height: 920 },
};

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
  count: 34,
  margin: 44,
  minSize: 10,
  maxSize: 28,
} as const;

export const OBSTACLE_SIZE_CHOICES = {
  widths: [70, 92, 114] as readonly number[],
  heights: [58, 76, 94] as readonly number[],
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
  crossWidthRatio: 0.24,
  crossHeightRatio: 0.25,
  galleryCornerW: 168,
  galleryCornerH: 122,
  bossOctagonOuterW: 240,
  bossOctagonOuterH: 136,
  bossOctagonInnerW: 136,
  bossOctagonInnerH: 236,
  octagonalOuterW: 186,
  octagonalOuterH: 118,
  octagonalInnerW: 108,
  octagonalInnerH: 188,
  hourglassPinchW: 215,
  hourglassPinchH: 215,
  doorClearanceMargin: 24,
} as const;

export const BONUS_SANCTUARY_CONSTANTS = {
  spawnChance: 0.55,
  twoStationChance: 0.65,
  stationPool: ['gashapon', 'altar', 'obelisk'] as readonly ('gashapon' | 'altar' | 'obelisk')[],
  twoStationOffsets: [-170, 170] as readonly number[],
  threeStationOffsets: [-240, 0, 240] as readonly number[],
  gashapon: { radius: 34, cost: 45, usesLeft: 5 },
  altar: { radius: 36 },
  obelisk: { radius: 34, totalWaves: 3 },
  pillarSize: 64,
} as const;
