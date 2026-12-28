/**
 * `?medir=sala`: draws the same room in three ways and times them on this machine. A is the whole game of today, B the
 * part of it that the spike can also draw with sprites, C those sprites and D the same sprites without any filter. No run starts and nothing is saved.
 */
import { WebGLRenderer } from 'pixi.js';
import { HybridRenderer } from '../../renderer/hybrid/HybridRenderer';
import type { DynamicLightsSnapshot } from '../../renderer/rendererContract';
import { createCanvasWorld } from './canvasPath';
import { countGl, type GlCount } from './glCounter';
import { createGpuWorld } from './gpuPath';
import { createSpikePath, type SpikePath, type Viewport } from './spikePipeline';
import { createSpikeScene, FRAME_SEC, SCENE_LOADS, type SceneLoad } from './spikeScene';
import { decide, loadsMakeSense, pairedSaving, summarize, type Sample, type Saving, type Summary, type Verdict } from './spikeStats';

const PATHS = ['A', 'B', 'C'] as const;
type PathId = (typeof PATHS)[number];
type Paths = Readonly<Record<PathId, SpikePath>>;
const RUNS = ['A', 'B', 'C', 'D'] as const;
type RunId = (typeof RUNS)[number];

const LABELS: Readonly<Record<RunId, string>> = {
  A: 'A · Juego de hoy, completo',
  B: 'B · Sala y personajes, como hoy',
  C: 'C · Sala y personajes, en la gráfica',
  D: 'D · Como C, sin luces ni efectos',
};
/** Short blocks, one path right after another: the clock of an integrated GPU moves too much between long ones. */
const ROUNDS = 12;
const FIRST_WARMUP_FRAMES = 150;
const WARMUP_FRAMES = 4;
const MEASURED_FRAMES = 16;
/** Several frames in a row keep the GPU busy, so it does not lower its clock while it waits for the screen. */
const FRAMES_PER_TURN = 4;

const VERDICTS: Readonly<Record<Verdict, string>> = {
  migrar: 'Compensa pasar el dibujo a la gráfica.',
  no_migrar: 'No compensa: se queda como está.',
  no_fiable: 'NO VALE: las vueltas no coinciden entre sí. Pásale el resultado a Claude igualmente.',
  dudoso: 'Hay mejora, pero pequeña. Lo decide Claude con estos números.',
};

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

async function createGamePath(canvas: HTMLCanvasElement, load: SceneLoad, { width, height }: Viewport): Promise<SpikePath & { lights(): DynamicLightsSnapshot }> {
  const scene = createSpikeScene(load, width, height);
  const webgl = new WebGLRenderer();
  const game = new HybridRenderer(canvas, { webglRendererFactory: () => webgl });
  game.setBloomQuality('high');
  while (!game.isWebGLReady) {
    if (game.isFallbackActive) throw new Error('WebGL no está disponible en este navegador');
    await nextFrame();
  }
  return {
    canvas,
    gl: webgl.gl,
    lights: () => structuredClone(game.getDynamicLightsSnapshot()),
    render(frame) {
      scene.pose(frame);
      game.render(scene.world, scene.camera, scene.pointer, 'playing', 1, FRAME_SEC);
      if (game.isFallbackActive) throw new Error('El juego ha cambiado a dibujo sin gráfica durante la medida');
    },
    dispose() { game.dispose(); canvas.remove(); },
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
  const A = await createGamePath(addCanvas(), load, viewport);
  for (let frame = 0; frame < 3; frame++) A.render(frame);
  const lights = A.lights();
  const sceneB = createSpikeScene(load, width, height);
  const B = await createSpikePath(addCanvas(), sceneB, viewport, lights, () => createCanvasWorld(viewport));
  const sceneC = createSpikeScene(load, width, height);
  const C = await createSpikePath(addCanvas(), sceneC, viewport, lights, () => createGpuWorld(sceneC, viewport));
  return { A, B, C };
}

/** `readPixels` waits for everything sent before, the paint of the canvases included. */
function timeFrame(path: SpikePath, count: GlCount, effects: boolean, frame: number, pixel: Uint8Array): Sample {
  count.draws = count.uploadBytes = 0;
  const start = performance.now();
  path.render(frame, effects);
  const sent = performance.now();
  path.gl.readPixels(0, 0, 1, 1, path.gl.RGBA, path.gl.UNSIGNED_BYTE, pixel);
  return { cpuMs: sent - start, totalMs: performance.now() - start, ...count };
}

async function runPath(path: SpikePath, count: GlCount, effects: boolean, warmup: number, measured: number): Promise<Sample[]> {
  const pixel = new Uint8Array(4);
  const samples: Sample[] = [];
  path.canvas.style.visibility = 'visible';
  for (let frame = 0; frame < warmup + measured; frame++) {
    if (frame % FRAMES_PER_TURN === 0) await nextFrame();
    const sample = timeFrame(path, count, effects, frame, pixel);
    if (frame >= warmup) samples.push(sample);
  }
  path.canvas.style.visibility = 'hidden';
  return samples;
}

function gpuName(gl: WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

type Results = Readonly<Record<RunId, Summary>>;
interface LoadReport { readonly load: SceneLoad; readonly results: Results; readonly saving: Saving; readonly gpu: string }

async function measureLoad(host: HTMLElement, load: SceneLoad, viewport: Viewport, say: (text: string) => void): Promise<LoadReport> {
  const paths = await createPaths(host, load, viewport);
  const counts = { A: countGl(paths.A.gl), B: countGl(paths.B.gl), C: countGl(paths.C.gl) };
  const samples: Record<RunId, Sample[]> = { A: [], B: [], C: [], D: [] };
  const rounds: Record<RunId, number[]> = { A: [], B: [], C: [], D: [] };
  for (const id of PATHS) {
    say(`${load.label}: preparando ${id}`);
    await runPath(paths[id], counts[id], true, FIRST_WARMUP_FRAMES, 0);
  }
  for (let round = 0; round < ROUNDS; round++) {
    say(`${load.label}: vuelta ${round + 1} de ${ROUNDS}`);
    for (let turn = 0; turn < RUNS.length; turn++) {
      // Forwards and backwards by turns, so nobody always goes after the same neighbour
      const step = round % 2 === 0 ? turn : RUNS.length - 1 - turn;
      const id = RUNS[(step + (round >> 1)) % RUNS.length];
      const source = id === 'D' ? 'C' : id;
      const block = await runPath(paths[source], counts[source], id !== 'D', WARMUP_FRAMES, MEASURED_FRAMES);
      samples[id].push(...block);
      rounds[id].push(summarize(block).total);
    }
  }
  const gpu = gpuName(paths.C.gl);
  for (const id of PATHS) paths[id].dispose();
  const results = { A: summarize(samples.A), B: summarize(samples.B), C: summarize(samples.C), D: summarize(samples.D) };
  return { load, results, saving: pairedSaving(rounds.B, rounds.C), gpu };
}

function report(viewport: Viewport, normal: LoadReport, loaded: LoadReport, interrupted: boolean): string {
  const ms = (value: number): string => value.toFixed(1).padStart(6);
  const { gpu } = loaded;
  const lines = [
    'Atem: Echoes · medida del dibujo (2)',
    `Gráfica: ${gpu}`,
    `Pantalla: ${viewport.width}x${viewport.height} a ${viewport.dpr}x`,
    `Navegador: ${navigator.userAgent}`,
  ];
  for (const { load, results, saving } of [normal, loaded]) {
    lines.push('', `${load.label} (ms por fotograma)`, `${''.padEnd(38)} guion  total    p95  dibujos  MB subidos`);
    for (const id of RUNS) {
      const { cpu, total, p95, draws, uploadMb } = results[id];
      lines.push(`${LABELS[id].padEnd(38)}${ms(cpu)} ${ms(total)} ${ms(p95)}${String(draws).padStart(9)}${uploadMb.toFixed(2).padStart(12)}`);
    }
    lines.push(`Ahorro de C sobre B: ${saving.median.toFixed(1)} ms (de ${saving.low.toFixed(1)} a ${saving.high.toFixed(1)}; coincide el ${Math.round(saving.agreement * 100)} % de las vueltas)`);
  }
  const totals = ({ results }: LoadReport): number[] => RUNS.map((id) => results[id].total);
  lines.push('');
  if (/swiftshader|llvmpipe|basic render/i.test(gpu)) lines.push('NO VALE: el navegador no está usando la gráfica.');
  else if (interrupted) lines.push('NO VALE: la ventana cambió o quedó tapada durante la medida. Repítela.');
  else lines.push(VERDICTS[decide(loaded.saving, loadsMakeSense(totals(normal), totals(loaded)))]);
  return lines.join('\n');
}

export function mountGpuSpike(root: HTMLElement): void {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;inset:0;overflow:hidden;background:#05070c';
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;left:16px;top:16px;max-width:calc(100vw - 32px);padding:14px;background:#0e1015;color:#e5dfd2;font:13px ui-monospace,monospace';
  const text = document.createElement('pre');
  text.style.cssText = 'margin:0 0 12px;white-space:pre-wrap;user-select:text';
  text.textContent = 'Medida del dibujo. Tarda alrededor de un minuto.\nNo cambies de ventana ni de tamaño mientras mide.';
  const button = document.createElement('button');
  button.textContent = 'Empezar';
  button.style.cssText = 'padding:8px 16px;background:#e5dfd2;color:#0e1015;font:inherit;cursor:pointer';
  panel.append(text, button);
  root.replaceChildren(host, panel);
  (window as unknown as { __gpuSpike?: unknown }).__gpuSpike = { createPaths, host, SCENE_LOADS };

  const measure = async (): Promise<void> => {
    button.hidden = true;
    let interrupted = false;
    const interrupt = (): void => { interrupted = true; };
    document.addEventListener('visibilitychange', interrupt);
    window.addEventListener('resize', interrupt);
    const viewport = { width: window.innerWidth, height: window.innerHeight, dpr: Math.max(1, Math.min(window.devicePixelRatio || 1, 2)) };
    try {
      const say = (now: string): void => { text.textContent = now; };
      const [normalLoad, loadedLoad] = SCENE_LOADS;
      // The loaded fight goes first: the last run started with a cold GPU and that spoiled the light one
      const loaded = await measureLoad(host, loadedLoad, viewport, say);
      const normal = await measureLoad(host, normalLoad, viewport, say);
      text.textContent = report(viewport, normal, loaded, interrupted);
      button.textContent = 'Copiar resultado';
      button.onclick = () => {
        void navigator.clipboard.writeText(text.textContent ?? '').then(
          () => { button.textContent = 'Copiado'; },
          () => { button.textContent = 'Selecciona el texto y copia con Ctrl+C'; },
        );
      };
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
}
