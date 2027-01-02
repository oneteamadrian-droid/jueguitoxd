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
      className="flex flex-col flex-1 min-h-0 overflow-y-auto safe-overlay-scroll p-4 gap-4"
    >
      <div className="pb-3 border-b border-[#2f2d29] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h3 className="m-0 font-display font-semibold text-lg text-[#ece3cf]">
              {cls.name}, especialización
            </h3>
            <span className="text-[13px] text-[#a39e93] font-mono-tabular">
              Nivel {rpg.level}
            </span>
          </div>
          <p className="m-0 text-[13px] text-[#c7bfae] mt-1 leading-snug">
            <strong className="text-[#c9973e] font-semibold">[Q] {cls.activeSkill.name}:</strong>{' '}
            {cls.activeSkill.summary} ({rpg.classActiveSkillManaCost} de maná, recarga de{' '}
            <span className="font-mono-tabular">{rpg.classSkillCooldownSec.toFixed(1)} s</span>)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            data-testid="skill-points-counter"
            className={`y2k-cut-sm px-3 py-2 border text-[13px] font-semibold font-mono-tabular ${
              available > 0
                ? 'bg-[#1a1a1b] border-[#a47c43] text-[#c9973e]'
                : 'bg-[#131416] border-[#2f2d29] text-[#a39e93]'
            }`}
          >
            Puntos disponibles: {available}
          </div>

          <button
            type="button"
            data-testid="respec-skills-button"
            disabled={spentInClass <= 0}
            onClick={onResetSkills}
            title="Devuelve todos los puntos gastados en este oficio"
            className={`y2k-cut-sm min-h-[44px] px-3 border text-[13px] font-semibold transition-colors ${
              spentInClass > 0
                ? 'bg-[#1a1212] border-[#d9776c]/70 text-[#d9776c] hover:border-[#d9776c] hover:text-[#ece3cf] cursor-pointer'
                : 'bg-[#131416] border-[#2f2d29] text-[#a39e93]/55 cursor-not-allowed'
            }`}
          >
            Reiniciar ({spentInClass})
          </button>
        </div>
      </div>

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
                className={`w-full y2k-cut-sm min-h-[44px] p-3 border text-left transition-colors flex flex-col gap-1.5 ${
                  maxed
                    ? 'border-[#a47c43] bg-[#1a1a1b] text-[#ece3cf]'
                    : rank > 0
                      ? 'border-[#a47c43]/70 bg-[#1a1a1b] text-[#ece3cf]'
                      : canBuy
                        ? 'border-[#3a352c] bg-[#131416] hover:border-[#a47c43] text-[#ece3cf] cursor-pointer'
                        : 'border-[#2f2d29] bg-[#0e0f11] text-[#a39e93] opacity-80 cursor-not-allowed'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-1.5 min-w-0">
                    <span className="font-display font-semibold text-sm text-[#ece3cf] leading-snug">
                      {node.name}
                    </span>
                    {isKeystone && (
                      <span className="text-[13px] font-semibold text-[#c9973e]">
                        (Piedra angular)
                      </span>
                    )}
                    {isActiveMod && (
                      <span className="text-[13px] font-semibold text-[#a58a5c]">
                        (Mejora de [Q])
                      </span>
                    )}
                  </div>
                  <span
                    className={`font-mono-tabular text-[13px] font-semibold shrink-0 ${
                      maxed || canBuy ? 'text-[#c9973e]' : 'text-[#a39e93]'
                    }`}
                  >
                    {rank}/{node.maxRank}
                  </span>
                </div>

                <p className="m-0 text-[13px] text-[#c7bfae] leading-snug">
                  {node.description}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 mt-0.5 text-[13px]">
                  <span className="text-[#a39e93]">
                    {node.synergyTags.join(', ')}
                  </span>
                  {missingNames.length > 0 && (
                    <span className="text-[#d9776c]">
                      Requiere: {missingNames.join(', ')}
                    </span>
                  )}
                  {canBuy && (
                    <span className="font-semibold text-[#c9973e]">
                      Desbloquear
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
              className={`y2k-cut-sm bg-[#131416] border p-3.5 flex flex-col gap-3 ${
                isActiveBranch ? 'border-[#a47c43]' : 'border-[#2f2d29]'
              }`}
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#2f2d29]">
                <div>
                  <div className="font-display font-semibold text-base text-[#ece3cf]">
                    {branch.name}
                  </div>
                  <p className="m-0 text-[13px] text-[#a39e93] mt-0.5 leading-snug">
                    {branch.fantasy}
                  </p>
                </div>
                {isActiveBranch && (
                  <span className="text-[13px] font-semibold text-[#c9973e] shrink-0">
                    Activa
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <div className="text-[13px] font-semibold text-[#a58a5c]">
                  Nivel 1: Fundamentos
                </div>
                {tier1.map(renderNodeCard)}
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-[#2f2d29]">
                <div className="text-[13px] font-semibold text-[#c9973e]">
                  Nivel 2: Mejora de [Q]
                </div>
                {tier2.map(renderNodeCard)}
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-[#2f2d29]">
                <div className="text-[13px] font-semibold text-[#c9973e]">
                  Nivel 3: Piedra angular
                </div>
                {tier3.map(renderNodeCard)}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
