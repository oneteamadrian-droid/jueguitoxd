/** Counts what a WebGL context is asked to do: draw calls and bytes of the pictures uploaded from canvases. */
export interface GlCount { draws: number; uploadBytes: number }

export function countGl(gl: WebGL2RenderingContext): GlCount {
  const count: GlCount = { draws: 0, uploadBytes: 0 };
  const drawElements = gl.drawElements.bind(gl);
  gl.drawElements = (...args): void => { count.draws += 1; drawElements(...args); };
  const drawArrays = gl.drawArrays.bind(gl);
  gl.drawArrays = (...args): void => { count.draws += 1; drawArrays(...args); };
  for (const name of ['texImage2D', 'texSubImage2D'] as const) {
    const upload = gl[name].bind(gl) as (...args: unknown[]) => void;
    const counted = (...args: unknown[]): void => {
      const source = args[args.length - 1];
      if (source instanceof HTMLCanvasElement) count.uploadBytes += source.width * source.height * 4;
      upload(...args);
    };
    Object.assign(gl, { [name]: counted });
  }
  return count;
}
