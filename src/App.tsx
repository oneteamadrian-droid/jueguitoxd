import { useCallback, useEffect, useRef, useState } from 'react';
import { parseChallengeParams, type FriendChallenge } from './core/challenge';
import { GameController } from './core/GameController';
import { parseRendererBackend } from './renderer/rendererContract';
import type { HudSnapshot, RoomNpcKind } from './core/types';
import { BossIntroOverlay } from './ui/BossIntroOverlay';
import { BuildInspectorDrawer, type InspectorMainTab } from './ui/BuildInspectorDrawer';
import { CharacterCustomizer } from './ui/CharacterCustomizer';
import { CodexModal } from './ui/CodexModal';
import { CoopEndModal, CoopMenu, SquadHud, Toast } from './ui/CoopOverlays';
import { GameHud } from './ui/GameHud';
import { IntroSplash } from './ui/IntroSplash';
import { emptyProfile, type Profile } from './core/profile';
import { MultiplayerLobby } from './ui/MultiplayerLobby';
import { OfflineIndicator } from './ui/PWAInstallButton';
import { NarrativeEventModal } from './ui/rpg/NarrativeEventModal';
import { BlacksmithForgeModal } from './ui/rpg/BlacksmithForgeModal';
import { TitleEquipmentModal } from './ui/rpg/EquipmentPaperDollTab';
import { RunRouteMapModal } from './ui/rpg/RunRouteMapModal';
import { HubOverlayHud } from './ui/hub/HubOverlayHud';
import { StatusModal } from './ui/StatusModal';
import { TitleOverlay } from './ui/TitleOverlay';
import { TouchControls } from './ui/TouchControls';
import { UpgradeModal } from './ui/UpgradeModal';
import { useMobileViewport } from './ui/mobile/useMobileViewport';

function shouldShowIntroInitially(): boolean {
  if (typeof window === 'undefined') return true;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1' || params.get('skipIntro') === '1') {
    return false;
  }
  return true;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<GameController | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [challenge, setChallenge] = useState<FriendChallenge | null>(null);
  const mobileLayout = useMobileViewport();
  const isTouchMode = mobileLayout.isTouchMode;
  const [showIntro, setShowIntro] = useState<boolean>(() => shouldShowIntroInitially());
  const [showCustomizer, setShowCustomizer] = useState<boolean>(false);
  const [showCodex, setShowCodex] = useState<boolean>(false);
  const [showTitleEquipment, setShowTitleEquipment] = useState<boolean>(false);
  const [showBlacksmith, setShowBlacksmith] = useState<boolean>(false);
  const [showLobby, setShowLobby] = useState<boolean>(false);
  const [showBuildDrawer, setShowBuildDrawer] = useState<boolean>(false);
  const [buildDrawerTab, setBuildDrawerTab] = useState<InspectorMainTab>('build');
  const [showRouteMap, setShowRouteMap] = useState<boolean>(false);
  const [profile, setProfile] = useState<Profile>(emptyProfile());
  const [inRoom, setInRoom] = useState<boolean>(false);
  const [coopMenu, setCoopMenu] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const closeTitleOverlays = useCallback(() => {
    setShowCustomizer(false); setShowCodex(false); setShowTitleEquipment(false); setShowBlacksmith(false);
  }, []);

  const handleFinishIntro = useCallback(() => {
    setShowIntro(false);
    controllerRef.current?.audio.unlock();
  }, []);

  useEffect(() => {
    const phase = hud?.phase;
    if (phase !== 'title') setShowTitleEquipment(false);
    if (phase !== 'playing' && phase !== 'paused' && phase !== 'hub') {
      setShowBuildDrawer(false);
      setShowRouteMap(false);
    }
  }, [hud?.phase]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const phase = hud?.phase;
      const canInspect = (phase === 'playing' || phase === 'paused' || phase === 'hub') && !showCustomizer && !showCodex;

      if (e.code === 'Escape' && showBlacksmith) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setShowBlacksmith(false);
      } else if (e.code === 'Escape' && showTitleEquipment && phase === 'title') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setShowTitleEquipment(false);
      } else if (e.code === 'Tab' && canInspect) {
        e.preventDefault();
        setShowRouteMap(false);
        setShowBuildDrawer((open) => !open);
      } else if (e.code === 'KeyM' && canInspect && phase !== 'hub') {
        e.preventDefault();
        setShowBuildDrawer(false);
        setShowRouteMap((open) => !open);
      } else if (e.code === 'Escape' && (showBuildDrawer || showRouteMap) && (phase === 'playing' || phase === 'hub')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setShowBuildDrawer(false);
        setShowRouteMap(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [hud?.phase, showBuildDrawer, showRouteMap, showCustomizer, showCodex, showTitleEquipment, showBlacksmith]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const params = new URLSearchParams(window.location.search);
    const parsedChallenge = parseChallengeParams(window.location.search);
    setChallenge(parsedChallenge);
    const seedParam = parsedChallenge?.seed ?? params.get('seed') ?? undefined;
    const autostart = params.get('autostart') === '1';
    const startBonus = params.get('bonus') === '1';
    const roomParam = Number(params.get('room') || 1);
    const startingRoom = Number.isFinite(roomParam) && roomParam >= 1 ? Math.floor(roomParam) : 1;
    const npcParam = params.get('npc');
    const forcedNpc: RoomNpcKind | undefined =
      npcParam === 'blacksmith' || npcParam === 'healer' ? npcParam : undefined;
    const startWithTwoWeapons = params.get('weapons') === '2';
    const rendererBackend = parseRendererBackend(window.location.search);

    const controller = new GameController(canvas, seedParam, { rendererBackend, rendererSearch: window.location.search });
    controllerRef.current = controller;
    if (params.get('debug') === '1') {
      // Test/diagnostic hook only (never active in normal play).
      (window as unknown as { __game?: GameController }).__game = controller;
    }

    const unsubscribe = controller.subscribe((snapshot) => {
      setHud(snapshot);
    });
    const unsubProfile = controller.subscribeProfile(setProfile);
    const unsubLobby = controller.subscribeLobby((state) => setInRoom(state.roomCode !== null));
    const unsubNotice = controller.subscribeNotice((n) => {
      if (n.kind === 'menu') {
        setCoopMenu((open) => !open);
      } else if (n.kind === 'toast') {
        setToast(n.text);
        window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 6000);
      }
    });

    if (autostart) {
      controller.startNewRun(
        undefined,
        false,
        startingRoom,
        startBonus,
        forcedNpc,
        startWithTwoWeapons,
      );
    }

    return () => {
      unsubscribe();
      unsubLobby();
      unsubProfile();
      unsubNotice();
      window.clearTimeout(toastTimer.current);
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  const isPlaying = hud?.phase === 'playing';
  const isHub = hud?.phase === 'hub';
  const isSquadRun = Boolean(hud && hud.multiplayerMode !== 'solo');
  const isHostPlayer = Boolean(hud && !hud.isRemoteClient);
  const iOwnModal = Boolean(hud && hud.modalOwnerSlot === hud.localPlayerSlot);
  const menuOpen = coopMenu && isSquadRun && (hud?.phase === 'playing' || hud?.phase === 'upgrade' || isHub);
  const lobbyOpen = !showIntro && hud?.phase === 'title' && (showLobby || inRoom);
  const showTouchControls = Boolean((isPlaying || isHub) && isTouchMode);
  const buildDrawerVisible = Boolean(
    showBuildDrawer && hud && (hud.phase === 'playing' || hud.phase === 'paused' || isHub) && !showCustomizer && !showCodex,
  );
  const routeMapVisible = Boolean(
    showRouteMap && hud?.actRoute && (hud.phase === 'playing' || hud.phase === 'paused') && !showCustomizer && !showCodex,
  );

  const handleToggleBuildDrawer = useCallback(() => {
    setShowRouteMap(false);
    setShowBuildDrawer((open) => {
      if (!open && hud) {
        if ((hud.rpg?.unspentPoints ?? 0) > 0) setBuildDrawerTab('character');
        else if ((hud.rpg?.skillPointsAvailable ?? 0) > 0) setBuildDrawerTab('skills');
      }
      return !open;
    });
  }, [hud]);

  return (
    <main className="relative app-viewport overflow-hidden bg-[#060609]">
      {/* Canvas aislado */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className={`block w-full h-full ${isPlaying && !isTouchMode && !buildDrawerVisible && !routeMapVisible ? 'cursor-none' : 'cursor-default'}`}
        />
      </div>

      {/* Pantalla inicial de presentación "oneteamadrian" */}
      {showIntro && <IntroSplash onFinish={handleFinishIntro} />}

      {!showIntro && hud?.phase === 'title' && !lobbyOpen && (
        <TitleOverlay
          seed={hud.seed}
          bestScore={hud.bestScore}
          challenge={challenge}
          appearance={hud.appearance}
          rpg={hud.rpg}
          isTouchDevice={isTouchMode}
          onStart={(seed) => { closeTitleOverlays(); controllerRef.current?.enterCityHub(seed); }}
          onResumeRun={() => { closeTitleOverlays(); controllerRef.current?.resumeSuspendedRun(); }}
          onDiscardSave={() => controllerRef.current?.discardSuspendedRun()}
          onRerollSeed={() => { setChallenge(null); return controllerRef.current?.rerollSeed() ?? hud.seed; }}
          onSeedChange={(seed) => controllerRef.current?.setSeed(seed)}
          onOpenCustomizer={() => setShowCustomizer(true)}
          onOpenCodex={() => setShowCodex(true)}
          onOpenMultiplayer={() => setShowLobby(true)}
          onStartDaily={() => { closeTitleOverlays(); setChallenge(null); controllerRef.current?.startDailyChallenge(); }}
          onAllocateAttribute={(attr) => controllerRef.current?.allocateRpgAttribute(attr)}
          onSelectClass={(classId) => controllerRef.current?.selectRpgClass(classId)}
          onOpenEquipment={() => setShowTitleEquipment(true)}
          onOpenBlacksmith={() => setShowBlacksmith(true)}
          profile={profile}
          dailySeedCode={controllerRef.current?.getDailySeed() ?? ''}
        />
      )}

      {!showIntro && hud?.phase === 'title' && showTitleEquipment && hud.rpg?.equipment && (
        <TitleEquipmentModal
          equipment={hud.rpg.equipment}
          onEquipGear={(uid, slot) => controllerRef.current?.equipRpgGear(uid, slot)}
          onUnequipGear={(slot) => controllerRef.current?.unequipRpgGear(slot)}
          onOpenBlacksmith={() => { setShowTitleEquipment(false); setShowBlacksmith(true); }}
          onClose={() => setShowTitleEquipment(false)}
        />
      )}

      {lobbyOpen && controllerRef.current && hud && (
        <MultiplayerLobby
          controller={controllerRef.current}
          appearance={hud.appearance}
          seed={hud.seed}
          onClose={() => setShowLobby(false)}
        />
      )}

      {hud?.phase === 'boss_intro' && hud.boss && (
        <BossIntroOverlay
          boss={hud.boss}
          stageNumber={hud.floorNumber}
          aestheticLabel={hud.activeAestheticLabel}
          onSkip={() => controllerRef.current?.skipBossIntro()}
        />
      )}

      {hud && (hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'upgrade') && (
        <GameHud
          hud={hud}
          showTouchControls={showTouchControls}
          mobileLayout={mobileLayout}
          buildDrawerOpen={buildDrawerVisible}
          onToggleBuildDrawer={handleToggleBuildDrawer}
          onToggleRouteMap={() => {
            setShowBuildDrawer(false);
            setShowRouteMap((open) => !open);
          }}
          onVoteDoor={(doorId) => controllerRef.current?.voteRouteDoor(doorId)}
          onSelectWeapon={(w) => controllerRef.current?.switchWeapon(w)}
          onMelee={() => controllerRef.current?.triggerMelee()}
          onAbility={() => controllerRef.current?.triggerAbility()}
          onClassSkill={() => controllerRef.current?.triggerClassSkill()}
          onOpenAltar={() => controllerRef.current?.openBonusAltar()}
          onSpinGashapon={() => controllerRef.current?.spinGashapon()}
          onStartChallenge={() => controllerRef.current?.startChallengeWaves()}
          onOpenNpc={() => controllerRef.current?.openRoomNpc()}
          onInteractWeaponDrop={() => controllerRef.current?.interactWeaponDrop()}
          onOpenNarrativeEvent={() => controllerRef.current?.openNarrativeEvent()}
          onTransmuteCommons={() => controllerRef.current?.transmuteCommonRelics()}
          onToggleMute={() => controllerRef.current?.toggleMute()}
          onToggleMusicMute={() => controllerRef.current?.toggleMusicMute()}
          onPause={() => controllerRef.current?.pause()}
          onRestart={() => controllerRef.current?.startNewRun()}
          onDecisionAction={(action) => controllerRef.current?.handleDecisionAction(action)}
        />
      )}

      {buildDrawerVisible && hud && (
        <BuildInspectorDrawer
          hud={hud}
          initialTab={buildDrawerTab}
          onAllocateAttribute={(attr) => controllerRef.current?.allocateRpgAttribute(attr)}
          onSelectAbilityMod={(modId) => controllerRef.current?.selectRpgAbilityMod(modId)}
          onAllocateSkill={(nodeId) => controllerRef.current?.allocateRpgSkill(nodeId)}
          onResetSkills={() => controllerRef.current?.resetRpgClassSkills()}
          onEquipGear={(uid, slot) => controllerRef.current?.equipRpgGear(uid, slot)}
          onUnequipGear={(slot) => controllerRef.current?.unequipRpgGear(slot)}
          onOpenBlacksmith={() => setShowBlacksmith(true)}
          onVoteDoor={(doorId) => controllerRef.current?.voteRouteDoor(doorId)}
          onClose={() => setShowBuildDrawer(false)}
        />
      )}

      {routeMapVisible && hud?.actRoute && (
        <RunRouteMapModal
          actRoute={hud.actRoute}
          isMultiplayer={isSquadRun}
          onVoteDoor={(doorId) => controllerRef.current?.voteRouteDoor(doorId)}
          onClose={() => setShowRouteMap(false)}
        />
      )}

      {hud && isHub && controllerRef.current && (
        <HubOverlayHud
          hud={hud}
          controller={controllerRef.current}
          isTouchMode={isTouchMode}
          onOpenBlacksmith={() => setShowBlacksmith(true)}
          onOpenBuildDrawer={handleToggleBuildDrawer}
          onOpenCodex={() => setShowCodex(true)}
          onReturnToTitle={() => controllerRef.current?.returnToTitle()}
        />
      )}

      {hud && (hud.phase === 'playing' || hud.phase === 'upgrade' || isHub) && (
        <SquadHud hud={hud} compactMobile={mobileLayout.isMobileCompactHud} />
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
          onMove={(x, y) => controllerRef.current?.input.setVirtualMove(x, y)}
          onAim={(dx, dy, firing) => { controllerRef.current?.audio.unlock(); controllerRef.current?.input.setVirtualAim(dx, dy, firing); }}
          onMelee={() => controllerRef.current?.triggerMelee()}
          onDash={() => { controllerRef.current?.audio.unlock(); controllerRef.current?.input.triggerVirtualDash(); }}
          onAbility={() => controllerRef.current?.triggerAbility()}
          onClassSkill={() => controllerRef.current?.triggerClassSkill()}
          onCycleWeapon={() => { controllerRef.current?.audio.unlock(); controllerRef.current?.cycleWeapon(1); }}
          onToggleBuildDrawer={handleToggleBuildDrawer}
          onPause={() => controllerRef.current?.pause()}
          hubInteractLabel={isHub ? hud.hub?.nearStation?.name ?? null : null}
          onHubInteract={isHub ? () => controllerRef.current?.interactHubStation() : undefined}
        />
      )}

      {hud?.phase === 'upgrade' && iOwnModal && hud.upgradeMode === 'narrative_event' && (
        <NarrativeEventModal
          hud={hud}
          choices={hud.upgradeChoices}
          onSelect={(id) => controllerRef.current?.selectUpgrade(id)}
          onDismiss={() => controllerRef.current?.skipCursedPact()}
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
          onSelect={(id) => controllerRef.current?.selectUpgrade(id)}
          onReroll={() => controllerRef.current?.rerollUpgrades()}
          onSkipCursedPact={() => controllerRef.current?.skipCursedPact()}
          onSkipForGold={() => controllerRef.current?.skipUpgradeForGold()}
          onReplaceWeaponSlot={(slot) => controllerRef.current?.replaceWeaponSlot(slot)}
          onDeclineWeaponOffer={() => controllerRef.current?.declineWeaponOffer()}
          onOpenBlacksmith={() => setShowBlacksmith(true)}
        />
      )}

      {!showIntro && showBlacksmith && hud?.rpg?.equipment && (
        <BlacksmithForgeModal
          equipment={hud.rpg.equipment}
          onUpgradeGear={(uid) => controllerRef.current?.upgradeRpgGear(uid)}
          onSocketRune={(uid, runeId, idx) => controllerRef.current?.socketRpgRune(uid, runeId, idx)}
          onUnsocketRune={(uid, idx) => controllerRef.current?.unsocketRpgRune(uid, idx)}
          onDismantleGear={(uid) => controllerRef.current?.dismantleRpgGear(uid)}
          onDismantleByRarity={(rar) => controllerRef.current?.dismantleRpgGearByRarity(rar)}
          onToggleLockGear={(uid) => controllerRef.current?.toggleRpgGearLock(uid)}
          onClose={() => setShowBlacksmith(false)}
        />
      )}

      {hud && isSquadRun && hud.phase === 'gameover' && (
        <CoopEndModal
          hud={hud}
          isHost={isHostPlayer}
          onRetry={() => controllerRef.current?.startNewRun()}
          onReturnToHub={() => controllerRef.current?.returnToCityHub()}
          onBackToLobby={() => controllerRef.current?.endCoopRunToLobby()}
          onLeave={() => controllerRef.current?.leaveCoop()}
        />
      )}

      {menuOpen && (
        <CoopMenu
          isHost={isHostPlayer}
          onResume={() => setCoopMenu(false)}
          onLeave={() => {
            setCoopMenu(false);
            controllerRef.current?.leaveCoop();
          }}
          onBackToLobby={() => {
            setCoopMenu(false);
            controllerRef.current?.endCoopRunToLobby();
          }}
        />
      )}

      {hud && !isSquadRun && (hud.phase === 'paused' || hud.phase === 'gameover') && !showCustomizer && !showCodex && (
        <StatusModal
          hud={hud}
          onResume={() => controllerRef.current?.resume()}
          onSaveAndExit={() => controllerRef.current?.saveAndExitRun('title')}
          onRestart={() => controllerRef.current?.startNewRun()}
          onReturnToHub={() => controllerRef.current?.returnToCityHub()}
          onReturnToTitle={() => controllerRef.current?.returnToTitle()}
          onOpenCustomizer={() => setShowCustomizer(true)}
          onOpenCodex={() => setShowCodex(true)}
          onSetShakeScale={(scale) => controllerRef.current?.setShakeScale(scale)} onSetHitstopScale={(scale) => controllerRef.current?.setHitstopScale(scale)} onSetLowQualityLighting={(low) => controllerRef.current?.setLowQualityLighting(low)}
        />
      )}

      {hud && showCustomizer && (
        <CharacterCustomizer
          appearance={hud.appearance}
          onChange={(next) => controllerRef.current?.setCharacterAppearance(next)}
          onClose={() => setShowCustomizer(false)}
        />
      )}

      {showCodex && <CodexModal onClose={() => setShowCodex(false)} />}

      <Toast text={toast} />
      <OfflineIndicator />
    </main>
  );
}
