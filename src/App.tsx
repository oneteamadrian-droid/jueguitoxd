import { useEffect, useRef, useState } from 'react';
import { parseChallengeParams, type FriendChallenge } from './core/challenge';
import { GameController } from './core/GameController';
import type { HudSnapshot } from './core/types';
import { GameHud } from './ui/GameHud';
import { OfflineIndicator } from './ui/PWAInstallButton';
import { StatusModal } from './ui/StatusModal';
import { TitleOverlay } from './ui/TitleOverlay';
import { TouchControls } from './ui/TouchControls';
import { UpgradeModal } from './ui/UpgradeModal';

function detectTouchCapable(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('touch') === '1') return true;
  if (params.get('touch') === '0') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth <= 820
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<GameController | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [challenge, setChallenge] = useState<FriendChallenge | null>(null);
  const [isTouchMode, setIsTouchMode] = useState<boolean>(() => detectTouchCapable());

  useEffect(() => {
    const onResize = () => setIsTouchMode(detectTouchCapable());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const params = new URLSearchParams(window.location.search);
    const parsedChallenge = parseChallengeParams(window.location.search);
    setChallenge(parsedChallenge);
    const seedParam = parsedChallenge?.seed ?? params.get('seed') ?? undefined;
    const autostart = params.get('autostart') === '1';
    const roomParam = Number(params.get('room') || 1);
    const startingRoom = Number.isFinite(roomParam) && roomParam >= 1 ? Math.floor(roomParam) : 1;

    const controller = new GameController(canvas, seedParam);
    controllerRef.current = controller;

    const unsubscribe = controller.subscribe((snapshot) => {
      setHud(snapshot);
    });

    if (autostart) {
      controller.startNewRun(undefined, false, startingRoom);
    }

    return () => {
      unsubscribe();
      controller.destroy();
      controllerRef.current = null;
    };
  }, []);

  const isPlaying = hud?.phase === 'playing';
  const showTouchControls = Boolean(isPlaying && isTouchMode);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#070b13]">
      {/* Isolated Canvas mount: HUD state updates never recreate or reset the loop */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className={`block w-full h-full ${isPlaying && !isTouchMode ? 'cursor-none' : 'cursor-default'}`}
        />
      </div>

      {hud?.phase === 'title' && (
        <TitleOverlay
          seed={hud.seed}
          bestScore={hud.bestScore}
          challenge={challenge}
          isTouchDevice={isTouchMode}
          onStart={(seed) => controllerRef.current?.startNewRun(seed)}
          onRerollSeed={() => {
            setChallenge(null);
            return controllerRef.current?.rerollSeed() ?? hud.seed;
          }}
          onSeedChange={(seed) => controllerRef.current?.setSeed(seed)}
        />
      )}

      {hud && (hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'upgrade') && (
        <GameHud
          hud={hud}
          showTouchControls={showTouchControls}
          onSelectWeapon={(w) => controllerRef.current?.switchWeapon(w)}
          onToggleMute={() => controllerRef.current?.toggleMute()}
          onPause={() => controllerRef.current?.pause()}
          onRestart={() => controllerRef.current?.startNewRun()}
        />
      )}

      {hud && showTouchControls && (
        <TouchControls
          dashReadyPct={hud.dashReadyPct}
          trackingLocked={hud.trackingLocked}
          activeWeapon={hud.activeWeapon}
          onMove={(x, y) => controllerRef.current?.input.setVirtualMove(x, y)}
          onAim={(dx, dy, firing) => {
            controllerRef.current?.audio.unlock();
            controllerRef.current?.input.setVirtualAim(dx, dy, firing);
          }}
          onDash={() => {
            controllerRef.current?.audio.unlock();
            controllerRef.current?.input.triggerVirtualDash();
          }}
          onTrackChange={(active) => {
            controllerRef.current?.audio.unlock();
            controllerRef.current?.input.setVirtualTrack(active);
          }}
          onCycleWeapon={() => {
            controllerRef.current?.audio.unlock();
            controllerRef.current?.cycleWeapon(1);
          }}
        />
      )}

      {hud?.phase === 'upgrade' && (
        <UpgradeModal
          roomNumber={hud.roomNumber}
          choices={hud.upgradeChoices}
          onSelect={(id) => controllerRef.current?.selectUpgrade(id)}
        />
      )}

      {hud && (hud.phase === 'paused' || hud.phase === 'gameover') && (
        <StatusModal
          hud={hud}
          onResume={() => controllerRef.current?.resume()}
          onRestart={() => controllerRef.current?.startNewRun()}
          onReturnToTitle={() => controllerRef.current?.returnToTitle()}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}
