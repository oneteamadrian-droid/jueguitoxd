/**
 * Serializable UpgradeOption Effect Descriptors & Authoritative Resolver.
 * Replaces closures (`apply: (player) => void`) in `world.upgradeChoices` with plain
 * JSON-serializable descriptors (`kind`, `targetId`, primitive metadata) resolved here.
 */
import {
  capCoreWeaponDamage,
  capExoticDamageMult,
  getCoreForgeIncrementalStep,
  getExoticForgeIncrementalStep,
} from '../core/combat/combatCaps';
import { BASE_PLAYER_STATS } from '../core/config';
import { evolveWeaponItem, purifyWeaponCurse } from '../core/rpg/rpgItemization';
import type { BiomeId, PlayerEntity, UpgradeOption, WeaponId } from '../core/types';
import type { World } from '../core/World';
import { applyNarrativeChoice } from '../core/world/worldEvents';
import { NARRATIVE_EVENT_MAP, type NarrativeEventId } from '../data/narrativeEvents';
import type { RelicId } from '../data/relics';
import type { RpgFactionId } from '../data/rpgCore';
import { BLACKSMITH_OVERCLOCK_MIN_COOLDOWN } from '../data/upgradesCatalog';
import { EXPANDED_WEAPON_FORGE_PATHS } from '../data/weaponUpgrades';
import { grantRelic } from './RelicSystem';
import { profileOf } from '../core/rpg/squadLoadout';

export type HealerServiceKey = 'heal_hp' | 'purify_curse' | 'max_hp' | 'mana_tonic';

export type UpgradeEffectDescriptor =
  | { readonly kind: 'relic'; readonly targetId: RelicId }
  | { readonly kind: 'stage_perk'; readonly targetId: string }
  | { readonly kind: 'cursed_pact'; readonly targetId: string }
  | { readonly kind: 'weapon_forge'; readonly targetId: WeaponId; readonly pathIndex: number }
  | { readonly kind: 'weapon_evolve'; readonly targetId: WeaponId }
  | { readonly kind: 'weapon_overclock'; readonly targetId: WeaponId }
  | { readonly kind: 'sealed_relic'; readonly targetId: 'sealed_relic' }
  | { readonly kind: 'healer_service'; readonly targetId: HealerServiceKey }
  | { readonly kind: 'narrative_choice'; readonly targetId: string; readonly eventId: NarrativeEventId }
  | {
      readonly kind: 'biome_fork';
      readonly targetId: BiomeId;
      readonly biomeIndex: number;
      readonly biomeName: string;
      readonly factionAffinity: RpgFactionId;
      readonly bossName: string;
    }
  | { readonly kind: 'noop'; readonly targetId?: string };

function applyStagePerk(player: PlayerEntity, perkId: string): void {
  switch (perkId) {
    case 'ricochet-prism':
      player.synergies.ricochet = Math.min(4, player.synergies.ricochet + 2);
      return;
    case 'splitter-core':
      player.synergies.splitOnHit = true;
      player.stats.pierceCount += 1;
      return;
    case 'cryo-chamber':
      player.synergies.cryoRounds = true;
      player.stats.maxMana += 20;
      player.maxMana = player.stats.maxMana;
      player.mana = Math.min(player.maxMana, player.mana + 25);
      return;
    case 'venom-glands':
      player.synergies.venomRounds = true;
      return;
    case 'voltaic-coil':
      player.synergies.chainLightning = true;
      player.stats.manaRegen += 2.2;
      return;
    case 'phantom-slash':
      player.synergies.phantomSlash = true;
      player.stats.meleeRange = Math.min(138, player.stats.meleeRange + 20);
      player.stats.meleeDamage = Math.round(player.stats.meleeDamage * 1.2);
      return;
    case 'volatile-kills':
      player.synergies.volatileKills = true;
      return;
    case 'blood-siphon':
      player.synergies.bloodSiphon = true;
      player.stats.dashCooldown = Math.max(0.5, +(player.stats.dashCooldown * 0.82).toFixed(3));
      player.stats.abilityCooldown = Math.max(5.5, +(player.stats.abilityCooldown * 0.8).toFixed(2));
      return;
    default:
      return;
  }
}

function applyCursedPact(player: PlayerEntity, pactId: string): void {
  switch (pactId) {
    case 'pact-glass-cannon':
      player.stats.flickDamage = Math.round(player.stats.flickDamage * 1.45);
      player.stats.sniperDamage = Math.round(player.stats.sniperDamage * 1.45);
      player.stats.rocketDamage = Math.round(player.stats.rocketDamage * 1.45);
      player.stats.shotgunDamage = Math.round(player.stats.shotgunDamage * 1.45);
      player.stats.plasmaDamage = Math.round(player.stats.plasmaDamage * 1.45);
      player.stats.stingerDamage = Math.round(player.stats.stingerDamage * 1.45);
      player.stats.stingerDetonationDamage = Math.round(player.stats.stingerDetonationDamage * 1.35);
      player.stats.exoticDamageMult = +((player.stats.exoticDamageMult ?? 1) * 1.45).toFixed(3);
      player.stats.meleeDamage = Math.round(player.stats.meleeDamage * 1.45);
      player.stats.pierceCount += 1;
      player.synergies.ricochet = Math.min(4, player.synergies.ricochet + 1);
      player.stats.maxHp = Math.max(2, player.stats.maxHp - 1);
      player.maxHp = player.stats.maxHp;
      player.hp = Math.min(player.hp, player.maxHp);
      player.trailHp = Math.min(player.trailHp, player.maxHp);
      return;
    case 'pact-storm-protocol':
      player.synergies.chainLightning = true;
      player.synergies.splitOnHit = true;
      player.stats.maxMana += 40;
      player.maxMana = player.stats.maxMana;
      player.mana = player.maxMana;
      player.stats.manaCostMultiplier = +(player.stats.manaCostMultiplier * 1.28).toFixed(2);
      return;
    case 'pact-frenzy':
      player.stats.flickCooldown = Math.max(0.11, +(player.stats.flickCooldown * 0.7).toFixed(3));
      player.stats.sniperCooldown = Math.max(0.4, +(player.stats.sniperCooldown * 0.74).toFixed(3));
      player.stats.rocketCooldown = Math.max(0.48, +(player.stats.rocketCooldown * 0.74).toFixed(3));
      player.stats.shotgunCooldown = Math.max(0.32, +(player.stats.shotgunCooldown * 0.74).toFixed(3));
      player.stats.plasmaCooldown = Math.max(0.22, +(player.stats.plasmaCooldown * 0.74).toFixed(3));
      player.stats.stingerCooldown = Math.max(0.09, +(player.stats.stingerCooldown * 0.74).toFixed(3));
      player.stats.exoticCooldownMult = Math.max(0.55, +((player.stats.exoticCooldownMult ?? 1) * 0.74).toFixed(3));
      player.stats.abilityCooldown = Math.max(4.5, +(player.stats.abilityCooldown * 0.65).toFixed(2));
      player.synergies.phantomSlash = true;
      player.stats.enemySpeedModifier = +(player.stats.enemySpeedModifier * 1.16).toFixed(2);
      return;
    case 'pact-colossus':
      player.stats.maxHp += 3;
      player.maxHp = player.stats.maxHp;
      player.hp = player.maxHp;
      player.trailHp = player.maxHp;
      player.synergies.volatileKills = true;
      player.stats.moveSpeed = Math.max(210, Math.round(player.stats.moveSpeed * 0.86));
      return;
    default:
      return;
  }
}

function applyWeaponOverclock(player: PlayerEntity, weaponId: WeaponId): void {
  const minCd = BLACKSMITH_OVERCLOCK_MIN_COOLDOWN[weaponId];
  const lvl = player.weaponLevels[weaponId] ?? 0;
  const coreStep = getCoreForgeIncrementalStep(lvl);
  if (weaponId === 'flick') {
    player.stats.flickDamage = capCoreWeaponDamage(Math.round(player.stats.flickDamage * coreStep), BASE_PLAYER_STATS.flickDamage);
    player.stats.flickCooldown = Math.max(minCd, +(player.stats.flickCooldown * 0.86).toFixed(3));
  } else if (weaponId === 'shotgun') {
    player.stats.shotgunDamage = capCoreWeaponDamage(Math.round(player.stats.shotgunDamage * coreStep), BASE_PLAYER_STATS.shotgunDamage);
    player.stats.shotgunCooldown = Math.max(minCd, +(player.stats.shotgunCooldown * 0.86).toFixed(3));
  } else if (weaponId === 'sniper') {
    player.stats.sniperDamage = capCoreWeaponDamage(Math.round(player.stats.sniperDamage * coreStep), BASE_PLAYER_STATS.sniperDamage);
    player.stats.sniperCooldown = Math.max(minCd, +(player.stats.sniperCooldown * 0.86).toFixed(3));
  } else if (weaponId === 'plasma') {
    player.stats.plasmaDamage = capCoreWeaponDamage(Math.round(player.stats.plasmaDamage * coreStep), BASE_PLAYER_STATS.plasmaDamage);
    player.stats.plasmaCooldown = Math.max(minCd, +(player.stats.plasmaCooldown * 0.86).toFixed(3));
  } else if (weaponId === 'stinger') {
    player.stats.stingerDamage = capCoreWeaponDamage(Math.round(player.stats.stingerDamage * coreStep), BASE_PLAYER_STATS.stingerDamage);
    player.stats.stingerDetonationDamage = capCoreWeaponDamage(
      Math.round(player.stats.stingerDetonationDamage * coreStep),
      BASE_PLAYER_STATS.stingerDetonationDamage,
    );
    player.stats.stingerCooldown = Math.max(minCd, +(player.stats.stingerCooldown * 0.86).toFixed(3));
  } else if (weaponId === 'rocket') {
    player.stats.rocketDamage = capCoreWeaponDamage(Math.round(player.stats.rocketDamage * coreStep), BASE_PLAYER_STATS.rocketDamage);
    player.stats.rocketCooldown = Math.max(minCd, +(player.stats.rocketCooldown * 0.86).toFixed(3));
  } else {
    const exStep = getExoticForgeIncrementalStep(lvl, 1.12);
    player.stats.exoticDamageMult = capExoticDamageMult((player.stats.exoticDamageMult ?? 1) * exStep);
    player.stats.exoticCooldownMult = Math.max(0.55, +((player.stats.exoticCooldownMult ?? 1) * 0.92).toFixed(3));
  }
  player.weaponLevels[weaponId] = lvl + 1;
}

function applyHealerService(player: PlayerEntity, serviceKey: HealerServiceKey): void {
  if (serviceKey === 'heal_hp') {
    const healMult = 1 + (player.rpgBonuses?.healEfficiencyPct ?? 0);
    player.hp = Math.min(player.maxHp, player.hp + Math.round(2 * healMult));
    player.trailHp = Math.max(player.trailHp, player.hp);
    player.mana = Math.min(player.maxMana, player.mana + 45);
    return;
  }
  if (serviceKey === 'max_hp') {
    player.stats.maxHp += 1;
    player.maxHp = player.stats.maxHp;
    player.hp = Math.min(player.maxHp, player.hp + 2);
    player.trailHp = Math.max(player.trailHp, player.hp);
    return;
  }
  if (serviceKey === 'purify_curse') {
    purifyWeaponCurse(player, player.activeWeapon);
    const effectiveMax = Math.min(player.stats.maxHp, player.maxHp);
    if (effectiveMax < BASE_PLAYER_STATS.maxHp) {
      player.stats.maxHp = effectiveMax + 1;
      player.maxHp = player.stats.maxHp;
    }
    player.hp = Math.min(player.maxHp, player.hp + 2);
    player.trailHp = Math.max(player.trailHp, player.hp);
    return;
  }
  if (serviceKey === 'mana_tonic') {
    player.stats.maxMana += 20;
    player.maxMana = player.stats.maxMana;
    player.mana = player.maxMana;
    player.stats.manaRegen = +(player.stats.manaRegen + 1.5).toFixed(2);
  }
}

export function applyUpgradeEffect(
  world: World,
  player: PlayerEntity,
  effect: UpgradeEffectDescriptor,
): void {
  switch (effect.kind) {
    case 'relic':
      grantRelic(world, player, effect.targetId);
      return;
    case 'stage_perk':
      applyStagePerk(player, effect.targetId);
      return;
    case 'cursed_pact':
      applyCursedPact(player, effect.targetId);
      return;
    case 'weapon_forge': {
      const paths = EXPANDED_WEAPON_FORGE_PATHS[effect.targetId];
      const spec = paths?.[effect.pathIndex % paths.length];
      spec?.apply(player);
      return;
    }
    case 'weapon_evolve':
      evolveWeaponItem(player, effect.targetId, profileOf(world, player));
      return;
    case 'weapon_overclock':
      applyWeaponOverclock(player, effect.targetId);
      return;
    case 'healer_service':
      applyHealerService(player, effect.targetId);
      return;
    case 'narrative_choice': {
      const ev = NARRATIVE_EVENT_MAP[effect.eventId];
      const choice = ev?.choices.find((c) => c.id === effect.targetId);
      if (choice) applyNarrativeChoice(world, choice);
      if (world.room.narrativeLandmark) world.room.narrativeLandmark.used = true;
      world.route.activeEventId = null;
      return;
    }
    case 'biome_fork':
      world.route.biomeOverrideIndex = effect.biomeIndex;
      world.route.biomeHistory.push({
        stage: world.room.floorNumber + 1,
        biomeId: effect.targetId,
        biomeName: effect.biomeName,
        factionAffinity: effect.factionAffinity,
      });
      world.gashaponMessage = `Ruta fijada: ${effect.biomeName} (${effect.bossName})`;
      world.gashaponMessageTimer = 3.2;
      return;
    case 'sealed_relic':
    case 'noop':
      return;
  }
}

export function applyUpgradeOption(
  world: World,
  player: PlayerEntity,
  option: UpgradeOption,
): void {
  applyUpgradeEffect(world, player, option.effect);
}
