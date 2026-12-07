import React from 'react';
import type { HudRpgSnapshot } from '../../core/types';
import {
  CLASS_MAP,
  getBranchesForClass,
  getSkillsForBranch,
  SKILL_NODE_MAP,
  type SkillNodeDef,
} from '../../data/skills';

interface SkillTreeTabProps {
  rpg: HudRpgSnapshot;
  onAllocateSkill: (nodeId: string) => void;
  onResetSkills: () => void;
}

/**
 * Interactive [TAB] Skill Tree Tab:
 * Displays the active class's 3 specialization branches as connected columns:
 * Tier 1 (2 base passives) -> Tier 2 (active_mod modifying [Q]) -> Tier 3 (Keystone).
 */
export const SkillTreeTab: React.FC<SkillTreeTabProps> = ({
  rpg,
  onAllocateSkill,
  onResetSkills,
}) => {
  const cls = CLASS_MAP[rpg.selectedClassId];
  const branches = getBranchesForClass(rpg.selectedClassId);
  const unlocked = rpg.unlockedSkills;
  const available = rpg.skillPointsAvailable;

  let spentInClass = 0;
  for (const [nodeId, rank] of Object.entries(unlocked)) {
    const def = SKILL_NODE_MAP[nodeId];
    if (def && def.classId === rpg.selectedClassId) spentInClass += rank;
  }

  const canUnlockNode = (node: SkillNodeDef): { canBuy: boolean; missingNames: string[] } => {
    const curRank = unlocked[node.id] ?? 0;
    const missingNames: string[] = [];
    for (const reqId of node.requires) {
      if ((unlocked[reqId] ?? 0) < 1) {
        missingNames.push(SKILL_NODE_MAP[reqId]?.name ?? reqId);
      }
    }
    const canBuy = available > 0 && curRank < node.maxRank && missingNames.length === 0;
    return { canBuy, missingNames };
  };

  return (
    <div
      data-testid="skill-tree-tab"
      className="flex flex-col flex-1 min-h-0 overflow-y-auto safe-overlay-scroll p-3.5 gap-3"
    >
      {/* Class Header + Skill Points Counter + Respec */}
      <div
        className="y2k-cut-sm bg-[#101218] border p-3 flex flex-wrap items-center justify-between gap-3"
        style={{ borderColor: `${cls.accentColor}99` }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg leading-none" style={{ color: cls.accentColor }}>
              {cls.glyph}
            </span>
            <h3 className="font-display font-bold text-sm sm:text-base uppercase tracking-wider text-[#e5dfd2]">
              {cls.name} — ÁRBOL DE ESPECIALIZACIÓN
            </h3>
            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-[#161923] border border-[#3a3e48] text-[#dad5c7]">
              NVL {rpg.level}
            </span>
          </div>
          <p className="font-mono text-[10px] text-[#b5b0a4] mt-1 leading-snug">
            <strong style={{ color: cls.accentColor }}>[Q] {cls.activeSkill.name}:</strong>{' '}
            {cls.activeSkill.summary} ({rpg.classActiveSkillManaCost} MP · CD {rpg.classSkillCooldownSec.toFixed(1)}s)
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            data-testid="skill-points-counter"
            className={`y2k-cut-sm px-2.5 py-1.5 border font-mono text-xs font-extrabold uppercase ${
              available > 0
                ? 'bg-[#211b10] border-[#fde047] text-[#fde047] animate-pulse'
                : 'bg-[#0c0d12] border-[#343843] text-[#8d887d]'
            }`}
          >
            PTS HABILIDAD: {available}
          </div>

          <button
            type="button"
            data-testid="respec-skills-button"
            disabled={spentInClass <= 0}
            onClick={onResetSkills}
            title="Devuelve el 100% de los puntos gastados en esta clase"
            className={`y2k-cut-sm px-2.5 py-1.5 border font-mono text-[10px] font-bold uppercase tracking-wider transition-colors ${
              spentInClass > 0
                ? 'bg-[#1a1114] border-[#d92638] text-[#fda4af] hover:bg-[#2a151b] cursor-pointer'
                : 'bg-[#0c0d12] border-[#2c303a] text-[#5c5a54] cursor-not-allowed'
            }`}
          >
            REINICIAR ÁRBOL ({spentInClass})
          </button>
        </div>
      </div>

      {/* 3 Connected Specialization Branch Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {branches.map((branch) => {
          const nodes = getSkillsForBranch(branch.id);
          const tier1 = nodes.filter((n) => n.tier === 1);
          const tier2 = nodes.filter((n) => n.tier === 2);
          const tier3 = nodes.filter((n) => n.tier === 3);
          const isActiveBranch = rpg.activeSpecBranchId === branch.id;

          const renderNodeCard = (node: SkillNodeDef) => {
            const rank = unlocked[node.id] ?? 0;
            const maxed = rank >= node.maxRank;
            const { canBuy, missingNames } = canUnlockNode(node);
            const isKeystone = node.kind === 'keystone';
            const isActiveMod = node.kind === 'active_mod';

            return (
              <button
                key={node.id}
                type="button"
                data-testid={`skill-node-${node.id}`}
                disabled={!canBuy}
                onClick={() => onAllocateSkill(node.id)}
                style={{
                  borderColor: maxed
                    ? branch.accentColor
                    : rank > 0
                      ? `${branch.accentColor}aa`
                      : canBuy
                        ? '#c9973e'
                        : '#2b2f3a',
                }}
                className={`w-full y2k-cut-sm p-2.5 border text-left transition-colors flex flex-col gap-1 ${
                  maxed
                    ? 'bg-[#181a24] text-[#e5dfd2]'
                    : canBuy
                      ? 'bg-[#13151d] hover:bg-[#1c1f2b] text-[#e5dfd2] cursor-pointer'
                      : 'bg-[#0b0c10] text-[#8d887d] opacity-85 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isKeystone && (
                      <span className="px-1 py-0.5 bg-[#fde047] text-[#060609] font-mono text-[8px] font-extrabold">
                        KEYSTONE
                      </span>
                    )}
                    {isActiveMod && (
                      <span
                        className="px-1 py-0.5 text-[#060609] font-mono text-[8px] font-extrabold"
                        style={{ backgroundColor: branch.accentColor }}
                      >
                        MOD [Q]
                      </span>
                    )}
                    <span className="font-display font-bold text-xs uppercase tracking-wide truncate">
                      {node.name}
                    </span>
                  </div>
                  <span
                    className="font-mono-tabular text-[10px] font-extrabold shrink-0"
                    style={{ color: maxed ? branch.accentColor : canBuy ? '#fde047' : '#7a766d' }}
                  >
                    {rank}/{node.maxRank}
                  </span>
                </div>

                <p className="font-mono text-[10px] text-[#c7c2b6] leading-snug">
                  {node.description}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-1 mt-0.5">
                  <div className="flex flex-wrap gap-1">
                    {node.synergyTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-1 py-px bg-[#0a0b0f] border border-[#2f3440] font-mono text-[8px] uppercase text-[#a39e93]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  {missingNames.length > 0 && (
                    <span className="font-mono text-[8px] text-[#f87171]">
                      REQ: {missingNames.join(' + ')}
                    </span>
                  )}
                  {canBuy && (
                    <span className="font-mono text-[9px] font-bold text-[#fde047]">
                      + DESBLOQUEAR
                    </span>
                  )}
                </div>
              </button>
            );
          };

          return (
            <section
              key={branch.id}
              data-testid={`skill-branch-${branch.id}`}
              className="y2k-cut-sm bg-[#0d0f15] border p-3 flex flex-col gap-2"
              style={{ borderColor: isActiveBranch ? branch.accentColor : '#2c303a' }}
            >
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#252933]">
                <div>
                  <div className="font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5">
                    <span style={{ color: branch.accentColor }}>{branch.glyph}</span>
                    <span className="text-[#e5dfd2]">{branch.name}</span>
                  </div>
                  <p className="font-mono text-[9px] text-[#9b968a] mt-0.5 leading-snug">
                    {branch.fantasy}
                  </p>
                </div>
                {isActiveBranch && (
                  <span
                    className="px-1.5 py-0.5 font-mono text-[8px] font-extrabold uppercase text-[#060609] shrink-0"
                    style={{ backgroundColor: branch.accentColor }}
                  >
                    ACTIVA
                  </span>
                )}
              </div>

              {/* Tier 1: 2 base passives */}
              <div className="text-[8px] font-mono font-bold uppercase tracking-widest text-[#7a766d]">
                NIVEL 1 // FUNDAMENTOS
              </div>
              <div className="flex flex-col gap-2">{tier1.map(renderNodeCard)}</div>

              {/* Connector arrow */}
              <div className="flex items-center justify-center py-0.5">
                <span className="h-3 w-px bg-[#4a4e59]" />
                <span className="mx-1.5 font-mono text-[9px] text-[#8d887d]">▼</span>
                <span className="h-3 w-px bg-[#4a4e59]" />
              </div>

              {/* Tier 2: active_mod altering [Q] */}
              <div className="text-[8px] font-mono font-bold uppercase tracking-widest" style={{ color: branch.accentColor }}>
                NIVEL 2 // MODIFICADOR [Q]
              </div>
              <div className="flex flex-col gap-2">{tier2.map(renderNodeCard)}</div>

              {/* Connector arrow */}
              <div className="flex items-center justify-center py-0.5">
                <span className="h-3 w-px bg-[#c9973e]" />
                <span className="mx-1.5 font-mono text-[9px] text-[#fde047]">▼</span>
                <span className="h-3 w-px bg-[#c9973e]" />
              </div>

              {/* Tier 3: Keystone */}
              <div className="text-[8px] font-mono font-bold uppercase tracking-widest text-[#fde047]">
                NIVEL 3 // PIEDRA ANGULAR
              </div>
              <div className="flex flex-col gap-2">{tier3.map(renderNodeCard)}</div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
