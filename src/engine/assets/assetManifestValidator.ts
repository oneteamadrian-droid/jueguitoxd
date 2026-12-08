import {
  ASSET_MANIFEST_VERSION,
  SPRITE_ANIMATION_STATES,
  type AssetBiomeScope,
  type AssetManifest,
  type AssetManifestValidationIssue,
  type AssetManifestValidationResult,
  type AssetTileSizePx,
  type LdtkMapAssetEntry,
  type ResolvedSpriteClip,
  type ResolvedSpriteFrame,
  type SpriteAnimationClip,
  type SpriteAnimationState,
  type SpriteRenderMode,
  type SpriteSheetAssetEntry,
  type SpriteWeaponPivot,
  type TilesetAssetEntry,
} from './assetManifestTypes';

const VALID_ANIM_STATES = new Set<string>(SPRITE_ANIMATION_STATES);
const VALID_BIOME_SCOPES = new Set<string>(['tech', 'lava', 'ice', 'toxic', 'void', 'hub']);
const SAFE_SLOT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const SAFE_RELATIVE_PATH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,255}$/;
const IMAGE_EXT_RE = /\.(png|webp)$/i;
const LDTK_EXT_RE = /\.(ldtk|json)$/i;
const MAX_FRAME_DIM_PX = 4096;
const MAX_FPS = 240;

type IssueList = AssetManifestValidationIssue[];

function fail(list: IssueList, path: string, code: string, message: string): false {
  list.push({ path, code, message });
  return false;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const isPositiveInt = (v: unknown, max = 100000): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= max;

const isNonNegativeInt = (v: unknown, max = 100000): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

const isNormalizedUnit = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

const isTileSizePx = (v: unknown): v is AssetTileSizePx =>
  v === 16 || v === 32 || v === 64 || v === 128;
const isSpriteRenderMode = (v: unknown): v is SpriteRenderMode =>
  v === 'sheet' || v === 'compact_rig';
const isBiomeScope = (v: unknown): v is AssetBiomeScope =>
  typeof v === 'string' && VALID_BIOME_SCOPES.has(v);
const isAnimationState = (v: unknown): v is SpriteAnimationState =>
  typeof v === 'string' && VALID_ANIM_STATES.has(v);

/**
 * Strictly validates that an asset path is relative, local, and free of traversal,
 * external schemes, drive prefixes, backslashes, or encoded path segments.
 */
export function isSafeRelativeAssetPath(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed !== raw || trimmed.length > 256) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || trimmed.includes('\\')) return false;
  if (trimmed.includes('://') || trimmed.includes(':') || trimmed.includes('?') || trimmed.includes('#')) {
    return false;
  }
  if (trimmed.includes('//') || /%2e|%2f|%5c/i.test(trimmed)) return false;
  if (!SAFE_RELATIVE_PATH_RE.test(trimmed)) return false;
  const segments = trimmed.split('/');
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.length === 0 || seg === '.' || seg === '..') return false;
  }
  return true;
}

/** Builds a normalized browser-safe relative URL from validated manifest basePath + entry path. */
export function resolveManifestAssetUrl(basePath: string, relativePath: string): string {
  if (!isSafeRelativeAssetPath(basePath) || !isSafeRelativeAssetPath(relativePath)) {
    throw new Error(`Unsafe asset path rejected: base="${basePath}", path="${relativePath}"`);
  }
  return `./${basePath.replace(/\/+$/, '')}/${relativePath}`;
}

export function createEmptyFallbackManifest(): AssetManifest {
  return {
    version: ASSET_MANIFEST_VERSION,
    basePath: 'assets',
    tileSizePx: 32,
    defaultPivotY: 0.85,
    spritesheets: {},
    tilesets: {},
    ldtkMaps: {},
  };
}

function validateEntryHeader(
  section: string,
  key: string,
  raw: unknown,
  extRe: RegExp,
  errors: IssueList,
): { obj: Record<string, unknown>; ok: boolean } | null {
  const p = `${section}.${key}`;
  if (!SAFE_SLOT_ID_RE.test(key)) {
    fail(errors, p, 'invalid_slot_id', `Invalid ${section} slot id "${key}"`);
    return null;
  }
  if (!isPlainObject(raw)) {
    fail(errors, p, 'invalid_entry', `${section} entry must be an object`);
    return null;
  }
  let ok = true;
  if ((raw.id === undefined ? key : raw.id) !== key) {
    ok = fail(errors, `${p}.id`, 'id_mismatch', `Entry id must match key "${key}"`);
  }
  if (!isSafeRelativeAssetPath(raw.path) || !extRe.test(raw.path)) {
    ok = fail(errors, `${p}.path`, 'unsafe_asset_path', 'Asset path must be a safe relative path without traversal or URLs');
  }
  return { obj: raw, ok };
}

function validateAnimationClip(raw: unknown, p: string, errors: IssueList): SpriteAnimationClip | null {
  if (!isPlainObject(raw)) {
    fail(errors, p, 'invalid_clip', 'Animation clip must be an object');
    return null;
  }
  const startFrame = raw.startFrame === undefined ? 0 : raw.startFrame;
  const loop = raw.loop === undefined ? true : raw.loop;
  let ok = true;
  if (!isNonNegativeInt(raw.row, 1024)) ok = fail(errors, `${p}.row`, 'invalid_row', 'row must be an integer >= 0');
  if (!isNonNegativeInt(startFrame, 1024)) ok = fail(errors, `${p}.startFrame`, 'invalid_start_frame', 'startFrame must be an integer >= 0');
  if (!isPositiveInt(raw.frameCount, 1024)) ok = fail(errors, `${p}.frameCount`, 'invalid_frame_count', 'frameCount must be an integer > 0');
  if (typeof raw.fps !== 'number' || !Number.isFinite(raw.fps) || raw.fps <= 0 || raw.fps > MAX_FPS) {
    ok = fail(errors, `${p}.fps`, 'invalid_fps', `fps must be a finite number in (0, ${MAX_FPS}]`);
  }
  if (typeof loop !== 'boolean') ok = fail(errors, `${p}.loop`, 'invalid_loop', 'loop must be a boolean');
  if (!ok) return null;

  return {
    row: raw.row as number,
    startFrame: startFrame as number,
    frameCount: raw.frameCount as number,
    fps: raw.fps as number,
    loop: loop as boolean,
  };
}

function validateWeaponPivot(raw: unknown, p: string, errors: IssueList): SpriteWeaponPivot | null {
  if (!isPlainObject(raw)) {
    fail(errors, p, 'invalid_weapon_pivot', 'weaponPivot must be an object');
    return null;
  }
  let ok = true;
  if (!isNormalizedUnit(raw.x)) ok = fail(errors, `${p}.x`, 'invalid_weapon_pivot_x', 'weaponPivot.x must be in [0, 1]');
  if (!isNormalizedUnit(raw.y)) ok = fail(errors, `${p}.y`, 'invalid_weapon_pivot_y', 'weaponPivot.y must be in [0, 1]');
  if (raw.offsetPx !== undefined && (typeof raw.offsetPx !== 'number' || !Number.isFinite(raw.offsetPx) || Math.abs(raw.offsetPx) > 512)) {
    ok = fail(errors, `${p}.offsetPx`, 'invalid_weapon_pivot_offset', 'weaponPivot.offsetPx must be finite in [-512, 512]');
  }
  if (raw.aim360 !== undefined && typeof raw.aim360 !== 'boolean') {
    ok = fail(errors, `${p}.aim360`, 'invalid_weapon_pivot_aim360', 'weaponPivot.aim360 must be a boolean');
  }
  if (raw.weaponPath !== undefined && (!isSafeRelativeAssetPath(raw.weaponPath) || !IMAGE_EXT_RE.test(raw.weaponPath))) {
    ok = fail(errors, `${p}.weaponPath`, 'unsafe_weapon_path', 'weaponPath must be a safe relative .png/.webp path');
  }
  if (!ok) return null;
  return {
    x: raw.x as number,
    y: raw.y as number,
    ...(typeof raw.offsetPx === 'number' ? { offsetPx: raw.offsetPx } : {}),
    aim360: raw.aim360 === undefined ? true : (raw.aim360 as boolean),
    ...(typeof raw.weaponPath === 'string' ? { weaponPath: raw.weaponPath } : {}),
  };
}

function validateSpriteSheetEntry(
  key: string,
  raw: unknown,
  defaultPivotY: number,
  errors: IssueList,
  warnings: IssueList,
): SpriteSheetAssetEntry | null {
  const header = validateEntryHeader('spritesheets', key, raw, IMAGE_EXT_RE, errors);
  if (!header) return null;
  const { obj } = header;
  let ok = header.ok;
  const p = `spritesheets.${key}`;

  let normalMap: string | undefined;
  if (obj.normalMap !== undefined) {
    if (!isSafeRelativeAssetPath(obj.normalMap) || !IMAGE_EXT_RE.test(obj.normalMap)) {
      ok = fail(errors, `${p}.normalMap`, 'unsafe_normal_map_path', 'normalMap must be a safe relative .png/.webp path');
    } else {
      normalMap = obj.normalMap;
    }
  }
  if (!isPositiveInt(obj.frameWidth, MAX_FRAME_DIM_PX)) ok = fail(errors, `${p}.frameWidth`, 'invalid_frame_width', 'frameWidth must be a positive integer');
  if (!isPositiveInt(obj.frameHeight, MAX_FRAME_DIM_PX)) ok = fail(errors, `${p}.frameHeight`, 'invalid_frame_height', 'frameHeight must be a positive integer');
  const pivotX = obj.pivotX === undefined ? 0.5 : obj.pivotX;
  const pivotY = obj.pivotY === undefined ? defaultPivotY : obj.pivotY;
  if (!isNormalizedUnit(pivotX)) ok = fail(errors, `${p}.pivotX`, 'invalid_pivot_x', 'pivotX must be in [0, 1]');
  if (!isNormalizedUnit(pivotY)) ok = fail(errors, `${p}.pivotY`, 'invalid_pivot_y', 'pivotY must be in [0, 1]');
  let renderMode: SpriteRenderMode | undefined;
  if (obj.renderMode !== undefined) {
    if (!isSpriteRenderMode(obj.renderMode)) ok = fail(errors, `${p}.renderMode`, 'invalid_render_mode', 'renderMode must be "sheet" or "compact_rig"');
    else renderMode = obj.renderMode;
  }
  let weaponPivot: SpriteWeaponPivot | undefined;
  if (obj.weaponPivot !== undefined) {
    const parsedPivot = validateWeaponPivot(obj.weaponPivot, `${p}.weaponPivot`, errors);
    if (parsedPivot) weaponPivot = parsedPivot;
    else ok = false;
  }
  if (typeof obj.placeholder !== 'boolean') ok = fail(errors, `${p}.placeholder`, 'invalid_placeholder', 'placeholder must be a boolean');

  const animations: Partial<Record<SpriteAnimationState, SpriteAnimationClip>> = {};
  if (!isPlainObject(obj.animations)) {
    ok = fail(errors, `${p}.animations`, 'invalid_animations', 'animations must be an object with at least one clip');
  } else {
    const animKeys = Object.keys(obj.animations);
    if (animKeys.length === 0) ok = fail(errors, `${p}.animations`, 'empty_animations', 'animations must contain at least one clip');
    for (const animKey of animKeys) {
      if (!isAnimationState(animKey)) {
        ok = fail(errors, `${p}.animations.${animKey}`, 'unknown_animation_state', `Unknown state "${animKey}"`);
        continue;
      }
      const clip = validateAnimationClip(obj.animations[animKey], `${p}.animations.${animKey}`, errors);
      if (clip) animations[animKey] = clip;
      else ok = false;
    }
  }

  let fallbackState: SpriteAnimationState = 'idle';
  if (obj.fallbackState !== undefined) {
    if (!isAnimationState(obj.fallbackState)) ok = fail(errors, `${p}.fallbackState`, 'invalid_fallback_state', 'Invalid fallbackState');
    else fallbackState = obj.fallbackState;
  } else if (!animations.idle) {
    const first = SPRITE_ANIMATION_STATES.find((s) => Boolean(animations[s]));
    if (first) {
      fallbackState = first;
      warnings.push({ path: `${p}.animations.idle`, code: 'missing_idle_clip', message: `Missing "idle"; fallback to "${first}"` });
    }
  }

  if (!ok) return null;
  return {
    id: key,
    path: obj.path as string,
    ...(normalMap ? { normalMap } : {}),
    frameWidth: obj.frameWidth as number,
    frameHeight: obj.frameHeight as number,
    pivotX: pivotX as number,
    pivotY: pivotY as number,
    ...(renderMode ? { renderMode } : {}),
    ...(weaponPivot ? { weaponPivot } : {}),
    placeholder: obj.placeholder as boolean,
    fallbackState,
    animations,
    ...(typeof obj.notes === 'string' ? { notes: obj.notes } : {}),
  };
}

function validateTilesetEntry(
  key: string,
  raw: unknown,
  defaultTileSizePx: AssetTileSizePx,
  errors: IssueList,
): TilesetAssetEntry | null {
  const header = validateEntryHeader('tilesets', key, raw, IMAGE_EXT_RE, errors);
  if (!header) return null;
  const { obj } = header;
  let ok = header.ok;
  const p = `tilesets.${key}`;

  if (!isBiomeScope(obj.biomeId)) ok = fail(errors, `${p}.biomeId`, 'invalid_biome_id', 'Invalid biomeId');
  let normalMap: string | undefined;
  if (obj.normalMap !== undefined) {
    if (!isSafeRelativeAssetPath(obj.normalMap) || !IMAGE_EXT_RE.test(obj.normalMap)) {
      ok = fail(errors, `${p}.normalMap`, 'unsafe_normal_map_path', 'normalMap must be a safe relative .png/.webp path');
    } else {
      normalMap = obj.normalMap;
    }
  }
  const tileSizePx = obj.tileSizePx === undefined ? defaultTileSizePx : obj.tileSizePx;
  if (!isTileSizePx(tileSizePx)) ok = fail(errors, `${p}.tileSizePx`, 'invalid_tile_size', 'tileSizePx must be 16, 32, 64, or 128');
  if (!isPositiveInt(obj.columns, 1024)) ok = fail(errors, `${p}.columns`, 'invalid_columns', 'columns must be a positive integer');
  if (!isPositiveInt(obj.rows, 1024)) ok = fail(errors, `${p}.rows`, 'invalid_rows', 'rows must be a positive integer');
  if (typeof obj.placeholder !== 'boolean') ok = fail(errors, `${p}.placeholder`, 'invalid_placeholder', 'placeholder must be a boolean');
  if (!ok) return null;

  return {
    id: key,
    biomeId: obj.biomeId as AssetBiomeScope,
    path: obj.path as string,
    ...(normalMap ? { normalMap } : {}),
    tileSizePx: tileSizePx as AssetTileSizePx,
    columns: obj.columns as number,
    rows: obj.rows as number,
    placeholder: obj.placeholder as boolean,
    ...(typeof obj.notes === 'string' ? { notes: obj.notes } : {}),
  };
}

function validateLdtkMapEntry(
  key: string,
  raw: unknown,
  tilesets: Record<string, TilesetAssetEntry>,
  errors: IssueList,
  warnings: IssueList,
): LdtkMapAssetEntry | null {
  const header = validateEntryHeader('ldtkMaps', key, raw, LDTK_EXT_RE, errors);
  if (!header) return null;
  const { obj } = header;
  let ok = header.ok;
  const p = `ldtkMaps.${key}`;

  if (obj.biomeId !== undefined && !isBiomeScope(obj.biomeId)) {
    ok = fail(errors, `${p}.biomeId`, 'invalid_biome_id', 'Invalid biomeId');
  }
  if (obj.tilesetId !== undefined) {
    if (typeof obj.tilesetId !== 'string' || !SAFE_SLOT_ID_RE.test(obj.tilesetId)) {
      ok = fail(errors, `${p}.tilesetId`, 'invalid_tileset_id', 'Invalid tilesetId');
    } else if (!tilesets[obj.tilesetId]) {
      warnings.push({ path: `${p}.tilesetId`, code: 'unknown_tileset_ref', message: `Tileset "${obj.tilesetId}" not found` });
    }
  }
  const placeholder = obj.placeholder === undefined ? true : obj.placeholder;
  if (typeof placeholder !== 'boolean') ok = fail(errors, `${p}.placeholder`, 'invalid_placeholder', 'placeholder must be a boolean');
  if (!ok) return null;

  return {
    id: key,
    path: obj.path as string,
    ...(obj.biomeId !== undefined ? { biomeId: obj.biomeId as AssetBiomeScope } : {}),
    ...(typeof obj.tilesetId === 'string' ? { tilesetId: obj.tilesetId } : {}),
    placeholder: placeholder as boolean,
    ...(typeof obj.notes === 'string' ? { notes: obj.notes } : {}),
  };
}

/** Pure headless-safe validator & sanitizer for `public/assets/manifest.json`. */
export function validateAssetManifest(raw: unknown): AssetManifestValidationResult {
  const errors: IssueList = [];
  const warnings: IssueList = [];

  if (!isPlainObject(raw)) {
    fail(errors, '$', 'invalid_root', 'Asset manifest root must be a JSON object');
    return { valid: false, manifest: null, errors, warnings };
  }
  if (raw.version !== ASSET_MANIFEST_VERSION) {
    fail(errors, 'version', 'unsupported_version', `Manifest version must be ${ASSET_MANIFEST_VERSION}`);
  }
  const basePath = raw.basePath === undefined ? 'assets' : raw.basePath;
  if (!isSafeRelativeAssetPath(basePath)) fail(errors, 'basePath', 'unsafe_base_path', 'basePath must be a safe relative path');
  if (!isTileSizePx(raw.tileSizePx)) fail(errors, 'tileSizePx', 'invalid_tile_size', 'tileSizePx must be 16, 32, 64, or 128');
  const defaultPivotY = raw.defaultPivotY === undefined ? 0.85 : raw.defaultPivotY;
  if (!isNormalizedUnit(defaultPivotY)) fail(errors, 'defaultPivotY', 'invalid_default_pivot_y', 'defaultPivotY must be in [0, 1]');

  const spritesheets: Record<string, SpriteSheetAssetEntry> = {};
  if (!isPlainObject(raw.spritesheets)) {
    fail(errors, 'spritesheets', 'invalid_spritesheets', 'spritesheets must be an object');
  } else {
    const safePivot = isNormalizedUnit(defaultPivotY) ? defaultPivotY : 0.85;
    for (const key of Object.keys(raw.spritesheets)) {
      const entry = validateSpriteSheetEntry(key, raw.spritesheets[key], safePivot, errors, warnings);
      if (entry) spritesheets[key] = entry;
    }
  }

  const tilesets: Record<string, TilesetAssetEntry> = {};
  if (!isPlainObject(raw.tilesets)) {
    fail(errors, 'tilesets', 'invalid_tilesets', 'tilesets must be an object');
  } else {
    const safeTileSize: AssetTileSizePx = isTileSizePx(raw.tileSizePx) ? raw.tileSizePx : 32;
    for (const key of Object.keys(raw.tilesets)) {
      const entry = validateTilesetEntry(key, raw.tilesets[key], safeTileSize, errors);
      if (entry) tilesets[key] = entry;
    }
  }

  const ldtkMaps: Record<string, LdtkMapAssetEntry> = {};
  if (raw.ldtkMaps !== undefined) {
    if (!isPlainObject(raw.ldtkMaps)) {
      fail(errors, 'ldtkMaps', 'invalid_ldtk_maps', 'ldtkMaps must be an object when provided');
    } else {
      for (const key of Object.keys(raw.ldtkMaps)) {
        const entry = validateLdtkMapEntry(key, raw.ldtkMaps[key], tilesets, errors, warnings);
        if (entry) ldtkMaps[key] = entry;
      }
    }
  }

  if (errors.length > 0) return { valid: false, manifest: null, errors, warnings };
  return {
    valid: true,
    manifest: {
      version: ASSET_MANIFEST_VERSION,
      basePath: basePath as string,
      tileSizePx: raw.tileSizePx as AssetTileSizePx,
      defaultPivotY: defaultPivotY as number,
      spritesheets,
      tilesets,
      ldtkMaps,
    },
    errors,
    warnings,
  };
}

/** Deterministically resolves an animation clip for a state, falling back cleanly if absent. */
export function resolveSpriteAnimationClip(
  sheet: SpriteSheetAssetEntry,
  requestedState: SpriteAnimationState,
): ResolvedSpriteClip | null {
  const exact = sheet.animations[requestedState];
  if (exact) return { clip: exact, requestedState, resolvedState: requestedState, usedFallbackState: false };

  const fallback = sheet.animations[sheet.fallbackState];
  if (fallback) return { clip: fallback, requestedState, resolvedState: sheet.fallbackState, usedFallbackState: true };

  if (sheet.animations.idle) {
    return { clip: sheet.animations.idle, requestedState, resolvedState: 'idle', usedFallbackState: true };
  }
  for (let i = 0; i < SPRITE_ANIMATION_STATES.length; i++) {
    const candidate = SPRITE_ANIMATION_STATES[i];
    const clip = sheet.animations[candidate];
    if (clip) return { clip, requestedState, resolvedState: candidate, usedFallbackState: true };
  }
  return null;
}

/** Computes pixel distance from top of sprite frame to its 2.5D grounded footY pivot. */
export function computeSpriteAnchorOffsetY(frameHeight: number, pivotY: number): number {
  return frameHeight * pivotY;
}

/** Computes top Y draw coordinate so the sprite's foot pivot lands exactly on world `footY`. */
export function computeSpriteDrawTopY(footY: number, frameHeight: number, pivotY: number, scale = 1): number {
  return footY - computeSpriteAnchorOffsetY(frameHeight, pivotY) * scale;
}

/**
 * Pure deterministic frame lookup for a spritesheet clip at `elapsedSeconds`.
 * Zero RNG access and zero DOM dependencies.
 */
export function resolveSpriteFrameAtTime(
  sheet: SpriteSheetAssetEntry,
  requestedState: SpriteAnimationState,
  elapsedSeconds: number,
): ResolvedSpriteFrame | null {
  const resolved = resolveSpriteAnimationClip(sheet, requestedState);
  if (!resolved) return null;

  const { clip, resolvedState, usedFallbackState } = resolved;
  const safeTime = Number.isFinite(elapsedSeconds) && elapsedSeconds > 0 ? elapsedSeconds : 0;
  const rawFrame = Math.floor(safeTime * clip.fps);
  const frameIndex = clip.loop ? rawFrame % clip.frameCount : Math.min(clip.frameCount - 1, rawFrame);
  const column = clip.startFrame + frameIndex;

  return {
    sheetId: sheet.id,
    requestedState,
    resolvedState,
    usedFallbackState,
    frameIndex,
    sourceX: column * sheet.frameWidth,
    sourceY: clip.row * sheet.frameHeight,
    frameWidth: sheet.frameWidth,
    frameHeight: sheet.frameHeight,
    pivotX: sheet.pivotX,
    pivotY: sheet.pivotY,
    anchorOffsetY: computeSpriteAnchorOffsetY(sheet.frameHeight, sheet.pivotY),
    renderMode: sheet.renderMode ?? 'sheet',
    ...(sheet.weaponPivot ? { weaponPivot: sheet.weaponPivot } : {}),
    isPlaceholder: sheet.placeholder,
  };
}
