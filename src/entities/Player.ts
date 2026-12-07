import { BASE_PLAYER_STATS, PLAYER_SLOT_PRESETS } from '../core/config';
import type { CharacterAppearance, PlayerEntity, Vec2 } from '../core/types';
import { createInitialWeaponLevels } from '../data/weapons';

export interface CreatePlayerOptions {
  slot?: number;
  name?: string;
  appearance?: CharacterAppearance;
}

export function createPlayer(spawn: Vec2, options: CreatePlayerOptions = {}): PlayerEntity {
  const stats = { ...BASE_PLAYER_STATS };
  const slot = Math.max(0, Math.min(PLAYER_SLOT_PRESETS.length - 1, Math.floor(options.slot ?? 0)));
  const preset = PLAYER_SLOT_PRESETS[slot];
  const appearance: CharacterAppearance = options.appearance
    ? { ...options.appearance }
    : {
        helmet: preset.helmet,
        backGear: preset.backGear,
        shoulderStyle: preset.shoulderStyle,
        armorColor: preset.armorColor,
        visorColor: preset.visorColor,
      };
  return {
    slot,
    name: options.name ?? preset.name,
    appearance,
    downed: false,
    reviveProgress: 0,
    x: spawn.x,
    y: spawn.y,
    prevX: spawn.x,
    prevY: spawn.y,
    vx: 0,
    vy: 0,
    radius: 16,
    aimAngle: -Math.PI * 0.5,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    trailHp: stats.maxHp,
    mana: stats.maxMana,
    maxMana: stats.maxMana,
    lowManaFlashTimer: 0,
    invulnTimer: 1.0,
    hitFlashTimer: 0,
    dashTimer: 0,
    dashCooldownTimer: 0,
    dashDirX: 0,
    dashDirY: -1,
    // Strictly 2 weapon slots max; starts with 1 tactical weapon
    unlockedWeapons: ['flick'],
    activeWeapon: 'flick',
    weaponLevels: createInitialWeaponLevels(),
    flickCooldownTimer: 0,
    sniperCooldownTimer: 0,
    rocketCooldownTimer: 0,
    shotgunCooldownTimer: 0,
    plasmaCooldownTimer: 0,
    stingerCooldownTimer: 0,
    weaponCooldownTimer: 0,
    weaponCharge: 0,
    weaponCharging: false,
    beamHeat: 0,
    beamTickAccum: 0,
    meleeComboStep: 0,
    meleeComboResetTimer: 0,
    bloodStrain: 0,
    meleeCooldownTimer: 0,
    abilityCooldownTimer: 0,
    hyperReflexTimer: 0,
    trackingActive: false,
    trackingLockedEnemyId: null,
    trackingBeamEndX: spawn.x,
    trackingBeamEndY: spawn.y - 120,
    freezeTimer: 0,
    poisonTimer: 0,
    poisonExposure: 0,
    scaleX: 1,
    scaleY: 1,
    squashX: 1,
    squashY: 1,
    recoilKick: 0,
    walkDistance: 0,
    stats,
    synergies: {
      ricochet: 0,
      splitOnHit: false,
      cryoRounds: false,
      venomRounds: false,
      chainLightning: false,
      phantomSlash: false,
      bloodSiphon: false,
      volatileKills: false,
      killCounter: 0,
    },
    relics: {},
    relicOrder: [],
    relicKills: 0,
    relicShots: 0,
    relicFrenzyTimer: 0,
    relicEchoPending: false,
    relicTempCritTimer: 0,
    relicOrbAngle: 0,
    relicOrbHitTimers: {},
    relicProcCooldowns: {},
    roomCombatHealsUsed: 0,
    displacementHistory: [],
    pressureLevel: 0,
    lockOnProgress: 0,
    shieldRegenBlockedTimer: 0,
    sustainedFireSec: 0,
    critManaRefundIcdTimer: 0,
    antiStaticStrikeCd: 0,
    lastHeavyHitTime: -10,
  };
}
