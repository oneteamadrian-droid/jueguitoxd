/**
 * Static Themed Incursion Profiles bound to physical `expedition_portal` InteractableNodes
 * in Region 1 ("Las Tierras del Crisol"). Pure data catalog (zero simulation imports).
 */
import type { BiomeId } from '../core/types';
import type { RunFantasyId } from './runFantasies';

export type IncursionProfileId = 'tide_pit' | 'abyssal_furnace' | 'clockwork_vault';

export interface IncursionProfileDef {
  readonly id: IncursionProfileId;
  readonly name: string;
  readonly subtitle: string;
  readonly biomeId: BiomeId;
  readonly biomeIndex: number;
  readonly floodedArena: boolean;
  readonly phaseGateHazard?: boolean;
  readonly finalBossId?: 'rift_weaver' | 'crucible_architect' | 'aether_sovereign';
  readonly optInRiskPact: boolean;
  readonly boostedFantasies: readonly [RunFantasyId, RunFantasyId];
  readonly draftWeightBonus: number;
  readonly accentColor: string;
}

export const INCURSION_PROFILE_CATALOG: readonly IncursionProfileDef[] = [
  {
    id: 'tide_pit',
    name: 'Fosa de Mareas',
    subtitle: 'Bioma inundado · Jefe final: La Tejedora de Mareas · +30% Conducto/Ciclo MP',
    biomeId: 'ice',
    biomeIndex: 2,
    floodedArena: true,
    finalBossId: 'rift_weaver',
    optInRiskPact: false,
    boostedFantasies: ['status_conduit', 'mp_cycle'],
    draftWeightBonus: 0.3,
    accentColor: '#38bdf8',
  },
  {
    id: 'abyssal_furnace',
    name: 'Horno Abisal',
    subtitle: 'Pacto de Riesgo opcional (×2 Rep) · +30% Purga Térmica/Parry',
    biomeId: 'lava',
    biomeIndex: 1,
    floodedArena: false,
    optInRiskPact: true,
    boostedFantasies: ['overheat_vent', 'parry_riposte'],
    draftWeightBonus: 0.3,
    accentColor: '#f97316',
  },
  {
    id: 'clockwork_vault',
    name: 'Bóveda de Relojería',
    subtitle: 'Puertas de Fase cíclicas · Jefa final: La Soberana del Éter · +30% Rebote/Desplegables',
    biomeId: 'tech',
    biomeIndex: 3,
    floodedArena: false,
    phaseGateHazard: true,
    finalBossId: 'aether_sovereign',
    optInRiskPact: false,
    boostedFantasies: ['ricochet_artillery', 'zone_deployable'],
    draftWeightBonus: 0.3,
    accentColor: '#38bdf8',
  },
] as const;

export const INCURSION_PROFILE_MAP: Readonly<Record<IncursionProfileId, IncursionProfileDef>> = Object.fromEntries(
  INCURSION_PROFILE_CATALOG.map((p) => [p.id, p]),
) as Readonly<Record<IncursionProfileId, IncursionProfileDef>>;

export function isIncursionProfileId(value: string | undefined | null): value is IncursionProfileId {
  return typeof value === 'string' && value in INCURSION_PROFILE_MAP;
}
