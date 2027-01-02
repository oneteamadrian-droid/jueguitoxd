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
import { useModalNav } from './useGamepadUi';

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
  // Pulse is also on B: pressed in the heat of a fight it must not throw a reward away. The first press goes to the exit.
  const navRef = useModalNav('upgrade-modal', () => {
    const exit = navRef.current?.querySelector<HTMLButtonElement>('[data-pad-exit]');
    if (!exit || document.activeElement === exit) exit?.click();
    else exit.focus();
  });

  if (mode === 'weapon_swap' && pendingWeaponOffer) {
    const incomingMeta = WEAPON_META_MAP[pendingWeaponOffer];
    const slot0Id = unlockedWeapons[0];
    const slot1Id = unlockedWeapons[1];
    const slot0Meta = slot0Id ? WEAPON_META_MAP[slot0Id] : null;
    const slot1Meta = slot1Id ? WEAPON_META_MAP[slot1Id] : null;

    return (
      <div
        data-testid="weapon-swap-modal"
        className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#05060b]/88"
      >
        <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
          <div ref={navRef} className="crucible-modal-shell w-full max-w-2xl flex flex-col items-center my-auto shrink-0 p-5 sm:p-6 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll text-[#ece3cf]">
            <div className="text-[13px] text-[#c9973e] mb-1">
              Límite de armas (2 ranuras)
            </div>
            <h2 className="m-0 font-display font-semibold text-2xl sm:text-3xl text-[#ece3cf] text-center mb-2">
              Elige qué arma conservar
            </h2>
            <p className="m-0 text-sm text-[#a39e93] text-center max-w-lg mb-4">
              Solo puedes llevar 2 armas a la vez. Sustituye una ranura para equipar la nueva o descártala por 20 de oro.
            </p>

            <div className="w-full y2k-cut-sm bg-[#131416] border border-[#a47c43] p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-left min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-[#c9973e]">Arma encontrada</div>
                <div className="font-display font-semibold text-lg sm:text-xl text-[#ece3cf]">
                  {incomingMeta.label}
                </div>
                <div className="text-[13px] text-[#c7bfae] mt-0.5">{incomingMeta.tagline}</div>
                {runSynergies && (
                  <RewardSynergyCallout
                    compact
                    callout={previewWeaponSynergyCallout(runSynergies.tagCounts, pendingWeaponOffer)}
                  />
                )}
              </div>
              <div className="text-right shrink-0">
                <div className="text-sm font-semibold font-mono-tabular text-[#ece3cf]">
                  {describeShotCost(incomingMeta.id)}
                </div>
                <div className="text-[13px] text-[#a39e93]">Coste por tiro</div>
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
                    data-pad-first=""
                    onClick={() => onReplaceWeaponSlot(idx)}
                    className="y2k-card group flex flex-col justify-between text-left p-4 min-h-[44px] cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[13px] mb-1.5">
                        <span className="text-[#c9973e] font-semibold">Sustituir ranura {idx + 1}</span>
                        <span className="text-[#a39e93] group-hover:text-[#ece3cf] font-mono-tabular font-semibold">
                          [{idx + 1}]
                        </span>
                      </div>
                      <div className="font-display font-semibold text-base text-[#ece3cf]">
                        {meta.label}{' '}
                        {lvl > 0 && <span className="font-mono-tabular text-[13px] text-[#c9973e]">+{lvl}</span>}
                      </div>
                      <div className="text-[13px] text-[#a39e93] mt-1">{meta.tagline}</div>
                      {runSynergies && (
                        <RewardSynergyCallout
                          compact
                          callout={previewWeaponSynergyCallout(runSynergies.tagCounts, pendingWeaponOffer, id)}
                        />
                      )}
                    </div>
                    <div className="mt-3 pt-2 border-t border-[#2f2d29] text-[13px] font-semibold text-[#ece3cf] group-hover:text-[#c9973e]">
                      Equipar {incomingMeta.label}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="decline-weapon-button"
              data-pad-exit=""
              onClick={onDeclineWeaponOffer}
              className="y2k-btn-ghost w-full min-h-[44px] px-5 py-2 text-sm font-semibold cursor-pointer"
            >
              Conservar mis armas actuales (+20 de oro) [Esc]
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
    ? `Reliquia, etapa ${stageNumber}`
    : isBoss
      ? `Jefe de la etapa ${stageNumber} derrotado`
      : isPact
        ? 'Altar de sacrificio'
        : isBlacksmith
          ? 'Herrero de campo'
          : isHealer
            ? 'Curandero errante'
            : isNarrative
              ? 'Encuentro'
              : isBiomeFork
                ? 'Cruce de caminos'
                : `Etapa ${stageNumber} superada`;

  const heading = isRelicDraft
    ? 'Elige una reliquia'
    : isBoss
      ? 'Elige tu reliquia de victoria'
      : isPact
        ? 'Sella un pacto de sangre'
        : isBlacksmith
          ? 'Forja y reliquia sellada'
          : isHealer
            ? 'Curación y purga'
            : isNarrative
              ? 'Elige tu camino'
              : isBiomeFork
                ? 'Elige el siguiente sector'
                : 'Elige una mejora';

  const subtitle = isRelicDraft
    ? 'Combina 2, 4 o 6 reliquias de la misma clase para activar sinergias.'
    : isBoss
      ? 'Elige 1 de estas 3 reliquias y recibe además el arma del jefe.'
      : isPact
        ? 'Cada pacto otorga poder inmediato a cambio de vida máxima o una maldición.'
        : isBlacksmith
          ? 'Mejora tus armas (+55% por nivel) o cambia oro por una reliquia sellada.'
          : isHealer
            ? 'Recupera salud, amplía tu vida máxima o purga maldiciones activas.'
            : isNarrative
              ? 'Cada decisión tiene un precio en vida, oro o riesgo.'
              : isBiomeFork
                ? 'Cada sector ofrece un entorno distinto, su propio peligro y un jefe diferente.'
                : 'Cada reliquia cambia cómo combates y se combina con otras del mismo tipo.';

  const eyebrowColor = isPact ? 'text-[#d9776c]' : 'text-[#c9973e]';

  return (
    <div
      data-testid="upgrade-modal"
      className="fixed inset-0 z-30 flex flex-col items-center justify-start select-none modal-backdrop-scroll bg-[#05060b]/88"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
        <div ref={navRef} data-gamepad-nav-root="true" className="w-full max-w-4xl flex flex-col items-center my-auto shrink-0 pb-2 text-[#ece3cf]">
          <div className={`text-[13px] mb-1 ${eyebrowColor}`}>{eyebrow}</div>

          <h2 className="m-0 font-display font-semibold text-2xl sm:text-4xl text-[#ece3cf] text-center mb-1.5">
            {heading}
          </h2>

          <p className="m-0 text-sm text-[#a39e93] text-center max-w-xl mb-4 landscape-short-hide">
            {subtitle}
          </p>

          <div className="y2k-frame w-full flex flex-wrap items-center justify-between gap-2 mb-4 px-4 py-2.5">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-[#a39e93]">Oro:</span>
              <span data-testid="modal-gold" className="text-[#c9973e] font-semibold font-mono-tabular">
                {gold}
              </span>
            </div>

            {isNpcMode ? (
              <div className="flex flex-wrap items-center gap-3">
                {isBlacksmith && onOpenBlacksmith && (
                  <button
                    type="button"
                    data-testid="npc-open-persistent-forge"
                    onClick={onOpenBlacksmith}
                    className="y2k-btn-primary min-h-[44px] px-3.5 text-sm font-semibold cursor-pointer"
                  >
                    La forja de Korvus (runas y mejoras)
                  </button>
                )}
                <div className="text-sm text-[#c7bfae] font-mono-tabular">
                  Usos restantes: <span className="text-[#c9973e] font-semibold">{npcUsesLeft}</span>
                </div>
              </div>
            ) : !isNarrative && !isBiomeFork ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="reroll-button"
                  disabled={!canReroll}
                  onClick={onReroll}
                  className={`min-h-[44px] px-4 text-sm font-semibold ${
                    canReroll ? 'y2k-btn-ghost cursor-pointer' : 'y2k-btn-ghost opacity-40 cursor-not-allowed'
                  }`}
                >
                  Cambiar ofertas ({rerollCost} de oro) [R]
                </button>

                {isSkippableRelicDraft && (
                  <button
                    type="button"
                    data-testid="skip-for-gold-button"
                    data-pad-exit=""
                    onClick={onSkipForGold}
                    className="y2k-btn-primary min-h-[44px] px-4 text-sm font-semibold cursor-pointer"
                  >
                    Saltar (+{skipRewardGold} de oro) [Esc]
                  </button>
                )}
              </div>
            ) : (
              <div className="text-[13px] text-[#a39e93]">
                {isBiomeFork ? 'Elige 1 de 2 caminos' : 'Decisión única'}
              </div>
            )}
          </div>

          {isBoss && (
            <div
              data-testid="boss-weapon-reward"
              className="y2k-frame w-full mb-4 border-[#a47c43] px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2"
            >
              <div className="text-left">
                <div className="text-[13px] font-semibold text-[#c9973e]">Arma del jefe</div>
                <div className="font-display font-semibold text-base text-[#ece3cf]">
                  {offeredWeaponMeta
                    ? `Oferta de arma: ${offeredWeaponMeta.label}`
                    : 'Maestría total (+15% de daño en todas tus armas)'}
                </div>
                {offeredWeaponMeta && (
                  <>
                    <div className="text-[13px] text-[#a39e93]">{offeredWeaponMeta.tagline}</div>
                    {runSynergies && bossWeaponOffer && (
                      <RewardSynergyCallout
                        compact
                        callout={previewWeaponSynergyCallout(runSynergies.tagCounts, bossWeaponOffer)}
                      />
                    )}
                  </>
                )}
              </div>
              <span className="text-[13px] text-[#a58a5c] font-semibold shrink-0">
                {unlockedWeapons.length >= 2 && offeredWeaponMeta ? 'Podrás elegir ranura' : 'Incluida al elegir'}
              </span>
            </div>
          )}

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

          {(isPact || isNpcMode || isNarrative || choices.length === 0) && (
            <button
              type="button"
              data-testid="skip-pact-button"
              data-pad-exit=""
              onClick={mode === 'weapon_swap' ? onDeclineWeaponOffer : onSkipCursedPact}
              className="y2k-btn-ghost mt-4 min-h-[44px] px-6 py-2 text-sm font-semibold cursor-pointer"
            >
              {mode === 'weapon_swap' || choices.length === 0
                ? 'Continuar y volver a la sala [Esc]'
                : isPact
                  ? 'Rechazar pacto y volver [Esc]'
                  : isNarrative
                    ? 'Marcharse sin intervenir [Esc]'
                    : 'Salir y volver a la sala [Esc]'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
