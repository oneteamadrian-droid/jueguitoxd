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
    subtitle: d.isHub ? 'Descanso, Armería, Contratos y Sintonía' : `Viaje rápido directo · ${(d.sectorId ?? '').toUpperCase()}`,
  }));

  const content = (
    <div className="flex flex-col gap-2 font-mono text-xs" data-testid="waypoint-fast-travel-panel">
      <div className="y2k-cut-sm p-2 bg-[#0b1320] border border-[#22d3ee]/60 flex items-center justify-between text-[11px]">
        <span className="text-[#7dd3fc] font-bold">✦ Banco Seguro (WorldSaveV2)</span>
        <span className="text-[#f5c469] font-extrabold tabular-nums">◈ {backbone.securedShards} AU</span>
      </div>
      {destinations.map((dest) => (
        <button
          key={dest.id}
          type="button"
          onClick={() => onDispatch({ kind: 'fast_travel', targetId: dest.id })}
          className="y2k-cut-sm text-left p-2.5 bg-[#0f131f] hover:bg-[#192133] border border-[#4e5d73] hover:border-[#c89b54] cursor-pointer transition-colors"
        >
          <div className="font-bold text-[#e5dfd2]">◈ {dest.label}</div>
          <div className="text-[10px] text-[#94a3b8]">{dest.subtitle}</div>
        </button>
      ))}
    </div>
  );

  if (onClose) {
    return (
      <CruciblePanelShell
        testId="waypoint-modal-shell"
        eyebrow="RED DE PUNTOS DE VIAJE // WORLDSAVEV2"
        title="✦ Viaje Rápido"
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
      className="pointer-events-auto y2k-frame crucible-frame border-[#c89b54]/70 px-2.5 py-1.5 font-mono text-[10px] flex flex-col gap-1.5 max-w-[330px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[#7dd3fc] font-bold">
          ◈ MUNDO · {backbone.securedShards} AU · CÓDICE {backbone.codexCount}
        </span>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="px-1.5 py-0.5 bg-[#162033] hover:bg-[#1f2e47] border border-[#38bdf8]/60 text-[#bae6fd] font-bold cursor-pointer"
        >
          {expanded ? 'Ocultar' : 'Armería & Hitos'}
        </button>
      </div>

      {!isGuest && backbone.recoveryEcho && (
        <div className="text-[#fde047] font-bold">
          ✦ Eco pendiente ({backbone.recoveryEcho.sectorId.toUpperCase()}): {backbone.recoveryEcho.shards} AU
        </div>
      )}

      {expanded && (
        <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
          {/* Living Codex Milestones (6 / 14 / 24 / 36) */}
          <div className="flex flex-col gap-0.5">
            <div className="text-[#c9973e] font-bold uppercase">Hitos del Códice Vivo (Variedad)</div>
            {LIVING_CODEX_MILESTONES.map((m) => {
              const unlocked = backbone.unlockedMilestoneIds.includes(m.id);
              return (
                <div key={m.id} className={unlocked ? 'text-[#34d399]' : 'text-[#64748b]'}>
                  {unlocked ? '✓' : '○'} [{m.threshold}] {m.title}
                </div>
              );
            })}
          </div>

          {/* Hub Attunement (Milestone 14) */}
          {attunementUnlocked && (
            <div className="flex flex-col gap-1">
              <div className="text-[#38bdf8] font-bold">Sintonía de Amarra (1.er borrador):</div>
              <div className="flex flex-wrap gap-1">
                {ALL_RUN_FANTASY_IDS.map((fId) => {
                  const active = backbone.hubAttunementTag === fId;
                  return (
                    <button
                      key={fId}
                      type="button"
                      onClick={() => onDispatch({ kind: 'set_hub_attunement', tag: active ? undefined : fId })}
                      className={`px-1.5 py-0.5 border text-[9px] cursor-pointer ${active ? 'border-[#fde047] bg-[#262010] text-[#fde047]' : 'border-white/15 text-[#cbd5e1]'}`}
                    >
                      {RUN_FANTASY_MAP[fId].glyph} {RUN_FANTASY_MAP[fId].name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Hub Armory: Mastered Weapons */}
          {backbone.masteredWeapons.length > 0 && (
            <div className="flex flex-col gap-1">
              <div className="text-[#fbbf24] font-bold">Armería · Armas Dominadas:</div>
              <div className="flex flex-wrap gap-1">
                {backbone.masteredWeapons.map((wId) => (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => onDispatch({ kind: 'equip_mastered_weapon', weaponId: wId })}
                    className="px-1.5 py-0.5 bg-[#1b170b] hover:bg-[#2a2412] border border-[#fbbf24]/70 text-[#fde047] text-[9px] cursor-pointer"
                  >
                    ⚒ {WEAPON_META_MAP[wId]?.name ?? wId}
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
              className="y2k-btn-primary px-2 py-1 text-[10px] font-bold cursor-pointer"
            >
              ✦ Alijo de Contrabando ({backbone.smuggledStashCostShards ?? HUB_SMUGGLED_STASH_COST_SHARDS} AU · Doble Fantasía)
            </button>
          )}
        </div>
      )}
    </div>
  );
};
