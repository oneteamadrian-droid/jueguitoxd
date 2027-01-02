import { ENGINE_CONFIG } from './config';
import type { CharacterAppearance, HudSnapshot, RoomNpcKind, WeaponId } from './types';
import { bindHostFxCollector } from './netSnapshot';
import { addEarning } from './rpg/earnings';
import { GameLoop } from '../engine/GameLoop';
import type { MultiplayerClient, MultiplayerLobbyState } from '../engine/MultiplayerClient';
import type { IncursionProfileId } from '../data/incursionProfiles';
import type { CampaignActId, CampaignRouteStyleId } from '../data/campaignActs';
import type { DifficultyModeId } from '../data/difficultyModes';
import type { HitstopScale, ShakeScale } from '../data/feel';
import type { BloomQuality, GraphicsQualitySetting } from '../data/visualPalette';
import type {
  AmarraLivingStationId,
  AmarraRouteId,
  AmarraStationInteractionResult,
  HubStationId,
  TrainingDummyMode,
} from './hub/cityHubState';
import { bindCampaignCombatTracker } from './rpg/campaignAndContracts';
import type { Profile } from './profile';
import type { RendererBackendId, RendererSelectionResult } from '../renderer/rendererContract';
import * as actions from './controller/controllerActions';
import * as coopClient from './controller/controllerCoopClient';
import {
  bindReactiveCombatAudioEvents,
  bindWeaponMemoryEvents,
} from './controller/controllerAtmosphereBridge';
import * as feedback from './controller/controllerFeedback';
import {
  attachControllerCanvasInput,
  GameControllerBase,
  type GameControllerRendererOptions,
  type HudSubscriber,
  type MpNotice,
} from './controller/GameControllerBase';
import * as hubActions from './controller/controllerHubActions';
import * as loopDriver from './controller/controllerLoop';
import * as modals from './controller/controllerModals';
import * as radio from './controller/controllerRadioComms';
import * as rendererActions from './controller/controllerRenderer';
import * as saveActions from './controller/controllerSaveActions';
import * as worldRegionActions from './controller/controllerWorldRegion';
import { dispatchDecisionAction, type DecisionActionPayload } from './controller/controllerDecisions';
import { emitHudNow } from './controller/controllerState';
import * as localCoop from './controller/localCoop';
import type { PadPairing } from './controller/localCoop';
import { chooseActiveSquadAlly, type SquadPointChoiceResult } from '../systems/squadRosterSystem';
import { describeWeaponMemory } from '../systems/weaponMemorySystem';
import type { SquadAllyId } from '../data/squadAllies';
import type { CampaignSlotId, CampaignSlotSummary } from './save/campaignSlots';
import type { RunSavePreview } from './save/runSaveTypes';

export type { GameControllerRendererOptions, HudSubscriber, MpNotice };

/**
 * Orchestrates the fixed-timestep GameLoop, World, Systems, Boss Intro presentation,
 * Multi-Aesthetic switcher, Sanctuary Gashapon/Challenge/Altar interactions,
 * EventBus, AudioEngine, Camera, InputManager, and IGameRenderer presentation backend.
 */
export class GameController extends GameControllerBase {
  public readonly loop: GameLoop;
  public readonly net: MultiplayerClient;

  constructor(
    canvas: HTMLCanvasElement,
    initialSeed?: string,
    rendererOptions?: GameControllerRendererOptions,
  ) {
    super(canvas, initialSeed, rendererOptions);
    rendererActions.bindRendererRuntimeListeners(this, this.state);

    this.camera.snapTo(this.world.room.width * 0.5, this.world.room.height * 0.5);

    feedback.bindAudioAndJuiceEvents(this, this.state);
    bindReactiveCombatAudioEvents(this);
    bindWeaponMemoryEvents(this);
    radio.bindRadioCommEvents(this, this.state);
    saveActions.bindRunSaveEvents(this, this.state);
    saveActions.syncControllerProfileFromRpg(this, this.state);
    bindCampaignCombatTracker(this.world);
    bindHostFxCollector(this.world, this.state.fxBuffer, () => this.world.netRole === 'host');
    this.world.guestEarnings = (slot, earning) => {
      const list = this.state.earned.get(slot) ?? [];
      addEarning(list, earning);
      this.state.earned.set(slot, list);
    };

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

    attachControllerCanvasInput(
      canvas,
      this.input,
      this.audio,
      this.state,
      (code) => feedback.handleShortcut(this, this.state, code),
      (dir) => {
        if (this.fsm.is('playing') || this.fsm.is('hub')) {
          this.cycleWeapon(dir);
        }
      },
    );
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

  public interactStoryRoom(): void {
    actions.interactStoryRoom(this, this.state);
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

  // ---- two on this machine ----
  /** Every way of sharing out the pads that are plugged in now; empty without one for the second player. */
  public listPadPairings(): PadPairing[] { return localCoop.listPadPairings(); }
  public getPadPairing(): PadPairing | null { return localCoop.getPadPairing(this.state); }
  public setPadPairing(pads: PadPairing): boolean { return localCoop.getPadPairing(this.state) !== null && localCoop.bindLocalPads(this, this.state, pads); }
  /** From the title both come in through Amarra. */
  public startLocalCoop(pads?: PadPairing): boolean {
    if (!localCoop.addLocalCoopPartner(this, this.state, pads)) return false;
    if (this.fsm.is('title')) this.enterCityHub();
    return true;
  }
  /** The second player leaves. If the game was stopped for them, it goes on. */
  public continueSolo(): void {
    if (localCoop.removeLocalCoopPartner(this, this.state)) this.resume();
  }
  public getSuspendSavePreview(): RunSavePreview | null { return saveActions.getSuspendSavePreview(this); }
  public resumeSuspendedRun(): boolean { return saveActions.resumeSuspendedRun(this, this.state); }
  public saveAndExitRun(destination: 'title' | 'hub' = 'title'): boolean { return saveActions.saveAndExitRun(this, this.state, destination); }
  public discardSuspendedRun(): void { saveActions.clearSoloRunSuspendSave(this, this.state); }
  public listCampaignSlots(): CampaignSlotSummary[] { return saveActions.listCampaignSlots(); }
  public getActiveCampaignSlot(): CampaignSlotId { return saveActions.getActiveCampaignSlot(); }
  public selectCampaignSlot(slotId: CampaignSlotId): CampaignSlotId { return saveActions.selectCampaignSlot(this, this.state, slotId); }
  public startNewCampaign(slotId?: CampaignSlotId, seed?: string): CampaignSlotId { return saveActions.startNewCampaign(this, this.state, slotId, seed); }

  public toggleMute(): void { actions.toggleMute(this, this.state); }
  public toggleMusicMute(): void { actions.toggleMusicMute(this, this.state); }
  public setMasterVolume(volume: number): void { actions.setMasterVolume(this, this.state, volume); }
  public setMusicVolume(volume: number): void { actions.setMusicVolume(this, this.state, volume); }
  public setSfxVolume(volume: number): void { actions.setSfxVolume(this, this.state, volume); }
  public getDifficultyMode(): DifficultyModeId { return actions.getDifficultyMode(this); }
  public setDifficultyMode(mode: DifficultyModeId): void { actions.setDifficultyMode(this, this.state, mode); }
  public setShakeScale(scale: ShakeScale): void { actions.setShakeScale(this, this.state, scale); }
  public setHitstopScale(scale: HitstopScale): void { actions.setHitstopScale(this, this.state, scale); }
  public setLowQualityLighting(enabled: boolean): void { actions.setLowQualityLighting(this, this.state, enabled); }
  public setBloomQuality(quality: BloomQuality): void { actions.setBloomQuality(this, this.state, quality); }
  public setGraphicsQuality(quality: GraphicsQualitySetting): void { actions.setGraphicsQuality(this, this.state, quality); }
  public getRendererDiagnostics(): RendererSelectionResult { return rendererActions.getLiveRendererDiagnostics(this, this.state); }
  public setRendererBackend(backend: RendererBackendId): Promise<RendererSelectionResult> {
    return rendererActions.switchRendererBackend(this, this.state, backend);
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

  public interactAmarraStation(stationId: AmarraLivingStationId): AmarraStationInteractionResult | null {
    return hubActions.interactAmarraLivingStationAction(this, this.state, stationId);
  }

  public selectAmarraCampaignRoute(routeId: AmarraRouteId): { ok: boolean; label?: string; reason?: string } {
    return hubActions.selectAmarraCampaignRouteAction(this, this.state, routeId);
  }

  public getReyesNotebookOpeningPage(): number { return hubActions.getReyesNotebookOpeningPageAction(); }
  public getReyesNotebookPageCount(): number { return hubActions.getReyesNotebookPageCountAction(); }
  public readReyesNotebookPage(index: number): void { hubActions.readReyesNotebookPageAction(this, index); }
  public correctReyesReport(): boolean { return hubActions.correctReyesReportAction(this, this.state); }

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

  public chooseActiveSquadAlly(allyId: SquadAllyId): SquadPointChoiceResult {
    const res = chooseActiveSquadAlly(this.world, allyId);
    if (res.ok) emitHudNow(this, this.state);
    return res;
  }

  public describeWeaponMemory(weaponId: WeaponId): readonly string[] {
    return describeWeaponMemory(weaponId);
  }
}
