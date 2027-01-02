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
import { useModalNav } from '../useGamepadUi';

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
  // Nobody walks away from the gate: it is answered, not closed.
  const gateRef = useModalNav('decision-modal-squad_breach', () => undefined, { enabled: isCompuertaModal && !modal?.readOnlyForGuest });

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
            ref={gateRef}
            data-gamepad-nav-root="true"
            className="pointer-events-auto w-full max-w-[640px] border p-4 sm:p-5 flex flex-col gap-3 shadow-2xl"
            style={{
              backgroundColor: `${FIGURE_HEX.hollow}f2`,
              borderColor: `${ACT1_LAMP_AMBER_HEX}88`,
              color: UI_ROLE_HEX,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: `${palette.ui}24` }}>
              <span className="text-[13px] font-semibold" style={{ color: ACT1_LAMP_AMBER_HEX }}>
                {GATE_SCENE_TEXTS.eyebrow}
              </span>
              <span className="text-[13px]" style={{ color: breachAlly.accentColor }}>
                {breachAlly.name} · {breachAlly.role}
              </span>
            </div>

            <div className="flex flex-col gap-1.5 text-sm leading-snug">
              <p className="m-0 text-[13px]" style={{ color: ACT1_LAMP_AMBER_HEX }}>
                {GATE_SCENE_TEXTS.kaelSpeaker} (radio): «{modal.readOnlyForGuest ? (modal.kaelLine || GATE_SCENE_TEXTS.kaelOrderBeat1) : GATE_SCENE_TEXTS.kaelOrderBeat1}»
              </p>
              {!modal.readOnlyForGuest && kaelBeat2Visible && (
                <p className="m-0 text-[13px] font-semibold" style={{ color: UI_ROLE_HEX }}>
                  {GATE_SCENE_TEXTS.kaelSpeaker} (radio): «{GATE_SCENE_TEXTS.kaelOrderBeat2}»
                </p>
              )}
              <p className="m-0 text-[13px] opacity-85">
                {GATE_SCENE_TEXTS.standoffContext(breachAlly.name, breachAlly.role)}
              </p>
            </div>

            {modal.readOnlyForGuest ? (
              <div
                data-testid="squad-breach-guest-wait"
                className="px-3 py-2.5 border text-sm text-center"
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
                  className="min-h-[44px] text-left px-3 py-2.5 border cursor-pointer transition-opacity hover:opacity-100 opacity-95"
                  style={{
                    backgroundColor: `${palette.world}e6`,
                    borderColor: `${PLAYER_THREAT_HEX}99`,
                  }}
                >
                  <div className="text-sm font-semibold" style={{ color: UI_ROLE_HEX }}>
                    {GATE_SCENE_TEXTS.closeLabel}
                  </div>
                  <div className="text-[13px] opacity-80 mt-0.5">
                    {GATE_SCENE_TEXTS.closeDesc(breachAlly.name)}
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="squad-breach-preserve-btn"
                  onClick={() => dispatch({ kind: 'resolve_squad_breach', choice: 'preserve' })}
                  className="min-h-[44px] text-left px-3 py-2.5 border cursor-pointer transition-opacity hover:opacity-100 opacity-95"
                  style={{
                    backgroundColor: `${palette.world}e6`,
                    borderColor: `${breachAlly.accentColor}99`,
                  }}
                >
                  <div className="text-sm font-semibold" style={{ color: breachAlly.accentColor }}>
                    {GATE_SCENE_TEXTS.holdLabel}
                  </div>
                  <div className="text-[13px] opacity-80 mt-0.5">
                    {GATE_SCENE_TEXTS.holdDesc(breachAlly.name)}
                  </div>
                </button>

                {modal.batteriesExit && (
                  <button
                    type="button"
                    data-testid="squad-breach-batteries-btn"
                    onClick={() => dispatch({ kind: 'resolve_squad_breach', choice: 'batteries' })}
                    className="min-h-[44px] text-left px-3 py-2.5 border cursor-pointer transition-opacity hover:opacity-100 opacity-95"
                    style={{
                      backgroundColor: `${palette.world}e6`,
                      borderColor: `${ACT1_LAMP_AMBER_HEX}cc`,
                    }}
                  >
                    <div className="text-sm font-semibold" style={{ color: ACT1_LAMP_AMBER_HEX }}>
                      {GATE_SCENE_TEXTS.batteriesLabel}
                    </div>
                    <div className="text-[13px] opacity-80 mt-0.5">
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
              ? 'Sacrificio y apuesta'
              : modal.kind === 'camp_forge'
                ? decisions.forgeUsesRemaining === 1
                  ? '1 uso restante'
                  : `${decisions.forgeUsesRemaining} usos restantes`
                : modal.kind === 'risk_pact'
                  ? 'Pacto opcional'
                  : modal.kind === 'waypoint'
                    ? 'Red de viaje rápido'
                    : 'Encuentro'
          }
          title={
            <>
              {modal.kind === 'shrine' && 'Santuario de sacrificio'}
              {modal.kind === 'camp_forge' && 'Forja de campaña'}
              {modal.kind === 'risk_pact' && (modal.incursionProfile ? `Incursión: ${INCURSION_PROFILE_MAP[modal.incursionProfile].name}` : 'Pacto de riesgo')}
              {modal.kind === 'waypoint' && 'Punto de viaje rápido'}
              {modal.kind === 'reactive_event' && modal.eventId && REACTIVE_EVENT_MAP[modal.eventId].title}
            </>
          }
          onClose={() => dispatch({ kind: 'close_modal' })}
        >

            {modal.vote && (
              <div className="px-3 py-1.5 bg-[#131416] border border-[#a47c43] text-[13px] text-[#c9973e] tabular-nums">
                Voto grupal activo · {modal.vote.timerSec.toFixed(1)} s restantes ({modal.vote.castCount} votos)
              </div>
            )}

            {/* Sacrifice Shrine + Wager Altar */}
            {modal.kind === 'shrine' && (
              <div className="flex flex-col gap-2">
                {decisions.worldBackbone?.shrineFreePactAvailable && (
                  <div className="px-3 py-1.5 bg-[#131416] border border-[#a47c43] text-[13px] text-[#c9973e]">
                    Hito del códice (24): el próximo pacto de sacrificio no reduce tu vida máxima.
                  </div>
                )}
                {SACRIFICE_PACTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => dispatch({ kind: 'vote_or_pick', optionId: p.id })}
                    className="min-h-[44px] text-left p-3 bg-[#131416] hover:bg-[#1a1a1b] border cursor-pointer transition-colors"
                    style={{ borderColor: p.accentColor }}
                  >
                    <div className="text-sm font-semibold" style={{ color: p.accentColor }}>
                      {p.name} ({p.durationStages} {p.durationStages === 1 ? 'etapa' : 'etapas'})
                    </div>
                    <div className="text-[13px] text-[#c9973e] border-l-2 border-[#a47c43] pl-2 mt-1">{p.benefit}</div>
                    <div className="text-[13px] text-[#d9776c] border-l-2 border-[#d9776c] pl-2 mt-1">Coste: {p.cost}</div>
                  </button>
                ))}
                {modal.wagerPreview && (
                  <button
                    type="button"
                    onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'wager_ambush' })}
                    className="min-h-[44px] text-left p-3 bg-[#131416] hover:bg-[#1a1a1b] border border-[#a47c43] cursor-pointer transition-colors"
                  >
                    <div className="text-sm font-semibold text-[#c9973e]">
                      Altar de apuesta · Premio: {modal.wagerPreview.title}
                    </div>
                    <div className="text-[13px] text-[#c7bfae] mt-0.5">{modal.wagerPreview.subtitle}</div>
                  </button>
                )}
              </div>
            )}

            {/* Mid-Run Camp Forge */}
            {modal.kind === 'camp_forge' && (
              <div className="flex flex-col gap-3 text-[13px]">
                {decisions.worldBackbone?.forgeFreeRerollAvailable && (
                  <button
                    type="button"
                    onClick={() => dispatch({ kind: 'forge_free_reroll' })}
                    className="min-h-[44px] px-3 py-1.5 bg-[#131416] hover:bg-[#1a1a1b] border border-[#a47c43] text-[#c9973e] font-semibold text-[13px] cursor-pointer"
                  >
                    Tirada gratuita del códice (una por visita)
                  </button>
                )}
                {decisions.pendingMeltDraft && decisions.pendingMeltDraft.length > 0 ? (
                  <div className="flex flex-col gap-2">
                    <div className="text-[#c9973e] font-semibold text-sm">Elige una reliquia fundida:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {decisions.pendingMeltDraft.map((rid) => (
                        <button
                          key={rid}
                          type="button"
                          onClick={() => dispatch({ kind: 'forge_pick_melted', relicId: rid })}
                          className="min-h-[44px] p-2.5 bg-[#131416] hover:bg-[#1a1a1b] border border-[#a47c43] text-left cursor-pointer"
                        >
                          <div className="font-semibold text-[#ece3cf]">{RELIC_MAP[rid]?.name ?? rid}</div>
                          <div className="text-[13px] text-[#c7bfae] mt-0.5">{RELIC_MAP[rid]?.shortDesc}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-2">
                      <div className="font-semibold text-sm text-[#ece3cf]">1. Templar identidad ({WEAPON_META_MAP[activeWeapon]?.name ?? activeWeapon})</div>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_RUN_FANTASY_IDS.map((fId) => (
                          <button
                            key={fId}
                            type="button"
                            onClick={() => setSelectedTag(fId)}
                            className={`px-2.5 py-1 border text-[13px] cursor-pointer ${
                              selectedTag === fId
                                ? 'border-[#a47c43] bg-[#1a1a1b] text-[#c9973e] font-semibold'
                                : 'border-[#2f2d29] bg-[#131416] text-[#c7bfae] hover:bg-[#1a1a1b]'
                            }`}
                          >
                            {RUN_FANTASY_MAP[fId].name}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={decisions.forgeUsesRemaining <= 0}
                        onClick={() => dispatch({ kind: 'forge_templar', weaponId: activeWeapon, newTag: selectedTag })}
                        className="y2k-btn-primary min-h-[44px] px-3 py-1.5 text-sm font-semibold cursor-pointer disabled:opacity-40"
                      >
                        Aplicar segunda etiqueta: {RUN_FANTASY_MAP[selectedTag].name}
                      </button>
                    </div>

                    <div className="border-t border-[#2f2d29] pt-3 flex flex-col gap-2">
                      <div className="font-semibold text-sm text-[#ece3cf]">2. Modulador táctico</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {TACTICAL_MODULATORS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            disabled={decisions.forgeUsesRemaining <= 0}
                            onClick={() => dispatch({ kind: 'forge_modulator', modulatorId: m.id })}
                            className="min-h-[44px] p-2.5 bg-[#131416] hover:bg-[#1a1a1b] border border-[#3a352c] hover:border-[#a47c43] text-left cursor-pointer disabled:opacity-40"
                          >
                            <div className="font-semibold text-[#ece3cf]">{m.name}</div>
                            <div className="text-[13px] text-[#c9973e] mt-0.5">{m.upside}</div>
                            <div className="text-[13px] text-[#d9776c]">{m.downside}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-[#2f2d29] pt-3 flex flex-col gap-2">
                      <div className="font-semibold text-sm text-[#d9776c]">3. Fundir reliquia (destruye una y elige entre tres)</div>
                      <div className="flex flex-wrap gap-1.5">
                        {decisions.spareRelicIds.length === 0 && (
                          <span className="text-[13px] text-[#a39e93]">No tienes reliquias sobrantes para fundir.</span>
                        )}
                        {decisions.spareRelicIds.map((rid) => (
                          <button
                            key={rid}
                            type="button"
                            disabled={decisions.forgeUsesRemaining <= 0}
                            onClick={() => dispatch({ kind: 'forge_melt', relicId: rid })}
                            className="min-h-[44px] px-3 py-1.5 bg-[#131416] hover:bg-[#1a1a1b] border border-[#d9776c]/60 text-[13px] text-[#ece3cf] cursor-pointer disabled:opacity-40"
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
                    className="p-2.5 bg-[#131416] border text-[13px]"
                    style={{ borderColor: INCURSION_PROFILE_MAP[modal.incursionProfile].accentColor }}
                  >
                    <div className="font-semibold text-sm" style={{ color: INCURSION_PROFILE_MAP[modal.incursionProfile].accentColor }}>
                      {INCURSION_PROFILE_MAP[modal.incursionProfile].name}
                    </div>
                    <div className="text-[#c7bfae] text-[13px] mt-0.5">
                      {INCURSION_PROFILE_MAP[modal.incursionProfile].subtitle}
                    </div>
                  </div>
                )}
                {crucible && (
                  <div className="p-2.5 bg-[#131416] border border-[#3a352c] flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div>
                      <span className="text-[#c9973e] font-semibold tabular-nums">
                        Crisol {crucible.crucibleLevel}/{crucible.maxSelectableLevel} · Presión {crucible.riftPressure}/5
                      </span>
                      <div className="text-[#a39e93]">Semilla: {crucible.seedCode}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCrucibleBoard(true)}
                      className="y2k-btn-ghost min-h-[44px] px-3 py-1.5 text-[13px] font-semibold cursor-pointer"
                    >
                      Crisol y semilla
                    </button>
                  </div>
                )}
                {RISK_PACTS.map((rp) => (
                  <button
                    key={rp.id}
                    type="button"
                    onClick={() => dispatch({ kind: 'vote_or_pick', optionId: rp.id })}
                    className="min-h-[44px] text-left p-3 bg-[#131416] hover:bg-[#1a1a1b] border cursor-pointer transition-colors"
                    style={{ borderColor: rp.accentColor }}
                  >
                    <div className="text-sm font-semibold" style={{ color: rp.accentColor }}>
                      {rp.name}
                    </div>
                    <div className="text-[13px] text-[#d9776c] border-l-2 border-[#d9776c] pl-2 mt-1">{rp.ruleEffect}</div>
                    <div className="text-[13px] text-[#c9973e] border-l-2 border-[#a47c43] pl-2 mt-1">{rp.payoffSummary}</div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'none' })}
                  className="y2k-btn-ghost min-h-[44px] px-3 py-2 text-sm cursor-pointer"
                >
                  Partir sin pacto de riesgo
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
                <p className="text-sm text-[#c7bfae] whitespace-pre-line m-0">{REACTIVE_EVENT_MAP[modal.eventId].prompt}</p>
                <button
                  type="button"
                  onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'base' })}
                  className="min-h-[44px] text-left p-3 bg-[#131416] hover:bg-[#1a1a1b] border border-[#3a352c] cursor-pointer"
                >
                  <div className="text-sm font-semibold text-[#ece3cf]">{REACTIVE_EVENT_MAP[modal.eventId].baseLabel}</div>
                  <div className="text-[13px] text-[#c7bfae] mt-0.5">{REACTIVE_EVENT_MAP[modal.eventId].baseSummary}</div>
                </button>
                <button
                  type="button"
                  disabled={!modal.eventView.unlockAvailable}
                  onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'unlock' })}
                  className="min-h-[44px] text-left p-3 bg-[#131416] hover:bg-[#1a1a1b] border border-[#a47c43] cursor-pointer disabled:opacity-45"
                >
                  <div className="text-sm font-semibold text-[#c9973e]">
                    {REACTIVE_EVENT_MAP[modal.eventId].unlockLabel} ({modal.eventView.unlockLabel})
                  </div>
                  <div className="text-[13px] text-[#c7bfae] mt-0.5">{REACTIVE_EVENT_MAP[modal.eventId].unlockSummary}</div>
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ kind: 'vote_or_pick', optionId: 'faction' })}
                  className="min-h-[44px] text-left p-3 bg-[#131416] hover:bg-[#1a1a1b] border border-[#3a352c] hover:border-[#a47c43] cursor-pointer"
                >
                  <div className="text-sm font-semibold text-[#a58a5c]">{REACTIVE_EVENT_MAP[modal.eventId].factionLabel}</div>
                  <div className="text-[13px] text-[#c7bfae] mt-0.5">{REACTIVE_EVENT_MAP[modal.eventId].factionSummary}</div>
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
