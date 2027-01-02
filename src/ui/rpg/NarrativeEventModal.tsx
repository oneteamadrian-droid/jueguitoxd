import React from 'react';
import type { HudSnapshot, UpgradeOption } from '../../core/types';
import { useModalNav } from '../useGamepadUi';
import { RPG_ATTRIBUTE_META, RPG_FACTION_META, type RpgFactionId } from '../../data/rpgCore';

interface NarrativeEventModalProps {
  hud: HudSnapshot;
  choices: UpgradeOption[];
  onSelect: (choiceId: string) => void;
  onDismiss: () => void;
}

/**
 * Grimdark Y2K Narrative Event Modal (`?` rooms):
 * - Concise 2-3 line grimdark lore prompt
 * - Explicit RPG Attribute Checks ([FUE/DES/INT/VIG/SUE current/min])
 * - Real 3-Faction Reputation consequence chips
 * - Unaffordable / unmet-check choices are clearly explained and safely disabled without freezing co-op.
 */
export const NarrativeEventModal: React.FC<NarrativeEventModalProps> = ({
  hud,
  choices,
  onSelect,
  onDismiss,
}) => {
  const navRef = useModalNav('narrative-event-modal', onDismiss);
  const ev = hud.activeNarrativeEvent;
  const rawEyebrow = ev?.eyebrow ?? 'Encuentro';
  const eyebrowParts = rawEyebrow.split(/\/{2}/);
  const eyebrowText = eyebrowParts.length > 1 ? eyebrowParts[eyebrowParts.length - 1].trim() || 'Encuentro' : rawEyebrow;

  return (
    <div
      data-testid="narrative-event-modal"
      className="fixed inset-0 z-30 flex flex-col items-center justify-start bg-[#05060b]/84 select-none modal-backdrop-scroll"
    >
      <div className="modal-scroll-stage w-full min-h-full flex flex-col items-center justify-start">
        <div ref={navRef} className="crucible-modal-shell w-full max-w-4xl p-4 sm:p-5 flex flex-col gap-4 my-auto shrink-0 modal-card-compact modal-pad-tight overflow-y-auto safe-overlay-scroll text-[#ece3cf]">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2f2d29] pb-3">
            <div className="min-w-0 flex-1">
              <div className="text-[13px] text-[#c9973e]">{eyebrowText}</div>
              <h2 className="m-0 font-display font-semibold text-xl sm:text-2xl text-[#ece3cf] mt-0.5">
                {ev?.title ?? 'Encuentro oculto'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0 text-sm">
              <span className="text-[#c9973e] font-semibold font-mono-tabular">
                {hud.gold} de oro
              </span>
              <span className="text-[#ece3cf] font-semibold font-mono-tabular">
                {hud.hp}/{hud.maxHp} de vida
              </span>
            </div>
          </div>

          <p className="m-0 text-sm text-[#c7bfae] leading-relaxed border-l-2 border-[#a47c43] pl-3.5 py-1">
            {ev?.prompt ?? 'Un altar olvidado espera una decisión antes de continuar.'}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {choices.map((opt) => {
              const check = opt.attributeCheck;
              const cantAffordGold = Boolean(opt.goldCost && hud.gold < opt.goldCost);
              const lowHp = Boolean(opt.minHp && hud.hp < opt.minHp);
              const blocked = Boolean(opt.disabledReason || (check && !check.passed) || cantAffordGold || lowHp);
              const factionEntries = opt.factionDeltas
                ? (Object.entries(opt.factionDeltas) as Array<[RpgFactionId, number]>).filter(([, d]) => d !== 0)
                : [];

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={blocked}
                  data-testid={`event-choice-${opt.id}`}
                  onClick={() => onSelect(opt.id)}
                  className={`y2k-card text-left p-3.5 flex flex-col justify-between gap-2.5 min-h-[44px] ${
                    blocked
                      ? 'opacity-55 border-[#2f2d29] cursor-not-allowed'
                      : 'border-[#3a352c] hover:border-[#a47c43] cursor-pointer'
                  }`}
                >
                  <div className="flex flex-col gap-2">
                    <span className="font-display font-semibold text-base text-[#ece3cf] leading-snug">
                      {opt.title}
                    </span>

                    {check && (
                      <div
                        className={`text-[13px] font-semibold ${
                          check.passed ? 'text-[#c9973e]' : 'text-[#d9776c]'
                        }`}
                      >
                        {RPG_ATTRIBUTE_META[check.attr].name} {check.current}/{check.min} —{' '}
                        {check.passed ? 'Superada' : 'Insuficiente'}
                      </div>
                    )}

                    {(opt.goldCost || opt.minHp) && (
                      <div className="flex flex-wrap gap-3 text-[13px] font-semibold">
                        {opt.goldCost ? (
                          <span className={`font-mono-tabular ${cantAffordGold ? 'text-[#d9776c]' : 'text-[#c9973e]'}`}>
                            Coste: {opt.goldCost} de oro
                          </span>
                        ) : null}
                        {opt.minHp ? (
                          <span className={`font-mono-tabular ${lowHp ? 'text-[#d9776c]' : 'text-[#a39e93]'}`}>
                            Mínimo {opt.minHp} de vida
                          </span>
                        ) : null}
                      </div>
                    )}

                    <p className="m-0 text-[13px] text-[#c7bfae] leading-snug">{opt.summary}</p>
                  </div>

                  <div className="flex flex-col gap-1.5 pt-2 border-t border-[#2f2d29] text-[13px]">
                    {opt.buffText && <div className="text-[#c9973e] font-semibold">+ {opt.buffText}</div>}
                    {opt.nerfText && <div className="text-[#d9776c]">- {opt.nerfText}</div>}

                    {factionEntries.length > 0 && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-0.5">
                        {factionEntries.map(([fId, delta]) => {
                          const fm = RPG_FACTION_META[fId];
                          return (
                            <span
                              key={fId}
                              className={`text-[13px] font-semibold ${
                                delta > 0 ? 'text-[#c9973e]' : 'text-[#d9776c]'
                              }`}
                            >
                              {delta > 0 ? `+${delta}` : delta} {fm.shortName}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {blocked && opt.disabledReason && (
                      <div className="mt-1 text-[13px] font-semibold text-[#d9776c]">
                        No disponible: {opt.disabledReason}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#2f2d29] text-[13px]">
            <span className="text-[#a39e93] font-mono-tabular">
              Fuerza {hud.rpg?.attributes.strength ?? 0}, Destreza {hud.rpg?.attributes.dexterity ?? 0}, Intelecto{' '}
              {hud.rpg?.attributes.intellect ?? 0}, Vigor {hud.rpg?.attributes.vigor ?? 0}, Suerte{' '}
              {hud.rpg?.attributes.luck ?? 0}
            </span>
            <button
              type="button"
              onClick={onDismiss}
              className="y2k-btn-ghost min-h-[44px] px-4 text-sm font-semibold cursor-pointer"
            >
              Retirarse sin actuar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
