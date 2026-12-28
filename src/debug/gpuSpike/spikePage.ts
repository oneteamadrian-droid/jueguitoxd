/**
 * `?medir=sala`: compares the default `hybrid` renderer against `?renderer=gpu` on the same seed and rooms
 * (normal 10-enemy and loaded 35-enemy fights). No run starts and nothing is saved.
 */
import { WebGLRenderer } from 'pixi.js';
import { GpuWorld } from '../../renderer/gpu/gpuWorld';
import { HybridRenderer } from '../../renderer/hybrid/HybridRenderer';
import { countGl, type GlCount } from './glCounter';
import { createSpikeScene, FRAME_SEC, MEASURE_ROOM, SCENE_LOADS, type SceneLoad } from './spikeScene';
import {
  decide,
  FRAME_BUDGET_MS,
  loadsMakeSense,
  pairedSaving,
  summarize,
  type Sample,
  type Saving,
  type Summary,
  type Verdict,
} from './spikeStats';

const PATHS = ['hybrid', 'gpu'] as const;
type PathId = (typeof PATHS)[number];

interface Viewport { readonly width: number; readonly height: number; readonly dpr: number }

interface MeasurePath {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  render(frame: number): void;
  dispose(): void;
}

type Paths = Readonly<Record<PathId, MeasurePath>>;

const LABELS: Readonly<Record<PathId, string>> = {
  hybrid: 'hybrid · Juego de hoy',
  gpu: 'gpu · Dibujo en la gráfica',
};

/** Short alternating blocks: the clock of an integrated GPU moves too much between long ones. */
const ROUNDS = 12;
const FIRST_WARMUP_FRAMES = 150;
const WARMUP_FRAMES = 4;
const MEASURED_FRAMES = 16;
/** Several frames in a row keep the GPU busy, so it does not lower its clock while waiting for the screen. */
const FRAMES_PER_TURN = 4;

const VERDICTS: Readonly<Record<Verdict, string>> = {
  cumple: `CUMPLE: gpu baja de ${FRAME_BUDGET_MS.toFixed(1)} ms en p95 en el combate cargado y mejora a hybrid.`,
  ajustar: `MEJORA, PERO FALTA: gpu ahorra frente a hybrid, pero el combate cargado sigue por encima de ${FRAME_BUDGET_MS.toFixed(1)} ms en p95.`,
  dudoso: `DUDOSO: gpu cabe en ${FRAME_BUDGET_MS.toFixed(1)} ms en p95, pero la ventaja sobre hybrid es pequeña.`,
  no_migrar: 'NO COMPENSA: gpu no mejora lo suficiente a hybrid.',
  no_fiable: 'NO VALE: las vueltas no coinciden entre sí o la sala normal tardó más que la cargada. Repítela y pásale el resultado.',
};

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

async function createRendererPath(
  canvas: HTMLCanvasElement,
  id: PathId,
  load: SceneLoad,
  { width, height }: Viewport,
): Promise<MeasurePath> {
  const scene = createSpikeScene(load, width, height);
  const webgl = new WebGLRenderer();
  const game = new HybridRenderer(canvas, {
    webglRendererFactory: () => webgl,
    ...(id === 'gpu' ? { nativeWorldFactory: () => new GpuWorld() } : {}),
  });
  game.setBloomQuality('high');
  game.resize(width, height);
  while (!game.isWebGLReady) {
    if (game.isFallbackActive) {
      game.dispose();
      canvas.remove();
      throw new Error(`WebGL no está disponible para ${id}`);
    }
    await nextFrame();
  }
  const { gl } = webgl;
  if (!gl) {
    game.dispose();
    canvas.remove();
    throw new Error(`No hay contexto WebGL2 para ${id}`);
  }
  return {
    canvas,
    gl,
    render(frame) {
      scene.pose(frame);
      game.render(scene.world, scene.camera, scene.pointer, 'playing', 1, FRAME_SEC);
      if (game.isFallbackActive) throw new Error(`El modo ${id} pasó a canvas sin gráfica durante la medida`);
    },
    dispose() {
      game.dispose();
      canvas.remove();
    },
  };
}

async function createPaths(host: HTMLElement, load: SceneLoad, viewport: Viewport): Promise<Paths> {
  const { width, height } = viewport;
  const addCanvas = (): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.style.cssText = `position:absolute;inset:0;width:${width}px;height:${height}px;visibility:hidden`;
    host.append(canvas);
    return canvas;
  };
  const hybrid = await createRendererPath(addCanvas(), 'hybrid', load, viewport);
  try {
    const gpu = await createRendererPath(addCanvas(), 'gpu', load, viewport);
    return { hybrid, gpu };
  } catch (error) {
    hybrid.dispose();
    throw error;
  }
}

/** `readPixels` waits for everything sent before, canvas uploads and GPU draws included. */
function timeFrame(path: MeasurePath, count: GlCount, frame: number, pixel: Uint8Array): Sample {
  count.draws = count.uploadBytes = 0;
  const start = performance.now();
  path.render(frame);
  const sent = performance.now();
  path.gl.readPixels(0, 0, 1, 1, path.gl.RGBA, path.gl.UNSIGNED_BYTE, pixel);
  return { cpuMs: sent - start, totalMs: performance.now() - start, ...count };
}

async function runPath(
  path: MeasurePath,
  count: GlCount,
  startFrame: number,
  warmup: number,
  measured: number,
): Promise<Sample[]> {
  const pixel = new Uint8Array(4);
  const samples: Sample[] = [];
  path.canvas.style.visibility = 'visible';
  for (let i = 0; i < warmup + measured; i++) {
    if (i % FRAMES_PER_TURN === 0) await nextFrame();
    const sample = timeFrame(path, count, startFrame + i, pixel);
    if (i >= warmup) samples.push(sample);
  }
  path.canvas.style.visibility = 'hidden';
  return samples;
}

function gpuName(gl: WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

type Results = Readonly<Record<PathId, Summary>>;
interface LoadReport { readonly load: SceneLoad; readonly results: Results; readonly saving: Saving; readonly gpu: string }

async function measureLoad(host: HTMLElement, load: SceneLoad, viewport: Viewport, say: (text: string) => void): Promise<LoadReport> {
  const paths = await createPaths(host, load, viewport);
  try {
    const counts = { hybrid: countGl(paths.hybrid.gl), gpu: countGl(paths.gpu.gl) };
    const samples: Record<PathId, Sample[]> = { hybrid: [], gpu: [] };
    const rounds: Record<PathId, number[]> = { hybrid: [], gpu: [] };
    for (const id of PATHS) {
      say(`${load.label} (${load.enemies} enemigos): preparando ${id}`);
      await runPath(paths[id], counts[id], 0, FIRST_WARMUP_FRAMES, 0);
    }
    for (let round = 0; round < ROUNDS; round++) {
      say(`${load.label} (${load.enemies} enemigos): vuelta ${round + 1} de ${ROUNDS}`);
      // Alternate who goes first so neither backend always follows the other
      const order: readonly PathId[] = round % 2 === 0 ? ['hybrid', 'gpu'] : ['gpu', 'hybrid'];
      const baseFrame = round * MEASURED_FRAMES;
      for (const id of order) {
        const block = await runPath(paths[id], counts[id], baseFrame, WARMUP_FRAMES, MEASURED_FRAMES);
        samples[id].push(...block);
        rounds[id].push(summarize(block).total);
      }
    }
    const gpu = gpuName(paths.gpu.gl);
    const results = { hybrid: summarize(samples.hybrid), gpu: summarize(samples.gpu) };
    return { load, results, saving: pairedSaving(rounds.hybrid, rounds.gpu), gpu };
  } finally {
    for (const id of PATHS) paths[id].dispose();
  }
}

function report(viewport: Viewport, normal: LoadReport, loaded: LoadReport, interrupted: boolean): string {
  const ms = (value: number): string => value.toFixed(1).padStart(6);
  const { gpu } = loaded;
  const lines = [
    'Atem: Echoes · medida hybrid vs gpu',
    `Sala: ${MEASURE_ROOM.number} · semilla ${MEASURE_ROOM.seed} · calidad alta`,
    `Gráfica: ${gpu}`,
    `Pantalla: ${viewport.width}x${viewport.height} a ${viewport.dpr}x`,
    `Navegador: ${navigator.userAgent}`,
  ];
  for (const { load, results, saving } of [normal, loaded]) {
    lines.push('', `${load.label} · ${load.enemies} enemigos (ms por fotograma)`, `${''.padEnd(30)} guion  total    p95  dibujos  MB subidos`);
    for (const id of PATHS) {
      const { cpu, total, p95, draws, uploadMb } = results[id];
      lines.push(`${LABELS[id].padEnd(30)}${ms(cpu)} ${ms(total)} ${ms(p95)}${String(draws).padStart(9)}${uploadMb.toFixed(2).padStart(12)}`);
    }
    lines.push(
      `Ahorro de gpu sobre hybrid: ${saving.median.toFixed(1)} ms (de ${saving.low.toFixed(1)} a ${saving.high.toFixed(1)}; coincide el ${Math.round(saving.agreement * 100)} % de las vueltas)`,
    );
  }
  const totals = ({ results }: LoadReport): number[] => PATHS.map((id) => results[id].total);
  lines.push('');
  if (/swiftshader|llvmpipe|basic render/i.test(gpu)) lines.push('NO VALE: el navegador no está usando la gráfica.');
  else if (interrupted) lines.push('NO VALE: la ventana cambió o quedó tapada durante la medida. Repítela.');
  else lines.push(VERDICTS[decide(loaded.saving, loaded.results.gpu.p95, loadsMakeSense(totals(normal), totals(loaded)))]);
  return lines.join('\n');
}

export function mountGpuSpike(root: HTMLElement): void {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:#05070c';
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;left:16px;top:16px;max-width:calc(100vw - 32px);padding:14px;background:#0e1015;color:#e5dfd2;font:13px ui-monospace,monospace';
  const text = document.createElement('pre');
  text.style.cssText = 'margin:0 0 12px;white-space:pre-wrap;user-select:text';
  text.textContent = `Medida de ?renderer=gpu frente a hybrid (sala ${MEASURE_ROOM.number}, semilla ${MEASURE_ROOM.seed}).\nCombate cargado (35 enemigos) y normal (10 enemigos). Tarda menos de un minuto.\nNo cambies de ventana ni de tamaño mientras mide.`;
  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
  const button = document.createElement('button');
  button.textContent = 'Empezar';
  button.style.cssText = 'padding:8px 16px;background:#e5dfd2;color:#0e1015;font:inherit;cursor:pointer;border:0';
  const retryButton = document.createElement('button');
  retryButton.textContent = 'Repetir';
  retryButton.style.cssText = 'padding:8px 16px;background:#232833;color:#e5dfd2;font:inherit;cursor:pointer;border:0';
  retryButton.hidden = true;
  actions.append(button, retryButton);
  panel.append(text, actions);
  root.replaceChildren(host, panel);
  (window as unknown as { __gpuSpike?: unknown }).__gpuSpike = { createPaths, host, SCENE_LOADS };

  const measure = async (): Promise<void> => {
    button.hidden = true;
    retryButton.hidden = true;
    let interrupted = false;
    const interrupt = (): void => { interrupted = true; };
    document.addEventListener('visibilitychange', interrupt);
    window.addEventListener('resize', interrupt);
    const viewport = {
      width: host.clientWidth || window.innerWidth,
      height: host.clientHeight || window.innerHeight,
      dpr: Math.max(1, Math.min(window.devicePixelRatio || 1, 2)),
    };
    try {
      const say = (now: string): void => { text.textContent = now; };
      const [normalLoad, loadedLoad] = SCENE_LOADS;
      // The loaded fight goes first: a cold GPU spoils the light fight
      const loaded = await measureLoad(host, loadedLoad, viewport, say);
      const normal = await measureLoad(host, normalLoad, viewport, say);
      text.textContent = report(viewport, normal, loaded, interrupted);
      button.textContent = 'Copiar resultado';
      button.onclick = () => {
        void navigator.clipboard.writeText(text.textContent ?? '').then(
          () => { button.textContent = 'Copiado'; },
          () => {
            window.getSelection()?.selectAllChildren(text);
            button.textContent = 'Selecciona el texto y copia con Ctrl+C';
          },
        );
      };
      retryButton.hidden = false;
    } catch (error) {
      text.textContent = `La medida ha fallado: ${String(error)}`;
      button.textContent = 'Recargar';
      button.onclick = () => window.location.reload();
    } finally {
      document.removeEventListener('visibilitychange', interrupt);
      window.removeEventListener('resize', interrupt);
      button.hidden = false;
    }
  };
  button.onclick = () => void measure();
  retryButton.onclick = () => void measure();
}
