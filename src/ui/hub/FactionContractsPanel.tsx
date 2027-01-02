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
import { createEmptyRpgProfile } from '../../core/rpg/rpgCharacter';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import type { HudSnapshot } from '../../core/types';
import type { RpgProfileV4 } from '../../data/rpgCore';

type ContractActionResult = { ok: boolean; reason?: string } | void;

interface FactionContractsPanelProps {
  hud: HudSnapshot;
  onAcceptContract: (contractId: string) => ContractActionResult;
  onAbandonContract: (contractId: string) => boolean | void;
  onClaimContract: (contractId: string) => ContractActionResult;
  onRerollContracts: () => ContractActionResult;
}

export const FactionContractsPanel: React.FC<FactionContractsPanelProps> = ({
  hud,
  onAcceptContract,
  onAbandonContract,
  onClaimContract,
  onRerollContracts,
}) => {
  const [tab, setTab] = useState<'contracts' | 'factions' | 'npcs'>('contracts');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const profileView: RpgProfileV4 = useMemo(() => {
    const base = createEmptyRpgProfile();
    for (const f of hud.rpg?.factions ?? []) {
      base.factions[f.id] = f.reputation;
    }
    if (hud.rpg?.campaignState) base.campaignState = hud.rpg.campaignState;
    base.activeContracts = hud.rpg?.activeContracts ?? [];
    if (hud.rpg?.factionRanks) base.factionRanks = hud.rpg.factionRanks;
    base.hubUnlocks = hud.rpg?.hubUnlocks ?? [];
    base.campaignDecisions = hud.rpg?.campaignDecisions ?? {};
    base.unlockedForgeRecipes = hud.rpg?.unlockedForgeRecipes ?? [];
    return base;
  }, [hud.rpg]);

  const activeContracts = hud.rpg?.activeContracts ?? [];
  const offers = useMemo(() => getAvailableContractOffers(profileView, hud.seed), [profileView, hud.seed]);
  const maxRerolls = getMaxContractRerollsPerRotation(profileView);
  const rerollsLeft = Math.max(0, maxRerolls - (hud.rpg?.campaignState?.contractRerollsUsed ?? 0));
  const unlockedNpcs = useMemo(() => getUnlockedHubNpcs(profileView), [profileView]);

  const handleAccept = (contractId: string, title: string): void => {
    const res = onAcceptContract(contractId);
    if (res && !res.ok) {
      setFeedback({ kind: 'error', text: res.reason ?? 'No se pudo activar el contrato.' });
      return;
    }
    setFeedback({ kind: 'ok', text: `Contrato activo: ${title}. Persistirá al cruzar la esclusa.` });
  };

  const handleAbandon = (contractId: string, title: string): void => {
    const res = onAbandonContract(contractId);
    if (res === false) {
      setFeedback({ kind: 'error', text: 'No se pudo cancelar el contrato.' });
      return;
    }
    setFeedback({ kind: 'ok', text: `Contrato abandonado: ${title}.` });
  };

  const handleClaim = (contractId: string, title: string): void => {
    const res = onClaimContract(contractId);
    if (res && !res.ok) {
      setFeedback({ kind: 'error', text: res.reason ?? 'No se pudo cobrar la recompensa.' });
      return;
    }
    setFeedback({ kind: 'ok', text: `Recompensa cobrada: ${title}.` });
  };

  const handleReroll = (): void => {
    const res = onRerollContracts();
    if (res && !res.ok) {
      setFeedback({ kind: 'error', text: res.reason ?? 'Sin cambios disponibles en esta rotación.' });
      return;
    }
    setFeedback({ kind: 'ok', text: 'Tablón de contratos renovado.' });
  };

  return (
    <div className="flex flex-col gap-3 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2f2d29] pb-2">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['contracts', `Contratos (${activeContracts.length}/${MAX_ACTIVE_CONTRACTS})`],
            ['factions', `Facciones (${HUB_FACTIONS.length})`],
            ['npcs', `Vecinos (${unlockedNpcs.length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`y2k-cut-sm min-h-[44px] px-3 py-1.5 text-sm font-medium border cursor-pointer ${
                tab === id
                  ? 'bg-[#211b10] border-[#a47c43] text-[#ece3cf]'
                  : 'bg-[#131416] border-[#2f2d29] text-[#a39e93] hover:text-[#ece3cf]'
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
            onClick={(e) => {
              e.currentTarget.blur();
              handleReroll();
            }}
            className={`y2k-cut-sm min-h-[44px] px-3 py-1.5 text-sm font-medium border ${
              rerollsLeft > 0
                ? 'border-[#a47c43] bg-[#131416] text-[#c9973e] hover:bg-[#1a1a1b] cursor-pointer'
                : 'border-[#2f2d29] bg-[#0e0f11] text-[#a39e93]/55 cursor-not-allowed'
            }`}
          >
            Cambiar tablón ({rerollsLeft}/{maxRerolls})
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          data-testid="contracts-feedback"
          className={`px-3 py-2 border text-[13px] ${
            feedback.kind === 'error'
              ? 'bg-[#241414] border-[#d9776c] text-[#ece3cf]'
              : 'bg-[#131416] border-[#a47c43] text-[#ece3cf]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tab === 'contracts' && (
        <div className="flex flex-col gap-3">
          {/* Active Contracts */}
          <div>
            <div className="text-[13px] font-medium text-[#c9973e] mb-1.5">
              Contratos activos ({activeContracts.length}/{MAX_ACTIVE_CONTRACTS}) · Progresan en combate
            </div>
            {activeContracts.length === 0 ? (
              <div className="bg-[#131416] border border-[#2f2d29] p-3 text-sm text-[#a39e93]">
                Ningún contrato activo. Acepta hasta dos contratos del tablón antes de cruzar la esclusa.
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
                      className={`bg-[#131416] border p-3 flex flex-col gap-2 ${
                        act.completed ? 'border-[#a47c43]' : 'border-[#2f2d29]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className={act.completed ? 'text-[#c9973e] font-medium' : 'text-[#a58a5c]'}>
                            {act.completed ? 'Completado' : 'Activo'}
                          </span>
                          <span className="text-[#ece3cf] font-semibold">{def.title}</span>
                        </span>
                        <span className="text-[#ece3cf] font-semibold font-mono-tabular shrink-0">
                          {act.progress}/{act.target}
                        </span>
                      </div>
                      <p className="m-0 text-[13px] text-[#c7bfae] leading-snug">{def.briefing}</p>
                      <div className="h-1 bg-[#1a1a1b] overflow-hidden">
                        <div
                          className="h-full"
                          style={{ width: `${pct}%`, backgroundColor: act.completed ? '#c9973e' : '#a58a5c' }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[13px] text-[#a39e93]">
                          +{def.reward.reputation} reputación · +{def.reward.slagShard} escoria · +{def.reward.runeEssence} esencia
                        </span>
                        {act.completed && !act.claimed ? (
                          <button
                            type="button"
                            data-testid={`claim-contract-${act.contractId}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              handleClaim(act.contractId, def.title);
                            }}
                            className="y2k-btn-primary min-h-[44px] px-3 py-1 text-sm font-medium cursor-pointer"
                          >
                            Cobrar
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`abandon-contract-${act.contractId}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              handleAbandon(act.contractId, def.title);
                            }}
                            className="y2k-btn-ghost min-h-[44px] px-3 py-1 text-sm cursor-pointer"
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
            <div className="text-[13px] font-medium text-[#a39e93] mb-1.5">
              Ofertas del tablón · Rotación {hud.rpg?.campaignState?.contractBoardRotation ?? 1}
            </div>
            {offers.length === 0 ? (
              <div className="bg-[#131416] border border-[#2f2d29] p-3 text-sm text-[#a39e93]">
                No quedan más ofertas en esta rotación. Cambia el tablón o cruza la esclusa con tus contratos activos.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {offers.map((offer) => {
                  const faction = HUB_FACTIONS.find((f) => f.id === offer.factionId);
                  const full = activeContracts.length >= MAX_ACTIVE_CONTRACTS;
                  return (
                    <div
                      key={offer.id}
                      className="bg-[#131416] border border-[#2f2d29] p-3 flex flex-col gap-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                        <span className="font-medium text-[#a58a5c]">
                          {faction?.shortName}
                        </span>
                        {offer.isReconciliation ? (
                          <span className="text-[#c9973e]">Reconciliación</span>
                        ) : offer.isEliteContract ? (
                          <span className="text-[#d9776c]">Élite</span>
                        ) : null}
                      </div>
                      <div className="font-display font-semibold text-base text-[#ece3cf]">{offer.title}</div>
                      <p className="m-0 text-[13px] text-[#c7bfae] leading-snug">{offer.briefing}</p>
                      <div className="text-[13px] text-[#a58a5c]">{offer.tacticalConstraintLabel}</div>
                      <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[13px] text-[#c9973e]">
                          +{offer.reward.reputation} reputación · {offer.reward.slagShard} escoria · {offer.reward.runeEssence} esencia
                          {offer.reward.grantRuneId ? ' · runa' : ''}
                        </span>
                        <button
                          type="button"
                          data-testid={`accept-contract-${offer.id}`}
                          disabled={full}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            handleAccept(offer.id, offer.title);
                          }}
                          className={`min-h-[44px] px-3 py-1 border text-sm font-medium ${
                            full
                              ? 'border-[#2f2d29] text-[#a39e93]/55 cursor-not-allowed'
                              : 'y2k-btn-primary cursor-pointer'
                          }`}
                        >
                          Aceptar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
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
              <div key={fac.id} className="bg-[#131416] border border-[#2f2d29] p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-display font-semibold text-base text-[#ece3cf]">
                    {fac.name}
                  </div>
                  <span className={`text-[13px] font-medium font-mono-tabular ${rep < 0 ? 'text-[#d9776c]' : 'text-[#c9973e]'}`}>
                    {tierMeta.label} ({rep >= 0 ? `+${rep}` : rep})
                  </span>
                </div>
                <p className="m-0 text-[13px] text-[#c7bfae] leading-snug">{fac.campaignAgenda}</p>
                <div className="divide-y divide-[#2f2d29] border-t border-[#2f2d29] pt-1">
                  {fac.tacticalUnlocks.map((u) => {
                    const unlocked = rep >= u.minRep;
                    return (
                      <div
                        key={u.id}
                        className={`py-1.5 text-[13px] ${
                          unlocked ? 'text-[#ece3cf]' : 'text-[#a39e93]'
                        }`}
                      >
                        <div className="font-medium">
                          <span className={unlocked ? 'text-[#c9973e]' : 'text-[#a39e93]'}>
                            {unlocked ? 'Disponible' : `Requiere reputación ${u.minRep}`}
                          </span>{' '}
                          · {u.label}
                        </div>
                        <div className="text-[13px] text-[#c7bfae] mt-0.5 leading-snug">{u.tacticalRule}</div>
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
            <div key={npc.id} className="bg-[#131416] border border-[#2f2d29] p-3 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-display font-semibold text-base text-[#ece3cf]">
                  {npc.name}
                </span>
                <span className="text-[13px] text-[#a39e93]">{npc.roleTitle}</span>
              </div>
              <p className="m-0 text-sm italic text-[#ece3cf] border-l-2 border-[#a47c43] pl-2.5 leading-snug">
                “{resolveHubNpcDialogue(npc, profileView, getNarrativeMemory())}”
              </p>
              <p className="m-0 text-[13px] text-[#c7bfae] leading-snug">{npc.biography}</p>
              <div className="text-[13px] text-[#a58a5c] pt-1">
                Servicio: {npc.serviceUnlockSummary}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
