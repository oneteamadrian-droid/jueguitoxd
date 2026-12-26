/** Camera shared by the offscreen buffers of the hybrid backend: world px in, buffer px out. */
import type { Camera } from '../../engine/Camera';
import type { CombatCameraView } from '../combatCameraChoreography';

export interface BufferView {
  readonly camera: Camera;
  readonly cameraView: CombatCameraView | null;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

/** Moves `ctx`, which has no transform yet, to the world of this frame. `scale` is the size of the buffer. */
export function applyBufferCamera(ctx: CanvasRenderingContext2D, scale: number, view: BufferView): void {
  const { camera, cameraView, viewportWidth, viewportHeight } = view;
  const { shakeX, shakeY } = cameraView ?? camera;
  const zoom = Math.max(0.5, (cameraView ?? camera).zoom);
  ctx.scale(scale, scale);
  ctx.translate(viewportWidth * 0.5 + shakeX * zoom, viewportHeight * 0.5 + shakeY * zoom);
  ctx.scale(zoom, zoom);
  ctx.translate(cameraView ? -cameraView.aimX : -camera.x, cameraView ? -cameraView.aimY : -camera.y);
}
