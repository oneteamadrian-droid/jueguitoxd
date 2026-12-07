/**
 * Persistent Campaign World Lore, Crossroads Decisions (Juramentos), Evolving Hub NPCs,
 * Hub Evolution Milestones, Endgame Mastery Variants, and Bestiary Tactical Intel.
 * Pure static data (imports only types from sibling data/core modules).
 */
import type { CampaignActId } from './campaignActs';

export type HubFactionId =
  | 'iron_forge'
  | 'sigil_conclave'
  | 'abyss_scavengers'
  | 'veil_cartographers'
  | 'ash_wardens';

export interface CrossroadsOptionDef {
  readonly id: string;
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly mechanicalTradeoff: string;
  readonly narrativeConsequence: string;
  readonly mapEffectLabel: string;
  readonly favoredFaction: HubFactionId;
  readonly opposedFaction?: HubFactionId;
  readonly repGain: number;
  readonly repPenalty?: number;
  readonly unlockTag: string;
  /** Real mechanical combat rule applied on future runs (bounded by combatCaps.ts). */
  readonly ruleEffect: {
    readonly extraEliteChance?: number;
    readonly extraMaterialDrop?: number;
    readonly secretNodeGuaranteed?: boolean;
    readonly bossShieldMult?: number;
    readonly extraContractRerolls?: number;
    readonly merchantDiscountBonus?: number;
    readonly extraAttackTokens?: number;
  };
}

export interface CampaignCrossroadsDef {
  readonly id: string;
  readonly actId: CampaignActId;
  readonly title: string;
  readonly prompt: string;
  readonly options: readonly [CrossroadsOptionDef, CrossroadsOptionDef];
}

export interface HubNpcDef {
  readonly id: string;
  readonly name: string;
  readonly roleTitle: string;
  readonly stationId: 'blacksmith_forge' | 'contract_board' | 'cartographer_table' | 'training_dummy' | 'expedition_portal';
  readonly factionId: HubFactionId;
  readonly unlockActOrder: number; // 1 = available from start, 2..5 = arrives as campaign advances
  readonly accentColor: string;
  readonly glyph: string;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly biography: string;
  readonly serviceUnlockSummary: string;
  readonly dialogues: {
    readonly initial: string;
    readonly afterAct1: string;
    readonly afterAct3: string;
    readonly afterAct5: string;
    readonly reactionByDecision?: Readonly<Record<string, string>>;
  };
}

export interface EndgameModifierDef {
  readonly id: string;
  readonly name: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly tacticalRule: string;
  readonly rewardRule: string;
  readonly bonusAttackTokens: number;
  readonly extraEliteAffix: boolean;
  readonly materialBonus: number;
}

export interface BestiaryIntelEntry {
  readonly id: string;
  readonly tacticalBehavior: string;
  readonly mainThreat: string;
  readonly counterplay: string;
  readonly associatedMaterials: string;
}

export const CAMPAIGN_CROSSROADS: readonly CampaignCrossroadsDef[] = [
  {
    id: 'crossroads_act_1',
    actId: 'act_1_bastion',
    title: 'Juramento del Bastión Quebrado',
    prompt: 'Los hornos del Monolito vuelven a responder. ¿Entregas los núcleos al acero de la Forja o al contrabando clandestino del Abismo?',
    options: [
      {
        id: 'oath_iron_tithe',
        name: 'Diezmo de Hierro',
        glyph: '⚒',
        accentColor: '#fb923c',
        mechanicalTradeoff: '+1 Escoria Férrea en salas élite, pero las patrullas del Acto ganan +1 token de ataque.',
        narrativeConsequence: 'La Forja reconstruye las murallas del Hub y blinda el taller de Korvus.',
        mapEffectLabel: 'Añade nodos de Forja reforzada en mapas futuros.',
        favoredFaction: 'iron_forge',
        opposedFaction: 'abyss_scavengers',
        repGain: 22,
        repPenalty: -10,
        unlockTag: 'hub_banner_iron_forge',
        ruleEffect: { extraMaterialDrop: 1, extraAttackTokens: 1, merchantDiscountBonus: 0.06 },
      },
      {
        id: 'oath_smuggler_tunnels',
        name: 'Túneles de Contrabando',
        glyph: '☠',
        accentColor: '#c9973e',
        mechanicalTradeoff: 'Garantiza un nodo Secreto en cada mapa de Acto, pero +12% probabilidad de élites emboscados.',
        narrativeConsequence: 'Los Carroñeros abren escotillas ocultas bajo la plaza de la Ciudad-Hub.',
        mapEffectLabel: 'Desbloquea rutas secretas en todos los Actos.',
        favoredFaction: 'abyss_scavengers',
        opposedFaction: 'iron_forge',
        repGain: 22,
        repPenalty: -10,
        unlockTag: 'route_secret_breach',
        ruleEffect: { secretNodeGuaranteed: true, extraEliteChance: 0.12 },
      },
    ],
  },
  {
    id: 'crossroads_act_2',
    actId: 'act_2_crucible',
    title: 'Veredicto del Crisol Profano',
    prompt: 'El Oráculo dejó intacto el sello de las runas ígneas. ¿Lo canalizas con el Cónclave o lo entregas a los Cartógrafos?',
    options: [
      {
        id: 'oath_sigil_seal',
        name: 'Sello del Cónclave',
        glyph: '❖',
        accentColor: '#a855f7',
        mechanicalTradeoff: '+1 Esencia Rúnica al vencer Guardianes/Jefes, pero los jefes inician con +15% escudo.',
        narrativeConsequence: 'Faroles arcanos iluminan el Hub y el Cónclave comparte planos rúnicos.',
        mapEffectLabel: 'Revela eventos arcanos de alto valor en los Actos III–V.',
        favoredFaction: 'sigil_conclave',
        opposedFaction: 'iron_forge',
        repGain: 24,
        repPenalty: -8,
        unlockTag: 'hub_conclave_lanterns',
        ruleEffect: { extraMaterialDrop: 1, bossShieldMult: 1.15 },
      },
      {
        id: 'oath_uncharted_flame',
        name: 'Brújula del Crisol',
        glyph: '🧭',
        accentColor: '#38bdf8',
        mechanicalTradeoff: '+1 reroll táctico adicional en el Tablón de Contratos, pero +10% presión élite.',
        narrativeConsequence: 'Orin despliega proyecciones holográficas de rutas alternativas sobre su mesa.',
        mapEffectLabel: 'Expande las rutas de Descubrimiento y Suministros.',
        favoredFaction: 'veil_cartographers',
        repGain: 26,
        unlockTag: 'hub_holo_atlas',
        ruleEffect: { extraContractRerolls: 1, extraEliteChance: 0.1 },
      },
    ],
  },
  {
    id: 'crossroads_act_3',
    actId: 'act_3_veil',
    title: 'Fractura de la Ciudadela del Velo',
    prompt: 'Los espejos del Monarca muestran la verdad del cerco. ¿Sellas el prisma para contener el Velo o lo rompes para abrir paso hacia las Cenizas?',
    options: [
      {
        id: 'oath_shatter_veil',
        name: 'Romper el Velo',
        glyph: '◈',
        accentColor: '#38bdf8',
        mechanicalTradeoff: 'Activa cámaras secretas y botín de élite elevado, pero +1 token de ataque global.',
        narrativeConsequence: 'El cielo sobre el Portal del Hub se rasga con auroras cian permanentes.',
        mapEffectLabel: 'Habilita la ruta Brecha Clandestina en los Actos IV–V.',
        favoredFaction: 'veil_cartographers',
        opposedFaction: 'sigil_conclave',
        repGain: 25,
        repPenalty: -10,
        unlockTag: 'route_secret_breach',
        ruleEffect: { secretNodeGuaranteed: true, extraAttackTokens: 1, extraMaterialDrop: 1 },
      },
      {
        id: 'oath_wardens_vigil',
        name: 'Vigilia de los Guardianes',
        glyph: '🛡',
        accentColor: '#a3e635',
        mechanicalTradeoff: 'Descuentos de suministro de campo y contratos de élite de Ceniza; +15% probabilidad élite.',
        narrativeConsequence: 'Los Guardianes de Ceniza instalan un puesto de mando en la Ciudad-Hub.',
        mapEffectLabel: 'Prioriza Guardianes y santuarios tácticos antes de los jefes.',
        favoredFaction: 'ash_wardens',
        repGain: 28,
        unlockTag: 'hub_wardens_outpost',
        ruleEffect: { merchantDiscountBonus: 0.08, extraEliteChance: 0.15 },
      },
    ],
  },
  {
    id: 'crossroads_act_4',
    actId: 'act_4_ashes',
    title: 'Pacto del Territorio de las Cenizas',
    prompt: 'Las facciones se desangran en el páramo. ¿Fuerzas una tregua armada o saqueas el convoy de ceniza para el asalto final?',
    options: [
      {
        id: 'oath_ashen_truce',
        name: 'Tregua de Ceniza',
        glyph: '✦',
        accentColor: '#2ea893',
        mechanicalTradeoff: 'Reconcilia reputación con todas las facciones (+12) y suma +1 reroll de contratos; jefes +10% escudo.',
        narrativeConsequence: 'Estandartes unidos ondean en la plaza central del Hub.',
        mapEffectLabel: 'Abre puestos aliados en el Dominio Final del Acto V.',
        favoredFaction: 'ash_wardens',
        repGain: 20,
        unlockTag: 'hub_unified_banners',
        ruleEffect: { extraContractRerolls: 1, bossShieldMult: 1.1 },
      },
      {
        id: 'oath_eclipse_harvest',
        name: 'Cosecha del Eclipse',
        glyph: '⚡',
        accentColor: '#e11d48',
        mechanicalTradeoff: '+2 materiales de forja por jefe/élite, pero +1 token de ataque y +15% élites activos.',
        narrativeConsequence: 'El Portal del Hub arde en carmesí y atrae contratos de alto peligro.',
        mapEffectLabel: 'Multiplica nodos de Desafío y Élite de alta recompensa.',
        favoredFaction: 'abyss_scavengers',
        opposedFaction: 'ash_wardens',
        repGain: 24,
        repPenalty: -12,
        unlockTag: 'hub_crimson_portal',
        ruleEffect: { extraMaterialDrop: 2, extraAttackTokens: 1, extraEliteChance: 0.15 },
      },
    ],
  },
  {
    id: 'crossroads_act_5',
    actId: 'act_5_throne',
    title: 'Legado del Trono del Fin',
    prompt: 'El Arquitecto cayó y el Trono aguarda tu marca. ¿Qué regla regirá las incursiones de Maestría (Endgame)?',
    options: [
      {
        id: 'oath_crown_of_iron',
        name: 'Corona de la Ciudad Libre',
        glyph: '♛',
        accentColor: '#fbbf24',
        mechanicalTradeoff: 'Desbloquea Maestría de Campaña + contratos veteranos con +1 reroll gratuito.',
        narrativeConsequence: 'La Ciudad-Hub alcanza su esplendor final como bastión soberano.',
        mapEffectLabel: 'Habilita variantes de Maestría sobre los 5 Actos.',
        favoredFaction: 'iron_forge',
        repGain: 30,
        unlockTag: 'endgame_crown_free_city',
        ruleEffect: { extraContractRerolls: 1, extraMaterialDrop: 1 },
      },
      {
        id: 'oath_abyssal_sovereign',
        name: 'Soberano del Umbral',
        glyph: '★',
        accentColor: '#e11d48',
        mechanicalTradeoff: 'Desbloquea Maestría Extrema (+1 token enemigo, cámaras secretas garantizadas y +2 materiales).',
        narrativeConsequence: 'Un obelisco abisal se alza junto al Portal para veteranos implacables.',
        mapEffectLabel: 'Activa rutas secretas y amenazas extremas en toda la campaña.',
        favoredFaction: 'sigil_conclave',
        repGain: 30,
        unlockTag: 'endgame_abyssal_obelisk',
        ruleEffect: { secretNodeGuaranteed: true, extraAttackTokens: 1, extraMaterialDrop: 2 },
      },
    ],
  },
];

export const CAMPAIGN_CROSSROADS_MAP: Readonly<Record<string, CampaignCrossroadsDef>> = Object.fromEntries(
  CAMPAIGN_CROSSROADS.map((c) => [c.id, c]),
);

export const CROSSROADS_OPTION_MAP: Readonly<Record<string, CrossroadsOptionDef>> = Object.fromEntries(
  CAMPAIGN_CROSSROADS.flatMap((c) => c.options.map((o) => [o.id, o])),
);

export const HUB_NPCS: readonly HubNpcDef[] = [
  {
    id: 'npc_korvus',
    name: 'Maestro Korvus',
    roleTitle: 'Herrero de la Forja Férrea',
    stationId: 'blacksmith_forge',
    factionId: 'iron_forge',
    unlockActOrder: 1,
    accentColor: '#fb923c',
    glyph: '⚒',
    offsetX: -62,
    offsetY: -16,
    biography: 'Último forjador del primer muro. Desprecia el relleno y solo confía en runas templadas en combate real.',
    serviceUnlockSummary: 'Mejora +1..+5, engarce de 18 runas y planos desbloqueados por facción.',
    dialogues: {
      initial: 'Tu equipo aún huele a novato. Trae escoria del Bastión y te abriré ranuras de verdad.',
      afterAct1: 'El Centinela cayó. Ahora sí merece la pena templar ese acero con runas de Doctrina.',
      afterAct3: 'El vidrio del Velo corta distinto. Si combinas runas de dos elementos, pruébalas en el Maniquí.',
      afterAct5: 'Has derribado al Arquitecto. Esta forja ya es leyenda en toda la ciudad.',
      reactionByDecision: {
        oath_iron_tithe: 'Con el Diezmo de Hierro volvimos a encender las calderas mayores. Buen juicio.',
        oath_smuggler_tunnels: '¿Túneles para los Carroñeros? Al menos tráeme el botín que saquen de esas cámaras.',
      },
    },
  },
  {
    id: 'npc_vex',
    name: 'Comisaria Vex',
    roleTitle: 'Enlace de Contratos y Facciones',
    stationId: 'contract_board',
    factionId: 'abyss_scavengers',
    unlockActOrder: 1,
    accentColor: '#c9973e',
    glyph: '📜',
    offsetX: 60,
    offsetY: -12,
    biography: 'Ex-espía del cerco que coordina las cinco facciones sin dejar que ninguna asfixie a la ciudad.',
    serviceUnlockSummary: 'Contratos tácticos activos (máx. 2), cadenas de facción y misiones de reconciliación.',
    dialogues: {
      initial: 'Aquí no pagamos por pasear. Toma dos contratos tácticos y cúmplelos en salas reales.',
      afterAct1: 'Las facciones ya te conocen. Cuidado: favorecer a una puede tensar a su rival.',
      afterAct3: 'Los Guardianes de Ceniza buscan aliados capaces de aguantar sin abusar de curas.',
      afterAct5: 'Incluso tras el Trono, las facciones tienen cuentas pendientes. Los contratos veteranos siguen vivos.',
    },
  },
  {
    id: 'npc_orin',
    name: 'Cartógrafo Orin',
    roleTitle: 'Cronista de Expediciones',
    stationId: 'cartographer_table',
    factionId: 'veil_cartographers',
    unlockActOrder: 1,
    accentColor: '#38bdf8',
    glyph: '🧭',
    offsetX: -60,
    offsetY: -18,
    biography: 'Obsesionado con trazar cada tramo hacia los jefes. Registra cada expedición, derrota y juramento.',
    serviceUnlockSummary: 'Mapa de Campaña de 5 Actos, selector de rutas, Bestiario táctico y Registro de Expediciones.',
    dialogues: {
      initial: 'Ningún jefe está a dos pasos. Estudia los 8 tramos y elige la ruta que tu build aguante.',
      afterAct1: 'El Crisol Profano ya aparece en el atlas. Sus rutas de fuego castigan a quien se detiene.',
      afterAct3: 'La Ciudadela del Velo alteró nuestras cartas. Tus decisiones están dibujando un mundo distinto.',
      afterAct5: 'Cinco capítulos cartografiados... y dejé margen en el pergamino para los territorios que vendrán.',
    },
  },
  {
    id: 'npc_seren',
    name: 'Archivista Seren',
    roleTitle: 'Emisaria del Cónclave Sigilista',
    stationId: 'training_dummy',
    factionId: 'sigil_conclave',
    unlockActOrder: 2,
    accentColor: '#a855f7',
    glyph: '❖',
    offsetX: 68,
    offsetY: -10,
    biography: 'Calibra el Maniquí de Pruebas con sellos de simulación de jefe para medir Doctrinas sin riesgo.',
    serviceUnlockSummary: 'Calibración del Maniquí (Normal / Blindado / Jefe 14%) y telemetría de Doctrinas.',
    dialogues: {
      initial: 'Cambia el Maniquí a modo Jefe para comprobar el techo de 14% antes de cruzar el Portal.',
      afterAct1: 'Cambia el Maniquí a modo Jefe para comprobar el techo de 14% antes de cruzar el Portal.',
      afterAct3: 'Tus runas resuenan con el Velo. Observa los procs en tiempo real sobre el blanco.',
      afterAct5: 'Has dominado la convergencia. El Cónclave registrará tu configuración en los archivos.',
    },
  },
  {
    id: 'npc_kael',
    name: 'Comandante Kael',
    roleTitle: 'Vanguardia de los Guardianes de Ceniza',
    stationId: 'expedition_portal',
    factionId: 'ash_wardens',
    unlockActOrder: 4,
    accentColor: '#a3e635',
    glyph: '🛡',
    offsetX: 78,
    offsetY: 16,
    biography: 'Veterano del Territorio de las Cenizas. Solo respeta a quienes superan salas bajo presión letal.',
    serviceUnlockSummary: 'Alteraciones tácticas del Portal y acceso a variantes de Maestría (Endgame).',
    dialogues: {
      initial: 'Cuando cruces hacia las Cenizas, el Portal no perdonará dudas.',
      afterAct1: 'Cuando cruces hacia las Cenizas, el Portal no perdonará dudas.',
      afterAct3: 'Bienvenido a la guerra real. Coordina el Portal con tu escuadrón o caeréis en el Tramo IV.',
      afterAct5: 'El Trono cayó, pero la Maestría apenas comienza. Activa modificadores si buscas el límite.',
    },
  },
];

export const ENDGAME_MODIFIERS: readonly EndgameModifierDef[] = [
  {
    id: 'mastery_iron_pressure',
    name: 'Protocolo de Asedio',
    glyph: '⚔',
    accentColor: '#f43f5e',
    tacticalRule: '+2 tokens de ataque simultáneos en todas las salas de combate.',
    rewardRule: '+2 Escoria Férrea y +1 Esencia Rúnica por Jefe de Acto.',
    bonusAttackTokens: 2,
    extraEliteAffix: false,
    materialBonus: 2,
  },
  {
    id: 'mastery_twin_affixes',
    name: 'Élite Bifásica',
    glyph: '☠',
    accentColor: '#c084fc',
    tacticalRule: 'Los élites regionales siempre despliegan afijos activos reforzados.',
    rewardRule: '+1 Esencia Rúnica adicional en encuentros élite y Guardianes.',
    bonusAttackTokens: 1,
    extraEliteAffix: true,
    materialBonus: 1,
  },
  {
    id: 'mastery_scarce_mercy',
    name: 'Cero Clemencia',
    glyph: '★',
    accentColor: '#fbbf24',
    tacticalRule: 'Refuerzos tácticos garantizados en salas de conflicto y presión anti-estático acelerada.',
    rewardRule: '+2 materiales de forja al completar el Acto.',
    bonusAttackTokens: 2,
    extraEliteAffix: true,
    materialBonus: 2,
  },
];

export const BESTIARY_TACTICAL_INTEL: Readonly<Record<string, BestiaryIntelEntry>> = {
  feinter: {
    id: 'feinter',
    tacticalBehavior: 'Amaga ataques cortos para forzar dashes prematuros y contraataca si te quedas quieto.',
    mainThreat: 'Ráfagas de corte cercano y enrage tras persecución prolongada.',
    counterplay: 'Aprovecha la ventana de crítico reflejo inmediatamente tras su finta.',
    associatedMaterials: 'Escoria Férrea',
  },
  sniper: {
    id: 'sniper',
    tacticalBehavior: 'Busca cobertura lejana y traza líneas láser que castigan posiciones estáticas.',
    mainThreat: 'Disparo veloz de alta precisión que coordina con cazadores.',
    counterplay: 'Rompe línea de visión o usa dash perpendicular justo al destello.',
    associatedMaterials: 'Escoria Férrea',
  },
  bulwark: {
    id: 'bulwark',
    tacticalBehavior: 'Avanza protegiendo artillería trasera y ejecuta cargas sísmicas en etapas avanzadas.',
    mainThreat: 'Empuje pesado (2 HP) y ondas sísmicas al chocar contra muros.',
    counterplay: 'Flanquea su escudo o provoca su carga contra un pilar antes de castigarlo.',
    associatedMaterials: 'Escoria Férrea · Placas de Muro',
  },
  blinker: {
    id: 'blinker',
    tacticalBehavior: 'Se teletransporta a tu retaguardia dejando señuelos explosivos en su origen.',
    mainThreat: 'Fuego en abanico desde ángulos ciegos.',
    counterplay: 'Mantente en movimiento circular y vigila el anillo magenta de aparición.',
    associatedMaterials: 'Esencia Rúnica',
  },
  mortar: {
    id: 'mortar',
    tacticalBehavior: 'Bombardea zonas futuras siguiendo tu vector de movimiento en tríadas.',
    mainThreat: 'Impacto central pesado (2 HP) + zonas de fuego residuales.',
    counterplay: 'Cambia de dirección bruscamente tras el aviso rojo/dorado.',
    associatedMaterials: 'Escoria Viva',
  },
  censor: {
    id: 'censor',
    tacticalBehavior: 'Traza corredores de ceniza ardiente perpendiculares a tu ruta de escape.',
    mainThreat: 'Negación de espacio combinada con presión anti-estático.',
    counterplay: 'Priorízalo temprano o corta su corredor con Pulso [C].',
    associatedMaterials: 'Esencia Rúnica',
  },
  lancer: {
    id: 'lancer',
    tacticalBehavior: 'Acelera en flanqueo rápido con estocada telescópica telegrafiada.',
    mainThreat: 'Cierre de distancia instantáneo en pasillos estrechos.',
    counterplay: 'Esquiva en diagonal hacia su espalda durante el destello.',
    associatedMaterials: 'Escoria Férrea',
  },
  aegis_warden: {
    id: 'aegis_warden',
    tacticalBehavior: 'Proyecta barreras direccionales y refuerza escuadras aliadas.',
    mainThreat: 'Bloqueo frontal persistente que protege a tiradores y morteros.',
    counterplay: 'Usa daño en área, perforación o flanqueo con movilidad.',
    associatedMaterials: 'Escoria Férrea · Esencia Rúnica',
  },
  rift_weaver: {
    id: 'rift_weaver',
    tacticalBehavior: 'Corta la arena con grietas y haces de vacío que dividen al escuadrón.',
    mainThreat: 'Trampas espaciales en salas con obstáculos cerrados.',
    counterplay: 'Interrumpe su canalización y evita quedar acorralado en esquinas.',
    associatedMaterials: 'Vidrio de Velo · Esencia Rúnica',
  },
  harrier: {
    id: 'harrier',
    tacticalBehavior: 'Describe arcos curvos a gran velocidad castigando retiradas en línea recta.',
    mainThreat: 'Presión incesante en los Actos III–V junto a élites.',
    counterplay: 'Corta su arco con melee/parry o ráfagas de seguimiento.',
    associatedMaterials: 'Ceniza de Eclipse',
  },
};
