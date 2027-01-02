/**
 * People of Amarra: stations, biographies, core NPCs and Amarra residents.
 * Voices follow docs/lore/CHARACTERS.md. Pure static catalog (types only from `core/types` & `data/`).
 * Numbers and rules belong to `serviceUnlockSummary`, never to what a character says.
 */
import type { StoryFactId } from '../core/types';
import type { HubFactionId } from './campaignWorldLore';
import type { FallenAllyId, SquadAllyId } from './squadAllies';

export interface HubReactiveLine {
  readonly id: string;
  readonly requiresFacts?: readonly StoryFactId[];
  readonly forbidsFacts?: readonly StoryFactId[];
  readonly requiresAllyAlive?: SquadAllyId;
  readonly requiresAllyLost?: FallenAllyId;
  /** With `requiresAllyLost`: it stops being said once they have been laid to rest. */
  readonly untilTheyRest?: true;
  readonly requiresAllyRested?: FallenAllyId;
  readonly priority: number;
  readonly text: string;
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
    readonly reactiveLines?: readonly HubReactiveLine[];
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
      reactiveLines: [
        { id: 'korvus_fire_doused', requiresFacts: ['act2.forge.doused'], priority: 90, text: 'A martillo y en frío. Te cuesta la mitad más y a mí la espalda. No me pidas que lo encienda.' },
        { id: 'korvus_fire_rekindled', requiresFacts: ['act2.forge.rekindled'], priority: 90, text: 'Calienta menos y cobra un poco más. Los setenta de Olmedo se turnan en el pozo. Cantan ellos.' },
        { id: 'korvus_fire_burning', requiresFacts: ['act2.forge.burning'], priority: 90, text: 'Nunca me salió un temple así. Si le oyes algo de noche, es el metal que asienta. Es el metal.' },
        { id: 'korvus_montes_relieved', requiresFacts: ['act1.montes.relieved'], priority: 85, text: 'Apagaron las baterías sin romper la puerta. Un relevo limpio. Hacía siete años que el hierro no callaba así.' },
        { id: 'korvus_montes_finished', requiresFacts: ['act1.montes.finished'], priority: 80, text: 'Volaste el Centinela a martillazos. Trae las placas dobladas si quieres; el temple aguanta peor el rencor que el fuego.' },
        { id: 'korvus_gate_batteries', requiresFacts: ['act1.gate.batteries'], priority: 72, text: 'Cortaste las baterías del muro antes de pasar. Buen oído para el cableado; tráeme ese cobre la próxima vez.' },
        { id: 'korvus_lia_rested', requiresFacts: ['act1.lia.rested'], priority: 65, text: 'Lía Estévez. El volante de aquella puerta lo soldé yo. Al menos ya no lo gira sola.' },
        { id: 'korvus_brun_saved', requiresFacts: ['act1.brun.saved'], priority: 55, text: 'Brun ha vuelto a contarme los remaches. Dos veces esta mañana. Eso significa que seguimos abiertos.' },
      ],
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
      reactiveLines: [
        { id: 'vex_gate_batteries', requiresFacts: ['act1.gate.batteries'], priority: 84, text: 'Sarmiento ha preguntado por tu número de unidad. Le he archivado la pregunta en el cajón que tarda tres meses.' },
        { id: 'vex_gate_preserved', requiresFacts: ['act1.gate.preserved'], priority: 82, text: 'Veintitrés raciones menos en el reparto de las casamatas. Cláusula silenciosa: nadie discute hoy el precio del pan.' },
        { id: 'vex_gate_sacrificed', requiresFacts: ['act1.gate.sacrificed'], priority: 80, text: 'Sesenta y cuatro camas nuevas en el barrio y una silla vacía en tu escuadra. Balance positivo en papel; horrible en la plaza.' },
        { id: 'vex_truce_broken', requiresFacts: ['act1.truce.broken'], priority: 70, text: 'Rompiste la tregua de la trinchera antes del minuto. Los sahri escriben poco, pero tienen muy buena memoria.' },
        { id: 'vex_brun_saved', requiresFacts: ['act1.brun.saved'], priority: 60, text: 'El cabo Brun me exige recibo hasta por la tinta. Lo prefiero vivo y pesado que archivado.' },
      ],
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
      reactiveLines: [
        { id: 'orin_montes_relieved', requiresFacts: ['act1.montes.relieved'], priority: 86, text: 'He trazado una raya fina sobre el núcleo del Monolito. Siete años con los focos encendidos, y hoy por fin puedo marcar el amanecer.' },
        { id: 'orin_lia_rested', requiresFacts: ['act1.lia.rested'], priority: 78, text: 'Anoté el nombre de Lía junto a la Puerta del Dique. Setenta y uno entraron; lo pongo en tinta firme.' },
        { id: 'orin_lia_finished', requiresFacts: ['act1.lia.finished'], priority: 75, text: 'La puerta del Dique ya no repite la súplica. Tacho la nota del margen, pero dejo el hueco en blanco.' },
        { id: 'orin_truce_watched', requiresFacts: ['act1.truce.watched'], priority: 68, text: 'Un minuto de alto el fuego en el tramo uno. Nunca había dibujado una línea que los dos bandos respetaran.' },
        { id: 'orin_reyes_fallen', requiresFacts: ['act1.reyes.fallen'], priority: 62, text: 'La sargento Reyes corregía también mis leyendas. Decía que si una tilde falla, se pierde la ruta.' },
      ],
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
      reactiveLines: [
        { id: 'seren_shared_water', requiresFacts: ['story.act1.shared_water'], priority: 88, text: 'En la orilla ya saben que diste agua a un herido sahri. No lo llaman piedad; dicen que miraste a la persona antes que al uniforme.' },
        { id: 'seren_truce_teru_shot', requiresFacts: ['act1.truce.teru_shot'], priority: 84, text: 'Yhara te vio disparar a su hermano para salvar a Ithe. En mi lengua eso no tiene nombre cómodo; prometo traducirlo bien si cruzas a la costa.' },
        { id: 'seren_truce_watched', requiresFacts: ['act1.truce.watched'], priority: 82, text: 'Aguantaste el fuego cuando Teru se levantó. La señal costera sigue abierta; temo que no dure para siempre.' },
        { id: 'seren_truce_broken', requiresFacts: ['act1.truce.broken'], priority: 80, text: 'Disparaste sobre la Marea durante su duelo. Temo que en la cola del Crisol solo te reciban cañones.' },
        { id: 'seren_post_centinela_suitcases', requiresFacts: ['act1.boss.defeated'], priority: 65, text: 'He traído dos maletas. La que pesa guarda grabaciones que nadie quiso firmar. Prometo no molestar.' },
      ],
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
      reactiveLines: [
        { id: 'kael_nadir_rested', requiresAllyRested: 'nadir', priority: 99, text: 'He cerrado el parte de la torre. Donde ponía «sin relevo» ahora pone una hora. La de ella, no la mía.' },
        { id: 'kael_anhel_rested', requiresAllyRested: 'anhel', priority: 98, text: 'El doscientos doce sigue en blanco. He dado la orden de que nadie lo rellene. Es la primera que no me cuesta.' },
        { id: 'kael_nadir_lost', requiresAllyLost: 'nadir', untilTheyRest: true, priority: 99, text: 'La torre del Depósito no tenía relevo previsto. Lo he puesto en el parte, y he puesto de quién era la obligación. Mía.' },
        { id: 'kael_anhel_lost', requiresAllyLost: 'anhel', untilTheyRest: true, priority: 98, text: 'El hueco del sargento lo ocupó un hombre sin uniforme. Nadie le dio esa orden. Yo tampoco supe darle otra.' },
        { id: 'kael_nadir_relieved', requiresFacts: ['act4.nadir.relieved'], priority: 97, text: 'Nadir bajó de la torre por su propio pie. Es la única línea de ese parte que no he tenido que corregir.' },
        { id: 'kael_shared_call', requiresFacts: ['act4.kael.shared'], priority: 96, text: 'He corregido el parte del kilómetro nueve. Donde ponía «nadie contestó» ahora pone la verdad. Su nombre no sale. El mío sí.' },
        { id: 'kael_montes_relieved', requiresFacts: ['act1.montes.relieved'], priority: 90, text: 'Cinco y doce de la mañana, siete años tarde. Pero la capitana entregó la puerta. Eso queda en el parte.' },
        { id: 'kael_montes_finished', requiresFacts: ['act1.montes.finished'], priority: 86, text: 'Objetivo abatido a las cinco y doce. El muro está en silencio. No es lo mismo que descansar, pero nos deja bajar al Crisol.' },
        { id: 'kael_gate_batteries', requiresFacts: ['act1.gate.batteries'], priority: 82, text: 'Desobedecí al canal del Pacto para que apagaran esas baterías. No me arrepiento. Cuente a los suyos antes de bajar.' },
        { id: 'kael_gate_sacrificed', requiresFacts: ['act1.gate.sacrificed'], priority: 80, text: 'Yo di esa orden. No la busque en otro sitio. Sesenta y cuatro personas duermen hoy bajo techo por esa puerta.' },
        { id: 'kael_gate_preserved', requiresFacts: ['act1.gate.preserved'], priority: 78, text: 'Aguantó la puerta por su compañero. Veintitrés civiles no llegaron. Anote las dos cifras; yo ya las llevo encima.' },
        { id: 'kael_reyes_fallen', requiresFacts: ['act1.reyes.fallen'], priority: 70, text: 'Dejé mi parte de la sargento Reyes con su cuaderno. Sin corregir. Ella sabría dónde sobran las comas.' },
        { id: 'kael_brun_saved', requiresFacts: ['act1.brun.saved'], priority: 62, text: 'El cabo Brun ya ha pedido tinta y dos sillas. Buena señal.' },
      ],
    },
  },
];

export const HUB_NPC_MAP: Readonly<Record<string, HubNpcDef>> = Object.fromEntries(
  HUB_NPCS.map((npc) => [npc.id, npc]),
);

export const HUB_RESIDENT_IDS = ['mara', 'brun', 'ilsa', 'teo', 'mila', 'candela'] as const;
export type HubResidentId = (typeof HUB_RESIDENT_IDS)[number];

export interface HubResidentDef {
  readonly id: HubResidentId;
  readonly name: string;
  readonly roleTitle: string;
  readonly accentColor: string;
  readonly requiresAllyAlive?: SquadAllyId;
  readonly absentIfFacts?: readonly StoryFactId[];
  readonly defaultLine: string;
  readonly reactiveLines: readonly HubReactiveLine[];
}

export const HUB_RESIDENTS: readonly HubResidentDef[] = [
  {
    id: 'mara',
    name: 'Médica Mara',
    roleTitle: 'Enfermería de Amarra',
    accentColor: '#f9a8d4',
    defaultLine: 'Ocho horas de sueño. Es una receta, no una sugerencia.',
    reactiveLines: [
      { id: 'mara_anhel_rested', requiresAllyRested: 'anhel', priority: 97, text: 'Abrí la botella de aceite de Anhel. Hemos encendido un farol en la mesa, un rato, y lo hemos apagado nosotros.' },
      { id: 'mara_nadir_rested', requiresAllyRested: 'nadir', priority: 96, text: 'Le di las vendas de Nadir a una chica que sube por primera vez a una torre. Le dije que avisara antes de disparar.' },
      { id: 'mara_anhel_lost', requiresAllyLost: 'anhel', untilTheyRest: true, priority: 97, text: 'Anhel me pidió aceite de cocina para el farol. Se lo guardé. La botella sigue ahí y no dejo que nadie fría con ella.' },
      { id: 'mara_nadir_lost', requiresAllyLost: 'nadir', untilTheyRest: true, priority: 96, text: 'Nadir se dejó aquí las vendas de repuesto. «A ras de suelo no hacen falta», me dijo. Las he vuelto a doblar.' },
      { id: 'mara_anhel_heard', requiresFacts: ['act4.anhel.heard'], priority: 94, text: 'Anhel me enseñó la lista. Ha dejado una línea en blanco, muy recta, y dice que es para que se note que falta alguien.' },
      { id: 'mara_montes_relieved', requiresFacts: ['act1.montes.relieved'], priority: 90, text: 'Alguien escribió «relevo» a lápiz bajo el nombre de Montes. No hace falta preguntar quién fue.' },
      { id: 'mara_montes_finished', requiresFacts: ['act1.montes.finished'], priority: 86, text: 'Tienes el pulso de quien ha aguantado un derrumbe entero. Siéntate antes de volver a bajar.' },
      { id: 'mara_gate_sacrificed', requiresFacts: ['act1.gate.sacrificed'], priority: 82, text: 'No te preguntaré si pudiste hacer otra cosa. Solo dime si te duele el costado al respirar.' },
      { id: 'mara_lia_rested', requiresFacts: ['act1.lia.rested'], priority: 74, text: 'Leí el nombre de Lía por radio y el canal dejó de chirriar. A veces recordar sirve para algo.' },
      { id: 'mara_reyes_fallen', requiresFacts: ['act1.reyes.fallen'], priority: 68, text: 'Amparo Reyes no llegaba nunca a la enfermería. Decía que las curas se hacen de pie.' },
    ],
  },
  {
    id: 'brun',
    name: 'Cabo Brun',
    roleTitle: 'Furriel y Registro del Muro',
    accentColor: '#a3e635',
    absentIfFacts: ['act1.brun.lure'],
    defaultLine: 'Aquí el cabo Brun. Cuando monte la mesa, todo lo que salga de Amarra lleva recibo.',
    reactiveLines: [
      { id: 'brun_saved_montes_relieved', requiresFacts: ['act1.brun.saved', 'act1.montes.relieved'], priority: 88, text: 'Firma aquí. Si no firmas, el rescate no consta. Y ya he anotado el relevo de la capitana con buena letra.' },
      { id: 'brun_saved_gate_preserved', requiresFacts: ['act1.brun.saved', 'act1.gate.preserved'], priority: 84, text: 'He añadido tres nombres de las casamatas al registro del Muro. Faltan veinte más que nadie alcanzó a deletrear.' },
      { id: 'brun_saved_default', requiresFacts: ['act1.brun.saved'], priority: 80, text: 'Firma aquí. Si no firmas, el rescate no consta. Y sigo buscando las dos mantas que faltan.' },
    ],
  },
  {
    id: 'ilsa',
    name: 'Ilsa',
    roleTitle: 'Escudera de Línea',
    accentColor: '#38bdf8',
    requiresAllyAlive: 'ilsa',
    defaultLine: 'Detrás de mí. No es valentía, es que el escudo pesa y quiero que sirva.',
    reactiveLines: [
      { id: 'ilsa_letter_sent', requiresFacts: ['act1.ilsa.letter.read'], requiresAllyAlive: 'ilsa', priority: 90, text: 'Ya entregué el sobre al cartero. Si Mila me devuelve una miga de pan quemado, me doy por pagada.' },
      { id: 'ilsa_gate_preserved', requiresFacts: ['act1.gate.preserved'], requiresAllyAlive: 'ilsa', priority: 82, text: 'Sigo aquí porque aguantaste la puerta. No sé qué decirles a los que quedaron detrás, pero el escudo sigue siendo tuyo.' },
      { id: 'ilsa_gate_batteries', requiresFacts: ['act1.gate.batteries'], requiresAllyAlive: 'ilsa', priority: 80, text: 'Sin baterías y con toda la columna dentro. Si te quedan fuerzas, los niños están jugando con un casco en la plaza.' },
      { id: 'ilsa_truce_watched', requiresFacts: ['act1.truce.watched'], requiresAllyAlive: 'ilsa', priority: 72, text: 'Un minuto callados frente a la Marea. Pensé que no volvería a ver algo así en el Bastión.' },
      { id: 'ilsa_reyes_fallen', requiresFacts: ['act1.reyes.fallen'], requiresAllyAlive: 'ilsa', priority: 66, text: 'Reyes me tachaba siempre la hache de «echo de menos». Hoy no me apetece escribir ningún parte.' },
    ],
  },
  {
    id: 'teo',
    name: 'Teo',
    roleTitle: 'Zapador de Línea',
    accentColor: '#fbbf24',
    requiresAllyAlive: 'teo',
    defaultLine: 'Tranquilidad: la mecha es larga. Yo diría que larga.',
    reactiveLines: [
      { id: 'teo_ilsa_lost', requiresFacts: ['act1.gate.sacrificed'], requiresAllyAlive: 'teo', requiresAllyLost: 'ilsa', priority: 90, text: 'Ilsa me quitaba siempre las mechas cortas de la mano. No me sale el chiste del zapador hoy, jefe.' },
      { id: 'teo_joke_heard', requiresFacts: ['story.act1.teo_joke_heard'], requiresAllyAlive: 'teo', priority: 82, text: 'Si cuentas por ahí lo de la lata y las tres copias, Kael me manda a fregar la enfermería.' },
      { id: 'teo_montes_relieved', requiresFacts: ['act1.montes.relieved'], requiresAllyAlive: 'teo', priority: 76, text: 'Se apagaron todas las luces del muro de golpe. Como cuando Rian bajaba el cuadro general.' },
      { id: 'teo_reyes_fallen', requiresFacts: ['act1.reyes.fallen'], requiresAllyAlive: 'teo', priority: 70, text: 'Once faltas me apuntó Reyes en una semana. Ya no hay nadie que las cuente.' },
    ],
  },
  {
    id: 'mila',
    name: 'Mila',
    roleTitle: 'Aprendiz de Panadería',
    accentColor: '#f59e0b',
    defaultLine: 'Se me ha vuelto a quemar el borde del pan de maíz. Con mantequilla casi no se nota.',
    reactiveLines: [
      { id: 'mila_ilsa_lost', requiresAllyLost: 'ilsa', priority: 95, text: '¿Tú salías con la escudera del Bastión? Mi madre dijo que volvería cuando cerraran la puerta. La silla de la ventana sigue vacía.' },
      { id: 'mila_ilsa_letter_read', requiresFacts: ['act1.ilsa.letter.read'], requiresAllyAlive: 'ilsa', priority: 80, text: 'El cartero ha traído un sobre con la letra de mi madre. Por fin le puso el final.' },
    ],
  },
  {
    id: 'candela',
    name: 'Candela Ruz',
    roleTitle: 'Vecina de las Casamatas',
    accentColor: '#d6c7a9',
    defaultLine: 'Mi puerta sigue sin pestillo desde la noche del muro. Si necesitas silla, entra.',
    reactiveLines: [
      { id: 'candela_gate_preserved', requiresFacts: ['act1.gate.preserved'], priority: 95, text: 'No hace falta que saludes. Veintitrés vecinos se quedaron al otro lado y hoy cierro mi puerta con pestillo.' },
      { id: 'candela_gate_batteries', requiresFacts: ['act1.gate.batteries'], priority: 84, text: 'Apagaron las baterías y entraron todos. Hemos tendido la ropa en la azotea para que se vea desde la plaza.' },
      { id: 'candela_gate_sacrificed', requiresFacts: ['act1.gate.sacrificed'], priority: 82, text: 'Sesenta y cuatro camas ocupadas esta noche. Sé lo que te costó cerrar esa compuerta; aquí siempre tienes pan caliente.' },
      { id: 'candela_lia_rested', requiresFacts: ['act1.lia.rested'], priority: 74, text: 'Lía abrió aquella puerta para nosotros hace siete años. Que por fin descanse nos quita un peso a todo el barrio.' },
    ],
  },
];

export const HUB_RESIDENT_MAP: Readonly<Record<HubResidentId, HubResidentDef>> = Object.fromEntries(
  HUB_RESIDENTS.map((resident) => [resident.id, resident]),
) as Record<HubResidentId, HubResidentDef>;
