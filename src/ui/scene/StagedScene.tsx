import React from 'react';
import type { SceneSnapshot } from '../../core/narrative/sceneDirector';
import { RADIO_SPEAKERS } from '../../data/radioCommsCatalog';
import { ACT1_LAMP_AMBER_HEX, FIGURE_HEX, PICKUP_ROLE_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { SubtitleLine } from '../hud/Subtitle';

export interface StagedSceneProps {
  scene: SceneSnapshot;
  isGuest: boolean;
  canSkip: boolean;
  isTouch: boolean;
  /** 0 to 1 while the skip is being held. */
  skipHold: number;
  onHoldStart: () => void;
  onHoldEnd: () => void;
  onKnock: () => void;
}

/**
 * What goes over a scene that is seen in the room itself: two bars, one line and, when somebody waits for an answer, how
 * to give it. In a framing the game goes on below, so nothing here takes a click but its own button.
 */
export const StagedScene: React.FC<StagedSceneProps> = ({ scene, isGuest, canSkip, isTouch, skipHold, onHoldStart, onHoldEnd, onKnock }) => {
  const isCinematic = scene.blocksGameplay;
  const line = scene.currentLine;
  const radio = line?.speaker ? RADIO_SPEAKERS[line.speaker] : null;
  const bar = { height: isCinematic ? '11vh' : '5vh', backgroundColor: FIGURE_HEX.hollow };
  const hold = canSkip ? { onPointerDown: onHoldStart, onPointerUp: onHoldEnd, onPointerCancel: onHoldEnd, onPointerLeave: onHoldEnd } : {};
  const skipWord = !canSkip ? 'El mando decide' : isTouch ? 'Mantén para omitir' : '[Esc] Omitir';
  return (
    <div
      data-testid="staged-scene"
      data-stage-mode={scene.stageMode ?? ''}
      data-awaiting-knock={scene.awaitingKnock ? 'true' : 'false'}
      role={isCinematic ? 'dialog' : 'status'}
      aria-label="Escena"
      className={`fixed inset-0 z-30 select-none ${isCinematic ? '' : 'pointer-events-none'}`}
      {...(isCinematic ? hold : {})}
    >
      <div aria-hidden="true" className="staged-bar-top pointer-events-none absolute inset-x-0 top-0" style={bar} />
      <div aria-hidden="true" className="staged-bar-bottom pointer-events-none absolute inset-x-0 bottom-0" style={bar} />
      <div
        aria-live="polite"
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 flex flex-col items-center gap-3"
        style={{ bottom: `calc(${bar.height} + var(--safe-bottom) + 14px)`, width: 'min(760px, calc(100vw - 48px))' }}
      >
        {line && (
          <SubtitleLine
            key={line.id}
            name={radio?.name ?? line.name ?? ''}
            color={radio?.accentColor ?? ACT1_LAMP_AMBER_HEX}
            text={line.text}
            speaker={line.speaker ?? undefined}
            textTestId="scene-dialogue-text"
          />
        )}
        {scene.awaitingKnock && (
          <button
            type="button"
            disabled={isGuest}
            data-testid="scene-knock-btn"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onKnock();
            }}
            className="pointer-events-auto y2k-cut-sm px-4 py-2 border font-mono text-[13px] flex items-center gap-2.5"
            style={{ backgroundColor: `${FIGURE_HEX.hollow}e6`, borderColor: PICKUP_ROLE_HEX, color: UI_ROLE_HEX }}
          >
            <span className="flex items-center gap-[3px]" aria-hidden="true">
              {[0, 1].map((i) => <span key={i} className="w-[2px] h-[11px]" style={{ backgroundColor: PICKUP_ROLE_HEX }} />)}
            </span>
            <span>{isGuest ? scene.knockPromptLabel : `[T] ${scene.knockPromptLabel ?? 'Contesta'}`}</span>
          </button>
        )}
      </div>
      <div
        data-testid="scene-skip-hint"
        className={`absolute right-5 font-mono text-[11px] flex flex-col items-end gap-1 ${isCinematic || !isTouch ? 'pointer-events-none' : 'pointer-events-auto'}`}
        style={{ bottom: `calc(var(--safe-bottom) + ${isCinematic ? 14 : 6}px)`, color: `${UI_ROLE_HEX}b3` }}
        {...(isCinematic ? {} : hold)}
      >
        <span>{skipWord}</span>
        {skipHold > 0 && <span className="h-[2px] block" style={{ width: `${Math.round(skipHold * 110)}px`, backgroundColor: ACT1_LAMP_AMBER_HEX }} />}
      </div>
    </div>
  );
};
