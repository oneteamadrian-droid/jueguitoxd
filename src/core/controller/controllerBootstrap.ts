/**
 * Core GameController runtime instantiation and canvas input wiring extracted from
 * `GameController.ts` so the controller facade stays cohesive and strictly under 420 lines.
 */
import { AudioEngine } from '../../engine/AudioEngine';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import { InputManager } from '../../engine/InputManager';
import {
  createGameRenderer,
  type IGameRenderer,
  type RendererBackendId,
  type RendererSelectionResult,
} from '../../renderer/rendererContract';
import { RunStateMachine } from '../RunStateMachine';
import type { GameEvents } from '../types';
import { World } from '../World';
import {
  createControllerState,
  type ControllerState,
  type HudSubscriber,
  type MpNotice,
} from './controllerState';

export type { HudSubscriber, MpNotice };

export interface GameControllerRendererOptions {
  readonly rendererBackend?: RendererBackendId;
  readonly rendererSearch?: string;
  readonly renderer?: IGameRenderer;
}

export interface ControllerCoreBundle {
  readonly bus: EventBus<GameEvents>;
  readonly fsm: RunStateMachine;
  readonly world: World;
  readonly camera: Camera;
  readonly input: InputManager;
  readonly audio: AudioEngine;
  readonly renderer: IGameRenderer;
  readonly rendererSelection: RendererSelectionResult;
  readonly state: ControllerState;
}

/** Instantiates core simulation, audio, camera, input, renderer, and controller state in canonical order. */
export function createControllerCore(
  canvas: HTMLCanvasElement,
  initialSeed?: string,
  rendererOptions?: GameControllerRendererOptions,
): ControllerCoreBundle {
  const bus = new EventBus<GameEvents>(3);
  const fsm = new RunStateMachine(bus, 'title');
  const world = new World(bus, initialSeed);
  const camera = new Camera();
  camera.setShakeScale(world.shakeScale);
  const input = new InputManager();
  const audio = new AudioEngine();
  audio.setMasterVolume(world.masterVolume);
  audio.setMusicVolume(world.musicVolume);
  audio.setSfxVolume(world.sfxVolume);

  let renderer: IGameRenderer;
  let rendererSelection: RendererSelectionResult;
  if (rendererOptions?.renderer) {
    renderer = rendererOptions.renderer;
    renderer.mount(canvas);
    rendererSelection = {
      requested: renderer.backend,
      active: renderer.backend,
      fallbackReason: null,
    };
  } else {
    const created = createGameRenderer(canvas, {
      preferredBackend: rendererOptions?.rendererBackend,
      search:
        rendererOptions?.rendererSearch ??
        (typeof window !== 'undefined' ? window.location.search : undefined),
    });
    renderer = created.renderer;
    rendererSelection = created.selection;
  }

  renderer.setLowQualityLighting?.(world.lowQualityLighting);
  if (renderer.setGraphicsQuality) {
    renderer.setGraphicsQuality(world.graphicsQuality);
  } else {
    renderer.setBloomQuality?.(world.bloomQuality);
  }

  const state = createControllerState(
    canvas,
    () => {
      audio.unlock();
    },
    rendererSelection,
  );

  return { bus, fsm, world, camera, input, audio, renderer, rendererSelection, state };
}

/** Binds keyboard shortcuts, weapon wheel cycling, and first user gesture audio unlock on the canvas. */
export function attachControllerCanvasInput(
  canvas: HTMLCanvasElement,
  input: InputManager,
  audio: AudioEngine,
  state: ControllerState,
  onShortcut: (code: string) => void,
  onCycleWeapon: (dir: 1 | -1) => void,
): void {
  input.attach(
    canvas,
    (code) => {
      audio.unlock();
      onShortcut(code);
    },
    onCycleWeapon,
  );
  canvas.addEventListener('pointerdown', state.handleFirstUserGesture, { passive: true });
}
