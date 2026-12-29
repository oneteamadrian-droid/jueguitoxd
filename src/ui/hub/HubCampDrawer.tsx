/**
 * Quiet matte Campamento drawer for Amarra (`Tab` / pause / corner button).
 * Houses all camp services without crowding the open plaza: Campaign Map, Armory & Gear
 * (weapons, relics, synergies, skill nodes), Locker, Korvus's Forge (runes), Name Wall,
 * Reyes's Notebook, Contracts, Codex, Mara's Infirmary, Brun's Desk, and Title table.
 * Zero direct simulation or storage mutations — every action flows through callbacks / GameController.
 */
import React from 'react';
import type { DecisionActionPayload } from '../../core/controller/controllerDecisions';
import type { HudSnapshot } from '../../core/types';
import { TACTICAL_CONTRACT_MAP } from '../../data/factionContracts';
import { HubWorldBackboneBar } from '../hud/WorldBackboneModals';

interface HubCampDrawerProps {
  hud: HudSnapshot;
  onClose: () => void;
  onOpenMap: () => void;
  onOpenArmory: () => void;
  onOpenLocker: () => void;
  onOpenForge: () => void;
  onOpenNameWall: () => void;
  onOpenNotebook: () => void;
  onOpenContracts: () => void;
  onOpenCodex: () => void;
  onOpenInfirmary: () => void;
  onOpenBrunDesk: () => void;
  onOpenCrucibleBoard: () => void;
  onDispatchDecision: (action: DecisionActionPayload) => void;
  onReturnToTitle: () => void;
}

interface CampLinkItem {
  readonly testId: string;
  readonly label: string;
  readonly detail: string;
  readonly accent?: boolean;
  readonly onClick: () => void;
}

export const HubCampDrawer: React.FC<HubCampDrawerProps> = ({
  hud, onClose, onOpenMap, onOpenArmory, onOpenLocker, onOpenForge, onOpenNameWall,
  onOpenNotebook, onOpenContracts, onOpenCodex, onOpenInfirmary, onOpenBrunDesk,
  onOpenCrucibleBoard, onDispatchDecision, onReturnToTitle,
}) => {
  const hub = hud.hub;
  if (!hub) return null;

  const activeContracts = hud.rpg?.activeContracts ?? [];
  const dayNumber = Math.max(1, (hub.expeditionsLogged ?? 0) + 1);
  const claimable = hub.claimableContractsCount ?? 0;
  const bed7Active = Boolean(hub.bed7Active);
  const legacyCrucibleBanner = Boolean(hud.decisions?.worldBackbone?.conqueredRegions.includes('crucible_region_1'));
  const showBlessing = !hud.isRemoteClient && Boolean(hud.decisions?.departureBlessingAvailable);
  const crucible = hud.decisions?.worldBackbone?.crucibleEndgame ?? null;

  const links: CampLinkItem[] = [
    { testId: 'hub-open-map-button', label: 'Mapa de Campaña', detail: `Acto ${hub.selectedActRoman}: ${hub.selectedActName} y rutas`, accent: true, onClick: onOpenMap },
    { testId: 'hub-open-armory-button', label: 'Armería y Equipo', detail: 'Armas, reliquias, sinergias y nodos de oficio', onClick: onOpenArmory },
    { testId: 'hub-open-locker-button', label: 'Taquilla y Oficio', detail: 'Oficio, aspecto y memoria silenciosa de arma', onClick: onOpenLocker },
    { testId: 'hub-open-forge-button', label: 'Forja de Korvus', detail: 'Templado de piezas y engarce de runas', onClick: onOpenForge },
    { testId: 'hub-open-name-wall-button', label: 'Muro de Nombres', detail: 'Los nombres grabados en la piedra', onClick: onOpenNameWall },
    ...(hub.hasReyesNotebook ? [{ testId: 'hub-open-notebook-button', label: 'Cuaderno de Reyes', detail: 'Hojas sueltas y expediente', onClick: onOpenNotebook }] : []),
    { testId: 'hub-open-contracts-button', label: claimable > 0 ? `Contratos (${claimable})` : 'Contratos', detail: 'Encargos tácticos y facciones de la plaza', accent: claimable > 0, onClick: onOpenContracts },
    { testId: 'hub-open-codex-button', label: 'Códice', detail: 'Registro de hallazgos y archivo de campaña', onClick: onOpenCodex },
    { testId: 'hub-open-infirmary-button', label: 'Enfermería de Mara', detail: bed7Active ? 'La cama siete sigue tibia' : 'Sala de camas y guardia', accent: bed7Active, onClick: onOpenInfirmary },
    ...(hub.brunState === 'desk' ? [{ testId: 'hub-open-brun-desk-button', label: 'Mesa de Brun', detail: 'Registro de suministros de intendencia', onClick: onOpenBrunDesk }] : []),
    { testId: 'hub-return-title-button', label: 'Mesa de Mara (Título)', detail: 'Volver a la mesa principal', onClick: onReturnToTitle },
  ];

  return (
    <div
      data-testid="hub-camp-drawer"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-30 flex flex-col items-end justify-start select-none modal-backdrop-scroll bg-[#07090d]/82"
    >
      <div
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        className="modal-scroll-stage w-full min-h-full flex flex-col items-end justify-start p-3 sm:p-5"
      >
        <aside className="w-full max-w-[440px] my-auto shrink-0 bg-[#101318] border border-[#343a46] border-l-2 border-l-[#e09f3e] p-4 sm:p-5 text-left flex flex-col gap-3.5 shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-[#252a34] pb-3">
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#e09f3e]">
                Amarra · Jornada {dayNumber}{hub.activeRouteLabel ? ` · ${hub.activeRouteLabel}` : ''}
              </div>
              <h2 className="font-display font-bold text-lg sm:text-xl uppercase tracking-[0.05em] text-[#e5dfd2] leading-tight mt-0.5">
                Campamento
              </h2>
              <div className="font-mono text-[11px] text-[#9a958b] mt-0.5">
                Acto {hub.selectedActRoman}: {hub.selectedActName}
              </div>
            </div>
            <button
              type="button"
              data-testid="close-camp-drawer-button"
              onClick={onClose}
              className="min-h-[44px] px-3 py-1.5 bg-[#171b23] hover:bg-[#1f2530] border border-[#3a414f] text-[#d6d0c4] font-mono text-xs uppercase tracking-[0.1em] cursor-pointer shrink-0"
            >
              Cerrar [Esc]
            </button>
          </div>

          <nav aria-label="Servicios de Amarra" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {links.map((item) => (
              <button
                key={item.testId}
                type="button"
                data-testid={item.testId}
                onClick={item.onClick}
                className={`min-h-[52px] px-3 py-2 text-left bg-[#141821] hover:bg-[#1b202c] border transition-colors cursor-pointer flex flex-col justify-center ${
                  item.accent ? 'border-[#e09f3e]/80' : 'border-[#2c323e] hover:border-[#c9973e]/70'
                }`}
              >
                <span className="font-display font-bold text-xs uppercase tracking-[0.06em] text-[#e5dfd2] leading-tight">
                  {item.label}
                </span>
                <span className="font-mono text-[10px] text-[#9a958b] leading-snug mt-0.5">{item.detail}</span>
              </button>
            ))}
          </nav>

          {(showBlessing || crucible) && (
            <div className="flex flex-wrap gap-2 pt-1 border-t border-[#252a34]">
              {showBlessing && (
                <button
                  type="button"
                  data-testid="hub-departure-blessing-button"
                  onClick={() => onDispatchDecision({ kind: 'claim_departure_blessing' })}
                  className="min-h-[44px] px-3 py-1.5 bg-[#1d170c] hover:bg-[#282011] border border-[#e09f3e] text-[#f3cf86] font-mono text-[11px] font-bold uppercase cursor-pointer"
                >
                  Bendición de salida
                </button>
              )}
              {crucible && (
                <button
                  type="button"
                  data-testid="hub-open-crucible-board-button"
                  onClick={onOpenCrucibleBoard}
                  className="min-h-[44px] px-3 py-1.5 bg-[#171420] hover:bg-[#221c30] border border-[#8e74a8] text-[#dfd5ea] font-mono text-[11px] font-bold uppercase cursor-pointer"
                >
                  Ensayos del Crisol ({crucible.crucibleLevel})
                </button>
              )}
            </div>
          )}

          {activeContracts.length > 0 && (
            <div className="bg-[#0d1016] border border-[#272c37] px-3 py-2 flex flex-col gap-1">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#c9973e]">Contratos en curso</div>
              {activeContracts.map((c) => {
                const def = TACTICAL_CONTRACT_MAP[c.contractId];
                if (!def) return null;
                return (
                  <div key={c.contractId} className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className={c.completed ? 'text-[#e09f3e] truncate' : 'text-[#d5d0c4] truncate'}>{def.title}</span>
                    <span className="text-[#9a958b] tabular-nums shrink-0">{c.progress}/{c.target}</span>
                  </div>
                );
              })}
            </div>
          )}

          {legacyCrucibleBanner && (
            <div className="bg-[#1b160c] border border-[#c9973e]/70 px-3 py-1.5 font-mono text-[10px] text-[#e8c67c]">
              ESTANDARTE DE VICTORIA · LAS TIERRAS DEL CRISOL CONQUISTADAS
            </div>
          )}

          {!hud.isRemoteClient && hud.decisions?.worldBackbone && (
            <div className="pt-1 border-t border-[#252a34]">
              <HubWorldBackboneBar backbone={hud.decisions.worldBackbone} onDispatch={onDispatchDecision} />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
