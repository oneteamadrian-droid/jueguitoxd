import type { BiomeId } from '../../core/types';

export const ASSET_MANIFEST_VERSION = 1 as const;

export const ASSET_TILE_SIZES = [16, 32, 64, 128] as const;

export type AssetTileSizePx = (typeof ASSET_TILE_SIZES)[number];

export const SPRITE_RENDER_MODES = ['sheet', 'compact_rig'] as const;

export type SpriteRenderMode = (typeof SPRITE_RENDER_MODES)[number];

export interface SpriteWeaponPivot {
  /** Normalized horizontal weapon anchor in [0, 1] relative to frameWidth. */
  readonly x: number;
  /** Normalized vertical weapon anchor in [0, 1] relative to frameHeight. */
  readonly y: number;
  /** Optional radial offset in source pixels along aim direction. */
  readonly offsetPx?: number;
  /** When true (default for compact_rig), weapon rotates smoothly across 360°. */
  readonly aim360?: boolean;
  /** Optional safe relative weapon sprite path (.png/.webp) for compact_rig mode. */
  readonly weaponPath?: string;
}

export const SPRITE_ANIMATION_STATES = [
  'idle',
  'run',
  'dash',
  'attack',
  'parry',
  'windup',
  'hurt',
  'death',
] as const;

export type SpriteAnimationState = (typeof SPRITE_ANIMATION_STATES)[number];

export type AssetBiomeScope = BiomeId | 'hub';

export const CANONICAL_VERTICAL_SLICE_SPRITESHEETS = [
  'player_default',
  'enemy_swarmer',
  'enemy_feinter',
  'enemy_sniper',
  'enemy_bulwark',
  'enemy_aegis_warden',
] as const;

export const CANONICAL_VERTICAL_SLICE_TILESETS = [
  'biome_tech_tileset',
  'city_hub_tileset',
] as const;

export interface SpriteAnimationClip {
  readonly row: number;
  readonly startFrame: number;
  readonly frameCount: number;
  readonly fps: number;
  readonly loop: boolean;
}

export interface SpriteSheetAssetEntry {
  readonly id: string;
  readonly path: string;
  readonly normalMap?: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly pivotX: number;
  /** Normalized vertical foot anchor in [0, 1] used to align sprite feet with 2.5D Y-sorting footY. */
  readonly pivotY: number;
  readonly renderMode?: SpriteRenderMode;
  readonly weaponPivot?: SpriteWeaponPivot;
  readonly placeholder: boolean;
  readonly fallbackState: SpriteAnimationState;
  readonly animations: Readonly<Partial<Record<SpriteAnimationState, SpriteAnimationClip>>>;
  readonly notes?: string;
}

export interface TilesetAssetEntry {
  readonly id: string;
  readonly biomeId: AssetBiomeScope;
  readonly path: string;
  readonly normalMap?: string;
  readonly tileSizePx: AssetTileSizePx;
  readonly columns: number;
  readonly rows: number;
  readonly placeholder: boolean;
  readonly notes?: string;
}

export interface LdtkMapAssetEntry {
  readonly id: string;
  readonly path: string;
  readonly biomeId?: AssetBiomeScope;
  readonly tilesetId?: string;
  readonly placeholder: boolean;
  readonly notes?: string;
}

export interface AssetManifest {
  readonly version: typeof ASSET_MANIFEST_VERSION;
  readonly basePath: string;
  readonly tileSizePx: AssetTileSizePx;
  readonly defaultPivotY: number;
  readonly spritesheets: Readonly<Record<string, SpriteSheetAssetEntry>>;
  readonly tilesets: Readonly<Record<string, TilesetAssetEntry>>;
  readonly ldtkMaps: Readonly<Record<string, LdtkMapAssetEntry>>;
}

export interface ResolvedSpriteClip {
  readonly clip: SpriteAnimationClip;
  readonly requestedState: SpriteAnimationState;
  readonly resolvedState: SpriteAnimationState;
  readonly usedFallbackState: boolean;
}

export interface ResolvedSpriteFrame {
  readonly sheetId: string;
  readonly requestedState: SpriteAnimationState;
  readonly resolvedState: SpriteAnimationState;
  readonly usedFallbackState: boolean;
  readonly frameIndex: number;
  readonly sourceX: number;
  readonly sourceY: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly pivotX: number;
  readonly pivotY: number;
  /** Distance in source pixels from top edge of frame to the grounded footY anchor. */
  readonly anchorOffsetY: number;
  readonly renderMode: SpriteRenderMode;
  readonly weaponPivot?: SpriteWeaponPivot;
  readonly isPlaceholder: boolean;
}

export type AssetRegistryStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export interface AssetManifestValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

export interface AssetManifestValidationResult {
  readonly valid: boolean;
  readonly manifest: AssetManifest | null;
  readonly errors: readonly AssetManifestValidationIssue[];
  readonly warnings: readonly AssetManifestValidationIssue[];
}
