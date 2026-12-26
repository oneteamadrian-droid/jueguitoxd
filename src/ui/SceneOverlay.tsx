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
import { getRadioBreathTiming, RADIO_KNOCK_GAP_MS } from '../engine/audio/sfxRadioComms';
import type { MobileLayoutState } from './mobile/viewportLayout';
import { resolveRadioPlacement, SpeakerVisorSvg } from './RadioCommsOverlay';

const HOLD_SKIP_MS = 550;
const HOLD_TICK_MS = 32;
const BAR_HEIGHTS = [5, 11, 7, 14, 9, 13, 6, 10, 4] as const;

export interface SceneOverlayProps {
  controller: GameController;
  mobileLayout: MobileLayoutState;
  onHoldsRadioChange?: (holds: boolean) => void;
}

/**
 * Renders active Scene Director beats identically across `hybrid` and `?renderer=canvas`:
 * - Full-screen Mara's Table opening & Post-Death Wake-Up (visualPalette.ts colors)
 * - Live in-combat Act 1 Roll Call card (non-blocking, stealth Echo without glitch/breath)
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

  if (!scene.active) return null;

  const palette = getPalette('tech');

  // ---------------------------------------------------------------------------
  // Full-screen Mara's Table opening & Post-Death Wake-Up
  // ---------------------------------------------------------------------------
  if (scene.mode === 'fullscreen') {
    const light = Math.max(0, Math.min(1, scene.lightLevel));
    const speaker = currentLine ? RADIO_SPEAKERS[currentLine.speaker] : RADIO_SPEAKERS.mara;
    const breath = getRadioBreathTiming(speaker.id);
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
        <div className="relative z-10 w-full max-w-[560px] min-h-[118px] flex flex-col items-center justify-end gap-3 text-center">
          {currentLine && (
            <div
              key={currentLine.id}
              data-testid="scene-dialogue-card"
              className="radio-comm-card y2k-cut-sm w-full px-4 py-3 border"
              style={{
                backgroundColor: `${palette.world}eb`,
                borderColor: `${PICKUP_ROLE_HEX}88`,
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em]">
                <span style={{ color: speaker.accentColor }}>
                  {speaker.name} <span style={{ color: `${palette.ui}99` }}>// {speaker.callsign}</span>
                </span>
                <span className="flex items-center gap-2">
                  {scene.knocked && (
                    <span
                      data-testid="scene-knock-marks"
                      className="flex items-center gap-[3px] h-[12px]"
                      aria-label="Respondido con dos golpes"
                    >
                      <span
                        className="radio-knock-mark w-[2px] h-[9px]"
                        style={{ backgroundColor: palette.ui, animationDelay: '0ms' }}
                      />
                      <span
                        className="radio-knock-mark w-[2px] h-[9px]"
                        style={{ backgroundColor: palette.ui, animationDelay: `${RADIO_KNOCK_GAP_MS}ms` }}
                      />
                    </span>
                  )}
                  <span className="flex items-center gap-[2px] h-[14px]" aria-hidden="true">
                    {BAR_HEIGHTS.map((h, i) => {
                      const barClass = inBreathWindow
                        ? breath.breathes
                          ? 'radio-comm-bar-inhale'
                          : 'radio-comm-bar-flat'
                        : 'radio-comm-bar';
                      const barStyle: React.CSSProperties = inBreathWindow
                        ? breath.breathes
                          ? ({
                              height: h,
                              backgroundColor: speaker.accentColor,
                              animationDelay: `${breath.startMs}ms`,
                              '--radio-inhale-ms': `${breath.durationMs}ms`,
                            } as React.CSSProperties)
                          : { height: h, backgroundColor: speaker.accentColor }
                        : { height: h, backgroundColor: speaker.accentColor, animationDelay: `${i * -130}ms` };
                      return <span key={i} className={`${barClass} w-[2px]`} style={barStyle} />;
                    })}
                  </span>
                </span>
              </div>
              <p
                data-testid="scene-dialogue-text"
                className="font-mono text-sm sm:text-[15px] leading-relaxed text-left"
                style={{ color: UI_ROLE_HEX }}
              >
                {currentLine.text}
              </p>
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
        style={resolveRadioPlacement(mobileLayout)}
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
  const displayCallsign = stealthEcho ? '---' : speaker.callsign;
  const breath = getRadioBreathTiming(speaker.id);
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
      className="pointer-events-none fixed z-10 select-none flex flex-col gap-1"
      style={resolveRadioPlacement(mobileLayout)}
    >
      <div className="flex items-start gap-1.5">
        {line && (
          <div
            key={line.id}
            className="radio-comm-card y2k-cut-sm relative flex-1 min-w-0 overflow-hidden px-1.5 py-1 border bg-[#090b10]/92"
            style={{ borderColor: accentColor }}
          >
            <SpeakerVisorSvg speaker={line.speaker} accent={accentColor} stealth={stealthEcho} />
            <div className="flex items-center justify-between gap-2 h-[14px] font-mono text-[10px] font-bold uppercase tracking-wider">
              <span className="truncate" style={{ color: accentColor }}>
                {displayName} <span style={{ color: `${palette.ui}88` }}>// {displayCallsign}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {scene.knocked && (
                  <span
                    data-testid="scene-knock-marks"
                    className="flex items-center gap-[3px] h-[12px]"
                    aria-label="Respondido con dos golpes"
                  >
                    <span
                      className="radio-knock-mark w-[2px] h-[9px]"
                      style={{ backgroundColor: palette.ui, animationDelay: '0ms' }}
                    />
                    <span
                      className="radio-knock-mark w-[2px] h-[9px]"
                      style={{ backgroundColor: palette.ui, animationDelay: `${RADIO_KNOCK_GAP_MS}ms` }}
                    />
                  </span>
                )}
                <span className="flex items-center gap-[2px] h-[14px]" aria-hidden="true">
                  {BAR_HEIGHTS.map((h, i) => {
                    const barClass = inBreathWindow
                      ? breath.breathes
                        ? 'radio-comm-bar-inhale'
                        : 'radio-comm-bar-flat'
                      : 'radio-comm-bar';
                    const barStyle: React.CSSProperties = inBreathWindow
                      ? breath.breathes
                        ? ({
                            height: h,
                            backgroundColor: accentColor,
                            animationDelay: `${breath.startMs}ms`,
                            '--radio-inhale-ms': `${breath.durationMs}ms`,
                          } as React.CSSProperties)
                        : { height: h, backgroundColor: accentColor }
                      : { height: h, backgroundColor: accentColor, animationDelay: `${i * -130}ms` };
                    return <span key={i} className={`${barClass} w-[2px]`} style={barStyle} />;
                  })}
                </span>
              </span>
            </div>
            <p data-testid="scene-dialogue-text" className="radio-comm-text font-mono text-[11px] leading-[13px]" style={{ color: UI_ROLE_HEX }}>
              {line.text}
            </p>
          </div>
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
          className="pointer-events-auto self-start y2k-cut-sm px-2 py-0.5 border bg-[#090b10]/88 font-mono text-[9px] uppercase tracking-wider"
          style={{ borderColor: `${palette.ui}55`, color: `${palette.ui}bb` }}
        >
          Mantén para omitir {skipHoldProgress > 0 ? `${Math.round(skipHoldProgress * 100)}%` : ''}
        </button>
      )}
    </div>
  );
};
