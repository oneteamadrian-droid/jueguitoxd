import { ENGINE_CONFIG } from './config';
import { RunStateMachine } from './RunStateMachine';
import type {
  CharacterAppearance,
  GameEvents,
  HudSnapshot,
  RoomNpcKind,
  WeaponId,
} from './types';
import { bindHostFxCollector } from './netSnapshot';
import { World } from './World';
import { AudioEngine } from '../engine/AudioEngine';
import { Camera } from '../engine/Camera';
import { EventBus } from '../engine/EventBus';
import { GameLoop } from '../engine/GameLoop';
import { InputManager } from '../engine/InputManager';
import { MultiplayerClient } from '../engine/MultiplayerClient';
import type { MultiplayerLobbyState } from '../engine/MultiplayerClient';
import type { IncursionProfileId } from '../data/incursionProfiles';
import type { CampaignActId, CampaignRouteStyleId } from '../data/campaignActs';
import type { HitstopScale, ShakeScale } from '../data/feel';
import type { BloomQuality, GraphicsQualitySetting } from '../data/visualPalette';
import type { RpgClassId } from '../data/classes';
import type { EquipmentRarity, EquipmentSlot } from '../data/equipment';
import type { RpgAbilityModId, RpgAttributeId } from '../data/rpgCore';
import type { RuneId } from '../data/runes';
import type { RadioCommDef } from '../data/radioCommsCatalog';
import type { HubStationId, TrainingDummyMode } from './hub/cityHubState';
import { bindCampaignCombatTracker } from './rpg/campaignAndContracts';
import type { Profile } from './profile';
import {
  createGameRenderer,
  type IGameRenderer,
  type RendererBackendId,
  type RendererSelectionResult,
} from '../renderer/rendererContract';
import * as actions from './controller/controllerActions';
import * as coopClient from './controller/controllerCoopClient';
import * as feedback from './controller/controllerFeedback';
import * as hubActions from './controller/controllerHubActions';
import * as loopDriver from './controller/controllerLoop';
import * as modals from './controller/controllerModals';
import * as radio from './controller/controllerRadioComms';
import * as rendererActions from './controller/controllerRenderer';
import * as saveActions from './controller/controllerSaveActions';
import * as worldRegionActions from './controller/controllerWorldRegion';
import { dispatchDecisionAction, type DecisionActionPayload } from './controller/controllerDecisions';
import { createControllerState, emitHudNow, type ControllerState } from './controller/controllerState';
import type { RunSavePreview } from './save/runSaveTypes';

export type HudSubscriber = (snapshot: HudSnapshot) => void;

export type MpNotice =
  | { kind: 'toast'; text: string }
  | { kind: 'menu' }
  | { kind: 'radio'; comm: RadioCommDef }
  | { kind: 'radio_knock'; commId: string }
  | { kind: 'radio_flush' }
  | { kind: 'hub_station'; station: HubStationId };

export interface GameControllerRendererOptions {
  readonly rendererBackend?: RendererBackendId;
  readonly rendererSearch?: string;
  readonly renderer?: IGameRenderer;
}

/**
 * Orchestrates the fixed-timestep GameLoop, World, Systems, Boss Intro presentation,
 * Multi-Aesthetic switcher, Sanctuary Gashapon/Challenge/Altar interactions,
 * EventBus, AudioEngine, Camera, InputManager, and IGameRenderer presentation backend.
 */
export class GameController {
  public readonly bus: EventBus<GameEvents>;
  public readonly fsm: RunStateMachine;
  public readonly world: World;
  public readonly camera: Camera;
  public readonly input: InputManager;
  public readonly audio: AudioEngine;
  public readonly loop: GameLoop;
  public renderer: IGameRenderer;
  public rendererSelection: RendererSelectionResult;
  public readonly net: MultiplayerClient;

  private readonly state: ControllerState;

  constructor(
    canvas: HTMLCanvasElement,
    initialSeed?: string,
    rendererOptions?: GameControllerRendererOptions,
  ) {
    this.bus = new EventBus<GameEvents>(3);
    this.fsm = new RunStateMachine(this.bus, 'title');
    this.world = new World(this.bus, initialSeed);
    this.camera = new Camera();
    this.camera.setShakeScale(this.world.shakeScale);
    this.input = new InputManager();
    this.audio = new AudioEngine();
    this.audio.setMasterVolume(this.world.masterVolume);
    this.audio.setMusicVolume(this.world.musicVolume);
    this.audio.setSfxVolume(this.world.sfxVolume);
    if (rendererOptions?.renderer) {
      this.renderer = rendererOptions.renderer;
      this.renderer.mount(canvas);
      this.rendererSelection = {
        requested: this.renderer.backend,
        active: this.renderer.backend,
        fallbackReason: null,
      };
    } else {
      const created = createGameRenderer(canvas, {
        preferredBackend: rendererOptions?.rendererBackend,
        search:
          rendererOptions?.rendererSearch ??
          (typeof window !== 'undefined' ? window.location.search : undefined),
      });
      this.renderer = created.renderer;
      this.rendererSelection = created.selection;
    }
    this.renderer.setLowQualityLighting?.(this.world.lowQualityLighting);
    if (this.renderer.setGraphicsQuality) {
      this.renderer.setGraphicsQuality(this.world.graphicsQuality);
    } else {
      this.renderer.setBloomQuality?.(this.world.bloomQuality);
    }
    this.state = createControllerState(
      canvas,
      () => {
        this.audio.unlock();
      },
      this.rendererSelection,
    );
    rendererActions.bindRendererRuntimeListeners(this, this.state);

    this.camera.snapTo(this.world.room.width * 0.5, this.world.room.height * 0.5);

    feedback.bindAudioAndJuiceEvents(this, this.state);
    radio.bindRadioCommEvents(this, this.state);
    saveActions.bindRunSaveEvents(this, this.state);
    bindCampaignCombatTracker(this.world);
    bindHostFxCollector(this.world, this.state.fxBuffer, () => this.world.netRole === 'host');

    this.net = coopClient.createCoopNetClient(this, this.state);

    this.loop = new GameLoop(
      {
        onFixedUpdate: (fixedDt) => loopDriver.fixedUpdate(this, this.state, fixedDt),
        onVisualUpdate: (realDt) => loopDriver.visualUpdate(this, this.state, realDt),
        onRender: (alpha, realDt) => loopDriver.render(this, alpha, realDt),
      },
      {
        fixedDt: ENGINE_CONFIG.fixedDt,
        maxFrameDt: ENGINE_CONFIG.maxFrameDt,
        maxSubSteps: ENGINE_CONFIG.maxSubSteps,
      },
    );
    this.loop.setHitstopScale(this.world.hitstopScale);

    this.input.attach(
      canvas,
      (code) => {
        this.audio.unlock();
        feedback.handleShortcut(this, this.state, code);
      },
      (dir) => {
        if (this.fsm.is('playing') || this.fsm.is('hub')) {
          this.cycleWeapon(dir);
        }
      },
    );
    canvas.addEventListener('pointerdown', this.state.handleFirstUserGesture, { passive: true });
    this.loop.start();
    emitHudNow(this, this.state);
  }

  public subscribe(listener: HudSubscriber): () => void {
    return actions.subscribe(this, this.state, listener);
  }

  public getSnapshot(): HudSnapshot {
    return actions.getSnapshot(this, this.state);
  }

  public getProfile(): Profile {
    return actions.getProfile(this.state);
  }

  public subscribeProfile(listener: (p: Profile) => void): () => void {
    return actions.subscribeProfile(this.state, listener);
  }

  public getDailySeed(): string {
    return actions.getDailySeed();
  }

  /** Starts today's shared challenge: everybody who plays it today gets the exact same dungeon. */
  public startDailyChallenge(): void {
    actions.startDailyChallenge(this);
  }

  /** True while a squad run is in progress on this machine (host or remote client). */
  public isMultiplayerRun(): boolean {
    return actions.isMultiplayerRun(this);
  }

  public setCharacterAppearance(next: CharacterAppearance): void {
    actions.setCharacterAppearance(this, this.state, next);
  }

  public startNewRun(
    seed?: string,
    fromUserGesture = true,
    startingRoom = 1,
    startInBonusRoom = false,
    forcedNpc?: RoomNpcKind,
    startWithTwoWeapons = false,
  ): void {
    actions.startNewRun(
      this,
      this.state,
      seed,
      fromUserGesture,
      startingRoom,
      startInBonusRoom,
      forcedNpc,
      startWithTwoWeapons,
    );
  }

  public retryExpedition(): void {
    hubActions.retryExpedition(this, this.state);
  }

  public skipBossIntro(): void {
    actions.skipBossIntro(this, this.state);
  }

  public switchWeapon(weapon: WeaponId): void {
    actions.switchWeapon(this, this.state, weapon);
  }

  public cycleWeapon(dir: 1 | -1): void {
    actions.cycleWeapon(this, this.state, dir);
  }

  public triggerMelee(): void {
    actions.triggerMelee(this);
  }

  public triggerAbility(): void {
    actions.triggerAbility(this);
  }

  public triggerClassSkill(): void {
    actions.triggerClassSkill(this);
  }

  public spinGashapon(): void {
    actions.spinGashapon(this, this.state);
  }

  public startChallengeWaves(): void {
    actions.startChallengeWaves(this, this.state);
  }

  public openBonusAltar(): void {
    actions.openBonusAltar(this, this.state);
  }

  public openRoomNpc(): void {
    actions.openRoomNpc(this, this.state);
  }

  public interactWeaponDrop(): void {
    actions.interactWeaponDrop(this, this.state);
  }

  public openNarrativeEvent(): void {
    actions.openNarrativeEvent(this, this.state);
  }

  public transmuteCommonRelics(): void {
    actions.transmuteCommonRelics(this, this.state);
  }

  public rerollSeed(): string {
    return actions.rerollSeed(this);
  }

  public setSeed(seed: string): void {
    actions.setSeed(this, this.state, seed);
  }

  public pause(): void {
    actions.pause(this, this.state);
  }

  public resume(): void {
    actions.resume(this, this.state);
  }

  public returnToTitle(): void {
    actions.returnToTitle(this, this.state);
  }
  public getSuspendSavePreview(): RunSavePreview | null { return saveActions.getSuspendSavePreview(this); }
  public resumeSuspendedRun(): boolean { return saveActions.resumeSuspendedRun(this, this.state); }
  public saveAndExitRun(destination: 'title' | 'hub' = 'title'): boolean { return saveActions.saveAndExitRun(this, this.state, destination); }
  public discardSuspendedRun(): void { saveActions.clearSoloRunSuspendSave(this, this.state); }

  public toggleMute(): void { actions.toggleMute(this, this.state); }
  public toggleMusicMute(): void { actions.toggleMusicMute(this, this.state); }
  public setMasterVolume(volume: number): void { actions.setMasterVolume(this, this.state, volume); }
  public setMusicVolume(volume: number): void { actions.setMusicVolume(this, this.state, volume); }
  public setSfxVolume(volume: number): void { actions.setSfxVolume(this, this.state, volume); }
  public setShakeScale(scale: ShakeScale): void { actions.setShakeScale(this, this.state, scale); }
  public setHitstopScale(scale: HitstopScale): void { actions.setHitstopScale(this, this.state, scale); }
  public setLowQualityLighting(enabled: boolean): void { actions.setLowQualityLighting(this, this.state, enabled); }
  public setBloomQuality(quality: BloomQuality): void { actions.setBloomQuality(this, this.state, quality); }
  public setGraphicsQuality(quality: GraphicsQualitySetting): void { actions.setGraphicsQuality(this, this.state, quality); }
  public getRendererDiagnostics(): RendererSelectionResult { return rendererActions.getLiveRendererDiagnostics(this, this.state); }
  public setRendererBackend(backend: RendererBackendId): Promise<RendererSelectionResult> {
    return rendererActions.switchRendererBackend(this, this.state, backend);
  }

  public allocateRpgAttribute(attr: RpgAttributeId): boolean {
    return actions.allocateRpgAttribute(this, this.state, attr);
  }

  public selectRpgAbilityMod(modId: RpgAbilityModId): boolean {
    return actions.selectRpgAbilityMod(this, this.state, modId);
  }

  public selectRpgClass(classId: RpgClassId): boolean {
    return actions.selectRpgClassAction(this, this.state, classId);
  }

  public allocateRpgSkill(nodeId: string): boolean {
    return actions.allocateRpgSkillAction(this, this.state, nodeId);
  }

  public resetRpgClassSkills(): boolean {
    return actions.resetRpgClassSkillsAction(this, this.state);
  }

  public equipRpgGear(uid: string, targetSlot?: EquipmentSlot): boolean {
    return actions.equipRpgGearAction(this, this.state, uid, targetSlot);
  }

  public unequipRpgGear(slot: EquipmentSlot): boolean {
    return actions.unequipRpgGearAction(this, this.state, slot);
  }

  public dismantleRpgGear(uid: string): { ok: boolean; reason?: string } {
    return actions.dismantleRpgGearAction(this, this.state, uid);
  }

  public dismantleRpgGearByRarity(maxRarity: EquipmentRarity): { ok: boolean; dismantledCount: number; reason?: string } {
    return actions.dismantleRpgGearByRarityAction(this, this.state, maxRarity);
  }

  public upgradeRpgGear(uid: string): { ok: boolean; reason?: string } {
    return actions.upgradeRpgGearAction(this, this.state, uid);
  }

  public socketRpgRune(uid: string, runeId: RuneId, socketIndex?: number): { ok: boolean; reason?: string } {
    return actions.socketRpgRuneAction(this, this.state, uid, runeId, socketIndex);
  }

  public unsocketRpgRune(uid: string, socketIndex: number): { ok: boolean; reason?: string } {
    return actions.unsocketRpgRuneAction(this, this.state, uid, socketIndex);
  }

  public toggleRpgGearLock(uid: string): boolean {
    return actions.toggleRpgGearLockAction(this, this.state, uid);
  }

  public voteRouteDoor(doorId: string): void {
    actions.voteRouteDoor(this, this.state, doorId);
  }

  public destroy(): void {
    actions.destroy(this, this.state);
  }

  public subscribeLobby(listener: (s: MultiplayerLobbyState) => void): () => void {
    return coopClient.subscribeLobby(this, this.state, listener);
  }

  public subscribeNotice(listener: (n: MpNotice) => void): () => void {
    return coopClient.subscribeNotice(this.state, listener);
  }

  /** Leaves the squad run and the room, returning to the title screen as a solo player. */
  public leaveCoop(notice?: string): void {
    coopClient.leaveCoop(this, this.state, notice);
  }

  /** Host only: finish the current run and bring the whole squad back to the lobby. */
  public endCoopRunToLobby(): void {
    coopClient.endCoopRunToLobby(this);
  }

  public selectUpgrade(upgradeId: string): void {
    modals.selectUpgrade(this, this.state, upgradeId);
  }

  public rerollUpgrades(): void {
    modals.rerollUpgrades(this, this.state);
  }

  public skipCursedPact(): void {
    modals.skipCursedPact(this, this.state);
  }

  public skipUpgradeForGold(): void {
    modals.skipUpgradeForGold(this, this.state);
  }

  public replaceWeaponSlot(slotIndex: 0 | 1): void {
    modals.replaceWeaponSlot(this, this.state, slotIndex);
  }

  public declineWeaponOffer(): void {
    modals.declineWeaponOffer(this, this.state);
  }

  public enterCityHub(seed?: string, fromUserGesture = true): void {
    hubActions.enterCityHub(this, this.state, seed, fromUserGesture);
  }

  public returnToCityHub(): void {
    hubActions.returnToCityHub(this, this.state);
  }

  public launchExpeditionFromHub(actIdOverride?: CampaignActId, incursionProfile?: IncursionProfileId | null): void {
    hubActions.launchExpeditionFromHub(this, this.state, actIdOverride, incursionProfile);
  }
  public enterWorldRegion(regionId?: string, sectorId?: string, spawnId?: string): void {
    worldRegionActions.enterWorldRegionInController(this, this.state, regionId, sectorId, spawnId);
  }

  public interactHubStation(explicitStation?: HubStationId): HubStationId | null {
    return hubActions.interactHubStation(this, this.state, explicitStation);
  }

  public cycleTrainingDummyMode(mode?: TrainingDummyMode): TrainingDummyMode {
    return hubActions.cycleTrainingDummyModeAction(this, this.state, mode);
  }

  public selectCampaignAct(actId: CampaignActId): { ok: boolean; reason?: string } {
    return hubActions.selectCampaignActAction(this, this.state, actId);
  }

  public selectCampaignRouteStyle(routeStyle: CampaignRouteStyleId): { ok: boolean; reason?: string } {
    return hubActions.selectCampaignRouteStyleAction(this, this.state, routeStyle);
  }

  public acceptHubContract(contractId: string): { ok: boolean; reason?: string } {
    return hubActions.acceptHubContractAction(this, this.state, contractId);
  }

  public abandonHubContract(contractId: string): boolean {
    return hubActions.abandonHubContractAction(this, this.state, contractId);
  }

  public claimHubContract(contractId: string): { ok: boolean; reason?: string } {
    return hubActions.claimHubContractAction(this, this.state, contractId);
  }

  public rerollHubContracts(): { ok: boolean; reason?: string } {
    return hubActions.rerollHubContractsAction(this, this.state);
  }

  public commitCrossroadsDecision(crossroadsId: string, optionId: string): { ok: boolean; reason?: string } {
    return hubActions.commitCrossroadsDecisionAction(this, this.state, crossroadsId, optionId);
  }

  public toggleEndgameModifier(modifierId: string): { ok: boolean; reason?: string } {
    return hubActions.toggleEndgameModifierAction(this, this.state, modifierId);
  }

  public presentRadioComm(commId: string): void { radio.presentRadioComm(this, this.state, commId); }
  public setRadioCardVisible(commId: string | null): void { radio.setRadioCardVisible(this.state, commId); }
  public knockRadio(): boolean { return radio.answerRadioComm(this, this.state); }

  public handleDecisionAction(action: DecisionActionPayload): { ok: boolean; message?: string } {
    return dispatchDecisionAction(this, this.state, action);
  }
}
