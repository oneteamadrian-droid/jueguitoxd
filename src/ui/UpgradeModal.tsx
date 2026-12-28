import React from 'react';
import { WEAPON_META_MAP } from '../core/config';
import type { UpgradeModalMode, UpgradeOption, WeaponId } from '../core/types';
import { describeShotCost } from '../data/ammoTable';
import {
  previewWeaponSynergyCallout,
  type HudRunSynergySnapshot,
} from '../systems/synergyEvaluator';
import { RewardSynergyCallout } from './hud/RewardSynergyCallout';
import { UpgradeCard } from './UpgradeCard';

interface UpgradeModalProps {
  mode: UpgradeModalMode;
  stageNumber: number;
  bossWeaponOffer: WeaponId | null;
  pendingWeaponOffer: WeaponId | null;
  unlockedWeapons: WeaponId[];
  weaponLevels: Record<WeaponId, number>;
  runSynergies?: HudRunSynergySnapshot;
  npcUsesLeft: number;
  choices: UpgradeOption[];
  gold: number;
  rerollCost: number;
  skipRewardGold: number;
  onSelect: (upgradeId: string) => void;
  onReroll: () => void;
  onSkipCursedPact: () => void;
  onSkipForGold: () => void;
  onReplaceWeaponSlot: (slotIndex: 0 | 1) => void;
  onDeclineWeaponOffer: () => void;
  onOpenBlacksmith?: () => void;
}

/**
 * Modal brutalista Y2K para Draft de Reliquias, Altar de Sacrificio,
 * Herrero, Curandero e Intercambio de 2 Armas.
 */
export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  mode,
  stageNumber,
  bossWeaponOffer,
  pendingWeaponOffer,
  unlockedWeapons,
  weaponLevels,
  runSynergies,
  npcUsesLeft,
  choices,
  gold,
  rerollCost,
  skipRewardGold,
  onSelect,
  onReroll,
  onSkipCursedPact,
  onSkipForGold,
  onReplaceWeaponSlot,
  onDeclineWeaponOffer,
  onOpenBlacksmith,
}) => {
  if (mode === 'weapon_swap' && pendingWeaponOffer) {
    const incomingMeta = WEAPON_META_MAP[pendingWeaponOffer];
    const slot0Id = unlockedWeapons[0];
    const slot1Id = unlockedWeapons[1];
    const slot0Meta = slot0Id ? WEAPON_META_MAP[slot0Id] : null;
    const slot1Meta = slot1Id ? WEAPON_META_MAP[slot1Id] : null;

    return (
      <div
        data-testid="weapon-swap-modal"
        className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#060609]/92 y2k-scanlines"
      >
        <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
        <div className="y2k-frame y2k-frame-reticle w-full max-w-2xl flex flex-col items-center my-auto shrink-0 p-5 sm:p-6 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll border-[#c9973e]">
          <div className="y2k-label text-[11px] font-bold text-[#c9973e] mb-1">
            LÍMITE DE ARSENAL // 2 RANURAS
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl uppercase text-[#e5dfd2] tracking-[0.06em] text-center mb-2">
            Elige Qué Arma Conservar
          </h2>
          <p className="text-xs sm:text-sm text-[#9b968a] text-center max-w-lg mb-4">
            Solo puedes llevar 2 armas a la vez. Reemplaza una ranura para equipar la nueva arma o descártala por +20 Oro.
          </p>

          <div className="w-full y2k-cut-sm bg-[#16181f] border border-[#d92638] p-4 mb-4 flex items-center justify-between gap-3">
            <div className="text-left">
              <div className="y2k-label text-[10px] font-bold text-[#d92638]">ARMA ENCONTRADA //</div>
              <div className="font-display font-bold text-lg sm:text-xl uppercase text-[#e5dfd2]">
                {incomingMeta.label}
              </div>
              <div className="text-xs font-mono text-[#c7c2b6] mt-0.5">{incomingMeta.tagline}</div>
              {runSynergies && (
                <RewardSynergyCallout
                  compact
                  callout={previewWeaponSynergyCallout(runSynergies.tagCounts, pendingWeaponOffer)}
                />
              )}
            </div>
            <div className="text-right shrink-0 font-mono-tabular">
              <div className="text-xs font-bold text-[#e5dfd2]">{describeShotCost(incomingMeta.id)}</div>
              <div className="text-[10px] text-[#9b968a] uppercase tracking-wider">COSTE TIRO</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full mb-4">
            {[
              { idx: 0 as const, meta: slot0Meta, id: slot0Id },
              { idx: 1 as const, meta: slot1Meta, id: slot1Id },
            ].map(({ idx, meta, id }) => {
              if (!meta || !id) return null;
              const lvl = weaponLevels[id] ?? 0;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`replace-slot-${idx + 1}`}
                  onClick={() => onReplaceWeaponSlot(idx)}
                  className="y2k-card group flex flex-col justify-between text-left p-4 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider mb-1.5">
                      <span className="text-[#c9973e] font-bold">REEMPLAZAR RANURA {idx + 1}</span>
                      <span className="text-[#9b968a] group-hover:text-[#e5dfd2] font-bold">[{idx + 1}]</span>
                    </div>
                    <div className="font-display font-bold text-base uppercase text-[#e5dfd2]">
                      {meta.label}{' '}
                      {lvl > 0 && <span className="font-mono text-xs text-[#c9973e]">+{lvl}</span>}
                    </div>
                    <div className="text-xs font-mono text-[#9b968a] mt-1">{meta.tagline}</div>
                    {runSynergies && (
                      <RewardSynergyCallout
                        compact
                        callout={previewWeaponSynergyCallout(runSynergies.tagCounts, pendingWeaponOffer, id)}
                      />
                    )}
                  </div>
                  <div className="mt-3 pt-2 border-t border-[#32353f] text-[11px] font-mono font-bold uppercase tracking-wider text-[#e5dfd2] flex items-center justify-between">
                    <span>EQUIPAR {incomingMeta.shortLabel}</span>
                    <span className="text-[#d92638]">→</span>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="decline-weapon-button"
            onClick={onDeclineWeaponOffer}
            className="y2k-btn-ghost w-full min-h-[44px] px-5 py-2 font-mono font-bold uppercase text-xs tracking-[0.14em] cursor-pointer"
          >
            Conservar mis 2 Armas Actuales (+20 Oro por chatarra) [Esc]
          </button>
        </div>
        </div>
      </div>
    );
  }

  const isRelicDraft = mode === 'relic_draft';
  const isBoss = mode === 'boss_reward';
  const isPact = mode === 'cursed_pact';
  const isBlacksmith = mode === 'blacksmith';
  const isHealer = mode === 'healer';
  const isNarrative = mode === 'narrative_event';
  const isBiomeFork = mode === 'biome_choice';
  const isNpcMode = isBlacksmith || isHealer;
  const isSkippableRelicDraft = isRelicDraft || mode === 'stage_perk' || isBoss;
  const offeredWeaponMeta = bossWeaponOffer ? WEAPON_META_MAP[bossWeaponOffer] : null;
  const canReroll = !isNpcMode && !isNarrative && !isBiomeFork && gold >= rerollCost;

  const eyebrow = isRelicDraft
    ? `BOTÍN DE RELIQUIA // ETAPA ${stageNumber}`
    : isBoss
      ? `JEFE DE ETAPA ${stageNumber} ELIMINADO`
      : isPact
        ? 'SANTUARIO BONUS // ALTAR DE SACRIFICIO'
        : isBlacksmith
          ? 'HERRERO DE CAMPO // FORJA DE ARMAS'
          : isHealer
            ? 'CURANDERO ERRANTE // ALQUIMIA'
            : isNarrative
              ? 'ENCUENTRO NARRATIVO // DECISIÓN IRREVERSIBLE'
              : isBiomeFork
                ? 'BIFURCACIÓN DE RUTA // ELIGE PRÓXIMO BIOMA'
                : `ETAPA ${stageNumber} SUPERADA // DRAFT DE RELIQUIAS`;

  const heading = isRelicDraft
    ? 'Elige tu Reliquia Mayor'
    : isBoss
      ? 'Elige tu Reliquia de Victoria'
      : isPact
        ? 'Sella un Pacto de Sangre'
        : isBlacksmith
          ? 'Forja Profunda y Reliquia Sellada'
          : isHealer
            ? 'Servicios de Alquimia y Purga'
            : isNarrative
              ? 'Elige tu Destino'
              : isBiomeFork
                ? 'Selecciona el Siguiente Sector'
                : 'Altera tus Mecánicas de Combate';

  const subtitle = isRelicDraft
    ? 'Combina 2, 4 o 6 reliquias con la misma etiqueta ([FUEGO], [CADENA], [REBOTE], etc.) para escalar sinergias emergentes.'
    : isBoss
      ? 'Elige 1 de 3 reliquias de alto rango para potenciar tu build y recibe además la oferta de arma del arsenal del jefe.'
      : isPact
        ? 'Cada pacto otorga poder inmediato aplicable a cualquier arma a cambio de Vida Máxima o Maldición.'
        : isBlacksmith
          ? 'Forja tus armas en múltiples niveles (+55% por nivel) o invierte oro acumulado en una Reliquia Sellada Rara/Épica.'
          : isHealer
            ? 'Restaura salud, amplía tu vida máxima o paga por purgar maldiciones activas y recuperar vitalidad comprometida.'
            : isNarrative
              ? 'Cada decisión conlleva un precio real en vida, oro o riesgo táctico.'
              : isBiomeFork
                ? 'Cada bioma ofrece un entorno distinto, nivel de riesgo propio y un jefe final diferente.'
                : 'Todas las reliquias cambian reglas de combate y se combinan por etiquetas para activar sinergias.';

  const eyebrowColor =
    isPact ? 'text-[#d92638]' : isHealer ? 'text-[#2ea893]' : isNarrative ? 'text-[#a855f7]' : isBiomeFork ? 'text-[#38bdf8]' : 'text-[#c9973e]';

  return (
    <div
      data-testid="upgrade-modal"
      className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#060609]/92 y2k-scanlines"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
      <div className="w-full max-w-4xl flex flex-col items-center my-auto shrink-0 pb-2">
        <div className={`y2k-label text-[11px] font-bold mb-1 ${eyebrowColor}`}>{eyebrow}</div>

        <h2 className="font-display font-bold text-2xl sm:text-4xl uppercase text-[#e5dfd2] tracking-[0.06em] text-center mb-1.5">
          {heading}
        </h2>

        <p className="text-xs sm:text-sm text-[#9b968a] text-center max-w-xl mb-4 landscape-short-hide">{subtitle}</p>

        {/* Barra de Economía + Reroll + Saltar (+Oro) */}
        <div className="y2k-frame w-full flex flex-wrap items-center justify-between gap-2 mb-4 px-3.5 py-2.5">
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="y2k-label text-[#9b968a]">AU // ORO:</span>
            <span data-testid="modal-gold" className="text-[#c9973e] font-bold text-sm font-mono-tabular">
              {gold}
            </span>
          </div>

          {isNpcMode ? (
            <div className="flex flex-wrap items-center gap-2">
              {isBlacksmith && onOpenBlacksmith && (
                <button
                  type="button"
                  data-testid="npc-open-persistent-forge"
                  onClick={onOpenBlacksmith}
                  className="y2k-cut-sm min-h-[44px] px-3.5 py-1.5 border border-[#fb923c] bg-[#24140a] hover:bg-[#fb923c] hover:text-[#060609] text-[#fb923c] font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  ⚒ FORJA PERSISTENTE (RUNAS / +5)
                </button>
              )}
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-[#dad5c7] tabular-nums">
                USOS RESTANTES:{' '}
                <span className={isBlacksmith ? 'text-[#c26c38]' : 'text-[#2ea893]'}>{npcUsesLeft}</span>
              </div>
            </div>
          ) : !isNarrative && !isBiomeFork ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="reroll-button"
                disabled={!canReroll}
                onClick={onReroll}
                className={`y2k-cut-sm min-h-[38px] px-4 py-1.5 border font-mono text-xs font-bold uppercase tracking-[0.12em] transition-colors ${
                  canReroll
                    ? 'bg-[#171920] hover:bg-[#e5dfd2] hover:text-[#060609] border-[#e5dfd2] text-[#e5dfd2] cursor-pointer'
                    : 'bg-[#0e1015] border-[#32353f] text-[#5e5c56] cursor-not-allowed'
                }`}
              >
                Re-lanzar ({rerollCost} Oro) [R]
              </button>

              {isSkippableRelicDraft && (
                <button
                  type="button"
                  data-testid="skip-for-gold-button"
                  onClick={onSkipForGold}
                  className="y2k-cut-sm min-h-[38px] px-4 py-1.5 bg-[#1c170d] hover:bg-[#c9973e] hover:text-[#060609] border border-[#c9973e] text-[#c9973e] font-mono text-xs font-bold uppercase tracking-[0.12em] transition-colors cursor-pointer"
                >
                  Saltar (+{skipRewardGold} Oro) [Esc]
                </button>
              )}
            </div>
          ) : (
            <div className="text-xs font-mono uppercase tracking-wider text-[#9b968a]">
              {isBiomeFork ? 'ELIGE 1 DE 2 RUTAS' : 'DECISIÓN ÚNICA'}
            </div>
          )}
        </div>

        {/* Banner de Arma del Jefe */}
        {isBoss && (
          <div
            data-testid="boss-weapon-reward"
            className="y2k-frame w-full mb-4 border-[#d92638] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2"
          >
            <div className="flex items-center gap-3">
              <span className="y2k-cut-sm px-2.5 py-1 bg-[#9e1b29] text-[#e5dfd2] font-mono font-bold text-[10px] uppercase tracking-[0.16em] shrink-0">
                ARSENAL JEFE
              </span>
              <div className="text-left">
                <div className="font-display font-bold text-sm sm:text-base uppercase tracking-wide text-[#e5dfd2]">
                  {offeredWeaponMeta
                    ? `Oferta de Arma: ${offeredWeaponMeta.label}`
                    : 'Maestría Total (+15% daño en todo tu arsenal)'}
                </div>
                {offeredWeaponMeta && (
                  <>
                    <div className="text-xs font-mono text-[#9b968a]">{offeredWeaponMeta.tagline}</div>
                    {runSynergies && bossWeaponOffer && (
                      <RewardSynergyCallout
                        compact
                        callout={previewWeaponSynergyCallout(runSynergies.tagCounts, bossWeaponOffer)}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
            <span className="text-[11px] font-mono text-[#c9973e] font-bold shrink-0 uppercase tracking-wider">
              {unlockedWeapons.length >= 2 && offeredWeaponMeta ? 'Podrás elegir ranura' : 'Incluida al elegir'}
            </span>
          </div>
        )}

        {/* Tarjetas de opciones (2 columnas para bifurcación de bioma, 3 columnas para el resto) */}
        <div
          className={`grid grid-cols-1 ${isBiomeFork ? 'md:grid-cols-2 max-w-2xl' : 'md:grid-cols-3'} gap-3.5 w-full`}
        >
          {choices.map((opt, idx) => (
            <UpgradeCard
              key={opt.id}
              option={opt}
              index={idx}
              gold={gold}
              isBlacksmith={isBlacksmith}
              onSelect={onSelect}
            />
          ))}
        </div>

        {/* Botón de salida para Pactos, Herrero, Curandero, Eventos Narrativos o estados sin opciones */}
        {(isPact || isNpcMode || isNarrative || choices.length === 0) && (
          <button
            type="button"
            data-testid="skip-pact-button"
            onClick={mode === 'weapon_swap' ? onDeclineWeaponOffer : onSkipCursedPact}
            className="y2k-btn-ghost mt-4 min-h-[44px] px-6 py-2 font-mono font-bold uppercase text-xs tracking-[0.14em] cursor-pointer"
          >
            {mode === 'weapon_swap' || choices.length === 0
              ? 'Continuar y Volver a la Sala [Esc]'
              : isPact
                ? 'Rechazar Pacto y Volver al Santuario [Esc]'
                : isNarrative
                  ? 'Marcharse sin Intervenir [Esc]'
                  : 'Salir y Volver a la Sala [Esc]'}
          </button>
        )}
      </div>
      </div>
    </div>
  );
};
