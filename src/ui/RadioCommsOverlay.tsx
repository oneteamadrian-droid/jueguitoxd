import React, { useEffect, useRef, useState } from 'react';
import type { GameController } from '../core/GameController';
import { isSceneHoldingRadio } from '../core/narrative/sceneDirector';
import { RADIO_SPEAKERS } from '../data/radioCommsCatalog';
import { isSceneRadioCommId, isStealthEchoSceneCommId, SCENE_RADIO_META_MAP } from '../data/scenes';
import { UI_ROLE_HEX } from '../data/visualPalette';
import { getRadioBreathTiming } from '../engine/audio/sfxRadioComms';
import {
  advanceRadioQueue,
  EMPTY_RADIO_QUEUE,
  enqueueRadioComm,
  RADIO_COMM_VISIBLE_MS,
  type RadioQueue,
} from '../systems/radioComms';
import { resolveSubtitlePlacement, SubtitleLine } from './hud/Subtitle';
import { useHudMode, useScreenText } from './hud/useScreenClarity';
import type { MobileLayoutState } from './mobile/viewportLayout';

const POST_KNOCK_MIN_LIVING_MS = 700;
const POST_KNOCK_MIN_ECHO_MS = 1500;

export interface RadioCommsOverlayProps {
  controller: GameController;
  /** False while a modal, boss intro or pause owns the screen: transmissions wait. */
  canTransmit: boolean;
  /** True on the title screen, where leftover transmissions are discarded. */
  isTitle: boolean;
  mobileLayout: MobileLayoutState;
}

/** A radio transmission as a subtitle. Only the optional touch knock button accepts pointers. */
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
    const visibleMs = SCENE_RADIO_META_MAP[active.id]?.visibleMs ?? active.visibleMs ?? RADIO_COMM_VISIBLE_MS;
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

  const hudMode = useHudMode();
  useScreenText('radio', Boolean(active && canTransmit));

  if (!active || !canTransmit) return null;
  // A borrowed voice shows the borrowed name: the missing breath is the only tell.
  const speaker = RADIO_SPEAKERS[active.posesAs ?? active.speaker];
  const stealthEcho = isStealthEchoSceneCommId(active.id);
  const isEcho = active.speaker === 'echo' && !stealthEcho && !active.posesAs;
  const accentColor = stealthEcho ? UI_ROLE_HEX : speaker.accentColor;
  const displayName = stealthEcho ? 'Canal' : speaker.name;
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
      className="pointer-events-none fixed z-10 select-none flex items-center justify-center gap-2"
      style={resolveSubtitlePlacement(mobileLayout, hudMode)}
    >
      <SubtitleLine
        name={displayName}
        color={accentColor}
        text={active.text}
        speaker={active.speaker}
        inBreath={inBreathWindow}
        knockMarksTestId={isKnocked ? 'radio-knock-marks' : null}
        echo={isEcho}
      />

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
          className={`pointer-events-auto shrink-0 y2k-cut-sm w-7 h-7 flex items-center justify-center gap-[3px] border bg-[#0e0f11]/92 transition-opacity ${isKnocked ? 'opacity-40' : 'opacity-95 active:scale-95'}`}
          style={{ borderColor: accentColor }}
        >
          <span className="w-[2px] h-[10px]" style={{ backgroundColor: accentColor }} />
          <span className="w-[2px] h-[10px]" style={{ backgroundColor: accentColor }} />
        </button>
      )}
    </div>
  );
};
