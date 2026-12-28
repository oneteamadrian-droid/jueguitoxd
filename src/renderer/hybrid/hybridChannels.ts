/**
 * The canvases that go to the GPU next to the scene: normals, emission and the combat mask. Owns their surfaces and
 * their textures, and tells the filters when there is a new one.
 */
import { CanvasSource, Texture, type TextureSource } from 'pixi.js';
import type { BloomQuality } from '../../data/visualPalette';
import {
  createCombatMaskState,
  ensureCombatMaskSurface,
  renderCombatMaskFrame,
  type CombatMaskFrame,
} from './combatMaskPass';
import {
  clearRoomEmissiveBakeCache,
  createEmissiveBufferState,
  disposeEmissiveBufferState,
  ensureEmissiveBufferSurface,
  renderEmissiveBufferFrame,
  type EmissiveFrame,
} from './emissiveBufferPass';
import {
  clearRoomNormalMapBakeCache,
  createNormalBufferState,
  disposeNormalBufferState,
  ensureNormalBufferSurface,
  renderNormalBufferFrame,
} from './roomNormalMapBake';

export interface HybridChannelUsers {
  setNormalSource(source: TextureSource): void;
  setEmissiveTexture(texture: Texture): void;
  setCombatMask(source: TextureSource): void;
}

/** Straight RGB: these values are data, and their canvases are opaque. */
function createDataSource(resource: HTMLCanvasElement): CanvasSource {
  return new CanvasSource({ resource, resolution: 1, autoDensity: false, alphaMode: 'no-premultiply-alpha' });
}

export class HybridChannels {
  private readonly normal = createNormalBufferState();
  private readonly emissive = createEmissiveBufferState();
  private readonly mask = createCombatMaskState();
  private normalSource: CanvasSource | null = null;
  private emissiveSource: CanvasSource | null = null;
  private emissiveTexture: Texture | null = null;
  private maskSource: CanvasSource | null = null;

  constructor(private readonly users: HybridChannelUsers) {}

  /** Creates the surfaces the first time and follows the size of the viewport. Skips allocation on `'off'`. */
  public sync(viewportWidth: number, viewportHeight: number, quality: BloomQuality): void {
    if (quality === 'off') return;
    const normalResized = ensureNormalBufferSurface(this.normal, viewportWidth, viewportHeight, quality);
    if (this.normal.canvas && !this.normalSource) {
      this.normalSource = createDataSource(this.normal.canvas);
      this.users.setNormalSource(this.normalSource);
    } else if (normalResized) this.normalSource?.resize(this.normal.width, this.normal.height, 1);

    const emissiveResized = ensureEmissiveBufferSurface(this.emissive, viewportWidth, viewportHeight);
    if (this.emissive.canvas && !this.emissiveSource) {
      this.emissiveSource = new CanvasSource({ resource: this.emissive.canvas, resolution: 1, autoDensity: false });
      // Without `dynamic`, a sprite keeps the size that the texture had when it was assigned
      this.emissiveTexture = new Texture({ source: this.emissiveSource, dynamic: true });
      this.users.setEmissiveTexture(this.emissiveTexture);
    } else if (emissiveResized) this.emissiveSource?.resize(this.emissive.width, this.emissive.height, 1);

    const maskResized = ensureCombatMaskSurface(this.mask, viewportWidth, viewportHeight);
    const canvas = this.mask.mask?.canvas;
    if (canvas && !this.maskSource) {
      this.maskSource = createDataSource(canvas);
      this.users.setCombatMask(this.maskSource);
    } else if (canvas && maskResized) this.maskSource?.resize(canvas.width, canvas.height, 1);
  }

  /** Gives the filters these textures again after another world used them. */
  public rebind(): void {
    if (this.normalSource) this.users.setNormalSource(this.normalSource);
    if (this.emissiveTexture) this.users.setEmissiveTexture(this.emissiveTexture);
    if (this.maskSource) this.users.setCombatMask(this.maskSource);
  }

  /** Paints the three canvases. The scene has to be drawn already: they repeat its actors. */
  public paint(frame: EmissiveFrame & CombatMaskFrame): void {
    const { world, camera, cameraView, viewportWidth, viewportHeight, quality, isHub } = frame;
    renderNormalBufferFrame(this.normal, world, camera, viewportWidth, viewportHeight, quality, isHub, cameraView);
    renderEmissiveBufferFrame(this.emissive, frame);
    renderCombatMaskFrame(this.mask, frame);
  }

  public upload(): void {
    this.normalSource?.update();
    this.emissiveSource?.update();
    this.maskSource?.update();
  }

  public clearRoomCaches(): void {
    clearRoomNormalMapBakeCache();
    clearRoomEmissiveBakeCache();
  }

  /** Rebinds filters to safe fallback sources before destroying any TextureSource. `sync` can create them again. */
  public release(): void {
    this.users.setNormalSource(Texture.WHITE.source);
    this.users.setEmissiveTexture(Texture.EMPTY);
    this.users.setCombatMask(Texture.EMPTY.source);
    this.normalSource?.destroy();
    this.emissiveTexture?.destroy(false);
    this.emissiveSource?.destroy();
    this.maskSource?.destroy();
    this.normalSource = this.emissiveTexture = this.emissiveSource = this.maskSource = null;
    disposeNormalBufferState(this.normal);
    disposeEmissiveBufferState(this.emissive);
    this.mask.mask = this.mask.flat = null;
  }
}
