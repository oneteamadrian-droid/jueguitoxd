import { computeInflatedCost, ECONOMY_BALANCE } from '../data/balance';
import {
  BLACKSMITH_FORGE_PRICING,
  BLACKSMITH_OVERCLOCK_MIN_COOLDOWN,
  HEALER_SERVICES_CATALOG,
} from '../data/upgradesCatalog';
import { EXPANDED_WEAPON_FORGE_PATHS } from '../data/weaponUpgrades';
import { WEAPON_META_MAP } from '../data/weapons';
import type { PlayerEntity, UpgradeOption } from './types';

export { CURSED_PACT_POOL, STAGE_PERK_POOL, UPGRADE_POOL } from '../data/upgradesCatalog';

/**
 * Mejoras específicas del HERRERO (Blacksmith):
 * Generadas EXCLUSIVAMENTE para las 1 o 2 armas que el jugador lleva equipadas.
 * Ahora con 3 rutas de mejora expandidas por arma y escalado progresivo de precios por uso (+40%).
 */
export function buildBlacksmithUpgrades(
  player: PlayerEntity,
  blacksmithUses = 0,
): UpgradeOption[] {
  const offers: UpgradeOption[] = [];

  for (const weaponId of player.unlockedWeapons) {
    const meta = WEAPON_META_MAP[weaponId];
    const paths = EXPANDED_WEAPON_FORGE_PATHS[weaponId];
    const lvl = player.weaponLevels[weaponId] ?? 0;
    const rawBase = BLACKSMITH_FORGE_PRICING.baseCost + lvl * BLACKSMITH_FORGE_PRICING.costPerLevel;
    const spec = paths[lvl % paths.length];
    const goldCost = computeInflatedCost(
      rawBase + spec.costOffset,
      blacksmithUses,
      ECONOMY_BALANCE.blacksmithInflationPerUse,
    );

    offers.push({
      id: `${spec.idPrefix}-${lvl}`,
      title: `Forjar ${meta.shortLabel}: ${spec.titleSuffix}`,
      tag: 'Forja',
      targetWeapon: weaponId,
      goldCost,
      summary: spec.summary,
      reactionHint: `Nivel de ${meta.label}: +${lvl} → +${lvl + 1}${blacksmithUses > 0 ? ` · Inflación +${Math.round(blacksmithUses * 40)}%` : ''}`,
      apply: spec.apply,
    });

    if (player.unlockedWeapons.length === 1 && paths.length > 1) {
      const altSpec = paths[(lvl + 1) % paths.length];
      offers.push({
        id: `${altSpec.idPrefix}-${lvl}`,
        title: `Forjar ${meta.shortLabel}: ${altSpec.titleSuffix}`,
        tag: 'Forja',
        targetWeapon: weaponId,
        goldCost: computeInflatedCost(
          rawBase + altSpec.costOffset,
          blacksmithUses,
          ECONOMY_BALANCE.blacksmithInflationPerUse,
        ),
        summary: altSpec.summary,
        reactionHint: `Ruta alternativa ${meta.label}: +${lvl} → +${lvl + 1}`,
        apply: altSpec.apply,
      });
    }
  }

  // Always offer a third option: Overclock de Arma Activa
  const activeMeta = WEAPON_META_MAP[player.activeWeapon];
  const activeLvl = player.weaponLevels[player.activeWeapon] ?? 0;
  const rawOverclock = BLACKSMITH_FORGE_PRICING.overclockBaseCost + activeLvl * BLACKSMITH_FORGE_PRICING.costPerLevel;
  offers.push({
    id: `forge-active-overclock-${player.activeWeapon}-${activeLvl}`,
    title: `Templado Maestro: ${activeMeta.shortLabel}`,
    tag: 'Forja',
    targetWeapon: player.activeWeapon,
    goldCost: computeInflatedCost(rawOverclock, blacksmithUses, ECONOMY_BALANCE.blacksmithInflationPerUse),
    summary: `Refuerza tu arma equipada (${activeMeta.label}) con +30% daño directo y -14% enfriamiento.`,
    reactionHint: `Mejora exclusiva para ${activeMeta.label} (+${activeLvl} → +${activeLvl + 1})`,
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
      } else {
        p.stats.rocketDamage = Math.round(p.stats.rocketDamage * 1.3);
        p.stats.rocketCooldown = Math.max(minCd, +(p.stats.rocketCooldown * 0.86).toFixed(3));
      }
      p.weaponLevels[p.activeWeapon] += 1;
    },
  });

  return offers.slice(0, BLACKSMITH_FORGE_PRICING.maxOffers);
}

/**
 * Servicios del CURANDERO (Healer) pagados con Oro + inflación progresiva por uso (+40%).
 */
export function buildHealerServices(
  player: PlayerEntity,
  curses: number,
  healerUses = 0,
): UpgradeOption[] {
  const { mend, vitality, purify, manaTonic } = HEALER_SERVICES_CATALOG;
  const inflate = (base: number) => computeInflatedCost(base, healerUses, ECONOMY_BALANCE.healerInflationPerUse);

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

  if (curses > 0) {
    services.push({
      ...purify,
      goldCost: inflate(purify.goldCost),
      reactionHint: `Maldiciones activas: ${curses} → ${curses - 1}`,
      apply: (p) => {
        p.hp = Math.min(p.maxHp, p.hp + 1);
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
