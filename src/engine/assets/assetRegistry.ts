import type {
  AssetManifest,
  AssetManifestValidationIssue,
  AssetRegistryStatus,
  LdtkMapAssetEntry,
  ResolvedSpriteFrame,
  SpriteAnimationState,
  SpriteSheetAssetEntry,
  TilesetAssetEntry,
} from './assetManifestTypes';
import {
  computeSpriteDrawTopY,
  createEmptyFallbackManifest,
  resolveManifestAssetUrl,
  resolveSpriteFrameAtTime,
  validateAssetManifest,
} from './assetManifestValidator';

export interface LoadedImageAsset {
  readonly width: number;
  readonly height: number;
  readonly source: unknown;
}

export type AssetImageLoader = (url: string) => Promise<LoadedImageAsset>;

export interface AssetRegistryLoadResult {
  readonly status: AssetRegistryStatus;
  readonly manifest: AssetManifest;
  readonly errors: readonly AssetManifestValidationIssue[];
  readonly warnings: readonly AssetManifestValidationIssue[];
  readonly errorMessage: string | null;
}

export interface AssetPreloadReport {
  readonly loaded: readonly string[];
  readonly skippedPlaceholders: readonly string[];
  readonly failed: readonly string[];
}

export type FetchLike = (input: string) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}>;

function defaultBrowserImageLoader(url: string): Promise<LoadedImageAsset> {
  if (typeof Image === 'undefined') {
    return Promise.reject(new Error('image_constructor_unavailable'));
  }
  return new Promise<LoadedImageAsset>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        source: img,
      });
    };
    img.onerror = () => {
      reject(new Error(`failed_to_load_image:${url}`));
    };
    img.src = url;
  });
}

/**
 * Headless-safe asynchronous asset manifest & sprite frame registry.
 * Never mutates simulation RNG and degrades cleanly to `'fallback'` mode
 * in Node tests or when network/manifest assets are unavailable.
 */
export class AssetRegistry {
  private _status: AssetRegistryStatus = 'idle';
  private _manifest: AssetManifest = createEmptyFallbackManifest();
  private _lastError: string | null = null;
  private _validationErrors: readonly AssetManifestValidationIssue[] = [];
  private _validationWarnings: readonly AssetManifestValidationIssue[] = [];
  private readonly loadedImages = new Map<string, LoadedImageAsset>();

  public get status(): AssetRegistryStatus {
    return this._status;
  }

  public get manifest(): AssetManifest {
    return this._manifest;
  }

  public get lastError(): string | null {
    return this._lastError;
  }

  public get validationErrors(): readonly AssetManifestValidationIssue[] {
    return this._validationErrors;
  }

  public get validationWarnings(): readonly AssetManifestValidationIssue[] {
    return this._validationWarnings;
  }

  /** Synchronously validates and registers an already-parsed manifest object. */
  public loadManifestFromData(raw: unknown): AssetRegistryLoadResult {
    const result = validateAssetManifest(raw);
    this._validationErrors = result.errors;
    this._validationWarnings = result.warnings;

    if (!result.valid || !result.manifest) {
      this._manifest = createEmptyFallbackManifest();
      this._status = 'fallback';
      this._lastError = result.errors[0]?.message ?? 'invalid_manifest';
      this.loadedImages.clear();
      return {
        status: this._status,
        manifest: this._manifest,
        errors: this._validationErrors,
        warnings: this._validationWarnings,
        errorMessage: this._lastError,
      };
    }

    this._manifest = result.manifest;
    this._status = 'ready';
    this._lastError = null;
    this.loadedImages.clear();
    return {
      status: this._status,
      manifest: this._manifest,
      errors: this._validationErrors,
      warnings: this._validationWarnings,
      errorMessage: null,
    };
  }

  /**
   * Asynchronously fetches, validates, and registers `public/assets/manifest.json`.
   * Safely transitions to `'fallback'` without throwing in headless/offline contexts.
   */
  public async loadManifest(
    url = './assets/manifest.json',
    fetcher?: FetchLike,
  ): Promise<AssetRegistryLoadResult> {
    this._status = 'loading';
    const fetchFn: FetchLike | undefined =
      fetcher ?? (typeof fetch === 'function' ? (fetch as FetchLike) : undefined);

    if (!fetchFn) {
      return this.enterFallback('fetch_unavailable');
    }

    try {
      const response = await fetchFn(url);
      if (!response.ok) {
        return this.enterFallback(`manifest_http_${response.status}`);
      }
      const parsed: unknown = await response.json();
      return this.loadManifestFromData(parsed);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'manifest_fetch_failed';
      return this.enterFallback(reason);
    }
  }

  public getSpriteSheet(sheetId: string): SpriteSheetAssetEntry | null {
    return this._manifest.spritesheets[sheetId] ?? null;
  }

  public getTileset(tilesetId: string): TilesetAssetEntry | null {
    return this._manifest.tilesets[tilesetId] ?? null;
  }

  public getLdtkMap(mapId: string): LdtkMapAssetEntry | null {
    return this._manifest.ldtkMaps[mapId] ?? null;
  }

  public getLoadedImage(assetKey: string): LoadedImageAsset | null {
    return this.loadedImages.get(assetKey) ?? null;
  }

  public isSlotRenderableAsImage(sheetId: string): boolean {
    const sheet = this.getSpriteSheet(sheetId);
    if (!sheet || sheet.placeholder || this._status !== 'ready') return false;
    return this.loadedImages.has(`sprite:${sheetId}`);
  }

  /**
   * Pure deterministic frame resolution by animation state and elapsed seconds.
   * Supports an optional `fallbackSheetId` if the primary slot is not declared.
   */
  public resolveSpriteFrame(
    sheetId: string,
    state: SpriteAnimationState,
    elapsedSeconds: number,
    fallbackSheetId?: string,
  ): ResolvedSpriteFrame | null {
    const sheet =
      this.getSpriteSheet(sheetId) ??
      (fallbackSheetId ? this.getSpriteSheet(fallbackSheetId) : null);
    if (!sheet) return null;
    return resolveSpriteFrameAtTime(sheet, state, elapsedSeconds);
  }

  /** Computes top Y draw coordinate aligning a spritesheet slot's foot pivot to `footY`. */
  public computeSpriteDrawTopY(sheetId: string, footY: number, scale = 1): number | null {
    const sheet = this.getSpriteSheet(sheetId);
    if (!sheet) return null;
    return computeSpriteDrawTopY(footY, sheet.frameHeight, sheet.pivotY, scale);
  }

  /**
   * Preloads non-placeholder images declared in the manifest (spritesheets, tilesets, normalMaps).
   * Skips `placeholder: true` entries by default so missing PNGs never cause 404 console spam.
   */
  public async preloadTextures(options?: {
    readonly includePlaceholders?: boolean;
    readonly imageLoader?: AssetImageLoader;
  }): Promise<AssetPreloadReport> {
    const loaded: string[] = [];
    const skippedPlaceholders: string[] = [];
    const failed: string[] = [];

    if (this._status !== 'ready') {
      return { loaded, skippedPlaceholders, failed };
    }

    const includePlaceholders = options?.includePlaceholders ?? false;
    const loader = options?.imageLoader ?? defaultBrowserImageLoader;

    const tasks: Array<{ key: string; url: string; placeholder: boolean }> = [];
    for (const sheet of Object.values(this._manifest.spritesheets)) {
      tasks.push({
        key: `sprite:${sheet.id}`,
        url: resolveManifestAssetUrl(this._manifest.basePath, sheet.path),
        placeholder: sheet.placeholder,
      });
      if (sheet.normalMap) {
        tasks.push({
          key: `sprite_normal:${sheet.id}`,
          url: resolveManifestAssetUrl(this._manifest.basePath, sheet.normalMap),
          placeholder: sheet.placeholder,
        });
      }
      if (sheet.weaponPivot?.weaponPath) {
        tasks.push({
          key: `sprite_weapon:${sheet.id}`,
          url: resolveManifestAssetUrl(this._manifest.basePath, sheet.weaponPivot.weaponPath),
          placeholder: sheet.placeholder,
        });
      }
    }
    for (const tileset of Object.values(this._manifest.tilesets)) {
      tasks.push({
        key: `tileset:${tileset.id}`,
        url: resolveManifestAssetUrl(this._manifest.basePath, tileset.path),
        placeholder: tileset.placeholder,
      });
      if (tileset.normalMap) {
        tasks.push({
          key: `tileset_normal:${tileset.id}`,
          url: resolveManifestAssetUrl(this._manifest.basePath, tileset.normalMap),
          placeholder: tileset.placeholder,
        });
      }
    }

    for (const task of tasks) {
      if (task.placeholder && !includePlaceholders) {
        skippedPlaceholders.push(task.key);
        continue;
      }
      try {
        const asset = await loader(task.url);
        this.loadedImages.set(task.key, asset);
        loaded.push(task.key);
      } catch {
        failed.push(task.key);
      }
    }

    return { loaded, skippedPlaceholders, failed };
  }

  public reset(): void {
    this._status = 'idle';
    this._manifest = createEmptyFallbackManifest();
    this._lastError = null;
    this._validationErrors = [];
    this._validationWarnings = [];
    this.loadedImages.clear();
  }

  private enterFallback(reason: string): AssetRegistryLoadResult {
    this._manifest = createEmptyFallbackManifest();
    this._status = 'fallback';
    this._lastError = reason;
    this._validationErrors = [];
    this._validationWarnings = [];
    this.loadedImages.clear();
    return {
      status: this._status,
      manifest: this._manifest,
      errors: this._validationErrors,
      warnings: this._validationWarnings,
      errorMessage: this._lastError,
    };
  }
}

export const defaultAssetRegistry = new AssetRegistry();
