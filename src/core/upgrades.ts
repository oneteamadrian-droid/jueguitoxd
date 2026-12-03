import {
  computeDeepForgeCost,
  computeInflatedCost,
  computeSealedRelicCost,
  ECONOMY_BALANCE,
} from '../data/balance';
import {
  BLACKSMITH_FORGE_PRICING,
  BLACKSMITH_OVERCLOCK_MIN_COOLDOWN,
  BLACKSMITH_SEALED_RELIC_SPEC,
  HEALER_SERVICES_CATALOG,
} from '../data/upgradesCatalog';
import { EXPANDED_WEAPON_FORGE_PATHS } from '../data/weaponUpgrades';
import { WEAPON_META_MAP } from '../data/weapons';
import { BASE_PLAYER_STATS } from './config';
import type { PlayerEntity, UpgradeOption } from './types';

export { CURSED_PACT_POOL, STAGE_PERK_POOL, UPGRADE_POOL } from '../data/upgradesCatalog';

/**
 * Mejoras específicas del HERRERO (Blacksmith):
 * - Forja Profunda (+55% coste exponencial por nivel de arma) exclusiva para armas equipadas
 * - Reliquia Sellada de Pago (85-145+ AU escalados por etapa) que abre un draft Raro/Épico.
 */
export function buildBlacksmithUpgrades(
  player: PlayerEntity,
  blacksmithUses = 0,
  stageNumber = 1,
  sealedRelicPurchases = 0,
): UpgradeOption[] {
  const offers: UpgradeOption[] = [];

  for (const weaponId of player.unlockedWeapons) {
    const meta = WEAPON_META_MAP[weaponId];
    const paths = EXPANDED_WEAPON_FORGE_PATHS[weaponId];
    const lvl = player.weaponLevels[weaponId] ?? 0;
    const spec = paths[lvl % paths.length];
    const goldCost = computeDeepForgeCost(
      BLACKSMITH_FORGE_PRICING.baseCost + spec.costOffset,
      lvl,
      blacksmithUses,
    );

    offers.push({
      id: `${spec.idPrefix}-${lvl}`,
      title: `Forja Profunda ${meta.shortLabel}: ${spec.titleSuffix}`,
      tag: 'Forja',
      targetWeapon: weaponId,
      goldCost,
      summary: spec.summary,
      reactionHint: `Nivel ${meta.label}: +${lvl} → +${lvl + 1} · Escalado +55%/nivel`,
      apply: spec.apply,
    });
  }

  // If carrying only 1 weapon, offer Master Deep Overclock as the 2nd forge slot
  if (offers.length < 2) {
    const activeMeta = WEAPON_META_MAP[player.activeWeapon];
    const activeLvl = player.weaponLevels[player.activeWeapon] ?? 0;
    const overclockCost = computeDeepForgeCost(
      BLACKSMITH_FORGE_PRICING.overclockBaseCost,
      activeLvl,
      blacksmithUses,
    );
    offers.push({
      id: `forge-active-overclock-${player.activeWeapon}-${activeLvl}`,
      title: `Templado Maestro: ${activeMeta.shortLabel}`,
      tag: 'Forja',
      targetWeapon: player.activeWeapon,
      goldCost: overclockCost,
      summary: `Refuerza tu arma equipada (${activeMeta.label}) con +30% daño directo y -14% enfriamiento.`,
      reactionHint: `Forja Profunda ${activeMeta.label} (+${activeLvl} → +${activeLvl + 1}) · +55%/nivel`,
      apply: (p) => {
        const minCd = BLACKSMITH_OVERCLOCK_MIN_COOLDOWN[p.activeWeapon];
        if (p.activeWeapon === 'flick') {
          p.stats.flickDamage = Math.round(p.stats.flickDamage * 1.3);
          p.stats.flickCooldown = Math.max(minCd, +(p.stats.flickCooldown * 0.86).toFixed(3));
        } else if (p.activeWeapon === 'shotgun') {
          p.stats.shotgunDamage = Math.round(p.stats.shotgunDamage * 1.3);
          p.stats.shotgunCooldown = Math.max(minCd, +(p.stats.shotgunCooldown * 0.86).toFixed(3));
        } else if (p.activeWeapon === 'sniper') {
          p.stats.sniperDamage = Math.round(p.stats.sniperDamage * 1.3);
          p.stats.sniperCooldown = Math.max(minCd, +(p.stats.sniperCooldown * 0.86).toFixed(3));
        } else if (p.activeWeapon === 'plasma') {
          p.stats.plasmaDamage = Math.round(p.stats.plasmaDamage * 1.3);
          p.stats.plasmaCooldown = Math.max(minCd, +(p.stats.plasmaCooldown * 0.86).toFixed(3));
        } else if (p.activeWeapon === 'stinger') {
          p.stats.stingerDamage = Math.round(p.stats.stingerDamage * 1.3);
          p.stats.stingerDetonationDamage = Math.round(p.stats.stingerDetonationDamage * 1.25);
          p.stats.stingerCooldown = Math.max(minCd, +(p.stats.stingerCooldown * 0.86).toFixed(3));
        } else if (p.activeWeapon === 'rocket') {
          p.stats.rocketDamage = Math.round(p.stats.rocketDamage * 1.3);
          p.stats.rocketCooldown = Math.max(minCd, +(p.stats.rocketCooldown * 0.86).toFixed(3));
        } else {
          p.stats.exoticDamageMult = +((p.stats.exoticDamageMult ?? 1) * 1.12).toFixed(3);
          p.stats.exoticCooldownMult = Math.max(0.55, +((p.stats.exoticCooldownMult ?? 1) * 0.92).toFixed(3));
        }
        p.weaponLevels[p.activeWeapon] = (p.weaponLevels[p.activeWeapon] ?? 0) + 1;
      },
    });
  }

  // Slot 3: High-value gold sink — Sealed Rare/Epic Relic Draft scaled by stage & repeat purchases
  const sealedCost = computeSealedRelicCost(stageNumber, sealedRelicPurchases);
  offers.push({
    ...BLACKSMITH_SEALED_RELIC_SPEC,
    goldCost: sealedCost,
    reactionHint: `Abre un draft inmediato de 3 Reliquias Raras/Épicas (Etapa ${Math.max(1, stageNumber)})`,
    apply: () => {
      // Handled authoritatively by worldUpgrades.applyUpgradeById (opens Rare/Epic relic draft)
    },
  });

  return offers.slice(0, BLACKSMITH_FORGE_PRICING.maxOffers);
}

/**
 * Servicios del CURANDERO (Healer) pagados con Oro + inflación progresiva por uso (+42%).
 * Incluye Purga de Maldición / Restauración de Vida Máxima comprometida como sumidero premium.
 */
export function buildHealerServices(
  player: PlayerEntity,
  curses: number,
  healerUses = 0,
  stageNumber = 1,
): UpgradeOption[] {
  const { mend, vitality, purify, manaTonic } = HEALER_SERVICES_CATALOG;
  const inflate = (base: number) => computeInflatedCost(base, healerUses, ECONOMY_BALANCE.healerInflationPerUse);
  const compromisedMaxHp = player.maxHp < BASE_PLAYER_STATS.maxHp;

  const services: UpgradeOption[] = [
    {
      ...mend,
      goldCost: inflate(mend.goldCost),
      reactionHint: `Vida actual: ${Math.round(player.hp)}/${Math.round(player.maxHp)}`,
      apply: (p) => {
        p.hp = Math.min(p.maxHp, p.hp + 2);
        p.trailHp = Math.max(p.trailHp, p.hp);
        p.mana = Math.min(p.maxMana, p.mana + 45);
      },
    },
    {
      ...vitality,
      goldCost: inflate(vitality.goldCost),
      reactionHint: `Vida Máxima: ${Math.round(player.maxHp)} → ${Math.round(player.maxHp) + 1}`,
      apply: (p) => {
        p.stats.maxHp += 1;
        p.maxHp = p.stats.maxHp;
        p.hp = Math.min(p.maxHp, p.hp + 2);
        p.trailHp = Math.max(p.trailHp, p.hp);
      },
    },
  ];

  if (curses > 0 || compromisedMaxHp) {
    const stagePremium = Math.max(0, Math.floor(stageNumber) - 1) * 12;
    const hintParts: string[] = [];
    if (curses > 0) hintParts.push(`Maldiciones: ${curses} → ${curses - 1}`);
    if (compromisedMaxHp) hintParts.push(`Vida Máx: ${Math.round(player.maxHp)} → ${Math.round(player.maxHp) + 1}`);
    services.push({
      ...purify,
      title: curses > 0 ? purify.title : 'Restauración de Vigor',
      goldCost: inflate(purify.goldCost + stagePremium),
      reactionHint: hintParts.join(' · '),
      apply: (p) => {
        const effectiveMax = Math.min(p.stats.maxHp, p.maxHp);
        if (effectiveMax < BASE_PLAYER_STATS.maxHp) {
          p.stats.maxHp = effectiveMax + 1;
          p.maxHp = p.stats.maxHp;
        }
        p.hp = Math.min(p.maxHp, p.hp + 2);
        p.trailHp = Math.max(p.trailHp, p.hp);
      },
    });
  } else {
    services.push({
      ...manaTonic,
      goldCost: inflate(manaTonic.goldCost),
      reactionHint: `Maná Máximo: ${Math.round(player.maxMana)} → ${Math.round(player.maxMana) + 20}`,
      apply: (p) => {
        p.stats.maxMana += 20;
        p.maxMana = p.stats.maxMana;
        p.mana = p.maxMana;
        p.stats.manaRegen = +(p.stats.manaRegen + 1.5).toFixed(2);
      },
    });
  }

  return services;
}
