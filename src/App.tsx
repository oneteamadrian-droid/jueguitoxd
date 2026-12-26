import { useCallback, useEffect, useRef, useState } from 'react';
import { parseChallengeParams, type FriendChallenge } from './core/challenge';
import { GameController } from './core/GameController';
import { bindCapacitorAndroidLifecycle } from './core/platform/platformBridge';
import { emptyProfile, type Profile } from './core/profile';
import { getCachedWorldSaveV2, syncWorldSaveFromLiveWorld, updateCachedWorldSaveV2 } from './core/save/worldSaveStore';
import type { HudSnapshot, RoomNpcKind } from './core/types';
import { closeTopModalNav } from './engine/input/gamepadNavigation';
import { resolvePreferredRendererBackend } from './renderer/rendererPreference';
import { AppOverlaysHost } from './ui/AppOverlaysHost';
import type { InspectorMainTab } from './ui/BuildInspectorDrawer';
import { useMobileViewport } from './ui/mobile/useMobileViewport';
import { RegionWorldMapModal } from './ui/RegionWorldMapModal';

function shouldShowIntroInitially(): boolean {
  if (typeof window === 'undefined') return true;
  const params = new URLSearchParams(window.location.search);
  return !(params.get('autostart') === '1' || params.get('skipIntro') === '1');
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
  const [showWorldMap, setShowWorldMap] = useState<boolean>(false);
  const [profile, setProfile] = useState<Profile>(emptyProfile());
  const [inRoom, setInRoom] = useState<boolean>(false);
  const [coopMenu, setCoopMenu] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const closeTitleOverlays = useCallback(() => {
    setShowCustomizer(false);
    setShowCodex(false);
    setShowTitleEquipment(false);
    setShowBlacksmith(false);
  }, []);

  const handleFinishIntro = useCallback(() => {
    setShowIntro(false);
    controllerRef.current?.audio.unlock();
  }, []);

  const handleToggleMap = useCallback(() => {
    setShowBuildDrawer(false);
    if (hud?.worldRegion || hud?.phase === 'hub') {
      setShowRouteMap(false);
      setShowWorldMap((open) => {
        if (!open) controllerRef.current?.handleDecisionAction({ kind: 'complete_onboarding', cueId: 'first_map_waypoint' });
        return !open;
      });
    } else {
      setShowWorldMap(false);
      setShowRouteMap((open) => {
        if (!open) controllerRef.current?.handleDecisionAction({ kind: 'complete_onboarding', cueId: 'first_map_waypoint' });
        return !open;
      });
    }
  }, [hud?.worldRegion, hud?.phase]);

  useEffect(() => {
    const phase = hud?.phase;
    if (phase !== 'title') setShowTitleEquipment(false);
    if (phase !== 'playing' && phase !== 'paused' && phase !== 'hub') {
      setShowBuildDrawer(false);
      setShowRouteMap(false);
      setShowWorldMap(false);
    }
  }, [hud?.phase]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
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
        setShowWorldMap(false);
        setShowBuildDrawer((open) => !open);
      } else if (e.code === 'KeyM' && canInspect && phase !== 'hub') {
        e.preventDefault();
        setShowBuildDrawer(false);
        if (hud?.worldRegion) {
          setShowRouteMap(false);
          setShowWorldMap((open) => {
            if (!open) controllerRef.current?.handleDecisionAction({ kind: 'complete_onboarding', cueId: 'first_map_waypoint' });
            return !open;
          });
        } else {
          setShowWorldMap(false);
          setShowRouteMap((open) => {
            if (!open) controllerRef.current?.handleDecisionAction({ kind: 'complete_onboarding', cueId: 'first_map_waypoint' });
            return !open;
          });
        }
      } else if (e.code === 'Escape' && (showBuildDrawer || showRouteMap || showWorldMap) && (phase === 'playing' || phase === 'hub')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setShowBuildDrawer(false);
        setShowRouteMap(false);
        setShowWorldMap(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [hud?.phase, hud?.worldRegion, showBuildDrawer, showRouteMap, showWorldMap, showCustomizer, showCodex, showTitleEquipment, showBlacksmith]);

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
    const rendererBackend = resolvePreferredRendererBackend({ search: window.location.search }).backend;

    const controller = new GameController(canvas, seedParam, { rendererBackend, rendererSearch: window.location.search });
    controllerRef.current = controller;
    if (params.get('debug') === '1') {
      (window as unknown as { __game?: GameController }).__game = controller;
    }

    const unsubscribe = controller.subscribe((snapshot) => setHud(snapshot));
    const unsubProfile = controller.subscribeProfile(setProfile);
    const unsubLobby = controller.subscribeLobby((state) => setInRoom(state.roomCode !== null));
    const unsubNotice = controller.subscribeNotice((n) => {
      if (n.kind === 'menu') setCoopMenu((open) => !open);
      else if (n.kind === 'toast') {
        setToast(n.text);
        window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 6000);
      }
    });

    const unbindPlatform = bindCapacitorAndroidLifecycle({
      closeTopModal: () => closeTopModalNav(),
      togglePause: () => {
        if (controller.fsm.is('paused')) controller.resume();
        else if (controller.fsm.is('playing') || controller.fsm.is('hub')) controller.pause();
      },
      pauseAndFlushOnBackground: () => {
        if (controller.fsm.is('playing') || controller.fsm.is('hub')) controller.pause();
        controller.audio.stopAmbientAtmosphere();
        updateCachedWorldSaveV2(syncWorldSaveFromLiveWorld(controller.world, getCachedWorldSaveV2()));
      },
    });

    if (autostart) {
      controller.startNewRun(undefined, false, startingRoom, startBonus, forcedNpc, startWithTwoWeapons);
    }

    return () => {
      unbindPlatform();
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
  const buildDrawerVisible = Boolean(
    showBuildDrawer && hud && (hud.phase === 'playing' || hud.phase === 'paused' || isHub) && !showCustomizer && !showCodex,
  );
  const routeMapVisible = Boolean(
    showRouteMap && hud?.actRoute && !hud?.worldRegion && (hud.phase === 'playing' || hud.phase === 'paused') && !showCustomizer && !showCodex,
  );
  const worldMapVisible = Boolean(
    showWorldMap && hud && (hud.phase === 'playing' || hud.phase === 'paused' || isHub) && !showCustomizer && !showCodex,
  );

  const handleToggleBuildDrawer = useCallback(() => {
    setShowRouteMap(false);
    setShowWorldMap(false);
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
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className={`block w-full h-full ${isPlaying && !isTouchMode && !buildDrawerVisible && !routeMapVisible && !worldMapVisible ? 'cursor-none' : 'cursor-default'}`}
        />
      </div>

      <AppOverlaysHost
        controller={controllerRef.current}
        hud={hud}
        challenge={challenge}
        profile={profile}
        mobileLayout={mobileLayout}
        isTouchMode={isTouchMode}
        showIntro={showIntro}
        showCustomizer={showCustomizer}
        showCodex={showCodex}
        showTitleEquipment={showTitleEquipment}
        showBlacksmith={showBlacksmith}
        showLobby={showLobby}
        inRoom={inRoom}
        coopMenu={coopMenu}
        toast={toast}
        buildDrawerVisible={buildDrawerVisible}
        buildDrawerTab={buildDrawerTab}
        routeMapVisible={routeMapVisible}
        worldMapOverlay={
          worldMapVisible && hud ? (
            <RegionWorldMapModal
              hud={hud}
              onFastTravel={(targetId) => {
                setShowWorldMap(false);
                controllerRef.current?.handleDecisionAction({ kind: 'fast_travel', targetId });
              }}
              onClose={() => setShowWorldMap(false)}
            />
          ) : null
        }
        onFinishIntro={handleFinishIntro}
        onCloseTitleOverlays={closeTitleOverlays}
        onClearChallenge={() => setChallenge(null)}
        onSetShowCustomizer={setShowCustomizer}
        onSetShowCodex={setShowCodex}
        onSetShowTitleEquipment={setShowTitleEquipment}
        onSetShowBlacksmith={setShowBlacksmith}
        onSetShowLobby={setShowLobby}
        onSetShowBuildDrawer={setShowBuildDrawer}
        onSetShowRouteMap={setShowRouteMap}
        onSetCoopMenu={setCoopMenu}
        onToggleBuildDrawer={handleToggleBuildDrawer}
        onToggleMap={handleToggleMap}
      />
    </main>
  );
}
