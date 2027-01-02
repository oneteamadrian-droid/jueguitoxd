/**
 * Centralized, JSON-serializable live simulation runtime store attached to `world.runtime`,
 * plus `RunSessionState` for `ControllerState` run counters and modal/draft queues.
 * Replaces the 6 scattered gameplay WeakMaps (`campaignCtx`, `tacticalProps`, `cityHub`,
 * `squadBrain`, `parryRuntime`, `standaloneClock`) with plain serializable records.
 */
import type { RisingCorpse } from '../factionTypes';
import type { MareaMoraleRunState } from '../../data/mareaRanks';
import type { DeathEchoPhantom, ExpandingNullRing, ObstacleRect, RoomEncounterRuntime } from '../types';
import type { CityHubState } from '../hub/cityHubState';
import type { WorldCampaignRunContext } from '../rpg/campaignAndContracts';
import type { TacticalPropEntity } from './tacticalRoomProps';
import type { SquadOrder, TacticalTokenTask } from '../../systems/enemyAI/squadTacticsBrain';
import { createProcExecutionContext, type ProcExecutionContext } from '../combat/procExecutionContext';
import type { PlayerSynergyRuntime } from '../../systems/synergyEvaluator';
import type { StageGraph } from '../expedition/stageGraphGenerator';
import type { PersistedStageRoomState } from '../expedition/stageRoomPersistence';
import type { WorldRegionRuntimeState } from '../worldRegion/worldRegionTypes';
import { createDefaultDecisionWorldState, type DecisionWorldState } from '../../systems/decisionNodeRuntime';
import { createDefaultFactionWorldState, type FactionWorldRuntimeState } from '../../systems/factionWorldState';
import { createDefaultSystemicState, type SystemicInterconnectState } from '../../systems/systemicInterconnect';
import { createDefaultCoopSynergyState, type CoopSynergyState } from '../../systems/coopSynergyAndRescue';
import type { ArenaBossRuntimeState } from '../../systems/enemyAI/arenaBossAI';
import type { IncursionProfileId } from '../../data/incursionProfiles';
import type { CrucibleRuntimeState } from '../crucibleEndgameTypes';
import type { AtmosphereRuntimeState } from '../../systems/atmosphereAndCamera';
import type { DiegeticOnboardingRuntime } from '../../systems/diegeticOnboarding';
import type { VoltaicTerrainRuntimeState } from '../../systems/voltaicTerrainSystem';
import type { VoltaicCombatRuntimeState } from '../../systems/enemyAI/voltaicCombatAI';
import type { SquadAllyRunState } from '../../systems/squadAllyTypes';
import type { CompanionRunState } from '../../systems/companionTypes';
import type { LineRunState } from '../../systems/lineSoldierTypes';
import type { FallenEchoRunState } from '../../systems/fallenEchoSystem';
import type { Act1RoomsRunState } from '../../systems/act1RoomsSystem';
import type { StoryRoomsRunState } from '../../systems/storyRoomPersistence';
import type { TruceRunState } from '../../systems/truceState';
import type { BrineState } from '../../systems/brineFlight';
import type { EndingState } from '../../systems/endings/endingState';
import type { FollowerState } from '../../systems/follower';
import type { ReyesRunState } from '../../systems/reyesState';
import type { YharaRunState } from '../../systems/yharaState';
import type { ActiveReloadState } from '../../systems/activeReload';
import type { PlayerAmmoState } from '../../systems/ammo';
import type { CombatHabitTracker } from '../../systems/levantadoBehavior';
import type { PlayerMedkitState } from '../../systems/medkitSystem';
import type { MovementFeelRuntime } from '../../systems/movementFeel';
import type { SomaticFearRuntime } from '../../systems/somaticFearSystem';
import type { EchoNamesRunState } from '../narrative/echoNameTypes';
import type { Act1MontesRuntimeState } from '../../systems/act1MontesSystem';
import type { DescentState } from '../../systems/descentState';
import type { Act3NineMinutesRuntimeState } from '../../systems/act3NineMinutesSystem';
import type { CentinelaNarrativeState } from '../../systems/enemyAI/bosses/centinelaNarrativeAI';
import type { Act2StoryRuntimeState, OlmedoNarrativeState } from '../../data/act2Scenes';
import type { Act3StoryRuntimeState, SovereignNarrativeState } from '../../data/act3Scenes';
import type { Act4StoryRuntimeState, AdaNarrativeState } from '../../data/act4Scenes';
import type { Act5StoryRuntimeState, VossNarrativeState } from '../../data/act5Scenes';

export interface WorldPropRuntime {
  props: TacticalPropEntity[];
  rubbleVersion: number;
}

export interface PlayerHabitMemory {
  pillarIndex: number;
  pillarStaySec: number;
  wallHugSec: number;
  tangentX: number;
  tangentY: number;
}

export interface SquadBrainState {
  roomNumber: number;
  lastEvalTime: number;
  lastHabitTime: number;
  lastLivingCount: number;
  solidsKey: string;
  solids: ObstacleRect[];
  orders: Record<number, SquadOrder>;
  activeTokenTasks: Record<number, TacticalTokenTask>;
  coverHoldTimers: Record<number, number>;
  playerHabits: Record<number, PlayerHabitMemory>;
}

export interface ParryWindowRuntime {
  range: number;
  arcHalf: number;
  aimAngle: number;
  succeeded: boolean;
  reflectedInWindow: number;
  bladeRank: number;
  meleeDmg: number;
}

export interface RunStateStore {
  campaignCtx: WorldCampaignRunContext | null;
  tacticalProps: WorldPropRuntime;
  cityHub: CityHubState | null;
  squadBrain: SquadBrainState;
  parryRuntime: Record<number, ParryWindowRuntime>;
  standaloneClock: Record<number, number>;
  procContext: ProcExecutionContext;
  synergyBySlot: Record<number, PlayerSynergyRuntime>;
  nullRings: ExpandingNullRing[];
  deathEchoes: DeathEchoPhantom[];
  /** Bodies beating in this room (`corpseRising.ts`). */
  risingCorpses: RisingCorpse[];
  /** Kael already warned about the Rift in this run. */
  riftWarningSent: boolean;
  /** Pre-warning flag for Rift presence (reversed rain, lamp double-beat, hushed radio). */
  riftPreWarning: boolean;
  stageGraph: StageGraph | null;
  roomStatesByNodeId: Record<string, PersistedStageRoomState>;
  worldRegion: WorldRegionRuntimeState | null;
  decisions: DecisionWorldState;
  factionWorld: FactionWorldRuntimeState;
  systemic: SystemicInterconnectState;
  coopSynergy: CoopSynergyState;
  arenaBoss: ArenaBossRuntimeState | null;
  activeIncursionProfile: IncursionProfileId | null;
  crucible: CrucibleRuntimeState | null;
  atmosphere: AtmosphereRuntimeState | null;
  onboarding: DiegeticOnboardingRuntime | null;
  voltaicTerrain: VoltaicTerrainRuntimeState | null;
  voltaicCombat: VoltaicCombatRuntimeState | null;
  squadAlly: SquadAllyRunState | null;
  /** Nadir, Anhel and Goran Leal on the maps of Acts 2 to 4. Null until the first of them joins. */
  companions: CompanionRunState | null;
  /** Whoever stands at your side in this room without walking with you. Never saved: a loaded run sets the scene again. */
  line: LineRunState | null;
  fallenEcho: FallenEchoRunState | null;
  echoNames: EchoNamesRunState | null;
  act1Rooms: Act1RoomsRunState | null;
  /** Act 1 Antesala ORDEN 9, Centinela dual climax ending, and Military Silence state. */
  act1Montes: Act1MontesRuntimeState | null;
  /** The shaft of the furnace, only while somebody is in it. Never saved: a loaded run starts the floor again. */
  descent: DescentState | null;
  /** Act 3 "Los Nueve Minutos" & Hundred-Body Gesture runtime state. */
  act3NineMinutes: Act3NineMinutesRuntimeState | null;
  /** Reactive 3-phase Centinela de Hierro narrative combat state. */
  centinelaNarrative: CentinelaNarrativeState | null;
  /** Act 2 Crisol Profano story progression state (Nadir, Korvus, Galería Nueve, Fire Decision). */
  act2Story: Act2StoryRuntimeState | null;
  /** Reactive 3-phase Berta Olmedo (Oráculo Sigilista) narrative combat & aftermath state. */
  olmedoNarrative: OlmedoNarrativeState | null;
  /** Act 3 Ciudadela del Velo story progression state (Anhel, Mara confession, First Echo mirror, Seren/Vex, Veyra, Nera). */
  act3Story: Act3StoryRuntimeState | null;
  /** Reactive 3-phase Soberano de Vidrio narrative combat, routine mirroring & blank-plate state. */
  sovereignNarrative: SovereignNarrativeState | null;
  /** Act 4 Territorio de las Cenizas story progression state (3 warnings, Goran Leal, Km-9, Los Nueve, La última orden). */
  act4Story: Act4StoryRuntimeState | null;
  /** Reactive 3-phase Ada Rivas (Serafín de Ceniza) narrative combat, Phase 3 silence & defeat threshold state. */
  adaNarrative: AdaNarrativeState | null;
  /** Act 5 El Trono del Fin story progression state (Antesala, Ishune, Orrem Dal, Marga, Tape, La Mesa, First Echo turn). */
  act5Story: Act5StoryRuntimeState | null;
  /** Reactive 3-phase Ilyan Voss (Arquitecto del Abismo) narrative combat, Phase 2 seated chairs & Phase 3 tape stagger state. */
  vossNarrative: VossNarrativeState | null;
  /** Act 1 solo story rooms (`storyRoomSystem.ts`). Null outside Act 1 solo and in pre-PR saves. */
  storyRooms: StoryRoomsRunState | null;
  /** The truce of Stage 1-1. Null in co-op, in incursions, once decided and in runs saved before it existed. */
  truce: TruceRunState | null;
  /** Sergeant Reyes. Null wherever the truce is, once she has fallen for good and in runs saved before she existed. */
  reyes: ReyesRunState | null;
  /** What follows you in Acts 1 and 2. Null in co-op; not saved, only that it was heard and seen. */
  follower: FollowerState | null;
  brine: BrineState | null;
  /** The ending being played in La Mesa. Never saved. */
  ending: EndingState | null;
  /** Yhara Dal, from the moment Teru stands up until she leaves. Null otherwise and in runs saved before she existed. */
  yhara: YharaRunState | null;
  /** Living Marea squad unison, hesitation, surrender, and Anudado callout state for the current room. */
  mareaMorale: MareaMoraleRunState | null;
  movementFeelBySlot: Record<number, MovementFeelRuntime>;
  activeReloadBySlot: Record<number, ActiveReloadState>;
  ammoBySlot: Record<number, PlayerAmmoState>;
  medkitBySlot: Record<number, PlayerMedkitState>;
  trickleHealsBySlot: Record<number, number>;
  somaticFear: SomaticFearRuntime | null;
  combatHabitTracker: CombatHabitTracker | null;
  nextEntityId: number;
  nextLogId: number;
}

/** Serializable per-run counters and co-op/solo draft modal queue owned by ControllerState. */
export interface RunSessionState {
  runKills: number;
  runSeconds: number;
  draftQueue: number[];
  draftActive: boolean;
  draftIsBoss: boolean;
  draftIsMidRun: boolean;
  modalSecondsLeft: number;
}

export function createDefaultEncounterRuntime(): RoomEncounterRuntime {
  return {
    bossTaunt: '',
    bossTauntTimer: 0,
    bossPhaseFlashTimer: 0,
    mutatorBannerTimer: 0,
    ambushWave: 1,
    ambushTotalWaves: 1,
    ambushDelayTimer: 0,
  };
}

export function createInitialSquadBrainState(): SquadBrainState {
  return {
    roomNumber: -1,
    lastEvalTime: -10,
    lastHabitTime: -10,
    lastLivingCount: -1,
    solidsKey: '',
    solids: [],
    orders: {},
    activeTokenTasks: {},
    coverHoldTimers: {},
    playerHabits: {},
  };
}

export function createRunStateStore(): RunStateStore {
  return {
    campaignCtx: null,
    tacticalProps: { props: [], rubbleVersion: 0 },
    cityHub: null,
    squadBrain: createInitialSquadBrainState(),
    parryRuntime: {},
    standaloneClock: {},
    procContext: createProcExecutionContext(),
    synergyBySlot: {},
    nullRings: [],
    deathEchoes: [],
    risingCorpses: [],
    riftWarningSent: false,
    riftPreWarning: false,
    stageGraph: null,
    roomStatesByNodeId: {},
    worldRegion: null,
    decisions: createDefaultDecisionWorldState(),
    factionWorld: createDefaultFactionWorldState(),
    systemic: createDefaultSystemicState(),
    coopSynergy: createDefaultCoopSynergyState(),
    arenaBoss: null,
    activeIncursionProfile: null,
    crucible: null,
    atmosphere: null,
    onboarding: null,
    voltaicTerrain: null,
    voltaicCombat: null,
    squadAlly: null,
    companions: null,
    line: null,
    fallenEcho: null,
    echoNames: null,
    act1Rooms: null,
    act1Montes: null,
    descent: null,
    act3NineMinutes: null,
    centinelaNarrative: null,
    act2Story: null,
    olmedoNarrative: null,
    act3Story: null,
    sovereignNarrative: null,
    act4Story: null,
    adaNarrative: null,
    act5Story: null,
    vossNarrative: null,
    storyRooms: null,
    truce: null,
    reyes: null,
    follower: null,
    brine: null,
    ending: null,
    yhara: null,
    mareaMorale: null,
    movementFeelBySlot: {},
    activeReloadBySlot: {},
    ammoBySlot: {},
    medkitBySlot: {},
    trickleHealsBySlot: {},
    somaticFear: null,
    combatHabitTracker: null,
    nextEntityId: 1,
    nextLogId: 1,
  };
}

export function resetTransientRunStore(store: RunStateStore): void {
  store.squadBrain = createInitialSquadBrainState();
  store.parryRuntime = {};
  store.standaloneClock = {};
  store.procContext = createProcExecutionContext();
  store.synergyBySlot = {};
  store.nullRings = [];
  store.deathEchoes = [];
  store.risingCorpses = [];
  store.riftWarningSent = false;
  store.riftPreWarning = false;
  store.stageGraph = null;
  store.roomStatesByNodeId = {};
  store.worldRegion = null;
  store.decisions = createDefaultDecisionWorldState();
  store.factionWorld = createDefaultFactionWorldState();
  store.systemic = createDefaultSystemicState();
  store.coopSynergy = createDefaultCoopSynergyState();
  store.arenaBoss = null;
  store.activeIncursionProfile = null;
  store.crucible = null;
  store.atmosphere = null;
  store.onboarding = null;
  store.voltaicTerrain = null;
  store.voltaicCombat = null;
  store.squadAlly = null;
  store.companions = null;
  store.line = null;
  store.fallenEcho = null;
  store.echoNames = null;
  store.act1Rooms = null;
  store.act1Montes = null;
  store.descent = null;
  store.act3NineMinutes = null;
  store.centinelaNarrative = null;
  store.act2Story = null;
  store.olmedoNarrative = null;
  store.act3Story = null;
  store.sovereignNarrative = null;
  store.act4Story = null;
  store.adaNarrative = null;
  store.act5Story = null;
  store.vossNarrative = null;
  store.storyRooms = null;
  store.truce = null;
  store.reyes = null;
  store.brine = null;
  store.ending = null;
  store.yhara = null;
  store.mareaMorale = null;
  store.movementFeelBySlot = {};
  store.activeReloadBySlot = {};
  store.ammoBySlot = {};
  store.medkitBySlot = {};
  store.trickleHealsBySlot = {};
  store.somaticFear = null;
  store.combatHabitTracker = null;
}

export function allocDeterministicLogId(store: RunStateStore, prefix: string, seed: string): string {
  const seq = store.nextLogId;
  store.nextLogId += 1;
  const safeSeed = seed.trim().toLowerCase() || 'run';
  return `${prefix}_${safeSeed}_${seq.toString(36)}`;
}

export function createRunSessionState(): RunSessionState {
  return {
    runKills: 0,
    runSeconds: 0,
    draftQueue: [],
    draftActive: false,
    draftIsBoss: false,
    draftIsMidRun: false,
    modalSecondsLeft: 0,
  };
}

export function resetRunSessionDraft(session: RunSessionState): void {
  session.draftQueue = [];
  session.draftActive = false;
  session.draftIsMidRun = false;
}

export function resetRunSessionCounters(session: RunSessionState): void {
  session.runKills = 0;
  session.runSeconds = 0;
}
