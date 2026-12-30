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
  return <canvas ref={ref} style={{ width: TOOL_BOX.width, height: TOOL_BOX.height }} className="block shrink-0 bg-[#1d1a17] border border-[#2c303a]" aria-hidden="true" />;
};

/** The five trades, in the locker and in the co-op lobby: what each one carries, does and leaves behind. */
export const ClassSelectorPanel: React.FC<ClassSelectorPanelProps> = ({ rpg, appearance = DEFAULT_CHARACTER_APPEARANCE, onSelectClass }) => {
  const selectedId = rpg?.selectedClassId ?? DEFAULT_RPG_CLASS_ID;
  const trade = CLASS_MAP[selectedId];
  const skillPts = rpg?.skillPointsAvailable ?? 1;

  return (
    <div data-testid="class-selector-panel" className="w-full y2k-frame p-2.5 text-left">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <h3 className="m-0 text-sm font-bold text-[#c9973e]">Oficio</h3>
        <span className="text-xs font-bold text-[#e5dfd2]">Nivel {rpg?.level ?? 1} · {skillPts} por aprender</span>
      </div>

      <div className="grid grid-cols-5 gap-1 mb-2">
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
              style={{ borderColor: active ? cls.accentColor : undefined }}
              className={`y2k-cut-sm min-h-[44px] p-1 border border-[#2c303a] text-center cursor-pointer ${active ? 'bg-[#211b10] text-[#e5dfd2]' : 'bg-[#0b0c10] text-[#9b968a] hover:text-[#e5dfd2]'}`}
            >
              <span className="block landscape-short-hide">
                <HeroTile appearance={appearance} classId={cls.id} view={TRADE_VIEW} width={112} height={96} />
              </span>
              <span className="block text-xs sm:text-sm font-bold leading-tight mt-0.5">{cls.name}</span>
            </button>
          );
        })}
      </div>

      <div className="bg-[#0c0d12] border border-[#2c303a] p-2.5 flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="text-base font-bold" style={{ color: trade.accentColor }}>{trade.name}</span>
          <span className="text-sm text-[#e5dfd2]">{trade.title}</span>
          <span className="text-xs text-[#b7b0a2]">
            Sale con {WEAPON_META_MAP[trade.startingWeapon].name} · {trade.primaryAttrs.map((a) => RPG_ATTRIBUTE_META[a].name).join(' y ')}
          </span>
        </div>
        <p className="m-0 text-sm italic text-[#b7b0a2]">{trade.master.name}: «{trade.master.line}»</p>
        <div className="flex gap-2.5 landscape-short-hide">
          <ToolPicture classId={selectedId} />
          <div className="min-w-0 flex flex-col gap-1.5 text-xs sm:text-sm leading-snug text-[#d2ccbf]">
            <p className="m-0">
              <b className="text-[#e5dfd2]">[Q] {trade.activeSkill.name}</b> ({trade.activeSkill.manaCost} MP, {trade.activeSkill.cooldownSec} s). {trade.activeSkill.summary}
            </p>
            <p className="m-0"><b className="text-[#e5dfd2]">{trade.passiveName}.</b> {trade.passiveSummary}</p>
          </div>
        </div>
        <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-3 gap-1.5 landscape-short-hide">
          {getBranchesForClass(selectedId).map((b) => (
            <li key={b.id} className="bg-[#13151d] border border-[#2f3440] p-1.5">
              <span className="block text-sm font-bold text-[#e5dfd2]">{b.name}</span>
              <span className="block text-xs text-[#b7b0a2] leading-snug">{b.fantasy}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
