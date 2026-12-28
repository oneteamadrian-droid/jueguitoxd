import React, { useEffect, useRef, useState } from 'react';
import type { BossHudInfo, ExitDirection, HudBossStatusChips, HudSnapshot } from '../../core/types';
import { UI_ROLE_HEX } from '../../data/visualPalette';
import { resolveBossPhaseNotches } from '../../systems/crucibleHudLogic';
import type { InputGlyphMode } from '../../systems/diegeticOnboarding';
import { getGlanceCount, subscribeScreenClarity } from '../../systems/screenClarity';
import { DiegeticCueOverlay } from '../DiegeticCueOverlay';
import type { MobileLayoutState } from '../mobile/viewportLayout';
import { CoopDoorVoteBar } from './CoopDoorVoteBar';
import { hasInteractionPrompt, type InteractionPromptActions, InteractionPrompts } from './InteractionPrompts';
import { resolveSubtitlePlacement, SubtitleLine } from './Subtitle';
import { useScreenText } from './useScreenClarity';

const OBJECTIVE_HOLD_MS = 3200;
const EXIT_WORDS: Record<ExitDirection, string> = { north: 'al norte', south: 'al sur', east: 'al este', west: 'al oeste' };

/** Answers "and now what?" in one line, the way someone beside the hero would say it. */
export function describeObjective(hud: HudSnapshot): string {
  if (hud.boss) return `${hud.boss.name} sigue en pie.`;
  if (hud.isBonusRoom) return 'Aquí no dispara nadie. Respira.';
  if (hud.roomCleared) return `Despejado. La salida queda ${EXIT_WORDS[hud.exitDirection]}.`;
  if (hud.enemiesRemaining === 1) return 'Queda uno.';
  return hud.enemiesRemaining > 0 ? `Quedan ${hud.enemiesRemaining}.` : 'Escucha. Todavía no ha acabado.';
}

export function isHudInCombat(hud: HudSnapshot): boolean {
  return hud.phase === 'playing' && !hud.isBonusRoom && !hud.roomCleared && (hud.enemiesRemaining > 0 || hud.boss !== null);
}

/** A thread of light with the phase cuts. No name and no numbers: the boss is already on screen. */
const BossThread: React.FC<{ boss: BossHudInfo; status: HudBossStatusChips | null }> = ({ boss, status }) => {
  const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
  const notches = status && status.phaseThresholds.length > 0
    ? status.phaseThresholds
    : resolveBossPhaseNotches({ archetype: boss.archetype, name: boss.name });
  return (
    <div
      data-testid="boss-bar"
      role="meter"
      aria-label={boss.name}
      aria-valuemin={0}
      aria-valuemax={boss.maxHp}
      aria-valuenow={boss.hp}
      className="relative h-[5px] w-[min(440px,60vw)] bg-black/60"
    >
      <div
        className="h-full transition-[width] duration-75"
        style={{ width: `${ratio * 100}%`, backgroundColor: boss.phaseFlash ? '#ffffff' : boss.accentColor }}
      />
      {boss.shield > 0 && (
        <div
          className="absolute -bottom-[3px] left-0 h-[2px]"
          style={{ width: `${Math.min(1, boss.shield / Math.max(1, boss.maxShield)) * 100}%`, backgroundColor: UI_ROLE_HEX }}
        />
      )}
      {notches.map((at, i) => (
        <span key={`${at}-${i}`} data-testid={`boss-phase-notch-${i}`} className="absolute inset-y-0 w-[3px] bg-black" style={{ left: `${at * 100}%` }} />
      ))}
    </div>
  );
};

export interface CleanHudProps {
  hud: HudSnapshot;
  mobileLayout: MobileLayoutState;
  inputMode: InputGlyphMode;
  actions: InteractionPromptActions;
  onVoteDoor: (doorId: string) => void;
}

/**
 * The HUD that is almost not there. Health and ammunition live beside the hero (`heroGaugeLayer`), and in a fight
 * the screen holds one line of text at most: whoever has priority in `screenClarity` takes it.
 */
export const CleanHud: React.FC<CleanHudProps> = ({ hud, mobileLayout, inputMode, actions, onVoteDoor }) => {
  const playing = hud.phase === 'playing';
  const inCombat = isHudInCombat(hud);
  const [objectiveOpen, setObjectiveOpen] = useState(false);
  const seenGlances = useRef(getGlanceCount());

  useEffect(() => {
    let timer = 0;
    const unsubscribe = subscribeScreenClarity(() => {
      if (seenGlances.current === getGlanceCount()) return;
      seenGlances.current = getGlanceCount();
      window.clearTimeout(timer);
      setObjectiveOpen(true);
      timer = window.setTimeout(() => setObjectiveOpen(false), OBJECTIVE_HOLD_MS);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  const boss = hud.boss;
  const taunt = playing ? boss?.taunt ?? null : null;
  const cue = playing ? hud.decisions?.onboardingCue ?? null : null;
  const prompting = hasInteractionPrompt(hud);
  const tauntHasLine = useScreenText('taunt', Boolean(taunt));
  const promptHasLine = useScreenText('prompt', prompting);
  const objectiveHasLine = useScreenText('objective', playing && objectiveOpen);
  const cueHasLine = useScreenText('cue', Boolean(cue));
  const line = resolveSubtitlePlacement(mobileLayout, 'clean');

  return (
    <div data-testid="clean-hud" className="fixed inset-0 z-10 pointer-events-none select-none">
      <div className="absolute inset-x-0 flex flex-col items-center gap-2" style={{ top: 'calc(max(4px, var(--safe-top)) + 6px)' }}>
        {boss && <BossThread boss={boss} status={hud.decisions?.bossStatus ?? null} />}
        <CoopDoorVoteBar hud={hud} onVoteDoor={onVoteDoor} />
      </div>

      {boss && taunt && tauntHasLine && (
        <div data-testid="boss-taunt" className="fixed" style={line}>
          <SubtitleLine name={boss.name} color={boss.sigilColor} text={taunt} />
        </div>
      )}
      {objectiveHasLine && (
        <div data-testid="objective-line" role="status" className="fixed" style={line}>
          <p className="subtitle-line m-0 text-center text-[15px] sm:text-[19px]" style={{ color: UI_ROLE_HEX }}>{describeObjective(hud)}</p>
        </div>
      )}
      {cueHasLine && <DiegeticCueOverlay cue={cue} inputMode={inputMode} plainStyle={line} />}
      {/* Away from the fight, what can be done here may share the screen with a voice */}
      {prompting && (promptHasLine || !inCombat) && (
        <div className="absolute inset-x-0 bottom-[24%] flex justify-center">
          <InteractionPrompts hud={hud} actions={actions} variant="plain" />
        </div>
      )}
      {hud.isBonusRoom && playing && (
        <span data-testid="hud-gold" className="subtitle-line absolute right-4 top-3 text-sm text-[#c9973e]">{hud.gold} de oro</span>
      )}
    </div>
  );
};
