# Radio y frases sueltas

> **English note.** New lines only; none repeats `radioCommsCatalog.ts`. Combat lines are at most twelve words. **Al.** is breath: R breathes, S none, C copied; `R largo` is the long, double Sahri breath of someone alive (two slow breaths before speaking). Conditions are story facts: `+fact` requires, `-fact` forbids. Triggers marked * do not exist yet. Ids are proposals and ready to paste. Nothing here assumes the player's gender.

## Kael

| Id | Disparador | Hechos | Al. | Línea |
|---|---|---|---|---|
| `kael_a1_entry_montes` | act_entry 1 | +act1.montes.relieved | R | El muro está callado. Mantenga usted ese silencio. |
| `kael_a1_entry_montes_fin` | act_entry 1 | +act1.montes.finished | R | Alguien sigue diciendo «que no pase nadie». Ya no sé quién. |
| `kael_a1_lia_known` | plate_found* | -act1.lia.rested | R | Estévez. La puerta era suya. El informe dice más, y dice mal. |
| `kael_low_hp` | low_hp* | | R | Retroceda diez pasos. Cuéntelos. |
| `kael_room_clear` | room_clear* | | R | Sala limpia. Hora: la que sea. Siga. |
| `kael_elite` | elite_seen* | | R | Ese ha repetido el ejercicio más veces que los otros. |
| `kael_joke` | room_clear* | +act1.gate.batteries | R | Teo me contó uno. ¿Por qué pedía dos vasos? |
| `kael_a2_entry` | act_entry 2 | | R | Bajo el muro hay turnos trabajando. No constan en ninguna plantilla. |
| `kael_a2_table` | act_cleared 2 | +act2.yield.found | R | He visto la tabla. Hay una columna de mi letra. Ya hablaremos. |
| `kael_a3_entry` | act_entry 3 | | R | Si me oye decir algo que aún no he dicho, espere a que lo diga. |
| `kael_a3_rehearsed` | rehearsal_heard* | | R | Ese canal lo abrí hace un segundo. Lo que oyó antes no era yo. |
| `kael_a4_post` | act_entry 4 | | R | Tercer poste. Hasta aquí llegué la última vez. |
| `kael_a4_living` | living_seen* | | R | Esos respiran. Baje el arma si puede permitírselo. |
| `kael_a4_after_confess` | hub_return_death | +act4.kael.confessed | R | Lo dije en voz alta y no se cayó nada. Curioso. |
| `kael_a4_enlisted` | act_cleared 4 | +act4.watch.enlisted | R | Forman bien. Siempre formaron bien. No me pida que los mire. |
| `kael_a4_deceived` | act_cleared 4 | +act4.watch.deceived | R | Les dijimos que venía el relevo. Conozco esa frase por los dos lados. |
| `kael_a5_entry` | act_entry 5 | +act4.kael.unheard +act1.brun.saved | R | Hablo por la radio de Brun. La mía está colgada donde debe. |
| `kael_a5_boss` | boss_entry 5 | | R | Era sargento. Trátelo como a tal hasta el final. |

## Mara

| Id | Disparador | Hechos | Al. | Línea |
|---|---|---|---|---|
| `mara_sleep` | hub_idle* | | R | Ocho horas. Es una receta, no una sugerencia. |
| `mara_low_hp` | low_hp* | | R | Eso es mucha sangre para una sala tan pequeña. |
| `mara_a1_bed` | hub_enter* | +act1.boss.defeated | R | Seis camas. Hay seis camas. Cuéntalas conmigo. |
| `mara_brun_lure` | hub_return_death | +act1.brun.lure | R | Brun murió esta mañana. Lo que te contestó tenía buena memoria. |
| `mara_gate_preserved` | hub_return_death | +act1.gate.preserved | R | Veintitrés. No te lo digo para que cargues con ello. Lo digo para que conste. |
| `mara_notebook` | hub_return_death 2 | | R | Hoy has movido primero la mano izquierda. Lo apunto y ya está. |
| `mara_coffee` | hub_enter* 2 | | R | Sin azúcar. ¿Desde cuándo? |
| `mara_a2_doused` | act_cleared 2 | +act2.forge.doused | R | Opero con velas. Se ve peor y duermo mejor. |
| `mara_a2_burning` | act_cleared 2 | +act2.forge.burning | R | Hay luz en el quirófano. No le pongas nombre. Yo ya lo intenté. |
| `mara_a3_who` | hub_return_death 3 | +act3.echo.revealed | R | Antes de abrir los ojos: ¿quién ha vuelto? |
| `mara_a3_confess` | hub_enter* 3 | +act3.echo.revealed | R | Se llamaba Julio Ferrán. Duró nueve minutos. Lo sabía cuando lo hice contigo. |
| `mara_a4_names` | name_rested | +act4.watch.relieved | R | Léemelos despacio. Los he visto llegar vacíos a todos. |
| `mara_a5_consent` | act_entry 5 | | R | Si caes ahí dentro, ¿quieres que lo intente otra vez? Dos golpes es sí. |
| `mara_a5_no` | knock_silence* 5 | | R | Entendido. Me lo has dicho a tiempo. Gracias. |

## Orin y Nera

| Id | Quién | Disparador | Hechos | Al. | Línea |
|---|---|---|---|---|---|
| `orin_soup` | Orin | room_clear* | | R | Marco esta sala: techo bajo, sopa excelente. Lo de la sopa fue hace años. |
| `orin_door_pencil` | Orin | room_enter* | | R | Ahí habría una puerta. La dejo en lápiz. |
| `orin_three` | Orin | hub_enter* | -act3.nera.rested | R | Son las tres. No hagas ruido. A veces llama a esta hora. |
| `orin_a1_bell` | Orin | act_cleared 1 | | R | En Amarra ha sonado la campana. No tenemos quien la toque. |
| `orin_a2_gallery` | Orin | room_enter* 2 | | R | Galería Nueve. En el plano hay diecinueve cruces pegadas unas a otras. |
| `orin_a2_report` | Orin | plate_found* 2 | | R | Es su letra. Segundo informe. Página nueve otra vez, qué mujer. |
| `orin_a3_entry` | Orin | act_entry 3 | -act3.nera.rested | R | La última medida la tomó ella. Yo se la pedí. Sala once. |
| `orin_a3_delivered` | Orin | hub_enter* | +act3.nera.delivered | R | Dice que hay sitio. Que hay una silla para mí. Suena bien, ¿no? |
| `orin_a3_rested` | Orin | hub_enter* | +act3.nera.rested | R | Dormí siete horas. Me desperté a las tres por costumbre y no pasó nada. |
| `orin_a3_severed` | Orin | act_entry 4 | +act3.nera.severed | R | Rumbo dos uno cero. Distancia, cuatro mil. Nada más que añadir. |
| `orin_a5_thanks` | Orin | act_entry 5 | +act3.nera.severed | R | Rumbo... Hiciste bien. Me ha costado un acto entero decirlo en voz alta. |
| `orin_a5_two_flasks` | Orin | act_entry 5 | +act3.nera.delivered | R | Llevo dos cantimploras. No me digas nada. |
| `nera_measure` | Nera | room_enter* 3 | | S | ¿Otra vez? ¿Cuántas veces mide una puerta mi hermano? |
| `nera_throne` | Nera | echo_signal 3 | | S | Allí nadie se cae. Me lo prometieron. |
| `nera_slip` | Nera | echo_signal 3 | +act2.echo.fed | C | ¿Orin sigue sin comer? Dile que... ¿quién es Orin? |

## Ilsa

| Id | Disparador | Hechos | Al. | Línea |
|---|---|---|---|---|
| `ilsa_block` | ally_ability* | | R | Detrás. Ahora. |
| `ilsa_hit` | ally_hurt* | | R | El escudo bien. Yo, regular. |
| `ilsa_low_hp_you` | low_hp* | | R | Agárrate a la correa. Tiro yo. |
| `ilsa_clear` | room_clear* | | R | Turno de las cuatro. Peor era amasar. |
| `ilsa_portavoz` | portavoz_reveal* | | R | Si oyes mi voz y no me ves la cara, dispara. |
| `ilsa_letter_hint` | room_clear* 1 | -act1.ilsa.letter.read | R | La carta está acabada. Le digo a todo el mundo que no. |
| `ilsa_a2_refuse` | act_cleared 2 | +act2.forge.burning | R | Ese martillo no me lo des. Está pidiendo agua. |
| `ilsa_a2_reply` | hub_enter* 2 | +act1.ilsa.letter.read | R | Ha contestado. Una miga pegada con cera. Quemada. |
| `ilsa_a3_mirror` | room_enter* 3 | | R | Esa niña del espejo saluda. Mila no saluda: estaría leyendo. |
| `ilsa_a4_ration` | room_clear* 4 | | R | Les he dejado mi pan delante. Ya sé que no comen. |
| `ilsa_a5_door` | act_entry 5 | | R | Es una puerta. Sé de puertas. |
| `ilsa_echo_page` | fallen_echo_near* | -act1.ilsa.letter.read | S | Te falta media página. Siempre te falta media página. |
| `ilsa_echo_read` | fallen_echo_near* | +act1.ilsa.letter.read | S | ¿Llegaste a lo de la silla? |

## Teo y Rian

| Id | Quién | Disparador | Hechos | Al. | Línea |
|---|---|---|---|---|---|
| `teo_charge` | Teo | ally_ability* | | R | ¡Mecha! ¡Corta! ¡Bueno, normal! |
| `teo_hit` | Teo | ally_hurt* | | R | Eso era importante. Creo que lo usaba. |
| `teo_clear` | Teo | room_clear* | | R | ¿Todos con las manos? Cuento cuatro. Bien, dos cada uno. |
| `teo_pet` | Teo | room_enter* | | R | ¿Seguro que el mastín no lleva a nadie dentro? ¿Lo has preguntado? |
| `teo_joke_2` | Teo | room_clear* 1 | | R | «¿Qué puerta?», dice. Esperen, eso va después. |
| `teo_joke_3` | Teo | room_clear* 2 | -act2.joke.found | R | Entra un salinero en... no. Los salineros llaman antes. |
| `teo_a2_hears` | Teo | act_entry 2 | -act2.rian.rested | R | Tres golpes en la tubería. Rian daba tres. Por pesado. |
| `teo_a2_after` | Teo | hub_enter* | +act2.rian.rested | R | Se rio. Una sola vez, pero en su sitio. |
| `teo_a3_mirror` | Teo | room_enter* 3 | | R | Me he visto con las dos cejas. Eso sí que es mentira. |
| `teo_a4_mine` | Teo | room_enter* 4 | | R | Minas del Pacto, minas de la Marea, y esta es mía. Qué recuerdos. |
| `teo_a5_ask` | Teo | act_entry 5 | | R | ¿Lo cuentas tú? Mal, por favor. |
| `teo_echo_teach` | Eco de Teo | fallen_echo_near* | | S | Mira, se corta por aquí. No, dame la mano, te enseño. |
| `teo_echo_wait` | Eco de Teo | fallen_echo_near* | | S | Vengan. Está seco. ¿Por qué se quedan ahí? |
| `rian_coro` | Coro | boss_entry 2* | | S | Cinturón y adelante. Nadie se suelta. |

## Nadir y Anhel

| Id | Quién | Disparador | Hechos | Al. | Línea |
|---|---|---|---|---|---|
| `nadir_mark` | Nadir | ally_ability* | | R | Ese. El de la prisa. |
| `nadir_kill` | Nadir | ally_kill* | | R | Ocho de ocho. Mala señal. |
| `nadir_miss` | Nadir | ally_miss* | | R | La novena. Ya está. Qué alivio. |
| `nadir_nape` | Nadir | room_enter* | | R | Te cubro. Desde el suelo, que quede claro. |
| `nadir_join_rested` | Nadir | squad_join 2 | +act1.lia.rested | R | Dicen que la encontraste. ¿Qué se le dice a alguien así? |
| `nadir_join_finished` | Nadir | squad_join 2 | +act1.lia.finished | R | La de la puerta. Ya. Vamos. |
| `nadir_a4_tower` | Nadir | room_enter* 4 | | R | Es una torre. Dime otra cosa. La que sea. |
| `nadir_a4_stays` | Nadir | ally_order* 4 | | R | Subo. Si bajo, que sea porque me relevan. |
| `nadir_echo_first` | Eco de Nadir | fallen_echo_spawn | | S | Primero al aire. Así sabes que estoy. |
| `anhel_join` | Anhel | squad_join 3 | | R | Buenas noches. O días. Soy optimista con las dos cosas. |
| `anhel_light` | Anhel | ally_ability* | | R | Un poco de luz. Que se vean la cara. |
| `anhel_heal` | Anhel | low_hp* | | R | Todavía no te toca en la lista. |
| `anhel_212` | Anhel | hub_idle* 3 | | R | Doscientos once, Irune Sáez. Doscientos doce... Doscientos trece, Oto Lamas. |
| `anhel_a4_lantern` | Anhel | act_cleared 4 | +act4.watch.relieved | R | No lo enciendo. Podemos recordar sin verlos. |
| `anhel_echo_list` | Eco de Anhel | fallen_echo_near* | | S | Uno, Sivane. Dos, Efrén. Tres, tu nombre. Perdón, me adelanto. |

## El primer eco

| Id | Disparador | Hechos | Al. | Línea |
|---|---|---|---|---|
| `eco_a1_orin` | echo_signal 1 | | S | Aquí Orin. He borrado una sala del mapa. Puedes pasar. |
| `eco_a1_mara` | echo_signal 1 | | S | Soy Mara. Ya estás bien. Deja de curarte. |
| `eco_a1_ilsa` | echo_signal 1 | | S | No abras. Abre. Perdona, esa no fui yo. |
| `eco_a2_class` | echo_signal 2 | | S | Sujetas el arma como yo. Exactamente como yo. |
| `eco_a2_left` | echo_signal 2 | | S | ¿Por qué lo haces siempre por la izquierda? |
| `eco_a2_oath` | oath_taken 2 | | S | Juraste algo parecido en el puente. Luego te caíste. |
| `eco_a2_knocks` | knock_reply 2 | +echo.answered | S | Dos golpes. Sigo aquí. Lo aprendí de ti. |
| `eco_a3_soup` | room_enter* 3 | +act3.echo.revealed | C | La sopa del Dique sabía a lata. ¿O eso era de la carta de ella? |
| `eco_a3_hand` | low_hp* 3 | +act3.echo.revealed | C | Así fue también la primera vez. Aprieta ahí. |
| `eco_a3_quiet` | knock_silence* 3 | +act3.echo.revealed | C | No contestes. Se me da bien esperar. |
| `eco_a4_valve` | room_enter* 4 | | C | La refinería canta en la segunda válvula. No entres por ahí. |
| `eco_a4_leal` | boss_entry 4* | | C | El Mariscal no va a disparar primero. Tiene la mano mala. |
| `eco_a4_kael` | echo_signal 4 | | C | Esa no es la voz de Kael. Respira igual que yo. |
| `eco_a4_believed` | room_clear* 4 | +act4.echo.believed | C | Me hiciste caso. No sé qué se dice ahora. |
| `eco_a5_seat` | act_entry 5 | | C | En esa mesa hay un sitio para cada uno. Yo he contado uno para los dos. |
| `eco_a5_morning` | boss_defeated 5 | | C | ¿A qué huele la mañana? No me acuerdo. Me acuerdo de que me gustaba. |

## Hub: Korvus, Vex, Seren, Brun, Mila

| Id | Quién | Disparador | Hechos | Al. | Línea |
|---|---|---|---|---|---|
| `korvus_handle` | Korvus | hub_talk* | | R | Eso no es una espada. Es una queja con mango. |
| `korvus_a1_evade` | Korvus | hub_talk* 1 | | R | ¿De qué está hecho? De trabajo. Siguiente. |
| `korvus_burning` | Korvus | hub_talk* | +act2.forge.burning | R | Hoy he templado a uno que silbaba. Una raya más. |
| `korvus_doused` | Korvus | hub_talk* | +act2.forge.doused | R | Tarda el triple y sale feo. Es lo mejor que he hecho. |
| `korvus_rekindled` | Korvus | hub_talk* | +act2.forge.rekindled | R | Setenta aprendices y ninguno sabe nada. Yo tampoco. Da gusto. |
| `vex_contract` | Vex | hub_talk* | | R | Cláusula cuarta: si mueres, no cobras. Es la que más discuten. |
| `vex_batteries` | Vex | hub_talk* 1 | +act1.gate.batteries | R | Orilla Uno pregunta por tu número de unidad. Les he dado el de la lavandería. |
| `vex_list` | Vex | hub_talk* 3 | -act3.seren.told | R | Copié una lista con muy buena letra. Decide tú quién debe saberlo. |
| `vex_a4` | Vex | act_cleared 4 | | R | Las cinco han mandado gente. Lo archivo como milagro contable. |
| `seren_grammar` | Seren | hub_talk* | | R | La amenaza está bien. La concordancia, no. |
| `seren_ashun` | Seren | hub_talk* 2 | | R | Mi maestra pregunta una cosa al final de la cinta. Prometo entenderla. |
| `seren_told` | Seren | hub_talk* | +act3.seren.told | R | Eran nombres para enterrar. Hicieron un mapa. Hoy no abro el archivo. |
| `seren_a5` | Seren | act_entry 5 | +act3.seren.told | R | Vex viene conmigo. No nos hablamos. Venimos. |
| `brun_inventory` | Brun | hub_talk* | +act1.brun.saved | R | Faltan dos mantas y una pierna. La pierna es mía. |
| `brun_sign` | Brun | name_rested | +act1.brun.saved | R | Firma aquí. Si no firmas, el descanso no consta. |
| `brun_a5_list` | Brun | act_entry 5 | +act1.brun.saved | R | Lista completa. Tres copias. Una por si llora alguien encima. |
| `mila_ask` | Mila | hub_talk* 1 | +act1.gate.sacrificed | R | ¿Trabajaste con una escudera? Alta no. Con mala leche. |
| `mila_letter` | Mila | hub_talk* 2 | +act1.ilsa.letter.read | R | Dice que el pan se me quema. Que venga y lo haga ella. |
| `mila_radio` | Mila | boss_entry 5 | +act1.ilsa.letter.read | R | ¡Mamá, se está quemando! ¡Date prisa! |

## Antagonistas y vivos

| Id | Quién | Disparador | Al. | Línea |
|---|---|---|---|---|
| `veyra_warn` | Veyra | living_seen* 2 | R largo | Avisé dos veces. Tu radio es muy mala. |
| `veyra_wounded` | Veyra | living_spared* 2 | R largo | Dejaste vivir a tres. Lo tengo contado, igual que lo otro. |
| `veyra_duel` | Veyra | boss_entry 5* | R largo | No quiero ganar esto. Haz que no haga falta. |
| `ishune_free` | Ishune | rescue* 5 | R largo | Me pidieron que abriera. Les pedí té. |
| `orrem_call` | Orrem Dal | act_entry 5 | R largo | Dices «muertos». Yo digo Isaule, Timer, Oshan. Dime tú los tuyos. |
| `tesh_warn` | Tesh | living_seen* 4 | R largo | Una hora. Siempre aviso con una hora. Esta vez, óyeme. |
| `sarmiento_unit` | Sarmiento | act_cleared 1 | R | Gran trabajo. ¿Me recuerda su número de unidad? Llámeme Hugo. |
| `sarmiento_throne` | Sarmiento | act_entry 5 | R | No la rompa, por favor. Hay cuatrocientas incubadoras al otro lado del cable. |
| `pons_vote` | Pons | act_cleared 2 | R | Yo estaba en la sala. Siete a cuatro. Pregúnteme quién era la cuarta. |
| `leal_toll` | Goran Leal | boss_entry 4* | R | Peaje. Si no llevas nada, dime un nombre y pasas. |
| `voss_cold` | Voss | act_entry 5 | C | ¿Tienes frío? Hay una manta en la silla. Es la tuya. |
| `voss_marga` | Voss | boss_phase* 5 | C | Marga dice que te quedes. ¿Verdad, Marga? ...Dice que sí. |

## Reglas de uso

1. En combate solo suenan los disparadores de combate, y nunca dos líneas en menos de veinte segundos.
2. Un aliado gastado deja de tener líneas en el mismo instante. No hay despedida grabada para después.
3. Si una línea contradice un hecho, no suena. Es preferible el silencio.
4. Los ecos no comentan el combate. Hablan de otra cosa mientras te atacan.
5. La misma línea no se repite en dos incursiones seguidas, salvo que sea un eco: en su caso, repetirla igual es la pista.
