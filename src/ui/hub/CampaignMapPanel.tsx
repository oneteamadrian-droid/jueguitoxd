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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2c303a] pb-2">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['atlas', '🗺 Atlas 5 Actos'],
            ['decisions', `✦ Juramentos (${Object.keys(decisions).length})`],
            ['log', `📖 Registro (${cs?.expeditionLog.length ?? 0})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`y2k-cut-sm min-h-[44px] px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                subTab === id
                  ? 'bg-[#0f2422] border-[#2ea893] text-[#e5dfd2]'
                  : 'bg-[#0b0c10] border-[#3a3e47] text-[#9b968a] hover:text-[#e5dfd2]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onOpenCodex}
          className="y2k-cut-sm min-h-[44px] px-3 py-1.5 border border-[#c9973e]/80 bg-[#1a150b] text-[#c9973e] font-mono text-xs font-bold uppercase tracking-wider cursor-pointer"
        >
          ◈ Bestiario / Códice
        </button>
      </div>

      {subTab === 'atlas' && (
        <>
          {/* Global 5-Act World Map */}
          <div className="relative bg-[#090b10] border border-[#2c303a] p-3 overflow-hidden">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#9b968a] mb-2">
              <span>MAPA GLOBAL DE CAMPAÑA // {completedSet.size}/{CAMPAIGN_ACTS.length} ACTOS CONQUISTADOS</span>
              <span className="text-[#38bdf8]">SEMILLA {hud.seed}</span>
            </div>
            <div className="relative w-full h-[142px] bg-[#0c0f16] border border-[#222632]">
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
                      stroke={open ? act.accentColor : '#3a3e47'}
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
                return (
                  <button
                    key={act.id}
                    type="button"
                    data-testid={`campaign-act-${act.id}`}
                    onClick={() => {
                      setInspectedActId(act.id);
                      if (unlocked) onSelectAct(act.id);
                    }}
                    style={{
                      left: `${act.mapCoords.x}%`,
                      top: `${act.mapCoords.y}%`,
                      borderColor: active ? act.accentColor : unlocked ? '#5a5f6b' : '#262933',
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] px-2 py-1 border-2 bg-[#0c0e14]/95 font-mono text-[10px] font-bold uppercase cursor-pointer transition-transform ${
                      active ? 'scale-105 z-10' : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    <div style={{ color: unlocked ? act.accentColor : '#6d6a63' }}>
                      {cleared ? '★' : unlocked ? act.roman : '🔒'}
                    </div>
                    <div className="text-[9px] text-[#e5dfd2] whitespace-nowrap hidden sm:block">
                      {act.name.split(' ')[0]}
                    </div>
                    {isSelected && (
                      <span className="block text-[8px] text-[#2ea893]">ACTIVO</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inspected Act Detail + Route Style Picker */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5 bg-[#0b0d12] border border-[#323642] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase" style={{ color: inspectedAct.accentColor }}>
                  ACTO {inspectedAct.roman} // {inspectedAct.biomeId.toUpperCase()}
                </span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 border border-[#3a3e47] text-[#e5dfd2]">
                  {completedSet.has(inspectedAct.id)
                    ? 'CONQUISTADO'
                    : isInspectedUnlocked
                      ? 'DESBLOQUEADO'
                      : 'BLOQUEADO'}
                </span>
              </div>
              <h3 className="font-display font-bold text-lg uppercase text-[#e5dfd2] leading-tight">
                {inspectedAct.name}
              </h3>
              <p className="text-xs text-[#b5afa2] leading-snug">{inspectedAct.loreHook}</p>
              <div className="text-[11px] font-mono bg-[#08090d] border border-[#262934] p-2 space-y-1">
                <div><span className="text-[#fbbf24]">Guardián:</span> {inspectedAct.guardianName}</div>
                <div><span className="text-[#d92638]">Jefe de Cierre:</span> {inspectedAct.bossName}</div>
                <div className="text-[#9b968a]">Amenaza: {inspectedAct.hostile.threatSummary}</div>
                <div className="text-[#38bdf8]">Conflicto: {inspectedAct.factionConflict}</div>
              </div>

              {/* Route Style selector */}
              <div className="pt-1">
                <div className="font-mono text-[10px] text-[#9b968a] uppercase mb-1.5">
                  ESTRATEGIA DE RUTA DE EXPEDICIÓN:
                </div>
                <div className="grid grid-cols-2 gap-1.5">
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
                        className={`min-h-[44px] px-2 py-1.5 border text-left font-mono text-[10px] transition-colors ${
                          locked
                            ? 'bg-[#08090c] border-[#232630] text-[#5e5c56] cursor-not-allowed'
                            : active
                              ? 'bg-[#171d26] border-[#2ea893] text-[#e5dfd2] cursor-pointer'
                              : 'bg-[#0b0d13] border-[#323642] text-[#b5afa2] hover:border-[#5a5f6b] cursor-pointer'
                        }`}
                      >
                        <div className="font-bold" style={{ color: locked ? '#5e5c56' : style.accentColor }}>
                          {style.glyph} {style.label}
                        </div>
                        <div className="text-[9px] leading-tight mt-0.5 line-clamp-2">{style.summary}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 8-Phase Expedition Route Graph */}
            <div className="lg:col-span-7 bg-[#0b0d12] border border-[#323642] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold text-[#2ea893] uppercase">
                  RECORRIDO HACIA EL JEFE (8 TRAMOS · {actMap.nodes.length} NODOS)
                </span>
                {actMap.hasSecretRoute && (
                  <span className="font-mono text-[10px] text-[#38bdf8]">◈ RUTA SECRETA ACTIVA</span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CAMPAIGN_JOURNEY_PHASES.map((phase) => {
                  const layer = nodesByDepth[phase.depth] ?? [];
                  return (
                    <div key={phase.depth} className="bg-[#08090d] border border-[#242834] p-2 flex flex-col gap-1">
                      <div className="font-mono text-[9px] font-bold text-[#c9973e] uppercase">
                        {phase.code}
                      </div>
                      <div className="text-[10px] font-bold text-[#e5dfd2] leading-tight">{phase.title}</div>
                      <div className="flex flex-col gap-1 mt-1">
                        {layer.map((node) => (
                          <div
                            key={node.id}
                            className="px-1.5 py-1 border bg-[#0e1017] text-[10px] font-mono"
                            style={{ borderColor: node.color }}
                            title={`${node.label} — ${node.rewardHint}`}
                          >
                            <div className="font-bold truncate" style={{ color: node.color }}>
                              {node.glyph} {node.label}
                            </div>
                            <div className="text-[8px] text-[#9b968a] truncate">{node.rewardHint}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Endgame Mastery Modifiers (post Act V) */}
              {endgameUnlocked && (
                <div className="mt-1 pt-2 border-t border-[#2c303a]">
                  <div className="font-mono text-[10px] font-bold text-[#fbbf24] uppercase mb-1.5">
                    ★ MAESTRÍA DE CAMPAÑA (ENDGAME POST-ACTO V):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {ENDGAME_MODIFIERS.map((mod) => {
                      const on = (cs?.activeEndgameModifiers ?? []).includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => onToggleEndgameModifier(mod.id)}
                          className={`min-h-[44px] p-2 border text-left font-mono text-[10px] cursor-pointer ${
                            on
                              ? 'bg-[#261217] border-[#e11d48] text-[#e5dfd2]'
                              : 'bg-[#090a0e] border-[#323642] text-[#9b968a]'
                          }`}
                        >
                          <div className="font-bold" style={{ color: mod.accentColor }}>
                            {mod.glyph} {mod.name} {on ? '[ON]' : ''}
                          </div>
                          <div className="text-[9px] mt-0.5 leading-tight">{mod.tacticalRule}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[#9b968a]">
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
                  className={`y2k-btn-primary min-h-[46px] px-4 py-2 font-display font-bold text-sm uppercase tracking-wider shrink-0 ${
                    isInspectedUnlocked ? 'cursor-pointer' : 'opacity-45 cursor-not-allowed'
                  }`}
                >
                  {isInspectedUnlocked
                    ? `Cruzar Portal · Acto ${inspectedAct.roman}`
                    : 'Acto Bloqueado'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {subTab === 'decisions' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {Object.keys(decisions).length === 0 ? (
            <div className="col-span-full bg-[#0b0d12] border border-[#2c303a] p-4 font-mono text-xs text-[#9b968a]">
              Aún no has sellado ningún Juramento de Campaña. Derrota al Jefe de cierre del Acto II para desbloquear tu primera Encrucijada persistente.
            </div>
          ) : (
            Object.entries(decisions).map(([crossId, optionId]) => {
              const opt = CROSSROADS_OPTION_MAP[optionId];
              if (!opt) return null;
              return (
                <div key={crossId} className="bg-[#0b0d12] border p-3" style={{ borderColor: opt.accentColor }}>
                  <div className="font-mono text-[10px] font-bold uppercase" style={{ color: opt.accentColor }}>
                    {opt.glyph} JURAMENTO PERSISTENTE
                  </div>
                  <div className="font-display font-bold text-base text-[#e5dfd2] uppercase mt-0.5">{opt.name}</div>
                  <p className="text-xs text-[#dad5c7] mt-1">{opt.mechanicalTradeoff}</p>
                  <p className="text-[11px] font-mono text-[#9b968a] mt-1">{opt.narrativeConsequence}</p>
                  <div className="text-[10px] font-mono text-[#2ea893] mt-1.5">Mapa: {opt.mapEffectLabel}</div>
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'log' && (
        <div className="flex flex-col gap-2">
          {(cs?.expeditionLog.length ?? 0) === 0 ? (
            <div className="bg-[#0b0d12] border border-[#2c303a] p-4 font-mono text-xs text-[#9b968a]">
              Sin expediciones registradas todavía. Cruza el Portal de Amarra para escribir el primer capítulo.
            </div>
          ) : (
            cs!.expeditionLog.map((entry) => (
              <div
                key={entry.id}
                className="bg-[#0b0d12] border border-[#323642] p-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs"
              >
                <div>
                  <span className={entry.outcome === 'victory' ? 'text-[#2ea893] font-bold' : 'text-[#d92638] font-bold'}>
                    {entry.outcome === 'victory' ? '★ VICTORIA' : '☠ CAÍDA'}
                  </span>{' '}
                  <span className="text-[#e5dfd2] font-bold">{entry.actName}</span>{' '}
                  <span className="text-[#9b968a]">({entry.seed})</span>
                </div>
                <div className="text-[11px] text-[#c9973e]">
                  Salas: {entry.roomsCleared} · Bajas: {entry.kills} · {entry.score.toLocaleString()} pts
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
