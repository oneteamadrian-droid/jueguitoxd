import { WEAPON_META_MAP } from './config';
import type { PlayerEntity, UpgradeOption, WeaponId } from './types';

/**
 * Reliquias Generales de Etapa:
 * NINGUNA está atada a un arma específica — todas funcionan con cualquier combinación
 * de las 2 armas que lleve el jugador y alteran mecánicas reales de combate.
 */
export const STAGE_PERK_POOL: readonly UpgradeOption[] = [
  {
    id: 'ricochet-prism',
    title: 'Rebote Balístico',
    tag: 'Balística',
    summary: 'Todos tus proyectiles rebotan en muros y pilares (+2 rebotes) ganando +25% daño por cada rebote.',
    reactionHint: 'Se combina con Prisma Divisor y cualquier arma equipada',
    apply: (player) => {
      player.synergies.ricochet = Math.min(4, player.synergies.ricochet + 2);
    },
  },
  {
    id: 'splitter-core',
    title: 'Prisma Divisor',
    tag: 'Sinergia',
    summary: 'Al impactar a un enemigo, tus proyectiles se dividen en 2 esquirlas angulares perforantes.',
    reactionHint: 'Las esquirlas heredan estados de Hielo, Veneno y Rayo',
    apply: (player) => {
      player.synergies.splitOnHit = true;
      player.stats.pierceCount += 1;
    },
  },
  {
    id: 'cryo-chamber',
    title: 'Munición Criogénica',
    tag: 'Elemental',
    summary: 'Todos tus ataques congelan enemigos (ralentización extrema). Recibes +20 Maná máximo.',
    reactionHint: 'Reacción: Hielo + Rayo = CHOQUE TÉRMICO expansivo',
    apply: (player) => {
      player.synergies.cryoRounds = true;
      player.stats.maxMana += 20;
      player.maxMana = player.stats.maxMana;
      player.mana = Math.min(player.maxMana, player.mana + 25);
    },
  },
  {
    id: 'venom-glands',
    title: 'Veneno Corrosivo',
    tag: 'Elemental',
    summary: 'Tus impactos infectan con toxina corrosiva que derrite vida y escudos con el tiempo.',
    reactionHint: 'Reacción: Veneno + Rayo = EXPLOSIÓN ÁCIDA en área',
    apply: (player) => {
      player.synergies.venomRounds = true;
    },
  },
  {
    id: 'voltaic-coil',
    title: 'Bobina Voltaica',
    tag: 'Elemental',
    summary: 'Tus ataques descargan arcos eléctricos hacia enemigos cercanos y detonan reacciones elementales.',
    reactionHint: 'Detona enemigos Congelados o Envenenados con cualquier arma',
    apply: (player) => {
      player.synergies.chainLightning = true;
      player.stats.manaRegen += 2.2;
    },
  },
  {
    id: 'phantom-slash',
    title: 'Filo Espectral',
    tag: 'Espada',
    summary: 'Tu corte cuerpo a cuerpo proyecta una onda perforante que recupera Maná al golpear.',
    reactionHint: 'Aumenta +20px el alcance seguro del corte (siempre disponible)',
    apply: (player) => {
      player.synergies.phantomSlash = true;
      player.stats.meleeRange = Math.min(138, player.stats.meleeRange + 20);
      player.stats.meleeDamage = Math.round(player.stats.meleeDamage * 1.2);
    },
  },
  {
    id: 'volatile-kills',
    title: 'Carga Volátil',
    tag: 'Sinergia',
    summary: 'Los enemigos eliminados explotan en metralla letal que daña a sus aliados y detona barriles.',
    reactionHint: 'Funciona con cualquier arma o baja cuerpo a cuerpo',
    apply: (player) => {
      player.synergies.volatileKills = true;
    },
  },
  {
    id: 'blood-siphon',
    title: 'Sifón Carmesí',
    tag: 'Sangre',
    summary: 'Cada 5 bajas restaura 1 Corazón y reduce el enfriamiento de tu Dash y Pulso de Ruptura.',
    reactionHint: 'Sustento agresivo universal para runs con Maldiciones',
    apply: (player) => {
      player.synergies.bloodSiphon = true;
      player.stats.dashCooldown = Math.max(0.5, +(player.stats.dashCooldown * 0.82).toFixed(3));
      player.stats.abilityCooldown = Math.max(5.5, +(player.stats.abilityCooldown * 0.8).toFixed(2));
    },
  },
];

/**
 * Pactos de Sacrificio (Altar Oscuro): generales, aplican a toda la build.
 */
export const CURSED_PACT_POOL: readonly UpgradeOption[] = [
  {
    id: 'pact-glass-cannon',
    title: 'Pacto de la Guadaña',
    tag: 'Pacto Oscuro',
    isCursed: true,
    curseCost: 1,
    summary: 'Sacrificas sangre máxima para desatar daño letal y proyectiles perforantes en todo tu arsenal.',
    buffText: '+45% daño general, +1 perforación y +1 Rebote',
    nerfText: '-1 Corazón máximo (mín. 2) · +1 Maldición',
    apply: (player) => {
      player.stats.flickDamage = Math.round(player.stats.flickDamage * 1.45);
      player.stats.sniperDamage = Math.round(player.stats.sniperDamage * 1.45);
      player.stats.rocketDamage = Math.round(player.stats.rocketDamage * 1.45);
      player.stats.shotgunDamage = Math.round(player.stats.shotgunDamage * 1.45);
      player.stats.plasmaDamage = Math.round(player.stats.plasmaDamage * 1.45);
      player.stats.meleeDamage = Math.round(player.stats.meleeDamage * 1.45);
      player.stats.pierceCount += 1;
      player.synergies.ricochet = Math.min(4, player.synergies.ricochet + 1);
      player.stats.maxHp = Math.max(2, player.stats.maxHp - 1);
      player.maxHp = player.stats.maxHp;
      player.hp = Math.min(player.hp, player.maxHp);
      player.trailHp = Math.min(player.trailHp, player.maxHp);
    },
  },
  {
    id: 'pact-storm-protocol',
    title: 'Pacto del Relámpago Negro',
    tag: 'Pacto Oscuro',
    isCursed: true,
    curseCost: 1,
    summary: 'Imbuye todos tus ataques con cadena eléctrica y división inmediata.',
    buffText: 'Activa Bobina Voltaica + Prisma Divisor + 40 Maná',
    nerfText: 'Armas cuestan +28% Maná · +1 Maldición',
    apply: (player) => {
      player.synergies.chainLightning = true;
      player.synergies.splitOnHit = true;
      player.stats.maxMana += 40;
      player.maxMana = player.stats.maxMana;
      player.mana = player.maxMana;
      player.stats.manaCostMultiplier = +(player.stats.manaCostMultiplier * 1.28).toFixed(2);
    },
  },
  {
    id: 'pact-frenzy',
    title: 'Pacto del Frenesí Carmesí',
    tag: 'Pacto Oscuro',
    isCursed: true,
    curseCost: 1,
    summary: 'Cadencia acelerada universal y recarga veloz de tu Pulso de Ruptura.',
    buffText: '+30% cadencia general, Filo Espectral y -35% CD Pulso',
    nerfText: 'Los enemigos se mueven +16% más rápido · +1 Maldición',
    apply: (player) => {
      player.stats.flickCooldown = Math.max(0.11, +(player.stats.flickCooldown * 0.7).toFixed(3));
      player.stats.sniperCooldown = Math.max(0.4, +(player.stats.sniperCooldown * 0.74).toFixed(3));
      player.stats.rocketCooldown = Math.max(0.48, +(player.stats.rocketCooldown * 0.74).toFixed(3));
      player.stats.shotgunCooldown = Math.max(0.32, +(player.stats.shotgunCooldown * 0.74).toFixed(3));
      player.stats.plasmaCooldown = Math.max(0.22, +(player.stats.plasmaCooldown * 0.74).toFixed(3));
      player.stats.abilityCooldown = Math.max(4.5, +(player.stats.abilityCooldown * 0.65).toFixed(2));
      player.synergies.phantomSlash = true;
      player.stats.enemySpeedModifier = +(player.stats.enemySpeedModifier * 1.16).toFixed(2);
    },
  },
  {
    id: 'pact-colossus',
    title: 'Pacto del Juggernaut',
    tag: 'Pacto Oscuro',
    isCursed: true,
    curseCost: 1,
    summary: 'Carcasa blindada y explosiones en baja a cambio de velocidad de desplazamiento.',
    buffText: '+3 Corazones máximos, curación total y Carga Volátil',
    nerfText: '-14% velocidad de movimiento · +1 Maldición',
    apply: (player) => {
      player.stats.maxHp += 3;
      player.maxHp = player.stats.maxHp;
      player.hp = player.maxHp;
      player.trailHp = player.maxHp;
      player.synergies.volatileKills = true;
      player.stats.moveSpeed = Math.max(210, Math.round(player.stats.moveSpeed * 0.86));
    },
  },
];

/**
 * Mejoras específicas del HERRERO (Blacksmith):
 * Generadas EXCLUSIVAMENTE para las 1 o 2 armas que el jugador lleva equipadas.
 * Cada forja cuesta Oro y sube el Nivel de Forja (+1) de esa arma específica.
 */
export function buildBlacksmithUpgrades(player: PlayerEntity): UpgradeOption[] {
  const offers: UpgradeOption[] = [];

  for (const weaponId of player.unlockedWeapons) {
    const meta = WEAPON_META_MAP[weaponId];
    const lvl = player.weaponLevels[weaponId] ?? 0;
    const baseCost = 35 + lvl * 20;

    if (weaponId === 'flick') {
      offers.push({
        id: `forge-flick-cadence-${lvl}`,
        title: `Forjar ${meta.shortLabel}: Cañón Acelerado`,
        tag: 'Forja',
        targetWeapon: 'flick',
        goldCost: baseCost,
        summary: 'Aumenta +22% la cadencia y +220 vel. de proyectil exclusivamente para Pulso Táctico.',
        reactionHint: `Nivel actual de ${meta.label}: +${lvl} → +${lvl + 1}`,
        apply: (p) => {
          p.stats.flickCooldown = Math.max(0.09, +(p.stats.flickCooldown * 0.78).toFixed(3));
          p.stats.flickSpeed = Math.min(1650, p.stats.flickSpeed + 220);
          p.weaponLevels.flick += 1;
        },
      });
      if (player.unlockedWeapons.length === 1) {
        offers.push({
          id: `forge-flick-core-${lvl}`,
          title: `Forjar ${meta.shortLabel}: Núcleo Sobrecalentado`,
          tag: 'Forja',
          targetWeapon: 'flick',
          goldCost: baseCost + 5,
          summary: '+32% daño de Pulso Táctico y +5 Maná extra recuperado en cada acierto.',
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
        id: `forge-shotgun-choke-${lvl}`,
        title: `Forjar ${meta.shortLabel}: Boca Estriada`,
        tag: 'Forja',
        targetWeapon: 'shotgun',
        goldCost: baseCost,
        summary: 'Añade +2 perdigones por disparo y +25% daño exclusivamente a la Escopeta de Metralla.',
        reactionHint: `Perdigones: ${player.stats.shotgunPellets} → ${player.stats.shotgunPellets + 2} · Nivel +${lvl + 1}`,
        apply: (p) => {
          p.stats.shotgunPellets = Math.min(11, p.stats.shotgunPellets + 2);
          p.stats.shotgunDamage = Math.round(p.stats.shotgunDamage * 1.25);
          p.weaponLevels.shotgun += 1;
        },
      });
    } else if (weaponId === 'sniper') {
      offers.push({
        id: `forge-sniper-rail-${lvl}`,
        title: `Forjar ${meta.shortLabel}: Bobina Rompe-Escudos`,
        tag: 'Forja',
        targetWeapon: 'sniper',
        goldCost: baseCost,
        summary: '+30% daño de Rifle Riel, -18% recarga y daño x2 contra escudos de energía.',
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
        id: `forge-plasma-tesla-${lvl}`,
        title: `Forjar ${meta.shortLabel}: Bifurcación Tesla`,
        tag: 'Forja',
        targetWeapon: 'plasma',
        goldCost: baseCost,
        summary: '+2 saltos de rayo adicionales y +28% daño exclusivamente para el Arco Voltaico.',
        reactionHint: `Saltos: ${player.stats.plasmaChains} → ${player.stats.plasmaChains + 2} · Nivel +${lvl + 1}`,
        apply: (p) => {
          p.stats.plasmaChains = Math.min(8, p.stats.plasmaChains + 2);
          p.stats.plasmaDamage = Math.round(p.stats.plasmaDamage * 1.28);
          p.weaponLevels.plasma += 1;
        },
      });
    } else if (weaponId === 'rocket') {
      offers.push({
        id: `forge-rocket-warhead-${lvl}`,
        title: `Forjar ${meta.shortLabel}: Ojiva Blindada`,
        tag: 'Forja',
        targetWeapon: 'rocket',
        goldCost: baseCost,
        summary: '+30% daño explosivo, +28px radio y elimina el daño propio del Lanzacohetes.',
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

  // Always offer a third option: Temple de Espada (cuerpo a cuerpo) or Overclock de Arma Activa
  const activeMeta = WEAPON_META_MAP[player.activeWeapon];
  const activeLvl = player.weaponLevels[player.activeWeapon] ?? 0;
  offers.push({
    id: `forge-active-overclock-${player.activeWeapon}-${activeLvl}`,
    title: `Templado Maestro: ${activeMeta.shortLabel}`,
    tag: 'Forja',
    targetWeapon: player.activeWeapon,
    goldCost: 45 + activeLvl * 20,
    summary: `Refuerza tu arma equipada (${activeMeta.label}) con +35% daño directo y -14% enfriamiento.`,
    reactionHint: `Mejora exclusiva para ${activeMeta.label} (+${activeLvl} → +${activeLvl + 1})`,
    apply: (p) => {
      if (p.activeWeapon === 'flick') {
        p.stats.flickDamage = Math.round(p.stats.flickDamage * 1.35);
        p.stats.flickCooldown = Math.max(0.09, +(p.stats.flickCooldown * 0.86).toFixed(3));
      } else if (p.activeWeapon === 'shotgun') {
        p.stats.shotgunDamage = Math.round(p.stats.shotgunDamage * 1.35);
        p.stats.shotgunCooldown = Math.max(0.28, +(p.stats.shotgunCooldown * 0.86).toFixed(3));
      } else if (p.activeWeapon === 'sniper') {
        p.stats.sniperDamage = Math.round(p.stats.sniperDamage * 1.35);
        p.stats.sniperCooldown = Math.max(0.35, +(p.stats.sniperCooldown * 0.86).toFixed(3));
      } else if (p.activeWeapon === 'plasma') {
        p.stats.plasmaDamage = Math.round(p.stats.plasmaDamage * 1.35);
        p.stats.plasmaCooldown = Math.max(0.18, +(p.stats.plasmaCooldown * 0.86).toFixed(3));
      } else {
        p.stats.rocketDamage = Math.round(p.stats.rocketDamage * 1.35);
        p.stats.rocketCooldown = Math.max(0.42, +(p.stats.rocketCooldown * 0.86).toFixed(3));
      }
      p.weaponLevels[p.activeWeapon] += 1;
    },
  });

  return offers.slice(0, 3);
}

/**
 * Servicios del CURANDERO (Healer) pagados con Oro.
 */
export function buildHealerServices(player: PlayerEntity, curses: number): UpgradeOption[] {
  const services: UpgradeOption[] = [
    {
      id: 'healer-mend',
      title: 'Sutura de Campo',
      tag: 'Curación',
      serviceKey: 'heal_hp',
      goldCost: 25,
      summary: 'Restaura +2 Corazones de vida y +45 Maná al instante.',
      reactionHint: `Vida actual: ${Math.round(player.hp)}/${Math.round(player.maxHp)}`,
      apply: (p) => {
        p.hp = Math.min(p.maxHp, p.hp + 2);
        p.trailHp = Math.max(p.trailHp, p.hp);
        p.mana = Math.min(p.maxMana, p.mana + 45);
      },
    },
    {
      id: 'healer-vitality',
      title: 'Elixir de Sangre Pura',
      tag: 'Curación',
      serviceKey: 'max_hp',
      goldCost: 50,
      summary: 'Aumenta +1 Corazón Máximo de forma permanente y cura +2 Corazones.',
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
      id: 'healer-purify',
      title: 'Exorcismo de Maldición',
      tag: 'Curación',
      serviceKey: 'purify_curse',
      goldCost: 40,
      summary: 'Elimina 1 Maldición activa (reduce la velocidad extra enemiga) y restaura +1 Corazón.',
      reactionHint: `Maldiciones activas: ${curses} → ${curses - 1}`,
      apply: (p) => {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        p.trailHp = Math.max(p.trailHp, p.hp);
      },
    });
  } else {
    services.push({
      id: 'healer-mana-tonic',
      title: 'Destilado de Éter',
      tag: 'Curación',
      serviceKey: 'mana_tonic',
      goldCost: 30,
      summary: 'Rellena tu Maná al 100%, otorga +20 Maná Máximo y +1.5 regeneración de Maná.',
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

export const UPGRADE_POOL = STAGE_PERK_POOL;
