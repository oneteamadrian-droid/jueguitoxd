/**
 * 5-Faction Catalog (preserving the 3 core factions + 2 campaign-emergent orders)
 * with zero passive numeric filler: every rank unlocks real tactical access,
 * rune blueprints, contract rerolls, elite telemetry, portal alterations, and Hub services.
 * Pure static data + lookup helpers.
 */
import type { HubFactionId } from './campaignWorldLore';
import type { RuneId } from './runes';

export type HubFactionRankTier = 0 | 1 | 2 | 3;

export interface FactionTacticalUnlock {
  readonly rankTier: 1 | 2 | 3;
  readonly minRep: number;
  readonly id: string;
  readonly label: string;
  readonly tacticalRule: string;
  readonly unlockRuneRecipe?: RuneId;
  readonly unlockHubTag?: string;
}

export interface HubFactionDef {
  readonly id: HubFactionId;
  readonly isCoreFaction: boolean;
  readonly name: string;
  readonly shortName: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly unlockActOrder: number;
  readonly rivalFactionId: HubFactionId;
  readonly ideology: string;
  readonly campaignAgenda: string;
  readonly tacticalUnlocks: readonly [FactionTacticalUnlock, FactionTacticalUnlock, FactionTacticalUnlock];
}

export const HUB_FACTION_IDS: readonly HubFactionId[] = [
  'iron_forge',
  'sigil_conclave',
  'abyss_scavengers',
  'veil_cartographers',
  'ash_wardens',
];

export const HUB_FACTIONS: readonly HubFactionDef[] = [
  {
    id: 'iron_forge',
    isCoreFaction: true,
    name: 'La Forja Férrea',
    shortName: 'FORJA',
    glyph: '⚒',
    accentColor: '#fb923c',
    unlockActOrder: 1,
    rivalFactionId: 'abyss_scavengers',
    ideology: 'Disciplina industrial: cada arma y runa debe probarse bajo fuego real.',
    campaignAgenda: 'Reconstruir las líneas de forja desde el Bastión hasta el Trono sin pactos impuros.',
    tacticalUnlocks: [
      {
        rankTier: 1,
        minRep: 10,
        id: 'forge_recipe_bastion',
        label: 'Plano: Runa Riposta del Bastión',
        tacticalRule: 'Desbloquea el plano de fabricación de la runa Riposta en la Forja.',
        unlockRuneRecipe: 'rune_bastion_riposte',
      },
      {
        rankTier: 2,
        minRep: 35,
        id: 'forge_service_anvil',
        label: 'Yunque de Precisión',
        tacticalRule: 'Habilita +1 reroll de contratos de la Forja y contratos de caza blindada.',
        unlockHubTag: 'service_forge_reroll',
      },
      {
        rankTier: 3,
        minRep: 70,
        id: 'forge_portal_temper',
        label: 'Sello de Templanza en Portal',
        tacticalRule: 'Desbloquea plano Runa Égida Templada y garantía de nodo Forja en el mapa.',
        unlockRuneRecipe: 'rune_aegis_temper',
        unlockHubTag: 'portal_forge_waypoint',
      },
    ],
  },
  {
    id: 'sigil_conclave',
    isCoreFaction: true,
    name: 'El Cónclave Sigilista',
    shortName: 'CÓNCLAVE',
    glyph: '❖',
    accentColor: '#a855f7',
    unlockActOrder: 1,
    rivalFactionId: 'veil_cartographers',
    ideology: 'Control arcano: sellar las anomalías del Crisol y el Velo antes de que devoren la ciudad.',
    campaignAgenda: 'Contener la fractura elemental y monopolizar el conocimiento de las runas.',
    tacticalUnlocks: [
      {
        rankTier: 1,
        minRep: 10,
        id: 'conclave_recipe_cinder',
        label: 'Plano: Runa Ignición Termal',
        tacticalRule: 'Desbloquea el plano de runa piro-rúnica para builds elementales.',
        unlockRuneRecipe: 'rune_cinder_detonator',
      },
      {
        rankTier: 2,
        minRep: 35,
        id: 'conclave_dummy_telemetry',
        label: 'Telemetría Arcana de Élite',
        tacticalRule: 'Revela afinidades y patrones avanzados en la Mesa del Cartógrafo y el Maniquí.',
        unlockHubTag: 'service_elite_telemetry',
      },
      {
        rankTier: 3,
        minRep: 70,
        id: 'conclave_recipe_storm',
        label: 'Plano: Runa Relé de Tormenta',
        tacticalRule: 'Desbloquea contratos de élite del Cónclave y altar sigilista en la antesala.',
        unlockRuneRecipe: 'rune_storm_relay',
        unlockHubTag: 'portal_conclave_altar',
      },
    ],
  },
  {
    id: 'abyss_scavengers',
    isCoreFaction: true,
    name: 'Carroñeros del Abismo',
    shortName: 'ABISMO',
    glyph: '☠',
    accentColor: '#c9973e',
    unlockActOrder: 1,
    rivalFactionId: 'iron_forge',
    ideology: 'Supervivencia oportunista: las rutas prohibidas guardan lo que las órdenes ocultan.',
    campaignAgenda: 'Abrir pasajes clandestinos a través de los cinco actos y lucrar con el riesgo extremo.',
    tacticalUnlocks: [
      {
        rankTier: 1,
        minRep: 10,
        id: 'abyss_recipe_ambush',
        label: 'Plano: Runa Velo de Emboscada',
        tacticalRule: 'Desbloquea el plano de runa de apertura táctica al entrar en salas.',
        unlockRuneRecipe: 'rune_ambush_veil',
      },
      {
        rankTier: 2,
        minRep: 35,
        id: 'abyss_secret_breach',
        label: 'Llave de Brecha Clandestina',
        tacticalRule: 'Desbloquea la ruta Brecha Clandestina (Cámara Secreta garantizada) en el Mapa.',
        unlockHubTag: 'route_secret_breach',
      },
      {
        rankTier: 3,
        minRep: 70,
        id: 'abyss_black_market',
        label: 'Contrabando de Contratos Élite',
        tacticalRule: 'Desbloquea plano Runa Segador Fantasma y +1 reroll gratuito en el Tablón.',
        unlockRuneRecipe: 'rune_phantom_reap',
        unlockHubTag: 'service_abyss_reroll',
      },
    ],
  },
  {
    id: 'veil_cartographers',
    isCoreFaction: false,
    name: 'Cartógrafos del Velo',
    shortName: 'VELO',
    glyph: '🧭',
    accentColor: '#38bdf8',
    unlockActOrder: 2,
    rivalFactionId: 'sigil_conclave',
    ideology: 'Exploración sin censura: mapear cada anomalía aunque rompa los sellos antiguos.',
    campaignAgenda: 'Descifrar el recorrido completo hasta el Trono y las rutas ocultas entre actos.',
    tacticalUnlocks: [
      {
        rankTier: 1,
        minRep: 10,
        id: 'veil_recipe_phase',
        label: 'Plano: Runa Zancada de Fase',
        tacticalRule: 'Desbloquea el plano de runa de movilidad para combatir la presión anti-estático.',
        unlockRuneRecipe: 'rune_phase_strider',
      },
      {
        rankTier: 2,
        minRep: 35,
        id: 'veil_atlas_overlay',
        label: 'Atlas de Rutas Alternativas',
        tacticalRule: 'Habilita visualización anticipada de Guardianes y eventos exclusivos en el Mapa.',
        unlockHubTag: 'service_atlas_preview',
      },
      {
        rankTier: 3,
        minRep: 70,
        id: 'veil_recipe_prism',
        label: 'Plano: Runa Prisma Cinético',
        tacticalRule: 'Desbloquea el plano Prisma Cinético y portal de acceso directo a rutas de Descubrimiento.',
        unlockRuneRecipe: 'rune_kinetic_prism',
        unlockHubTag: 'portal_veil_discovery',
      },
    ],
  },
  {
    id: 'ash_wardens',
    isCoreFaction: false,
    name: 'Guardianes de Ceniza',
    shortName: 'CENIZA',
    glyph: '🛡',
    accentColor: '#a3e635',
    unlockActOrder: 3,
    rivalFactionId: 'abyss_scavengers',
    ideology: 'Resistencia austera: sobrevivir con 6 HP sin ceder terreno ante el eclipse.',
    campaignAgenda: 'Evitar que el conflicto del Acto IV destruya la Ciudad-Hub y preparar el asalto al Trono.',
    tacticalUnlocks: [
      {
        rankTier: 1,
        minRep: 10,
        id: 'ash_recipe_verdict',
        label: 'Plano: Runa Chispa de Veredicto',
        tacticalRule: 'Desbloquea plano de runa de ejecución crítica contra objetivos marcados.',
        unlockRuneRecipe: 'rune_verdict_spark',
      },
      {
        rankTier: 2,
        minRep: 35,
        id: 'ash_wardens_intel',
        label: 'Protocolo de Contención de Jefe',
        tacticalRule: 'Desbloquea contratos veteranos de caza de jefe con límite de curación.',
        unlockHubTag: 'service_warden_trials',
      },
      {
        rankTier: 3,
        minRep: 70,
        id: 'ash_recipe_momentum',
        label: 'Plano: Runa Sello de Impulso',
        tacticalRule: 'Desbloquea Sello de Impulso y baliza de Vanguardia en el Portal de Expedición.',
        unlockRuneRecipe: 'rune_momentum_seal',
        unlockHubTag: 'portal_warden_beacon',
      },
    ],
  },
];

export const HUB_FACTION_MAP: Readonly<Record<HubFactionId, HubFactionDef>> = Object.fromEntries(
  HUB_FACTIONS.map((f) => [f.id, f]),
) as Record<HubFactionId, HubFactionDef>;

export function resolveHubFactionTier(reputation: number): HubFactionRankTier {
  const rep = Number.isFinite(reputation) ? reputation : 0;
  if (rep >= 70) return 3;
  if (rep >= 35) return 2;
  if (rep >= 10) return 1;
  return 0;
}

export function getHubFactionTierLabel(tier: HubFactionRankTier, reputation: number): { label: string; color: string } {
  if (reputation <= -20) return { label: 'Hostil', color: '#d92638' };
  if (tier >= 3) return { label: 'Exaltado', color: '#fbbf24' };
  if (tier === 2) return { label: 'Aliado', color: '#2ea893' };
  if (tier === 1) return { label: 'Reconocido', color: '#38bdf8' };
  return { label: 'Neutral', color: '#9b968a' };
}
