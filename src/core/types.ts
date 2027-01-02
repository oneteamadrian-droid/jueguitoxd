import type { HeroKit } from '../data/heroKit';

export type { BossArchetypeId, BossPhase } from '../data/bosses';
export type { EliteAffixId, RoomMutatorId } from '../data/encounters';
export type { CampaignRouteId } from './narrative/campaignRoutes';
export type { StoryFactId } from './narrative/storyFacts';

export type GamePhase = 'title' | 'hub' | 'boss_intro' | 'playing' | 'paused' | 'upgrade' | 'gameover';

export type MultiplayerMode = 'solo' | 'local' | 'lan' | 'online';

export interface SquadMemberHud {
  slot: number;
  name: string;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  downed: boolean;
  reviveProgress: number;
  activeWeapon: WeaponId;
  accentColor: string;
  isLocal: boolean;
  /** Only for who shares this screen without a screen of their own. */
  ammo?: { rounds: number; reserve: number };
  medkits?: number;
}

export interface RoomSummary {
  roomCode: string;
  hostName: string;
  mode: 'lan' | 'online';
  seed: string;
  playerCount: number;
  maxPlayers: number;
  inProgress: boolean;
}

export interface NetworkInfo {
  port: number;
  lanAddresses: string[];
  originHint: string;
}

export type UpgradeModalMode =
  | 'relic_draft'
  | 'stage_perk'
  | 'boss_reward'
  | 'cursed_pact'
  | 'blacksmith'
  | 'healer'
  | 'weapon_swap'
  | 'narrative_event'
  | 'biome_choice';

export type RoomNpcKind = 'blacksmith' | 'healer';

export type ResolvedAesthetic = 'plano';
export type AestheticStyle = 'plano';

export type HelmetStyle = 'spartan' | 'reaper' | 'cyber' | 'knight' | 'oni';
export type BackGearStyle = 'jetpack' | 'cape' | 'katana' | 'halo_ring' | 'core';
export type ShoulderStyle = 'heavy' | 'scarf' | 'spiked' | 'sleek';

export interface CharacterAppearance {
  helmet: HelmetStyle;
  backGear: BackGearStyle;
  shoulderStyle: ShoulderStyle;
  armorColor: string;
  visorColor: string;
  /** Clothes and weapon parts over the five original choices. Missing in looks saved before they existed. */
  kit?: HeroKit;
}

export type EnemyArchetype =
  | 'feinter'
  | 'swarmer'
  | 'sniper'
  | 'bulwark'
  | 'zigzag'
  | 'blinker'
  | 'mortar'
  | 'censor'
  | 'lancer'
  | 'aegis_warden'
  | 'rift_weaver'
  | 'harrier'
  | 'aegis_lancer'
  | 'rift_siphon'
  | 'cinder_mortar'
  | 'phase_stalker'
  | 'null_sentinel'
  | 'volatile_husk'
  | 'arc_weaver'
  | 'chrono_bulwark'
  | 'resonante_repetidor'
  | 'resonante_portavoz'
  | 'camillero'
  | 'vertido'
  | 'zurdo'
  | 'quieto'
  | 'comensal'
  | 'boss';

export type WeaponRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'cursed';

export type WeaponCommitmentFamily = 'rapid' | 'heavy' | 'precision' | 'melee';

export type WeaponMechanic =
  | 'standard'
  | 'charge'
  | 'beam'
  | 'boomerang'
  | 'lob'
  | 'melee_wave'
  | 'summon'
  | 'blood';

export type WeaponId =
  | 'flick'
  | 'sniper'
  | 'rocket'
  | 'shotgun'
  | 'plasma'
  | 'stinger'
  | 'sawblade'
  | 'flamethrower'
  | 'cryo_bow'
  | 'acid_lobber'
  | 'chakram'
  | 'tesla_staff'
  | 'beam_laser'
  | 'railgun'
  | 'reaper_scythe'
  | 'singularity'
  | 'turret_pod'
  | 'blood_siphon'
  | 'brimstone_eye'
  | 'prism_matrix'
  | 'hive_launcher'
  | 'clockwork_bomb'
  | 'void_harvester'
  | 'gauss_repeater'
  | 'sacrificial_chalice'
  | 'rust_cleaver'
  | 'voltaic_katana'
  | 'furnace_hammer'
  | 'cryo_halberd'
  | 'plague_claws'
  | 'astral_lance'
  | 'abyssal_whip';

export type BiomeId = 'tech' | 'lava' | 'ice' | 'toxic' | 'void';

export type RoomShape = 'l_wing' | 't_hall' | 'cross' | 'gallery' | 'octagonal' | 'cathedral' | 'hourglass';

export type ExitDirection = 'north' | 'south' | 'east' | 'west';

export type PickupKind = 'vitality' | 'shard' | 'mana' | 'ammo_light' | 'ammo_heavy' | 'ammo_explosive';

export type HazardKind = 'explosive' | 'cryo' | 'poison' | 'crate';

export type BiomeTrapKind = 'spikes' | 'lava_vent' | 'ice_patch' | 'acid_pool' | 'void_rift';

export type FloorDecalKind = 'scorch' | 'splatter' | 'slash' | 'crack';

export type PetKind = 'hound' | 'owl' | 'frost_slime';

export type ProjectileKind =
  | 'bolt'
  | 'rocket'
  | 'pellet'
  | 'plasma'
  | 'stinger'
  | 'slash_wave'
  | 'sawblade'
  | 'flame'
  | 'cryo_arrow'
  | 'acid_flask'
  | 'chakram'
  | 'singularity_orb'
  | 'blood_bolt'
  | 'enemy'
  | 'boss_orb'
  | 'pet_bolt'
  | 'pet_frost';

export interface Vec2 {
  x: number;
  y: number;
}

export * from './enemyVerbTypes';
export * from './roomTypes';
export * from './entityTypes';
export * from './hudTypes';
export * from './net/netTypes';
