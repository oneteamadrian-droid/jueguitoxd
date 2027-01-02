/**
 * Compact UI Components for the Persistent ARPG World Backbone (offloading App.tsx):
 * - `WaypointFastTravelModal`: compact fast-travel selector across discovered Waypoints + Hub
 * - `HubWorldBackboneBar`: secured shards, Recovery Echo indicator, Living Codex Milestones (6/14/24/36),
 *   Hub Attunement Fantasy tag selector (>= 14), Mastered Weapons Armory equip, and Smuggled Stash (>= 36).
 */
import React, { useState } from 'react';
import type { DecisionActionPayload } from '../../core/controller/controllerDecisions';
import {
  HUB_SMUGGLED_STASH_COST_SHARDS,
  HUB_WAYPOINT_ID,
  LIVING_CODEX_MILESTONES,
  WORLD_WAYPOINTS,
  type HudWorldBackboneSnapshot,
} from '../../core/save/worldSaveTypes';
import { ALL_RUN_FANTASY_IDS, RUN_FANTASY_MAP } from '../../data/runFantasies';
import { WEAPON_META_MAP } from '../../data/weapons';
import { CruciblePanelShell } from '../CruciblePanelShell';

interface WaypointFastTravelModalProps {
  backbone: HudWorldBackboneSnapshot;
  onDispatch: (action: DecisionActionPayload) => void;
  onClose?: () => void;
}

export const WaypointFastTravelModal: React.FC<WaypointFastTravelModalProps> = ({ backbone, onDispatch, onClose }) => {
  const rawDestinations = backbone.fastTravelDestinations ?? [
    { id: HUB_WAYPOINT_ID, label: 'Amarra · Santuario Central', isHub: true },
    ...WORLD_WAYPOINTS.filter((w) => backbone.discoveredWaypoints.includes(w.id)).map((w) => ({
      id: w.id,
      label: w.label,
      isHub: false,
      sectorId: w.sectorId,
    })),
  ];
  const destinations = rawDestinations.map((d) => ({
    id: d.id,
    label: d.label,
    subtitle: d.isHub ? 'Descanso, armería, contratos y sintonía' : `Viaje rápido directo${d.sectorId ? ` · ${d.sectorId}` : ''}`,
  }));

  const content = (
    <div className="flex flex-col gap-2 text-sm" data-testid="waypoint-fast-travel-panel">
      <div className="y2k-cut-sm px-3 py-2 bg-[#131416] border border-[#2f2d29] flex items-center justify-between text-[13px]">
        <span className="text-[#c7bfae] font-medium">Banco seguro</span>
        <span className="text-[#c9973e] font-semibold tabular-nums">{backbone.securedShards} fragmentos</span>
      </div>
      {destinations.map((dest) => (
        <button
          key={dest.id}
          type="button"
          onClick={() => onDispatch({ kind: 'fast_travel', targetId: dest.id })}
          className="y2k-cut-sm min-h-[44px] text-left p-2.5 bg-[#131416] hover:bg-[#1a1a1b] border border-[#2f2d29] hover:border-[#a47c43] cursor-pointer transition-colors"
        >
          <div className="font-semibold text-[#ece3cf]">{dest.label}</div>
          <div className="text-[13px] text-[#a39e93]">{dest.subtitle}</div>
        </button>
      ))}
    </div>
  );

  if (onClose) {
    return (
      <CruciblePanelShell
        testId="waypoint-modal-shell"
        eyebrow="Red de viaje rápido"
        title="Viaje rápido"
        accent="cyan"
        onClose={onClose}
      >
        {content}
      </CruciblePanelShell>
    );
  }
  return content;
};

interface HubWorldBackboneBarProps {
  backbone?: HudWorldBackboneSnapshot;
  onDispatch: (action: DecisionActionPayload) => void;
  /** A guest brings the weapons they have mastered; what Amarra keeps is of whoever leads the campaign. */
  isGuest?: boolean;
}

export const HubWorldBackboneBar: React.FC<HubWorldBackboneBarProps> = ({ backbone, onDispatch, isGuest = false }) => {
  const [expanded, setExpanded] = useState(false);
  if (!backbone) return null;

  const attunementUnlocked = !isGuest && backbone.unlockedMilestoneIds.includes('hub_attunement');
  const stashUnlocked = !isGuest && backbone.unlockedMilestoneIds.includes('hub_smuggled_stash');

  return (
    <div
      data-testid="hub-world-backbone-bar"
      className="pointer-events-auto crucible-frame border-[#3a352c] px-3 py-2 text-[13px] flex flex-col gap-2 max-w-[380px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[#ece3cf] font-semibold tabular-nums">
          Amarra · {backbone.securedShards} fragmentos · Códice {backbone.codexCount}
        </span>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="y2k-btn-ghost px-2.5 py-1 text-[13px] font-medium cursor-pointer"
        >
          {expanded ? 'Ocultar' : 'Armería e hitos'}
        </button>
      </div>

      {!isGuest && backbone.recoveryEcho && (
        <div className="text-[#c9973e] font-semibold tabular-nums">
          Eco pendiente ({backbone.recoveryEcho.sectorId}): {backbone.recoveryEcho.shards} fragmentos
        </div>
      )}

      {expanded && (
        <div className="flex flex-col gap-2.5 pt-2 border-t border-[#2f2d29]">
          {/* Living Codex Milestones (6 / 14 / 24 / 36) */}
          <div className="flex flex-col gap-1">
            <div className="text-[#a58a5c] font-semibold">Hitos del códice</div>
            {LIVING_CODEX_MILESTONES.map((m) => {
              const unlocked = backbone.unlockedMilestoneIds.includes(m.id);
              return (
                <div key={m.id} className={unlocked ? 'text-[#c9973e]' : 'text-[#a39e93]'}>
                  {unlocked ? 'Completado' : 'Pendiente'} · {m.threshold}: {m.title}
                </div>
              );
            })}
          </div>

          {/* Hub Attunement (Milestone 14) */}
          {attunementUnlocked && (
            <div className="flex flex-col gap-1.5 border-t border-[#2f2d29] pt-2">
              <div className="text-[#c7bfae] font-semibold">Sintonía de Amarra (primer borrador):</div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_RUN_FANTASY_IDS.map((fId) => {
                  const active = backbone.hubAttunementTag === fId;
                  return (
                    <button
                      key={fId}
                      type="button"
                      onClick={() => onDispatch({ kind: 'set_hub_attunement', tag: active ? undefined : fId })}
                      className={`px-2 py-1 border text-[13px] cursor-pointer ${
                        active
                          ? 'border-[#a47c43] bg-[#1a1a1b] text-[#c9973e] font-semibold'
                          : 'border-[#2f2d29] bg-[#131416] text-[#c7bfae] hover:bg-[#1a1a1b]'
                      }`}
                    >
                      {RUN_FANTASY_MAP[fId].name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Hub Armory: Mastered Weapons */}
          {backbone.masteredWeapons.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-[#2f2d29] pt-2">
              <div className="text-[#a58a5c] font-semibold">Armería · Armas dominadas:</div>
              <div className="flex flex-wrap gap-1.5">
                {backbone.masteredWeapons.map((wId) => (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => onDispatch({ kind: 'equip_mastered_weapon', weaponId: wId })}
                    className="px-2.5 py-1 bg-[#131416] hover:bg-[#1a1a1b] border border-[#a47c43] text-[#c9973e] text-[13px] cursor-pointer"
                  >
                    {WEAPON_META_MAP[wId]?.name ?? wId}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Smuggled Stash (Milestone 36) */}
          {stashUnlocked && (
            <button
              type="button"
              onClick={() => onDispatch({ kind: 'buy_smuggled_stash' })}
              className="y2k-btn-primary min-h-[44px] px-3 py-1.5 text-[13px] font-semibold cursor-pointer"
            >
              Alijo de contrabando ({backbone.smuggledStashCostShards ?? HUB_SMUGGLED_STASH_COST_SHARDS} fragmentos · doble fantasía)
            </button>
          )}
        </div>
      )}
    </div>
  );
};
