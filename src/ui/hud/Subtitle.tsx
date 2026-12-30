import React from 'react';
import { UI_ROLE_HEX } from '../../data/visualPalette';
import { getRadioBreathTiming, RADIO_KNOCK_GAP_MS } from '../../engine/audio/sfxRadioComms';
import type { RadioSpeakerId } from '../../data/radioCommsCatalog';
import type { HudMode } from '../../systems/screenClarity';
import type { MobileLayoutState } from '../mobile/viewportLayout';

const BAR_HEIGHTS = [5, 11, 7, 14, 9] as const;

/**
 * One place for every voice: low centre, clear of the hero. On phones the thumbs own the bottom, so it goes up.
 * The full HUD keeps its dock and its top strip, and the line moves out of their way.
 */
export function resolveSubtitlePlacement(layout: MobileLayoutState, hudMode: HudMode): React.CSSProperties {
  const centred: React.CSSProperties = { left: '50%', transform: 'translateX(-50%)' };
  if (layout.isMobileCompactHud) {
    const full = layout.orientation === 'landscape' ? 74 : 128;
    return {
      ...centred,
      top: `calc(max(2px, var(--safe-top)) + ${hudMode === 'full' ? full : 24}px)`,
      width: 'min(420px, calc(100vw - 32px))',
    };
  }
  const dock = hudMode === 'full' || layout.isTouchMode ? 132 : 56;
  return { ...centred, bottom: `calc(var(--safe-bottom) + ${dock}px)`, width: 'min(720px, calc(100vw - 48px))' };
}

/** The breath before the voice: the living inhale, and the Signal does not. */
export const BreathBars: React.FC<{ speaker: RadioSpeakerId; color: string; inBreath: boolean }> = ({ speaker, color, inBreath }) => {
  const breath = getRadioBreathTiming(speaker);
  return (
    <span className="inline-flex items-center gap-[2px] h-[14px] align-middle" aria-hidden="true">
      {BAR_HEIGHTS.map((height, i) => {
        const inhaling = inBreath && breath.breathes;
        const style: React.CSSProperties = { height, backgroundColor: color };
        if (inhaling) Object.assign(style, { animationDelay: `${breath.startMs}ms`, '--radio-inhale-ms': `${breath.durationMs}ms` });
        else if (!inBreath) style.animationDelay = `${i * -130}ms`;
        const motion = inhaling ? 'radio-comm-bar-inhale' : inBreath ? 'radio-comm-bar-flat' : 'radio-comm-bar';
        return <span key={i} className={`${motion} w-[2px]`} style={style} />;
      })}
    </span>
  );
};

/** Two marks: the answer that the hero knocked on the radio. */
export const KnockMarks: React.FC<{ testId: string }> = ({ testId }) => (
  <span data-testid={testId} className="inline-flex items-center gap-[3px] h-[12px] align-middle" aria-label="Respondido con dos golpes">
    <span className="radio-knock-mark w-[2px] h-[9px]" style={{ backgroundColor: UI_ROLE_HEX, animationDelay: '0ms' }} />
    <span className="radio-knock-mark w-[2px] h-[9px]" style={{ backgroundColor: UI_ROLE_HEX, animationDelay: `${RADIO_KNOCK_GAP_MS}ms` }} />
  </span>
);

export interface SubtitleLineProps {
  name: string;
  color: string;
  text: string;
  /** Left out for a voice that does not come through the radio. */
  speaker?: RadioSpeakerId;
  inBreath?: boolean;
  knockMarksTestId?: string | null;
  textTestId?: string;
  echo?: boolean;
}

/** Name in its colour, words in bone, no box: the scene stays visible behind the voice. */
export const SubtitleLine: React.FC<SubtitleLineProps> = ({
  name, color, text, speaker, inBreath = false, knockMarksTestId = null, textTestId, echo = false,
}) => (
  <p className={`subtitle-line m-0 text-center text-[15px] sm:text-[19px] leading-snug ${echo ? 'radio-comm-echo' : ''}`} style={{ color: UI_ROLE_HEX }}>
    {speaker && <><BreathBars speaker={speaker} color={color} inBreath={inBreath} />{' '}</>}
    {name && <span className="font-semibold mr-2" style={{ color }}>{name}</span>}
    <span data-testid={textTestId} className="radio-comm-text">{text}</span>
    {knockMarksTestId && <>{' '}<KnockMarks testId={knockMarksTestId} /></>}
  </p>
);
