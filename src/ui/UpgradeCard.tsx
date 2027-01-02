import React from 'react';
import { WEAPON_META_MAP } from '../core/config';
import type { UpgradeOption } from '../core/types';
import { RELIC_RARITY_META, RELIC_TAG_LABELS } from '../data/relics';
import { RewardSynergyCallout } from './hud/RewardSynergyCallout';

interface UpgradeCardProps {
  option: UpgradeOption;
  index: number;
  gold: number;
  isBlacksmith: boolean;
  onSelect: (upgradeId: string) => void;
}

const TAG_ACCENT: Record<UpgradeOption['tag'], string> = {
  Sinergia: 'text-[#c9973e]',
  Elemental: 'text-[#a58a5c]',
  Espada: 'text-[#d9776c]',
  Balística: 'text-[#ece3cf]',
  Sangre: 'text-[#d9776c]',
  'Pacto Oscuro': 'text-[#d9776c]',
  Forja: 'text-[#c9973e]',
  Curación: 'text-[#a58a5c]',
  Reliquia: 'text-[#c9973e]',
  Ancla: 'text-[#c9973e]',
  Evento: 'text-[#a58a5c]',
  Ruta: 'text-[#c7bfae]',
};

export const UpgradeCard: React.FC<UpgradeCardProps> = ({
  option: opt,
  index: idx,
  gold,
  isBlacksmith,
  onSelect,
}) => {
  const cost = opt.goldCost ?? 0;
  const unaffordable = cost > 0 && gold < cost;
  const targetMeta = opt.targetWeapon ? WEAPON_META_MAP[opt.targetWeapon] : null;
  const rarityMeta = opt.rarity ? RELIC_RARITY_META[opt.rarity] : null;
  const activatesSynergies = opt.activatesSynergies ?? [];
  const nextStack = (opt.currentStacks ?? 0) + 1;
  const hasCatalystCallout = (opt.synergyCallout?.unlocksCatalysts.length ?? 0) > 0;
  const hasFantasyTierCallout = (opt.synergyCallout?.unlocksTiers.length ?? 0) > 0;
  const matchingFantasyAdvance = opt.synergyCallout?.advancesFantasies.find((a) => a.nextCount >= 2);

  const accentBorder = hasCatalystCallout
    ? opt.synergyCallout!.unlocksCatalysts[0].color
    : hasFantasyTierCallout
      ? opt.synergyCallout!.unlocksTiers[0].color
      : matchingFantasyAdvance
        ? matchingFantasyAdvance.color
        : activatesSynergies.length > 0
          ? '#a47c43'
          : rarityMeta
            ? rarityMeta.border
            : opt.isCursed
              ? '#d9776c'
              : isBlacksmith
                ? '#a47c43'
                : '#3a352c';

  const cardStyle = !unaffordable ? { borderColor: accentBorder } : undefined;

  return (
    <button
      type="button"
      data-testid={`upgrade-card-${idx + 1}`}
      data-pad-first=""
      disabled={unaffordable}
      onClick={() => onSelect(opt.id)}
      style={cardStyle}
      className={`y2k-card group flex flex-col justify-between text-left p-4 sm:p-5 min-h-[44px] ${
        unaffordable
          ? 'opacity-45 border-[#2f2d29] cursor-not-allowed'
          : 'cursor-pointer'
      }`}
    >
      <div className="flex-1">
        <div className="flex items-center justify-between gap-2 mb-2.5 text-[13px]">
          <div className="flex items-center gap-2 flex-wrap">
            {rarityMeta ? (
              <span className="font-semibold" style={{ color: rarityMeta.color }}>
                {rarityMeta.label}
              </span>
            ) : (
              <span className={`font-semibold ${TAG_ACCENT[opt.tag]}`}>
                {opt.tag}
                {targetMeta ? `, ${targetMeta.label}` : ''}
                {opt.curseCost ? `, +${opt.curseCost} ${opt.curseCost === 1 ? 'maldición' : 'maldiciones'}` : ''}
              </span>
            )}
            {opt.isAnchor && (
              <span className="text-[#c9973e] font-semibold">Ancla</span>
            )}
            {opt.relicId && (opt.currentStacks ?? 0) > 0 && (
              <span className="text-[#ece3cf] font-semibold font-mono-tabular">
                x{nextStack}
              </span>
            )}
          </div>
          <span className="font-mono-tabular font-semibold text-[#a39e93] group-hover:text-[#ece3cf] shrink-0">
            [{idx + 1}]
          </span>
        </div>

        <h3 className="m-0 mb-2.5 font-display font-semibold text-lg text-[#ece3cf] leading-snug group-hover:text-white">
          {opt.title}
        </h3>

        {opt.relicTags && opt.relicTags.length > 0 && (
          <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 mb-2.5 text-[13px] text-[#a58a5c]">
            {opt.relicTags.map((tag) => (
              <span key={tag}>{RELIC_TAG_LABELS[tag]}</span>
            ))}
          </div>
        )}

        <RewardSynergyCallout callout={opt.synergyCallout} />

        {activatesSynergies.length > 0 && (
          <div
            data-testid="synergy-activation-badge"
            className="mb-3 pl-2.5 py-1 border-l-2 border-[#c9973e] text-[#c9973e] text-[13px] font-semibold"
          >
            Activa sinergia: {activatesSynergies.join(', ')}
          </div>
        )}

        {opt.isCursed && opt.buffText && opt.nerfText ? (
          <div className="space-y-2 text-[13px] leading-relaxed">
            <div className="border-l-2 border-[#a47c43] pl-2.5 py-1 text-[#ece3cf]">
              <span className="font-semibold text-[#c9973e]">Ventaja: </span>
              {opt.buffText}
            </div>
            <div className="border-l-2 border-[#d9776c] pl-2.5 py-1 text-[#ece3cf]">
              <span className="font-semibold text-[#d9776c]">Sacrificio: </span>
              {opt.nerfText}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="m-0 text-sm text-[#c7bfae] leading-relaxed">{opt.summary}</p>
            {opt.reactionHint && (
              <div className="border-l-2 border-[#a47c43] pl-2.5 py-1 text-[13px] text-[#c7bfae] leading-snug">
                {opt.reactionHint}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 pt-2.5 border-t border-[#2f2d29] flex items-center justify-between text-sm font-semibold">
        {cost > 0 ? (
          <span className={`font-mono-tabular ${unaffordable ? 'text-[#d9776c]' : 'text-[#c9973e]'}`}>
            {unaffordable ? `Faltan ${cost - gold} de oro` : `Pagar ${cost} de oro`}
          </span>
        ) : (
          <span className="text-[#ece3cf] group-hover:text-[#c9973e]">
            {opt.isCursed && !opt.relicId ? 'Sellar pacto' : 'Elegir'}
          </span>
        )}
      </div>
    </button>
  );
};
