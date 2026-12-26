/**
 * Decides, from what WebGL itself reports, when the hybrid backend can no longer show the game.
 * Nothing here looks at the hardware, the browser or the frame rate.
 */
export type WebGLFailure = 'webgl_context_lost' | 'shader_link_failed' | 'webgl_render_failed';

/** A driver reset normally gives the context back well before this. After it, the loss counts as final. */
export const CONTEXT_RESTORE_GRACE_MS = 1500;

type LinkingContext = Pick<WebGL2RenderingContext, 'linkProgram' | 'getProgramParameter' | 'getProgramInfoLog' | 'isContextLost' | 'LINK_STATUS'>;

export class WebGLHealth {
  private linkLog: string | null = null;
  private renderError: string | null = null;
  private lostAtMs: number | null = null;

  /** Checks every program the context links from now on: Pixi only logs the failure and keeps drawing nothing. */
  public watch(gl: LinkingContext): void {
    const link = gl.linkProgram.bind(gl);
    gl.linkProgram = (program: WebGLProgram): void => {
      link(program);
      // On a lost context every link "fails"; that case belongs to `contextLost`.
      if (this.linkLog === null && !gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
        this.linkLog = gl.getProgramInfoLog(program) || 'no log';
      }
    };
  }

  public contextLost(nowMs: number): void { this.lostAtMs ??= nowMs; }
  public contextRestored(): void { this.lostAtMs = null; }
  public renderThrew(error: unknown): void { this.renderError = String(error); }

  /** True while the context is gone: there is nothing to draw on. */
  public get isContextLost(): boolean { return this.lostAtMs !== null; }

  public failure(nowMs: number): { readonly reason: WebGLFailure; readonly detail: string } | null {
    if (this.linkLog !== null) return { reason: 'shader_link_failed', detail: this.linkLog };
    if (this.lostAtMs !== null) {
      return nowMs - this.lostAtMs >= CONTEXT_RESTORE_GRACE_MS ? { reason: 'webgl_context_lost', detail: 'not restored' } : null;
    }
    return this.renderError === null ? null : { reason: 'webgl_render_failed', detail: this.renderError };
  }
}
