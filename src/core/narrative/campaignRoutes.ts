/**
 * Act 1 -> Act 2 Three-Route Seeds (`campaignRoutes.ts`):
 * - `la_linea` (Kael y el Pacto — los vivos primero)
 * - `la_orilla` (Yhara y la Marea — nadie es tu enemigo para siempre)
 * - `el_umbral` (Mara y los Nombres — los muertos merecen ser oídos)
 * No popup menu: routes open naturally by who Tres departs with toward Act 2.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import { updateNarrativeMemory } from '../save/worldSaveStore';
import type { NarrativeMemory } from './narrativeMemory';
import { hasStoryFact, type StoryFactId } from './storyFacts';

export const CAMPAIGN_ROUTE_IDS = ['la_linea', 'la_orilla', 'el_umbral'] as const;
export type CampaignRouteId = (typeof CAMPAIGN_ROUTE_IDS)[number];

export type CampaignRouteGuideId = 'kael' | 'yhara' | 'mara';
export type CampaignRouteStance = 'open' | 'cautious' | 'strained';

export interface CampaignRouteMeta {
  readonly id: CampaignRouteId;
  readonly name: string;
  readonly guideId: CampaignRouteGuideId;
  readonly guideName: string;
  readonly act2OpeningTitle: string;
  readonly departurePrompt: string;
  readonly departureLine: string;
  readonly strainedDepartureLine?: string;
}

export interface Act1RouteSeedEntry {
  readonly routeId: CampaignRouteId;
  readonly name: string;
  readonly guideId: CampaignRouteGuideId;
  readonly guideName: string;
  readonly act2OpeningTitle: string;
  readonly available: boolean;
  readonly affinity: number;
  readonly stance: CampaignRouteStance;
  readonly naturalLead: boolean;
  readonly signals: readonly string[];
  readonly departurePrompt: string;
  readonly departureLine: string;
}

export interface Act1RouteSeeds {
  readonly act1Completed: boolean;
  readonly activeRouteId: CampaignRouteId | null;
  readonly naturalLeadRouteId: CampaignRouteId;
  readonly routes: Readonly<Record<CampaignRouteId, Act1RouteSeedEntry>>;
}

export interface SelectCampaignRouteResult {
  readonly ok: boolean;
  readonly routeId: CampaignRouteId;
  readonly memory: NarrativeMemory;
}

export const CAMPAIGN_ROUTE_META: Readonly<Record<CampaignRouteId, CampaignRouteMeta>> = {
  la_linea: {
    id: 'la_linea',
    name: 'La Línea',
    guideId: 'kael',
    guideName: 'Comandante Kael',
    act2OpeningTitle: 'El turno de noche',
    departurePrompt: 'Salir con Kael hacia el Crisol',
    departureLine: 'El horno no se apaga solo. Si baja conmigo, sostenemos primero a los vivos.',
  },
  la_orilla: {
    id: 'la_orilla',
    name: 'La Orilla',
    guideId: 'yhara',
    guideName: 'Yhara Dal',
    act2OpeningTitle: 'La cola',
    departurePrompt: 'Seguir la señal costera de Yhara',
    departureLine: 'La frecuencia de la costa sigue abierta. Si cruza a nuestra orilla, traiga las manos a la vista.',
    strainedDepartureLine: 'La cola lleva armas esta noche. Si viene a esta orilla, nadie responde por usted.',
  },
  el_umbral: {
    id: 'el_umbral',
    name: 'El Umbral',
    guideId: 'mara',
    guideName: 'Médica Mara',
    act2OpeningTitle: 'Las voces de abajo',
    departurePrompt: 'Bajar con Mara a escuchar el Crisol',
    departureLine: 'Alguien sigue hablando dentro del metal. Si bajas conmigo, escuchamos antes de disparar.',
  },
};

export const CAMPAIGN_ROUTE_TEXTS: readonly string[] = CAMPAIGN_ROUTE_IDS.flatMap((id) => {
  const m = CAMPAIGN_ROUTE_META[id];
  return [
    m.name,
    m.guideName,
    m.act2OpeningTitle,
    m.departurePrompt,
    m.departureLine,
    ...(m.strainedDepartureLine ? [m.strainedDepartureLine] : []),
  ];
});

export function isCampaignRouteId(raw: unknown): raw is CampaignRouteId {
  return raw === 'la_linea' || raw === 'la_orilla' || raw === 'el_umbral';
}

export function getActiveCampaignRoute(
  memory: Pick<NarrativeMemory, 'activeRouteId'>,
): CampaignRouteId | null {
  return isCampaignRouteId(memory.activeRouteId) ? memory.activeRouteId : null;
}

type RouteMemorySlice = Pick<NarrativeMemory, 'facts' | 'restedNames' | 'activeRouteId'>;

function addFactWeight(
  memory: Pick<NarrativeMemory, 'facts'>,
  factId: StoryFactId,
  weight: number,
  signal: string,
  signals: string[],
): number {
  if (!hasStoryFact(memory, factId)) return 0;
  signals.push(signal);
  return weight;
}

function evaluateLaLinea(memory: RouteMemorySlice, act1Completed: boolean): Omit<Act1RouteSeedEntry, 'naturalLead'> {
  const meta = CAMPAIGN_ROUTE_META.la_linea;
  const signals: string[] = [];
  let affinity = 0;
  affinity += addFactWeight(memory, 'act1.gate.sacrificed', 2, 'gate_sacrificed', signals);
  affinity += addFactWeight(memory, 'act1.montes.finished', 2, 'montes_finished', signals);
  affinity += addFactWeight(memory, 'act1.truce.broken', 1, 'truce_broken', signals);
  affinity += addFactWeight(memory, 'act1.brun.saved', 1, 'brun_saved', signals);
  affinity += addFactWeight(memory, 'act1.gate.batteries', 1, 'gate_batteries', signals);
  const stance: CampaignRouteStance = hasStoryFact(memory, 'act1.gate.preserved') ? 'cautious' : 'open';
  return {
    routeId: meta.id,
    name: meta.name,
    guideId: meta.guideId,
    guideName: meta.guideName,
    act2OpeningTitle: meta.act2OpeningTitle,
    available: act1Completed,
    affinity,
    stance,
    signals,
    departurePrompt: meta.departurePrompt,
    departureLine: meta.departureLine,
  };
}

function evaluateLaOrilla(memory: RouteMemorySlice, act1Completed: boolean): Omit<Act1RouteSeedEntry, 'naturalLead'> {
  const meta = CAMPAIGN_ROUTE_META.la_orilla;
  const signals: string[] = [];
  let affinity = 0;
  affinity += addFactWeight(memory, 'story.act1.shared_water', 3, 'shared_water', signals);
  affinity += addFactWeight(memory, 'act1.truce.watched', 2, 'truce_watched', signals);
  affinity += addFactWeight(memory, 'act1.truce.teru_shot', 1, 'truce_teru_shot', signals);
  affinity += addFactWeight(memory, 'marea.lamps.relit', 2, 'lamps_relit', signals);
  affinity += addFactWeight(memory, 'act1.truce.broken', -2, 'truce_broken', signals);
  affinity += addFactWeight(memory, 'story.act1.shot_wounded_sahri', -2, 'shot_wounded_sahri', signals);
  affinity += addFactWeight(memory, 'marea.surrender.shot', -2, 'surrender_shot', signals);

  const strained =
    hasStoryFact(memory, 'act1.truce.broken') ||
    hasStoryFact(memory, 'story.act1.shot_wounded_sahri') ||
    hasStoryFact(memory, 'marea.surrender.shot');
  const stance: CampaignRouteStance = strained ? 'strained' : affinity > 0 ? 'open' : 'cautious';
  return {
    routeId: meta.id,
    name: meta.name,
    guideId: meta.guideId,
    guideName: meta.guideName,
    act2OpeningTitle: meta.act2OpeningTitle,
    available: act1Completed,
    affinity,
    stance,
    signals,
    departurePrompt: meta.departurePrompt,
    departureLine: stance === 'strained' && meta.strainedDepartureLine ? meta.strainedDepartureLine : meta.departureLine,
  };
}

function evaluateElUmbral(memory: RouteMemorySlice, act1Completed: boolean): Omit<Act1RouteSeedEntry, 'naturalLead'> {
  const meta = CAMPAIGN_ROUTE_META.el_umbral;
  const signals: string[] = [];
  let affinity = 0;
  affinity += addFactWeight(memory, 'act1.montes.relieved', 3, 'montes_relieved', signals);
  affinity += addFactWeight(memory, 'act1.lia.rested', 2, 'lia_rested', signals);
  affinity += addFactWeight(memory, 'story.act1.closed_eyes', 2, 'closed_eyes', signals);
  affinity += addFactWeight(memory, 'echo.answered', 1, 'echo_answered', signals);
  affinity += addFactWeight(memory, 'act1.reyes.report.corrected', 1, 'reyes_corrected', signals);
  const restedBonus = Math.min(3, memory.restedNames.length);
  if (restedBonus > 0) {
    affinity += restedBonus;
    signals.push('names_rested');
  }
  const stance: CampaignRouteStance = affinity >= 2 ? 'open' : 'cautious';
  return {
    routeId: meta.id,
    name: meta.name,
    guideId: meta.guideId,
    guideName: meta.guideName,
    act2OpeningTitle: meta.act2OpeningTitle,
    available: act1Completed,
    affinity,
    stance,
    signals,
    departurePrompt: meta.departurePrompt,
    departureLine: meta.departureLine,
  };
}

/**
 * Derives natural route availability & affinity after Act 1 without any popup route-picker:
 * the player enters a route by departing with Kael, following Yhara's coastal signal, or descending with Mara.
 */
export function evaluateAct1RouteSeeds(memory: RouteMemorySlice): Act1RouteSeeds {
  const act1Completed = hasStoryFact(memory, 'act1.boss.defeated');
  const linea = evaluateLaLinea(memory, act1Completed);
  const orilla = evaluateLaOrilla(memory, act1Completed);
  const umbral = evaluateElUmbral(memory, act1Completed);

  const ordered = [linea, umbral, orilla] as const;
  let naturalLeadRouteId: CampaignRouteId = 'la_linea';
  let bestAffinity = linea.affinity;
  for (const entry of ordered) {
    if (entry.affinity > bestAffinity) {
      bestAffinity = entry.affinity;
      naturalLeadRouteId = entry.routeId;
    }
  }

  return {
    act1Completed,
    activeRouteId: getActiveCampaignRoute(memory),
    naturalLeadRouteId,
    routes: {
      la_linea: { ...linea, naturalLead: naturalLeadRouteId === 'la_linea' },
      la_orilla: { ...orilla, naturalLead: naturalLeadRouteId === 'la_orilla' },
      el_umbral: { ...umbral, naturalLead: naturalLeadRouteId === 'el_umbral' },
    },
  };
}

/** Records the chosen campaign route when Tres departs toward Act 2 with Kael, Yhara's signal, or Mara. */
export function selectCampaignRoute(
  routeId: CampaignRouteId,
  storage?: RunSaveStorageLike | null,
): SelectCampaignRouteResult {
  const memory = updateNarrativeMemory({ activeRouteId: routeId }, storage);
  return { ok: true, routeId, memory };
}
