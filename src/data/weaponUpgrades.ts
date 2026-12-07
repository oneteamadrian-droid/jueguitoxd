import type { PlayerEntity, WeaponId } from '../core/types';
import {
  capExoticDamageMult,
  getCoreForgeIncrementalStep,
  getExoticForgeIncrementalStep,
} from '../core/combat/combatCaps';
import { WEAPON_LIST, type WeaponMeta } from './weapons';

export interface ExpandedWeaponForgeSpec {
  readonly idPrefix: string;
  readonly titleSuffix: string;
  readonly summary: string;
  readonly costOffset: number;
  readonly apply: (p: PlayerEntity) => void;
}

function buildExoticForgePaths(meta: WeaponMeta): readonly ExpandedWeaponForgeSpec[] {
  const id = meta.id;
  const tagA = meta.tags[0];
  const tagB = meta.tags[1];
  const path2Summary =
    tagA === 'bounce' || tagB === 'bounce'
      ? `Añade +1 rebote universal, +1 perforación y potencia ${meta.shortLabel} (+18%).`
      : tagA === 'frost' || tagB === 'frost'
        ? `Imbuye Munición Criogénica (detona Choque Térmico) y +20 Maná máx. para ${meta.shortLabel}.`
        : tagA === 'poison' || tagB === 'poison'
          ? `Imbuye Veneno Corrosivo universal y +1 perforación con ${meta.shortLabel}.`
          : tagA === 'chain' || tagB === 'chain'
            ? `Activa Bobina Voltaica universal y +2.0 regen de Maná con ${meta.shortLabel}.`
            : tagA === 'fire' || tagB === 'fire' || tagA === 'explosive' || tagB === 'explosive'
              ? `Activa Carga Volátil (bajas explotan) y +15% daño de arsenal con ${meta.shortLabel}.`
              : `Aumenta +0.35× daño crítico y +1 perforación universal con ${meta.shortLabel}.`;

  return [
    {
      idPrefix: `forge-${id}-attachment`,
      titleSuffix: meta.forgeAttachment,
      summary: `Forja dedicada de ${meta.label}: escala daño base (+24%×rareza) y reduce enfriamiento.`,
      costOffset: 0,
      apply: (p) => {
        const step = getExoticForgeIncrementalStep(p.weaponLevels[id] ?? 0, 1.06);
        p.weaponLevels[id] = (p.weaponLevels[id] ?? 0) + 1;
        p.stats.exoticDamageMult = capExoticDamageMult((p.stats.exoticDamageMult ?? 1) * step);
      },
    },
    {
      idPrefix: `forge-${id}-synergy`,
      titleSuffix: 'Acople Elemental',
      summary: path2Summary,
      costOffset: 10,
      apply: (p) => {
        p.weaponLevels[id] = (p.weaponLevels[id] ?? 0) + 1;
        if (tagA === 'bounce' || tagB === 'bounce') {
          p.synergies.ricochet = Math.min(5, p.synergies.ricochet + 1);
          p.stats.pierceCount += 1;
        } else if (tagA === 'frost' || tagB === 'frost') {
          p.synergies.cryoRounds = true;
          p.stats.maxMana += 20;
          p.maxMana = p.stats.maxMana;
          p.mana = Math.min(p.maxMana, p.mana + 20);
        } else if (tagA === 'poison' || tagB === 'poison') {
          p.synergies.venomRounds = true;
          p.stats.pierceCount += 1;
        } else if (tagA === 'chain' || tagB === 'chain') {
          p.synergies.chainLightning = true;
          p.stats.manaRegen = +(p.stats.manaRegen + 2.0).toFixed(2);
        } else if (tagA === 'fire' || tagB === 'fire' || tagA === 'explosive' || tagB === 'explosive') {
          p.synergies.volatileKills = true;
          const step = getExoticForgeIncrementalStep((p.weaponLevels[id] ?? 1) - 1, 1.1);
          p.stats.exoticDamageMult = capExoticDamageMult((p.stats.exoticDamageMult ?? 1) * step);
        } else {
          p.stats.reflexCritMultiplier = +(p.stats.reflexCritMultiplier + 0.35).toFixed(2);
          p.stats.pierceCount += 1;
        }
      },
    },
    {
      idPrefix: `forge-${id}-overclock`,
      titleSuffix: 'Cámara de Sobrepresión',
      summary: `Aumenta +12% cadencia y +15 Maná máx. + escalado directo de ${meta.shortLabel}.`,
      costOffset: 14,
      apply: (p) => {
        p.weaponLevels[id] = (p.weaponLevels[id] ?? 0) + 1;
        p.stats.exoticCooldownMult = Math.max(0.55, +((p.stats.exoticCooldownMult ?? 1) * 0.9).toFixed(3));
        p.stats.maxMana += 15;
        p.maxMana = p.stats.maxMana;
        p.mana = Math.min(p.maxMana, p.mana + 15);
      },
    },
  ];
}

const BASE_WEAPON_FORGE_PATHS: Record<
  'flick' | 'shotgun' | 'sniper' | 'plasma' | 'rocket' | 'stinger',
  readonly ExpandedWeaponForgeSpec[]
> = {
  flick: [
    {
      idPrefix: 'forge-flick-cadence',
      titleSuffix: 'Cañón Acelerado',
      summary: '+22% cadencia y +220 vel. de proyectil exclusivamente para Pulso Táctico.',
      costOffset: 0,
      apply: (p) => {
        p.stats.flickCooldown = Math.max(0.09, +(p.stats.flickCooldown * 0.78).toFixed(3));
        p.stats.flickSpeed = Math.min(1650, p.stats.flickSpeed + 220);
        p.weaponLevels.flick += 1;
      },
    },
    {
      idPrefix: 'forge-flick-core',
      titleSuffix: 'Núcleo Sobrecalentado',
      summary: '+32% daño de Pulso Táctico y +5 Maná extra recuperado en cada acierto.',
      costOffset: 8,
      apply: (p) => {
        p.stats.flickDamage = Math.round(p.stats.flickDamage * getCoreForgeIncrementalStep(p.weaponLevels.flick, 1.32));
        p.stats.flickManaBonus += 3;
        p.weaponLevels.flick += 1;
      },
    },
    {
      idPrefix: 'forge-flick-pierce',
      titleSuffix: 'Estriado Perforante',
      summary: '+1 perforación y +1 rebote balístico en todo el arsenal + +18% daño Pulso.',
      costOffset: 12,
      apply: (p) => {
        p.stats.pierceCount += 1;
        p.synergies.ricochet = Math.min(5, p.synergies.ricochet + 1);
        p.stats.flickDamage = Math.round(p.stats.flickDamage * getCoreForgeIncrementalStep(p.weaponLevels.flick, 1.18));
        p.weaponLevels.flick += 1;
      },
    },
  ],
  shotgun: [
    {
      idPrefix: 'forge-shotgun-choke',
      titleSuffix: 'Boca Estriada',
      summary: '+2 perdigones por disparo y +25% daño exclusivamente a la Escopeta de Metralla.',
      costOffset: 0,
      apply: (p) => {
        p.stats.shotgunPellets = Math.min(11, p.stats.shotgunPellets + 2);
        p.stats.shotgunDamage = Math.round(p.stats.shotgunDamage * getCoreForgeIncrementalStep(p.weaponLevels.shotgun, 1.25));
        p.weaponLevels.shotgun += 1;
      },
    },
    {
      idPrefix: 'forge-shotgun-thermite',
      titleSuffix: 'Cartucho Termita',
      summary: '+20% daño de Escopeta, -16% recarga y las bajas explotan (Carga Volátil).',
      costOffset: 10,
      apply: (p) => {
        p.stats.shotgunDamage = Math.round(p.stats.shotgunDamage * getCoreForgeIncrementalStep(p.weaponLevels.shotgun, 1.2));
        p.stats.shotgunCooldown = Math.max(0.28, +(p.stats.shotgunCooldown * 0.84).toFixed(3));
        p.synergies.volatileKills = true;
        p.weaponLevels.shotgun += 1;
      },
    },
    {
      idPrefix: 'forge-shotgun-breach',
      titleSuffix: 'Culata de Asedio',
      summary: '+1 perdigón, +1 perforación universal y +20% velocidad de disparo Escopeta.',
      costOffset: 14,
      apply: (p) => {
        p.stats.shotgunPellets = Math.min(11, p.stats.shotgunPellets + 1);
        p.stats.pierceCount += 1;
        p.stats.shotgunCooldown = Math.max(0.28, +(p.stats.shotgunCooldown * 0.8).toFixed(3));
        p.weaponLevels.shotgun += 1;
      },
    },
  ],
  sniper: [
    {
      idPrefix: 'forge-sniper-rail',
      titleSuffix: 'Bobina Rompe-Escudos',
      summary: '+30% daño de Rifle Riel, -18% recarga y daño ×2 contra escudos de energía.',
      costOffset: 0,
      apply: (p) => {
        p.stats.sniperDamage = Math.round(p.stats.sniperDamage * getCoreForgeIncrementalStep(p.weaponLevels.sniper, 1.3));
        p.stats.sniperCooldown = Math.max(0.36, +(p.stats.sniperCooldown * 0.82).toFixed(3));
        p.stats.sniperShieldBreak = Math.min(3.0, +(p.stats.sniperShieldBreak + 0.8).toFixed(1));
        p.weaponLevels.sniper += 1;
      },
    },
    {
      idPrefix: 'forge-sniper-optic',
      titleSuffix: 'Óptica de Ejecución',
      summary: '+0.45× daño crítico de reflejo, +1 perforación y +18% daño Riel.',
      costOffset: 10,
      apply: (p) => {
        p.stats.reflexCritMultiplier = +(p.stats.reflexCritMultiplier + 0.45).toFixed(2);
        p.stats.pierceCount += 1;
        p.stats.sniperDamage = Math.round(p.stats.sniperDamage * getCoreForgeIncrementalStep(p.weaponLevels.sniper, 1.18));
        p.weaponLevels.sniper += 1;
      },
    },
    {
      idPrefix: 'forge-sniper-capacitor',
      titleSuffix: 'Condensador Ligero',
      summary: '-24% enfriamiento del Rifle Riel y +20 Maná máximo.',
      costOffset: 10,
      apply: (p) => {
        p.stats.sniperCooldown = Math.max(0.35, +(p.stats.sniperCooldown * 0.76).toFixed(3));
        p.stats.maxMana += 20;
        p.maxMana = p.stats.maxMana;
        p.mana = Math.min(p.maxMana, p.mana + 20);
        p.weaponLevels.sniper += 1;
      },
    },
  ],
  plasma: [
    {
      idPrefix: 'forge-plasma-tesla',
      titleSuffix: 'Bifurcación Tesla',
      summary: '+2 saltos de rayo adicionales y +28% daño exclusivamente para el Arco Voltaico.',
      costOffset: 0,
      apply: (p) => {
        p.stats.plasmaChains = Math.min(8, p.stats.plasmaChains + 2);
        p.stats.plasmaDamage = Math.round(p.stats.plasmaDamage * getCoreForgeIncrementalStep(p.weaponLevels.plasma, 1.28));
        p.weaponLevels.plasma += 1;
      },
    },
    {
      idPrefix: 'forge-plasma-cryo',
      titleSuffix: 'Reactor Criovoltaico',
      summary: 'Imbuye Munición Criogénica (detona Choque Térmico en cadena) y +18% daño Volta.',
      costOffset: 12,
      apply: (p) => {
        p.synergies.cryoRounds = true;
        p.stats.plasmaDamage = Math.round(p.stats.plasmaDamage * getCoreForgeIncrementalStep(p.weaponLevels.plasma, 1.18));
        p.weaponLevels.plasma += 1;
      },
    },
    {
      idPrefix: 'forge-plasma-surge',
      titleSuffix: 'Bobina de Sobretensión',
      summary: '-20% enfriamiento Voltaico, +1 salto eléctrico y +2.0 regen de Maná.',
      costOffset: 10,
      apply: (p) => {
        p.stats.plasmaCooldown = Math.max(0.18, +(p.stats.plasmaCooldown * 0.8).toFixed(3));
        p.stats.plasmaChains = Math.min(8, p.stats.plasmaChains + 1);
        p.stats.manaRegen = +(p.stats.manaRegen + 2.0).toFixed(2);
        p.weaponLevels.plasma += 1;
      },
    },
  ],
  rocket: [
    {
      idPrefix: 'forge-rocket-warhead',
      titleSuffix: 'Ojiva Blindada',
      summary: '+30% daño explosivo, +28px radio y elimina el daño propio del Lanzacohetes.',
      costOffset: 0,
      apply: (p) => {
        p.stats.rocketDamage = Math.round(p.stats.rocketDamage * getCoreForgeIncrementalStep(p.weaponLevels.rocket, 1.3));
        p.stats.rocketSplashRadius = Math.min(220, p.stats.rocketSplashRadius + 28);
        p.stats.rocketSelfDamage = 0;
        p.stats.rocketCooldown = Math.max(0.45, +(p.stats.rocketCooldown * 0.86).toFixed(3));
        p.weaponLevels.rocket += 1;
      },
    },
    {
      idPrefix: 'forge-rocket-cluster',
      titleSuffix: 'Ojiva de Racimo',
      summary: 'Activa Prisma Divisor + Carga Volátil y +20% daño del Lanzacohetes.',
      costOffset: 14,
      apply: (p) => {
        p.synergies.splitOnHit = true;
        p.synergies.volatileKills = true;
        p.stats.rocketDamage = Math.round(p.stats.rocketDamage * getCoreForgeIncrementalStep(p.weaponLevels.rocket, 1.2));
        p.weaponLevels.rocket += 1;
      },
    },
    {
      idPrefix: 'forge-rocket-thruster',
      titleSuffix: 'Propulsor de Escoria',
      summary: '-22% enfriamiento del Lanzacohetes, +20px radio y +15% daño.',
      costOffset: 10,
      apply: (p) => {
        p.stats.rocketCooldown = Math.max(0.42, +(p.stats.rocketCooldown * 0.78).toFixed(3));
        p.stats.rocketSplashRadius = Math.min(220, p.stats.rocketSplashRadius + 20);
        p.stats.rocketDamage = Math.round(p.stats.rocketDamage * getCoreForgeIncrementalStep(p.weaponLevels.rocket, 1.15));
        p.weaponLevels.rocket += 1;
      },
    },
  ],
  stinger: [
    {
      idPrefix: 'forge-stinger-compound',
      titleSuffix: 'Aguijones Compuestos',
      summary: 'Reduce las cargas para detonar a 4 aguijones y +26% daño explosivo de supercombinación.',
      costOffset: 0,
      apply: (p) => {
        p.stats.stingerThreshold = Math.max(3, p.stats.stingerThreshold - 1);
        p.stats.stingerDetonationDamage = Math.round(p.stats.stingerDetonationDamage * getCoreForgeIncrementalStep(p.weaponLevels.stinger, 1.26));
        p.weaponLevels.stinger += 1;
      },
    },
    {
      idPrefix: 'forge-stinger-virulent',
      titleSuffix: 'Púas Virulentas',
      summary: 'Los aguijones envenenan al clavarse (detonan Explosión Ácida al acumularse) y +20% daño.',
      costOffset: 10,
      apply: (p) => {
        p.synergies.venomRounds = true;
        p.stats.stingerDamage = Math.round(p.stats.stingerDamage * getCoreForgeIncrementalStep(p.weaponLevels.stinger, 1.2));
        p.stats.stingerDetonationDamage = Math.round(p.stats.stingerDetonationDamage * getCoreForgeIncrementalStep(p.weaponLevels.stinger, 1.15));
        p.weaponLevels.stinger += 1;
      },
    },
    {
      idPrefix: 'forge-stinger-cryo',
      titleSuffix: 'Ráfaga Criogénica',
      summary: '-20% enfriamiento de Aguijoneador e imbuye Escarcha para detonar Choque Térmico.',
      costOffset: 12,
      apply: (p) => {
        p.synergies.cryoRounds = true;
        p.stats.stingerCooldown = Math.max(0.105, +(p.stats.stingerCooldown * 0.8).toFixed(3));
        p.stats.stingerDamage = Math.round(p.stats.stingerDamage * getCoreForgeIncrementalStep(p.weaponLevels.stinger, 1.15));
        p.weaponLevels.stinger += 1;
      },
    },
  ],
};

/**
 * Expanded weapon-specific forge paths for the Blacksmith (3 distinct paths × 32 weapons = 96 upgrades).
 */
export const EXPANDED_WEAPON_FORGE_PATHS: Readonly<Record<WeaponId, readonly ExpandedWeaponForgeSpec[]>> =
  WEAPON_LIST.reduce(
    (acc, meta) => {
      if (meta.id in BASE_WEAPON_FORGE_PATHS) {
        acc[meta.id] = BASE_WEAPON_FORGE_PATHS[meta.id as keyof typeof BASE_WEAPON_FORGE_PATHS];
      } else {
        acc[meta.id] = buildExoticForgePaths(meta);
      }
      return acc;
    },
    {} as Record<WeaponId, readonly ExpandedWeaponForgeSpec[]>,
  );
