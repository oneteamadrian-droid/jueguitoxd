import React, { useState } from 'react';
import type { FriendChallenge } from '../core/challenge';
import { CONTEXT_LOSS_NOTICE_TEXT } from '../core/controller/controllerContextLoss';
import type { GameController } from '../core/GameController';
import type { Profile } from '../core/profile';
import type { HudSnapshot } from '../core/types';
import { Act1LetterOverlay } from './Act1LetterOverlay';
import { BossIntroOverlay } from './BossIntroOverlay';
import { BuildInspectorDrawer, type InspectorMainTab } from './BuildInspectorDrawer';
import { CharacterCustomizer } from './CharacterCustomizer';
import { CodexModal } from './CodexModal';
import { CoopEndModal, CoopMenu, SquadHud, Toast } from './CoopOverlays';
import { GameHud } from './GameHud';
import { HubOverlayHud } from './hub/HubOverlayHud';
import { IntroSplash } from './IntroSplash';
import type { MobileLayoutState } from './mobile/viewportLayout';
import { MultiplayerLobby } from './MultiplayerLobby';
import { OfflineIndicator } from './PWAInstallButton';
import { RadioCommsOverlay } from './RadioCommsOverlay';
import { SceneOverlay } from './SceneOverlay';
import { BlacksmithForgeModal } from './rpg/BlacksmithForgeModal';
import { TitleEquipmentModal } from './rpg/EquipmentPaperDollTab';
import { NarrativeEventModal } from './rpg/NarrativeEventModal';
import { RunRouteMapModal } from './rpg/RunRouteMapModal';
import { StatusModal } from './StatusModal';
import { TitleOverlay } from './TitleOverlay';
import { TouchControls } from './TouchControls';
import { UpgradeModal } from './UpgradeModal';

export interface AppOverlaysHostProps {
  controller: GameController | null;
  hud: HudSnapshot | null;
  challenge: FriendChallenge | null;
  profile: Profile;
  mobileLayout: MobileLayoutState;
  isTouchMode: boolean;
  showIntro: boolean;
  showCustomizer: boolean;
  showCodex: boolean;
  showTitleEquipment: boolean;
  showBlacksmith: boolean;
  showLobby: boolean;
  inRoom: boolean;
  coopMenu: boolean;
  toast: string | null;
  buildDrawerVisible: boolean;
  buildDrawerTab: InspectorMainTab;
  routeMapVisible: boolean;
  worldMapOverlay?: React.ReactNode;
  onFinishIntro: () => void;
  onCloseTitleOverlays: () => void;
  onClearChallenge: () => void;
  onSetShowCustomizer: (v: boolean) => void;
  onSetShowCodex: (v: boolean) => void;
  onSetShowTitleEquipment: (v: boolean) => void;
  onSetShowBlacksmith: (v: boolean) => void;
  onSetShowLobby: (v: boolean) => void;
  onSetShowBuildDrawer: (v: boolean) => void;
  onSetShowRouteMap: (v: boolean) => void;
  onSetCoopMenu: (v: boolean) => void;
  onToggleBuildDrawer: () => void;
  onToggleMap: () => void;
}

export const AppOverlaysHost: React.FC<AppOverlaysHostProps> = ({
  controller,
  hud,
  challenge,
  profile,
  mobileLayout,
  isTouchMode,
  showIntro,
  showCustomizer,
  showCodex,
  showTitleEquipment,
  showBlacksmith,
  showLobby,
  inRoom,
  coopMenu,
  toast,
  buildDrawerVisible,
  buildDrawerTab,
  routeMapVisible,
  worldMapOverlay,
  onFinishIntro,
  onCloseTitleOverlays,
  onClearChallenge,
  onSetShowCustomizer,
  onSetShowCodex,
  onSetShowTitleEquipment,
  onSetShowBlacksmith,
  onSetShowLobby,
  onSetShowBuildDrawer,
  onSetShowRouteMap,
  onSetCoopMenu,
  onToggleBuildDrawer,
  onToggleMap,
}) => {
  const isPlaying = hud?.phase === 'playing';
  const isHub = hud?.phase === 'hub';
  const isSquadRun = Boolean(hud && hud.multiplayerMode !== 'solo');
  const isHostPlayer = Boolean(hud && !hud.isRemoteClient);
  const iOwnModal = Boolean(hud && hud.modalOwnerSlot === hud.localPlayerSlot);
  const menuOpen = coopMenu && isSquadRun && (hud?.phase === 'playing' || hud?.phase === 'upgrade' || isHub);
  const lobbyOpen = !showIntro && hud?.phase === 'title' && (showLobby || inRoom);
  const showTouchControls = Boolean((isPlaying || isHub) && isTouchMode);
  const [hubModalOpen, setHubModalOpen] = useState(false);
  const [sceneHoldsRadio, setSceneHoldsRadio] = useState(false);
  const radioCanTransmit = Boolean(
    (isPlaying || isHub) && !showIntro && !sceneHoldsRadio && !hubModalOpen && !menuOpen && !buildDrawerVisible && !routeMapVisible &&
    !worldMapOverlay && !showBlacksmith && !showCustomizer && !showCodex && !hud?.decisions?.activeModal,
  );

  return (
    <>
      {showIntro && <IntroSplash onFinish={onFinishIntro} />}

      {!showIntro && hud?.phase === 'title' && !lobbyOpen && (
        <TitleOverlay
          seed={hud.seed}
          bestScore={hud.bestScore}
          challenge={challenge}
          appearance={hud.appearance}
          rpg={hud.rpg}
          isTouchDevice={isTouchMode}
          onStart={(seed) => { onCloseTitleOverlays(); controller?.enterCityHub(seed); }}
          onResumeRun={() => { onCloseTitleOverlays(); controller?.resumeSuspendedRun(); }}
          onDiscardSave={() => controller?.discardSuspendedRun()}
          onRerollSeed={() => { onClearChallenge(); return controller?.rerollSeed() ?? hud.seed; }}
          onSeedChange={(seed) => controller?.setSeed(seed)}
          onOpenCustomizer={() => onSetShowCustomizer(true)}
          onOpenCodex={() => onSetShowCodex(true)}
          onOpenMultiplayer={() => onSetShowLobby(true)}
          onStartDaily={() => { onCloseTitleOverlays(); onClearChallenge(); controller?.startDailyChallenge(); }}
          onAllocateAttribute={(attr) => controller?.allocateRpgAttribute(attr)}
          onSelectClass={(classId) => controller?.selectRpgClass(classId)}
          onOpenEquipment={() => onSetShowTitleEquipment(true)}
          onOpenBlacksmith={() => onSetShowBlacksmith(true)}
          profile={profile}
          dailySeedCode={controller?.getDailySeed() ?? ''}
        />
      )}

      {!showIntro && hud?.phase === 'title' && showTitleEquipment && hud.rpg?.equipment && (
        <TitleEquipmentModal
          equipment={hud.rpg.equipment}
          onEquipGear={(uid, slot) => controller?.equipRpgGear(uid, slot)}
          onUnequipGear={(slot) => controller?.unequipRpgGear(slot)}
          onOpenBlacksmith={() => { onSetShowTitleEquipment(false); onSetShowBlacksmith(true); }}
          onClose={() => onSetShowTitleEquipment(false)}
        />
      )}

      {lobbyOpen && controller && hud && (
        <MultiplayerLobby
          controller={controller}
          appearance={hud.appearance}
          seed={hud.seed}
          onClose={() => onSetShowLobby(false)}
        />
      )}

      {hud?.phase === 'boss_intro' && hud.boss && (
        <BossIntroOverlay
          boss={hud.boss}
          stageNumber={hud.floorNumber}
          aestheticLabel={hud.activeAestheticLabel}
          onSkip={() => controller?.skipBossIntro()}
        />
      )}

      {hud && (hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'upgrade') && (
        <GameHud
          hud={hud}
          showTouchControls={showTouchControls}
          mobileLayout={mobileLayout}
          buildDrawerOpen={buildDrawerVisible}
          onToggleBuildDrawer={onToggleBuildDrawer}
          onToggleRouteMap={onToggleMap}
          onVoteDoor={(doorId) => controller?.voteRouteDoor(doorId)}
          onSelectWeapon={(w) => controller?.switchWeapon(w)}
          onMelee={() => controller?.triggerMelee()}
          onAbility={() => controller?.triggerAbility()}
          onClassSkill={() => controller?.triggerClassSkill()}
          onOpenAltar={() => controller?.openBonusAltar()}
          onSpinGashapon={() => controller?.spinGashapon()}
          onStartChallenge={() => controller?.startChallengeWaves()}
          onOpenNpc={() => controller?.openRoomNpc()}
          onInteractWeaponDrop={() => controller?.interactWeaponDrop()}
          onOpenNarrativeEvent={() => controller?.openNarrativeEvent()}
          onTransmuteCommons={() => controller?.transmuteCommonRelics()}
          onToggleMute={() => controller?.toggleMute()}
          onToggleMusicMute={() => controller?.toggleMusicMute()}
          onPause={() => controller?.pause()}
          onRestart={() => controller?.retryExpedition()}
          onDecisionAction={(action) => controller?.handleDecisionAction(action)}
        />
      )}

      {buildDrawerVisible && hud && (
        <BuildInspectorDrawer
          hud={hud}
          initialTab={buildDrawerTab}
          onAllocateAttribute={(attr) => controller?.allocateRpgAttribute(attr)}
          onSelectAbilityMod={(modId) => controller?.selectRpgAbilityMod(modId)}
          onAllocateSkill={(nodeId) => controller?.allocateRpgSkill(nodeId)}
          onResetSkills={() => controller?.resetRpgClassSkills()}
          onEquipGear={(uid, slot) => controller?.equipRpgGear(uid, slot)}
          onUnequipGear={(slot) => controller?.unequipRpgGear(slot)}
          onOpenBlacksmith={() => onSetShowBlacksmith(true)}
          onVoteDoor={(doorId) => controller?.voteRouteDoor(doorId)}
          onClose={() => onSetShowBuildDrawer(false)}
        />
      )}

      {routeMapVisible && hud?.actRoute && (
        <RunRouteMapModal
          actRoute={hud.actRoute}
          isMultiplayer={isSquadRun}
          onVoteDoor={(doorId) => controller?.voteRouteDoor(doorId)}
          onClose={() => onSetShowRouteMap(false)}
        />
      )}

      {worldMapOverlay}

      {hud && isHub && controller && (
        <HubOverlayHud
          hud={hud}
          controller={controller}
          isTouchMode={isTouchMode}
          onOpenBlacksmith={() => onSetShowBlacksmith(true)}
          onOpenBuildDrawer={onToggleBuildDrawer}
          onOpenCodex={() => onSetShowCodex(true)}
          onOpenWorldMap={onToggleMap}
          onReturnToTitle={() => controller.returnToTitle()}
          onModalOpenChange={setHubModalOpen}
        />
      )}

      {hud && (hud.phase === 'playing' || hud.phase === 'upgrade' || isHub) && (
        <SquadHud hud={hud} compactMobile={mobileLayout.isMobileCompactHud} />
      )}

      {hud?.phase === 'playing' && hud.act1Letter && (
        <Act1LetterOverlay letter={hud.act1Letter} mobileLayout={mobileLayout} />
      )}

      {controller && (
        <RadioCommsOverlay
          controller={controller}
          canTransmit={radioCanTransmit}
          isTitle={hud?.phase === 'title'}
          mobileLayout={mobileLayout}
        />
      )}

      {controller && (
        <SceneOverlay
          controller={controller}
          mobileLayout={mobileLayout}
          onHoldsRadioChange={setSceneHoldsRadio}
        />
      )}

      {hud && showTouchControls && (
        <TouchControls
          dashReadyPct={hud.dashReadyPct}
          meleeReadyPct={hud.meleeReadyPct}
          abilityReadyPct={hud.abilityReadyPct}
          classSkillReadyPct={hud.rpg?.classSkillReadyPct ?? 1}
          classSkillGlyph={hud.rpg?.classGlyph}
          classSkillColor={hud.rpg?.classAccentColor}
          hyperReflexActive={hud.hyperReflexActive}
          activeWeapon={hud.activeWeapon}
          unlockedWeapons={hud.unlockedWeapons}
          pendingBuildPoints={(hud.rpg?.unspentPoints ?? 0) + (hud.rpg?.skillPointsAvailable ?? 0)}
          mobileLayout={mobileLayout}
          onMove={(x, y) => controller?.input.setVirtualMove(x, y)}
          onAim={(dx, dy, firing) => { controller?.audio.unlock(); controller?.input.setVirtualAim(dx, dy, firing); }}
          onMelee={() => controller?.triggerMelee()}
          onDash={() => { controller?.audio.unlock(); controller?.input.triggerVirtualDash(); }}
          onAbility={() => controller?.triggerAbility()}
          onClassSkill={() => controller?.triggerClassSkill()}
          onCycleWeapon={() => { controller?.audio.unlock(); controller?.cycleWeapon(1); }}
          onToggleBuildDrawer={onToggleBuildDrawer}
          onPause={() => controller?.pause()}
          hubInteractLabel={isHub ? hud.hub?.nearStation?.name ?? null : null}
          onHubInteract={isHub ? () => controller?.interactHubStation() : undefined}
          onRecognizeHold={isPlaying && hud.nearWaveringEcho ? (held) => controller?.input.setVirtualInteract(held) : undefined}
        />
      )}

      {hud?.phase === 'upgrade' && iOwnModal && hud.upgradeMode === 'narrative_event' && (
        <NarrativeEventModal
          hud={hud}
          choices={hud.upgradeChoices}
          onSelect={(id) => controller?.selectUpgrade(id)}
          onDismiss={() => controller?.skipCursedPact()}
        />
      )}

      {hud?.phase === 'upgrade' && iOwnModal && hud.upgradeMode !== 'narrative_event' && (
        <UpgradeModal
          mode={hud.upgradeMode}
          stageNumber={hud.floorNumber}
          bossWeaponOffer={hud.bossWeaponOffer}
          pendingWeaponOffer={hud.pendingWeaponOffer}
          unlockedWeapons={hud.unlockedWeapons}
          weaponLevels={hud.weaponLevels}
          runSynergies={hud.runSynergies}
          npcUsesLeft={hud.npcUsesLeft}
          choices={hud.upgradeChoices}
          gold={hud.gold}
          rerollCost={hud.rerollCost}
          skipRewardGold={hud.skipRewardGold}
          onSelect={(id) => controller?.selectUpgrade(id)}
          onReroll={() => controller?.rerollUpgrades()}
          onSkipCursedPact={() => controller?.skipCursedPact()}
          onSkipForGold={() => controller?.skipUpgradeForGold()}
          onReplaceWeaponSlot={(slot) => controller?.replaceWeaponSlot(slot)}
          onDeclineWeaponOffer={() => controller?.declineWeaponOffer()}
          onOpenBlacksmith={() => onSetShowBlacksmith(true)}
        />
      )}

      {!showIntro && showBlacksmith && hud?.rpg?.equipment && (
        <BlacksmithForgeModal
          equipment={hud.rpg.equipment}
          onUpgradeGear={(uid) => controller?.upgradeRpgGear(uid)}
          onSocketRune={(uid, runeId, idx) => controller?.socketRpgRune(uid, runeId, idx)}
          onUnsocketRune={(uid, idx) => controller?.unsocketRpgRune(uid, idx)}
          onDismantleGear={(uid) => controller?.dismantleRpgGear(uid)}
          onDismantleByRarity={(rar) => controller?.dismantleRpgGearByRarity(rar)}
          onToggleLockGear={(uid) => controller?.toggleRpgGearLock(uid)}
          onClose={() => onSetShowBlacksmith(false)}
        />
      )}

      {hud && isSquadRun && hud.phase === 'gameover' && (
        <CoopEndModal
          hud={hud}
          isHost={isHostPlayer}
          onRetry={() => controller?.retryExpedition()}
          onReturnToHub={() => controller?.returnToCityHub()}
          onBackToLobby={() => controller?.endCoopRunToLobby()}
          onLeave={() => controller?.leaveCoop()}
        />
      )}

      {menuOpen && (
        <CoopMenu
          isHost={isHostPlayer}
          onResume={() => onSetCoopMenu(false)}
          onLeave={() => { onSetCoopMenu(false); controller?.leaveCoop(); }}
          onBackToLobby={() => { onSetCoopMenu(false); controller?.endCoopRunToLobby(); }}
        />
      )}

      {hud && !isSquadRun && (hud.phase === 'paused' || hud.phase === 'gameover') && !showCustomizer && !showCodex && (
        <StatusModal
          hud={hud}
          onResume={() => controller?.resume()}
          onSaveAndExit={() => controller?.saveAndExitRun('title')}
          onRestart={() => controller?.retryExpedition()}
          onReturnToHub={() => controller?.returnToCityHub()}
          onReturnToTitle={() => controller?.returnToTitle()}
          onOpenCustomizer={() => onSetShowCustomizer(true)}
          onOpenCodex={() => onSetShowCodex(true)}
          onSetShakeScale={(scale) => controller?.setShakeScale(scale)}
          onSetHitstopScale={(scale) => controller?.setHitstopScale(scale)}
          onSetLowQualityLighting={(low) => controller?.setLowQualityLighting(low)}
          onSetBloomQuality={(quality) => controller?.setBloomQuality(quality)}
          onSetGraphicsQuality={(quality) => controller?.setGraphicsQuality(quality)}
          onSetRendererBackend={(backend) => { void controller?.setRendererBackend(backend); }}
          onSetMasterVolume={(volume) => controller?.setMasterVolume(volume)}
          onSetMusicVolume={(volume) => controller?.setMusicVolume(volume)}
          onSetSfxVolume={(volume) => controller?.setSfxVolume(volume)}
          onResetOnboarding={() => controller?.handleDecisionAction({ kind: 'reset_onboarding' })}
        />
      )}

      {hud && showCustomizer && (
        <CharacterCustomizer
          appearance={hud.appearance}
          onChange={(next) => controller?.setCharacterAppearance(next)}
          onClose={() => onSetShowCustomizer(false)}
        />
      )}

      {showCodex && <CodexModal onClose={() => onSetShowCodex(false)} />}

      {hud?.contextLost && (
        <div
          data-testid="webgl-context-loss-notice"
          role="status"
          aria-live="assertive"
          className="pointer-events-none fixed inset-x-0 top-1/2 -translate-y-1/2 z-50 flex justify-center px-4 select-none"
        >
          <div className="y2k-cut-sm border border-[#c9973e] bg-[#090b10]/95 px-5 py-2.5 font-mono text-sm font-bold tracking-wider text-[#e5dfd2] shadow-2xl">
            {CONTEXT_LOSS_NOTICE_TEXT}
          </div>
        </div>
      )}

      <Toast text={toast} />
      <OfflineIndicator />
    </>
  );
};
