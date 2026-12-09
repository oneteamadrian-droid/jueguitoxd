import {
  computeDeepForgeCost,
  computeInflatedCost,
  computeSealedRelicCost,
  ECONOMY_BALANCE,
} from '../data/balance';
import {
  BLACKSMITH_FORGE_PRICING,
  BLACKSMITH_SEALED_RELIC_SPEC,
  HEALER_SERVICES_CATALOG,
} from '../data/upgradesCatalog';
import { EXPANDED_WEAPON_FORGE_PATHS } from '../data/weaponUpgrades';
import { WEAPON_META_MAP } from '../data/weapons';
import { BASE_PLAYER_STATS } from './config';
import type { RpgProfile } from '../data/rpgCore';
import { getAvailableWeaponEvolution } from './rpg/rpgItemization';
import type { PlayerEntity, UpgradeOption } from './types';

export { CURSED_PACT_POOL, STAGE_PERK_POOL, UPGRADE_POOL } from '../data/upgradesCatalog';

function applyDiscount(cost: number, discountPct: number): number {
  const clamped = Math.max(0, Math.min(0.45, discountPct));
  return Math.max(1, Math.round(cost * (1 - clamped)));
}

/**
 * Mejoras específicas del HERRERO (Blacksmith):
 * - Forja Profunda (+55% coste exponencial por nivel de arma) exclusiva para armas equipadas
 * - Evolución de Arma cuando alcanza Maestría/Forja requerida
 * - Reliquia Sellada de Pago (85-145+ AU escalados por etapa) que abre un draft Raro/Épico.
 */
export function buildBlacksmithUpgrades(
  player: PlayerEntity,
  blacksmithUses = 0,
  stageNumber = 1,
  sealedRelicPurchases = 0,
  discountPct = 0,
  rpgProfile?: RpgProfile,
): UpgradeOption[] {
  const offers: UpgradeOption[] = [];

  for (const weaponId of player.unlockedWeapons) {
    const meta = WEAPON_META_MAP[weaponId];
    const paths = EXPANDED_WEAPON_FORGE_PATHS[weaponId];
    const lvl = player.weaponLevels[weaponId] ?? 0;
    const pathIndex = lvl % paths.length;
    const spec = paths[pathIndex];
    const goldCost = applyDiscount(
      computeDeepForgeCost(BLACKSMITH_FORGE_PRICING.baseCost + spec.costOffset, lvl, blacksmithUses),
      discountPct,
    );

    offers.push({
      id: `${spec.idPrefix}-${lvl}`,
      title: `Forja Profunda ${meta.shortLabel}: ${spec.titleSuffix}`,
      tag: 'Forja',
      targetWeapon: weaponId,
      goldCost,
      summary: spec.summary,
      reactionHint: `Nivel ${meta.label}: +${lvl} → +${lvl + 1}${discountPct > 0 ? ` · -${Math.round(discountPct * 100)}% Forja` : ' · Escalado +55%/nivel'}`,
      effect: { kind: 'weapon_forge', targetId: weaponId, pathIndex },
    });
  }

  // Weapon Evolution offer if any equipped weapon meets forge/mastery criteria
  if (rpgProfile) {
    for (const weaponId of player.unlockedWeapons) {
      const evo = getAvailableWeaponEvolution(player, weaponId, rpgProfile);
      if (!evo) continue;
      const meta = WEAPON_META_MAP[weaponId];
      offers.push({
        id: `forge-evolve-${weaponId}`,
        title: `Evolución: ${evo.titlePrefix} ${meta.shortLabel}`,
        tag: 'Forja',
        targetWeapon: weaponId,
        serviceKey: 'evolve_weapon',
        goldCost: applyDiscount(75 + Math.max(0, stageNumber - 1) * 14, discountPct),
        summary: `Evoluciona ${meta.label}: ${evo.summary}.`,
        reactionHint: `Requisito cumplido (Forja +${evo.minForgeLevel} o Maestría Rango ${evo.minMasteryRank})`,
        glyph: '✦',
        accentColor: '#fde047',
        effect: { kind: 'weapon_evolve', targetId: weaponId },
      });
      break;
    }
  }

  // If carrying only 1 weapon and no evolution offer took slot 2, offer Master Deep Overclock
  if (offers.length < 2) {
    const activeMeta = WEAPON_META_MAP[player.activeWeapon];
    const activeLvl = player.weaponLevels[player.activeWeapon] ?? 0;
    const overclockCost = applyDiscount(
      computeDeepForgeCost(BLACKSMITH_FORGE_PRICING.overclockBaseCost, activeLvl, blacksmithUses),
      discountPct,
    );
    offers.push({
      id: `forge-active-overclock-${player.activeWeapon}-${activeLvl}`,
      title: `Templado Maestro: ${activeMeta.shortLabel}`,
      tag: 'Forja',
      targetWeapon: player.activeWeapon,
      goldCost: overclockCost,
      summary: `Refuerza tu arma equipada (${activeMeta.label}) con +30% daño directo y -14% enfriamiento.`,
      reactionHint: `Forja Profunda ${activeMeta.label} (+${activeLvl} → +${activeLvl + 1}) · +55%/nivel`,
      effect: { kind: 'weapon_overclock', targetId: player.activeWeapon },
    });
  }

  // Slot 3: High-value gold sink — Sealed Rare/Epic Relic Draft scaled by stage & repeat purchases
  const sealedCost = applyDiscount(computeSealedRelicCost(stageNumber, sealedRelicPurchases), discountPct);
  offers.push({
    ...BLACKSMITH_SEALED_RELIC_SPEC,
    goldCost: sealedCost,
    reactionHint: `Abre un draft inmediato de 3 Reliquias Raras/Épicas (Etapa ${Math.max(1, stageNumber)})`,
    effect: { kind: 'sealed_relic', targetId: 'sealed_relic' },
  });

  return offers.slice(0, BLACKSMITH_FORGE_PRICING.maxOffers);
}

/**
 * Servicios del CURANDERO (Healer) pagados con Oro + inflación progresiva por uso (+42%).
 * Incluye Purga de Maldición / Purificación de Arma Maldita / Restauración de Vida Máxima.
 */
export function buildHealerServices(
  player: PlayerEntity,
  curses: number,
  healerUses = 0,
  stageNumber = 1,
  discountPct = 0,
): UpgradeOption[] {
  const { mend, vitality, purify, manaTonic } = HEALER_SERVICES_CATALOG;
  const inflate = (base: number) =>
    applyDiscount(computeInflatedCost(base, healerUses, ECONOMY_BALANCE.healerInflationPerUse), discountPct);
  const compromisedMaxHp = player.maxHp < BASE_PLAYER_STATS.maxHp;
  const activeItem = player.weaponItems?.[player.activeWeapon];
  const hasCursedWeapon = Boolean(activeItem && activeItem.tier === 'cursed' && !activeItem.cursePurified);

  const services: UpgradeOption[] = [
    {
      ...mend,
      goldCost: inflate(mend.goldCost),
      reactionHint: `Vida actual: ${Math.round(player.hp)}/${Math.round(player.maxHp)}${discountPct > 0 ? ` · -${Math.round(discountPct * 100)}% Facción` : ''}`,
      effect: { kind: 'healer_service', targetId: 'heal_hp' },
    },
    {
      ...vitality,
      goldCost: inflate(vitality.goldCost),
      reactionHint: `Vida Máxima: ${Math.round(player.maxHp)} → ${Math.round(player.maxHp) + 1}`,
      effect: { kind: 'healer_service', targetId: 'max_hp' },
    },
  ];

  if (curses > 0 || compromisedMaxHp || hasCursedWeapon) {
    const stagePremium = Math.max(0, Math.floor(stageNumber) - 1) * 12;
    const hintParts: string[] = [];
    if (curses > 0) hintParts.push(`Maldiciones: ${curses} → ${curses - 1}`);
    if (hasCursedWeapon) hintParts.push('Purifica desventaja del arma maldita');
    if (compromisedMaxHp) hintParts.push(`Vida Máx: ${Math.round(player.maxHp)} → ${Math.round(player.maxHp) + 1}`);
    services.push({
      ...purify,
      title: curses > 0 || hasCursedWeapon ? purify.title : 'Restauración de Vigor',
      goldCost: inflate(purify.goldCost + stagePremium),
      reactionHint: hintParts.join(' · '),
      effect: { kind: 'healer_service', targetId: 'purify_curse' },
    });
  } else {
    services.push({
      ...manaTonic,
      goldCost: inflate(manaTonic.goldCost),
      reactionHint: `Maná Máximo: ${Math.round(player.maxMana)} → ${Math.round(player.maxMana) + 20}`,
      effect: { kind: 'healer_service', targetId: 'mana_tonic' },
    });
  }

  return services;
}
