import type { RiskPactId, SacrificePactId, WagerRewardPreview } from '../../data/decisionNodes';
import type { ReactiveEventId } from '../../data/reactiveEvents';
import type { IncursionProfileId } from '../../data/incursionProfiles';
import type { RelicId } from '../../data/relics';
import type { RpgFactionId } from '../../data/rpgCore';
import type { RunFantasyId } from '../../data/runFantasies';
import type { SquadAllyId } from '../../data/squadAllies';
import type { HudWorldBackboneSnapshot } from '../save/worldSaveTypes';
import type { BiomeId, ExitDirection } from '../types';

export type DiegeticCueId =
  | 'first_parry'
  | 'first_heat'
  | 'first_t3_interrupt'
  | 'first_terrain_play'
  | 'first_map_waypoint';

export interface HudOnboardingCueSnapshot {
  id: DiegeticCueId;
  text: string;
  glyphToken: 'PARRY' | 'DASH' | 'HEAVY' | 'TERRAIN' | 'M';
  accent: 'gold' | 'crimson' | 'cyan' | 'violet';
  icon: string;
}

export interface HudBossStatusChips {
  fractured: boolean;
  exposed: boolean;
  t3Channeling: boolean;
  t3ChannelName?: string;
  phaseThresholds: readonly number[];
}

export interface HudActRouteNode {
  id: string;
  depth: number;
  lane: number;
  kind: string;
  rewardKind: string;
  riskSkulls: 0 | 1 | 2 | 3;
  label: string;
  nextNodeIds: readonly string[];
  visited: boolean;
  current: boolean;
  reachableNext: boolean;
}

export interface HudActRouteSnapshot {
  stageNumber: number;
  biomeName: string;
  bossName: string;
  currentNodeId: string;
  nodes: HudActRouteNode[];
  biomeHistory: Array<{ stage: number; biomeId: BiomeId; biomeName: string; factionAffinity: string }>;
  nearDoor: {
    id: string;
    label: string;
    sublabel: string;
    glyph: string;
    accentColor: string;
    riskSkulls: 0 | 1 | 2 | 3;
    direction: ExitDirection;
  } | null;
  doorVote: {
    active: boolean;
    timeLeftSec: number;
    votesBySlot: Record<number, string>;
    hostSlot: number;
    options: Array<{ id: string; label: string; glyph: string; accentColor: string; votes: number }>;
  } | null;
}

export interface HudDecisionSnapshot {
  activePacts: { pactId: SacrificePactId; name: string; glyph: string; accentColor: string; remainingStages: number }[];
  activeRiskPact: { pactId: RiskPactId; name: string; glyph: string; accentColor: string } | null;
  activeWager: { title: string; elapsedSec: number; t2HitsTaken: number } | null;
  forgeUsesRemaining: number;
  pendingMeltDraft: RelicId[] | null;
  spareRelicIds: RelicId[];
  activeModal: {
    kind: 'shrine' | 'wager' | 'camp_forge' | 'risk_pact' | 'reactive_event' | 'waypoint' | 'squad_breach';
    nodeId: string;
    eventId?: ReactiveEventId;
    incursionProfile?: IncursionProfileId;
    squadAllyId?: SquadAllyId;
    batteriesExit?: boolean;
    readOnlyForGuest?: boolean;
    kaelLine?: string;
    wagerPreview?: WagerRewardPreview;
    eventView?: { unlockAvailable: boolean; unlockLabel: string };
    vote: { timerSec: number; castCount: number } | null;
  } | null;
  squadAlly?: {
    id: SquadAllyId;
    name: string;
    role: string;
    callsign: string;
    accentColor: string;
    decision: 'pending' | 'preserved' | 'sacrificed';
    sacrificeBonusPct: number;
  } | null;
  departureBlessingAvailable: boolean;
  hubDialogueLine: string | null;
  dominantFactionId: RpgFactionId | null;
  rivalAlertText: string | null;
  worldBackbone?: HudWorldBackboneSnapshot;
  /** Live trigger/beam heat ratio (0..1) for compact HUD heat strip. */
  triggerHeatRatio?: number;
  /** Active weapon's effective Fantasy tags (including Camp Forge Templar). */
  activeWeaponFantasyTags?: readonly RunFantasyId[];
  /** Equipped Tactical Modulator label on the active player, if any. */
  activeModulatorLabel?: string | null;
  /** Active boss phase thresholds & Fractura/Expuesto/T3 status chips. */
  bossStatus?: HudBossStatusChips | null;
  /** Active non-blocking diegetic onboarding cue for local player, if any. */
  onboardingCue?: HudOnboardingCueSnapshot | null;
}

export interface HudNetReconnect {
  attempt: number;
  remainingSec: number;
  roomCode: string;
}

export interface HudNetTelemetry {
  rttMs: number;
  jitterMs: number;
  interpDelayMs: number;
  quality: 'lan' | 'good' | 'fair' | 'poor';
}
