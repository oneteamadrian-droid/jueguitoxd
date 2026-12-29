import type { EchoNameId } from '../data/echoNames';
import type { RelicId, RelicRarity, RelicTag, TagSynergyId } from '../data/relics';
import type { RpgAttributeId, RpgFactionId } from '../data/rpgCore';
import type { CatalystId, RunFantasyId } from '../data/runFantasies';
import type { SquadAllyEvents, SquadAllyId } from '../systems/squadAllyTypes';
import type { RewardSynergyCallout } from '../systems/synergyEvaluator';
import type { UpgradeEffectDescriptor } from '../systems/upgradeDescriptors';
import type { TelegraphTier } from './enemyVerbTypes';
import type { BiomeId, CombatPresentationFx, EnemyArchetype, GamePhase, HazardKind, PickupKind, WeaponId } from './types';

export interface UpgradeOption {
  id: string;
  title: string;
  tag:
    | 'Sinergia' | 'Elemental' | 'Espada' | 'Balística' | 'Sangre' | 'Pacto Oscuro'
    | 'Forja' | 'Curación' | 'Reliquia' | 'Ancla' | 'Evento' | 'Ruta';
  summary: string;
  reactionHint?: string;
  buffText?: string;
  nerfText?: string;
  isCursed?: boolean;
  isAnchor?: boolean;
  curseCost?: number;
  goldCost?: number;
  minHp?: number;
  targetWeapon?: WeaponId;
  serviceKey?: 'heal_hp' | 'purify_curse' | 'max_hp' | 'mana_tonic' | 'sealed_relic' | 'evolve_weapon';
  relicId?: RelicId;
  rarity?: RelicRarity;
  relicTags?: readonly RelicTag[];
  currentStacks?: number;
  activatesSynergies?: string[];
  synergyCallout?: RewardSynergyCallout;
  attributeCheck?: { attr: RpgAttributeId; min: number; current: number; passed: boolean };
  factionDeltas?: Readonly<Partial<Record<RpgFactionId, number>>>;
  disabledReason?: string;
  glyph?: string;
  accentColor?: string;
  effect: UpgradeEffectDescriptor;
}

export interface GameEvents extends Record<string, unknown>, SquadAllyEvents {
  shotFired: { x: number; y: number; angle: number; weapon: WeaponId };
  meleeSwung: { x: number; y: number; angle: number; hits: number; deflected: number };
  abilityUsed: { x: number; y: number; converted: number };
  elementalReaction: { x: number; y: number; kind: 'thermal_shock' | 'acid_burst' };
  gashaponSpun: { outcome: 'jackpot' | 'consumable' | 'junk' | 'explode'; label: string };
  rerollUsed: { cost: number };
  lowMana: { x: number; y: number };
  explosion: { x: number; y: number; radius: number; kind: HazardKind | 'rocket' };
  shieldBroken: { enemyId: number; x: number; y: number };
  enemyFeint: { enemyId: number; archetype: EnemyArchetype; x: number; y: number };
  enemyTelegraph: { enemyId: number; archetype: EnemyArchetype; x: number; y: number; isHeavy?: boolean; tier?: TelegraphTier; lockIn?: boolean };
  enemyChannelInterrupted: { enemyId: number; x: number; y: number; stunnedAllies: number; manaRefund: number };
  shieldClanged: { enemyId: number; x: number; y: number };
  enemyAttack: { enemyId: number; archetype: EnemyArchetype; x: number; y: number; variant?: string };
  bossPhaseChanged: { x: number; y: number; phase: number; taunt?: string };
  enemyHit: { enemyId: number; damage: number; x: number; y: number; isReflexCrit: boolean; reactionMs?: number };
  enemyKilled: {
    enemyId: number;
    archetype: EnemyArchetype;
    x: number;
    y: number;
    scoreAwarded: number;
    isBoss: boolean;
    isElite: boolean;
    fallenEchoAllyId?: SquadAllyId;
    echoNameId?: EchoNameId;
  };
  echoNameRested: { nameId: EchoNameId; x: number; y: number };
  combatPresentation: CombatPresentationFx;
  fallenEchoSpawned: { enemyId: number; allyId: SquadAllyId; name: string; x: number; y: number };
  act1RoomCue: { cue: 'act1_battery_seen' | 'act1_batteries_chosen' | 'act1_brun_call' | 'act1_brun_call_lure' | 'act1_truce_rise' | 'act1_truce_together' | 'act1_reyes_lesson' | 'act1_reyes_warning' | 'act1_reyes_intro' | 'act1_reyes_down' | 'act1_reyes_knocks' | 'act1_lamps_out' | 'act1_stalk_entry' | 'act1_duel_entry' | 'act1_duel_pair_entry' | 'act1_story_teo_note' | 'act1_story_barred_radio' | 'act1_story_radio_off' | 'act1_story_barred_door' | 'act1_story_shared_water' | 'act1_antesala_hush' | 'act1_order9_read' | 'act1_military_silence' };
  wallLampsExtinguishWave: { x: number; y: number; wallLengthKm: number; lampCount: number };
  centinelaVoiceLine: { speaker: 'montes' | 'kael' | 'lia' | 'ilsa' | 'teo' | 'brun'; breath: 'R' | 'S'; text: string; phase: 1 | 2 | 3 | 'ending'; pauseSec?: number; factId?: string };
  act1MilitarySilenceChanged: { active: boolean; source: 'antechamber' | 'relieved' | 'finished' | 'amarra_return' };
  riftRoomEntered: { roomNumber: number };
  playerDashed: { x: number; y: number; dirX: number; dirY: number };
  playerDamaged: { amount: number; remainingHp: number; slot?: number };
  playerDowned: { slot: number; x: number; y: number };
  playerRevived: { slot: number; x: number; y: number };
  pickupCollected: { kind: PickupKind; value: number; x: number; y: number };
  roomCleared: { roomNumber: number; floorNumber: number; isBossRoom: boolean };
  relicAcquired: { relicId: RelicId; name: string; rarity: RelicRarity; stacks: number; slot: number };
  synergyActivated: { synergyId: TagSynergyId; name: string; slot: number };
  fantasyTierUnlocked: { slot: number; fantasyId: RunFantasyId; tier: 2 | 3 | 5; name: string; color: string; x: number; y: number };
  catalystTriggered: { slot: number; catalystId: CatalystId; name: string; color: string; x: number; y: number };
  peakMomentTriggered: { slot: number; fantasyId: RunFantasyId; name: string; color: string; x: number; y: number; durationSec: number };
  chaliceDryFire: { slot: number; x: number; y: number };
  ammoDryFire: { slot: number; x: number; y: number };
  medkitStarted: { slot: number; x: number; y: number };
  medkitCompleted: { slot: number; x: number; y: number; healed: number; chargesLeft: number };
  medkitCanceled: { slot: number; x: number; y: number; reason: string };
  somaticFearBeat: { kind: string; state: string; durationSec: number; twoTapOffbeatMs: number };
  tacticalPropTriggered: { propId: number; kind: string; action: string; x: number; y: number; biomeId: BiomeId };
  phaseChanged: { from: GamePhase; to: GamePhase };
}
