import type { EchoNameId } from '../data/echoNames';
import type { RoomMachineKind } from '../data/roomMachines';
import type { RelicId, RelicRarity, RelicTag, TagSynergyId } from '../data/relics';
import type { RpgAttributeId, RpgFactionId } from '../data/rpgCore';
import type { CatalystId, RunFantasyId } from '../data/runFantasies';
import type { CompanionEvents } from '../systems/companionTypes';
import type { FallenAllyId } from '../data/squadAllies';
import type { SquadAllyEvents } from '../systems/squadAllyTypes';
import type { RewardSynergyCallout } from '../systems/synergyEvaluator';
import type { DescentCueKind } from '../data/descent';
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


export interface GameEvents extends Record<string, unknown>, SquadAllyEvents, CompanionEvents {
  shotFired: { x: number; y: number; angle: number; weapon: WeaponId };
  meleeSwung: { x: number; y: number; angle: number; hits: number; deflected: number };
  abilityUsed: { x: number; y: number; converted: number };
  elementalReaction: { x: number; y: number; kind: 'thermal_shock' | 'acid_burst' };
  gashaponSpun: { outcome: 'jackpot' | 'consumable' | 'junk' | 'explode'; label: string };
  rerollUsed: { cost: number };
  lowMana: { slot: number; x: number; y: number };
  explosion: { x: number; y: number; radius: number; kind: HazardKind | 'rocket' };
  /** `slot`: whose blow it was, when it was somebody's. It does not travel. */
  shieldBroken: { enemyId: number; x: number; y: number; slot?: number };
  enemyFeint: { enemyId: number; archetype: EnemyArchetype; x: number; y: number };
  enemyTelegraph: { enemyId: number; archetype: EnemyArchetype; x: number; y: number; isHeavy?: boolean; tier?: TelegraphTier; lockIn?: boolean };
  enemyChannelInterrupted: { enemyId: number; x: number; y: number; stunnedAllies: number; manaRefund: number; slot?: number };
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
    fallenEchoAllyId?: FallenAllyId;
    echoNameId?: EchoNameId;
  };
  echoNameRested: { nameId: EchoNameId; x: number; y: number };
  combatPresentation: CombatPresentationFx;
  fallenEchoSpawned: { enemyId: number; allyId: FallenAllyId; name: string; x: number; y: number };
  act1RoomCue: { cue: 'act1_battery_seen' | 'act1_batteries_chosen' | 'act1_brun_call' | 'act1_brun_call_lure' | 'act1_truce_rise' | 'act1_truce_together' | 'act1_reyes_lesson' | 'act1_reyes_warning' | 'act1_reyes_intro' | 'act1_reyes_down' | 'act1_reyes_knocks' | 'act1_lamps_out' | 'act1_stalk_entry' | 'act1_duel_entry' | 'act1_duel_pair_entry' | 'act1_story_teo_note' | 'act1_story_barred_radio' | 'act1_story_radio_off' | 'act1_story_barred_door' | 'act1_story_shared_water' | 'act1_antesala_hush' | 'act1_order9_read' | 'act1_military_silence' };
  /** Something walks on the other side of the wall. */
  wallKnock: { x: number };
  /** A step of what follows you (`systems/follower.ts`). */
  followerStep: { x: number };
  /** The radio of one of the dead (`systems/radioVoices.ts`): broken from afar, cut in the middle of a word, or at rest. */
  radioSetBroken: { x: number };
  radioTrap: { x: number };
  radioRested: { x: number };
  /** Somebody who had called gets up and walks. */
  radioFreed: { x: number };
  /** A sheet of steel goes down or gives way (`systems/brineFlight.ts`). */
  sluiceDrop: { x: number };
  /** Something of the shaft of the furnace moves, falls, or hears somebody (`systems/descent.ts`). */
  descentCue: { kind: DescentCueKind; x: number };
  /** A name came out of the weapon (`systems/furnace.ts`). */
  weaponName: { x: number };
  /** The machine of the room is used, or does what it does (`systems/roomMachines.ts`). */
  roomMachine: { kind: RoomMachineKind; step: 'used' | 'acts'; x: number };
  /** The people of Puerto Cal vote with their hands. */
  calClap: { x: number };
  wallLampsExtinguishWave: { x: number; y: number; wallLengthKm: number; lampCount: number };
  centinelaVoiceLine: { speaker: 'montes' | 'kael' | 'lia' | 'ilsa' | 'teo' | 'brun'; breath: 'R' | 'S'; text: string; phase: 1 | 2 | 3 | 'ending'; pauseSec?: number; factId?: string };
  act1MilitarySilenceChanged: { active: boolean; source: 'antechamber' | 'relieved' | 'finished' | 'amarra_return' };
  act2StoryBeat: { beat: string; lineCount: number; factId?: string };
  olmedoVoiceLine: { speaker: 'olmedo' | 'orin' | 'farewell_voice'; breath: 'R' | 'S'; text: string; phase: 1 | 2 | 3 | 'habit_broken' | 'ending' | 'farewell'; pauseSec?: number };
  olmedoHabitBroken: { bossId: number; predicted: 'left' | 'right' | 'towards' | 'away'; actual: 'left' | 'right' | 'towards' | 'away'; punishSec: number; x: number; y: number };
  olmedoRadioFarewell: { lineId: string; text: string; addressedToPlayer: false; remainingSec: number };
  act3StoryBeat: { beat: string; lineCount: number; factId?: string };
  sovereignVoiceLine: { speaker: 'sovereign' | 'echo' | 'mara'; breath: 'C' | 'R'; text: string; phase: 1 | 2 | 3 | 'routine_block' | 'routine_broken' | 'blank_plate' | 'defeat'; pauseSec?: number };
  sovereignRoutineBlocked: { bossId: number; weaponId: WeaponId; direction: 'left' | 'right' | 'towards' | 'away'; x: number; y: number };
  sovereignRoutineBroken: { bossId: number; reason: 'weapon_switch' | 'angle_break' | 'dash_break'; shatterSec: number; x: number; y: number };
  sovereignBlankPlate: { bossId: number; echoLine: string; x: number; y: number };
  sovereignDefeated: { bossId: number; maraLine: string; emptyRoomTableAndTwoChairs: true };
  act4StoryBeat: { beat: string; lineCount: number; factId?: string };
  adaVoiceLine: { speaker: 'ada' | 'kael' | 'anhel'; breath: 'R' | 'S'; text: string; phase: 1 | 2 | 3 | 'kael_breath' | 'ending' | 'last_order'; pauseSec?: number };
  adaPhase3Silence: { active: boolean; bossId: number; source: 'phase3_enter' | 'ending_complete' | 'ada_finished' };
  adaKaelOpenMicBreath: { bossId: number; cycle: number; durationSec: number };
  act5StoryBeat: { beat: string; lineCount: number; factId?: string };
  vossVoiceLine: { speaker: 'voss' | 'voss_tape' | 'echo'; breath: 'C' | 'R'; text: string; phase: 1 | 2 | 3 | 'chair_emptied' | 'tape' | 'echo_turn'; pauseSec?: number };
  vossChairSummoned: { bossId: number; chairId: string; name: string; phase2AttackKind: string; x: number; y: number };
  vossChairRecognized: { bossId: number; chairId: string; name: string; phase2AttackKind: string; remainingActiveChairs: number };
  vossTapeStagger: { bossId: number; durationSec: number; tapeLine: string; vossReplyLine: string; x: number; y: number };
  vossDefeatedEchoTurn: { bossId: number; verdict: 'believed' | 'ignored' | 'neutral'; lineCount: number; endingsChoiceReady: true };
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
