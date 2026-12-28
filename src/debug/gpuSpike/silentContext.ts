/**
 * A 2D context that paints nothing. The actor functions of the game run on it to choose pose, facing and place, and
 * leave the answer in the actor queue. Only the opacity is real, because the queue stores it.
 */
const NOOPS = [
  'translate', 'scale', 'rotate', 'transform', 'setTransform', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse',
  'rect', 'roundRect', 'quadraticCurveTo', 'bezierCurveTo', 'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect', 'drawImage',
  'fillText', 'strokeText', 'setLineDash',
] as const;

export function createSilentContext(): CanvasRenderingContext2D {
  const noop = (): void => undefined;
  const opacities: number[] = [];
  const gradient = { addColorStop: noop };
  const context = {
    globalAlpha: 1,
    save(): void { opacities.push(context.globalAlpha); },
    restore(): void { context.globalAlpha = opacities.pop() ?? 1; },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    measureText: () => ({ width: 0 }),
    ...Object.fromEntries(NOOPS.map((name) => [name, noop])),
  };
  return context as unknown as CanvasRenderingContext2D;
}
