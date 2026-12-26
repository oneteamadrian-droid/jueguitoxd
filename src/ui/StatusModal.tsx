import React, { useEffect, useRef, useState } from 'react';
import type { HudSnapshot } from '../core/types';
import { HITSTOP_SCALE_OPTIONS, SHAKE_SCALE_OPTIONS, type HitstopScale, type ShakeScale } from '../data/feel';
import { GRAPHICS_QUALITY_OPTIONS, type BloomQuality, type GraphicsQualitySetting } from '../data/visualPalette';
import type { RendererBackendId } from '../renderer/rendererContract';
import { registerModalNav } from '../engine/input/gamepadNavigation';
import { getReduceMotionPreference, setReduceMotionPreference } from '../systems/atmosphereAndCamera';
import { resetOnboardingProgress } from '../systems/diegeticOnboarding';
import { RendererSettingsControl } from './RendererSettingsControl';
import { ShareSeedButton } from './ShareSeedButton';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onSaveAndExit?: () => void;
  onRestart: () => void;
  onReturnToHub?: () => void;
  onReturnToTitle: () => void;
  onOpenCustomizer: () => void;
  onOpenCodex: () => void;
  onSetShakeScale: (scale: ShakeScale) => void;
  onSetHitstopScale?: (scale: HitstopScale) => void;
  onSetLowQualityLighting?: (enabled: boolean) => void;
  onSetBloomQuality?: (quality: BloomQuality) => void;
  onSetGraphicsQuality?: (quality: GraphicsQualitySetting) => void;
  onSetRendererBackend?: (backend: RendererBackendId) => void;
  onSetMasterVolume?: (volume: number) => void;
  onSetMusicVolume?: (volume: number) => void;
  onSetSfxVolume?: (volume: number) => void;
  onResetOnboarding?: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onSaveAndExit,
  onRestart,
  onReturnToHub,
  onReturnToTitle,
  onOpenCustomizer,
  onOpenCodex,
  onSetShakeScale,
  onSetHitstopScale,
  onSetLowQualityLighting,
  onSetBloomQuality,
  onSetGraphicsQuality,
  onSetRendererBackend,
  onSetMasterVolume,
  onSetMusicVolume,
  onSetSfxVolume,
  onResetOnboarding,
}) => {
  const isGameOver = hud.phase === 'gameover';
  const cardRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const onResumeRef = useRef(onResume);
  onResumeRef.current = onResume;
  useEffect(() => registerModalNav({
    id: isGameOver ? 'gameover-modal' : 'pause-modal',
    getContainer: () => cardRef.current,
    onClose: () => { if (!isGameOver) onResumeRef.current(); },
  }), [isGameOver]);
  const [reduceMotion, setReduceMotion] = useState<boolean>(() => getReduceMotionPreference());
  // The panel lets the hero hit the floor first (`HERO_FALL_SEC`). It already works while it is not visible.
  useEffect(() => {
    if (!isGameOver || getReduceMotionPreference()) return;
    backdropRef.current?.animate?.([{ opacity: 0 }, { opacity: 0, offset: 0.75 }, { opacity: 1 }], { duration: 1200 });
  }, [isGameOver]);
  const [guidesReset, setGuidesReset] = useState<boolean>(false);
  const toggleReduceMotion = (): void => setReduceMotion(setReduceMotionPreference(!reduceMotion));
  const handleResetOnboarding = (): void => {
    if (onResetOnboarding) onResetOnboarding();
    else resetOnboardingProgress();
    setGuidesReset(true);
  };
  const canSaveAndExit = !isGameOver && hud.multiplayerMode === 'solo' && Boolean(hud.stageMinimap) && Boolean(onSaveAndExit);
  const roomHasLivingEnemies = hud.enemiesRemaining > 0 && !hud.roomCleared;

  return (
    <div
      ref={backdropRef}
      data-testid={isGameOver ? 'gameover-modal' : 'pause-modal'}
      className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#060609]/90 y2k-scanlines"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
      <div
        ref={cardRef}
        data-gamepad-nav-root="true"
        className={`y2k-frame y2k-frame-reticle w-full max-w-md p-5 sm:p-6 my-auto shrink-0 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll ${
          isGameOver ? 'border-[#d92638]' : 'border-[#5a5f6b]'
        }`}
      >
        <div
          aria-hidden="true"
          className={`y2k-hatch h-1.5 w-full mb-3 border-b border-[#060609] ${
            isGameOver ? 'bg-[#d92638]/40' : 'bg-[#c9973e]/30'
          }`}
        />

        <div className={`y2k-label text-[10px] font-bold mb-1 ${isGameOver ? 'text-[#d92638]' : 'text-[#c9973e]'}`}>
          {isGameOver ? 'TERMINAL // FIN DE LA INCURSIÓN' : `PAUSA // ${hud.biomeName}`}
        </div>

        <h2 className="font-display font-bold text-3xl uppercase tracking-[0.06em] text-[#e5dfd2] mb-1">
          {isGameOver ? 'Has Caído' : 'Pausa Táctica'}
        </h2>

        {isGameOver && hud.defeatReason && (
          <p className="text-xs font-mono text-[#d92638] border-l-2 border-[#d92638] pl-2.5 py-0.5 mb-3">
            {hud.defeatReason}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 my-4">
          <div className="bg-[#08090c] border border-[#3a3e47] p-2.5">
            <div className="y2k-label text-[9px] text-[#9b968a]">PTS // PUNTOS</div>
            <div className="font-mono-tabular font-bold text-base text-[#e5dfd2] mt-0.5">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#08090c] border border-[#3a3e47] p-2.5">
            <div className="y2k-label text-[9px] text-[#9b968a]">MAX // RÉCORD</div>
            <div className="font-mono-tabular font-bold text-base text-[#c9973e] mt-0.5">
              {hud.bestScore.toLocaleString()}
            </div>
          </div>
          <div className="bg-[#08090c] border border-[#3a3e47] p-2.5">
            <div className="y2k-label text-[9px] text-[#9b968a]">SEC // PROGRESO</div>
            <div className="font-mono-tabular font-bold text-sm text-[#e5dfd2] mt-0.5">
              E{hud.floorNumber} · Sala {hud.roomInStage || 1}
            </div>
          </div>
          <div className="bg-[#08090c] border border-[#3a3e47] p-2.5">
            <div className="y2k-label text-[9px] text-[#9b968a]">AU / MLD</div>
            <div className="font-mono-tabular font-bold text-sm mt-0.5">
              <span className="text-[#c9973e]">{hud.gold}</span>
              <span className="text-[#5a5f6b]"> / </span>
              <span className={hud.curses > 0 ? 'text-[#d92638]' : 'text-[#9b968a]'}>{hud.curses}</span>
            </div>
          </div>
        </div>

        {hud.appliedUpgrades.length > 0 && (
          <div className="mb-4">
            <div className="y2k-label text-[9px] text-[#9b968a] mb-1">RELIQUIAS Y PACTOS //</div>
            <div className="text-xs font-mono text-[#dad5c7] bg-[#08090c] border border-[#3a3e47] p-2 leading-relaxed">
              {hud.appliedUpgrades.join(' // ')}
            </div>
          </div>
        )}

        {!isGameOver && (
          <div className="mb-4 bg-[#08090c] border border-[#3a3e47] p-2.5 space-y-2.5">
            {(onSetMasterVolume || onSetMusicVolume || onSetSfxVolume) && (
              <div className="space-y-1.5 pb-1.5 border-b border-[#23262f]">
                <div className="y2k-label text-[9px] text-[#c9973e]">AUDIO // MEZCLA COMERCIAL</div>
                {onSetMasterVolume && (
                  <label className="block">
                    <div className="flex items-center justify-between text-[9px] font-mono mb-0.5">
                      <span className="text-[#9b968a]">MASTER</span>
                      <span className="font-bold text-[#e5dfd2]">{Math.round((hud.masterVolume ?? 0.85) * 100)}%</span>
                    </div>
                    <input
                      type="range" min={0} max={100} step={5} aria-label="Volumen Master"
                      data-testid="master-volume-slider"
                      value={Math.round((hud.masterVolume ?? 0.85) * 100)}
                      onChange={(e) => onSetMasterVolume(Number(e.target.value) / 100)}
                      className="w-full accent-[#c9973e] cursor-pointer"
                    />
                  </label>
                )}
                {onSetMusicVolume && (
                  <label className="block">
                    <div className="flex items-center justify-between text-[9px] font-mono mb-0.5">
                      <span className="text-[#9b968a]">MÚSICA</span>
                      <span className="font-bold text-[#e5dfd2]">{Math.round((hud.musicVolume ?? 0.75) * 100)}%</span>
                    </div>
                    <input
                      type="range" min={0} max={100} step={5} aria-label="Volumen de Música"
                      data-testid="music-volume-slider"
                      value={Math.round((hud.musicVolume ?? 0.75) * 100)}
                      onChange={(e) => onSetMusicVolume(Number(e.target.value) / 100)}
                      className="w-full accent-[#c9973e] cursor-pointer"
                    />
                  </label>
                )}
                {onSetSfxVolume && (
                  <label className="block">
                    <div className="flex items-center justify-between text-[9px] font-mono mb-0.5">
                      <span className="text-[#9b968a]">SFX / COMBATE</span>
                      <span className="font-bold text-[#e5dfd2]">{Math.round((hud.sfxVolume ?? 0.9) * 100)}%</span>
                    </div>
                    <input
                      type="range" min={0} max={100} step={5} aria-label="Volumen de Efectos SFX"
                      data-testid="sfx-volume-slider"
                      value={Math.round((hud.sfxVolume ?? 0.9) * 100)}
                      onChange={(e) => onSetSfxVolume(Number(e.target.value) / 100)}
                      className="w-full accent-[#c9973e] cursor-pointer"
                    />
                  </label>
                )}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="y2k-label text-[9px] text-[#9b968a]">CÁMARA, SACUDIDA Y HÁPTICA</span>
                <span className="text-[10px] font-mono font-bold text-[#c9973e]">
                  {Math.round(hud.shakeScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                aria-label="Intensidad de sacudida de pantalla"
                data-testid="shake-scale-slider"
                value={Math.round(hud.shakeScale * 100)}
                onChange={(e) => onSetShakeScale(Number(e.target.value) / 100)}
                className="w-full accent-[#c9973e] mb-1.5 cursor-pointer"
              />
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Sacudida de Pantalla">
                {SHAKE_SCALE_OPTIONS.map((opt) => {
                  const active = Math.abs(hud.shakeScale - opt.value) < 0.001;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      data-testid={`shake-scale-${opt.label.toLowerCase()}`}
                      aria-pressed={active}
                      onClick={() => onSetShakeScale(opt.value)}
                      className={`y2k-cut-sm min-h-[30px] font-mono text-[11px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
                          : 'bg-[#12141a] hover:bg-[#1b1e26] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {onSetHitstopScale && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="y2k-label text-[9px] text-[#9b968a]">HIT STOP (IMPACTO)</span>
                  <span className="text-[10px] font-mono font-bold text-[#c9973e]">
                    {Math.round(hud.hitstopScale * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Intensidad de Hit Stop">
                  {HITSTOP_SCALE_OPTIONS.map((opt) => {
                    const active = hud.hitstopScale === opt.value;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        data-testid={`hitstop-scale-${opt.label.replace('%', '')}`}
                        aria-pressed={active}
                        onClick={() => onSetHitstopScale(opt.value)}
                        className={`y2k-cut-sm min-h-[30px] font-mono text-[11px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
                            : 'bg-[#12141a] hover:bg-[#1b1e26] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {onSetLowQualityLighting && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#23262f]">
                <span className="y2k-label text-[9px] text-[#9b968a]">ILUMINACIÓN 2D</span>
                <button
                  type="button"
                  data-testid="low-quality-lighting-toggle"
                  aria-pressed={!hud.lowQualityLighting}
                  onClick={() => onSetLowQualityLighting(!hud.lowQualityLighting)}
                  className={`y2k-cut-sm px-3 min-h-[30px] font-mono text-[11px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                    !hud.lowQualityLighting
                      ? 'bg-[#102623] border-[#2ea893] text-[#34d399]'
                      : 'bg-[#12141a] border-[#3a3e47] text-[#9b968a]'
                  }`}
                >
                  {hud.lowQualityLighting ? 'BAJA (OFF)' : 'ALTA (ON)'}
                </button>
              </div>
            )}

            {(onSetGraphicsQuality || onSetBloomQuality) && (
              <div className="pt-1 border-t border-[#23262f]">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="y2k-label text-[9px] text-[#9b968a]">CALIDAD GRÁFICA</span>
                  <span className="text-[10px] font-mono font-bold text-[#c9973e] uppercase">
                    {(hud.graphicsQuality ?? hud.bloomQuality) === 'auto'
                      ? 'AUTOMÁTICO'
                      : (hud.graphicsQuality ?? hud.bloomQuality).toUpperCase()}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label="Calidad Gráfica">
                  {GRAPHICS_QUALITY_OPTIONS.map((opt) => {
                    const currentQuality = hud.graphicsQuality ?? hud.bloomQuality;
                    const active = currentQuality === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`graphics-quality-${opt.value}`}
                        aria-pressed={active}
                        onClick={() => {
                          if (onSetGraphicsQuality) onSetGraphicsQuality(opt.value);
                          else if (opt.value !== 'auto') onSetBloomQuality?.(opt.value);
                        }}
                        className={`y2k-cut-sm min-h-[30px] font-mono text-[11px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#211b10] border-[#c9973e] text-[#e5dfd2]'
                            : 'bg-[#12141a] hover:bg-[#1b1e26] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {onSetRendererBackend && (
              <RendererSettingsControl
                diagnostics={hud.rendererDiagnostics}
                onSelectBackend={onSetRendererBackend}
              />
            )}

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#23262f]">
              <span className="y2k-label text-[9px] text-[#9b968a]">REDUCIR MOVIMIENTO</span>
              <button
                type="button"
                data-testid="reduce-motion-toggle"
                aria-pressed={reduceMotion}
                onClick={toggleReduceMotion}
                className={`y2k-cut-sm px-3 min-h-[30px] font-mono text-[11px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                  reduceMotion
                    ? 'bg-[#211b10] border-[#c9973e] text-[#fde047]'
                    : 'bg-[#12141a] border-[#3a3e47] text-[#9b968a]'
                }`}
              >
                {reduceMotion ? 'ACTIVO (ON)' : 'NORMAL (OFF)'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#23262f]">
              <span className="y2k-label text-[9px] text-[#9b968a]">GUÍAS DIEGÉTICAS</span>
              <button
                type="button"
                data-testid="reset-onboarding-button"
                onClick={handleResetOnboarding}
                className={`y2k-cut-sm px-3 min-h-[30px] font-mono text-[11px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                  guidesReset
                    ? 'bg-[#102623] border-[#2ea893] text-[#34d399]'
                    : 'bg-[#12141a] hover:bg-[#1b1e26] border-[#c89b54]/70 text-[#e5dfd2]'
                }`}
              >
                {guidesReset ? '✓ REINICIADAS' : 'REINICIAR'}
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {!isGameOver && (
            <button
              type="button"
              onClick={onResume}
              className="y2k-btn-primary w-full min-h-[46px] font-display font-bold uppercase tracking-[0.14em] text-base cursor-pointer"
            >
              Reanudar Partida
            </button>
          )}

          {canSaveAndExit && (
            <button
              type="button"
              data-testid="save-and-exit-button"
              onClick={onSaveAndExit}
              className="y2k-btn-ghost w-full min-h-[46px] px-3 py-1.5 border-[#2ea893] bg-[#0b1917]/90 hover:bg-[#102623] text-[#e5dfd2] cursor-pointer flex flex-col items-center justify-center leading-tight"
            >
              <span className="font-display font-bold uppercase tracking-[0.14em] text-sm text-[#34d399]">
                💾 Guardar y Salir
              </span>
              {roomHasLivingEnemies && (
                <span className="text-[10px] font-mono text-[#fbbf24] mt-0.5">
                  Se reanudará al inicio de esta sala
                </span>
              )}
            </button>
          )}

          {!isGameOver && (
            <button
              type="button"
              onClick={onOpenCustomizer}
              className="y2k-btn-ghost w-full min-h-[44px] border-[#c9973e]/75 font-mono text-xs font-bold uppercase tracking-[0.14em] cursor-pointer"
            >
              Personalizar Personaje
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCodex}
            className="y2k-btn-ghost w-full min-h-[42px] border-[#c9973e]/65 font-mono text-xs font-bold uppercase tracking-[0.14em] cursor-pointer"
          >
            ◈ Abrir Códice
          </button>

          {onReturnToHub && (
            <button
              type="button"
              data-testid="return-to-hub-button"
              onClick={onReturnToHub}
              className={`w-full min-h-[46px] font-display font-bold uppercase tracking-[0.14em] text-base cursor-pointer ${
                isGameOver ? 'y2k-btn-primary' : 'y2k-btn-ghost border-[#2ea893]/80'
              }`}
            >
              Volver a Amarra
            </button>
          )}

          <button
            type="button"
            onClick={onRestart}
            className="y2k-btn-ghost w-full min-h-[44px] font-display font-bold uppercase tracking-[0.14em] text-sm cursor-pointer"
          >
            {isGameOver ? 'Reintentar Directo' : 'Reiniciar Expedición'}
          </button>

          <ShareSeedButton
            seed={hud.seed}
            score={isGameOver ? hud.score : undefined}
            room={isGameOver ? hud.roomNumber : undefined}
            label={isGameOver ? 'Retar a Alguien' : 'Compartir Semilla'}
            fullWidth
          />

          <button
            type="button"
            onClick={onReturnToTitle}
            className="w-full min-h-[42px] bg-transparent hover:bg-[#171920] border border-transparent hover:border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2] font-mono text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer"
          >
            Volver al Menú Principal
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};
