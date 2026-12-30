/**
 * Grounded physical Amarra living stations (`infirmary`, `brun_desk`, `square_kids`, `listening_table`)
 * and structural integration hooks for `amarraLivingHub.ts` & `campaignRoutes.ts`.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { ACT1_LAMP_AMBER_HEX, BRUN_ROLE_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import type { NarrativeMemory } from '../narrative/narrativeMemory';
import type { World } from '../World';
import type { HubStationDef } from './cityHubState';
import { getSixthBedLines, resolveAmarraFall } from './hubVisitor';

export type AmarraLivingStationId = 'infirmary' | 'brun_desk' | 'square_kids' | 'listening_table';
export type AmarraRouteId = 'la_linea' | 'la_orilla' | 'el_umbral';
export type AmarraBrunDeskMode = 'absent' | 'desk' | 'sealed_crate';

export interface AmarraStationInteractionResult {
  readonly stationId: AmarraLivingStationId;
  readonly title: string;
  readonly lines: readonly string[];
  readonly bed7Triggered?: boolean;
  readonly musicFade?: boolean;
  readonly toast?: string;
}

/** Structural subset of `AmarraLivingState` so `amarraLivingHub.ts` plugs in directly. */
export interface AmarraLivingBridgeState {
  readonly postCentinela: boolean;
  readonly bedCount: 6 | 7;
  readonly bed7HasAllyTag?: boolean;
  readonly brunState: AmarraBrunDeskMode;
  readonly reyesNotebookVisible?: boolean;
  readonly kidsHelmetJoyActive?: boolean;
  readonly ilsaCheats?: boolean;
}

export interface AmarraLivingHubHooks {
  readonly evaluateLivingState?: (memory: NarrativeMemory) => AmarraLivingBridgeState;
  readonly onEnterAmarra?: (world: World) => { ringBellNow?: boolean; state?: AmarraLivingBridgeState } | void;
  readonly interactBed7?: (world: World) => AmarraStationInteractionResult | null;
  readonly interactBrunDesk?: (world: World) => AmarraStationInteractionResult | null;
  readonly interactSquareKids?: (world: World) => AmarraStationInteractionResult | null;
  readonly interactListeningTable?: (world: World) => AmarraStationInteractionResult;
  readonly selectCampaignRoute?: (routeId: AmarraRouteId) => { ok: boolean; reason?: string };
  readonly getActiveCampaignRoute?: (memory: NarrativeMemory) => AmarraRouteId | null;
}

export const AMARRA_ROUTE_LABELS: Readonly<Record<AmarraRouteId, string>> = {
  la_linea: 'La Línea',
  la_orilla: 'La Orilla',
  el_umbral: 'El Umbral',
};

/** Mara's infirmary wing: the foot of its two rows of beds (`AMARRA_PROP_ANCHORS.infirmary`). */
export const INFIRMARY_STATION: HubStationDef = {
  id: 'infirmary',
  name: 'Enfermería de Mara',
  shortLabel: 'ENFERMERÍA',
  actionHint: 'Revisar la sala de camas',
  glyph: '+',
  accentColor: ACT1_LAMP_AMBER_HEX,
  x: 1166,
  y: 268,
  radius: 0,
  interactRadius: 88,
};

/** Brun's supply desk near the north wall (active only when `act1.brun.saved`). */
export const BRUN_DESK_STATION: HubStationDef = {
  id: 'brun_desk',
  name: 'Mesa de Brun',
  shortLabel: 'INTENDENCIA',
  actionHint: 'Firmar el registro de suministros',
  glyph: '▪',
  accentColor: BRUN_ROLE_HEX,
  x: 445,
  y: 185,
  radius: 0,
  interactRadius: 76,
};

/** Open south-central square where children pass a battered helmet ball. */
export const SQUARE_KIDS_STATION: HubStationDef = {
  id: 'square_kids',
  name: 'Plaza de Amarra',
  shortLabel: 'PLAZA',
  actionHint: 'Devolver el casco',
  glyph: '○',
  accentColor: UI_ROLE_HEX,
  x: 660,
  y: 610,
  radius: 0,
  interactRadius: 84,
};

/** Three sets that take in every channel, and whoever was brought back from the air (`systems/listeningTable.ts`). */
export const LISTENING_TABLE_STATION: HubStationDef = {
  id: 'listening_table',
  name: 'Mesa de escucha',
  shortLabel: 'ESCUCHA',
  actionHint: 'Ponerse unos auriculares',
  glyph: '≈',
  accentColor: ACT1_LAMP_AMBER_HEX,
  x: 566,
  y: 446,
  radius: 0,
  interactRadius: 86,
};

export const AMARRA_LIVING_STATIONS: readonly HubStationDef[] = [
  INFIRMARY_STATION,
  BRUN_DESK_STATION,
  SQUARE_KIDS_STATION,
  LISTENING_TABLE_STATION,
];

let registeredHooks: AmarraLivingHubHooks = {};
let fallbackBed7DismissedInSession = false;

export function registerAmarraLivingHooks(hooks: AmarraLivingHubHooks | null): void {
  registeredHooks = hooks ? { ...hooks } : {};
}

export function getAmarraLivingHooks(): AmarraLivingHubHooks {
  return registeredHooks;
}

export function resetAmarraLivingHooksForTest(): void {
  registeredHooks = {};
  fallbackBed7DismissedInSession = false;
}

export interface EvaluatedAmarraLivingSpots {
  readonly bed7Active: boolean;
  readonly brunState: AmarraBrunDeskMode;
  readonly kidsSquareActive: boolean;
  readonly activeRouteId: AmarraRouteId | null;
  readonly livingStations: HubStationDef[];
}

function readOptionalBed7Seen(memory: NarrativeMemory): boolean {
  const maybeFlag = (memory as { amarraBed7Seen?: unknown }).amarraBed7Seen;
  return maybeFlag === true;
}

function readOptionalRouteId(memory: NarrativeMemory): AmarraRouteId | null {
  const maybeRoute = (memory as { activeRouteId?: unknown }).activeRouteId;
  if (maybeRoute === 'la_linea' || maybeRoute === 'la_orilla' || maybeRoute === 'el_umbral') {
    return maybeRoute;
  }
  return null;
}

export function evaluateAmarraLivingSpots(
  memory: NarrativeMemory,
  allowLocalSpots: boolean,
): EvaluatedAmarraLivingSpots {
  const bridged = registeredHooks.evaluateLivingState?.(memory);
  const postCentinela = bridged ? bridged.postCentinela : memory.facts.includes('act1.boss.defeated');
  const bed7Active = bridged
    ? bridged.bedCount === 7
    : postCentinela && !readOptionalBed7Seen(memory) && !fallbackBed7DismissedInSession;

  const brunState: AmarraBrunDeskMode = bridged
    ? bridged.brunState
    : memory.facts.includes('act1.brun.saved')
      ? 'desk'
      : memory.facts.includes('act1.brun.lure')
        ? 'sealed_crate'
        : 'absent';

  const kidsSquareActive = bridged ? (bridged.kidsHelmetJoyActive ?? true) : true;
  const activeRouteId = registeredHooks.getActiveCampaignRoute
    ? registeredHooks.getActiveCampaignRoute(memory)
    : readOptionalRouteId(memory);

  const livingStations: HubStationDef[] = [];
  if (allowLocalSpots) {
    livingStations.push(INFIRMARY_STATION);
    if (brunState === 'desk') livingStations.push(BRUN_DESK_STATION);
    if (kidsSquareActive) livingStations.push(SQUARE_KIDS_STATION);
    livingStations.push(LISTENING_TABLE_STATION);
  }

  return { bed7Active, brunState, kidsSquareActive, activeRouteId, livingStations };
}

export function resolveAmarraStationInteraction(
  stationId: AmarraLivingStationId,
  world: World,
  memory: NarrativeMemory,
  bed7Active: boolean,
  brunState: AmarraBrunDeskMode,
): AmarraStationInteractionResult | null {
  if (stationId === 'infirmary') {
    if (bed7Active) {
      const fromHook = registeredHooks.interactBed7?.(world);
      if (fromHook) return fromHook;
      fallbackBed7DismissedInSession = true;
      const sacrificed = memory.facts.includes('act1.gate.sacrificed');
      return {
        stationId: 'infirmary',
        title: 'Enfermería de Mara · Cama siete',
        lines: [
          'Está tibia.',
          sacrificed ? 'Mara: «Esa la dejé yo.»' : 'Mara: «Error de intendencia. Duerme en otra.»',
        ],
        bed7Triggered: true,
        musicFade: true,
      };
    }
    return {
      stationId: 'infirmary',
      title: 'Enfermería de Mara',
      lines: getSixthBedLines(resolveAmarraFall(world.runtime.cityHub?.evolutionTier ?? 0, memory)),
    };
  }

  if (stationId === 'brun_desk') {
    if (brunState !== 'desk') return null;
    const fromHook = registeredHooks.interactBrunDesk?.(world);
    if (fromHook) return fromHook;
    return {
      stationId: 'brun_desk',
      title: 'Mesa de Brun',
      lines: ['Brun empuja la hoja de suministros sobre la madera: una firma y el depósito sigue andando.'],
    };
  }

  if (stationId === 'listening_table') return registeredHooks.interactListeningTable?.(world) ?? null;

  const fromHook = registeredHooks.interactSquareKids?.(world);
  if (fromHook) return fromHook;
  return {
    stationId: 'square_kids',
    title: 'Plaza de Amarra',
    lines: ['El casco abollado rueda hasta tus botas. Lo devuelves de un toque y los críos vuelven a reír.'],
  };
}
