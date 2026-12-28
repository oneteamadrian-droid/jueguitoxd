/** Canvases that are repainted while the game runs. Any other one is uploaded to the GPU only once. */
const live = new WeakSet<object>();

export function markLiveCanvas(canvas: HTMLCanvasElement): void {
  live.add(canvas);
}

export function isLiveCanvas(canvas: object): boolean {
  return live.has(canvas);
}
