/**
 * Act 4 El Depósito Three-Army Encounter State Resolver (`act4DepositoSystem.ts`):
 * "El depósito: está quien tú trajiste, y nadie más." (`docs/design/RUTAS.md`)
 *
 * Pure deterministic resolver evaluating who arrives at El Depósito:
 * 1. Pacto line (Kael, surviving squad allies, Brun if saved, Los Nueve if enlisted).
 * 2. Yhara + Marea shared trench (single breathing rhythm if allied; Ithe translates if
 *    `act1.truce.teru_shot`; misread order costs a flank if `act1.truce.watched`;
 *    weapon surrender / strained line if `act1.truce.broken`). What was played after the truce counts too: the queue of
 *    Act 2 and the debt of Act 3 bring them in when both were kept, and turn them against you when both were broken.
 * 3. Vigilia de Sal third-army posture (`act3.veyra.parley` ceasefire vs contested front).
 * 4. Goran Leal's filter support (`act4.leal.spared` -> corrosive rain filtration).
 * 5. Nadir tower breaking-point check (`act2.nadir.joined` -> climbs under fire if flank breaks).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { getActiveCampaignRoute, type CampaignRouteId } from '../core/narrative/campaignRoutes';
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { hasStoryFact } from '../core/narrative/storyFacts';
import { RAIN_RULES } from '../data/corrosiveRain';

export type DepositoLineStrength = 'reinforced' | 'holding' | 'thin';
export type DepositoTrenchRhythm = 'single_breath' | 'each_their_own' | 'fractured_flank' | 'armed_standoff' | 'pacto_alone' | 'against_you';
export type DepositoCommsState =
  | 'ithe_translates' | 'misread_order_flank_lost' | 'weapon_surrender_required' | 'direct_signals' | 'no_marea_line';
export type NadirTowerState = 'climbs_under_fire' | 'holds_low_parapet' | 'absent';

export interface DepositoPactLineState {
  readonly kaelPresent: true;
  readonly survivingSquadAllies: readonly string[];
  readonly brunPresent: boolean;
  readonly enlistedWatchPresent: boolean;
  readonly lineStrength: DepositoLineStrength;
  readonly note: string;
}

export interface DepositoMareaTrenchState {
  readonly present: boolean;
  readonly yharaPresent: boolean;
  readonly sharedTrench: boolean;
  readonly singleBreathingRhythm: boolean;
  readonly itheTranslates: boolean;
  readonly flankLost: boolean;
  readonly weaponSurrenderRequired: boolean;
  /** One of the two steps was broken: fewer come, and each one breathes alone. */
  readonly strained: boolean;
  /** Both were: the south flank is them against you. */
  readonly hostile: boolean;
  readonly trenchRhythm: DepositoTrenchRhythm;
  readonly commsState: DepositoCommsState;
  readonly note: string;
}

export interface DepositoVigiliaState {
  readonly ceasefire: boolean;
  readonly veyraPresent: boolean;
  readonly anhelPresent: boolean;
  readonly note: string;
}

export interface DepositoLealFilterState {
  readonly active: boolean;
  readonly corrosiveRainMitigation: number;
  readonly note: string;
}

export interface DepositoNadirTowerState {
  readonly joined: boolean;
  readonly state: NadirTowerState;
  readonly breakingPointTriggered: boolean;
  readonly climbsTower: boolean;
  readonly preventsFlankCollapse: boolean;
  readonly note: string;
}

export interface DepositoCombatModifiers {
  readonly corrosiveRainMitigation: number;
  readonly flankBreachExtraWaves: number;
  readonly sharedTrenchCohesionBonus: boolean;
  readonly weaponSurrenderPenaltyActive: boolean;
}

export interface DepositoAlliesResolution {
  readonly routeId: CampaignRouteId;
  readonly pacto: DepositoPactLineState;
  readonly marea: DepositoMareaTrenchState;
  readonly vigilia: DepositoVigiliaState;
  readonly lealFilters: DepositoLealFilterState;
  readonly nadirTower: DepositoNadirTowerState;
  readonly arrivedAllies: readonly string[];
  readonly combatModifiers: DepositoCombatModifiers;
  readonly summary: string;
}

export type DepositoMemorySlice = Pick<NarrativeMemory, 'activeRouteId' | 'facts' | 'savedAllies' | 'fallenAllies'>;

const hasFact = (memory: Pick<NarrativeMemory, 'facts'>, id: string): boolean => memory.facts.includes(id);

function resolvePactLine(memory: DepositoMemorySlice, routeId: CampaignRouteId): DepositoPactLineState {
  const fallen = new Set(memory.fallenAllies);
  const survivingSquadAllies = memory.savedAllies.filter((id) => !fallen.has(id));
  const brunPresent = hasStoryFact(memory, 'act1.brun.saved');
  const enlistedWatchPresent = hasFact(memory, 'act4.watch.enlisted');
  const score = (routeId === 'la_linea' ? 2 : 0) + survivingSquadAllies.length + (brunPresent ? 1 : 0) + (enlistedWatchPresent ? 2 : 0);
  const lineStrength: DepositoLineStrength = score >= 3 ? 'reinforced' : score >= 1 ? 'holding' : 'thin';
  const note = enlistedWatchPresent
    ? 'Kael sostiene la línea del Pacto con los nueve alistados en formación; no te mira al dar las órdenes.'
    : lineStrength === 'reinforced'
      ? 'Kael y los supervivientes sostienen la trinchera principal del Pacto bajo la lluvia.'
      : lineStrength === 'holding'
        ? 'Kael mantiene el parapeto del Pacto con los pocos que llegaron enteros.'
        : 'Kael aguanta una línea del Pacto muy delgada: faltan manos en los flancos.';
  return { kaelPresent: true, survivingSquadAllies, brunPresent, enlistedWatchPresent, lineStrength, note };
}

function makeMareaState(
  overrides: Partial<DepositoMareaTrenchState> & Pick<DepositoMareaTrenchState, 'trenchRhythm' | 'commsState' | 'note'>,
): DepositoMareaTrenchState {
  return {
    present: false, yharaPresent: false, sharedTrench: false, singleBreathingRhythm: false,
    itheTranslates: false, flankLost: false, weaponSurrenderRequired: false, strained: false, hostile: false,
    ...overrides,
  };
}

/** What the queue of Act 2 and the debt of Act 3 change over the truce of Act 1. A save without them stays as it was. */
function resolveMareaTrench(memory: Pick<NarrativeMemory, 'facts'>, routeId: CampaignRouteId): DepositoMareaTrenchState {
  const broken = Number(hasStoryFact(memory, 'act2.queue.broken')) + Number(hasStoryFact(memory, 'act3.debt.broken'));
  if (broken === 2) {
    return makeMareaState({
      hostile: true, trenchRhythm: 'against_you', commsState: 'no_marea_line',
      note: 'Rompiste la cola del horno y la deuda del derrumbe: el flanco sur son ellos contra ti.',
    });
  }
  const base = resolveTruce(memory, routeId);
  if (broken === 1 && base.present) {
    return {
      ...base, singleBreathingRhythm: false, strained: true, trenchRhythm: base.singleBreathingRhythm ? 'each_their_own' : base.trenchRhythm,
      note: `${base.note} Vienen menos, y cada cual respira por su cuenta.`,
    };
  }
  if (base.present || !hasStoryFact(memory, 'act2.queue.kept') || !hasStoryFact(memory, 'act3.debt.paid')) return base;
  if (hasStoryFact(memory, 'act1.truce.broken')) return makeStandoff('Yhara viene por la cola y por la deuda, no por ti: antes de bajar a la trinchera pide tu arma.');
  return makeMareaState({
    present: true, yharaPresent: true, sharedTrench: true, singleBreathingRhythm: true,
    trenchRhythm: 'single_breath', commsState: 'direct_signals',
    note: 'Nunca hubo tregua, pero hiciste la cola y pagaste la deuda: vienen y basta.',
  });
}

const makeStandoff = (note: string): DepositoMareaTrenchState => makeMareaState({
  present: true, yharaPresent: true, sharedTrench: true, weaponSurrenderRequired: true,
  trenchRhythm: 'armed_standoff', commsState: 'weapon_surrender_required', note,
});

function resolveTruce(memory: Pick<NarrativeMemory, 'facts'>, routeId: CampaignRouteId): DepositoMareaTrenchState {
  if (hasStoryFact(memory, 'act1.truce.broken')) {
    if (routeId === 'la_orilla') {
      return makeStandoff('Yhara sostiene el flanco sahri con el arma en alto: la tregua rota exige entregar tu arma para mantener la alianza.');
    }
    return makeMareaState({
      trenchRhythm: 'pacto_alone', commsState: 'no_marea_line',
      note: 'La Marea no comparte trinchera tras la tregua rota del Bastión: peleas sin su flanco.',
    });
  }
  if (hasStoryFact(memory, 'act1.truce.teru_shot')) {
    return makeMareaState({
      present: true, yharaPresent: true, sharedTrench: true, singleBreathingRhythm: true, itheTranslates: true,
      trenchRhythm: 'single_breath', commsState: 'ithe_translates',
      note: 'Yhara y la Marea comparten trinchera a un solo ritmo de respiración; Ithe traduce cada orden entre los dos ejércitos.',
    });
  }
  if (hasStoryFact(memory, 'act1.truce.watched')) {
    return makeMareaState({
      present: true, yharaPresent: true, sharedTrench: true, flankLost: true,
      trenchRhythm: 'fractured_flank', commsState: 'misread_order_flank_lost',
      note: 'Yhara cubre el flanco, pero sin Ithe nadie traduce a tiempo: una orden mal entendida cuesta un flanco.',
    });
  }
  if (routeId === 'la_orilla') {
    return makeMareaState({
      present: true, yharaPresent: true, sharedTrench: true, singleBreathingRhythm: true,
      trenchRhythm: 'single_breath', commsState: 'direct_signals',
      note: 'Yhara y las patrullas sahri entran a tu lado en la misma trinchera con señales cortas de farol.',
    });
  }
  return makeMareaState({
    trenchRhythm: 'pacto_alone', commsState: 'no_marea_line',
    note: 'Ninguna unidad sahri llega a tu trinchera: en el depósito solo está quien tú trajiste.',
  });
}

function resolveVigilia(memory: Pick<NarrativeMemory, 'facts'>): DepositoVigiliaState {
  const veyraPresent = hasStoryFact(memory, 'act3.veyra.parley');
  const anhelPresent = hasStoryFact(memory, 'act3.anhel.joined');
  return {
    ceasefire: veyraPresent, veyraPresent, anhelPresent,
    note: veyraPresent
      ? 'Veyra mantiene el alto el fuego de la Vigilia de Sal en el acceso norte del depósito.'
      : 'La Vigilia de Sal disputa el depósito como tercer ejército activo.',
  };
}

function resolveLealFilters(memory: Pick<NarrativeMemory, 'facts'>): DepositoLealFilterState {
  const active = hasFact(memory, 'act4.leal.spared');
  return {
    active, corrosiveRainMitigation: active ? 1 - RAIN_RULES.filterMult : 0,
    note: active
      ? 'Los filtros del Mariscal Goran Leal sostienen la respiración de la línea bajo la lluvia corrosiva.'
      : 'Sin filtros de Goran Leal: la lluvia ácida castiga sin tregua el perímetro del depósito.',
  };
}

function resolveNadirTower(
  memory: Pick<NarrativeMemory, 'facts'>,
  pacto: DepositoPactLineState,
  marea: DepositoMareaTrenchState,
): DepositoNadirTowerState {
  if (!hasStoryFact(memory, 'act2.nadir.joined')) {
    return { joined: false, state: 'absent', breakingPointTriggered: false, climbsTower: false, preventsFlankCollapse: false, note: 'Nadir no llegó al depósito.' };
  }
  const breakingPointTriggered = marea.flankLost || marea.hostile || pacto.lineStrength === 'thin';
  if (breakingPointTriggered) {
    return {
      joined: true, state: 'climbs_under_fire', breakingPointTriggered: true, climbsTower: true, preventsFlankCollapse: true,
      note: 'En el punto de ruptura, Nadir sube a la torre del depósito pese a su promesa y cierra el flanco con fuego de cobertura.',
    };
  }
  return {
    joined: true, state: 'holds_low_parapet', breakingPointTriggered: false, climbsTower: false, preventsFlankCollapse: false,
    note: 'Nadir cubre el avance desde el parapeto bajo, a ras de suelo, sin subir a la torre.',
  };
}

/** Resolves the three-army allied state for **El Depósito** (`cenizas_l6_deposito`); only who you brought arrives. */
export function resolveDepositoAllies(memory: DepositoMemorySlice, routeId?: CampaignRouteId | null): DepositoAlliesResolution {
  const resolvedRoute: CampaignRouteId = routeId ?? getActiveCampaignRoute(memory) ?? 'la_linea';
  const pacto = resolvePactLine(memory, resolvedRoute);
  const marea = resolveMareaTrench(memory, resolvedRoute);
  const vigilia = resolveVigilia(memory);
  const lealFilters = resolveLealFilters(memory);
  const nadirTower = resolveNadirTower(memory, pacto, marea);

  const arrivedAllies: string[] = ['kael', ...pacto.survivingSquadAllies];
  if (pacto.brunPresent) arrivedAllies.push('brun');
  if (pacto.enlistedWatchPresent) arrivedAllies.push('los_nueve');
  if (marea.yharaPresent) arrivedAllies.push('yhara');
  if (marea.itheTranslates) arrivedAllies.push('ithe');
  if (vigilia.veyraPresent) arrivedAllies.push('veyra');
  if (vigilia.anhelPresent) arrivedAllies.push('anhel');
  if (lealFilters.active) arrivedAllies.push('goran_leal');
  if (nadirTower.joined) arrivedAllies.push('nadir');

  const combatModifiers: DepositoCombatModifiers = {
    corrosiveRainMitigation: lealFilters.corrosiveRainMitigation,
    flankBreachExtraWaves: marea.flankLost && !nadirTower.preventsFlankCollapse ? 1 : 0,
    sharedTrenchCohesionBonus: marea.singleBreathingRhythm,
    weaponSurrenderPenaltyActive: marea.weaponSurrenderRequired,
  };

  const summary = marea.singleBreathingRhythm
    ? 'Pacto y Marea sostienen El Depósito en una misma trinchera y a un solo aliento.'
    : marea.flankLost && nadirTower.climbsTower
      ? 'La orden mal entendida rompe el flanco, pero Nadir sube a la torre del depósito y frena el colapso.'
      : marea.flankLost
        ? 'Sin traductor en el cruce, una orden mal entendida abre el flanco del depósito.'
        : marea.weaponSurrenderRequired
          ? 'Alianza tensa en El Depósito: la Marea exige el arma por la tregua rota.'
          : marea.hostile
            ? 'La Marea no viene contigo a El Depósito: viene a por ti.'
            : marea.strained
              ? 'La Marea está en El Depósito, pero son menos y cada cual respira por su cuenta.'
              : 'El Depósito resiste solo con la línea que trajiste hasta Salinar.';

  return { routeId: resolvedRoute, pacto, marea, vigilia, lealFilters, nadirTower, arrivedAllies, combatModifiers, summary };
}
