import React from 'react';
import { MAX_EQUIPPED_WEAPONS, WEAPON_META_MAP } from '../../core/config';
import type { HudSnapshot } from '../../core/types';
import { ACT1_FOOTLOCKER_TEXTS } from '../../data/act1Footlocker';
import { resolveInputGlyph, type InputGlyphMode } from '../../systems/diegeticOnboarding';

export interface InteractionPromptActions {
  onOpenAltar: () => void;
  onSpinGashapon: () => void;
  onStartChallenge: () => void;
  onOpenNpc: () => void;
  onInteractWeaponDrop: () => void;
  onOpenNarrativeEvent: () => void;
  onTransmuteCommons: () => void;
  onInteractStoryRoom?: () => void;
}

interface InteractionPrompt {
  testId: string;
  keyLabel: 'E' | 'F';
  label: string;
  accent: string;
  disabled?: boolean;
  run: () => void;
}

/** What can be done from where the hero stands, the closest matter first. */
function listInteractionPrompts(hud: HudSnapshot, actions: InteractionPromptActions): InteractionPrompt[] {
  if (hud.phase !== 'playing') return [];
  const prompts: InteractionPrompt[] = [];
  const add = (when: boolean, prompt: InteractionPrompt): void => { if (when) prompts.push(prompt); };
  const spent = hud.gashaponUsesLeft <= 0;
  const footlocker = Boolean(hud.act1Footlocker);

  add(hud.nearGashapon, {
    testId: footlocker ? 'open-supply-footlocker-button' : 'spin-gashapon-button', keyLabel: 'E', accent: '#c9973e',
    label: footlocker
      ? (spent ? ACT1_FOOTLOCKER_TEXTS.promptEmpty : ACT1_FOOTLOCKER_TEXTS.promptOpen(hud.gashaponCost))
      : (spent ? 'La máquina está vacía' : `Probar suerte: ${hud.gashaponCost} de oro`),
    disabled: spent || hud.gold < hud.gashaponCost, run: actions.onSpinGashapon,
  });
  add(hud.nearBonusAltar, { testId: 'open-altar-button', keyLabel: 'E', accent: '#c9973e', label: 'Acercarse al altar', run: actions.onOpenAltar });
  add(hud.nearChallengeObelisk, { testId: 'start-challenge-button', keyLabel: 'E', accent: '#d9776c', label: 'Aceptar el desafío: tres oleadas', run: actions.onStartChallenge });
  add(hud.canTransmuteCommons, { testId: 'transmute-commons-button', keyLabel: 'F', accent: '#c9973e', label: 'Fundir tres comunes en una rara', run: actions.onTransmuteCommons });
  add(hud.nearNarrativeEvent, { testId: 'open-narrative-event-button', keyLabel: 'E', accent: '#a58a5c', label: hud.narrativeEventTitle ?? 'Acercarse', run: actions.onOpenNarrativeEvent });
  add(Boolean(hud.nearStoryPrompt), {
    testId: 'story-room-interact-button', keyLabel: 'E', accent: '#c9973e',
    label: hud.nearStoryPrompt ?? '', run: () => actions.onInteractStoryRoom?.(),
  });
  add(hud.nearNpc !== null, {
    testId: 'open-npc-button', keyLabel: 'E', run: actions.onOpenNpc,
    accent: hud.nearNpc === 'blacksmith' ? '#c9973e' : '#a58a5c',
    label: hud.nearNpc === 'blacksmith' ? `Herrero: mejorar un arma (${hud.npcUsesLeft})` : `Curandero: vida y cura (${hud.npcUsesLeft})`,
  });
  if (hud.nearWeaponDrop) {
    const { label } = WEAPON_META_MAP[hud.nearWeaponDrop];
    const full = hud.unlockedWeapons.length >= MAX_EQUIPPED_WEAPONS;
    prompts.push({ testId: 'pickup-weapon-button', keyLabel: 'E', accent: '#ece3cf', label: full ? `Cambiar por ${label}` : `Tomar ${label}`, run: actions.onInteractWeaponDrop });
  }
  return prompts;
}

export function hasInteractionPrompt(hud: HudSnapshot): boolean {
  return hud.phase === 'playing' && (
    hud.nearGashapon || hud.nearBonusAltar || hud.nearChallengeObelisk || hud.canTransmuteCommons ||
    hud.nearNarrativeEvent || Boolean(hud.nearStoryPrompt) || hud.nearNpc !== null || hud.nearWeaponDrop !== null || Boolean(hud.gashaponMessage)
  );
}

export interface InteractionPromptsProps {
  hud: HudSnapshot;
  actions: InteractionPromptActions;
  /** `boxed` lists them all under the top strip; `plain` writes only the first one, without a box. */
  variant: 'boxed' | 'plain';
  inputMode?: InputGlyphMode;
}

/** The key is drawn, the action is in words, and a tap or a click does the same as the key. */
export const InteractionPrompts: React.FC<InteractionPromptsProps> = ({ hud, actions, variant, inputMode = 'pc' }) => {
  const plain = variant === 'plain';
  const prompts = listInteractionPrompts(hud, actions);
  const shown = plain ? prompts.slice(0, 1) : prompts;
  const showMessage = Boolean(hud.gashaponMessage) && (!plain || shown.length === 0);
  return (
    <>
      {shown.map((prompt) => (
        <button
          key={prompt.testId}
          type="button"
          data-testid={prompt.testId}
          disabled={prompt.disabled}
          onClick={(e) => {
            e.currentTarget.blur();
            prompt.run();
          }}
          className={`pointer-events-auto min-h-[44px] px-4 py-1.5 text-sm text-[#ece3cf] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            plain ? 'subtitle-line bg-transparent' : 'y2k-cut-sm border bg-[#0e0f11]/94 hover:bg-[#1a1a1b] transition-colors'
          }`}
          style={plain ? undefined : { borderColor: prompt.accent }}
        >
          <kbd className="text-[13px] font-semibold px-1.5 py-0.5 mr-2 border rounded-sm" style={{ borderColor: prompt.accent }}>{resolveInputGlyph(prompt.keyLabel, inputMode)}</kbd>
          {prompt.label}
        </button>
      ))}
      {showMessage && (
        <div data-testid="sanctuary-toast" className={`px-3 py-1.5 text-sm text-center text-[#ece3cf] ${plain ? 'subtitle-line' : 'y2k-cut-sm bg-[#0e0f11]/96 border border-[#a47c43]'}`}>
          {hud.gashaponMessage}
        </div>
      )}
    </>
  );
};
