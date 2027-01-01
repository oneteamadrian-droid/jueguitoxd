/**
 * Base runtime fields, core bootstrap/canvas input wiring, and RPG character/equipment/blacksmith
 * facade methods for `GameController`.
 */
import type { RpgClassId } from '../../data/classes';
import type { EquipmentRarity, EquipmentSlot } from '../../data/equipment';
import type { RpgAbilityModId, RpgAttributeId } from '../../data/rpgCore';
import type { RuneId } from '../../data/runes';
import { AudioEngine } from '../../engine/AudioEngine';
import { Camera } from '../../engine/Camera';
import { EventBus } from '../../engine/EventBus';
import type { GameLoop } from '../../engine/GameLoop';
import { InputManager } from '../../engine/InputManager';
import type { MultiplayerClient } from '../../engine/MultiplayerClient';
import {
  createGameRenderer,
  type IGameRenderer,
  type RendererBackendId,
  type RendererSelectionResult,
} from '../../renderer/rendererContract';
import { RunStateMachine } from '../RunStateMachine';
import type { GameEvents, HudSnapshot } from '../types';
import { World } from '../World';
import * as rpgActions from './controllerRpgActions';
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

export abstract class GameControllerBase {
  public readonly bus: EventBus<GameEvents>;
  public readonly fsm: RunStateMachine;
  public readonly world: World;
  public readonly camera: Camera;
  public readonly input: InputManager;
  /** Changes hands while the host resolves what a guest does (`actorFeedback.ts`). */
  public audio: AudioEngine;
  public abstract readonly loop: GameLoop;
  public renderer: IGameRenderer;
  public rendererSelection: RendererSelectionResult;
  public abstract readonly net: MultiplayerClient;

  protected readonly state: ControllerState;

  constructor(
    canvas: HTMLCanvasElement,
    initialSeed?: string,
    rendererOptions?: GameControllerRendererOptions,
  ) {
    const core = createControllerCore(canvas, initialSeed, rendererOptions);
    this.bus = core.bus;
    this.fsm = core.fsm;
    this.world = core.world;
    this.camera = core.camera;
    this.input = core.input;
    this.audio = core.audio;
    this.renderer = core.renderer;
    this.rendererSelection = core.rendererSelection;
    this.state = core.state;
  }

  public abstract getSnapshot(): HudSnapshot;

  public allocateRpgAttribute(attr: RpgAttributeId): boolean {
    return rpgActions.allocateRpgAttribute(this, this.state, attr);
  }

  public selectRpgAbilityMod(modId: RpgAbilityModId): boolean {
    return rpgActions.selectRpgAbilityMod(this, this.state, modId);
  }

  public selectRpgClass(classId: RpgClassId): boolean {
    return rpgActions.selectRpgClassAction(this, this.state, classId);
  }

  public allocateRpgSkill(nodeId: string): boolean {
    return rpgActions.allocateRpgSkillAction(this, this.state, nodeId);
  }

  public resetRpgClassSkills(): boolean {
    return rpgActions.resetRpgClassSkillsAction(this, this.state);
  }

  public equipRpgGear(uid: string, targetSlot?: EquipmentSlot): boolean {
    return rpgActions.equipRpgGearAction(this, this.state, uid, targetSlot);
  }

  public unequipRpgGear(slot: EquipmentSlot): boolean {
    return rpgActions.unequipRpgGearAction(this, this.state, slot);
  }

  public dismantleRpgGear(uid: string): { ok: boolean; reason?: string } {
    return rpgActions.dismantleRpgGearAction(this, this.state, uid);
  }

  public dismantleRpgGearByRarity(maxRarity: EquipmentRarity): { ok: boolean; dismantledCount: number; reason?: string } {
    return rpgActions.dismantleRpgGearByRarityAction(this, this.state, maxRarity);
  }

  public upgradeRpgGear(uid: string): { ok: boolean; reason?: string } {
    return rpgActions.upgradeRpgGearAction(this, this.state, uid);
  }

  public socketRpgRune(uid: string, runeId: RuneId, socketIndex?: number): { ok: boolean; reason?: string } {
    return rpgActions.socketRpgRuneAction(this, this.state, uid, runeId, socketIndex);
  }

  public unsocketRpgRune(uid: string, socketIndex: number): { ok: boolean; reason?: string } {
    return rpgActions.unsocketRpgRuneAction(this, this.state, uid, socketIndex);
  }

  public toggleRpgGearLock(uid: string): boolean {
    return rpgActions.toggleRpgGearLockAction(this, this.state, uid);
  }

  public voteRouteDoor(doorId: string): void {
    rpgActions.voteRouteDoor(this, this.state, doorId);
  }
}
