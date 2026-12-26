import React, { useEffect, useRef, useState } from 'react';
import type { GameController } from '../core/GameController';
import { isSceneHoldingRadio } from '../core/narrative/sceneDirector';
import { RADIO_SPEAKERS, type RadioSpeakerId } from '../data/radioCommsCatalog';
import { isSceneRadioCommId, isStealthEchoSceneCommId, SCENE_RADIO_META_MAP } from '../data/scenes';
import { UI_ROLE_HEX } from '../data/visualPalette';
import { getRadioBreathTiming, RADIO_KNOCK_GAP_MS } from '../engine/audio/sfxRadioComms';
import {
  advanceRadioQueue,
  EMPTY_RADIO_QUEUE,
  enqueueRadioComm,
  RADIO_COMM_VISIBLE_MS,
  type RadioQueue,
} from '../systems/radioComms';
import type { MobileLayoutState } from './mobile/viewportLayout';

const BAR_HEIGHTS = [5, 11, 7, 14, 9, 13, 6, 10, 4] as const;
const POST_KNOCK_MIN_LIVING_MS = 700;
const POST_KNOCK_MIN_ECHO_MS = 1500;

export const SpeakerVisorSvg: React.FC<{ speaker: RadioSpeakerId; accent: string; stealth?: boolean }> = ({
  speaker,
  accent,
  stealth = false,
}) => (
  <svg viewBox="0 0 48 48" className="float-left w-[26px] h-[26px] mr-2" aria-hidden="true">
    <polygon points="5,2 43,2 46,5 46,43 43,46 5,46 2,43 2,5" fill="#08090c" stroke={accent} strokeWidth="1.6" />
    {stealth && (
      <g>
        <path d="M12,38 L13,18 L24,9 L35,18 L36,38 Z" fill="#14171e" stroke={accent} strokeWidth="1.5" />
        <path d="M15,21 h18 v4 h-18 Z" fill={accent} fillOpacity="0.55" />
      </g>
    )}
    {!stealth && speaker === 'kael' && (
      <g>
        <polygon points="24,7 38,14 38,31 31,40 17,40 10,31 10,14" fill="#1d2027" stroke="#e5dfd2" strokeWidth="1.6" />
        <polygon points="13,20 35,20 33,26 15,26" fill={accent} />
        <path d="M20,32 h8 M20,35 h8" stroke="#e5dfd2" strokeWidth="1.4" />
      </g>
    )}
    {!stealth && speaker === 'orin' && (
      <g>
        <path d="M9,40 L12,15 L24,7 L36,15 L39,40 Z" fill="#11181f" stroke="#e5dfd2" strokeWidth="1.6" />
        <circle cx="18" cy="24" r="5" fill="#060609" stroke={accent} strokeWidth="2" />
        <circle cx="31" cy="24" r="3.4" fill={accent} />
        <path d="M36,15 L41,6 M24,34 v5" stroke={accent} strokeWidth="1.6" />
      </g>
    )}
    {!stealth && speaker === 'mara' && (
      <g>
        <path d="M11,22 C11,4 37,4 37,22 L34,38 L14,38 Z" fill="#211820" stroke="#e5dfd2" strokeWidth="1.6" />
        <path d="M14,19 h20 v5 h-20 Z" fill={accent} />
        <path d="M24,28 v8 M20,32 h8" stroke="#e5dfd2" strokeWidth="2.4" />
      </g>
    )}
    {!stealth && speaker === 'echo' && (
      <g>
        <path d="M12,40 L10,18 L24,7 L35,15 L38,40 Z" fill="#160f1a" stroke={accent} strokeWidth="1.6" />
        <path d="M8,20 h19 v5 h-19 Z M22,27 h20 v3 h-20 Z" fill={accent} />
        <path d="M6,14 h16 M27,34 h15 M9,37 h12" stroke="#e5dfd2" strokeOpacity="0.7" strokeWidth="1.2" />
      </g>
    )}
    {!stealth && speaker === 'ilsa' && (
      <g>
        <polygon points="24,6 39,13 38,34 24,42 10,34 9,13" fill="#102028" stroke="#e5dfd2" strokeWidth="1.6" />
        <path d="M12,18 h24 v5 h-9 v11 h-6 v-11 h-9 Z" fill={accent} />
      </g>
    )}
    {!stealth && speaker === 'teo' && (
      <g>
        <path d="M11,39 L12,17 C12,9 36,9 36,17 L37,39 Z" fill="#221910" stroke="#e5dfd2" strokeWidth="1.6" />
        <circle cx="18" cy="23" r="4.5" fill={accent} stroke="#08090c" strokeWidth="1.4" />
        <circle cx="30" cy="23" r="4.5" fill={accent} stroke="#08090c" strokeWidth="1.4" />
        <path d="M22.5,23 h3 M35,15 L40,7" stroke={accent} strokeWidth="1.6" />
      </g>
    )}
  </svg>
);

export function resolveRadioPlacement(layout: MobileLayoutState): React.CSSProperties {
  const left = 'max(10px, var(--safe-left))';
  // Compact HUD: under the top strip. Tablet touch: above the move stick. Desktop: above the weapon dock.
  if (layout.isMobileCompactHud) {
    const offset = layout.orientation === 'landscape' ? 74 : 128;
    return { left, top: `calc(max(2px, var(--safe-top)) + ${offset}px)`, width: 'min(250px, calc(100vw - 20px))' };
  }
  // At <= 768px the dock itself is lifted by `.crucible-action-dock-safe`, so the card rises with it.
  const bottom = layout.isTouchMode ? 300 : layout.width <= 768 ? 196 : 108;
  return { left, bottom, width: 'min(280px, calc(100vw - 20px))' };
}

export interface RadioCommsOverlayProps {
  controller: GameController;
  /** False while a modal, boss intro or pause owns the screen: transmissions wait. */
  canTransmit: boolean;
  /** True on the title screen, where leftover transmissions are discarded. */
  isTitle: boolean;
  mobileLayout: MobileLayoutState;
}

/** Non-blocking radio transmission card. Only the optional touch knock button accepts pointers. */
export const RadioCommsOverlay: React.FC<RadioCommsOverlayProps> = ({
  controller,
  canTransmit,
  isTitle,
  mobileLayout,
}) => {
  const [queue, setQueue] = useState<RadioQueue>(EMPTY_RADIO_QUEUE);
  const [voiceStartedId, setVoiceStartedId] = useState<string | null>(null);
  const [knockedCommId, setKnockedCommId] = useState<string | null>(null);
  const { active, pending } = queue;
  const activeRef = useRef(active);
  activeRef.current = active;
  const advanceTimerRef = useRef<number | null>(null);
  const advanceAtMsRef = useRef<number>(0);

  useEffect(
    () =>
      controller.subscribeNotice((n) => {
        if (n.kind === 'radio') {
          if (isSceneRadioCommId(n.comm.id)) {
            setVoiceStartedId(null);
            setKnockedCommId(null);
            setQueue((q) => ({ active: n.comm, pending: q.pending }));
          } else {
            setQueue((q) => enqueueRadioComm(q, n.comm));
          }
        } else if (n.kind === 'radio_flush') {
          setQueue(EMPTY_RADIO_QUEUE);
          setVoiceStartedId(null);
          setKnockedCommId(null);
        } else if (n.kind === 'radio_knock') {
          setKnockedCommId(n.commId);
          const cur = activeRef.current;
          if (cur && cur.id === n.commId && advanceTimerRef.current !== null) {
            const minHold = cur.speaker === 'echo' ? POST_KNOCK_MIN_ECHO_MS : POST_KNOCK_MIN_LIVING_MS;
            const remaining = advanceAtMsRef.current - Date.now();
            if (remaining < minHold) {
              window.clearTimeout(advanceTimerRef.current);
              advanceAtMsRef.current = Date.now() + minHold;
              advanceTimerRef.current = window.setTimeout(() => setQueue(advanceRadioQueue), minHold);
            }
          }
        }
      }),
    [controller],
  );

  useEffect(() => {
    if (isTitle) {
      setQueue(EMPTY_RADIO_QUEUE);
      setVoiceStartedId(null);
      setKnockedCommId(null);
    }
  }, [isTitle]);

  useEffect(() => {
    if (canTransmit && !isSceneHoldingRadio(controller.world) && !active && pending.length > 0) {
      setQueue(advanceRadioQueue);
    }
  }, [controller, canTransmit, active, pending]);

  useEffect(() => {
    if (active) {
      setKnockedCommId(null);
      controller.presentRadioComm(active.id);
    }
  }, [controller, active]);

  useEffect(() => {
    controller.setRadioCardVisible(active && canTransmit ? active.id : null);
    return () => {
      controller.setRadioCardVisible(null);
    };
  }, [controller, active, canTransmit]);

  useEffect(() => {
    if (!active || !canTransmit) return undefined;
    if (voiceStartedId === active.id) return undefined;
    const timing = getRadioBreathTiming(active.speaker);
    const timer = window.setTimeout(() => setVoiceStartedId(active.id), timing.voiceStartMs);
    return () => window.clearTimeout(timer);
  }, [active, canTransmit, voiceStartedId]);

  useEffect(() => {
    if (!active || !canTransmit) return undefined;
    const visibleMs = SCENE_RADIO_META_MAP[active.id]?.visibleMs ?? RADIO_COMM_VISIBLE_MS;
    advanceAtMsRef.current = Date.now() + visibleMs;
    const timer = window.setTimeout(() => {
      advanceTimerRef.current = null;
      setQueue(advanceRadioQueue);
    }, visibleMs);
    advanceTimerRef.current = timer;
    return () => {
      window.clearTimeout(timer);
      if (advanceTimerRef.current === timer) advanceTimerRef.current = null;
    };
  }, [active, canTransmit]);

  if (!active || !canTransmit) return null;
  // A borrowed voice shows the borrowed name: the missing breath is the only tell.
  const speaker = RADIO_SPEAKERS[active.posesAs ?? active.speaker];
  const stealthEcho = isStealthEchoSceneCommId(active.id);
  const isEcho = active.speaker === 'echo' && !stealthEcho && !active.posesAs;
  const accentColor = stealthEcho ? UI_ROLE_HEX : speaker.accentColor;
  const displayName = stealthEcho ? 'CANAL' : speaker.name;
  const displayCallsign = stealthEcho ? '---' : speaker.callsign;
  const breath = getRadioBreathTiming(active.speaker);
  const inBreathWindow = voiceStartedId !== active.id;
  const isKnocked = knockedCommId === active.id;

  return (
    <div
      key={active.id}
      data-testid="radio-comms-overlay"
      data-comm-id={active.id}
      data-speaker={active.speaker}
      data-radio-phase={inBreathWindow ? 'breath' : 'voice'}
      data-knocked={isKnocked ? 'true' : 'false'}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed z-10 select-none flex items-start gap-1.5"
      style={resolveRadioPlacement(mobileLayout)}
    >
      <div
        className={`radio-comm-card y2k-cut-sm relative flex-1 min-w-0 overflow-hidden px-1.5 py-1 border bg-[#090b10]/92 ${isEcho ? 'radio-comm-echo' : ''}`}
        style={{ borderColor: accentColor }}
      >
        <SpeakerVisorSvg speaker={active.speaker} accent={accentColor} stealth={stealthEcho} />
        <div className="flex items-center justify-between gap-2 h-[14px] font-mono text-[10px] font-bold uppercase tracking-wider">
          <span className="truncate" style={{ color: accentColor }}>
            {displayName} <span className="text-[#9b968a]">// {displayCallsign}</span>
          </span>
          <span className="flex items-center gap-1.5 shrink-0">
            {isKnocked && (
              <span
                data-testid="radio-knock-marks"
                className="flex items-center gap-[3px] h-[12px]"
                aria-label="Respondido con dos golpes"
              >
                <span
                  className="radio-knock-mark w-[2px] h-[9px] bg-[#e5dfd2]"
                  style={{ animationDelay: '0ms' }}
                />
                <span
                  className="radio-knock-mark w-[2px] h-[9px] bg-[#e5dfd2]"
                  style={{ animationDelay: `${RADIO_KNOCK_GAP_MS}ms` }}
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
        <p className="radio-comm-text font-mono text-[11px] leading-[13px] text-[#e5dfd2]">{active.text}</p>
      </div>

      {mobileLayout.isTouchMode && (
        <button
          type="button"
          tabIndex={-1}
          disabled={isKnocked}
          data-testid="radio-knock-touch-btn"
          aria-label="Responder con dos golpes"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            controller.knockRadio();
          }}
          className={`pointer-events-auto shrink-0 y2k-cut-sm w-7 h-7 flex items-center justify-center gap-[3px] border bg-[#090b10]/92 transition-opacity ${isKnocked ? 'opacity-40' : 'opacity-95 active:scale-95'}`}
          style={{ borderColor: accentColor }}
        >
          <span className="w-[2px] h-[10px]" style={{ backgroundColor: accentColor }} />
          <span className="w-[2px] h-[10px]" style={{ backgroundColor: accentColor }} />
        </button>
      )}
    </div>
  );
};
