import React from 'react';
import type { HudRpgSnapshot } from '../../core/types';
import {
  RPG_ATTRIBUTE_IDS,
  RPG_ATTRIBUTE_META,
  type RpgAbilityModId,
  type RpgAttributeId,
} from '../../data/rpgCore';
import { ABILITY_MOD_CATALOG } from '../../data/rpgMasteries';

interface CharacterSheetTabProps {
  rpg: HudRpgSnapshot;
  onAllocateAttribute: (attr: RpgAttributeId) => void;
  onSelectAbilityMod: (modId: RpgAbilityModId) => void;
}

/**
 * Y2K Character Sheet Tab inside [TAB]:
 * - Persistent Level & XP bar + spendable Attribute Points (`+` buttons)
 * - 5 Attributes with live derived diminishing-return bonuses
 * - 3 Factions (-100..+100 reputation, rank badge, active tangible modifier)
 * - 6 Weapon Family Masteries, Emergent Specializations, and Pulso [C] Variant selector.
 */
export const CharacterSheetTab: React.FC<CharacterSheetTabProps> = ({
  rpg,
  onAllocateAttribute,
  onSelectAbilityMod,
}) => {
  const xpPct = Math.min(100, Math.round((rpg.xp / Math.max(1, rpg.xpToNext)) * 100));

  return (
    <div data-testid="character-sheet-tab" className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#2f2d29] overflow-y-auto safe-overlay-scroll flex-1 min-h-0">
      {/* Column 1: Level, XP, 5 Attributes and Active Bonuses */}
      <section className="p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[#c9973e]">
          <span>Nivel {rpg.level}</span>
          {rpg.unspentPoints > 0 && (
            <span className="px-2 py-0.5 border border-[#a47c43] bg-[#1a1a1b] text-[#c9973e] text-[13px] font-semibold font-mono-tabular">
              +{rpg.unspentPoints} {rpg.unspentPoints === 1 ? 'punto' : 'puntos'}
            </span>
          )}
        </div>

        <div className="pb-3 border-b border-[#2f2d29]">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-[#ece3cf] font-semibold">Experiencia</span>
            <span className="text-[#c9973e] font-mono-tabular">
              {rpg.xp} / {rpg.xpToNext}
            </span>
          </div>
          <div className="h-2 mt-1.5 bg-[#1a1a1b] border border-[#2f2d29] overflow-hidden">
            <div className="h-full bg-[#c9973e] transition-all" style={{ width: `${xpPct}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[13px] text-[#a39e93]">
            <span className="font-mono-tabular">Total: {rpg.totalXp.toLocaleString()}</span>
            <span>2 puntos por nivel</span>
          </div>
        </div>

        <div className="flex flex-col divide-y divide-[#2f2d29]">
          {RPG_ATTRIBUTE_IDS.map((attrId) => {
            const meta = RPG_ATTRIBUTE_META[attrId];
            const val = rpg.attributes[attrId] ?? 0;
            const canSpend = rpg.unspentPoints > 0;
            return (
              <div
                key={attrId}
                className="py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#ece3cf]">{meta.name}</div>
                  <div className="text-[13px] text-[#a39e93] leading-snug">{meta.summary}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-tabular font-semibold text-base text-[#ece3cf] min-w-[24px] text-right">
                    {val}
                  </span>
                  <button
                    type="button"
                    disabled={!canSpend}
                    data-testid={`alloc-attr-${attrId}`}
                    onClick={() => onAllocateAttribute(attrId)}
                    className={`min-w-[44px] min-h-[44px] flex items-center justify-center text-base font-semibold ${
                      canSpend ? 'y2k-btn-primary cursor-pointer' : 'y2k-btn-ghost opacity-40 cursor-not-allowed'
                    }`}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-2 border-t border-[#2f2d29]">
          <div className="text-sm font-semibold text-[#a58a5c] mb-2">
            Bonificaciones activas
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
            <div className="flex justify-between gap-2"><span className="text-[#a39e93]">Daño / Espada</span><span className="font-mono-tabular text-[#ece3cf]">+{rpg.bonuses.baseDamagePct}% / +{rpg.bonuses.meleeDamagePct}%</span></div>
            <div className="flex justify-between gap-2"><span className="text-[#a39e93]">Cadencia / Veloc.</span><span className="font-mono-tabular text-[#ece3cf]">+{rpg.bonuses.fireRatePct}% / +{rpg.bonuses.moveSpeedPct}%</span></div>
            <div className="flex justify-between gap-2"><span className="text-[#a39e93]">Crítico</span><span className="font-mono-tabular text-[#c9973e]">+{rpg.bonuses.critChancePct}%</span></div>
            <div className="flex justify-between gap-2"><span className="text-[#a39e93]">Maná / Elemental</span><span className="font-mono-tabular text-[#ece3cf]">+{rpg.bonuses.maxManaBonus} / +{rpg.bonuses.elementalPotencyPct}%</span></div>
            <div className="flex justify-between gap-2"><span className="text-[#a39e93]">Vida máxima</span><span className="font-mono-tabular text-[#c9973e]">+{rpg.bonuses.maxHpBonus}</span></div>
            <div className="flex justify-between gap-2"><span className="text-[#a39e93]">Oro / Secretos</span><span className="font-mono-tabular text-[#c9973e]">+{rpg.bonuses.goldBonusPct}% / +{rpg.bonuses.secretChancePct}%</span></div>
          </div>
        </div>
      </section>

      {/* Column 2: 3 Factions & Emergent Specializations */}
      <section className="p-4 flex flex-col gap-3">
        <div className="text-sm font-semibold text-[#c9973e]">
          Reputación de facciones
        </div>
        <div className="flex flex-col divide-y divide-[#2f2d29]">
          {rpg.factions.map((fac) => {
            const pct = Math.max(0, Math.min(100, Math.round(((fac.reputation + 100) / 200) * 100)));
            const repColor = fac.reputation > 0 ? '#c9973e' : fac.reputation < 0 ? '#d9776c' : '#a39e93';
            return (
              <div key={fac.id} className="py-2.5 first:pt-0 flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-[#ece3cf]">{fac.name}</span>
                  <span className="text-[13px] font-mono-tabular" style={{ color: repColor }}>
                    {fac.rankLabel} ({fac.reputation > 0 ? `+${fac.reputation}` : fac.reputation})
                  </span>
                </div>
                <div className="relative h-1.5 bg-[#1a1a1b] overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#3a352c]" />
                  <div className="h-full transition-all" style={{ width: `${pct}%`, backgroundColor: repColor }} />
                </div>
                <div className="text-[13px] text-[#c7bfae] leading-snug">{fac.bonusLabel}</div>
              </div>
            );
          })}
        </div>

        <div className="text-sm font-semibold text-[#c9973e] pt-2 border-t border-[#2f2d29]">
          Especializaciones activas ({rpg.activeSpecializations.length})
        </div>
        {rpg.activeSpecializations.length === 0 ? (
          <div className="text-[13px] text-[#a39e93] leading-relaxed">
            Sube atributos y combina reliquias y armas para activar estilos propios.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {rpg.activeSpecializations.map((spec) => (
              <div
                key={spec.id}
                className="y2k-cut-sm bg-[#131416] border border-[#3a352c] px-3 py-2"
              >
                <div className="text-sm font-semibold text-[#c9973e]">{spec.name}</div>
                <div className="text-[13px] text-[#c7bfae] mt-0.5 leading-snug">{spec.mechanicSummary}</div>
                <div className="text-[13px] text-[#d9776c] mt-0.5 leading-snug">Contrapartida: {spec.tradeoffSummary}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Column 3: Weapon Masteries & Pulse [C] Modifiers */}
      <section className="p-4 flex flex-col gap-3">
        <div className="text-sm font-semibold text-[#c9973e]">
          Maestrías de arma
        </div>
        <div className="flex flex-col divide-y divide-[#2f2d29]">
          {rpg.masteries.map((m) => {
            const pct = m.nextXp ? Math.min(100, Math.round((m.xp / m.nextXp) * 100)) : 100;
            return (
              <div key={m.family} className="py-2 first:pt-0">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-[#ece3cf]">{m.name}</span>
                  <span className="text-[13px] font-mono-tabular text-[#c9973e]">Rango {m.rank}/5</span>
                </div>
                <div className="h-1 my-1.5 bg-[#1a1a1b] overflow-hidden">
                  <div className="h-full bg-[#c9973e]" style={{ width: `${pct}%` }} />
                </div>
                <div className="text-[13px] text-[#a39e93] leading-snug">{m.activePerk}</div>
              </div>
            );
          })}
        </div>

        <div className="text-sm font-semibold text-[#c9973e] pt-2 border-t border-[#2f2d29]">
          Modificador de pulso [C]
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {ABILITY_MOD_CATALOG.map((mod) => {
            const unlocked = rpg.unlockedAbilityMods.includes(mod.id);
            const selected = rpg.selectedAbilityMod === mod.id;
            const reqText = mod.unlockAttr
              ? `Requiere ${RPG_ATTRIBUTE_META[mod.unlockAttr.attr].name} ${mod.unlockAttr.min}`
              : 'Base';
            return (
              <button
                key={mod.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectAbilityMod(mod.id)}
                className={`y2k-cut-sm min-h-[44px] text-left px-3 py-2 border transition-colors ${
                  selected
                    ? 'bg-[#1a1a1b] border-[#a47c43] text-[#ece3cf]'
                    : unlocked
                      ? 'bg-[#131416] border-[#2f2d29] hover:border-[#a58a5c] text-[#c7bfae] cursor-pointer'
                      : 'bg-[#0e0f11] border-[#2f2d29] text-[#a39e93]/55 cursor-not-allowed'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className={`font-semibold ${selected ? 'text-[#c9973e]' : unlocked ? 'text-[#ece3cf]' : 'text-[#a39e93]/60'}`}>
                    {mod.name}
                  </span>
                  <span className={`text-[13px] ${selected ? 'text-[#c9973e]' : 'text-[#a39e93]'}`}>
                    {selected ? 'Activo' : unlocked ? 'Equipar' : reqText}
                  </span>
                </div>
                <div className="text-[13px] text-[#a39e93] mt-0.5 leading-snug">{mod.summary}</div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
