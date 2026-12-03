import React from 'react';
import { MAX_EQUIPPED_WEAPONS, WEAPON_META_MAP } from '../../core/config';
import type { GamePhase, RoomNpcKind, WeaponId } from '../../core/types';

export interface InteractionPromptsProps {
  phase: GamePhase;
  gold: number;
  nearGashapon: boolean;
  gashaponUsesLeft: number;
  gashaponCost: number;
  nearBonusAltar: boolean;
  nearChallengeObelisk: boolean;
  nearNpc: RoomNpcKind | null;
  npcUsesLeft: number;
  nearWeaponDrop: WeaponId | null;
  unlockedWeaponsCount: number;
  gashaponMessage: string;
  onSpinGashapon: () => void;
  onOpenAltar: () => void;
  onStartChallenge: () => void;
  onOpenNpc: () => void;
  onInteractWeaponDrop: () => void;
}

export const InteractionPrompts: React.FC<InteractionPromptsProps> = React.memo(({
  phase,
  gold,
  nearGashapon,
  gashaponUsesLeft,
  gashaponCost,
  nearBonusAltar,
  nearChallengeObelisk,
  nearNpc,
  npcUsesLeft,
  nearWeaponDrop,
  unlockedWeaponsCount,
  gashaponMessage,
  onSpinGashapon,
  onOpenAltar,
  onStartChallenge,
  onOpenNpc,
  onInteractWeaponDrop,
}) => (
  <>
    {/* Acciones interactivas del Santuario Bonus */}
    {phase === 'playing' && nearGashapon && (
      <button
        type="button"
        data-testid="spin-gashapon-button"
        disabled={gashaponUsesLeft <= 0 || gold < gashaponCost}
        onClick={(e) => {
          e.currentTarget.blur();
          onSpinGashapon();
        }}
        className={`pointer-events-auto min-h-[44px] px-4 py-2 border font-mono font-bold uppercase text-xs shadow-xl transition-colors ${
          gashaponUsesLeft > 0 && gold >= gashaponCost
            ? 'bg-blue-600 hover:bg-blue-500 border-sky-300 text-white cursor-pointer'
            : 'bg-[#121826] border-slate-600 text-slate-500 cursor-not-allowed'
        }`}
      >
        {gashaponUsesLeft <= 0
          ? 'Gashapon Agotado'
          : `Girar Gashapon (${gashaponCost} Oro) [E] · ${gashaponUsesLeft} rest.`}
      </button>
    )}

    {phase === 'playing' && nearBonusAltar && (
      <button
        type="button"
        data-testid="open-altar-button"
        onClick={(e) => {
          e.currentTarget.blur();
          onOpenAltar();
        }}
        className="pointer-events-auto min-h-[44px] px-4 py-2 bg-violet-700 hover:bg-violet-600 border border-violet-300 text-white font-mono font-bold uppercase text-xs shadow-xl cursor-pointer transition-colors"
      >
        Abrir Altar de Sacrificio [E]
      </button>
    )}

    {phase === 'playing' && nearChallengeObelisk && (
      <button
        type="button"
        data-testid="start-challenge-button"
        onClick={(e) => {
          e.currentTarget.blur();
          onStartChallenge();
        }}
        className="pointer-events-auto min-h-[44px] px-4 py-2 bg-indigo-700 hover:bg-indigo-600 border border-sky-300 text-white font-mono font-bold uppercase text-xs shadow-xl cursor-pointer transition-colors"
      >
        Desafío de 3 Oleadas (+Oro y Reliquia) [E]
      </button>
    )}

    {/* Acción contextual de Herrero o Curandero */}
    {phase === 'playing' && nearNpc && (
      <button
        type="button"
        data-testid="open-npc-button"
        onClick={(e) => {
          e.currentTarget.blur();
          onOpenNpc();
        }}
        className={`pointer-events-auto min-h-[44px] px-4 py-2 border font-mono font-bold uppercase text-xs shadow-xl cursor-pointer transition-colors ${
          nearNpc === 'blacksmith'
            ? 'bg-violet-700 hover:bg-violet-600 border-violet-300 text-white'
            : 'bg-blue-700 hover:bg-blue-600 border-sky-300 text-white'
        }`}
      >
        {nearNpc === 'blacksmith'
          ? `Herrero: Mejorar Arma (${npcUsesLeft} usos) [E]`
          : `Curandero: Vida y Cura (${npcUsesLeft} usos) [E]`}
      </button>
    )}

    {/* Acción contextual de Pedestal de Arma */}
    {phase === 'playing' && nearWeaponDrop && (
      <button
        type="button"
        data-testid="pickup-weapon-button"
        onClick={(e) => {
          e.currentTarget.blur();
          onInteractWeaponDrop();
        }}
        className="pointer-events-auto min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-500 border border-sky-300 text-white font-mono font-bold uppercase text-xs shadow-xl cursor-pointer transition-colors"
      >
        {unlockedWeaponsCount >= MAX_EQUIPPED_WEAPONS
          ? `Intercambiar por ${WEAPON_META_MAP[nearWeaponDrop].label} [E]`
          : `Equipar ${WEAPON_META_MAP[nearWeaponDrop].label} [E]`}
      </button>
    )}

    {gashaponMessage && (
      <div
        data-testid="sanctuary-toast"
        className="bg-[#0e1422]/95 border border-sky-400/75 px-3 py-1.5 text-[11px] font-mono font-bold text-sky-200 shadow-lg text-center"
      >
        {gashaponMessage}
      </div>
    )}
  </>
));
