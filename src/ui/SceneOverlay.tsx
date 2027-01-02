import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameController } from '../core/GameController';
import {
  IDLE_SCENE_SNAPSHOT,
  subscribeSceneState,
  type SceneSnapshot,
} from '../core/narrative/sceneDirector';
import { RADIO_SPEAKERS } from '../data/radioCommsCatalog';
import {
  ACT1_LAMP_AMBER_HEX,
  FIGURE_HEX,
  FRIENDLY_WARM_HEX,
  getPalette,
  PICKUP_ROLE_HEX,
  UI_ROLE_HEX,
} from '../data/visualPalette';
import { getRadioBreathTiming } from '../engine/audio/sfxRadioComms';
import { resolveSubtitlePlacement, SubtitleLine } from './hud/Subtitle';
import { useHudMode, useScreenText } from './hud/useScreenClarity';
import type { MobileLayoutState } from './mobile/viewportLayout';
import { ScenePortrait } from './scene/ScenePortrait';
import { StagedScene } from './scene/StagedScene';

const HOLD_SKIP_MS = 550;
const HOLD_TICK_MS = 32;

export interface SceneOverlayProps {
  controller: GameController;
  mobileLayout: MobileLayoutState;
  onHoldsRadioChange?: (holds: boolean) => void;
}

/**
 * Renders active Scene Director beats identically across `hybrid` and `?renderer=canvas`:
 * - `fullscreen` / `cinematic`: dark concrete + sodium-amber painted-cast portrait stage, always skippable
 * - `framing` (Encuadre): subtle letterbox vignette + painted portrait card, partial control, one line at a time
 * - staged in the room (`scene.staged`): only the words, over the game itself
 * - `radio_live` / `playable`: non-blocking live subtitle in the shared voice slot
 */
export const SceneOverlay: React.FC<SceneOverlayProps> = ({
  controller,
  mobileLayout,
  onHoldsRadioChange,
}) => {
  const [scene, setScene] = useState<SceneSnapshot>(IDLE_SCENE_SNAPSHOT);
  const [voiceStartedLineId, setVoiceStartedLineId] = useState<string | null>(null);
  const [skipHoldProgress, setSkipHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  const cancelHoldSkip = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setSkipHoldProgress(0);
  }, []);

  const isGuest = controller.world.netRole === 'client';
  const canSkip = scene.skippable && !isGuest;

  const startHoldSkip = useCallback(() => {
    if (!canSkip) return;
    cancelHoldSkip();
    holdStartRef.current = Date.now();
    holdTimerRef.current = window.setInterval(() => {
      const ratio = Math.min(1, (Date.now() - holdStartRef.current) / HOLD_SKIP_MS);
      setSkipHoldProgress(ratio);
      if (ratio >= 1) {
        cancelHoldSkip();
        controller.handleDecisionAction({ kind: 'skip_scene' });
      }
    }, HOLD_TICK_MS);
  }, [canSkip, cancelHoldSkip, controller]);

  useEffect(() => subscribeSceneState(controller.world, setScene), [controller]);

  useEffect(() => {
    onHoldsRadioChange?.(scene.active && scene.holdsRadio);
    if (!scene.active) cancelHoldSkip();
    return () => {
      if (!scene.active) return;
      cancelHoldSkip();
    };
  }, [scene.active, scene.holdsRadio, onHoldsRadioChange, cancelHoldSkip]);

  useEffect(() => () => onHoldsRadioChange?.(false), [onHoldsRadioChange]);

  const shown = scene.currentLine;
  // Out of a staged scene, every voice comes through the radio.
  const currentLine = shown?.speaker ? { ...shown, speaker: shown.speaker } : null;
  useEffect(() => {
    if (!currentLine) {
      setVoiceStartedLineId(null);
      return undefined;
    }
    setVoiceStartedLineId(null);
    const timing = getRadioBreathTiming(currentLine.speaker);
    const timer = window.setTimeout(() => setVoiceStartedLineId(currentLine.id), timing.voiceStartMs);
    return () => window.clearTimeout(timer);
  }, [currentLine?.id, currentLine?.speaker]);

  const hudMode = useHudMode();
  const isFullscreenMode = scene.mode === 'fullscreen' || scene.mode === 'cinematic';
  const isFramingMode = scene.mode === 'framing';
  useScreenText('scene', scene.active && (isFullscreenMode || isFramingMode || Boolean(currentLine) || scene.awaitingKnock));

  if (!scene.active) return null;

  if (scene.staged) {
    return (
      <StagedScene
        scene={scene}
        isGuest={isGuest}
        canSkip={canSkip}
        isTouch={mobileLayout.isTouchMode}
        skipHold={skipHoldProgress}
        onHoldStart={startHoldSkip}
        onHoldEnd={cancelHoldSkip}
        onKnock={() => controller.knockRadio()}
      />
    );
  }

  const palette = getPalette('tech');

  // ---------------------------------------------------------------------------
  // Full-screen / Cinematic mode (Mara's Table opening, Post-Death Wake-Up, Act closures)
  // ---------------------------------------------------------------------------
  if (isFullscreenMode) {
    const light = Math.max(0, Math.min(1, scene.lightLevel));
    const speaker = currentLine ? RADIO_SPEAKERS[currentLine.speaker] : RADIO_SPEAKERS.mara;
    const inBreathWindow = Boolean(currentLine && voiceStartedLineId !== currentLine.id);

    return (
      <div
        data-testid="scene-fullscreen-overlay"
        data-scene-id={scene.sceneId ?? ''}
        data-stage-mode={scene.stageMode ?? 'cinematic'}
        data-light-level={light.toFixed(2)}
        data-awaiting-knock={scene.awaitingKnock ? 'true' : 'false'}
        data-knocked={scene.knocked ? 'true' : 'false'}
        role="dialog"
        aria-modal="true"
        aria-label="Escena narrativa"
        onPointerDown={() => startHoldSkip()}
        onPointerUp={cancelHoldSkip}
        onPointerCancel={cancelHoldSkip}
        onPointerLeave={cancelHoldSkip}
        className="fixed inset-0 z-40 select-none overflow-hidden flex flex-col items-center justify-end pb-14 sm:pb-20 px-6"
        style={{ backgroundColor: FIGURE_HEX.hollow }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: light,
            background: `radial-gradient(ellipse 56% 42% at 50% 42%, ${FRIENDLY_WARM_HEX}26 0%, ${palette.world}cc 54%, transparent 84%)`,
          }}
        />
        <ScenePortrait
          speaker={speaker.id}
          lightLevel={light}
          variant="fullscreen"
          stealthEcho={Boolean(currentLine?.stealthEcho)}
          accentColor={speaker.accentColor}
        />

        {/* Strictly ONE text line at a time */}
        <div className="relative z-10 w-full max-w-[720px] min-h-[118px] flex flex-col items-center justify-end gap-3 text-center">
          {currentLine && (
            <div key={currentLine.id} data-testid="scene-dialogue-card" className="w-full">
              <SubtitleLine
                name={speaker.name}
                color={speaker.accentColor}
                text={currentLine.text}
                speaker={speaker.id}
                inBreath={inBreathWindow}
                knockMarksTestId={scene.knocked ? 'scene-knock-marks' : null}
                textTestId="scene-dialogue-text"
              />
            </div>
          )}

          {scene.awaitingKnock && !isGuest && (
            <button
              type="button"
              data-testid="scene-knock-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                controller.knockRadio();
              }}
              className="y2k-cut-sm px-3.5 py-1.5 border font-mono text-[11px] uppercase tracking-[0.14em] flex items-center gap-2.5 cursor-pointer transition-opacity hover:opacity-100 opacity-90"
              style={{
                backgroundColor: `${palette.world}ee`,
                borderColor: PICKUP_ROLE_HEX,
                color: UI_ROLE_HEX,
              }}
            >
              <span className="flex items-center gap-[3px]" aria-hidden="true">
                <span className="w-[2px] h-[10px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />
                <span className="w-[2px] h-[10px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />
              </span>
              <span>
                [T] / SELECT · {scene.knockPromptLabel ?? 'Contesta'}
              </span>
            </button>
          )}
        </div>

        {/* Clean skippable cue (host/solo skips; guests watch as squad) */}
        <div
          data-testid="scene-skip-hint"
          className="pointer-events-none fixed bottom-4 right-5 flex flex-col items-end gap-1 font-mono text-[10px] uppercase tracking-[0.16em]"
          style={{ color: `${palette.ui}99` }}
        >
          <span>{canSkip ? '[ESC] / [START] / MANTÉN PARA OMITIR' : 'EL MANDO DECIDE...'}</span>
          {canSkip && (
            <div className="w-28 h-[2px] overflow-hidden" style={{ backgroundColor: `${palette.ui}26` }}>
              <div
                className="h-full"
                style={{
                  width: `${Math.round(skipHoldProgress * 100)}%`,
                  backgroundColor: ACT1_LAMP_AMBER_HEX,
                }}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Framing (Encuadre) & Live Playable / Radio scenes (non-blocking, one text line at a time)
  // ---------------------------------------------------------------------------
  if (scene.inSilence && !scene.awaitingKnock && !isFramingMode) {
    return (
      <div
        data-testid="scene-rollcall-silence"
        data-scene-id={scene.sceneId ?? ''}
        className="pointer-events-none fixed z-10 select-none"
        style={resolveSubtitlePlacement(mobileLayout, hudMode)}
      >
        {mobileLayout.isTouchMode && canSkip && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="scene-touch-skip-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              startHoldSkip();
            }}
            onPointerUp={cancelHoldSkip}
            onPointerCancel={cancelHoldSkip}
            onPointerLeave={cancelHoldSkip}
            className="pointer-events-auto y2k-cut-sm px-2 py-0.5 border font-mono text-[9px] uppercase tracking-wider"
            style={{ backgroundColor: `${FIGURE_HEX.hollow}e0`, borderColor: `${palette.ui}55`, color: `${palette.ui}bb` }}
          >
            Mantén para omitir {skipHoldProgress > 0 ? `${Math.round(skipHoldProgress * 100)}%` : ''}
          </button>
        )}
      </div>
    );
  }

  const line = currentLine;
  const stealthEcho = Boolean(line?.stealthEcho);
  const speaker = line ? RADIO_SPEAKERS[line.speaker] : RADIO_SPEAKERS.kael;
  const accentColor = stealthEcho ? UI_ROLE_HEX : speaker.accentColor;
  const displayName = stealthEcho ? 'CANAL' : speaker.name;
  const inBreathWindow = Boolean(line && voiceStartedLineId !== line.id);

  return (
    <>
      {isFramingMode && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10">
          <div className="absolute inset-x-0 top-0 h-8 sm:h-10" style={{ backgroundColor: `${FIGURE_HEX.hollow}d9` }} />
          <div className="absolute inset-x-0 bottom-0 h-8 sm:h-10" style={{ backgroundColor: `${FIGURE_HEX.hollow}d9` }} />
        </div>
      )}

      <div
        data-testid={isFramingMode ? 'scene-framing-overlay' : 'scene-live-overlay'}
        data-scene-id={scene.sceneId ?? ''}
        data-stage-mode={scene.stageMode ?? 'playable'}
        data-line-id={line?.id ?? ''}
        data-speaker={line?.speaker ?? ''}
        data-stealth-echo={stealthEcho ? 'true' : 'false'}
        data-awaiting-knock={scene.awaitingKnock ? 'true' : 'false'}
        data-knocked={scene.knocked ? 'true' : 'false'}
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed z-20 select-none flex flex-col items-center gap-2"
        style={resolveSubtitlePlacement(mobileLayout, hudMode)}
      >
        {line && (
          <div className="flex items-center justify-center gap-3">
            {isFramingMode && (
              <ScenePortrait
                speaker={speaker.id}
                lightLevel={0.95}
                variant="framing"
                stealthEcho={stealthEcho}
                accentColor={accentColor}
              />
            )}
            <SubtitleLine
              key={line.id}
              name={displayName}
              color={accentColor}
              text={line.text}
              speaker={line.speaker}
              inBreath={inBreathWindow}
              knockMarksTestId={scene.knocked ? 'scene-knock-marks' : null}
              textTestId="scene-dialogue-text"
            />
            {scene.awaitingKnock && !isGuest && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="scene-knock-btn"
                aria-label="Responder con dos golpes"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  controller.knockRadio();
                }}
                className="pointer-events-auto shrink-0 y2k-cut-sm h-7 px-2 flex items-center justify-center gap-1.5 border font-mono text-[10px] uppercase tracking-wider cursor-pointer active:scale-95"
                style={{ backgroundColor: `${FIGURE_HEX.hollow}eb`, borderColor: PICKUP_ROLE_HEX, color: UI_ROLE_HEX }}
              >
                <span className="flex items-center gap-[2px]" aria-hidden="true">
                  <span className="w-[2px] h-[9px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />
                  <span className="w-[2px] h-[9px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />
                </span>
                <span>[T]</span>
              </button>
            )}
          </div>
        )}

        {!line && scene.awaitingKnock && !isGuest && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="scene-knock-btn"
            aria-label="Responder con dos golpes"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              controller.knockRadio();
            }}
            className="pointer-events-auto shrink-0 y2k-cut-sm h-7 px-2 flex items-center justify-center gap-1.5 border font-mono text-[10px] uppercase tracking-wider cursor-pointer active:scale-95"
            style={{ backgroundColor: `${FIGURE_HEX.hollow}eb`, borderColor: PICKUP_ROLE_HEX, color: UI_ROLE_HEX }}
          >
            <span className="flex items-center gap-[2px]" aria-hidden="true">
              <span className="w-[2px] h-[9px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />
              <span className="w-[2px] h-[9px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />
            </span>
            <span>[T]</span>
          </button>
        )}

        {canSkip && (mobileLayout.isTouchMode || isFramingMode) && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="scene-touch-skip-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              startHoldSkip();
            }}
            onPointerUp={cancelHoldSkip}
            onPointerCancel={cancelHoldSkip}
            onPointerLeave={cancelHoldSkip}
            className="pointer-events-auto y2k-cut-sm px-2 py-0.5 border font-mono text-[9px] uppercase tracking-wider"
            style={{ backgroundColor: `${FIGURE_HEX.hollow}e0`, borderColor: `${palette.ui}55`, color: `${palette.ui}bb` }}
          >
            {isFramingMode && !mobileLayout.isTouchMode ? '[ESC] Omitir' : `Mantén para omitir ${skipHoldProgress > 0 ? `${Math.round(skipHoldProgress * 100)}%` : ''}`}
          </button>
        )}
      </div>
    </>
  );
};
