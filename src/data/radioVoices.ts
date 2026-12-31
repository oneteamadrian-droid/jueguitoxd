/**
 * Who is on the air (`docs/design/ENTREGA_RADIO.md`): in each act two people who are alive and one who is not. Closed
 * texts; how long they hold on and how they breathe is in `radioVoiceRules.ts`. The living never say a line twice; the
 * dead only have what they said last. Those who are heard and not reached become one of the dead, with `last`.
 */
export type VoiceId =
  | 'lorenzo' | 'sabina' | 'luna'
  | 'adela' | 'nicanor' | 'elisa'
  | 'efrain' | 'rita' | 'soria'
  | 'nahil' | 'pilar' | 'ledesma'
  | 'anselmo' | 'olalla' | 'carlota';

export type VoiceBreath = 'human' | 'sahri';

/** One of the three is theirs. */
export interface VoiceMemory {
  readonly options: readonly [string, string, string];
  readonly own: 0 | 1 | 2;
  readonly rest: readonly string[];
}

interface VoiceBase {
  readonly id: VoiceId;
  readonly name: string;
  /** What the dial shows once a whole line has been heard. */
  readonly callsign: string;
  readonly act: 1 | 2 | 3 | 4 | 5;
  /** Voice pitch in Hz. Two sisters share it. */
  readonly pitchHz: number;
  readonly breath: VoiceBreath;
  readonly memory: VoiceMemory;
  /** The last thing said, over and over. */
  readonly last: readonly [string, string];
}

export interface LivingVoice extends VoiceBase {
  readonly kind: 'living';
  /** `cure`: somebody hurt, who only walks with a bandage. `hand`: somebody who cannot get out alone. */
  readonly needs: 'cure' | 'hand';
  readonly side: 'pacto' | 'sahri';
  readonly calls: readonly [string, string, string];
  /** With one fight left. */
  readonly fading: string;
  /** To two knocks. */
  readonly answer: string;
  readonly near: string;
  readonly save: { readonly label: string; readonly lines: readonly string[] };
  readonly late: { readonly label: string; readonly lines: readonly string[] };
  readonly kept: readonly string[];
  /** In Amarra, one each time. */
  readonly home: readonly string[];
}

export interface DeadVoice extends VoiceBase {
  readonly kind: 'dead';
  /** Who knew them, and what they tell in Amarra: without that, there is nothing to say at their radio. */
  readonly toldBy: VoiceId;
  readonly told: string;
}

export type RadioVoice = LivingVoice | DeadVoice;

export const LIVING_VOICES: readonly LivingVoice[] = [
  // ---------------------------------------------------------------- Act 1
  {
    kind: 'living', id: 'lorenzo', name: 'Lorenzo Abril', callsign: 'ABRIL', act: 1, pitchHz: 168, breath: 'human', needs: 'hand', side: 'pacto',
    calls: [
      'Aquí Lorenzo Abril. Perdón por ocupar el canal.',
      'Se me vino encima la estantería. Las piernas están; las he contado.',
      'Era mi primer turno solo. Llevo la corbata del revés.',
    ],
    fading: 'Si contesta alguien con mi voz, cuélguele. Yo ya hablo poco.',
    answer: 'Dos golpes. Eso es que sí, ¿verdad? Pues aguanto.',
    near: 'Esas botas son de los nuestros. Siga andando, que se oye bien.',
    save: { label: 'Levantar la estantería', lines: ['«Despacio. Hay cuarenta válvulas buenas ahí abajo. Bueno, treinta.»', '«Yo camino. ¿Tengo la corbata bien? No me lo diga.»'] },
    late: { label: 'Una radio encendida', lines: ['La estantería ya no hacía falta levantarla.', 'La corbata está doblada encima del aparato. Del derecho.'] },
    kept: ['«Quédese un poco. Le enseño a cambiar una válvula.»', 'Lo explicó entero. Faltaba el último paso.'],
    last: ['Aquí Abril. Perdón por ocupar el canal.', 'Perdón. ¿Sigue ocupado el canal?'],
    memory: { options: ['Era tu último turno', 'Era tu primer turno solo', 'Nunca hiciste un turno'], own: 1, rest: ['«Eso. El primero. Me salió regular.»', 'Lorenzo Abril cuelga. El canal queda libre.'] },
    home: [
      'Dejo un casco libre, por si quiere oír. Se aprende callando.',
      'Me han dado corbata nueva. Esta no la pienso desatar nunca.',
      'Mara dice que duerma. Le he dicho que hay visibilidad. No es verdad, pero cuela.',
    ],
  },
  {
    kind: 'living', id: 'sabina', name: 'Sabina Campos', callsign: 'AMBULANCIA DOS', act: 1, pitchHz: 196, breath: 'human', needs: 'cure', side: 'pacto',
    calls: [
      'Ambulancia dos a quien sea. Seguimos donde volcó.',
      'El que llevaba detrás ya no tiene prisa. Yo sí.',
      'Le puse el cinturón. No sé por qué se lo cuento a la radio.',
    ],
    fading: 'Ambulancia dos. Apago la luz de dentro. Gasta mucho.',
    answer: 'Copiado. Dos golpes. Le guardo el asiento de delante.',
    near: 'Por el lado que no arde. Eso, por ahí.',
    save: { label: 'Vendar a Sabina (1 cura)', lines: ['«Conduzco yo. Usted tiene cara de frenar tarde.»', '«Y él viene. Prometí llevarlo, no llevarlo vivo.»'] },
    late: { label: 'Una ambulancia sin luz', lines: ['Los dos llevan puesto el cinturón.', 'En el parte de hoy hay un viaje apuntado, con la hora de llegada en blanco.'] },
    kept: ['«Apunte la hora. Es lo único que miran.»', 'Era en punto. Lo apuntaste.'],
    last: ['Ambulancia dos. Seguimos donde volcó.', 'Ambulancia dos. Hay sitio delante.'],
    memory: { options: ['Le pusiste el cinturón a un muerto', 'Dejaste atrás al herido', 'Ibas sin nadie detrás'], own: 0, rest: ['«Iba a dar un bote en la curva. Me daba pena.»', 'Sabina Campos apunta la hora de llegada.'] },
    home: [
      'El cinturón. No se ría. Aquí también se lo pone todo el mundo.',
      'Enterramos al de detrás. Se llamaba Paco. Lo ponía en la gorra.',
      'Si un día vuelca usted, llame por este canal. Voy yo.',
    ],
  },
  // ---------------------------------------------------------------- Act 2
  {
    kind: 'living', id: 'adela', name: 'Adela Roca', callsign: 'ROCA', act: 2, pitchHz: 182, breath: 'human', needs: 'hand', side: 'pacto',
    calls: [
      'Aquí Roca. Estoy dentro del horno chico. Apagado, gracias.',
      'Bajé porque oí a mi hermana. Ya sé que no debía.',
      'Somos dos en este canal. Yo soy la que tose.',
    ],
    fading: 'Roca otra vez. La de la tos. Queda poco aire bueno.',
    answer: 'Te he oído. No le contestes a ella, por favor.',
    near: 'La puerta abre hacia fuera. Tira, no empujes.',
    save: { label: 'Abrir el horno chico', lines: ['«Aire. Qué cosa más buena, y es gratis.»', '«Elisa sigue ahí dentro, en la radio. Un día te cuento cómo era.»'] },
    late: { label: 'La puerta del horno chico', lines: ['Por dentro hay marcas de soldador. Una raya por hora.', 'Debajo pone: «Tenía la misma voz que yo. Ya no canta».'] },
    kept: ['«Quédate. Con dos se calienta uno.»', 'Se rio de su propio chiste. Fue lo último.'],
    last: ['Aquí Roca. La de la tos.', 'Bajé porque oí a mi hermana.'],
    memory: { options: ['Bajaste a robar escoria', 'Bajaste porque te lo ordenaron', 'Bajaste porque oíste a tu hermana'], own: 2, rest: ['«Y la encontré. A oscuras, pero la encontré.»', 'Adela Roca deja de toser.'] },
    home: [
      'Sueldo mejor desde que duermo. Mira qué cordón.',
      'He hecho una silla más para la mesa. Cojea ella, no quien se siente.',
      'Hoy se me ha escapado cantar. Bien, además. Qué rabia le daría.',
    ],
  },
  {
    kind: 'living', id: 'nicanor', name: 'Nicanor Pardo', callsign: 'COLADA SEIS', act: 2, pitchHz: 112, breath: 'human', needs: 'cure', side: 'pacto',
    calls: [
      'Colada seis. Aquí Pardo. Me ha caído un poco de sol en la pierna.',
      'Treinta años en esto y es la primera que me quema.',
      'Dígale a mi mujer que llego tarde. Lleva treinta años sabiéndolo.',
    ],
    fading: 'Colada seis. Ya no quema. Mala señal, eso me lo enseñaron a mí.',
    answer: 'Dos martillazos. Ese es de los míos. Aquí espero.',
    near: 'Pise donde el suelo está negro. Lo rojo es lo que muerde.',
    save: { label: 'Vendar a Nicanor (1 cura)', lines: ['«Apriete. Más. Aquí nadie se ha muerto de un nudo.»', '«Treinta años. Y me saca una criatura con casco.»'] },
    late: { label: 'Un guante de fundidor', lines: ['Dejó el guante bueno encima del aparato, para quien viniera.', 'Dentro hay un papel: «Llego tarde. N.»'] },
    kept: ['«No me agarre la mano, que la tengo sucia.»', 'La agarraste. No protestó.'],
    last: ['Colada seis. Aquí Pardo.', 'Dígale que llego tarde.'],
    memory: { options: ['Llevabas treinta años quemándote', 'En treinta años no te habías quemado nunca', 'Era tu primera colada'], own: 1, rest: ['«Ni una. Hasta esa. Que conste en el parte.»', 'Nicanor Pardo llega a casa.'] },
    home: [
      'Mi mujer dice que llegué tarde. Le he dicho que mire el reloj por el otro lado.',
      'Esta mesa la calienta un ladrillo. Lo pongo yo a las cinco.',
      'La pierna sabe cuándo va a llover. Ahora sirvo para algo más.',
    ],
  },
  // ---------------------------------------------------------------- Act 3
  {
    kind: 'living', id: 'efrain', name: 'Efraín Sota', callsign: 'MEDIDA ONCE', act: 3, pitchHz: 146, breath: 'human', needs: 'hand', side: 'pacto',
    calls: [
      'Medida once. Sota. La sala mide lo mismo por los cuatro lados.',
      'He contado las puertas. Salen siete. Una no la dibujé yo.',
      'Si alguien le contesta antes de que hable, no soy yo.',
    ],
    fading: 'Sota. Ya no cuento puertas. Cuento respiraciones. Las mías.',
    answer: 'Ha tardado en contestar. Bien. Los de verdad tardan.',
    near: 'No mire la puerta. Míreme a mí y siga recto.',
    save: { label: 'Sacarlo de las siete puertas', lines: ['«Seis. Con usted delante son seis. Vámonos antes de que cuente otra vez.»', '«Tengo que hablarle de Soria. Aquí no. Fuera.»'] },
    late: { label: 'Un plano sin terminar', lines: ['Dibujó la sala siete veces. En la última no hay puertas.', 'En el margen, tres rayas de respirar. La tercera es corta.'] },
    kept: ['«Mida usted. Yo le canto los números.»', 'Dijo once. No había nada que midiera once.'],
    last: ['Medida once. Aquí Sota.', 'La sala mide lo mismo.'],
    memory: { options: ['Contaste siete puertas', 'Contaste seis puertas', 'No llegaste a contarlas'], own: 0, rest: ['«Siete. Y era la séptima. Siempre es la que no dibujas.»', 'Efraín Sota sale por ella.'] },
    home: [
      'Amarra no tiene dos paredes iguales. Duermo como un tronco.',
      'Orin me ha pedido un plano de la mesa. De la mesa. Y se lo he hecho.',
      'Seis puertas hay en esta plaza. Todas las mañanas. Seis.',
    ],
  },
  {
    kind: 'living', id: 'rita', name: 'Rita Mora', callsign: 'TURNO DE NOCHE', act: 3, pitchHz: 208, breath: 'human', needs: 'cure', side: 'pacto',
    calls: [
      'Turno de noche. Mora. Sigo aquí, por si alguien pregunta.',
      'Les tapo los espejos con sábanas. Descansan mejor. Yo también.',
      'Me corté cambiando un vendaje que no era mío.',
    ],
    fading: 'Turno de noche. Me voy a sentar. Yo nunca me siento.',
    answer: 'Shhh. Dos golpes flojitos. Así, que duermen.',
    near: 'Descálcese. Es broma. Venga deprisa.',
    save: { label: 'Vendar a Rita (1 cura)', lines: ['«Está mal puesta. Tranquilidad: la dejo así, que se ha esforzado.»', '«Deje las sábanas. Que no se vean.»'] },
    late: { label: 'Una silla con una bata', lines: ['Los espejos están tapados con sábanas limpias. Todos menos uno.', 'Delante de ese hay una silla. Se sentó.'] },
    kept: ['«Le toca a usted el turno. Es fácil: no se duerma.»', 'No te dormiste.'],
    last: ['Turno de noche. Mora. Sigo aquí.', 'Descansan mejor tapados.'],
    memory: { options: ['Rompías los espejos', 'Tapabas los espejos con sábanas', 'Te mirabas en los espejos'], own: 1, rest: ['«Con la sábana buena. La otra picaba.»', 'Rita Mora termina el turno. Alguien la releva.'] },
    home: [
      'Le ayudo a Mara de noche. Nos repartimos el café, no el sueño.',
      'Aquí solo hay un espejo. Lo tiene Vex, y cobra.',
      'He dormido ocho horas seguidas. Creí que era una enfermedad.',
    ],
  },
  // ---------------------------------------------------------------- Act 4
  {
    kind: 'living', id: 'nahil', name: 'Nahil', callsign: 'CANAL DE LA MAREA', act: 4, pitchHz: 174, breath: 'sahri', needs: 'cure', side: 'sahri',
    calls: [
      'Hablo tu lengua despacio. No tengo arma. Tengo un agujero.',
      'Mi cuerda se cortó. Respiro sola. Nadie me lo enseñó.',
      'Uno de los tuyos me cargó un día entero. Ya no contesta.',
    ],
    fading: 'Respiro una vez. Espero. Respiro otra. Prometo la siguiente.',
    answer: 'Dos golpes. En mi casa eso es la puerta. Está abierta.',
    near: 'Veo tu lámpara. No la bajes. No tengo miedo. Un poco.',
    save: { label: 'Vendar a la soldado de la Marea (1 cura)', lines: ['«Aprietas igual que él. ¿Lo enseñan?»', '«Tu gente me mira en el camino. Yo también los miro. Camino.»'] },
    late: { label: 'Un cordel azul', lines: ['Está atado por un extremo a la radio y por el otro a nadie.', 'Tiene un nudo reciente, hecho al revés, a la manera de los nuestros.'] },
    kept: ['«Respira conmigo. Lento. Así una no se va sin compañía.»', 'Soltó el aire. Tú tardaste en soltar el tuyo.'],
    last: ['Hablo despacio. No tengo arma.', 'Respiro sola. Nadie me lo enseñó.'],
    memory: { options: ['Cargaste a uno de los nuestros', 'Nadie te cargó', 'Uno de los nuestros te cargó un día entero'], own: 2, rest: ['«Un día entero. Se quejaba del peso y no me soltaba.»', 'Nahil respira una vez. Una vez basta.'] },
    home: [
      'Seren me riñe por los verbos. Digo «prometo» y ella corrige: «quizá».',
      'La gente de la plaza ya no se calla cuando paso. Ahora baja la voz. Es algo.',
      'En la mesa me enseñan válvulas. Yo les enseño a callar. Vamos empatados.',
    ],
  },
  {
    kind: 'living', id: 'pilar', name: 'Pilar Teide', callsign: 'SILO DOS', act: 4, pitchHz: 190, breath: 'human', needs: 'hand', side: 'pacto',
    calls: [
      'Silo dos. Pilar Teide. El grano me llega a la cintura y sube.',
      'En casa yo fregaba. El compás lo llevaba la pequeña.',
      'Si canto me hundo menos. No me pregunten, funciona.',
    ],
    fading: 'Silo dos. Ya no canto. El maíz pesa cuando respiras.',
    answer: 'Dos golpes, a compás. Mi hermana lo haría mejor.',
    near: 'No me tire de los brazos. Abra la trampilla de abajo.',
    save: { label: 'Abrir la trampilla del silo', lines: ['«Voy a tener maíz en las orejas hasta el año que viene.»', '«En casa había cuatro delantales. Falta el pequeño, ya lo sé. No me lo diga usted.»'] },
    late: { label: 'Una mano en el maíz', lines: ['Tiene los dedos marcando un compás contra la chapa.', 'La trampilla se abría desde fuera.'] },
    kept: ['«Lleve usted el compás. Uno, dos. Ya está.»', 'La canción tenía cuatro versos. Llegó al tercero.'],
    last: ['Silo dos. El grano sube.', 'Si canto me hundo menos.'],
    memory: { options: ['Cantabas para no hundirte', 'Gritabas para que te oyeran', 'Callabas para gastar menos aire'], own: 0, rest: ['«Y funcionaba, ¿eh? Hasta el tercer verso.»', 'Pilar Teide lo termina. El silo se queda callado.'] },
    home: [
      'Friego yo, que tengo costumbre. Pero que alguien lleve el compás.',
      'He pedido que no pongan maíz los jueves. Me han puesto maíz.',
      'Hoy la radio daba una canción de casa. La apagué yo. Despacio.',
    ],
  },
  // ---------------------------------------------------------------- Act 5
  {
    kind: 'living', id: 'anselmo', name: 'Anselmo Duarte', callsign: 'COMEDOR', act: 5, pitchHz: 128, breath: 'human', needs: 'hand', side: 'pacto',
    calls: [
      'No corra. Aquí se está bien. Me han puesto un plato.',
      'Carlota me ha llamado a la mesa. Qué puntual, para estar muerta.',
      'La sopa no se enfría nunca. Eso es lo que me tiene preocupado.',
    ],
    fading: 'Ya casi no oigo la radio. La oigo a ella. Se oye muy bien.',
    answer: 'Llaman a la puerta. Yo no me levanto. Ábrale usted.',
    near: 'Siéntese. No, usted no. Usted quédese de pie, por favor.',
    save: { label: 'Apartarle el plato', lines: ['«Oiga. Que no había terminado.»', '«...Humea. Lleva humeando tres días. Vámonos. No mire atrás, que me siento.»'] },
    late: { label: 'Dos platos en una mesa', lines: ['Uno está vacío. El otro humea todavía.', 'La servilleta está doblada como la doblan en Amarra. Él ya no está en la silla.'] },
    kept: ['«Quédese a cenar, entonces.»', 'No comiste. Él tampoco. Se durmió con la cuchara en la mano.'],
    last: ['No corra. Aquí se está bien.', 'La sopa no se enfría nunca.'],
    memory: { options: ['Te sentaste por hambre', 'Te sentaste porque te lo ordenaron', 'Te sentaste porque ella te llamó'], own: 2, rest: ['«Cuarenta años llamándome, y siempre iba tarde.»', 'Anselmo Duarte se levanta de la mesa.'] },
    home: [
      'Como de pie. Cosas mías. Páseme el pan.',
      'Esta sopa está fría. Es la mejor que he probado en mi vida.',
      'Escucho el canal del comedor de vez en cuando. Un minuto. Luego cuelgo yo.',
    ],
  },
  {
    kind: 'living', id: 'olalla', name: 'Olalla Ferrer', callsign: 'DOS GOLPES', act: 5, pitchHz: 0, breath: 'human', needs: 'cure', side: 'pacto',
    calls: [
      '(Dos golpes. Alguien coge aire y no dice nada.)',
      '(Dos golpes. Una pausa. Uno más, por equivocación.)',
      '(Una uña contra el micrófono. Está escribiendo algo.)',
    ],
    fading: '(Un golpe. El segundo no llega.)',
    answer: '(Dos golpes. Rápidos. Se ríe por la nariz.)',
    near: '(Tres golpes en el suelo. Es aquí.)',
    save: { label: 'Vendar a quien da los golpes (1 cura)', lines: ['Escribe en su libreta: «Creí que nadie contestaba a quien no habla».', 'Mira tus manos, se señala la garganta, te señala a ti. Asiente.'] },
    late: { label: 'Una libreta', lines: ['Pone: «Olalla Ferrer. No puedo hablar. Doy dos golpes. Vengan».', 'Lo escribió once veces, por si se mojaba alguna hoja.'] },
    kept: ['Te puso la mano en la placa y dio dos golpes.', 'Contestaste. Ella contestó. Y así hasta que contestaste tú.'],
    last: ['(Dos golpes.)', '(Dos golpes. Iguales.)'],
    memory: { options: ['No querías hablar', 'No podías hablar', 'Hablabas y nadie oía'], own: 1, rest: ['(Un golpe.)', 'Olalla Ferrer no necesita el segundo. Ya la oíste.'] },
    home: [
      'Escribe: «Aquí hablan todos a la vez. Qué suerte tienen ustedes conmigo».',
      'Escribe: «He enseñado a los niños a llamar con dos golpes. Perdón».',
      'Da dos golpes en la mesa. Toda la mesa contesta.',
    ],
  },
];

export const DEAD_VOICES: readonly DeadVoice[] = [
  {
    kind: 'dead', id: 'luna', name: 'Gael Luna', callsign: 'PUESTO TRES', act: 1, pitchHz: 138, breath: 'human', toldBy: 'lorenzo',
    last: ['Puesto tres. Hace frío. Traigan mantas.', 'Mantas. Aquí, en el puesto tres. Vengan.'],
    told: 'El del puesto tres es el cabo Luna. Pedía mantas todas las noches. Eran para los demás: él decía que no tenía frío, y tiritaba.',
    memory: { options: ['Pedías mantas para ti', 'Pedías mantas para vendérselas a otros', 'Pedías mantas para los demás'], own: 2, rest: ['«Yo estoy bien. Que se tapen ellos.»', 'El cabo Gael Luna deja de pedir.'] },
  },
  {
    kind: 'dead', id: 'elisa', name: 'Elisa Roca', callsign: 'ROCA', act: 2, pitchHz: 182, breath: 'human', toldBy: 'adela',
    last: ['Aquí Roca. Estoy en el horno chico. Ábreme.', 'Soy yo. Soy Roca. Ábreme.'],
    told: 'Mi hermana cantaba fatal. A propósito, para que me riera en el turno. Cantaba muy bien, la condenada.',
    memory: { options: ['Cantabas mal a propósito', 'Cantabas mal y no lo sabías', 'No cantabas nunca'], own: 0, rest: ['«Se reía por la nariz. Por eso.»', 'Elisa Roca canta una vez, bien, y se calla.'] },
  },
  {
    kind: 'dead', id: 'soria', name: 'Damián Soria', callsign: 'MEDIDA DOCE', act: 3, pitchHz: 152, breath: 'human', toldBy: 'efrain',
    last: ['Sí, soy Soria. Sí, le oigo. Venga recto.', 'No, no hay peligro. Eso iba a preguntar.'],
    told: 'Soria era mi pareja de medir. En los planos dibujaba todas las puertas abiertas. Decía que cerradas daban mala suerte.',
    memory: { options: ['Dibujabas las puertas cerradas', 'Dibujabas todas las puertas abiertas', 'Nunca dibujabas las puertas'], own: 1, rest: ['«Cerradas dan mala suerte. ¿Cuál es esta?»', 'Damián Soria la deja abierta al salir.'] },
  },
  {
    kind: 'dead', id: 'ledesma', name: 'Blas Ledesma', callsign: 'BATERÍA NORTE', act: 4, pitchHz: 118, breath: 'human', toldBy: 'nahil',
    last: ['Batería norte. Llevo un herido a cuestas. Pesa poco.', 'Pesa poco. Hagan sitio. Son dos.'],
    told: 'Quien me cargó se llamaba Ledesma. Por radio decía «un herido». No decía cuál. Si lo decía, no lo dejaban pasar conmigo.',
    memory: { options: ['Cargabas a tu hermano', 'Cargabas a una enemiga', 'No cargabas a nadie'], own: 1, rest: ['«Un herido. Eso dije, y no mentí.»', 'Blas Ledesma la deja en el suelo, con cuidado. Descansa la espalda.'] },
  },
  {
    kind: 'dead', id: 'carlota', name: 'Carlota Duarte', callsign: 'COMEDOR', act: 5, pitchHz: 202, breath: 'human', toldBy: 'anselmo',
    last: ['A la mesa. Se enfría.', 'Que se enfría. Siéntese quien venga.'],
    told: 'Mi mujer servía la sopa antes de que yo llegara. Así se enfriaba y me podía reñir. Era su manera de decir que me esperaba.',
    memory: { options: ['Servías tarde para castigarlo', 'No sabías cocinar', 'Servías pronto para poder reñirlo'], own: 2, rest: ['«Cuarenta años fría. Y se la comía.»', 'Carlota Duarte apaga el fuego y recoge el plato.'] },
  },
];

export const RADIO_VOICES: readonly RadioVoice[] = [...LIVING_VOICES, ...DEAD_VOICES];
export const RADIO_VOICE_MAP: Readonly<Record<VoiceId, RadioVoice>> = Object.fromEntries(RADIO_VOICES.map((v) => [v.id, v])) as Record<VoiceId, RadioVoice>;

export const isVoiceId = (raw: unknown): raw is VoiceId => typeof raw === 'string' && Object.prototype.hasOwnProperty.call(RADIO_VOICE_MAP, raw);
export const isLivingVoice = (v: RadioVoice): v is LivingVoice => v.kind === 'living';

/** Words that belong to no voice in particular. */
export const RADIO_TEXTS = {
  unnamed: 'SIN NOMBRE',
  /** Somebody who already said everything there was to say. */
  breathing: '(Ya no habla. Respira.)',
  /** Act 3: the answer comes before the question. */
  knocksFirst: '(Dos golpes. Tú todavía no habías llamado.)',
  openCarrier: '(Nadie. Un aparato encendido que no aprieta nadie.)',
  silenced: 'La radio se calla. Quien hablaba, no se sabe.',
  trap: 'La voz se corta a media palabra. En el suelo, algo se mueve.',
  deadRadio: 'Un cuerpo con una radio en el pecho. La luz sigue encendida.',
  wrong: ['«No. Eso era de otro.»', 'La radio se apaga sola. Lo que respiraba dentro, no.'],
  neverMet: 'nadie te ha hablado de esta persona',
  noCure: 'no queda ninguna cura',
  stay: 'Quedarte a su lado',
} as const;

/** The listening table of Amarra, with nobody new to hear. */
export const LISTENING_TABLE_TEXTS = {
  title: 'Mesa de escucha',
  empty: ['Tres pares de auriculares y una silla vacía. Se oye mar, o algo que suena igual.', 'Alguien ha dejado escrito: «Mantengan la radio en alto y giren despacio».'],
  hears: (who: string, act: string) => `${who} se aprieta el casco. «Hay alguien en ${act}. Y coge aire.»`,
  hearsOnlyDead: (who: string, act: string) => `${who} se quita el casco. «En ${act} llaman. No me gusta cómo no respira.»`,
  quiet: (who: string) => `${who} deja el casco en la mesa. «Hoy no hay nadie. Me lo creo dos veces y luego vuelvo a escuchar.»`,
  acts: ['el Bastión', 'el Crisol', 'la Ciudadela', 'las Cenizas', 'el Trono'],
} as const;
