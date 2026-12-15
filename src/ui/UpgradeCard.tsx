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
  Elemental: 'text-[#2ea893]',
  Espada: 'text-[#d92638]',
  Balística: 'text-[#e5dfd2]',
  Sangre: 'text-[#d92638]',
  'Pacto Oscuro': 'text-[#d92638]',
  Forja: 'text-[#c26c38]',
  Curación: 'text-[#2ea893]',
  Reliquia: 'text-[#c9973e]',
  Ancla: 'text-[#f59e0b]',
  Evento: 'text-[#a855f7]',
  Ruta: 'text-[#38bdf8]',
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
          ? '#c9973e'
          : rarityMeta
            ? rarityMeta.border
            : opt.isCursed
              ? '#d92638'
              : isBlacksmith
                ? '#c26c38'
                : '#5a5f6b';

  const cardStyle = !unaffordable
    ? { borderColor: accentBorder }
    : undefined;

  return (
    <button
      type="button"
      data-testid={`upgrade-card-${idx + 1}`}
      disabled={unaffordable}
      onClick={() => onSelect(opt.id)}
      style={cardStyle}
      className={`y2k-card group flex flex-col justify-between text-left p-4 sm:p-5 ${
        unaffordable
          ? 'opacity-45 border-[#2c2f38] cursor-not-allowed'
          : 'cursor-pointer'
      }`}
    >
      {/* Top rarity/sigil plate stripe */}
      <div
        aria-hidden="true"
        className="y2k-hatch h-1.5 w-full mb-3 border-b border-[#060609]"
        style={{ backgroundColor: unaffordable ? '#2a2d36' : `${accentBorder}55` }}
      />

      <div className="flex-1">
        {/* Header row: Rarity / Legacy Tag + Stack + Technical Shortcut */}
        <div className="flex items-center justify-between gap-2 mb-3 font-mono text-[10px] uppercase tracking-[0.16em]">
          <div className="flex items-center gap-1.5 flex-wrap">
            {rarityMeta ? (
              <span
                className="y2k-cut-sm px-2 py-0.5 border font-bold bg-[#08090c]"
                style={{
                  color: rarityMeta.color,
                  borderColor: rarityMeta.border,
                }}
              >
                {rarityMeta.label}
              </span>
            ) : (
              <span className={`font-bold ${TAG_ACCENT[opt.tag]}`}>
                {opt.tag}
                {targetMeta ? ` // ${targetMeta.shortLabel}` : ''}
                {opt.curseCost ? ` // +${opt.curseCost} MLD` : ''}
              </span>
            )}
            {opt.isAnchor && (
              <span className="px-1.5 py-0.5 bg-[#21190c] border border-[#f59e0b] text-[#fde047] font-bold">
                ANCLA
              </span>
            )}
            {opt.relicId && (opt.currentStacks ?? 0) > 0 && (
              <span className="px-1.5 py-0.5 bg-[#08090c] border border-[#e5dfd2]/70 text-[#e5dfd2] font-bold">
                x{nextStack}
              </span>
            )}
          </div>
          <span className="font-mono-tabular font-bold text-[#9b968a] group-hover:text-[#e5dfd2] shrink-0">
            [{idx + 1}]
          </span>
        </div>

        {/* Prominent Ritual Sigil Glyph + Title */}
        <div className="flex items-center gap-2.5 mb-2.5">
          {opt.glyph && (
            <span
              className="y2k-cut-sm w-9 h-9 flex items-center justify-center border text-base font-bold shrink-0 bg-[#08090c]"
              style={{
                color: opt.accentColor ?? '#e5dfd2',
                borderColor: opt.accentColor ?? '#7d818d',
              }}
            >
              {opt.glyph}
            </span>
          )}
          <h3 className="font-display font-bold text-lg uppercase tracking-wide text-[#e5dfd2] leading-tight group-hover:text-white">
            {opt.title}
          </h3>
        </div>

        {/* Technical Tag Stamps for Emergent Synergies */}
        {opt.relicTags && opt.relicTags.length > 0 && (
          <div className="flex items-center flex-wrap gap-1.5 mb-3">
            {opt.relicTags.map((tag) => (
              <span
                key={tag}
                className="px-1.5 py-0.5 bg-[#08090c] border border-[#4a4e59] font-mono text-[10px] font-bold tracking-[0.14em] text-[#dad5c7]"
              >
                [{RELIC_TAG_LABELS[tag]}]
              </span>
            ))}
          </div>
        )}

        {/* Run Fantasy & Catalyst build-direction callout */}
        <RewardSynergyCallout callout={opt.synergyCallout} />

        {/* Stark Synergy Activation Alert Strip */}
        {activatesSynergies.length > 0 && (
          <div
            data-testid="synergy-activation-badge"
            className="mb-3 px-2.5 py-1.5 bg-[#21190c] border border-[#c9973e] border-l-4 text-[#e5dfd2] font-mono text-[10px] font-bold uppercase tracking-[0.14em]"
          >
            ¡ACTIVA SINERGIA: {activatesSynergies.join(' // ')}!
          </div>
        )}

        {/* Body: Cursed trade-off vs Standard summary */}
        {opt.isCursed && opt.buffText && opt.nerfText ? (
          <div className="space-y-2 text-xs leading-relaxed">
            <div className="bg-[#0a1312] border border-[#2ea893]/70 border-l-2 px-2.5 py-2 text-[#e5dfd2]">
              <span className="font-mono font-bold uppercase tracking-wider text-[#2ea893]">+ VENTAJA // </span>
              {opt.buffText}
            </div>
            <div className="bg-[#1b0b0f] border border-[#d92638]/75 border-l-2 px-2.5 py-2 text-[#e5dfd2]">
              <span className="font-mono font-bold uppercase tracking-wider text-[#d92638]">- SACRIFICIO // </span>
              {opt.nerfText}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm text-[#c7c2b6] leading-relaxed">{opt.summary}</p>
            {opt.reactionHint && (
              <div className="bg-[#08090c] border border-[#4a4e59] border-l-2 border-l-[#c9973e] px-2.5 py-1.5 text-[11px] font-mono text-[#dad5c7] leading-snug">
                {opt.reactionHint}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer CTA */}
      <div className="mt-4 pt-2.5 border-t border-[#32353f] flex items-center justify-between text-xs font-mono font-bold uppercase tracking-[0.14em]">
        {cost > 0 ? (
          <span className={unaffordable ? 'text-[#d92638]' : 'text-[#c9973e]'}>
            {unaffordable ? `FALTAN ${cost - gold} AU` : `PAGAR ${cost} AU`}
          </span>
        ) : (
          <span className="text-[#e5dfd2] group-hover:text-[#c9973e]">
            {opt.isCursed && !opt.relicId ? 'SELLAR PACTO' : 'EQUIPAR RELIQUIA'}
          </span>
        )}
        <span className="text-[#d92638] transition-transform group-hover:translate-x-1">→</span>
      </div>
    </button>
  );
};
