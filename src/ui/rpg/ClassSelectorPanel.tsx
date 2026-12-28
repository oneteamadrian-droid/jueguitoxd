import React from 'react';
import type { HudRpgSnapshot } from '../../core/types';
import {
  CLASS_CATALOG,
  CLASS_MAP,
  DEFAULT_RPG_CLASS_ID,
  getBranchesForClass,
  type RpgClassId,
} from '../../data/classes';
import { RPG_ATTRIBUTE_META } from '../../data/rpgCore';
import { WEAPON_META_MAP } from '../../data/weapons';

interface ClassSelectorPanelProps {
  rpg?: HudRpgSnapshot;
  onSelectClass?: (classId: RpgClassId) => void;
}

/**
 * Compact Y2K-RPG 5-Class selector, in the Hub locker and the co-op lobby:
 * surfaces emblem, starting weapon, passive, [Q] active skill, and 3 specialization branches.
 */
export const ClassSelectorPanel: React.FC<ClassSelectorPanelProps> = ({
  rpg,
  onSelectClass,
}) => {
  const selectedId: RpgClassId = rpg?.selectedClassId ?? DEFAULT_RPG_CLASS_ID;
  const activeClass = CLASS_MAP[selectedId];
  const weaponMeta = WEAPON_META_MAP[activeClass.startingWeapon];
  const branches = getBranchesForClass(selectedId);
  const skillPts = rpg?.skillPointsAvailable ?? 1;

  return (
    <div
      data-testid="class-selector-panel"
      className="w-full y2k-frame y2k-frame-reticle p-2.5 text-left"
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="y2k-label text-[9px] font-bold text-[#c9973e] truncate">
          CLASE TÁCTICA // 5 ARQUETIPOS
        </span>
        <span className="font-mono text-[10px] font-bold text-[#fde047] shrink-0">
          NVL {rpg?.level ?? 1} · {skillPts} PT{skillPts === 1 ? '' : 'S'} HAB.
        </span>
      </div>

      {/* 5 compact class tabs */}
      <div className="grid grid-cols-5 gap-1 mb-1.5">
        {CLASS_CATALOG.map((cls) => {
          const active = cls.id === selectedId;
          return (
            <button
              key={cls.id}
              type="button"
              disabled={!onSelectClass}
              aria-pressed={active}
              data-testid={`select-class-${cls.id}`}
              onClick={() => onSelectClass?.(cls.id)}
              style={{ borderColor: active ? cls.accentColor : '#2c303a' }}
              className={`y2k-cut-sm min-h-[44px] px-1 py-1.5 border text-center flex flex-col items-center justify-center transition-colors cursor-pointer ${
                active
                  ? 'bg-[#171923] text-[#e5dfd2]'
                  : 'bg-[#0b0c10] text-[#8d887d] hover:text-[#dad5c7] hover:border-[#4a4e59]'
              }`}
            >
              <div className="text-sm leading-none" style={{ color: cls.accentColor }}>
                {cls.glyph}
              </div>
              <div className="font-display font-bold text-[10px] uppercase tracking-wide mt-1 truncate max-w-full">
                {cls.shortName}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected class summary card */}
      <div
        className="y2k-cut-sm bg-[#0c0d12] border px-2.5 py-1.5 flex flex-col gap-1.5"
        style={{ borderColor: `${activeClass.accentColor}88` }}
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-base leading-none" style={{ color: activeClass.accentColor }}>
              {activeClass.glyph}
            </span>
            <span className="font-display font-bold text-xs sm:text-sm uppercase tracking-wider text-[#e5dfd2]">
              {activeClass.name}
            </span>
            <span className="font-mono text-[9px] text-[#9b968a] hidden sm:inline landscape-short-hide">
              · {activeClass.title}
            </span>
          </div>
          <div className="flex items-center gap-1 font-mono text-[9px]">
            <span className="px-1.5 py-0.5 bg-[#151821] border border-[#3a3e48] text-[#e5dfd2] font-bold">
              ARMA: {weaponMeta.shortLabel}
            </span>
            {activeClass.primaryAttrs.map((a) => (
              <span
                key={a}
                className="px-1 py-0.5 bg-[#12141b] border font-bold"
                style={{
                  color: RPG_ATTRIBUTE_META[a].accentColor,
                  borderColor: `${RPG_ATTRIBUTE_META[a].accentColor}66`,
                }}
              >
                {RPG_ATTRIBUTE_META[a].shortCode}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[10px] leading-snug landscape-short-hide">
          <div className="bg-[#101219] border border-[#262a34] px-2 py-1">
            <span className="font-bold text-[#c9973e]">PASIVA · {activeClass.passiveName}: </span>
            <span className="text-[#c7c2b6]">{activeClass.passiveSummary}</span>
          </div>
          <div className="bg-[#101219] border border-[#262a34] px-2 py-1">
            <span className="font-bold" style={{ color: activeClass.accentColor }}>
              [Q] {activeClass.activeSkill.name} ({activeClass.activeSkill.manaCost} MP · {activeClass.activeSkill.cooldownSec}s):{' '}
            </span>
            <span className="text-[#c7c2b6]">{activeClass.activeSkill.summary}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[9px] text-[#9b968a] landscape-short-hide">
          <span className="uppercase font-bold text-[#8d887d]">RAMAS:</span>
          {branches.map((b) => (
            <span
              key={b.id}
              className="px-1.5 py-0.5 bg-[#13151d] border border-[#2f3440] text-[#dad5c7]"
            >
              <span style={{ color: b.accentColor }}>{b.glyph}</span> {b.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
