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
  nearNarrativeEvent: boolean;
  narrativeEventTitle: string | null;
  canTransmuteCommons: boolean;
  gashaponMessage: string;
  onSpinGashapon: () => void;
  onOpenAltar: () => void;
  onStartChallenge: () => void;
  onOpenNpc: () => void;
  onInteractWeaponDrop: () => void;
  onOpenNarrativeEvent: () => void;
  onTransmuteCommons: () => void;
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
  nearNarrativeEvent,
  narrativeEventTitle,
  canTransmuteCommons,
  gashaponMessage,
  onSpinGashapon,
  onOpenAltar,
  onStartChallenge,
  onOpenNpc,
  onInteractWeaponDrop,
  onOpenNarrativeEvent,
  onTransmuteCommons,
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
        className={`pointer-events-auto y2k-cut-sm min-h-[44px] px-4 py-2 border font-mono font-bold uppercase tracking-[0.12em] text-xs transition-colors ${
          gashaponUsesLeft > 0 && gold >= gashaponCost
            ? 'bg-[#211b10] hover:bg-[#c9973e] hover:text-[#060609] border-[#c9973e] text-[#e5dfd2] cursor-pointer'
            : 'bg-[#101116] border-[#3a3e47] text-[#6d6a63] cursor-not-allowed'
        }`}
      >
        {gashaponUsesLeft <= 0
          ? 'Gashapon Agotado'
          : `[E] Girar Gashapon (${gashaponCost} Oro) · ${gashaponUsesLeft} rest.`}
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
        className="pointer-events-auto y2k-btn-primary min-h-[44px] px-4 py-2 font-mono font-bold uppercase tracking-[0.12em] text-xs cursor-pointer"
      >
        [E] Abrir Altar de Sacrificio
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
        className="pointer-events-auto y2k-cut-sm min-h-[44px] px-4 py-2 bg-[#231015] hover:bg-[#9e1b29] border border-[#d92638] text-[#e5dfd2] font-mono font-bold uppercase tracking-[0.12em] text-xs cursor-pointer transition-colors"
      >
        [E] Desafío de 3 Oleadas (+Oro y Reliquia)
      </button>
    )}

    {/* Transmutación de 3 Reliquias Comunes -> 1 Rara en el Santuario */}
    {phase === 'playing' && canTransmuteCommons && (
      <button
        type="button"
        data-testid="transmute-commons-button"
        onClick={(e) => {
          e.currentTarget.blur();
          onTransmuteCommons();
        }}
        className="pointer-events-auto y2k-cut-sm min-h-[44px] px-4 py-2 bg-[#0c1a24] hover:bg-[#38bdf8] hover:text-[#060609] border border-[#38bdf8] text-[#e5dfd2] font-mono font-bold uppercase tracking-[0.12em] text-xs cursor-pointer transition-colors"
      >
        [F] Transmutar 3 Comunes → 1 Rara
      </button>
    )}

    {/* Acción contextual de Evento Narrativo */}
    {phase === 'playing' && nearNarrativeEvent && (
      <button
        type="button"
        data-testid="open-narrative-event-button"
        onClick={(e) => {
          e.currentTarget.blur();
          onOpenNarrativeEvent();
        }}
        className="pointer-events-auto y2k-cut-sm min-h-[44px] px-4 py-2 bg-[#1c1226] hover:bg-[#a855f7] hover:text-[#060609] border border-[#a855f7] text-[#e5dfd2] font-mono font-bold uppercase tracking-[0.12em] text-xs cursor-pointer transition-colors"
      >
        [E] Evento: {narrativeEventTitle ?? 'Encuentro Oscuro'}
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
        className={`pointer-events-auto y2k-cut-sm min-h-[44px] px-4 py-2 border font-mono font-bold uppercase tracking-[0.12em] text-xs cursor-pointer transition-colors ${
          nearNpc === 'blacksmith'
            ? 'bg-[#221610] hover:bg-[#c26c38] hover:text-[#060609] border-[#c26c38] text-[#e5dfd2]'
            : 'bg-[#0e1e1c] hover:bg-[#2ea893] hover:text-[#060609] border-[#2ea893] text-[#e5dfd2]'
        }`}
      >
        {nearNpc === 'blacksmith'
          ? `[E] Herrero: Mejorar Arma (${npcUsesLeft} usos)`
          : `[E] Curandero: Vida y Cura (${npcUsesLeft} usos)`}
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
        className="pointer-events-auto y2k-cut-sm min-h-[44px] px-4 py-2 bg-[#16181f] hover:bg-[#e5dfd2] hover:text-[#060609] border border-[#e5dfd2] text-[#e5dfd2] font-mono font-bold uppercase tracking-[0.12em] text-xs cursor-pointer transition-colors"
      >
        {unlockedWeaponsCount >= MAX_EQUIPPED_WEAPONS
          ? `[E] Intercambiar por ${WEAPON_META_MAP[nearWeaponDrop].label}`
          : `[E] Equipar ${WEAPON_META_MAP[nearWeaponDrop].label}`}
      </button>
    )}

    {gashaponMessage && (
      <div
        data-testid="sanctuary-toast"
        className="y2k-cut-sm bg-[#0c0d11]/96 border border-[#c9973e] px-3 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#e5dfd2] text-center"
      >
        {gashaponMessage}
      </div>
    )}
  </>
));
