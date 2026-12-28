/**
 * The world of a fight drawn by the GPU: the scene and its normal, emission and mask channels, with no canvas uploaded
 * per frame. The layers paint on a `GpuPen` as if it were a canvas; bakes and actor sheets go up once.
 */
import { RenderTexture, type Container, type Texture, type TextureSource, type WebGLRenderer } from 'pixi.js';
import { drawQueuedSilhouettes } from '../atlas/actorFrameQueue';
import { applyBufferCamera } from '../hybrid/bufferCamera';
import { COMBAT_MASK_SCALE, drawThreatShapes, type CombatMaskFrame } from '../hybrid/combatMaskPass';
import { EMISSIVE_BUFFER_SCALE, renderEmissiveBufferFrame, type EmissiveFrame } from '../hybrid/emissiveBufferPass';
import { renderNormalBufferFrame, resolveNormalBufferScale } from '../hybrid/roomNormalMapBake';
import { GpuBatch } from './gpuBatch';
import { GpuPen } from './gpuPen';
import { GpuTextures } from './gpuTextures';

export interface GpuWorldChannels {
  setNormalSource(source: TextureSource): void;
  setEmissiveTexture(texture: Texture): void;
  setCombatMask(source: TextureSource): void;
}

/** What the hybrid backend needs from a world that is not a canvas. */
export interface NativeWorld {
  /** Goes where the sprite of the canvas goes: under the lighting filter. */
  readonly view: Container;
  /** Hands the three channels to the filters. */
  bind(users: GpuWorldChannels): void;
  resize(width: number, height: number, dpr: number): void;
  /** Surface for the scene of this frame. */
  begin(): CanvasRenderingContext2D;
  /** Paints the channels. The scene has to be drawn already: they repeat its actors. */
  paint(frame: EmissiveFrame & CombatMaskFrame): void;
  render(renderer: WebGLRenderer): void;
  dispose(): void;
}

// Channels of a data texture, not colours of the game.
const THREAT = { r: 255, g: 0, b: 0, a: 1 };
const ENEMY = { r: 0, g: 255, b: 0, a: 1 };
const NOBODY = 'rgb(0, 0, 0)';

class Surface {
  public readonly batch = new GpuBatch();
  public readonly pen: GpuPen;
  public width = 1;
  public height = 1;

  constructor(textures: GpuTextures) { this.pen = new GpuPen(this.batch, textures); }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
  }

  public begin(): CanvasRenderingContext2D {
    this.pen.begin(this.width, this.height);
    return this.pen.context;
  }
}

class Channel extends Surface {
  public readonly target = RenderTexture.create({ width: 1, height: 1, resolution: 1 });

  constructor(textures: GpuTextures, private readonly empty: [number, number, number, number]) { super(textures); }

  public override resize(width: number, height: number): void {
    super.resize(width, height);
    this.target.resize(this.width, this.height);
  }

  public render(renderer: WebGLRenderer): void {
    renderer.render({ container: this.batch.container, target: this.target, clearColor: this.empty });
  }
}

export class GpuWorld implements NativeWorld {
  private readonly textures = new GpuTextures();
  private readonly scene = new Surface(this.textures);
  private readonly normals = new Channel(this.textures, [0.5, 0.5, 1, 1]);
  private readonly emission = new Channel(this.textures, [0, 0, 0, 1]);
  private readonly mask = new Channel(this.textures, [0, 0, 0, 1]);

  public get view(): Container { return this.scene.batch.container; }

  public bind(users: GpuWorldChannels): void {
    users.setNormalSource(this.normals.target.source);
    users.setEmissiveTexture(this.emission.target);
    users.setCombatMask(this.mask.target.source);
  }

  public resize(width: number, height: number, dpr: number): void {
    this.scene.resize(width * dpr, height * dpr);
    this.view.scale.set(1 / dpr);
    const normalScale = resolveNormalBufferScale('high');
    this.normals.resize(width * normalScale, height * normalScale);
    this.emission.resize(width * EMISSIVE_BUFFER_SCALE, height * EMISSIVE_BUFFER_SCALE);
    this.mask.resize(width * COMBAT_MASK_SCALE, height * COMBAT_MASK_SCALE);
  }

  public begin(): CanvasRenderingContext2D {
    this.textures.beginFrame();
    return this.scene.begin();
  }

  public paint(frame: EmissiveFrame & CombatMaskFrame): void {
    const { normals, emission, mask } = this;
    const { world, camera, cameraView, viewportWidth, viewportHeight, quality, isHub } = frame;
    renderNormalBufferFrame({ ctx: normals.begin(), width: normals.width, height: normals.height }, world, camera, viewportWidth, viewportHeight, quality, isHub, cameraView);
    renderEmissiveBufferFrame({ ctx: emission.begin(), width: emission.width, height: emission.height }, frame);
    this.paintMask(mask.begin(), frame);
    for (const { pen } of [this.scene, normals, emission, mask]) pen.end();
  }

  public render(renderer: WebGLRenderer): void {
    for (const channel of [this.normals, this.emission, this.mask]) channel.render(renderer);
  }

  public dispose(): void {
    for (const surface of [this.scene, this.normals, this.emission, this.mask]) surface.batch.dispose();
    for (const { target } of [this.normals, this.emission, this.mask]) target.destroy(true);
    this.textures.dispose();
  }

  /** The same mask as `renderCombatMaskFrame`. Flat colours are painted straight, with no canvas in between. */
  private paintMask(ctx: CanvasRenderingContext2D, frame: CombatMaskFrame): void {
    const { pen } = this.mask;
    applyBufferCamera(ctx, COMBAT_MASK_SCALE, frame);
    drawQueuedSilhouettes(ctx, NOBODY, ({ x, y, scaleX, scaleY, paint }) => {
      pen.flatten(ENEMY, false, () => {
        ctx.translate(x, y);
        ctx.scale(scaleX, scaleY);
        paint(ctx);
      });
    });
    if (!frame.isHub) pen.flatten(THREAT, true, () => drawThreatShapes(ctx, frame));
  }
}
