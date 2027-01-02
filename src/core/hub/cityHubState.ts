/**
 * Deterministic City-Hub Geometry, Navigable Stations, Training Dummy Telemetry,
 * Co-op Portal Ready State, Hub Visual Evolution, and `world.runtime.cityHub` storage
 * (keeps World.ts compact and fully JSON-serializable).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import {
  DEFAULT_CAMPAIGN_ACT_ID,
  getCampaignActById,
  type CampaignActId,
  type CampaignRouteStyleId,
} from '../../data/campaignActs';
import { RADIO_SPEAKERS } from '../../data/radioCommsCatalog';
import { ACT1_LAMP_AMBER_HEX, LOCKER_ACCENT_HEX, PROP_GLOW_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { getUnlockedHubNpcs, computeHubEvolutionTier, getCampaignState, resolveHubNpcDialogue } from '../rpg/campaignAndContracts';
import type { EnemyEntity, ObstacleRect, RpgProfileV4Like, Vec2 } from './hubInternalTypes';
import type { RpgProfileV4 } from '../../data/rpgCore';
import type { World } from '../World';
import type { HubVisitor } from './hubVisitor';
import { AMARRA_LIVING_STATIONS, INFIRMARY_STATION, SQUARE_KIDS_STATION, type AmarraBrunDeskMode, type AmarraRouteId } from './amarraLivingStations';

export { AMARRA_LIVING_STATIONS, AMARRA_ROUTE_LABELS, BRUN_DESK_STATION, INFIRMARY_STATION, SQUARE_KIDS_STATION, getAmarraLivingHooks, registerAmarraLivingHooks, resetAmarraLivingHooksForTest } from './amarraLivingStations';
export type { AmarraBrunDeskMode, AmarraLivingBridgeState, AmarraLivingHubHooks, AmarraLivingStationId, AmarraRouteId, AmarraStationInteractionResult } from './amarraLivingStations';

export type HubStationId =
  | 'blacksmith_forge' | 'contract_board' | 'cartographer_table' | 'training_dummy'
  | 'expedition_portal' | 'name_wall' | 'locker' | 'reyes_notebook'
  | 'infirmary' | 'brun_desk' | 'square_kids' | 'listening_table';

export type TrainingDummyMode = 'normal' | 'armored' | 'boss';

export interface HubStationDef {
  readonly id: HubStationId;
  readonly name: string;
  readonly shortLabel: string;
  readonly actionHint: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number; // Solid pedestal radius
  readonly interactRadius: number; // Generous [E] interaction halo
}

export interface HubLightAnchor {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: string;
  readonly intensity: number;
}

export interface HubNpcPlacement {
  readonly id: string;
  readonly name: string;
  readonly roleTitle: string;
  readonly stationId: HubStationId;
  readonly x: number;
  readonly y: number;
  readonly accentColor: string;
  readonly glyph: string;
  readonly dialogue: string;
}

export interface TrainingDummyHitSample {
  readonly time: number;
  readonly damage: number;
  readonly isCrit: boolean;
}

export interface TrainingDummyRuntime {
  mode: TrainingDummyMode;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  hitFlashTimer: number;
  shieldFlashTimer: number;
  squashX: number;
  squashY: number;
  recoilKick: number;
  idleSinceHitSec: number;
  freezeTimer: number;
  poisonTimer: number;
  burnTimer: number;
  shockTimer: number;
  lastHitDamage: number;
  lastHitWasCrit: boolean;
  lastHitWasClamped: boolean;
  peakHit: number;
  totalHits: number;
  totalCrits: number;
  dps: number;
  samples: TrainingDummyHitSample[];
  recentProcs: string[];
  activeDoctrineNames: string[];
  activeRuneCount: number;
}

export interface HubPortalCoopState {
  readySlots: number[];
  countdownSec: number;
  launching: boolean;
}

export interface NetHubSnapshot {
  selectedActId: string;
  routeStyle: string;
  dummyMode: TrainingDummyMode;
  dummyDps: number;
  dummyLastHit: number;
  dummyShield: number;
  dummyMaxShield: number;
  portalReadySlots: number[];
  portalCountdownSec: number;
  evolutionTier: number;
  /** `packHubVisitor`, while there is one. */
  visitor?: number[];
}

export interface HudCityHubSnapshot {
  width: number;
  height: number;
  evolutionTier: number;
  selectedActId: CampaignActId;
  selectedActName: string;
  selectedActRoman: string;
  selectedActAccent: string;
  selectedRouteStyle: CampaignRouteStyleId;
  nearStation: {
    id: HubStationId;
    name: string;
    actionHint: string;
    glyph: string;
    accentColor: string;
  } | null;
  dummy: {
    mode: TrainingDummyMode;
    dps: number;
    lastHit: number;
    lastHitWasCrit: boolean;
    lastHitWasClamped: boolean;
    peakHit: number;
    critRatePct: number;
    shield: number;
    maxShield: number;
    activeStatuses: string[];
    recentProcs: string[];
    activeDoctrineNames: string[];
    activeRuneCount: number;
  };
  portal: {
    readySlots: number[];
    totalPlayers: number;
    countdownSec: number;
  };
  trophies: string[];
  unlockedNpcCount: number;
  activeContractsCount: number;
  claimableContractsCount: number;
  pendingCrossroadsActId: string | null;
  hasReyesNotebook: boolean;
  bed7Active: boolean;
  brunState: AmarraBrunDeskMode;
  activeRouteId: AmarraRouteId | null;
  activeRouteLabel: string | null;
  expeditionsLogged: number;
}

export interface CityHubState {
  readonly width: number;
  readonly height: number;
  readonly wallThickness: number;
  readonly spawnPoint: Vec2;
  readonly stations: readonly HubStationDef[];
  /** Only while it hangs there, for whoever can read it. Out of `stations`: those have a floor mark and a solid body. */
  notebook: HubStationDef | null;
  /** Grounded living Amarra spots (infirmary, Brun's desk when saved, kids square). Kept out of solid pedestal `stations`. */
  livingStations: HubStationDef[];
  bed7Active: boolean;
  brunState: AmarraBrunDeskMode;
  activeRouteId: AmarraRouteId | null;
  readonly obstacles: readonly ObstacleRect[];
  readonly lights: readonly HubLightAnchor[];
  clock: number;
  evolutionTier: number;
  selectedActId: CampaignActId;
  selectedRouteStyle: CampaignRouteStyleId;
  nearStationBySlot: Record<number, HubStationId | null>;
  dummy: TrainingDummyRuntime;
  portal: HubPortalCoopState;
  npcs: HubNpcPlacement[];
  trophies: string[];
  bannerFactions: string[];
  /** Non-lethal virtual enemy mirror synced with dummy for WeaponSystem & PR #28 hooks. */
  dummyEntity: EnemyEntity | null;
  /** Who comes back to the sixth bed, once in the campaign. */
  visitor: HubVisitor | null;
}

export const CITY_HUB_DIMS = {
  width: 1320,
  height: 800,
  wallThickness: 56,
  spawnX: 660,
  spawnY: 445,
} as const;

export const CITY_HUB_STATIONS: readonly HubStationDef[] = [
  {
    id: 'expedition_portal',
    name: 'Portal de Expedición',
    shortLabel: 'PORTAL',
    actionHint: 'Iniciar Expedición del Acto',
    glyph: '❖',
    accentColor: '#38bdf8',
    x: 660,
    y: 165,
    radius: 42,
    interactRadius: 112,
  },
  {
    id: 'blacksmith_forge',
    name: 'Forja del Herrero',
    shortLabel: 'FORJA',
    actionHint: 'Mejorar equipo y engarzar runas',
    glyph: '⚒',
    accentColor: '#fb923c',
    x: 265,
    y: 365,
    radius: 36,
    interactRadius: 108,
  },
  {
    id: 'training_dummy',
    name: 'Maniquí de Pruebas',
    shortLabel: 'MANIQUÍ',
    actionHint: 'Cambiar modo (Normal / Blindado / Jefe 14%)',
    glyph: '◎',
    accentColor: '#f43f5e',
    x: 1045,
    y: 365,
    radius: 26,
    interactRadius: 118,
  },
  {
    id: 'contract_board',
    name: 'Tablón de Contratos',
    shortLabel: 'CONTRATOS',
    actionHint: 'Facciones y contratos tácticos',
    glyph: '▤',
    accentColor: '#c9973e',
    x: 325,
    y: 620,
    radius: 34,
    interactRadius: 108,
  },
  {
    id: 'cartographer_table',
    name: 'Mesa del Cartógrafo',
    shortLabel: 'MAPA',
    actionHint: 'Mapa de Campaña (5 Actos) y Rutas',
    glyph: '◇',
    accentColor: '#2ea893',
    x: 995,
    y: 620,
    radius: 34,
    interactRadius: 108,
  },
  {
    id: 'name_wall',
    name: 'Muro de Nombres',
    shortLabel: 'MURO',
    actionHint: 'Leer los nombres grabados',
    glyph: '▮',
    accentColor: UI_ROLE_HEX,
    x: 330,
    y: 155,
    radius: 34,
    interactRadius: 108,
  },
  {
    id: 'locker',
    name: 'Taquilla',
    shortLabel: 'TAQUILLA',
    actionHint: 'Clase, equipo y aspecto',
    glyph: '▯',
    accentColor: LOCKER_ACCENT_HEX,
    x: 990,
    y: 155,
    radius: 34,
    interactRadius: 108,
  },
];

/** The notebook of Sergeant Reyes, against the south face of the north-west column, which is already solid. */
export const REYES_NOTEBOOK_STATION: HubStationDef = {
  id: 'reyes_notebook',
  name: 'Cuaderno de Reyes',
  shortLabel: 'CUADERNO',
  actionHint: 'Leer',
  glyph: '▤',
  accentColor: RADIO_SPEAKERS.reyes.accentColor,
  x: 482,
  y: 299,
  radius: 0,
  interactRadius: 66,
};

export const CITY_HUB_STATION_MAP: Readonly<Record<HubStationId, HubStationDef>> = Object.fromEntries(
  [...CITY_HUB_STATIONS, REYES_NOTEBOOK_STATION, ...AMARRA_LIVING_STATIONS].map((s) => [s.id, s]),
) as Record<HubStationId, HubStationDef>;

const CITY_HUB_OBSTACLES: readonly ObstacleRect[] = [
  // Four clean architectural corner columns framing the central Citadel Plaza (zero clutter in walk lanes)
  { x: 465, y: 265, w: 34, h: 34 },
  { x: 821, y: 265, w: 34, h: 34 },
  { x: 465, y: 525, w: 34, h: 34 },
  { x: 821, y: 525, w: 34, h: 34 },
];

const CITY_HUB_LIGHTS: readonly HubLightAnchor[] = [
  { x: 660, y: 165, radius: 220, color: '#38bdf8', intensity: 0.45 },
  { x: 265, y: 365, radius: 210, color: PROP_GLOW_HEX.flame, intensity: 0.52 },
  { x: 1045, y: 365, radius: 195, color: ACT1_LAMP_AMBER_HEX, intensity: 0.3 },
  { x: 325, y: 620, radius: 185, color: ACT1_LAMP_AMBER_HEX, intensity: 0.42 },
  { x: 995, y: 620, radius: 190, color: PROP_GLOW_HEX.flameCore, intensity: 0.34 },
  { x: 330, y: 155, radius: 175, color: UI_ROLE_HEX, intensity: 0.28 },
  { x: 990, y: 155, radius: 175, color: LOCKER_ACCENT_HEX, intensity: 0.28 },
  { x: 660, y: 445, radius: 240, color: '#e5dfd2', intensity: 0.16 },
];

export function createTrainingDummyState(mode: TrainingDummyMode = 'normal'): TrainingDummyRuntime {
  const station = CITY_HUB_STATION_MAP.training_dummy;
  const maxShield = mode === 'armored' ? 420 : mode === 'boss' ? 300 : 0;
  return {
    mode,
    x: station.x,
    y: station.y,
    radius: station.radius,
    hp: 2000,
    maxHp: 2000,
    shield: maxShield,
    maxShield,
    hitFlashTimer: 0,
    shieldFlashTimer: 0,
    squashX: 1,
    squashY: 1,
    recoilKick: 0,
    idleSinceHitSec: 0,
    freezeTimer: 0,
    poisonTimer: 0,
    burnTimer: 0,
    shockTimer: 0,
    lastHitDamage: 0,
    lastHitWasCrit: false,
    lastHitWasClamped: false,
    peakHit: 0,
    totalHits: 0,
    totalCrits: 0,
    dps: 0,
    samples: [],
    recentProcs: [],
    activeDoctrineNames: [],
    activeRuneCount: 0,
  };
}

export function computeHubNpcsForProfile(profile: RpgProfileV4): HubNpcPlacement[] {
  const unlocked = getUnlockedHubNpcs(profile);
  return unlocked.map((npc) => {
    const st = CITY_HUB_STATION_MAP[npc.stationId];
    return {
      id: npc.id,
      name: npc.name,
      roleTitle: npc.roleTitle,
      stationId: npc.stationId,
      x: st.x + npc.offsetX,
      y: st.y + npc.offsetY,
      accentColor: npc.accentColor,
      glyph: npc.glyph,
      dialogue: resolveHubNpcDialogue(npc, profile),
    };
  });
}

export function createCityHubState(profile: RpgProfileV4): CityHubState {
  const cs = getCampaignState(profile);
  const evolutionTier = computeHubEvolutionTier(profile);
  const act = getCampaignActById(cs.selectedActId || DEFAULT_CAMPAIGN_ACT_ID);
  const trophies = (profile.hubUnlocks ?? []).filter((u) => u.startsWith('trophy_'));
  const bannerFactions = Object.entries(profile.factionRanks ?? {})
    .filter(([, st]) => st.rankTier >= 2)
    .map(([fid]) => fid);

  return {
    width: CITY_HUB_DIMS.width,
    height: CITY_HUB_DIMS.height,
    wallThickness: CITY_HUB_DIMS.wallThickness,
    spawnPoint: { x: CITY_HUB_DIMS.spawnX, y: CITY_HUB_DIMS.spawnY },
    stations: CITY_HUB_STATIONS,
    notebook: null,
    livingStations: [INFIRMARY_STATION, SQUARE_KIDS_STATION],
    bed7Active: false,
    brunState: 'absent',
    activeRouteId: null,
    obstacles: CITY_HUB_OBSTACLES,
    lights: CITY_HUB_LIGHTS,
    clock: 0,
    evolutionTier,
    selectedActId: act.id,
    selectedRouteStyle: (cs.selectedRouteStyle as CampaignRouteStyleId) || 'balanced_vanguard',
    nearStationBySlot: {},
    dummy: createTrainingDummyState('normal'),
    portal: { readySlots: [], countdownSec: 0, launching: false },
    npcs: computeHubNpcsForProfile(profile),
    trophies,
    bannerFactions,
    dummyEntity: null,
    visitor: null,
  };
}

export function syncCityHubFromProfile(hub: CityHubState, profile: RpgProfileV4): void {
  const cs = getCampaignState(profile);
  hub.selectedActId = cs.selectedActId || DEFAULT_CAMPAIGN_ACT_ID;
  hub.selectedRouteStyle = (cs.selectedRouteStyle as CampaignRouteStyleId) || 'balanced_vanguard';
  hub.evolutionTier = computeHubEvolutionTier(profile);
  hub.npcs = computeHubNpcsForProfile(profile);
  hub.trophies = (profile.hubUnlocks ?? []).filter((u) => u.startsWith('trophy_'));
  hub.bannerFactions = Object.entries(profile.factionRanks ?? {})
    .filter(([, st]) => st.rankTier >= 2)
    .map(([fid]) => fid);
}

/** Delegates to `world.runtime.cityHub` so hub state stays centralized and JSON-serializable. */
export function getCityHubState(world: World): CityHubState | null {
  return world.runtime.cityHub;
}

export function setCityHubState(world: World, state: CityHubState): CityHubState {
  world.runtime.cityHub = state;
  return state;
}

export function clearCityHubState(world: World): void {
  world.runtime.cityHub = null;
}

export { applyNetHubSnapshot, buildHudCityHubSnapshot, buildNetHubSnapshot } from './cityHubSnapshot';

export type { RpgProfileV4Like };
