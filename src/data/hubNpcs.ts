/**
 * People of Amarra (the Hub): stations, biographies and lines. Voices follow docs/lore/CHARACTERS.md.
 * Numbers and rules belong to `serviceUnlockSummary`, never to what a character says.
 */
import type { HubFactionId } from './campaignWorldLore';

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
    biography: 'Sesenta y un años y treinta de forja. Lleva una cuenta en rayas detrás del yunque y no dice de qué.',
    serviceUnlockSummary: 'Mejora +1..+5, engarce de 18 runas y planos desbloqueados por facción.',
    dialogues: {
      initial: 'Eso no es un arma. Es una queja con mango. Trae escoria del Bastión y hablamos.',
      afterAct1: '¿De qué está hecho el temple? De trabajo. Siguiente.',
      afterAct3: 'El vidrio del Velo no suena a nada. No sabes el descanso que es.',
      afterAct5: 'Treinta años diciendo que el fuego canta. No cantaba.',
      reactionByDecision: {
        oath_iron_tithe: 'Tu diezmo encendió las calderas mayores. Oye el metal. ¿No lo oyes? Suerte la tuya.',
        oath_smuggler_tunnels: '¿Túneles para los Carroñeros? Pues que me traigan la escoria. Y que la traigan limpia.',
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
    biography: 'Fue espía. No es de ninguna facción: usa los contratos para que las cinco se necesiten y sigan cabiendo en la misma plaza.',
    serviceUnlockSummary: 'Contratos tácticos activos (máx. 2), cadenas de facción y misiones de reconciliación.',
    dialogues: {
      initial: 'Cláusula cuarta: si mueres, no cobras. Es la que más discuten.',
      afterAct1: 'Las cinco preguntan por ti. Si ayudas a una, su rival me escribe. Escribe muy largo.',
      afterAct3: 'Los Guardianes piden gente para las Cenizas. Yo no miento: archivo en otro cajón.',
      afterAct5: 'Las cinco siguen en la misma plaza. Lo archivo como milagro contable.',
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
    biography: 'Busca a Nera, su hermana, que cayó tomando una medida que él le pidió. Anota en los mapas dónde comió bien.',
    serviceUnlockSummary: 'Mapa de Campaña de 5 Actos, selector de rutas, Bestiario táctico y Registro de Expediciones.',
    dialogues: {
      initial: 'Hay ocho tramos hasta la puerta. Marqué la sala once: techo bajo, sopa excelente. Lo primero ya no es verdad.',
      afterAct1: 'Debajo del Bastión hay un Crisol. Si te paras, quema. Lo pongo al margen, con dos rayas.',
      afterAct3: 'Nera me habló a las tres. A las tres ella dormía siempre. Borro la puerta. No, espera. La dejo en lápiz.',
      afterAct5: 'El mapa está completo y el norte sigue torcido. Lo dejo así. Ella sabe por qué.',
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
    biography: 'Traductora sahri, exiliada de la Vigilia. Escucha voces namar y cuida el Maniquí de Pruebas porque es el único que no le pide nada.',
    serviceUnlockSummary: 'Calibración del Maniquí (Normal / Blindado / Jefe 14%) y telemetría de Doctrinas.',
    dialogues: {
      initial: 'La amenaza está bien. La concordancia, no.',
      afterAct1: 'Esta voz pide agua. Lleva pidiendo agua veintidós años.',
      afterAct3: 'Has dicho «liberar». ¿De quién, a quién, con permiso de quién?',
      afterAct5: 'En mi lengua no se dice «volverá». Se dice «prometo esperar». Es distinto.',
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
    biography: 'Te habla por radio desde el puesto avanzado del muro. Se traslada a Amarra cuando la campaña llega a las Cenizas, donde perdió a su escuadra. Nunca se quita el auricular.',
    serviceUnlockSummary: 'Alteraciones tácticas del Portal y acceso a los ensayos de Maestría.',
    dialogues: {
      initial: 'El tercer poste. Hasta ahí llegué la última vez.',
      afterAct1: 'El tercer poste. Hasta ahí llegué la última vez.',
      afterAct3: 'Esto ya es la guerra. Cuente. Si no sabe qué hacer, cuente a los suyos.',
      afterAct5: 'Repítame el chiste del zapador. Esta vez tengo tiempo.',
    },
  },
];
