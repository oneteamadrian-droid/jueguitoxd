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
    <div data-testid="character-sheet-tab" className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[#2c303a] overflow-y-auto safe-overlay-scroll flex-1 min-h-0">
      {/* Columna 1: Nivel, XP, 5 Atributos (+ botones) y Bonos Activos */}
      <section className="p-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9973e]">
          <span>01 // NIVEL {rpg.level} · EXPEDICIONARIO</span>
          {rpg.unspentPoints > 0 && (
            <span className="px-1.5 py-0.5 bg-[#c9973e] text-[#060609] font-extrabold animate-pulse">
              +{rpg.unspentPoints} PTS
            </span>
          )}
        </div>

        {/* Barra de XP */}
        <div className="y2k-cut-sm bg-[#0f1117] border border-[#323642] p-2.5">
          <div className="flex items-center justify-between font-mono text-[11px] font-bold">
            <span className="text-[#e5dfd2]">NIVEL {rpg.level}</span>
            <span className="text-[#c9973e] tabular-nums">
              {rpg.xp} / {rpg.xpToNext} XP
            </span>
          </div>
          <div className="h-2 mt-1.5 bg-[#1b1e28] border border-[#2f3340] overflow-hidden">
            <div className="h-full bg-[#c9973e] transition-all" style={{ width: `${xpPct}%` }} />
          </div>
          <div className="mt-1 flex justify-between font-mono text-[9px] text-[#8d887d]">
            <span>XP TOTAL: {rpg.totalXp.toLocaleString()}</span>
            <span>+2 PTS DE ATRIBUTO / NIVEL</span>
          </div>
        </div>

        {/* 5 Atributos con botones + */}
        <div className="flex flex-col gap-1.5">
          {RPG_ATTRIBUTE_IDS.map((attrId) => {
            const meta = RPG_ATTRIBUTE_META[attrId];
            const val = rpg.attributes[attrId] ?? 0;
            const canSpend = rpg.unspentPoints > 0;
            return (
              <div
                key={attrId}
                className="y2k-cut-sm bg-[#101218] border border-[#2e323d] px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold">
                    <span style={{ color: meta.accentColor }}>{meta.glyph}</span>
                    <span className="text-[#e5dfd2] uppercase">{meta.name}</span>
                    <span className="text-[10px] text-[#8d887d]">[{meta.shortCode}]</span>
                  </div>
                  <div className="font-mono text-[10px] text-[#9b968a] truncate">{meta.summary}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-extrabold text-sm tabular-nums text-[#e5dfd2] w-6 text-right">
                    {val}
                  </span>
                  <button
                    type="button"
                    disabled={!canSpend}
                    data-testid={`alloc-attr-${attrId}`}
                    onClick={() => onAllocateAttribute(attrId)}
                    className={`w-7 h-7 flex items-center justify-center border font-mono text-sm font-extrabold transition-colors ${
                      canSpend
                        ? 'bg-[#211b10] border-[#c9973e] text-[#fde047] hover:bg-[#c9973e] hover:text-[#060609] cursor-pointer'
                        : 'bg-[#12141a] border-[#2c303a] text-[#4e525d] cursor-not-allowed'
                    }`}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tabla compacta de bonos activos (curva con rendimientos decrecientes) */}
        <div className="y2k-cut-sm bg-[#0d0f15] border border-[#2c303a] p-2.5">
          <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#8d887d] mb-1.5">
            BONOS ACTIVOS (SOFT-CAP ANTI-SNOWBALL)
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px]">
            <div className="flex justify-between"><span className="text-[#9b968a]">Daño / Melee</span><span className="text-[#e5dfd2]">+{rpg.bonuses.baseDamagePct}% / +{rpg.bonuses.meleeDamagePct}%</span></div>
            <div className="flex justify-between"><span className="text-[#9b968a]">Cad. / Vel.</span><span className="text-[#38bdf8]">+{rpg.bonuses.fireRatePct}% / +{rpg.bonuses.moveSpeedPct}%</span></div>
            <div className="flex justify-between"><span className="text-[#9b968a]">Crítico</span><span className="text-[#fde047]">+{rpg.bonuses.critChancePct}%</span></div>
            <div className="flex justify-between"><span className="text-[#9b968a]">Maná / Elem.</span><span className="text-[#c084fc]">+{rpg.bonuses.maxManaBonus} / +{rpg.bonuses.elementalPotencyPct}%</span></div>
            <div className="flex justify-between"><span className="text-[#9b968a]">Vida Máx.</span><span className="text-[#34d399]">+{rpg.bonuses.maxHpBonus} HP</span></div>
            <div className="flex justify-between"><span className="text-[#9b968a]">Oro / Secretos</span><span className="text-[#c9973e]">+{rpg.bonuses.goldBonusPct}% / +{rpg.bonuses.secretChancePct}%</span></div>
          </div>
        </div>
      </section>

      {/* Columna 2: 3 Facciones & Especializaciones Emergentes */}
      <section className="p-3.5 flex flex-col gap-3">
        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9973e]">
          02 // REPUTACIÓN DE FACCIONES (-100 A +100)
        </div>
        <div className="flex flex-col gap-2">
          {rpg.factions.map((fac) => {
            const pct = Math.max(0, Math.min(100, Math.round(((fac.reputation + 100) / 200) * 100)));
            return (
              <div key={fac.id} className="y2k-cut-sm bg-[#101218] border border-[#2f3340] p-2.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 font-mono text-xs font-bold">
                  <span className="text-[#e5dfd2] truncate">
                    <span className="mr-1.5" style={{ color: fac.accentColor }}>{fac.glyph}</span>
                    {fac.name}
                  </span>
                  <span
                    className="px-1.5 py-0.5 text-[9px] uppercase border shrink-0"
                    style={{ color: fac.rankColor, borderColor: fac.rankColor }}
                  >
                    {fac.rankLabel} ({fac.reputation > 0 ? `+${fac.reputation}` : fac.reputation})
                  </span>
                </div>
                <div className="relative h-1.5 bg-[#1b1e28] overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#5a5f6b]" />
                  <div className="h-full transition-all" style={{ width: `${pct}%`, backgroundColor: fac.accentColor }} />
                </div>
                <div className="font-mono text-[10px] text-[#a39e93]">{fac.bonusLabel}</div>
              </div>
            );
          })}
        </div>

        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9973e] mt-1">
          ESPECIALIZACIONES EMERGENTES ({rpg.activeSpecializations.length})
        </div>
        {rpg.activeSpecializations.length === 0 ? (
          <div className="y2k-cut-sm border border-dashed border-[#343843] bg-[#0e1015] p-2.5 font-mono text-[11px] text-[#8d887d]">
            Sube atributos y combina reliquias/armas para activar estilos emergentes (Berserker, Arconte, Depredador, etc.).
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {rpg.activeSpecializations.map((spec) => (
              <div
                key={spec.id}
                className="y2k-cut-sm bg-[#11131b] border px-2.5 py-2"
                style={{ borderColor: spec.accentColor }}
              >
                <div className="font-mono text-[11px] font-bold uppercase" style={{ color: spec.accentColor }}>
                  {spec.glyph} {spec.name}
                </div>
                <div className="font-mono text-[10px] text-[#d6d1c4] mt-0.5">{spec.mechanicSummary}</div>
                <div className="font-mono text-[9px] text-[#fb7185] mt-0.5">Compromiso: {spec.tradeoffSummary}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Columna 3: Maestrías de Armas (6 Familias) & Modificadores de Pulso [C] */}
      <section className="p-3.5 flex flex-col gap-3">
        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9973e]">
          03 // MAESTRÍAS DE ARMA (RANGO 0–5)
        </div>
        <div className="flex flex-col gap-1.5">
          {rpg.masteries.map((m) => {
            const pct = m.nextXp ? Math.min(100, Math.round((m.xp / m.nextXp) * 100)) : 100;
            return (
              <div key={m.family} className="y2k-cut-sm bg-[#101218] border border-[#2c303a] px-2.5 py-1.5">
                <div className="flex items-center justify-between font-mono text-[11px] font-bold">
                  <span className="text-[#e5dfd2]">
                    <span className="mr-1.5" style={{ color: m.accentColor }}>{m.glyph}</span>
                    {m.name}
                  </span>
                  <span style={{ color: m.accentColor }}>R{m.rank}/5</span>
                </div>
                <div className="h-1 my-1 bg-[#1b1e28] overflow-hidden">
                  <div className="h-full" style={{ width: `${pct}%`, backgroundColor: m.accentColor }} />
                </div>
                <div className="font-mono text-[9px] text-[#9b968a] truncate">{m.activePerk}</div>
              </div>
            );
          })}
        </div>

        <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#c9973e] mt-1">
          MODIFICADOR DE PULSO [C]
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {ABILITY_MOD_CATALOG.map((mod) => {
            const unlocked = rpg.unlockedAbilityMods.includes(mod.id);
            const selected = rpg.selectedAbilityMod === mod.id;
            const reqText = mod.unlockAttr
              ? `Req. ${RPG_ATTRIBUTE_META[mod.unlockAttr.attr].shortCode} ≥ ${mod.unlockAttr.min}`
              : 'Base';
            return (
              <button
                key={mod.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectAbilityMod(mod.id)}
                className={`y2k-cut-sm text-left px-2.5 py-1.5 border font-mono transition-colors ${
                  selected
                    ? 'bg-[#1c1a12] border-[#fde047] text-[#e5dfd2]'
                    : unlocked
                      ? 'bg-[#101218] border-[#3a3e47] hover:border-[#e5dfd2] text-[#d6d1c4] cursor-pointer'
                      : 'bg-[#0b0c10] border-[#242730] text-[#5e626e] cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span style={{ color: unlocked ? mod.accentColor : '#5e626e' }}>
                    {mod.glyph} {mod.name}
                  </span>
                  <span className="text-[9px]">{selected ? 'ACTIVO' : unlocked ? 'EQUIPAR' : reqText}</span>
                </div>
                <div className="text-[9px] text-[#9b968a] mt-0.5 leading-snug">{mod.summary}</div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
