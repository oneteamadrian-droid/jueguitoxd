import {
  BLACKSMITH_FORGE_PRICING,
  BLACKSMITH_OVERCLOCK_MIN_COOLDOWN,
  BLACKSMITH_SOLO_FLICK_OFFER,
  BLACKSMITH_WEAPON_OFFERS,
  HEALER_SERVICES_CATALOG,
} from '../data/upgradesCatalog';
import { WEAPON_META_MAP } from '../data/weapons';
import type { PlayerEntity, UpgradeOption } from './types';

export { CURSED_PACT_POOL, STAGE_PERK_POOL, UPGRADE_POOL } from '../data/upgradesCatalog';

/**
 * Mejoras específicas del HERRERO (Blacksmith):
 * Generadas EXCLUSIVAMENTE para las 1 o 2 armas que el jugador lleva equipadas.
 * Cada forja cuesta Oro y sube el Nivel de Forja (+1) de esa arma específica.
 */
export function buildBlacksmithUpgrades(player: PlayerEntity): UpgradeOption[] {
  const offers: UpgradeOption[] = [];

  for (const weaponId of player.unlockedWeapons) {
    const meta = WEAPON_META_MAP[weaponId];
    const spec = BLACKSMITH_WEAPON_OFFERS[weaponId];
    const lvl = player.weaponLevels[weaponId] ?? 0;
    const baseCost = BLACKSMITH_FORGE_PRICING.baseCost + lvl * BLACKSMITH_FORGE_PRICING.costPerLevel;

    if (weaponId === 'flick') {
      offers.push({
        id: `${spec.idPrefix}-${lvl}`,
        title: `Forjar ${meta.shortLabel}: ${spec.titleSuffix}`,
        tag: 'Forja',
        targetWeapon: 'flick',
        goldCost: baseCost + spec.costOffset,
        summary: spec.summary,
        reactionHint: `Nivel actual de ${meta.label}: +${lvl} → +${lvl + 1}`,
        apply: (p) => {
          p.stats.flickCooldown = Math.max(0.09, +(p.stats.flickCooldown * 0.78).toFixed(3));
          p.stats.flickSpeed = Math.min(1650, p.stats.flickSpeed + 220);
          p.weaponLevels.flick += 1;
        },
      });
      if (player.unlockedWeapons.length === 1) {
        const soloSpec = BLACKSMITH_SOLO_FLICK_OFFER;
        offers.push({
          id: `${soloSpec.idPrefix}-${lvl}`,
          title: `Forjar ${meta.shortLabel}: ${soloSpec.titleSuffix}`,
          tag: 'Forja',
          targetWeapon: 'flick',
          goldCost: baseCost + soloSpec.costOffset,
          summary: soloSpec.summary,
          reactionHint: `Nivel actual de ${meta.label}: +${lvl} → +${lvl + 1}`,
          apply: (p) => {
            p.stats.flickDamage = Math.round(p.stats.flickDamage * 1.32);
            p.stats.flickManaBonus += 5;
            p.weaponLevels.flick += 1;
          },
        });
      }
    } else if (weaponId === 'shotgun') {
      offers.push({
        id: `${spec.idPrefix}-${lvl}`,
        title: `Forjar ${meta.shortLabel}: ${spec.titleSuffix}`,
        tag: 'Forja',
        targetWeapon: 'shotgun',
        goldCost: baseCost + spec.costOffset,
        summary: spec.summary,
        reactionHint: `Perdigones: ${player.stats.shotgunPellets} → ${player.stats.shotgunPellets + 2} · Nivel +${lvl + 1}`,
        apply: (p) => {
          p.stats.shotgunPellets = Math.min(11, p.stats.shotgunPellets + 2);
          p.stats.shotgunDamage = Math.round(p.stats.shotgunDamage * 1.25);
          p.weaponLevels.shotgun += 1;
        },
      });
    } else if (weaponId === 'sniper') {
      offers.push({
        id: `${spec.idPrefix}-${lvl}`,
        title: `Forjar ${meta.shortLabel}: ${spec.titleSuffix}`,
        tag: 'Forja',
        targetWeapon: 'sniper',
        goldCost: baseCost + spec.costOffset,
        summary: spec.summary,
        reactionHint: `Nivel actual de ${meta.label}: +${lvl} → +${lvl + 1}`,
        apply: (p) => {
          p.stats.sniperDamage = Math.round(p.stats.sniperDamage * 1.3);
          p.stats.sniperCooldown = Math.max(0.36, +(p.stats.sniperCooldown * 0.82).toFixed(3));
          p.stats.sniperShieldBreak = Math.min(3.0, +(p.stats.sniperShieldBreak + 0.8).toFixed(1));
          p.weaponLevels.sniper += 1;
        },
      });
    } else if (weaponId === 'plasma') {
      offers.push({
        id: `${spec.idPrefix}-${lvl}`,
        title: `Forjar ${meta.shortLabel}: ${spec.titleSuffix}`,
        tag: 'Forja',
        targetWeapon: 'plasma',
        goldCost: baseCost + spec.costOffset,
        summary: spec.summary,
        reactionHint: `Saltos: ${player.stats.plasmaChains} → ${player.stats.plasmaChains + 2} · Nivel +${lvl + 1}`,
        apply: (p) => {
          p.stats.plasmaChains = Math.min(8, p.stats.plasmaChains + 2);
          p.stats.plasmaDamage = Math.round(p.stats.plasmaDamage * 1.28);
          p.weaponLevels.plasma += 1;
        },
      });
    } else if (weaponId === 'rocket') {
      offers.push({
        id: `${spec.idPrefix}-${lvl}`,
        title: `Forjar ${meta.shortLabel}: ${spec.titleSuffix}`,
        tag: 'Forja',
        targetWeapon: 'rocket',
        goldCost: baseCost + spec.costOffset,
        summary: spec.summary,
        reactionHint: `Daño propio: ${player.stats.rocketSelfDamage} → 0 · Nivel +${lvl + 1}`,
        apply: (p) => {
          p.stats.rocketDamage = Math.round(p.stats.rocketDamage * 1.3);
          p.stats.rocketSplashRadius = Math.min(220, p.stats.rocketSplashRadius + 28);
          p.stats.rocketSelfDamage = 0;
          p.stats.rocketCooldown = Math.max(0.45, +(p.stats.rocketCooldown * 0.86).toFixed(3));
          p.weaponLevels.rocket += 1;
        },
      });
    }
  }

  // Always offer a third option: Overclock de Arma Activa
  const activeMeta = WEAPON_META_MAP[player.activeWeapon];
  const activeLvl = player.weaponLevels[player.activeWeapon] ?? 0;
  offers.push({
    id: `forge-active-overclock-${player.activeWeapon}-${activeLvl}`,
    title: `Templado Maestro: ${activeMeta.shortLabel}`,
    tag: 'Forja',
    targetWeapon: player.activeWeapon,
    goldCost: BLACKSMITH_FORGE_PRICING.overclockBaseCost + activeLvl * BLACKSMITH_FORGE_PRICING.costPerLevel,
    summary: `Refuerza tu arma equipada (${activeMeta.label}) con +35% daño directo y -14% enfriamiento.`,
    reactionHint: `Mejora exclusiva para ${activeMeta.label} (+${activeLvl} → +${activeLvl + 1})`,
    apply: (p) => {
      const minCd = BLACKSMITH_OVERCLOCK_MIN_COOLDOWN[p.activeWeapon];
      if (p.activeWeapon === 'flick') {
        p.stats.flickDamage = Math.round(p.stats.flickDamage * 1.35);
        p.stats.flickCooldown = Math.max(minCd, +(p.stats.flickCooldown * 0.86).toFixed(3));
      } else if (p.activeWeapon === 'shotgun') {
        p.stats.shotgunDamage = Math.round(p.stats.shotgunDamage * 1.35);
        p.stats.shotgunCooldown = Math.max(minCd, +(p.stats.shotgunCooldown * 0.86).toFixed(3));
      } else if (p.activeWeapon === 'sniper') {
        p.stats.sniperDamage = Math.round(p.stats.sniperDamage * 1.35);
        p.stats.sniperCooldown = Math.max(minCd, +(p.stats.sniperCooldown * 0.86).toFixed(3));
      } else if (p.activeWeapon === 'plasma') {
        p.stats.plasmaDamage = Math.round(p.stats.plasmaDamage * 1.35);
        p.stats.plasmaCooldown = Math.max(minCd, +(p.stats.plasmaCooldown * 0.86).toFixed(3));
      } else {
        p.stats.rocketDamage = Math.round(p.stats.rocketDamage * 1.35);
        p.stats.rocketCooldown = Math.max(minCd, +(p.stats.rocketCooldown * 0.86).toFixed(3));
      }
      p.weaponLevels[p.activeWeapon] += 1;
    },
  });

  return offers.slice(0, BLACKSMITH_FORGE_PRICING.maxOffers);
}

/**
 * Servicios del CURANDERO (Healer) pagados con Oro.
 */
export function buildHealerServices(player: PlayerEntity, curses: number): UpgradeOption[] {
  const { mend, vitality, purify, manaTonic } = HEALER_SERVICES_CATALOG;
  const services: UpgradeOption[] = [
    {
      ...mend,
      reactionHint: `Vida actual: ${Math.round(player.hp)}/${Math.round(player.maxHp)}`,
      apply: (p) => {
        p.hp = Math.min(p.maxHp, p.hp + 2);
        p.trailHp = Math.max(p.trailHp, p.hp);
        p.mana = Math.min(p.maxMana, p.mana + 45);
      },
    },
    {
      ...vitality,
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
      reactionHint: `Maldiciones activas: ${curses} → ${curses - 1}`,
      apply: (p) => {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        p.trailHp = Math.max(p.trailHp, p.hp);
      },
    });
  } else {
    services.push({
      ...manaTonic,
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
