/**
 * Interactive 5-Act RPG Campaign World Map & 8-Phase Branching Expedition Visualizer
 * hosted inside the Cartographer's Table modal.
 */
import React, { useMemo, useState } from 'react';
import {
  CAMPAIGN_ACTS,
  CAMPAIGN_JOURNEY_PHASES,
  CAMPAIGN_ROUTE_STYLES,
  getCampaignActById,
  type CampaignActId,
  type CampaignRouteStyleId,
} from '../../data/campaignActs';
import { CROSSROADS_OPTION_MAP, ENDGAME_MODIFIERS } from '../../data/campaignWorldLore';
import type { HudSnapshot } from '../../core/types';
import { generateCampaignActMap } from '../../core/rpg/campaignMapGenerator';
import type { RpgProfileV4 } from '../../data/rpgCore';

interface CampaignMapPanelProps {
  hud: HudSnapshot;
  onSelectAct: (actId: CampaignActId) => void;
  onSelectRouteStyle: (style: CampaignRouteStyleId) => void;
  onToggleEndgameModifier: (modId: string) => void;
  onLaunchExpedition: (actId: CampaignActId) => void;
  onOpenCodex: () => void;
}

export const CampaignMapPanel: React.FC<CampaignMapPanelProps> = ({
  hud,
  onSelectAct,
  onSelectRouteStyle,
  onToggleEndgameModifier,
  onLaunchExpedition,
  onOpenCodex,
}) => {
  const cs = hud.rpg?.campaignState;
  const selectedActId = cs?.selectedActId ?? 'act_1_bastion';
  const [inspectedActId, setInspectedActId] = useState<CampaignActId>(selectedActId);
  const [subTab, setSubTab] = useState<'atlas' | 'decisions' | 'log'>('atlas');

  const unlockedSet = useMemo(() => new Set(cs?.unlockedActIds ?? ['act_1_bastion']), [cs?.unlockedActIds]);
  const completedSet = useMemo(() => new Set(cs?.completedActIds ?? []), [cs?.completedActIds]);
  const hubUnlocks = useMemo(() => new Set(hud.rpg?.hubUnlocks ?? []), [hud.rpg?.hubUnlocks]);
  const decisions = hud.rpg?.campaignDecisions ?? {};
  const inspectedAct = getCampaignActById(inspectedActId);
  const isInspectedUnlocked = unlockedSet.has(inspectedAct.id);
  const activeRouteStyle = (cs?.selectedRouteStyle as CampaignRouteStyleId) ?? 'balanced_vanguard';
  const endgameUnlocked = completedSet.has('act_5_throne') || hubUnlocks.has('endgame_mastery_unlocked');

  const actMap = useMemo(() => {
    const pseudoProfile = {
      factions: { iron_forge: 0, sigil_conclave: 0, abyss_scavengers: 0 },
      campaignState: cs,
      factionRanks: hud.rpg?.factionRanks,
      hubUnlocks: hud.rpg?.hubUnlocks,
      campaignDecisions: hud.rpg?.campaignDecisions,
    } as unknown as RpgProfileV4;
    return generateCampaignActMap(hud.seed, inspectedAct.id, pseudoProfile);
  }, [hud.seed, inspectedAct.id, cs, hud.rpg?.factionRanks, hud.rpg?.hubUnlocks, hud.rpg?.campaignDecisions]);

  const nodesByDepth = useMemo(() => {
    const grouped: Record<number, typeof actMap.nodes[number][]> = {};
    for (const node of actMap.nodes) {
      if (!grouped[node.depth]) grouped[node.depth] = [];
      grouped[node.depth].push(node);
    }
    return grouped;
  }, [actMap]);

  return (
    <div className="flex flex-col gap-3 text-left">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2f2d29] pb-2">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['atlas', 'Cinco actos'],
            ['decisions', `Juramentos (${Object.keys(decisions).length})`],
            ['log', `Registro (${cs?.expeditionLog.length ?? 0})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`y2k-cut-sm min-h-[44px] px-3 py-1.5 text-sm font-medium border cursor-pointer ${
                subTab === id
                  ? 'bg-[#211b10] border-[#a47c43] text-[#ece3cf]'
                  : 'bg-[#131416] border-[#2f2d29] text-[#a39e93] hover:text-[#ece3cf]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpenCodex}
          className="y2k-btn-ghost min-h-[44px] px-3 py-1.5 border-[#a47c43] text-[#c9973e] text-sm font-medium cursor-pointer"
        >
          Bestiario y códice
        </button>
      </div>

      {subTab === 'atlas' && (
        <>
          {/* Global 5-Act World Map */}
          <div className="relative bg-[#131416] border border-[#2f2d29] p-3 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#a39e93] mb-2">
              <span>Mapa de campaña · {completedSet.size} de {CAMPAIGN_ACTS.length} actos completados</span>
              <span className="text-[#c7bfae]">
                Semilla <span className="font-mono-tabular text-[#ece3cf]">{hud.seed}</span>
              </span>
            </div>
            <div className="relative w-full h-[176px] bg-[#0e0f11]">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none">
                {CAMPAIGN_ACTS.slice(0, -1).map((act, idx) => {
                  const next = CAMPAIGN_ACTS[idx + 1];
                  const open = unlockedSet.has(next.id);
                  return (
                    <line
                      key={`${act.id}-${next.id}`}
                      x1={act.mapCoords.x}
                      y1={act.mapCoords.y}
                      x2={next.mapCoords.x}
                      y2={next.mapCoords.y}
                      stroke={open ? '#a47c43' : '#2f2d29'}
                      strokeWidth={open ? 1.4 : 0.9}
                      strokeDasharray={open ? undefined : '2 2'}
                    />
                  );
                })}
              </svg>

              {CAMPAIGN_ACTS.map((act) => {
                const unlocked = unlockedSet.has(act.id);
                const cleared = completedSet.has(act.id);
                const active = inspectedActId === act.id;
                const isSelected = selectedActId === act.id;
                const statusWord = isSelected ? 'Activo' : cleared ? 'Completado' : !unlocked ? 'Cerrado' : null;
                return (
                  <button
                    key={act.id}
                    type="button"
                    data-testid={`campaign-act-${act.id}`}
                    onClick={() => {
                      setInspectedActId(act.id);
                      if (unlocked) onSelectAct(act.id);
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 min-h-[44px] min-w-[54px] px-2 py-1 border bg-[#0e0f11]/95 text-[13px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'border-[#a47c43] bg-[#211b10] z-10'
                        : unlocked
                          ? 'border-[#3a352c] hover:border-[#a47c43]'
                          : 'border-[#2f2d29] opacity-75'
                    }`}
                    style={{
                      left: `${act.mapCoords.x}%`,
                      top: `${act.mapCoords.y}%`,
                    }}
                  >
                    <div className={unlocked ? 'text-[#c9973e] font-semibold' : 'text-[#a39e93]'}>
                      Acto {act.roman}
                    </div>
                    <div className="text-[13px] text-[#ece3cf] whitespace-nowrap hidden sm:block leading-tight">
                      {act.name.split(' ').find((w) => !['El', 'Territorio'].includes(w) && w.length > 3)}
                    </div>
                    {statusWord && (
                      <span className={`block text-[13px] leading-tight ${isSelected || cleared ? 'text-[#a58a5c]' : 'text-[#a39e93]'}`}>
                        {statusWord}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inspected Act Detail + Route Style Picker */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5 bg-[#131416] border border-[#2f2d29] p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#c9973e]">
                  Acto {inspectedAct.roman}
                </span>
                <span className="text-[13px] text-[#a58a5c]">
                  {completedSet.has(inspectedAct.id)
                    ? 'Completado'
                    : isInspectedUnlocked
                      ? 'Disponible'
                      : 'Bloqueado'}
                </span>
              </div>
              <h3 className="m-0 font-display font-semibold text-lg text-[#ece3cf] leading-tight">
                {inspectedAct.name}
              </h3>
              <p className="m-0 text-sm text-[#c7bfae] leading-snug">{inspectedAct.loreHook}</p>
              <div className="text-[13px] border-t border-[#2f2d29] pt-2 space-y-1 text-[#c7bfae]">
                <div><span className="text-[#c9973e]">Guardián:</span> {inspectedAct.guardianName}</div>
                <div><span className="text-[#d9776c]">Jefe final:</span> {inspectedAct.bossName}</div>
                <div className="text-[#a39e93]">Amenaza: {inspectedAct.hostile.threatSummary}</div>
                <div className="text-[#a58a5c]">Conflicto: {inspectedAct.factionConflict}</div>
              </div>

              {/* Route Style selector */}
              <div className="pt-2 border-t border-[#2f2d29]">
                <div className="text-[13px] text-[#a39e93] mb-1.5">
                  Estrategia de ruta
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {CAMPAIGN_ROUTE_STYLES.map((style) => {
                    const locked =
                      Boolean(style.requiresUnlock) &&
                      !hubUnlocks.has(style.requiresUnlock!) &&
                      (hud.rpg?.factionRanks?.abyss_scavengers?.reputation ?? 0) < 35;
                    const active = activeRouteStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        disabled={locked}
                        onClick={() => onSelectRouteStyle(style.id)}
                        className={`min-h-[44px] px-2.5 py-2 border text-left text-[13px] transition-colors ${
                          locked
                            ? 'bg-[#0e0f11] border-[#2f2d29] text-[#a39e93]/55 cursor-not-allowed'
                            : active
                              ? 'bg-[#211b10] border-[#a47c43] text-[#ece3cf] cursor-pointer'
                              : 'bg-[#0e0f11] border-[#2f2d29] text-[#c7bfae] hover:border-[#3a352c] cursor-pointer'
                        }`}
                      >
                        <div className={`font-semibold ${locked ? 'text-[#a39e93]/60' : active ? 'text-[#c9973e]' : 'text-[#ece3cf]'}`}>
                          {style.label}
                        </div>
                        <div className="text-[13px] text-[#a39e93] leading-snug mt-0.5">{style.summary}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 8-Phase Expedition Route Graph */}
            <div className="lg:col-span-7 bg-[#131416] border border-[#2f2d29] p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#c9973e]">
                  Recorrido hacia el jefe · 8 tramos, {actMap.nodes.length} puntos
                </span>
                {actMap.hasSecretRoute && (
                  <span className="text-[13px] text-[#a58a5c]">Ruta secreta activa</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {CAMPAIGN_JOURNEY_PHASES.map((phase) => {
                  const layer = nodesByDepth[phase.depth] ?? [];
                  return (
                    <div key={phase.depth} className="bg-[#0e0f11] border border-[#2f2d29] p-2.5 flex flex-col gap-1.5">
                      <div className="text-[13px] text-[#a58a5c]">
                        Tramo {phase.depth + 1}
                      </div>
                      <div className="text-[13px] font-semibold text-[#ece3cf] leading-snug">{phase.title}</div>
                      <div className="flex flex-col divide-y divide-[#2f2d29] mt-0.5">
                        {layer.map((node) => (
                          <div
                            key={node.id}
                            className="py-1.5 first:pt-1 last:pb-0 text-[13px]"
                            title={`${node.label} — ${node.rewardHint}`}
                          >
                            <div className="font-medium text-[#ece3cf] leading-snug">
                              {node.label}
                            </div>
                            <div className="text-[13px] text-[#a39e93] leading-snug">{node.rewardHint}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Endgame Mastery Modifiers (post Act V) */}
              {endgameUnlocked && (
                <div className="mt-1 pt-2 border-t border-[#2f2d29]">
                  <div className="text-[13px] font-medium text-[#c9973e] mb-1.5">
                    Maestría de campaña
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {ENDGAME_MODIFIERS.map((mod) => {
                      const on = (cs?.activeEndgameModifiers ?? []).includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => onToggleEndgameModifier(mod.id)}
                          className={`min-h-[44px] p-2 border text-left text-[13px] cursor-pointer ${
                            on
                              ? 'bg-[#241414] border-[#d9776c] text-[#ece3cf]'
                              : 'bg-[#0e0f11] border-[#2f2d29] text-[#a39e93] hover:border-[#3a352c]'
                          }`}
                        >
                          <div className={`font-semibold ${on ? 'text-[#d9776c]' : 'text-[#ece3cf]'}`}>
                            {mod.name}{on ? ' · Activo' : ''}
                          </div>
                          <div className="text-[13px] text-[#c7bfae] mt-0.5 leading-snug">{mod.tacticalRule}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-auto pt-2 border-t border-[#2f2d29] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] text-[#a39e93]">
                  Antesala: {inspectedAct.bossAntechamberLore}
                </span>
                <button
                  type="button"
                  data-testid="launch-campaign-act-button"
                  disabled={!isInspectedUnlocked}
                  onClick={() => {
                    onSelectAct(inspectedAct.id);
                    onLaunchExpedition(inspectedAct.id);
                  }}
                  className={`y2k-btn-primary min-h-[46px] px-4 py-2 font-display font-semibold text-sm shrink-0 ${
                    isInspectedUnlocked ? 'cursor-pointer' : 'opacity-45 cursor-not-allowed'
                  }`}
                >
                  {isInspectedUnlocked
                    ? `Salir · Acto ${inspectedAct.roman}`
                    : 'Acto bloqueado'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {subTab === 'decisions' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {Object.keys(decisions).length === 0 ? (
            <div className="col-span-full bg-[#131416] border border-[#2f2d29] p-4 text-sm text-[#a39e93]">
              Aún no has sellado ningún juramento de campaña. Derrota al jefe del acto II para abrir la primera encrucijada.
            </div>
          ) : (
            Object.entries(decisions).map(([crossId, optionId]) => {
              const opt = CROSSROADS_OPTION_MAP[optionId];
              if (!opt) return null;
              return (
                <div key={crossId} className="bg-[#131416] border border-[#3a352c] p-3">
                  <div className="text-[13px] font-medium text-[#c9973e]">
                    Juramento permanente
                  </div>
                  <div className="font-display font-semibold text-base text-[#ece3cf] mt-0.5">{opt.name}</div>
                  <p className="m-0 text-sm text-[#ece3cf] mt-1">{opt.mechanicalTradeoff}</p>
                  <p className="m-0 text-[13px] text-[#c7bfae] mt-1">{opt.narrativeConsequence}</p>
                  <div className="text-[13px] text-[#a58a5c] mt-1.5">Mapa: {opt.mapEffectLabel}</div>
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'log' && (
        <div className="flex flex-col gap-2">
          {(cs?.expeditionLog.length ?? 0) === 0 ? (
            <div className="bg-[#131416] border border-[#2f2d29] p-4 text-sm text-[#a39e93]">
              Sin salidas registradas todavía. Cruza la esclusa de Amarra para escribir el primer registro.
            </div>
          ) : (
            cs!.expeditionLog.map((entry) => (
              <div
                key={entry.id}
                className="bg-[#131416] border border-[#2f2d29] p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div>
                  <span className={entry.outcome === 'victory' ? 'text-[#c9973e] font-semibold' : 'text-[#d9776c] font-semibold'}>
                    {entry.outcome === 'victory' ? 'Victoria' : 'Caída'}
                  </span>{' '}
                  <span className="text-[#ece3cf] font-semibold">{entry.actName}</span>{' '}
                  <span className="text-[#a39e93] font-mono-tabular">({entry.seed})</span>
                </div>
                <div className="text-[13px] text-[#c7bfae] font-mono-tabular">
                  Salas: {entry.roomsCleared} · Bajas: {entry.kills} · {entry.score.toLocaleString('es')} puntos
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
