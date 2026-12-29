import React from 'react';
import { MAX_EQUIPPED_WEAPONS, WEAPON_META_MAP } from '../../core/config';
import type { HudSnapshot } from '../../core/types';
import { ACT1_FOOTLOCKER_TEXTS } from '../../data/act1Footlocker';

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
  keyLabel: string;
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
  add(hud.nearChallengeObelisk, { testId: 'start-challenge-button', keyLabel: 'E', accent: '#d92638', label: 'Aceptar el desafío: tres oleadas', run: actions.onStartChallenge });
  add(hud.canTransmuteCommons, { testId: 'transmute-commons-button', keyLabel: 'F', accent: '#38bdf8', label: 'Fundir tres comunes en una rara', run: actions.onTransmuteCommons });
  add(hud.nearNarrativeEvent, { testId: 'open-narrative-event-button', keyLabel: 'E', accent: '#a855f7', label: hud.narrativeEventTitle ?? 'Acercarse', run: actions.onOpenNarrativeEvent });
  add(Boolean(hud.nearStoryPrompt), {
    testId: 'story-room-interact-button', keyLabel: 'E', accent: '#c9973e',
    label: hud.nearStoryPrompt ?? '', run: () => actions.onInteractStoryRoom?.(),
  });
  add(hud.nearNpc !== null, {
    testId: 'open-npc-button', keyLabel: 'E', run: actions.onOpenNpc,
    accent: hud.nearNpc === 'blacksmith' ? '#c26c38' : '#2ea893',
    label: hud.nearNpc === 'blacksmith' ? `Herrero: mejorar un arma (${hud.npcUsesLeft})` : `Curandero: vida y cura (${hud.npcUsesLeft})`,
  });
  if (hud.nearWeaponDrop) {
    const { label } = WEAPON_META_MAP[hud.nearWeaponDrop];
    const full = hud.unlockedWeapons.length >= MAX_EQUIPPED_WEAPONS;
    prompts.push({ testId: 'pickup-weapon-button', keyLabel: 'E', accent: '#e5dfd2', label: full ? `Cambiar por ${label}` : `Tomar ${label}`, run: actions.onInteractWeaponDrop });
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
}

/** The key is drawn, the action is in words, and a tap or a click does the same as the key. */
export const InteractionPrompts: React.FC<InteractionPromptsProps> = ({ hud, actions, variant }) => {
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
          className={`pointer-events-auto min-h-[44px] px-4 py-1.5 text-sm text-[#e5dfd2] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            plain ? 'subtitle-line bg-transparent' : 'y2k-cut-sm border bg-[#101218]/94 hover:bg-[#1b1e26] transition-colors'
          }`}
          style={plain ? undefined : { borderColor: prompt.accent }}
        >
          <kbd className="font-mono text-xs font-bold px-1.5 py-0.5 mr-2 border rounded-sm" style={{ borderColor: prompt.accent }}>{prompt.keyLabel}</kbd>
          {prompt.label}
        </button>
      ))}
      {showMessage && (
        <div data-testid="sanctuary-toast" className={`px-3 py-1.5 text-sm text-center text-[#e5dfd2] ${plain ? 'subtitle-line' : 'y2k-cut-sm bg-[#0c0d11]/96 border border-[#c9973e]'}`}>
          {hud.gashaponMessage}
        </div>
      )}
    </>
  );
};
