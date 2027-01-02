import React from 'react';
import type { HudSnapshot } from '../../core/types';
import type { HudMode } from '../../systems/screenClarity';
import type { MobileLayoutState } from '../mobile/viewportLayout';
import { resolveSubtitlePlacement, SubtitleLine } from './Subtitle';
import { useScreenText } from './useScreenClarity';

/** What someone in the scene says: a boss, the words that follow its end, or the people of the story. */
export const VoiceSubtitle: React.FC<{ hud: HudSnapshot; mobileLayout: MobileLayoutState; hudMode: HudMode }> = ({ hud, mobileLayout, hudMode }) => {
  // The full HUD already shows a living boss's words under its bar.
  const voice = hud.phase === 'playing' && !(hudMode === 'full' && hud.boss) ? hud.storyVoice ?? null : null;
  const hasLine = useScreenText('taunt', Boolean(voice));
  if (!voice || !hasLine) return null;
  return (
    <div data-testid="boss-taunt" className="fixed z-[6] pointer-events-none" style={resolveSubtitlePlacement(mobileLayout, hudMode)}>
      <SubtitleLine name={voice.name} color={voice.color} text={voice.text} />
    </div>
  );
};
