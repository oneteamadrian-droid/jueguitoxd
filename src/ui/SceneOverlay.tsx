import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { GameController } from '../core/GameController';
import {
  IDLE_SCENE_SNAPSHOT,
  subscribeSceneState,
  type SceneSnapshot,
} from '../core/narrative/sceneDirector';
import { RADIO_SPEAKERS } from '../data/radioCommsCatalog';
import {
  FRIENDLY_WARM_HEX,
  getPalette,
  PICKUP_ROLE_HEX,
  UI_ROLE_HEX,
} from '../data/visualPalette';
import { getRadioBreathTiming } from '../engine/audio/sfxRadioComms';
import { resolveSubtitlePlacement, SubtitleLine } from './hud/Subtitle';
import { useHudMode, useScreenText } from './hud/useScreenClarity';
import type { MobileLayoutState } from './mobile/viewportLayout';

const HOLD_SKIP_MS = 550;
const HOLD_TICK_MS = 32;

export interface SceneOverlayProps {
  controller: GameController;
  mobileLayout: MobileLayoutState;
  onHoldsRadioChange?: (holds: boolean) => void;
}

/**
 * Renders active Scene Director beats identically across `hybrid` and `?renderer=canvas`:
 * - Full-screen Mara's Table opening & Post-Death Wake-Up (visualPalette.ts colors)
 * - Live in-combat Act 1 Roll Call as a subtitle (non-blocking, stealth Echo without glitch/breath)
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

  const startHoldSkip = useCallback(() => {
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
  }, [cancelHoldSkip, controller]);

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

  const currentLine = scene.currentLine;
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
  useScreenText('scene', scene.active && (scene.mode === 'fullscreen' || Boolean(currentLine) || scene.awaitingKnock));

  if (!scene.active) return null;

  const palette = getPalette('tech');

  // ---------------------------------------------------------------------------
  // Full-screen Mara's Table opening & Post-Death Wake-Up
  // ---------------------------------------------------------------------------
  if (scene.mode === 'fullscreen') {
    const light = Math.max(0, Math.min(1, scene.lightLevel));
    const speaker = currentLine ? RADIO_SPEAKERS[currentLine.speaker] : RADIO_SPEAKERS.mara;
    const inBreathWindow = Boolean(currentLine && voiceStartedLineId !== currentLine.id);

    return (
      <div
        data-testid="scene-fullscreen-overlay"
        data-scene-id={scene.sceneId ?? ''}
        data-light-level={light.toFixed(2)}
        data-awaiting-knock={scene.awaitingKnock ? 'true' : 'false'}
        data-knocked={scene.knocked ? 'true' : 'false'}
        role="dialog"
        aria-modal="true"
        aria-label="Mesa de Mara"
        onPointerDown={() => startHoldSkip()}
        onPointerUp={cancelHoldSkip}
        onPointerCancel={cancelHoldSkip}
        onPointerLeave={cancelHoldSkip}
        className="fixed inset-0 z-40 select-none overflow-hidden flex flex-col items-center justify-end pb-14 sm:pb-20 px-6"
        style={{ backgroundColor: '#000000' }}
      >
        {/* Overhead lamp cone & Mara's surgical table silhouette (strictly visualPalette.ts colors) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: light,
            background: `radial-gradient(ellipse 56% 42% at 50% 42%, ${FRIENDLY_WARM_HEX}29 0%, ${palette.world}cc 52%, transparent 82%)`,
          }}
        />
        <svg
          viewBox="0 0 640 320"
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[54%] w-[min(620px,90vw)] h-auto"
          style={{ opacity: light }}
        >
          <defs>
            <linearGradient id="mara-table-beam" x1="0.5" y1="0" x2="0.5" y2="1">
              <stop offset="0%" stopColor={FRIENDLY_WARM_HEX} stopOpacity="0.34" />
              <stop offset="100%" stopColor={PICKUP_ROLE_HEX} stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <polygon points="278,12 362,12 520,235 120,235" fill="url(#mara-table-beam)" />
          <rect x="272" y="6" width="96" height="8" fill={palette.construct} fillOpacity="0.7" />
          <line x1="282" y1="14" x2="358" y2="14" stroke={FRIENDLY_WARM_HEX} strokeWidth="2.5" />
          {/* Brutalist surgical table slab */}
          <polygon
            points="126,208 514,208 548,258 92,258"
            fill={palette.world}
            stroke={palette.construct}
            strokeWidth="1.6"
            strokeOpacity="0.65"
          />
          <line x1="126" y1="208" x2="514" y2="208" stroke={PICKUP_ROLE_HEX} strokeWidth="1.2" strokeOpacity="0.7" />
          <line x1="154" y1="258" x2="154" y2="306" stroke={palette.ui} strokeWidth="3" strokeOpacity="0.35" />
          <line x1="486" y1="258" x2="486" y2="306" stroke={palette.ui} strokeWidth="3" strokeOpacity="0.35" />
          <rect x="218" y="218" width="204" height="22" fill="none" stroke={palette.ui} strokeOpacity="0.22" strokeWidth="1" />
        </svg>

        {/* Dialogue plate */}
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

          {scene.awaitingKnock && (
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

        {/* Skip hint + touch-hold bar */}
        <div
          data-testid="scene-skip-hint"
          className="pointer-events-none fixed bottom-4 right-5 flex flex-col items-end gap-1 font-mono text-[10px] uppercase tracking-[0.16em]"
          style={{ color: `${palette.ui}99` }}
        >
          <span>[ESC] / [START] / MANTÉN PARA OMITIR</span>
          <div className="w-28 h-[2px] overflow-hidden" style={{ backgroundColor: `${palette.ui}26` }}>
            <div
              className="h-full"
              style={{
                width: `${Math.round(skipHoldProgress * 100)}%`,
                backgroundColor: PICKUP_ROLE_HEX,
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Live in-combat Act 1 Roll Call (`radio_live`, non-blocking, NO pause)
  // ---------------------------------------------------------------------------
  if (scene.inSilence && !scene.awaitingKnock) {
    return (
      <div
        data-testid="scene-rollcall-silence"
        data-scene-id={scene.sceneId ?? ''}
        className="pointer-events-none fixed z-10 select-none"
        style={resolveSubtitlePlacement(mobileLayout, hudMode)}
      >
        {mobileLayout.isTouchMode && (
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
            className="pointer-events-auto y2k-cut-sm px-2 py-0.5 border bg-[#090b10]/88 font-mono text-[9px] uppercase tracking-wider"
            style={{ borderColor: `${palette.ui}55`, color: `${palette.ui}bb` }}
          >
            Mantén para omitir {skipHoldProgress > 0 ? `${Math.round(skipHoldProgress * 100)}%` : ''}
          </button>
        )}
      </div>
    );
  }

  const line = scene.currentLine;
  const stealthEcho = Boolean(line?.stealthEcho);
  const speaker = line ? RADIO_SPEAKERS[line.speaker] : RADIO_SPEAKERS.kael;
  const accentColor = stealthEcho ? UI_ROLE_HEX : speaker.accentColor;
  const displayName = stealthEcho ? 'CANAL' : speaker.name;
  const inBreathWindow = Boolean(line && voiceStartedLineId !== line.id);

  return (
    <div
      data-testid="scene-live-overlay"
      data-scene-id={scene.sceneId ?? ''}
      data-line-id={line?.id ?? ''}
      data-speaker={line?.speaker ?? ''}
      data-stealth-echo={stealthEcho ? 'true' : 'false'}
      data-awaiting-knock={scene.awaitingKnock ? 'true' : 'false'}
      data-knocked={scene.knocked ? 'true' : 'false'}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed z-10 select-none flex flex-col items-center gap-2"
      style={resolveSubtitlePlacement(mobileLayout, hudMode)}
    >
      <div className="flex items-center justify-center gap-2">
        {line && (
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
        )}

        {scene.awaitingKnock && (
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
            className="pointer-events-auto shrink-0 y2k-cut-sm h-7 px-2 flex items-center justify-center gap-1.5 border bg-[#090b10]/92 font-mono text-[10px] uppercase tracking-wider cursor-pointer active:scale-95"
            style={{ borderColor: PICKUP_ROLE_HEX, color: UI_ROLE_HEX }}
          >
            <span className="flex items-center gap-[2px]" aria-hidden="true">
              <span className="w-[2px] h-[9px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />
              <span className="w-[2px] h-[9px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />
            </span>
            <span>[T]</span>
          </button>
        )}
      </div>

      {mobileLayout.isTouchMode && (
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
          className="pointer-events-auto y2k-cut-sm px-2 py-0.5 border bg-[#090b10]/88 font-mono text-[9px] uppercase tracking-wider"
          style={{ borderColor: `${palette.ui}55`, color: `${palette.ui}bb` }}
        >
          Mantén para omitir {skipHoldProgress > 0 ? `${Math.round(skipHoldProgress * 100)}%` : ''}
        </button>
      )}
    </div>
  );
};
