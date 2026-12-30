/** Everything that is read, heard or decided between acts (`docs/lore/BIBLE.md`, "Lugares donde se peleó"). */
import type { StoryLine } from '../systems/story/storyLinePlayer';

const note = (text: string, pauseAfterSec?: number): StoryLine => ({ speaker: 'narrator', text, ...(pauseAfterSec ? { pauseAfterSec } : {}) });

/** The eleven of the second line that somebody did remember. */
export const ELEVEN_NAMES: readonly string[] = [
  'Aurelio Paz', 'Benita Cruces', 'Casto Luján', 'Dora Villar', 'Efrén Rueda', 'Fermín Soto', 'Gala Montero', 'Hilario Prado', 'Inés Barca', 'Jacinto Lago', 'Leonor Ruiz',
];

export const DIQUES_SCENE = {
  arrival: [note('Los Diques. La estufa de la caseta sigue encendida. No hay nadie que la alimente.')],
  logbook: {
    label: 'El cuaderno del compuertero',
    lines: [note('«Me dieron la orden por radio y abrí. Al otro lado estaban los nuestros.»'), note('«Pregunté si los habían avisado. Me dijeron que el aviso estaba en trámite.»')],
  },
  stone: {
    label: 'El monumento',
    lines: [note('Cuatro metros de piedra. Ningún nombre.'), note('«LISTA EN REVISIÓN.» Lleva así veintiséis años.'), note('A navaja, muy abajo: «Yo me acuerdo de once. Pregunten en la lavandería.»')],
  },
  shirts: {
    label: 'Once camisas tendidas',
    lines: [note('Llevan veintiséis años en remojo. Nadie vino a recogerlas.'), note('Las etiquetas están cosidas a mano. Once nombres, la misma letra.'), note('En la última camisa, más pequeña: «Yo soy la que lava.»')],
  },
  report: {
    label: 'El parte de la segunda línea',
    lines: [note('«Compuertas abiertas a las 04:10. Aviso a la segunda línea: enviado a las 04:25.»'), note('«Acuse de recibo: pendiente.»')],
  },
  decision: [note('En la piedra caben cuatrocientos. Si hay once, alguien firmará que fueron once.')],
  named: {
    label: 'Tallar los once nombres',
    lines: [note(`${ELEVEN_NAMES.slice(0, 6).join('. ')}.`, 4.5), note(`${ELEVEN_NAMES.slice(6).join('. ')}.`, 4), note('La piedra ya no está vacía. Queda mucho sitio.')],
  },
  blank: {
    label: 'Dejar la piedra en blanco',
    lines: [note('Guardas las etiquetas. La piedra sigue diciendo que faltan todos.')],
  },
  winch: 'Bajar la compuerta',
  onward: 'Seguir hacia la Ciudadela',
} as const;

export const CAL_SCENE = {
  arrival: [note('Puerto Cal. No hay una puerta en toda la ciudad.')],
  poster: {
    label: 'El cartel del apeadero',
    lines: [note('«SE RUEGA NO APLAUDIR A LOS MÚSICOS. Hay clientes de Puerto Cal.»'), note('«Pueden golpear la mesa. Dos veces.»')],
  },
  table: { label: 'Golpea la mesa dos veces', lines: [note('Desde detrás de la pared contestan. Dos golpes.')] },
  stand: {
    label: 'El atril de Eladio Cruz',
    lines: [note('«Eladio Cruz, violín. Función aplazada por falta de sillas.»'), note('Las sillas ardieron el segundo invierno. El violín, el tercero.')],
  },
  wall: {
    label: 'La pared de los Brel',
    lines: [note('Fausta Brel, tejedora, sesenta y un años, escribió en el yeso lo que iban quemando.'), note('«Sillas. Libros. Las puertas. La cama de mi madre. Mi madre.»')],
  },
  ledger: {
    label: 'La lista de la escalera',
    lines: [note('Una columna de nombres. Al lado, palmadas: catorce, nueve, veintidós.'), note('El de veintidós está tachado con carbón. Esa noche no pasaron frío.')],
  },
  square: [note('Los ecos de los vecinos siguen votando a quién encender. Han pasado veintidós años.')],
  firstVote: [note('Alguien da una palmada. Después, otra. Catorce.', 3), note('En el centro de la plaza arde alguien. Dice su nombre hasta que deja de decirlo.')],
  secondVote: [note('Nueve palmadas para Fausta Brel. Nueve para Eladio Cruz.'), note('Falta la tuya.')],
  fausta: { label: 'Una palmada por Fausta Brel', lines: [note('Fausta Brel arde despacio, como la lana. Se ve toda la plaza.')] },
  eladio: { label: 'Una palmada por Eladio Cruz', lines: [note('Eladio Cruz arde. La última nota la sostiene hasta el final.')] },
  nobody: { label: 'Dos golpes en la mesa: a nadie', lines: [note('Dos golpes. Nadie vuelve a levantar las manos.'), note('La plaza se queda a oscuras.')] },
  silent: [note('No has votado. Lo cuentan como dos golpes en la mesa.')],
  morning: [note('Amanece. Fausta Brel y Eladio Cruz estaban en la lista de esta noche. En la de mañana también estarán los que quedan.')],
  onward: 'Seguir hacia las Cenizas',
} as const;

export const POZO_SCENE = {
  arrival: [note('Pozo Once. Aquí se encontró la primera runa, hace cuarenta años.')],
  tokens: {
    label: 'El tablero de las fichas',
    lines: [note('El turno de noche cuelga su ficha al salir. No hay ninguna colgada.'), note('El parte de ese día: «Sin incidentes.»')],
  },
  pick: {
    label: 'El último pico',
    lines: [note('«Hemos dado con una pared que no es pared. Está tibia.»'), note('«El capataz ha puesto la oreja. Dice que hay gente.»')],
  },
  gallery: [note('Las lámparas de la galería se apagan según bajas. La tuya también.')],
  ossuary: [note('Hay gente de pie contra las paredes. No respiran. No bajes el arma ni la uses.')],
  shot: [note('El ruido se acaba de golpe. Todos te están mirando.')],
  socket: {
    label: 'El hueco de la primera',
    lines: [note('El hueco es del tamaño de una mano. Las marcas del pico vienen de arriba.'), note('«Pesa poco. Canta. La hemos puesto en una lámpara y alumbra sola.»')],
  },
  machine: [note('La máquina tiene cuarenta mil huecos. Todos llenos menos uno.'), note('Tu lámpara lleva una runa dentro. Todas la llevan.')],
  returned: {
    label: 'Dejar tu lámpara en el hueco',
    lines: [note('Encaja. Dentro, alguien deja de llamar.'), note('Subes a oscuras. Nadie te toca en todo el camino.')],
  },
  kept: {
    label: 'Quedarte la lámpara',
    lines: [note('La necesitas para ver. Eso mismo dijeron ellos.')],
  },
  onward: 'Seguir hacia el Trono',
} as const;

/** What the long table and the antechamber of Act 5 keep of all this. */
export const INTERLUDE_ECHOES = {
  named: { antesala: 'Sobre la mesa de la antesala hay un calco de la piedra de Los Diques. Once nombres.', mesa: 'He leído la piedra de Los Diques. Once. Qué pocos, dicho así.' },
  blank: { antesala: 'Alguien ha dejado en la antesala once etiquetas cosidas en fila.', mesa: 'La piedra de Los Diques sigue en blanco. Aquí tendrían plato todos.' },
  nobody: { antesala: 'Una mujer de Puerto Cal golpea la mesa dos veces al verte entrar.', mesa: 'En Puerto Cal no encendiste a nadie. Aquí tampoco se enciende a nadie. Se sientan.' },
  returned: { antesala: 'En la antesala te espera una lámpara nueva. No lleva runa. Lleva aceite.', mesa: 'Has devuelto una. Quedan nueve millones. Siéntate y las contamos.' },
  kept: { antesala: 'Tu lámpara no parpadea desde Pozo Once. Alumbra más que las otras.', mesa: 'Esa lámpara tuya habla cuando duermes. Aquí podría cenar con nosotros.' },
  shot: { antesala: '', mesa: 'Disparaste dentro del pozo. Desde aquí se oyó como una silla que se cae.' },
} as const;
