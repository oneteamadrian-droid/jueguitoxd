/**
 * 5-Faction Standing, Active Tactical Contracts (max 2), Board Rotation,
 * and Milestone-Evolving Persistent Hub NPCs panel.
 */
import React, { useMemo, useState } from 'react';
import {
  getHubFactionTierLabel,
  HUB_FACTIONS,
  resolveHubFactionTier,
  TACTICAL_CONTRACT_MAP,
} from '../../data/factionContracts';
import {
  getAvailableContractOffers,
  getMaxContractRerollsPerRotation,
  getUnlockedHubNpcs,
  MAX_ACTIVE_CONTRACTS,
  resolveHubNpcDialogue,
} from '../../core/rpg/campaignAndContracts';
import type { HudSnapshot } from '../../core/types';
import type { RpgProfileV4 } from '../../data/rpgCore';

interface FactionContractsPanelProps {
  hud: HudSnapshot;
  onAcceptContract: (contractId: string) => void;
  onAbandonContract: (contractId: string) => void;
  onClaimContract: (contractId: string) => void;
  onRerollContracts: () => void;
}

export const FactionContractsPanel: React.FC<FactionContractsPanelProps> = ({
  hud,
  onAcceptContract,
  onAbandonContract,
  onClaimContract,
  onRerollContracts,
}) => {
  const [tab, setTab] = useState<'contracts' | 'factions' | 'npcs'>('contracts');

  const pseudoProfile = useMemo(() => {
    const facs = { iron_forge: 0, sigil_conclave: 0, abyss_scavengers: 0 };
    for (const f of hud.rpg?.factions ?? []) {
      facs[f.id] = f.reputation;
    }
    return {
      version: 4,
      factions: facs,
      campaignState: hud.rpg?.campaignState,
      activeContracts: hud.rpg?.activeContracts ?? [],
      factionRanks: hud.rpg?.factionRanks ?? {},
      hubUnlocks: hud.rpg?.hubUnlocks ?? [],
      campaignDecisions: hud.rpg?.campaignDecisions ?? {},
      unlockedForgeRecipes: hud.rpg?.unlockedForgeRecipes ?? [],
    } as unknown as RpgProfileV4;
  }, [hud.rpg]);

  const activeContracts = hud.rpg?.activeContracts ?? [];
  const offers = useMemo(() => getAvailableContractOffers(pseudoProfile, hud.seed), [pseudoProfile, hud.seed]);
  const maxRerolls = getMaxContractRerollsPerRotation(pseudoProfile);
  const rerollsLeft = Math.max(0, maxRerolls - (hud.rpg?.campaignState?.contractRerollsUsed ?? 0));
  const unlockedNpcs = useMemo(() => getUnlockedHubNpcs(pseudoProfile), [pseudoProfile]);

  return (
    <div className="flex flex-col gap-3 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2c303a] pb-2">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['contracts', `📜 Contratos (${activeContracts.length}/${MAX_ACTIVE_CONTRACTS})`],
            ['factions', `⚔ Facciones (${HUB_FACTIONS.length})`],
            ['npcs', `◈ Ciudadanos (${unlockedNpcs.length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`y2k-cut-sm min-h-[44px] px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                tab === id
                  ? 'bg-[#211a0e] border-[#c9973e] text-[#e5dfd2]'
                  : 'bg-[#0b0c10] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'contracts' && (
          <button
            type="button"
            disabled={rerollsLeft <= 0}
            onClick={onRerollContracts}
            className={`y2k-cut-sm min-h-[44px] px-3 py-1.5 font-mono text-xs font-bold uppercase border ${
              rerollsLeft > 0
                ? 'border-[#38bdf8]/80 bg-[#0d1822] text-[#38bdf8] hover:bg-[#142535] cursor-pointer'
                : 'border-[#2c303a] bg-[#0a0b0e] text-[#5e5c56] cursor-not-allowed'
            }`}
          >
            ↻ Rotar Tablón ({rerollsLeft}/{maxRerolls})
          </button>
        )}
      </div>

      {tab === 'contracts' && (
        <div className="flex flex-col gap-3">
          {/* Active Contracts */}
          <div>
            <div className="font-mono text-[10px] font-bold text-[#c9973e] uppercase mb-1.5">
              CONTRATOS ACTIVOS ({activeContracts.length}/{MAX_ACTIVE_CONTRACTS}) · SOLO PROGRESAN EN SALAS REALES
            </div>
            {activeContracts.length === 0 ? (
              <div className="bg-[#090b10] border border-[#262933] p-3 font-mono text-xs text-[#9b968a]">
                Ningún contrato activo. Acepta hasta 2 contratos del tablón antes de cruzar el Portal.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeContracts.map((act) => {
                  const def = TACTICAL_CONTRACT_MAP[act.contractId];
                  if (!def) return null;
                  const pct = Math.min(100, Math.round((act.progress / Math.max(1, act.target)) * 100));
                  return (
                    <div
                      key={act.contractId}
                      className="bg-[#0c0e14] border p-3 flex flex-col gap-2"
                      style={{ borderColor: act.completed ? '#fbbf24' : '#3a3e47' }}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="text-[#c9973e] font-bold uppercase">{def.title}</span>
                        <span className="text-[#e5dfd2] font-bold tabular-nums">
                          {act.progress}/{act.target}
                        </span>
                      </div>
                      <p className="text-xs text-[#b5afa2] leading-snug">{def.briefing}</p>
                      <div className="h-1.5 bg-[#191c24] overflow-hidden">
                        <div
                          className="h-full"
                          style={{ width: `${pct}%`, backgroundColor: act.completed ? '#fbbf24' : '#2ea893' }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] font-mono text-[#9b968a]">
                          +{def.reward.reputation} Rep · +{def.reward.slagShard} Esc · +{def.reward.runeEssence} Ese
                        </span>
                        {act.completed && !act.claimed ? (
                          <button
                            type="button"
                            data-testid={`claim-contract-${act.contractId}`}
                            onClick={() => onClaimContract(act.contractId)}
                            className="y2k-btn-primary min-h-[44px] px-3 py-1 font-mono text-xs font-bold uppercase cursor-pointer"
                          >
                            Cobrar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAbandonContract(act.contractId)}
                            className="y2k-btn-ghost min-h-[44px] px-3 py-1 font-mono text-[11px] uppercase cursor-pointer"
                          >
                            Abandonar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Available Board Offers */}
          <div>
            <div className="font-mono text-[10px] font-bold text-[#9b968a] uppercase mb-1.5">
              OFERTAS DEL TABLÓN (ROTACIÓN #{hud.rpg?.campaignState?.contractBoardRotation ?? 1})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {offers.map((offer) => {
                const faction = HUB_FACTIONS.find((f) => f.id === offer.factionId);
                const full = activeContracts.length >= MAX_ACTIVE_CONTRACTS;
                return (
                  <div
                    key={offer.id}
                    className="bg-[#0a0c11] border border-[#2c303a] p-3 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="font-bold uppercase" style={{ color: faction?.accentColor ?? '#c9973e' }}>
                        {faction?.glyph} {faction?.shortName}
                      </span>
                      {offer.isReconciliation ? (
                        <span className="text-[#2ea893]">RECONCILIACIÓN</span>
                      ) : offer.isEliteContract ? (
                        <span className="text-[#f43f5e]">ÉLITE</span>
                      ) : null}
                    </div>
                    <div className="font-display font-bold text-sm text-[#e5dfd2] uppercase">{offer.title}</div>
                    <p className="text-[11px] text-[#b5afa2] leading-snug">{offer.briefing}</p>
                    <div className="text-[10px] font-mono text-[#38bdf8]">{offer.tacticalConstraintLabel}</div>
                    <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono text-[#c9973e]">
                        +{offer.reward.reputation} Rep · {offer.reward.slagShard}⚒ / {offer.reward.runeEssence}❖
                        {offer.reward.grantRuneId ? ' · +Runa' : ''}
                      </span>
                      <button
                        type="button"
                        data-testid={`accept-contract-${offer.id}`}
                        disabled={full}
                        onClick={() => onAcceptContract(offer.id)}
                        className={`min-h-[44px] px-3 py-1 border font-mono text-xs font-bold uppercase ${
                          full
                            ? 'border-[#2c303a] text-[#5e5c56] cursor-not-allowed'
                            : 'border-[#c9973e] bg-[#211a0e] hover:bg-[#332713] text-[#e5dfd2] cursor-pointer'
                        }`}
                      >
                        Aceptar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'factions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {HUB_FACTIONS.map((fac) => {
            const standing = hud.rpg?.factionRanks?.[fac.id];
            const rep = standing?.reputation ?? 0;
            const tier = resolveHubFactionTier(rep);
            const tierMeta = getHubFactionTierLabel(tier, rep);
            return (
              <div key={fac.id} className="bg-[#0b0d12] border border-[#323642] p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display font-bold text-base uppercase" style={{ color: fac.accentColor }}>
                    {fac.glyph} {fac.name}
                  </div>
                  <span className="font-mono text-xs font-bold" style={{ color: tierMeta.color }}>
                    {tierMeta.label} ({rep >= 0 ? `+${rep}` : rep})
                  </span>
                </div>
                <p className="text-[11px] text-[#b5afa2] leading-snug">{fac.campaignAgenda}</p>
                <div className="space-y-1 pt-1 border-t border-[#242834]">
                  {fac.tacticalUnlocks.map((u) => {
                    const unlocked = rep >= u.minRep;
                    return (
                      <div
                        key={u.id}
                        className={`text-[10px] font-mono p-1.5 border ${
                          unlocked
                            ? 'border-[#2ea893]/70 bg-[#0d1c1a] text-[#e5dfd2]'
                            : 'border-[#232630] bg-[#08090d] text-[#7c7870]'
                        }`}
                      >
                        <div className="font-bold">
                          {unlocked ? '✓' : `🔒 Rep ${u.minRep}+`} · {u.label}
                        </div>
                        <div className="text-[9px] mt-0.5">{u.tacticalRule}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'npcs' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {unlockedNpcs.map((npc) => (
            <div key={npc.id} className="bg-[#0b0d12] border border-[#323642] p-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-base uppercase" style={{ color: npc.accentColor }}>
                  {npc.glyph} {npc.name}
                </span>
                <span className="font-mono text-[10px] text-[#9b968a] uppercase">{npc.roleTitle}</span>
              </div>
              <p className="text-xs italic text-[#e5dfd2] border-l-2 pl-2" style={{ borderColor: npc.accentColor }}>
                “{resolveHubNpcDialogue(npc, pseudoProfile)}”
              </p>
              <p className="text-[11px] text-[#9b968a]">{npc.biography}</p>
              <div className="text-[10px] font-mono text-[#2ea893] pt-1">
                Servicio: {npc.serviceUnlockSummary}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
