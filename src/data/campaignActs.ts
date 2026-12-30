/**
 * Extensible Multi-Act Campaign Catalog (5 foundational Acts + open registry for Acts VI+).
 * Defines each Act's narrative identity, biome/palette, 8-stage expedition journey to the Boss,
 * 11 campaign map node kinds, hostile escalation rules, guardian/miniboss, closing boss, and rewards.
 * Pure static data + lookup helpers (imports only types from core/types and sibling data modules).
 */
import type { BiomeId, BossArchetypeId, EnemyArchetype } from '../core/types';

export type CampaignActId = string;

export type CampaignNodeKind =
  | 'combat'
  | 'elite'
  | 'event'
  | 'sanctuary'
  | 'merchant'
  | 'resources'
  | 'secret'
  | 'challenge'
  | 'guardian'
  | 'boss_antechamber'
  | 'boss';

export type CampaignRouteStyleId =
  | 'balanced_vanguard'
  | 'high_risk_plunder'
  | 'resource_prep'
  | 'elite_hunt'
  | 'lore_discovery'
  | 'secret_breach';

export interface CampaignNodeKindMeta {
  readonly kind: CampaignNodeKind;
  readonly label: string;
  readonly glyph: string;
  readonly color: string;
  readonly summary: string;
}

export interface CampaignJourneyPhaseDef {
  readonly depth: number; // 0..7 (8-phase journey toward the Act Boss)
  readonly code: string;
  readonly title: string;
  readonly narrativeBeat: string;
}

export interface CampaignActHostileProfile {
  readonly enemyHpMult: number; // Moderate non-sponge scaling (1.0 .. 1.48)
  readonly bonusAttackTokens: number; // Dynamic attack token escalation
  readonly extraEliteChance: number; // Additional active-affix elite pressure
  readonly extraActiveAffixCount: number; // Extra active affixes on Act elites
  readonly reinforcementThresholdPct: number; // Earlier mid-room flanks in deeper Acts
  readonly signatureArchetypes: readonly Exclude<EnemyArchetype, 'boss'>[];
  readonly threatSummary: string;
}

export interface CampaignActDef {
  readonly id: CampaignActId;
  readonly order: number; // 1..N (supports Act VI+ seamlessly)
  readonly roman: string;
  readonly name: string;
  readonly subtitle: string;
  readonly emotionalArc: string;
  readonly loreHook: string;
  readonly biomeId: BiomeId;
  readonly biomeIndex: 0 | 1 | 2 | 3 | 4;
  readonly startingStage: number;
  readonly expeditionRooms: number; // 6..9 rooms per Act expedition before closing Boss
  readonly accentColor: string;
  readonly secondaryColor: string;
  readonly atmosphereTint: string;
  readonly musicMood: 'industrial_march' | 'molten_ritual' | 'occult_veil' | 'ashen_siege' | 'abyssal_requiem';
  readonly prerequisiteActId: CampaignActId | null;
  readonly guardianName: string;
  readonly guardianTitle: string;
  readonly bossId: BossArchetypeId;
  readonly bossName: string;
  readonly bossTitle: string;
  readonly bossAntechamberLore: string;
  readonly landmarks: readonly string[];
  readonly exclusiveEventIds: readonly string[];
  readonly uniqueMaterials: readonly string[];
  readonly factionConflict: string;
  readonly worldUnlocksOnClear: readonly string[];
  readonly crossroadsId: string;
  readonly worldRegionId?: string;
  readonly hostile: CampaignActHostileProfile;
  readonly mapCoords: { readonly x: number; readonly y: number }; // 0..100 normalized global map coords
}

export const CAMPAIGN_NODE_META: Readonly<Record<CampaignNodeKind, CampaignNodeKindMeta>> = {
  combat: {
    kind: 'combat',
    label: 'Encuentro Táctico',
    glyph: '⚔',
    color: '#e5dfd2',
    summary: 'Escuadra regional con formaciones coordinadas del Acto.',
  },
  elite: {
    kind: 'elite',
    label: 'Escuadra Élite',
    glyph: '☠',
    color: '#f43f5e',
    summary: 'Élites con afijos activos letales. Alta recompensa de escoria y runas.',
  },
  event: {
    kind: 'event',
    label: 'Sala de Evento',
    glyph: '?',
    color: '#c084fc',
    summary: 'Encrucijada narrativa con pruebas de atributo y consecuencias de facción.',
  },
  sanctuary: {
    kind: 'sanctuary',
    label: 'Santuario',
    glyph: '✦',
    color: '#2ea893',
    summary: 'Breve respiro táctico: recuperación controlada, altares o transmutación.',
  },
  merchant: {
    kind: 'merchant',
    label: 'Comerciante / Forja',
    glyph: '⚒',
    color: '#fb923c',
    summary: 'Puesto de abastecimiento de campo influenciado por tu rango de facción.',
  },
  resources: {
    kind: 'resources',
    label: 'Depósito de Recursos',
    glyph: '◆',
    color: '#fbbf24',
    summary: 'Cajas blindadas, oro y vetas de escoria férrea / esencia rúnica.',
  },
  secret: {
    kind: 'secret',
    label: 'Cámara Secreta',
    glyph: '◈',
    color: '#38bdf8',
    summary: 'Ruta oculta condicionada por rango de facción o decisión de campaña.',
  },
  challenge: {
    kind: 'challenge',
    label: 'Desafío de Arena',
    glyph: '⚡',
    color: '#e11d48',
    summary: 'Oleadas de alta presión anti-estático con reliquia mayor garantizada.',
  },
  guardian: {
    kind: 'guardian',
    label: 'Guardián del Tramo',
    glyph: '♛',
    color: '#f59e0b',
    summary: 'Guardián obligatorio: pone a prueba tu equipo antes del jefe.',
  },
  boss_antechamber: {
    kind: 'boss_antechamber',
    label: 'Antesala del Jefe',
    glyph: '❖',
    color: '#a855f7',
    summary: 'Último umbral ambiental y narrativo para preparar armas, runas y pulso.',
  },
  boss: {
    kind: 'boss',
    label: 'Jefe de Acto',
    glyph: '★',
    color: '#d92638',
    summary: 'Enfrentamiento culminante de 3 fases con consecuencias persistentes.',
  },
};

export const CAMPAIGN_JOURNEY_PHASES: readonly CampaignJourneyPhaseDef[] = [
  { depth: 0, code: 'TRAMO I', title: 'Entrada y Reconocimiento', narrativeBeat: 'Primer contacto con las patrullas y marcas de la región.' },
  { depth: 1, code: 'TRAMO II', title: 'Profundización', narrativeBeat: 'Enemigos especializados y primera bifurcación real de ruta.' },
  { depth: 2, code: 'TRAMO III', title: 'Territorio Hostil', narrativeBeat: 'Élites con afijos activos y eventos exclusivos del capítulo.' },
  { depth: 3, code: 'TRAMO IV', title: 'Zona de Conflicto', narrativeBeat: 'Encuentros de alto riesgo donde las facciones disputan el control.' },
  { depth: 4, code: 'TRAMO V', title: 'Preámbulo del Jefe', narrativeBeat: 'Presión táctica severa que adelanta el patrón del señor regional.' },
  { depth: 5, code: 'TRAMO VI', title: 'Guardián del Umbral', narrativeBeat: 'Guardián obligatorio antes de cruzar al núcleo.' },
  { depth: 6, code: 'TRAMO VII', title: 'Dominio Final', narrativeBeat: 'Antesala solemne: último respiro o sacrificio antes del cierre.' },
  { depth: 7, code: 'CIERRE', title: 'Jefe de Acto', narrativeBeat: 'Hito culminante que transforma Amarra y abre el siguiente capítulo.' },
];

export const CAMPAIGN_ROUTE_STYLES: ReadonlyArray<{
  readonly id: CampaignRouteStyleId;
  readonly label: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly summary: string;
  readonly requiresUnlock?: string;
}> = [
  {
    id: 'balanced_vanguard',
    label: 'Ruta de Vanguardia',
    glyph: '⚔',
    accentColor: '#e5dfd2',
    summary: 'Equilibrio táctico entre combates, santuarios y un encuentro de élite.',
  },
  {
    id: 'high_risk_plunder',
    label: 'Ruta de Alto Riesgo',
    glyph: '☠',
    accentColor: '#d92638',
    summary: '+1 sala élite/desafío con botín superior de escoria y esencia rúnica.',
  },
  {
    id: 'resource_prep',
    label: 'Ruta de Suministros',
    glyph: '◆',
    accentColor: '#fbbf24',
    summary: 'Prioriza depósitos, comerciante de campo y preparación antes del Guardián.',
  },
  {
    id: 'elite_hunt',
    label: 'Cacería de Élites',
    glyph: '⚡',
    accentColor: '#fb923c',
    summary: 'Incrementa patrullas con afijos activos. Ideal para contratos de caza.',
  },
  {
    id: 'lore_discovery',
    label: 'Ruta de Descubrimiento',
    glyph: '?',
    accentColor: '#c084fc',
    summary: 'Aumenta salas de evento, grabaciones y encuentros de facción.',
  },
  {
    id: 'secret_breach',
    label: 'Brecha Clandestina',
    glyph: '◈',
    accentColor: '#38bdf8',
    summary: 'Abre una Cámara Secreta garantizada con reliquia y contrabando del Abismo.',
    requiresUnlock: 'route_secret_breach',
  },
];

export const DEFAULT_CAMPAIGN_ACT_ID = 'act_1_bastion';

export const CAMPAIGN_ACTS: readonly CampaignActDef[] = [
  {
    id: 'act_1_bastion',
    order: 1,
    roman: 'I',
    name: 'Bastión Quebrado',
    subtitle: 'Murallas Rotas del Primer Cerco',
    emotionalArc: 'Curiosidad y bautismo de fuego: descubrir por qué cayó la primera línea.',
    loreHook: 'Las baterías automáticas del viejo muro siguen disparando contra los vivos y contra el Ruido por igual. La Forja reclama el acero; el Cónclave busca los sellos rotos.',
    biomeId: 'tech',
    biomeIndex: 0,
    startingStage: 1,
    expeditionRooms: 6,
    accentColor: '#f59e0b',
    secondaryColor: '#38bdf8',
    atmosphereTint: 'rgba(245, 158, 11, 0.14)',
    musicMood: 'industrial_march',
    prerequisiteActId: null,
    guardianName: 'CAPATAZ DE BRECHA',
    guardianTitle: 'Custodio de Compuerta blindado',
    bossId: 'iron_warden',
    bossName: 'CENTINELA DE HIERRO',
    bossTitle: 'Verdugo Blindado del Monolito',
    bossAntechamberLore: 'El suelo vibra con pistones hidráulicos. Tras la compuerta sellada aguarda el Centinela que ejecutó a la guarnición entera.',
    landmarks: ['Puerta del Dique', 'Patio de Munición', 'Galería de Pistones', 'Núcleo del Monolito'],
    exclusiveEventIds: ['forge_cache', 'broken_beacon'],
    uniqueMaterials: ['Acero de Compuerta', 'Escoria Férrea'],
    factionConflict: 'La Forja Férrea exige recuperar los hornos del Bastión antes que los Carroñeros los desguacen.',
    worldUnlocksOnClear: ['hub_tier_1', 'npc_orin_map_expansion', 'act_2_unlocked', 'trophy_iron_warden'],
    crossroadsId: 'crossroads_act_1',
    worldRegionId: 'bastionAct1',
    hostile: {
      enemyHpMult: 1.04,
      bonusAttackTokens: 1,
      extraEliteChance: 0.14,
      extraActiveAffixCount: 0,
      reinforcementThresholdPct: 0.35,
      signatureArchetypes: ['feinter', 'sniper', 'lancer', 'bulwark'],
      threatSummary: 'Fuego cruzado disciplinado, tiradores de flanco y embestidas de escudo.',
    },
    mapCoords: { x: 14, y: 66 },
  },
  {
    id: 'act_2_crucible',
    order: 2,
    roman: 'II',
    name: 'Crisol Profano',
    subtitle: 'Fundiciones Malditas del Subsuelo',
    emotionalArc: 'Expansión del mundo: el fuego que forjó la ciudad alimenta ahora una herejía.',
    loreHook: 'Bajo el Bastión arden hornos que nadie encendió. El Cónclave Sigilista acusa a la Forja de haber pactado con ceniza viva para sostener sus armas.',
    biomeId: 'lava',
    biomeIndex: 1,
    startingStage: 2,
    expeditionRooms: 7,
    accentColor: '#fb923c',
    secondaryColor: '#ef4444',
    atmosphereTint: 'rgba(251, 146, 60, 0.16)',
    musicMood: 'molten_ritual',
    prerequisiteActId: 'act_1_bastion',
    guardianName: 'CERTIFICADOR DEL HORNO',
    guardianTitle: 'Inspector de lámparas',
    bossId: 'sigil_oracle',
    bossName: 'ORÁCULO SIGILISTA',
    bossTitle: 'Tejedor de Runas de la Fragua',
    bossAntechamberLore: 'Los crisoles cuelgan inmóviles sobre un mar de magma. Runas fundidas flotan en el aire formando el nombre de tu clase.',
    landmarks: ['Caldera del Yunque', 'Puente de Escoria', 'Altar de Fundición', 'Santuario Ígneo', 'Galería Nueve'],
    exclusiveEventIds: ['molten_oath', 'slag_smugglers'],
    uniqueMaterials: ['Escoria Viva', 'Esencia Rúnica'],
    factionConflict: 'La Forja Férrea y el Cónclave Sigilista chocan por el control de los planos rúnicos profanos.',
    worldUnlocksOnClear: ['hub_tier_2', 'faction_veil_cartographers', 'act_3_unlocked', 'trophy_sigil_oracle'],
    crossroadsId: 'crossroads_act_2',
    worldRegionId: 'crucibleRegion1',
    hostile: {
      enemyHpMult: 1.15,
      bonusAttackTokens: 2,
      extraEliteChance: 0.24,
      extraActiveAffixCount: 1,
      reinforcementThresholdPct: 0.38,
      signatureArchetypes: ['mortar', 'censor', 'bulwark', 'aegis_warden'],
      threatSummary: 'Negación de terreno con fuego, tríadas de mortero y élites con escudo activo.',
    },
    mapCoords: { x: 34, y: 36 },
  },
  {
    id: 'act_3_veil',
    order: 3,
    roman: 'III',
    name: 'Ciudadela del Velo',
    subtitle: 'Agujas de Escarcha y Espejos Rotos',
    emotionalArc: 'Giro de percepción: la Ciudadela te recuerda, y te recuerda mal.',
    loreHook: 'Agujas de vidrio donde la Grieta ensaya lo que harás. Se equivoca en los detalles. Los Cartógrafos descubrieron que los mapas del Velo cambian según tus decisiones previas.',
    biomeId: 'ice',
    biomeIndex: 2,
    startingStage: 3,
    expeditionRooms: 7,
    accentColor: '#38bdf8',
    secondaryColor: '#a855f7',
    atmosphereTint: 'rgba(56, 189, 248, 0.16)',
    musicMood: 'occult_veil',
    prerequisiteActId: 'act_2_crucible',
    guardianName: 'CENTINELA REFRACTARIO',
    guardianTitle: 'Guardián de los Pasillos de Espejo',
    bossId: 'glass_sovereign',
    bossName: 'SOBERANO DE VIDRIO',
    bossTitle: 'Señor de los Reflejos del Velo',
    bossAntechamberLore: 'Cientos de espejos muestran versiones caídas de tu escuadrón. Solo atravesando el prisma principal se rompe la ilusión.',
    landmarks: ['Observatorio Helado', 'Salón de Prismas', 'Claustro del Silencio', 'Cúpula del Velo'],
    exclusiveEventIds: ['veil_mirror', 'conclave_schism'],
    uniqueMaterials: ['Vidrio de Velo', 'Esencia Rúnica Pura'],
    factionConflict: 'El Cónclave intenta sellar la Ciudadela mientras los Cartógrafos exigen cartografiar la brecha.',
    worldUnlocksOnClear: ['hub_tier_3', 'faction_ash_wardens', 'act_4_unlocked', 'trophy_glass_monarch'],
    crossroadsId: 'crossroads_act_3',
    worldRegionId: 'voltaicSanctum2',
    hostile: {
      enemyHpMult: 1.26,
      bonusAttackTokens: 2,
      extraEliteChance: 0.34,
      extraActiveAffixCount: 1,
      reinforcementThresholdPct: 0.42,
      signatureArchetypes: ['blinker', 'rift_weaver', 'harrier', 'sniper'],
      threatSummary: 'Teletransportes con señuelo, haces de vacío y hostigadores que castigan retroceder.',
    },
    mapCoords: { x: 54, y: 62 },
  },
  {
    id: 'act_4_ashes',
    order: 4,
    roman: 'IV',
    name: 'Territorio de las Cenizas',
    subtitle: 'Páramo Devastado de las Alianzas Rotas',
    emotionalArc: 'Prueba total: todo lo aprendido y cada alianza construida se somete al asedio.',
    loreHook: 'Una tierra arrasada donde facciones supervivientes combaten entre sí por los últimos restos de energía rúnica bajo una lluvia tóxica interminable.',
    biomeId: 'toxic',
    biomeIndex: 3,
    startingStage: 4,
    expeditionRooms: 8,
    accentColor: '#a3e635',
    secondaryColor: '#f97316',
    atmosphereTint: 'rgba(163, 230, 53, 0.14)',
    musicMood: 'ashen_siege',
    prerequisiteActId: 'act_3_veil',
    guardianName: 'MARISCAL DE CENIZA',
    guardianTitle: 'Desertor Blindado de las Tres Órdenes',
    bossId: 'cinder_seraph',
    bossName: 'SERAFÍN DE CENIZA',
    bossTitle: 'La luz del depósito de Salinar',
    bossAntechamberLore: 'Estandartes quemados de todas las facciones rodean el cráter central. El cielo se oscurece bajo alas incandescentes de ceniza.',
    landmarks: ['Trinchera de los Caídos', 'Refinería Plagada', 'Bastión de Ceniza', 'Cráter del Eclipse'],
    exclusiveEventIds: ['faction_tribunal', 'ashen_convoy'],
    uniqueMaterials: ['Ceniza de Eclipse', 'Núcleo Corrupto'],
    factionConflict: 'Conflicto abierto entre facciones: los Guardianes de Ceniza exigen elegir a quién salvar en el páramo.',
    worldUnlocksOnClear: ['hub_tier_4', 'route_secret_breach', 'act_5_unlocked', 'trophy_ash_seraph'],
    crossroadsId: 'crossroads_act_4',
    worldRegionId: 'cenizasAct4',
    hostile: {
      enemyHpMult: 1.36,
      bonusAttackTokens: 3,
      extraEliteChance: 0.44,
      extraActiveAffixCount: 2,
      reinforcementThresholdPct: 0.46,
      signatureArchetypes: ['harrier', 'rift_weaver', 'aegis_warden', 'censor', 'mortar'],
      threatSummary: 'Fuerzas combinadas letales, refuerzos tempranos y élites con doble presión activa.',
    },
    mapCoords: { x: 74, y: 34 },
  },
  {
    id: 'act_5_throne',
    order: 5,
    roman: 'V',
    name: 'El Trono del Fin',
    subtitle: 'Convergencia del Abismo y las Consecuencias',
    emotionalArc: 'Culminación memorable: todas tus decisiones, juramentos y cicatrices responden aquí.',
    loreHook: 'En el corazón del vacío está el Trono, donde alguien sigue poniendo la mesa. Cada juramento firmado en los actos anteriores altera la guardia que protege el umbral final.',
    biomeId: 'void',
    biomeIndex: 4,
    startingStage: 5,
    expeditionRooms: 8,
    accentColor: '#e11d48',
    secondaryColor: '#c084fc',
    atmosphereTint: 'rgba(225, 29, 72, 0.16)',
    musicMood: 'abyssal_requiem',
    prerequisiteActId: 'act_4_ashes',
    guardianName: 'LA SILLA VACÍA',
    guardianTitle: 'Guarda la puerta y no quiere entrar',
    bossId: 'abyss_architect',
    bossName: 'ARQUITECTO DEL ABISMO',
    bossTitle: 'El anfitrión de la mesa larga',
    bossAntechamberLore: 'Un puente de obsidiana flota sobre los restos de los cuatro actos previos. Tu ciudad espera tu regreso tras la última puerta.',
    landmarks: ['Puente de la Convergencia', 'Salón de Juramentos', 'Atrio del Vacío', 'El Trono del Fin'],
    exclusiveEventIds: ['throne_reckoning', 'echo_of_oaths'],
    uniqueMaterials: ['Fragmento de Trono', 'Esencia Abisal'],
    factionConflict: 'Todas las facciones convergen: tus alianzas determinan qué auxilios o traiciones aparecen en la antesala.',
    worldUnlocksOnClear: ['hub_tier_5', 'endgame_mastery_unlocked', 'trophy_abyss_architect'],
    crossroadsId: 'crossroads_act_5',
    worldRegionId: 'tronoAct5',
    hostile: {
      enemyHpMult: 1.46,
      bonusAttackTokens: 4,
      extraEliteChance: 0.55,
      extraActiveAffixCount: 2,
      reinforcementThresholdPct: 0.5,
      signatureArchetypes: ['harrier', 'rift_weaver', 'aegis_warden', 'blinker', 'lancer', 'mortar'],
      threatSummary: 'Presión máxima de campaña: escuadras de élite completas, refuerzos flanqueantes y jefe final brutal.',
    },
    mapCoords: { x: 90, y: 58 },
  },
];

export const CAMPAIGN_ACT_MAP: Readonly<Record<string, CampaignActDef>> = Object.fromEntries(
  CAMPAIGN_ACTS.map((act) => [act.id, act]),
);

/** Returns a sorted list of acts supporting external/future Act VI+ catalog registration without engine changes. */
export function resolveCampaignActs(extraActs?: readonly CampaignActDef[]): CampaignActDef[] {
  if (!extraActs || extraActs.length === 0) return [...CAMPAIGN_ACTS];
  const byId = new Map<string, CampaignActDef>();
  for (const act of CAMPAIGN_ACTS) byId.set(act.id, act);
  for (const extra of extraActs) byId.set(extra.id, extra);
  return [...byId.values()].sort((a, b) => a.order - b.order);
}

export function getCampaignActById(actId: string, extraActs?: readonly CampaignActDef[]): CampaignActDef {
  if (extraActs && extraActs.length > 0) {
    const found = extraActs.find((a) => a.id === actId);
    if (found) return found;
  }
  return CAMPAIGN_ACT_MAP[actId] ?? CAMPAIGN_ACTS[0];
}

export function getNextCampaignAct(actId: string, extraActs?: readonly CampaignActDef[]): CampaignActDef | null {
  const list = resolveCampaignActs(extraActs);
  const idx = list.findIndex((a) => a.id === actId);
  if (idx < 0 || idx + 1 >= list.length) return null;
  return list[idx + 1];
}
