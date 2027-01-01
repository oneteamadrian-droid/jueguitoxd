/**
 * Base runtime fields and RPG character/equipment/blacksmith/route-door facade methods
 * extracted from `GameController.ts` with zero circular imports and identical public API.
 */
import type { RpgClassId } from '../../data/classes';
import type { EquipmentRarity, EquipmentSlot } from '../../data/equipment';
import type { RpgAbilityModId, RpgAttributeId } from '../../data/rpgCore';
import type { RuneId } from '../../data/runes';
import type { AudioEngine } from '../../engine/AudioEngine';
import type { Camera } from '../../engine/Camera';
import type { EventBus } from '../../engine/EventBus';
import type { GameLoop } from '../../engine/GameLoop';
import type { InputManager } from '../../engine/InputManager';
import type { MultiplayerClient } from '../../engine/MultiplayerClient';
import type { IGameRenderer, RendererSelectionResult } from '../../renderer/rendererContract';
import type { RunStateMachine } from '../RunStateMachine';
import type { GameEvents, HudSnapshot } from '../types';
import type { World } from '../World';
import { createControllerCore, type GameControllerRendererOptions } from './controllerBootstrap';
import * as rpgActions from './controllerRpgActions';
import type { ControllerState } from './controllerState';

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
