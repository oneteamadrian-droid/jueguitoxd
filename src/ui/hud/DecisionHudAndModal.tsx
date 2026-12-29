/**
 * Interactive Modals for Decision Nodes. Their active state (pacts, wager, rival) is in `BuildChipRow.tsx`.
 * - Interactive Modal: Sacrifice Shrine + Wager Altar preview, Mid-Run Camp Forge
 *   (Templar Identidad, Modulador Táctico, Fundir Reliquia — max 2 ops), Opt-In Risk Pact,
 *   and 8 Short Reactive Events with Attribute/Fantasy unlock state & Co-op 6s vote bar.
 */
import React, { useEffect, useState } from 'react';
import type { HudDecisionSnapshot, WeaponId } from '../../core/types';
import type { DecisionActionPayload } from '../../core/controller/controllerDecisions';
import {
  RISK_PACTS,
  SACRIFICE_PACTS,
  TACTICAL_MODULATORS,
} from '../../data/decisionNodes';
import { REACTIVE_EVENT_MAP } from '../../data/reactiveEvents';
import { INCURSION_PROFILE_MAP } from '../../data/incursionProfiles';
import { RELIC_MAP } from '../../data/relics';
import { SQUAD_ALLY_MAP } from '../../data/squadAllies';
import { ALL_RUN_FANTASY_IDS, RUN_FANTASY_MAP, type RunFantasyId } from '../../data/runFantasies';
import { WEAPON_META_MAP } from '../../data/weapons';
import {
  ACT1_LAMP_AMBER_HEX,
  FIGURE_HEX,
  getPalette,
  PLAYER_THREAT_HEX,
  UI_ROLE_HEX,
} from '../../data/visualPalette';
import { GATE_SCENE_TEXTS, GATE_SCENE_TIMING } from '../../systems/gateSceneSystem';
import { WaypointFastTravelModal } from './WorldBackboneModals';
import { CrucibleSeedBoardModal } from '../CrucibleSeedBoardModal';
import { CruciblePanelShell } from '../CruciblePanelShell';

interface DecisionHudAndModalProps {
  decisions?: HudDecisionSnapshot;
  activeWeapon: WeaponId;
  onDecisionAction?: (action: DecisionActionPayload) => void;
}

export const DecisionHudAndModal: React.FC<DecisionHudAndModalProps> = ({
  decisions,
  activeWeapon,
  onDecisionAction,
}) => {
  const [selectedTag, setSelectedTag] = useState<RunFantasyId>('overheat_vent');
  const [showCrucibleBoard, setShowCrucibleBoard] = useState(false);
  const [kaelBeat2Visible, setKaelBeat2Visible] = useState(false);
  const modal = decisions?.activeModal ?? null;
  const isCompuertaModal = modal?.kind === 'squad_breach';

  useEffect(() => {
    if (!isCompuertaModal) {
      setKaelBeat2Visible(false);
      return undefined;
    }
    setKaelBeat2Visible(false);
    const delayMs = Math.round((GATE_SCENE_TIMING.kaelBeat1Sec + GATE_SCENE_TIMING.kaelPauseSec) * 1000);
    const timer = window.setTimeout(() => setKaelBeat2Visible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [isCompuertaModal, modal?.nodeId]);

  if (!decisions) return null;

  const dispatch = (action: DecisionActionPayload) => onDecisionAction?.(action);
  const crucible = decisions.worldBackbone?.crucibleEndgame;
  const breachAlly = modal?.squadAllyId ? SQUAD_ALLY_MAP[modal.squadAllyId] : null;
  const palette = getPalette('tech');

  return (
    <>
      {/* Live-staged Act 1 Compuerta standoff (free of cold RPG % modifier cards) */}
      {isCompuertaModal && breachAlly && (
        <div
          data-testid="decision-modal-squad_breach"
          role="dialog"
          aria-modal="true"
          aria-label={GATE_SCENE_TEXTS.title}
          className="fixed inset-0 z-30 flex items-center justify-center px-4 pointer-events-none select-none"
        >
          <div
            className="pointer-events-auto w-full max-w-[640px] border p-4 sm:p-5 flex flex-col gap-3 shadow-2xl"
            style={{
              backgroundColor: `${FIGURE_HEX.hollow}f2`,
              borderColor: `${ACT1_LAMP_AMBER_HEX}88`,
              color: UI_ROLE_HEX,
            }}
          >
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: `${palette.ui}24` }}>
              <span className="font-mono text-[10px] uppercase tracking-[0.2em]" style={{ color: ACT1_LAMP_AMBER_HEX }}>
                {GATE_SCENE_TEXTS.eyebrow}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: breachAlly.accentColor }}>
                {breachAlly.name} · {breachAlly.role}
              </span>
            </div>

            <div className="flex flex-col gap-1.5 text-sm leading-snug">
              <p className="m-0 font-mono text-xs" style={{ color: ACT1_LAMP_AMBER_HEX }}>
                {GATE_SCENE_TEXTS.kaelSpeaker} [R]: «{modal.readOnlyForGuest ? (modal.kaelLine || GATE_SCENE_TEXTS.kaelOrderBeat1) : GATE_SCENE_TEXTS.kaelOrderBeat1}»
              </p>
              {!modal.readOnlyForGuest && kaelBeat2Visible && (
                <p className="m-0 font-mono text-xs font-semibold" style={{ color: UI_ROLE_HEX }}>
                  {GATE_SCENE_TEXTS.kaelSpeaker} [R]: «{GATE_SCENE_TEXTS.kaelOrderBeat2}»
                </p>
              )}
              <p className="m-0 text-xs opacity-85">
                {GATE_SCENE_TEXTS.standoffContext(breachAlly.name, breachAlly.role)}
              </p>
            </div>

            {modal.readOnlyForGuest ? (
              <div
                data-testid="squad-breach-guest-wait"
                className="px-3 py-2.5 border font-mono text-xs uppercase tracking-[0.14em] text-center"
                style={{
                  backgroundColor: `${palette.world}e6`,
                  borderColor: `${ACT1_LAMP_AMBER_HEX}88`,
                  color: ACT1_LAMP_AMBER_HEX,
                }}
              >
                El mando decide...
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="squad-breach-sacrifice-btn"
                  onClick={() => dispatch({ kind: 'resolve_squad_breach', choice: 'sacrifice' })}
                  className="text-left px-3 py-2.5 border cursor-pointer transition-opacity hover:opacity-100 opacity-95"
                  style={{
                    backgroundColor: `${palette.world}e6`,
                    borderColor: `${PLAYER_THREAT_HEX}99`,
                  }}
                >
                  <div className="font-mono text-xs font-semibold" style={{ color: UI_ROLE_HEX }}>
                    {GATE_SCENE_TEXTS.closeLabel}
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    {GATE_SCENE_TEXTS.closeDesc(breachAlly.name)}
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="squad-breach-preserve-btn"
                  onClick={() => dispatch({ kind: 'resolve_squad_breach', choice: 'preserve' })}
                  className="text-left px-3 py-2.5 border cursor-pointer transition-opacity hover:opacity-100 opacity-95"
                  style={{
                    backgroundColor: `${palette.world}e6`,
                    borderColor: `${breachAlly.accentColor}99`,
                  }}
                >
                  <div className="font-mono text-xs font-semibold" style={{ color: breachAlly.accentColor }}>
                    {GATE_SCENE_TEXTS.holdLabel}
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5">
                    {GATE_SCENE_TEXTS.holdDesc(breachAlly.name)}
                  </div>
                </button>

                {modal.batteriesExit && (
                  <button
                    type="button"
                    data-testid="squad-breach-batteries-btn"
                    onClick={() => dispatch({ kind: 'resolve_squad_breach', choice: 'batteries' })}
                    className="text-left px-3 py-2.5 border cursor-pointer transition-opacity hover:opacity-100 opacity-95"
                    style={{
                      backgroundColor: `${palette.world}e6`,
                      borderColor: `${ACT1_LAMP_AMBER_HEX}cc`,
                    }}
                  >
                    <div className="font-mono text-xs font-semibold" style={{ color: ACT1_LAMP_AMBER_HEX }}>
                      {GATE_SCENE_TEXTS.batteriesLabel}
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      {GATE_SCENE_TEXTS.batteriesDesc(breachAlly.name)}
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Decision Node Modal wrapped in unified Forged Crucible shell (non-Compuerta decisions) */}
      {modal && !isCompuertaModal && (
        <CruciblePanelShell
          testId={`decision-modal-${modal.kind}`}
          accent={
            modal.kind === 'shrine' || modal.kind === 'risk_pact'
              ? 'crimson'
              : modal.kind === 'waypoint'
                ? 'cyan'
                : 'gold'
          }
          eyebrow={
            modal.kind === 'shrine'
              ? 'NODO DE SACRIFICIO // RIESGO Y RECOMPENSA'
              : modal.kind === 'camp_forge'
                ? `FORJA DE CAMPAÑA // ${decisions.forgeUsesRemaining} USOS`
                : modal.kind === 'risk_pact'
                  ? 'PACTO DE RIESGO // 0% INFLACIÓN DE HP'
                  : modal.kind === 'waypoint'
                    ? 'RED DE VIAJE RÁPIDO // WORLDSAVEV2'
                    : 'EVENTO REACTIVO // DECISIÓN DE BUILD'
          }
          title={
            <>
              {modal.kind === 'shrine' && '✦ Santuario de Sacrificio & Altar de Apuesta'}
              {modal.kind === 'camp_forge' && `⚒ Forja de Campamento (${decisions.forgeUsesRemaining} usos)`}
              {modal.kind === 'risk_pact' && (modal.incursionProfile ? `❖ Incursión: ${INCURSION_PROFILE_MAP[modal.incursionProfile].name}` : '⚔ Pacto de Riesgo Opcional')}
              {modal.kind === 'waypoint' && '✦ Punto de Viaje Rápido'}
              {modal.kind === 'reactive_event' && modal.eventId && `${REACTIVE_EVENT_MAP[modal.eventId].glyph} ${REACTIVE_EVENT_MAP[modal.eventId].title}`}
            </>
          }
          onClose={() => dispatch({ kind: 'close_modal' })}
        >

            {modal.vote && (
              <div className="px-2.5 py-1 bg-[#171b26] border border-[#38bdf8]/50 font-mono text-[11px] text-[#bae6fd]">
                Voto grupal activo · {modal.vote.timerSec.toFixed(1)}s restantes ({modal.vote.castCount} votos)
              </div>
            )}

            {/* Sacrifice Shrine + Wager Altar */}
            {modal.kind === 'shrine' && (
              <div className="flex flex-col gap-2">
                {decisions.worldBackbone?.shrineFreePactAvailable && (
                  <div className="px-2 py-1 bg-[#10201b] border border-[#34d399] font-mono text-[10px] text-[#34d399]">
                    ✦ Hito de Códice (24): Próximo Pacto de Sacrificio con 0 penalización de HP máx.
                  </div>
                )}
                {SACRIFICE_PACTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => dispatch({ kind: 'vote_or_pick', optionId: p.id })}
                    className="text-left p-2.5 bg-[#121622] hover:bg-[#1b2234] border cursor-pointer"
                    style={{ borderColor: p.accentColor }}
                  >
                    <div className="font-mono text-xs font-bold" style={{ color: p.accentColor }}>
                      {p.glyph} {p.name} ({p.durationStages} etapas)
                    </div>
                    <div className="text-xs crucible-payoff-line mt-1">✦ {p.benefit}</div>
                    <div className="text-[11px] crucible-cost-line mt-0.5">▲ Coste: {p.cost}</div>
                  </button>
                ))}
                {modal.wagerPreview && (
                  <button
                    type="button"
                    onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'wager_ambush' })}
                    className="text-left p-2.5 bg-[#1d1508] hover:bg-[#2a1f0b] border border-[#fbbf24] cursor-pointer"
                  >
                    <div className="font-mono text-xs font-bold text-[#fde047]">
                      ⚔ Altar de Apuesta · Premio exacto: {modal.wagerPreview.title}
                    </div>
                    <div className="text-[11px] text-[#fcd34d]">{modal.wagerPreview.subtitle}</div>
                  </button>
                )}
              </div>
            )}

            {/* Mid-Run Camp Forge */}
            {modal.kind === 'camp_forge' && (
              <div className="flex flex-col gap-2.5 font-mono text-xs">
                {decisions.worldBackbone?.forgeFreeRerollAvailable && (
                  <button
                    type="button"
                    onClick={() => dispatch({ kind: 'forge_free_reroll' })}
                    className="px-2.5 py-1 bg-[#10201b] hover:bg-[#173028] border border-[#34d399] text-[#34d399] font-bold text-[11px] cursor-pointer"
                  >
                    ✦ Tirada Gratuita de Códice (1/visita)
                  </button>
                )}
                {decisions.pendingMeltDraft && decisions.pendingMeltDraft.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="text-[#fde047] font-bold">Elige 1 reliquia fundida:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {decisions.pendingMeltDraft.map((rid) => (
                        <button
                          key={rid}
                          type="button"
                          onClick={() => dispatch({ kind: 'forge_pick_melted', relicId: rid })}
                          className="p-2 bg-[#161b29] hover:bg-[#222a3f] border border-[#fb923c] text-left cursor-pointer"
                        >
                          <div className="font-bold text-[#fde047]">{RELIC_MAP[rid]?.name ?? rid}</div>
                          <div className="text-[10px] text-[#cbd5e1]">{RELIC_MAP[rid]?.shortDesc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="p-2 bg-[#121622] border border-white/15 flex flex-col gap-1.5">
                      <div className="font-bold text-[#fb923c]">1. Templar Identidad ({WEAPON_META_MAP[activeWeapon]?.name ?? activeWeapon})</div>
                      <div className="flex flex-wrap gap-1">
                        {ALL_RUN_FANTASY_IDS.map((fId) => (
                          <button
                            key={fId}
                            type="button"
                            onClick={() => setSelectedTag(fId)}
                            className={`px-1.5 py-0.5 border text-[10px] cursor-pointer ${selectedTag === fId ? 'border-[#fde047] bg-[#262010]' : 'border-white/15'}`}
                          >
                            {RUN_FANTASY_MAP[fId].glyph} {RUN_FANTASY_MAP[fId].name}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={decisions.forgeUsesRemaining <= 0}
                        onClick={() => dispatch({ kind: 'forge_templar', weaponId: activeWeapon, newTag: selectedTag })}
                        className="y2k-btn-primary px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                      >
                        Aplicar 2.ª etiqueta → {RUN_FANTASY_MAP[selectedTag].name}
                      </button>
                    </div>

                    <div className="p-2 bg-[#121622] border border-white/15 flex flex-col gap-1.5">
                      <div className="font-bold text-[#38bdf8]">2. Modulador Táctico</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {TACTICAL_MODULATORS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            disabled={decisions.forgeUsesRemaining <= 0}
                            onClick={() => dispatch({ kind: 'forge_modulator', modulatorId: m.id })}
                            className="p-2 bg-[#181e2e] hover:bg-[#232c42] border border-[#38bdf8]/60 text-left cursor-pointer disabled:opacity-40"
                          >
                            <div className="font-bold text-[#e5dfd2]">{m.name}</div>
                            <div className="text-[10px] text-[#34d399]">{m.upside}</div>
                            <div className="text-[10px] text-[#fda4af]">{m.downside}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-2 bg-[#121622] border border-white/15 flex flex-col gap-1.5">
                      <div className="font-bold text-[#f43f5e]">3. Fundir Reliquia (destruye 1 → elige entre 3)</div>
                      <div className="flex flex-wrap gap-1">
                        {decisions.spareRelicIds.length === 0 && (
                          <span className="text-[10px] text-[#94a3b8]">Sin reliquias sobrantes para fundir.</span>
                        )}
                        {decisions.spareRelicIds.map((rid) => (
                          <button
                            key={rid}
                            type="button"
                            disabled={decisions.forgeUsesRemaining <= 0}
                            onClick={() => dispatch({ kind: 'forge_melt', relicId: rid })}
                            className="px-2 py-1 bg-[#221218] hover:bg-[#331922] border border-[#f43f5e]/60 text-[10px] cursor-pointer disabled:opacity-40"
                          >
                            Fundir {RELIC_MAP[rid]?.name ?? rid}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Opt-In Risk Pact */}
            {modal.kind === 'risk_pact' && (
              <div className="flex flex-col gap-2">
                {modal.incursionProfile && (
                  <div
                    className="p-2 bg-[#101624] border font-mono text-[11px]"
                    style={{ borderColor: INCURSION_PROFILE_MAP[modal.incursionProfile].accentColor }}
                  >
                    <div className="font-bold" style={{ color: INCURSION_PROFILE_MAP[modal.incursionProfile].accentColor }}>
                      ◎ {INCURSION_PROFILE_MAP[modal.incursionProfile].name}
                    </div>
                    <div className="text-[#cbd5e1] text-[10px]">
                      {INCURSION_PROFILE_MAP[modal.incursionProfile].subtitle}
                    </div>
                  </div>
                )}
                {crucible && (
                  <div className="p-2 bg-[#180c24] border border-[#c026d3]/80 flex items-center justify-between gap-2 font-mono text-[10px]">
                    <div>
                      <span className="text-[#f0abfc] font-bold">
                        ◈ CRISOL {crucible.crucibleLevel}/{crucible.maxSelectableLevel} · PRESIÓN {crucible.riftPressure}/5
                      </span>
                      <div className="text-[#cbd5e1]">Semilla: {crucible.seedCode}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCrucibleBoard(true)}
                      className="px-2 py-1 bg-[#3b0764] hover:bg-[#581c87] border border-[#e879f9] text-[#fdf4ff] font-bold cursor-pointer"
                    >
                      ⚙ Crisol / Semilla
                    </button>
                  </div>
                )}
                {RISK_PACTS.map((rp) => (
                  <button
                    key={rp.id}
                    type="button"
                    onClick={() => dispatch({ kind: 'vote_or_pick', optionId: rp.id })}
                    className="text-left p-2.5 bg-[#121622] hover:bg-[#1b2234] border cursor-pointer"
                    style={{ borderColor: rp.accentColor }}
                  >
                    <div className="font-mono text-xs font-bold" style={{ color: rp.accentColor }}>
                      {rp.glyph} {rp.name}
                    </div>
                    <div className="text-xs crucible-cost-line mt-1">▲ {rp.ruleEffect}</div>
                    <div className="text-[11px] crucible-payoff-line mt-0.5">✦ {rp.payoffSummary}</div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'none' })}
                  className="p-2 bg-[#171a24] hover:bg-[#232838] border border-white/20 font-mono text-xs cursor-pointer"
                >
                  Partir sin Pacto de Riesgo
                </button>
              </div>
            )}

            {/* Waypoint Fast-Travel Selector */}
            {modal.kind === 'waypoint' && decisions.worldBackbone && (
              <WaypointFastTravelModal backbone={decisions.worldBackbone} onDispatch={dispatch} />
            )}

            {/* 8 Short Reactive Events */}
            {modal.kind === 'reactive_event' && modal.eventId && modal.eventView && (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-[#d6d3cb] whitespace-pre-line">{REACTIVE_EVENT_MAP[modal.eventId].prompt}</p>
                <button
                  type="button"
                  onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'base' })}
                  className="text-left p-2.5 bg-[#121622] hover:bg-[#1b2234] border border-white/25 cursor-pointer"
                >
                  <div className="font-mono text-xs font-bold text-[#e5dfd2]">{REACTIVE_EVENT_MAP[modal.eventId].baseLabel}</div>
                  <div className="text-[11px] text-[#cbd5e1]">{REACTIVE_EVENT_MAP[modal.eventId].baseSummary}</div>
                </button>
                <button
                  type="button"
                  disabled={!modal.eventView.unlockAvailable}
                  onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'unlock' })}
                  className="text-left p-2.5 bg-[#101c1a] hover:bg-[#162825] border border-[#2ea893] cursor-pointer disabled:opacity-45"
                >
                  <div className="font-mono text-xs font-bold text-[#34d399]">
                    ✦ {REACTIVE_EVENT_MAP[modal.eventId].unlockLabel} ({modal.eventView.unlockLabel})
                  </div>
                  <div className="text-[11px] text-[#cbd5e1]">{REACTIVE_EVENT_MAP[modal.eventId].unlockSummary}</div>
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'faction' })}
                  className="text-left p-2.5 bg-[#1b1526] hover:bg-[#261d36] border border-[#a855f7] cursor-pointer"
                >
                  <div className="font-mono text-xs font-bold text-[#c084fc]">{REACTIVE_EVENT_MAP[modal.eventId].factionLabel}</div>
                  <div className="text-[11px] text-[#cbd5e1]">{REACTIVE_EVENT_MAP[modal.eventId].factionSummary}</div>
                </button>
              </div>
            )}
        </CruciblePanelShell>
      )}
      {showCrucibleBoard && crucible && (
        <CrucibleSeedBoardModal
          crucible={crucible}
          onDispatch={dispatch}
          onClose={() => setShowCrucibleBoard(false)}
        />
      )}
    </>
  );
};
