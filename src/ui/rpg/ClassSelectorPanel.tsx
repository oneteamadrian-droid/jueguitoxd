import React, { useEffect, useRef } from 'react';
import { DEFAULT_CHARACTER_APPEARANCE } from '../../core/character';
import type { CharacterAppearance, HudRpgSnapshot } from '../../core/types';
import { CLASS_CATALOG, CLASS_MAP, DEFAULT_RPG_CLASS_ID, getBranchesForClass, type RpgClassId } from '../../data/classes';
import { RPG_ATTRIBUTE_META } from '../../data/rpgCore';
import { WEAPON_META_MAP } from '../../data/weapons';
import { drawTradeTool } from '../../renderer/layers/tradeToolsLayer';
import { BACK, HeroTile } from '../wardrobe/HeroPicture';

const TRADE_VIEW = { y: -10, span: 54, facing: BACK } as const;
const TOOL_BOX = { width: 124, height: 96, scale: 1.9 } as const;

interface ClassSelectorPanelProps {
  rpg?: HudRpgSnapshot;
  appearance?: CharacterAppearance;
  onSelectClass?: (classId: RpgClassId) => void;
}

/** What the trade leaves on the floor, as it will be seen in the room. */
const ToolPicture: React.FC<{ classId: RpgClassId }> = ({ classId }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = TOOL_BOX.width * dpr;
    canvas.height = TOOL_BOX.height * dpr;
    ctx.setTransform(TOOL_BOX.scale * dpr, 0, 0, TOOL_BOX.scale * dpr, canvas.width / 2, canvas.height * 0.68);
    drawTradeTool(ctx, classId);
  }, [classId]);
  return <canvas ref={ref} style={{ width: TOOL_BOX.width, height: TOOL_BOX.height }} className="block shrink-0 bg-[#131416] border border-[#2f2d29]" aria-hidden="true" />;
};

/** The five trades, in the locker and in the co-op lobby: what each one carries, does and leaves behind. */
export const ClassSelectorPanel: React.FC<ClassSelectorPanelProps> = ({ rpg, appearance = DEFAULT_CHARACTER_APPEARANCE, onSelectClass }) => {
  const selectedId = rpg?.selectedClassId ?? DEFAULT_RPG_CLASS_ID;
  const trade = CLASS_MAP[selectedId];
  const skillPts = rpg?.skillPointsAvailable ?? 1;

  return (
    <div data-testid="class-selector-panel" className="w-full y2k-frame p-3 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h3 className="m-0 text-sm font-semibold text-[#c9973e]">Oficio</h3>
        <span className="text-[13px] font-semibold text-[#ece3cf] font-mono-tabular">
          Nivel {rpg?.level ?? 1}, {skillPts} por aprender
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1.5 mb-2.5">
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
              className={`y2k-cut-sm min-h-[44px] p-1 border text-center cursor-pointer transition-colors ${
                active
                  ? 'border-[#a47c43] bg-[#1a1a1b] text-[#ece3cf]'
                  : 'border-[#2f2d29] bg-[#0e0f11] text-[#a39e93] hover:text-[#ece3cf]'
              }`}
            >
              <span className="block landscape-short-hide">
                <HeroTile appearance={appearance} classId={cls.id} view={TRADE_VIEW} width={112} height={96} />
              </span>
              <span className="block text-[13px] font-semibold leading-tight mt-0.5">{cls.name}</span>
            </button>
          );
        })}
      </div>

      <div className="pt-2.5 border-t border-[#2f2d29] flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="text-base font-semibold text-[#c9973e]">{trade.name}</span>
          <span className="text-sm text-[#ece3cf]">{trade.title}</span>
          <span className="text-[13px] text-[#c7bfae]">
            Sale con {WEAPON_META_MAP[trade.startingWeapon].name}, {trade.primaryAttrs.map((a) => RPG_ATTRIBUTE_META[a].name).join(' y ')}
          </span>
        </div>
        <p className="m-0 text-sm italic text-[#c7bfae]">{trade.master.name}: «{trade.master.line}»</p>
        <div className="flex gap-2.5 landscape-short-hide">
          <ToolPicture classId={selectedId} />
          <div className="min-w-0 flex flex-col gap-1.5 text-[13px] sm:text-sm leading-snug text-[#c7bfae]">
            <p className="m-0">
              <strong className="font-semibold text-[#ece3cf]">[Q] {trade.activeSkill.name}</strong> ({trade.activeSkill.manaCost} de maná, {trade.activeSkill.cooldownSec} s). {trade.activeSkill.summary}
            </p>
            <p className="m-0"><strong className="font-semibold text-[#ece3cf]">{trade.passiveName}.</strong> {trade.passiveSummary}</p>
          </div>
        </div>
        <ul className="m-0 pt-2 border-t border-[#2f2d29] p-0 list-none grid grid-cols-1 sm:grid-cols-3 gap-2 landscape-short-hide">
          {getBranchesForClass(selectedId).map((b) => (
            <li key={b.id} className="bg-[#131416] p-2">
              <span className="block text-sm font-semibold text-[#ece3cf]">{b.name}</span>
              <span className="block text-[13px] text-[#a39e93] leading-snug">{b.fantasy}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
