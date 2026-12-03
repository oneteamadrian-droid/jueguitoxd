import React from 'react';
import { WEAPON_META_MAP } from '../core/config';
import type { UpgradeOption } from '../core/types';
import { RELIC_RARITY_META, RELIC_TAG_LABELS } from '../data/relics';

interface UpgradeCardProps {
  option: UpgradeOption;
  index: number;
  gold: number;
  isBlacksmith: boolean;
  onSelect: (upgradeId: string) => void;
}

const TAG_ACCENT: Record<UpgradeOption['tag'], string> = {
  Sinergia: 'text-sky-300',
  Elemental: 'text-blue-300',
  Espada: 'text-indigo-300',
  Balística: 'text-slate-200',
  Sangre: 'text-fuchsia-300',
  'Pacto Oscuro': 'text-violet-300',
  Forja: 'text-violet-300',
  Curación: 'text-sky-300',
  Reliquia: 'text-sky-300',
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

  const borderStyle =
    !unaffordable && rarityMeta
      ? {
          borderColor: activatesSynergies.length > 0 ? '#fde047' : rarityMeta.border,
          boxShadow:
            activatesSynergies.length > 0
              ? '0 0 18px rgba(250, 204, 21, 0.22)'
              : `0 0 12px ${rarityMeta.border}22`,
        }
      : undefined;

  return (
    <button
      type="button"
      data-testid={`upgrade-card-${idx + 1}`}
      disabled={unaffordable}
      onClick={() => onSelect(opt.id)}
      style={borderStyle}
      className={`group flex flex-col justify-between text-left p-4 sm:p-5 transition-all border ${
        unaffordable
          ? 'bg-[#0e131e] border-slate-800 opacity-55 cursor-not-allowed'
          : opt.isCursed || isBlacksmith
            ? 'bg-[#121626] hover:bg-[#1b1f38] border-violet-500/65 hover:border-violet-300 cursor-pointer'
            : 'bg-[#101624] hover:bg-[#182238] border-slate-600/80 hover:border-sky-400 cursor-pointer'
      }`}
    >
      <div>
        {/* Header row: Rarity / Legacy Tag + Stack + Shortcut */}
        <div className="flex items-center justify-between gap-2 mb-2.5 font-mono text-[11px] uppercase tracking-wider">
          <div className="flex items-center gap-1.5 flex-wrap">
            {rarityMeta ? (
              <span
                className="px-1.5 py-0.5 border font-bold text-[10px]"
                style={{
                  color: rarityMeta.color,
                  borderColor: `${rarityMeta.border}aa`,
                  backgroundColor: `${rarityMeta.border}1c`,
                }}
              >
                {rarityMeta.label}
              </span>
            ) : (
              <span className={`font-bold ${TAG_ACCENT[opt.tag]}`}>
                {opt.tag}
                {targetMeta ? ` · ${targetMeta.shortLabel}` : ''}
                {opt.curseCost ? ` · +${opt.curseCost} MALD.` : ''}
              </span>
            )}
            {opt.relicId && (opt.currentStacks ?? 0) > 0 && (
              <span className="px-1.5 py-0.5 bg-sky-950/80 border border-sky-400/60 text-sky-200 font-bold text-[10px]">
                x{nextStack}
              </span>
            )}
          </div>
          <span className="font-bold text-slate-400 group-hover:text-sky-300 shrink-0">[{idx + 1}]</span>
        </div>

        {/* Title with Glyph */}
        <div className="flex items-center gap-2 mb-2">
          {opt.glyph && (
            <span
              className="w-7 h-7 flex items-center justify-center border text-sm font-bold shrink-0"
              style={{
                color: opt.accentColor ?? '#38bdf8',
                borderColor: `${opt.accentColor ?? '#38bdf8'}88`,
                backgroundColor: `${opt.accentColor ?? '#38bdf8'}18`,
              }}
            >
              {opt.glyph}
            </span>
          )}
          <h3 className="font-display font-bold text-lg text-slate-100 leading-tight group-hover:text-sky-200">
            {opt.title}
          </h3>
        </div>

        {/* Visible Tag Pills for Emergent Synergies */}
        {opt.relicTags && opt.relicTags.length > 0 && (
          <div className="flex items-center flex-wrap gap-1.5 mb-2.5">
            {opt.relicTags.map((tag) => (
              <span
                key={tag}
                className="px-1.5 py-0.5 bg-[#0b101b] border border-slate-600/80 font-mono text-[10px] font-bold tracking-wider text-slate-200"
              >
                [{RELIC_TAG_LABELS[tag]}]
              </span>
            ))}
          </div>
        )}

        {/* Synergy Activation Alert Banner */}
        {activatesSynergies.length > 0 && (
          <div
            data-testid="synergy-activation-badge"
            className="mb-2.5 px-2.5 py-1.5 bg-amber-950/75 border border-amber-400 text-amber-200 font-mono text-[11px] font-bold uppercase tracking-wide"
          >
            ¡ACTIVA SINERGIA: {activatesSynergies.join(' · ')}!
          </div>
        )}

        {/* Body: Cursed trade-off vs Standard summary */}
        {opt.isCursed && opt.buffText && opt.nerfText ? (
          <div className="space-y-2 text-xs leading-relaxed">
            <div className="bg-blue-950/60 border border-sky-400/50 px-2.5 py-2 text-sky-100">
              <span className="font-mono font-bold text-sky-300">+ Ventaja: </span>
              {opt.buffText}
            </div>
            <div className="bg-violet-950/65 border border-fuchsia-400/50 px-2.5 py-2 text-fuchsia-100">
              <span className="font-mono font-bold text-fuchsia-300">- Sacrificio: </span>
              {opt.nerfText}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{opt.summary}</p>
            {opt.reactionHint && (
              <div className="bg-[#0b101b] border border-blue-400/40 px-2.5 py-1.5 text-[11px] font-mono text-sky-200 leading-snug">
                {opt.reactionHint}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer CTA */}
      <div className="mt-4 pt-2.5 border-t border-slate-700/80 flex items-center justify-between text-xs font-mono font-bold uppercase">
        {cost > 0 ? (
          <span className={unaffordable ? 'text-fuchsia-400' : 'text-sky-300'}>
            {unaffordable ? `Faltan ${cost - gold} Oro` : `Pagar ${cost} Oro`}
          </span>
        ) : (
          <span className="text-sky-300">
            {opt.isCursed && !opt.relicId ? 'Sellar Pacto' : 'Equipar Reliquia'}
          </span>
        )}
        <span className="text-violet-300 transition-transform group-hover:translate-x-1">→</span>
      </div>
    </button>
  );
};
