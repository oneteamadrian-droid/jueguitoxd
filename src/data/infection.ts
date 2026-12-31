/**
 * How badly the Rift puts bodies together, act by act (`docs/design/DIRECCION.md`, "La infección avanza con la
 * historia"). It does not spread by touch and it does not think: it records the same operation again, over whoever is
 * near, and each copy is worse than the last.
 */
import { isDescentRoom } from './descent';
import { INTERLUDE_REFUGES, type InterludeRegionId } from './interludes';

export const INFECTION_PHASES = ['reciente', 'mal_montado', 'fundido', 'monton'] as const;
export type InfectionPhase = 1 | 2 | 3 | 4;

/** What a Levantado is made of. */
export interface LevantadoInfection {
  readonly phase: InfectionPhase;
  /** Ids of the other bodies that got up inside this one. */
  readonly fused: readonly number[];
}

export interface RegionInfection {
  readonly phase: InfectionPhase;
  /** Share of the rooms already one phase ahead of the act. */
  readonly aheadShare: number;
  /** Share of the fighting rooms where a dead soldier gets up. Act 1 asks its front instead. */
  readonly riftShare: number;
}

export const REGION_INFECTION: Readonly<Record<'bastionAct1' | 'crucible_region_1' | 'voltaic_sanctum_2' | 'cenizasAct4' | 'tronoAct5' | InterludeRegionId, RegionInfection>> = {
  bastionAct1: { phase: 1, aheadShare: 0.2, riftShare: 0 },
  crucible_region_1: { phase: 2, aheadShare: 0.25, riftShare: 0.5 },
  voltaic_sanctum_2: { phase: 3, aheadShare: 0, riftShare: 0.65 },
  cenizasAct4: { phase: 4, aheadShare: 0, riftShare: 0.85 },
  tronoAct5: { phase: 4, aheadShare: 0, riftShare: 1 },
  // Between acts, each as far along as the road that leads to it.
  interlude_diques: { phase: 2, aheadShare: 0.5, riftShare: 0.6 },
  interlude_cal: { phase: 3, aheadShare: 0.25, riftShare: 0.75 },
  interlude_pozo: { phase: 4, aheadShare: 0, riftShare: 1 },
};

/** Under the furnace every body gets up. */
export const DESCENT_INFECTION: RegionInfection = { phase: 2, aheadShare: 0.25, riftShare: 1 };

/** Whoever goes with Mara walks nearer to the dead: this is added to the rule of the act. */
export const UMBRAL_INFECTION = { aheadShare: 0.35, riftShare: 0.25 } as const;

const CRUCIBLE_ROOMS: ReadonlySet<string> = new Set([
  'outpost_gate', 'ruined_courtyard', 'sunken_aqueduct', 'foundry_watch', 'slag_crossroads', 'flooded_catacomb_entry',
  'obsidian_bridge', 'crucible_sanctum', 'architect_forge_arena',
]);
const SANCTUM_ROOMS: ReadonlySet<string> = new Set([
  'sanctum_threshold', 'capacitor_nave', 'phase_cloister', 'relay_overlook', 'static_promenade', 'clockwork_vault_entry',
  'resonator_causeway', 'sovereign_spire_arena',
]);
/** Refuges of the five acts. Nothing shows in them and nobody gets up. */
export const CLEAN_ROOMS: ReadonlySet<string> = new Set([
  'bastion_r1_casamata_sur', 'bastion_r2_puesto_relevo', 'outpost_gate', 'crucible_sanctum', 'sanctum_threshold',
  'cenizas_r1_tercer_poste', 'cenizas_r2_puesto_lluvia', 'trono_r1_antesala', ...INTERLUDE_REFUGES,
  // Nobody gets this far down but you.
  'descenso_fogon',
  // Somebody keeps these swept.
  'ruta2_orilla', 'ruta3_orilla', 'ruta4_orilla', 'ruta5_orilla',
]);

/** Rule of the act a room belongs to, or null outside the campaign and in its refuges. */
export function getInfectionRule(sectorId: string): RegionInfection | null {
  if (CLEAN_ROOMS.has(sectorId)) return null;
  if (isDescentRoom(sectorId)) return DESCENT_INFECTION;
  if (sectorId.startsWith('bastion_')) return REGION_INFECTION.bastionAct1;
  if (sectorId.startsWith('cenizas_') || sectorId.startsWith('ruta4_')) return REGION_INFECTION.cenizasAct4;
  if (sectorId.startsWith('trono_') || sectorId.startsWith('ruta5_')) return REGION_INFECTION.tronoAct5;
  if (sectorId.startsWith('diques_')) return REGION_INFECTION.interlude_diques;
  if (sectorId.startsWith('cal_')) return REGION_INFECTION.interlude_cal;
  if (sectorId.startsWith('pozo_')) return REGION_INFECTION.interlude_pozo;
  if (CRUCIBLE_ROOMS.has(sectorId) || sectorId.startsWith('ruta2_')) return REGION_INFECTION.crucible_region_1;
  return SANCTUM_ROOMS.has(sectorId) || sectorId.startsWith('ruta3_') ? REGION_INFECTION.voltaic_sanctum_2 : null;
}

export interface FusionRule {
  /** Other beating bodies that can end inside the one that gets up. */
  readonly maxFused: number;
  readonly reachPx: number;
}

/** Bodies left beating close together get up as one. Cutting any of them keeps it out. */
export const FUSION_RULES: Readonly<Record<InfectionPhase, FusionRule>> = {
  1: { maxFused: 0, reachPx: 0 },
  2: { maxFused: 0, reachPx: 0 },
  3: { maxFused: 2, reachPx: 130 },
  4: { maxFused: 4, reachPx: 230 },
};

/** A joined body has less life than its people apart, is wider and drags its feet. */
export const FUSED_HP_SHARE = 0.8;
export const FUSED_RADIUS_PER_BODY = 0.09;
export const FUSED_SPEED_PER_BODY = 0.06;

/** The last of the four needs a squad: alone, a body is at most two people in one. */
export function resolveBodyPhase(roomPhase: InfectionPhase, fusedCount: number): InfectionPhase {
  return roomPhase === 4 && fusedCount === 0 ? 3 : roomPhase;
}
