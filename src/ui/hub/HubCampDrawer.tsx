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
import { isOnlineMode } from '../../systems/localCoop';
import { useModalNav } from '../useGamepadUi';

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
  onOpenLocalCoop: () => void;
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
  onOpenCrucibleBoard, onDispatchDecision, onOpenLocalCoop, onReturnToTitle,
}) => {
  const navRef = useModalNav<HTMLElement>('hub-camp-drawer', onClose);
  const hub = hud.hub;
  if (!hub) return null;

  const activeContracts = hud.rpg?.activeContracts ?? [];
  const dayNumber = Math.max(1, (hub.expeditionsLogged ?? 0) + 1);
  const claimable = hub.claimableContractsCount ?? 0;
  const bed7Active = Boolean(hub.bed7Active);
  const legacyCrucibleBanner = Boolean(hud.decisions?.worldBackbone?.conqueredRegions.includes('crucible_region_1'));
  const showBlessing = Boolean(hud.decisions?.departureBlessingAvailable);
  const crucible = hud.decisions?.worldBackbone?.crucibleEndgame ?? null;

  const links: CampLinkItem[] = [
    { testId: 'hub-open-map-button', label: 'El mapa de Orin', detail: `Acto ${hub.selectedActRoman}: ${hub.selectedActName} y rutas`, accent: true, onClick: onOpenMap },
    { testId: 'hub-open-armory-button', label: 'Armería y equipo', detail: 'Armas, reliquias, sinergias y nodos de oficio', onClick: onOpenArmory },
    { testId: 'hub-open-locker-button', label: 'Taquilla y oficio', detail: 'Oficio, aspecto y memoria silenciosa de arma', onClick: onOpenLocker },
    { testId: 'hub-open-forge-button', label: 'La forja de Korvus', detail: 'Templado de piezas y engarce de runas', onClick: onOpenForge },
    { testId: 'hub-open-name-wall-button', label: 'Muro de nombres', detail: 'Los nombres grabados en la piedra', onClick: onOpenNameWall },
    ...(hub.hasReyesNotebook ? [{ testId: 'hub-open-notebook-button', label: 'Cuaderno de Reyes', detail: 'Hojas sueltas y expediente', onClick: onOpenNotebook }] : []),
    { testId: 'hub-open-contracts-button', label: claimable > 0 ? `Contratos (${claimable})` : 'Contratos', detail: 'Encargos tácticos y facciones de la plaza', accent: claimable > 0, onClick: onOpenContracts },
    { testId: 'hub-open-codex-button', label: 'Códice', detail: 'Registro de hallazgos y archivo de campaña', onClick: onOpenCodex },
    { testId: 'hub-open-infirmary-button', label: 'Enfermería de Mara', detail: bed7Active ? 'La cama siete sigue tibia' : 'Sala de camas y guardia', accent: bed7Active, onClick: onOpenInfirmary },
    ...(hub.brunState === 'desk' ? [{ testId: 'hub-open-brun-desk-button', label: 'Mesa de Brun', detail: 'Registro de suministros de intendencia', onClick: onOpenBrunDesk }] : []),
    ...(isOnlineMode(hud.multiplayerMode) ? [] : [{
      testId: 'hub-open-local-coop-button',
      label: 'Mismo PC (2 jugadores)',
      detail: hud.multiplayerMode === 'local' ? 'Cambiar mandos o seguir en solitario' : 'Alguien más se sienta contigo',
      onClick: onOpenLocalCoop,
    }]),
    { testId: 'hub-return-title-button', label: 'Mesa de Mara', detail: 'Volver al menú principal', onClick: onReturnToTitle },
  ];

  return (
    <div
      data-testid="hub-camp-drawer"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-30 flex flex-col items-end justify-start select-none modal-backdrop-scroll bg-[#05060b]/82"
    >
      <div
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        className="modal-scroll-stage w-full min-h-full flex flex-col items-end justify-start p-3 sm:p-5"
      >
        <aside ref={navRef} data-gamepad-nav-root="true" className="crucible-modal-shell w-full max-w-[440px] my-auto shrink-0 p-4 sm:p-5 text-left flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-3 border-b border-[#2f2d29] pb-3">
            <div className="min-w-0">
              <div className="text-[13px] text-[#c9973e]">
                Amarra · Jornada {dayNumber}{hub.activeRouteLabel ? ` · ${hub.activeRouteLabel}` : ''}
              </div>
              <h2 className="m-0 font-display font-semibold text-xl text-[#ece3cf] leading-tight mt-0.5">
                Campamento
              </h2>
              <div className="text-[13px] text-[#a39e93] mt-0.5">
                Acto {hub.selectedActRoman}: {hub.selectedActName}
              </div>
            </div>
            <button
              type="button"
              data-testid="close-camp-drawer-button"
              onClick={onClose}
              className="y2k-btn-ghost min-w-[44px] min-h-[44px] px-3 text-sm cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>

          <nav aria-label="Servicios de Amarra" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {links.map((item) => (
              <button
                key={item.testId}
                type="button"
                data-testid={item.testId}
                data-pad-first={item === links[0] ? '' : undefined}
                onClick={item.onClick}
                className={`y2k-card min-h-[52px] px-3 py-2 text-left cursor-pointer flex flex-col justify-center ${
                  item.accent ? 'border-[#a47c43]' : ''
                }`}
              >
                <span className="font-display font-semibold text-sm text-[#ece3cf] leading-tight">
                  {item.label}
                </span>
                <span className="text-[13px] text-[#a39e93] leading-snug mt-0.5">{item.detail}</span>
              </button>
            ))}
          </nav>

          {(showBlessing || crucible) && (
            <div className="flex flex-wrap gap-2 pt-2.5 border-t border-[#2f2d29]">
              {showBlessing && (
                <button
                  type="button"
                  data-testid="hub-departure-blessing-button"
                  onClick={() => onDispatchDecision({ kind: 'claim_departure_blessing' })}
                  className="y2k-btn-primary min-h-[44px] px-3 py-1.5 text-sm font-medium cursor-pointer"
                >
                  Bendición de salida
                </button>
              )}
              {crucible && (
                <button
                  type="button"
                  data-testid="hub-open-crucible-board-button"
                  onClick={onOpenCrucibleBoard}
                  className="y2k-btn-ghost min-h-[44px] px-3 py-1.5 border-[#a47c43] text-sm font-medium cursor-pointer"
                >
                  Ensayos del Crisol ({crucible.crucibleLevel})
                </button>
              )}
            </div>
          )}

          {activeContracts.length > 0 && (
            <div className="pt-2.5 border-t border-[#2f2d29] flex flex-col gap-1">
              <div className="text-[13px] text-[#c9973e]">Contratos en curso</div>
              {activeContracts.map((c) => {
                const def = TACTICAL_CONTRACT_MAP[c.contractId];
                if (!def) return null;
                return (
                  <div key={c.contractId} className="flex items-center justify-between gap-2 text-[13px]">
                    <span className={c.completed ? 'text-[#c9973e]' : 'text-[#c7bfae]'}>{def.title}</span>
                    <span className="text-[#a39e93] font-mono-tabular shrink-0">{c.progress}/{c.target}</span>
                  </div>
                );
              })}
            </div>
          )}

          {legacyCrucibleBanner && (
            <div className="pt-2.5 border-t border-[#2f2d29] text-[13px] text-[#c9973e]">
              Estandarte de victoria · Tierras del Crisol conquistadas
            </div>
          )}

          {hud.decisions?.worldBackbone && (
            <div className="pt-2.5 border-t border-[#2f2d29]">
              <HubWorldBackboneBar backbone={hud.decisions.worldBackbone} onDispatch={onDispatchDecision} isGuest={hud.isRemoteClient} />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
