/**
 * Which of the two worlds is on screen: the canvas that is uploaded in every frame, or the one that the GPU draws. The
 * second exists in the `'gpu'` backend across combat rooms, City Hub, and WorldRegion sectors; quality `'off'` stays on canvas.
 */
import type { CanvasSource, Container, Filter, Sprite, WebGLRenderer } from 'pixi.js';
import { Rectangle } from 'pixi.js';
import type { NativeWorld } from '../gpu/gpuWorld';
import type { HybridChannels, HybridChannelUsers } from './hybridChannels';

export class WorldSwitch {
  private native: NativeWorld | null = null;
  private nativeOn = false;
  private lighting: Filter[] = [];

  constructor(
    private readonly canvasView: Sprite,
    private readonly channels: HybridChannels,
    private readonly users: HybridChannelUsers,
    private readonly createNative: (() => NativeWorld) | undefined,
  ) {}

  public mount(stage: Container): void {
    this.native = this.createNative?.() ?? null;
    if (!this.native) return;
    this.native.view.visible = false;
    stage.addChildAt(this.native.view, stage.getChildIndex(this.canvasView) + 1);
  }

  public resize(width: number, height: number, dpr: number): void {
    this.canvasView.width = width;
    this.canvasView.height = height;
    if (!this.native) return;
    // The view works in device px and carries the scale back to CSS px
    this.native.view.filterArea = new Rectangle(0, 0, width * dpr, height * dpr);
    this.native.resize(width, height, dpr);
  }

  public setLighting(filters: Filter[]): void {
    this.lighting = filters;
    this.canvasView.filters = this.nativeOn ? [] : filters;
    if (this.native) this.native.view.filters = this.nativeOn ? filters : [];
  }

  /** Puts one of them on screen. Returns the native world when it is the one that has to be painted. */
  public show(native: boolean): NativeWorld | null {
    const on = native && this.native !== null;
    if (on !== this.nativeOn) {
      this.nativeOn = on;
      this.canvasView.visible = !on;
      if (this.native) this.native.view.visible = on;
      if (on) this.native?.bind(this.users);
      else this.channels.rebind();
      this.setLighting(this.lighting);
    }
    return on ? this.native : null;
  }

  /** Leaves on the GPU what the filters are about to read. */
  public prepare(renderer: WebGLRenderer, canvas: CanvasSource, withChannels: boolean): void {
    if (this.nativeOn) {
      this.native?.render(renderer);
      return;
    }
    canvas.update();
    if (withChannels) this.channels.upload();
  }

  /** Before the WebGL renderer goes: its textures have to be out of the filters and freed while it still exists. */
  public release(): void {
    this.show(false);
    this.setLighting([]);
    this.native?.dispose();
    this.native = null;
  }
}
