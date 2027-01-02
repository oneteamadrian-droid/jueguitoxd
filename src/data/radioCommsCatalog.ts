/**
 * Reactive radio cast and Spanish transmissions. Kael and Orin reuse their `HUB_NPCS` identity;
 * Mara (field medic) and Echo (corrupted, unreliable signal) only exist on the radio.
 */
import type { BossArchetypeId, StoryFactId } from '../core/types';
import { HUB_NPCS } from './hubNpcs';
import { ECHO_NAME_LIST, type EchoNameId } from './echoNames';
import { SQUAD_ALLY_MAP, type FallenAllyId } from './squadAllies';

export const RADIO_SPEAKER_IDS = ['kael', 'orin', 'mara', 'echo', 'ilsa', 'teo', 'brun', 'reyes'] as const;
export type RadioSpeakerId = (typeof RADIO_SPEAKER_IDS)[number];

export type RadioTrigger =
  | 'act_entry'
  | 'rift_pressure'
  | 'echo_signal'
  | 'boss_entry'
  | 'boss_defeated'
  | 'act_cleared'
  | 'hub_return_death'
  | 'oath_taken'
  | 'squad_join'
  | 'squad_preserve'
  | 'squad_sacrifice'
  | 'squad_sacrifice_after'
  | 'squad_wounded'
  | 'squad_retired'
  | 'squad_return'
  | 'fallen_echo_spawn'
  | 'fallen_echo_kill'
  | 'knock_reply'
  | 'name_rested'
  | 'name_finished'
  | 'act1_battery_seen'
  | 'act1_batteries_chosen'
  | 'act1_brun_call'
  | 'act1_brun_call_lure'
  | 'act1_truce_rise'
  | 'act1_truce_together'
  | 'act1_reyes_lesson'
  | 'act1_reyes_warning'
  | 'act1_reyes_intro'
  | 'act1_reyes_down'
  | 'act1_reyes_knocks'
  | 'act1_lamps_out'
  | 'act1_stalk_entry'
  | 'act1_duel_entry'
  | 'act1_duel_pair_entry'
  | 'act1_story_teo_note'
  | 'act1_story_barred_radio'
  | 'act1_story_barred_door'
  | 'act1_story_shared_water'
  | 'rift_room_entry';

export interface RadioSpeakerDef {
  readonly id: RadioSpeakerId;
  readonly name: string;
  readonly callsign: string;
  readonly accentColor: string;
}

export interface RadioCommDef {
  readonly id: string;
  readonly speaker: RadioSpeakerId;
  readonly trigger: RadioTrigger;
  /** Secondary trigger that can also select this line (e.g. `act_cleared` alongside `hub_return_death`). */
  readonly alsoTrigger?: RadioTrigger;
  /** Highest eligible priority wins. */
  readonly priority: number;
  /** Heard at most once per save (`NarrativeMemory.seenCommsIds`). */
  readonly once?: boolean;
  /** Says something the squad has to know every time it happens, so it skips the one-play-per-run rule. */
  readonly repeats?: boolean;
  readonly act?: number;
  /** Last act where the line may play. The Echo only lies in acts 1 and 2 (docs/lore/CANON.md). */
  readonly maxAct?: number;
  readonly minPressure?: number;
  readonly maxPressure?: number;
  /** Only after dying while a boss was alive. */
  readonly requiresBossDeath?: boolean;
  /** Matches only whoever of yours is named here. */
  readonly ally?: FallenAllyId;
  /** Only while this boss is the one on the field (Act minibosses also fire `boss_entry`). */
  readonly boss?: BossArchetypeId;
  /** Matches only when answering this speaker with two knocks (`knock_reply`). */
  readonly replyTo?: RadioSpeakerId;
  /** Matches only the echo that was just recognized (`name_rested`). */
  readonly echoName?: EchoNameId;
  /** Every one of these story facts must be recorded in the save. */
  readonly requiresFacts?: readonly StoryFactId[];
  /** None of these story facts may be recorded in the save. */
  readonly forbidsFacts?: readonly StoryFactId[];
  /** Shown and voiced as this speaker, but breathing like `speaker` (the Echo never breathes). */
  readonly posesAs?: RadioSpeakerId;
  /** How long it stays on screen. Lines without it last `RADIO_COMM_VISIBLE_MS`. */
  readonly visibleMs?: number;
  readonly text: string;
}

function hubSpeaker(id: RadioSpeakerId, npcId: string, callsign: string): RadioSpeakerDef {
  const npc = HUB_NPCS.find((n) => n.id === npcId);
  if (!npc) throw new Error(`Radio speaker without Hub NPC: ${npcId}`);
  return { id, name: npc.name, callsign, accentColor: npc.accentColor };
}

export const RADIO_SPEAKERS: Readonly<Record<RadioSpeakerId, RadioSpeakerDef>> = {
  kael: hubSpeaker('kael', 'npc_kael', 'CENIZA-1'),
  orin: hubSpeaker('orin', 'npc_orin', 'ATLAS-5'),
  mara: { id: 'mara', name: 'Médica Mara', callsign: 'SUTURA-3', accentColor: '#f9a8d4' },
  echo: { id: 'echo', name: 'Señal Echo', callsign: 'ORIGEN ¿?', accentColor: '#e879f9' },
  ilsa: { id: 'ilsa', name: SQUAD_ALLY_MAP.ilsa.name, callsign: SQUAD_ALLY_MAP.ilsa.role.toUpperCase(), accentColor: SQUAD_ALLY_MAP.ilsa.accentColor },
  teo: { id: 'teo', name: SQUAD_ALLY_MAP.teo.name, callsign: SQUAD_ALLY_MAP.teo.role.toUpperCase(), accentColor: SQUAD_ALLY_MAP.teo.accentColor },
  brun: { id: 'brun', name: 'Cabo Brun', callsign: 'CABO BRUN', accentColor: '#a3e635' },
  reyes: { id: 'reyes', name: 'Sargento Reyes', callsign: 'REYES', accentColor: '#b7c08a' },
};

export const RADIO_COMMS: readonly RadioCommDef[] = [
  // Act entry
  { id: 'kael_act1_entry', speaker: 'kael', trigger: 'act_entry', act: 1, priority: 80, once: true, text: 'Aquí Kael. El Bastión cayó en una noche; avance despacio y cuente sus balas, no sus muertos.' },
  { id: 'orin_act2_entry', speaker: 'orin', trigger: 'act_entry', act: 2, priority: 80, once: true, text: 'Orin al habla. El Crisol arde en mis mapas y todavía escucho órdenes de gente ya enterrada.' },
  { id: 'orin_act3_entry', speaker: 'orin', trigger: 'act_entry', act: 3, priority: 80, once: true, text: 'El Velo repite transmisiones de hace años. Si oyes tu propia voz, no respondas; sigue caminando.' },
  { id: 'kael_act4_entry', speaker: 'kael', trigger: 'act_entry', act: 4, priority: 80, once: true, text: 'Perdí a mi escuadra en esas cenizas. No busque sus placas; busque la salida y vuelva.' },
  { id: 'mara_act5_entry', speaker: 'mara', trigger: 'act_entry', act: 5, priority: 80, once: true, text: 'No me quedan camas ni vendas para el Trono. Por favor, no me traigas otro nombre hoy.' },
  { id: 'kael_entry_repeat', speaker: 'kael', trigger: 'act_entry', priority: 20, text: 'Kael en frecuencia. Ya conoce el camino y el camino le conoce. Muévase antes que la noche.' },
  { id: 'mara_entry_repeat', speaker: 'mara', trigger: 'act_entry', priority: 20, text: 'Tus heridas siguen abiertas y ya cruzas otra vez. Vuelve con pulso; del resto me encargo yo.' },

  // Rift Pressure P1–P4: each line states the rule that tier really adds (`riftPressureRules.ts`)
  { id: 'kael_pressure_1', speaker: 'kael', trigger: 'rift_pressure', minPressure: 1, maxPressure: 1, priority: 60, once: true, text: 'Presión uno en la grieta. Atacarán más a la vez. Cúbrase la espalda; desde aquí no podemos hacerlo.' },
  { id: 'orin_pressure_2', speaker: 'orin', trigger: 'rift_pressure', minPressure: 2, maxPressure: 2, priority: 70, once: true, text: 'Presión dos. Los élites llegan con marcas nuevas, y alguien emite auxilio desde una sala vacía.' },
  { id: 'mara_pressure_3', speaker: 'mara', trigger: 'rift_pressure', minPressure: 3, maxPressure: 3, priority: 80, once: true, text: 'Presión tres. Los cuerpos estallan después de morir. No te arrodilles junto a nadie, aunque te llame.' },
  { id: 'kael_pressure_4', speaker: 'kael', trigger: 'rift_pressure', minPressure: 4, priority: 90, once: true, text: 'Presión cuatro. Sus refuerzos llegan antes que nuestros muertos se enfríen. Si cae, nadie bajará a buscarle.' },

  // First Rift room of a run
  { id: 'kael_rift_room_entry', speaker: 'kael', trigger: 'rift_room_entry', priority: 70, text: 'Aquí la lluvia suena al revés.' },

  // Echo: false distress calls. Nothing it says is true, so none may play after act 2.
  { id: 'echo_false_kael', speaker: 'echo', trigger: 'echo_signal', maxAct: 2, minPressure: 2, priority: 80, once: true, text: 'Aquí... aquí Kael... me dieron, sala siguiente, sin enemigos. Ven sin nadie. Sin nadie. Ven... sin nadie.' },
  { id: 'echo_mara_lies', speaker: 'echo', trigger: 'echo_signal', maxAct: 2, minPressure: 3, priority: 60, text: 'Mara miente... la mesa está vacía... nunca despertaste... baja la guardia y ven a casa...' },
  { id: 'echo_left_behind', speaker: 'echo', trigger: 'echo_signal', maxAct: 2, minPressure: 2, priority: 60, text: 'Soy lo que dejaste atrás... sigo respirando... apaga la radio de Orin... él no quiere que vuelvas...' },

  // Boss entry and boss death
  { id: 'kael_boss_entry', speaker: 'kael', trigger: 'boss_entry', priority: 50, text: 'Contacto mayor confirmado. No hay refuerzos en camino. Aguante el pulso y quiebre su guardia.' },
  { id: 'orin_boss_entry', speaker: 'orin', trigger: 'boss_entry', priority: 50, text: 'Todas las frecuencias se han callado a la vez. Algo enorme está escuchando al otro lado.' },
  { id: 'kael_boss_down_first', speaker: 'kael', trigger: 'boss_defeated', priority: 80, once: true, text: 'Objetivo abatido. Mi escuadra esperó años esa noticia; nadie queda para oírla. Buen trabajo, vanguardia.' },
  { id: 'mara_boss_down', speaker: 'mara', trigger: 'boss_defeated', priority: 40, text: 'El corazón de esa cosa paró. Revisa el tuyo; desde aquí todavía lo oigo demasiado rápido.' },
  { id: 'orin_boss_down', speaker: 'orin', trigger: 'boss_defeated', priority: 40, text: 'Cayó el guardián y los muertos hicieron silencio en la radio. Dura poco; aprovecha y avanza.' },

  // Hub: victory, death and oaths
  { id: 'orin_act5_cleared', speaker: 'orin', trigger: 'act_cleared', act: 5, priority: 90, once: true, text: 'El Trono está vacío y mi mapa, completo. Entonces, ¿quién sigue transmitiendo desde allí con tu nombre?' },
  { id: 'kael_act_cleared', speaker: 'kael', trigger: 'act_cleared', priority: 40, text: 'Sector cerrado. Anoto la hora y que ha vuelto. Descanse; mañana pediré otra vez.' },
  { id: 'mara_first_death', speaker: 'mara', trigger: 'hub_return_death', priority: 90, once: true, text: 'Soy Mara, tu médica. Tu corazón paró en la mesa; lo traje de vuelta, pero algo vino contigo.' },
  { id: 'kael_death_by_boss', speaker: 'kael', trigger: 'hub_return_death', requiresBossDeath: true, priority: 60, text: 'Ese monstruo entierra escuadras enteras. Le derribó, sí, pero ahora sabemos cómo se mueve. Vuelva cuando pueda.' },
  { id: 'mara_death_repeat', speaker: 'mara', trigger: 'hub_return_death', priority: 40, text: 'Otra vez en mi camilla. Puedo coserte la piel, pero no lo que dejas allá abajo.' },
  { id: 'orin_death_repeat', speaker: 'orin', trigger: 'hub_return_death', priority: 40, text: 'Anoté el lugar donde caíste. En mi mapa hay demasiadas cruces y todas tienen tu letra.' },
  { id: 'kael_first_oath', speaker: 'kael', trigger: 'oath_taken', priority: 80, once: true, text: 'Su juramento quedó registrado. Toda promesa aquí se paga con alguien; procure que no sea usted.' },
  { id: 'mara_oath', speaker: 'mara', trigger: 'oath_taken', priority: 40, text: 'Otro juramento, otra cicatriz que no puedo tratar. Prométeme solo una cosa: que volverás respirando.' },
  { id: 'orin_oath', speaker: 'orin', trigger: 'oath_taken', priority: 40, text: 'Firmaste, y la línea muerta repitió tus palabras antes de que terminaras de decirlas. Ten cuidado.' },

  // Act 1 Squad Allies: join, preserve, sacrifice & Mara aftermath
  { id: 'teo_squad_join', speaker: 'teo', trigger: 'squad_join', ally: 'teo', priority: 70, text: 'Entra un zapador en una taberna y... espera, me falta la taberna.' },
  { id: 'ilsa_squad_join', speaker: 'ilsa', trigger: 'squad_join', ally: 'ilsa', priority: 70, text: 'Quédate detrás de mi escudo. Hoy no perdemos a nadie.' },
  { id: 'ilsa_squad_preserve', speaker: 'ilsa', trigger: 'squad_preserve', ally: 'ilsa', priority: 85, text: 'Seguimos vivos. No me hagas arrepentirme de aguantar.' },
  { id: 'teo_squad_preserve', speaker: 'teo', trigger: 'squad_preserve', ally: 'teo', priority: 85, text: '¡Sabía que no nos dejabas atrás! Sigo contigo.' },
  { id: 'ilsa_squad_sacrifice', speaker: 'ilsa', trigger: 'squad_sacrifice', ally: 'ilsa', priority: 95, text: 'No abras. Si abres, entran. ...Cierra ya.' },
  { id: 'teo_squad_sacrifice', speaker: 'teo', trigger: 'squad_sacrifice', ally: 'teo', priority: 95, text: '¿Hola? La puerta se cerró... ¿sigues ahí?' },
  { id: 'mara_squad_sacrifice_after', speaker: 'mara', trigger: 'squad_sacrifice_after', priority: 90, text: 'Cerraste la compuerta con uno de los nuestros fuera.' },

  // Act 1 Squad Allies: on the floor, leaving for this run, and back in the next one with a bandage
  { id: 'ilsa_squad_wounded', speaker: 'ilsa', trigger: 'squad_wounded', ally: 'ilsa', priority: 90, repeats: true, text: 'Estoy en el suelo. Cúbreme.' },
  { id: 'teo_squad_wounded', speaker: 'teo', trigger: 'squad_wounded', ally: 'teo', priority: 90, repeats: true, text: 'Me han dado. No me dejes aquí.' },
  { id: 'ilsa_squad_retired', speaker: 'ilsa', trigger: 'squad_retired', ally: 'ilsa', priority: 90, repeats: true, text: 'No llego. Sigue sin mí.' },
  { id: 'teo_squad_retired', speaker: 'teo', trigger: 'squad_retired', ally: 'teo', priority: 90, repeats: true, text: 'Me aparto antes de estorbar.' },
  { id: 'ilsa_squad_return', speaker: 'ilsa', trigger: 'squad_return', ally: 'ilsa', priority: 90, repeats: true, text: 'Ya cosí la herida. No preguntes.' },
  { id: 'teo_squad_return', speaker: 'teo', trigger: 'squad_return', ally: 'teo', priority: 90, repeats: true, text: 'La venda aprieta. Mejor así.' },

  // Fallen Echo return: corrupted Echo transmissions on spawn and defeat
  { id: 'echo_fallen_ilsa_spawn', speaker: 'echo', trigger: 'fallen_echo_spawn', ally: 'ilsa', priority: 95, text: '...la puerta sigue cerrada... lee mi carta... por favor...' },
  { id: 'echo_fallen_teo_spawn', speaker: 'echo', trigger: 'fallen_echo_spawn', ally: 'teo', priority: 95, text: '...entra un zapador en una taberna... esta vez sí me sé el final...' },
  { id: 'echo_fallen_ilsa_kill', speaker: 'echo', trigger: 'fallen_echo_kill', ally: 'ilsa', priority: 95, text: '...gracias... por fin hace silencio...' },
  { id: 'echo_fallen_teo_kill', speaker: 'echo', trigger: 'fallen_echo_kill', ally: 'teo', priority: 95, text: '...¿ya volvemos a casa?...' },
  { id: 'echo_fallen_nadir_spawn', speaker: 'echo', trigger: 'fallen_echo_spawn', ally: 'nadir', priority: 95, text: '...primero al aire... así sabes que estoy...' },
  { id: 'echo_fallen_anhel_spawn', speaker: 'echo', trigger: 'fallen_echo_spawn', ally: 'anhel', priority: 95, text: '...uno, Sivane... dos, Efrén... tres... perdón, me adelanto...' },
  { id: 'echo_fallen_nadir_kill', speaker: 'echo', trigger: 'fallen_echo_kill', ally: 'nadir', priority: 95, text: '...la novena... ya me tocaba...' },
  { id: 'echo_fallen_anhel_kill', speaker: 'echo', trigger: 'fallen_echo_kill', ally: 'anhel', priority: 95, text: '...doscientos doce... léame usted... cuando tenga un rato...' },

  // Echo Names: Mara says the name and the true memory; Kael answers the first time one is finished instead
  ...ECHO_NAME_LIST.map((n): RadioCommDef => ({
    id: `mara_name_rested_${n.id}`, speaker: 'mara', trigger: 'name_rested', echoName: n.id, priority: 95, text: `${n.name}. ${n.recognition}`,
  })),
  { id: 'kael_name_finished', speaker: 'kael', trigger: 'name_finished', priority: 90, once: true, text: 'Está bien. A veces solo se puede parar.' },

  // Act 1 facts: reactions to what this save already did
  { id: 'kael_act1_gate_sacrificed', speaker: 'kael', trigger: 'act_entry', act: 1, requiresFacts: ['act1.gate.sacrificed'], priority: 50, once: true, text: 'Cerró la compuerta. Conozco esa orden; no se termina de dar nunca. Avance.' },
  { id: 'mara_act1_gate_sacrificed', speaker: 'mara', trigger: 'act_entry', act: 1, requiresFacts: ['act1.gate.sacrificed'], priority: 50, once: true, text: 'Dejé preparada la camilla de al lado. Sé que nadie va a ocuparla. No he podido quitarla.' },
  { id: 'echo_act1_gate_sacrificed', speaker: 'echo', trigger: 'act_entry', act: 1, requiresFacts: ['act1.gate.sacrificed'], priority: 50, once: true, text: '...la puerta se abrió... estoy fuera del muro... vuelve por mí... ven sin nadie...' },
  { id: 'kael_act1_gate_preserved', speaker: 'kael', trigger: 'act_entry', act: 1, requiresFacts: ['act1.gate.preserved'], priority: 50, once: true, text: 'Aguantó la puerta y trajo a uno de los nuestros. No se pida más por hoy.' },
  { id: 'orin_act1_gate_preserved_death', speaker: 'orin', trigger: 'hub_return_death', act: 1, requiresFacts: ['act1.gate.preserved'], priority: 70, once: true, text: 'Quien sacaste de esa puerta me señaló dónde caíste. Dice que no vayas delante.' },
  { id: 'orin_act1_boss_rehearsed', speaker: 'orin', trigger: 'boss_entry', act: 1, boss: 'iron_warden', requiresFacts: ['act1.boss.defeated'], priority: 70, once: true, text: 'Ya derribaste al Centinela. La Grieta lo está ensayando otra vez, y sabe cómo te mueves.' },

  // Two-knock replies: the player answers with two dry mic taps (Ilsa and Teo stay silent)
  { id: 'kael_knock_reply', speaker: 'kael', trigger: 'knock_reply', replyTo: 'kael', priority: 90, once: true, text: 'Dos golpes. Bien. Con eso me basta.' },
  { id: 'mara_knock_reply', speaker: 'mara', trigger: 'knock_reply', replyTo: 'mara', priority: 90, once: true, text: 'Te oigo. Sigues aquí, entonces.' },
  { id: 'orin_knock_reply', speaker: 'orin', trigger: 'knock_reply', replyTo: 'orin', priority: 90, once: true, text: 'Dos golpes, registrado. Es más de lo que esperaba sacarte.' },
  // Order 6 rooms: Brun's call (real, or a Portavoz with his voice and no breath), the batteries and the letter
  { id: 'brun_call', speaker: 'brun', trigger: 'act1_brun_call', act: 1, priority: 90, text: 'Aquí el cabo Brun. Estoy en el almacén, a la izquierda de la salida. No puedo andar.' },
  { id: 'echo_brun_call', speaker: 'echo', posesAs: 'brun', trigger: 'act1_brun_call_lure', act: 1, priority: 90, text: 'Aquí el cabo Brun. Estoy en el almacén, a la izquierda de la salida. No puedo andar.' },
  { id: 'brun_knock_reply', speaker: 'brun', trigger: 'knock_reply', replyTo: 'brun', priority: 90, text: 'Te oigo. Date prisa.' },
  { id: 'echo_brun_knock_reply', speaker: 'echo', posesAs: 'brun', trigger: 'knock_reply', replyTo: 'brun', priority: 90, text: 'Te oigo. Date prisa.' },
  { id: 'mara_brun_saved', speaker: 'mara', trigger: 'hub_return_death', requiresFacts: ['act1.brun.saved'], priority: 75, once: true, text: 'Trajiste a Brun. Dice que respirabas muy fuerte.' },
  { id: 'kael_battery_seen', speaker: 'kael', trigger: 'act1_battery_seen', act: 1, priority: 90, once: true, text: 'Esas baterías disparan a todo lo que se mueve. Córtelas y no distinguirán a nadie... ni a nosotros.' },
  { id: 'kael_batteries_chosen', speaker: 'kael', trigger: 'act1_batteries_chosen', act: 1, priority: 95, text: 'Apagó las baterías. Eso no estaba en ninguna orden. Bien.' },
  { id: 'kael_act1_lamps_out', speaker: 'kael', trigger: 'act1_lamps_out', act: 1, priority: 75, text: 'Han apagado las lámparas. Arrímese al cuadro si las quiere de vuelta.' },
  { id: 'kael_act1_stalk_entry', speaker: 'kael', trigger: 'act1_stalk_entry', act: 1, priority: 75, text: 'A oscuras. Escucha los pasos; si callan, muévete.' },
  { id: 'kael_act1_duel_entry', speaker: 'kael', trigger: 'act1_duel_entry', act: 1, priority: 75, text: 'Un Anudado te espera en el centro. No va a retroceder.' },
  { id: 'kael_act1_duel_pair_entry', speaker: 'kael', trigger: 'act1_duel_pair_entry', act: 1, priority: 75, text: 'Dos en el centro. El escudo aguanta; el Mudo busca tu espalda.' },
  { id: 'ilsa_letter_send', speaker: 'ilsa', trigger: 'squad_preserve', ally: 'ilsa', requiresFacts: ['act1.ilsa.letter.read'], priority: 90, once: true, text: 'La voy a enviar. No me mires así.' },
  { id: 'mara_echo_knock_warning', speaker: 'mara', trigger: 'knock_reply', replyTo: 'echo', requiresFacts: ['echo.answered'], priority: 95, once: true, text: 'Esos dos que volvieron no eran tuyos. No le contestes a lo que no respira.' },

  // The truce of Stage 1-1: whoever is there when the dead man is embraced, and what the camp says of each way out
  { id: 'teo_truce_rise', speaker: 'teo', trigger: 'act1_truce_rise', act: 1, ally: 'teo', priority: 95, visibleMs: 2800, text: 'Está vivo. Está... Ese tenía la cabeza abierta.' },
  { id: 'ilsa_truce_rise', speaker: 'ilsa', trigger: 'act1_truce_rise', act: 1, ally: 'ilsa', priority: 95, visibleMs: 2800, text: 'Respira. No. Eso no es respirar.' },
  { id: 'kael_truce_rise', speaker: 'kael', trigger: 'act1_truce_rise', act: 1, priority: 80, visibleMs: 2800, text: 'Han callado todos los fusiles. Dígame qué está viendo.' },
  { id: 'ilsa_truce_together', speaker: 'ilsa', trigger: 'act1_truce_together', act: 1, ally: 'ilsa', priority: 95, visibleMs: 2800, text: 'Espalda con espalda. Ya los odiaré mañana.' },
  { id: 'teo_truce_together', speaker: 'teo', trigger: 'act1_truce_together', act: 1, ally: 'teo', priority: 95, visibleMs: 2800, text: 'Nos cubren. La Marea nos está cubriendo. ¿Quién se lo cuenta a Kael?' },
  { id: 'kael_truce_together', speaker: 'kael', trigger: 'act1_truce_together', act: 1, priority: 80, visibleMs: 2800, text: 'Cuento más fusiles que soldados nuestros. No voy a preguntar de quién son.' },
  { id: 'kael_truce_teru_shot', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['act1.truce.teru_shot'], priority: 74, once: true, text: 'El parte dice que disparó a uno que ya estaba muerto. No sé dónde archivarlo.' },
  { id: 'mara_truce_watched', speaker: 'mara', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['act1.truce.watched'], priority: 74, once: true, text: 'Me han contado lo del abrazo. No se lo digas a nadie que tenga a quien esperar.' },
  { id: 'kael_truce_broken', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['act1.truce.broken'], priority: 74, once: true, text: 'La trinchera es nuestra. Nadie ha pedido que lo celebremos.' },

  // Sergeant Reyes: what she teaches alive, what is said when she falls, when her body knocks and at the camp
  { id: 'reyes_lesson', speaker: 'reyes', trigger: 'act1_reyes_lesson', act: 1, priority: 90, repeats: true, text: 'Respira. Apunta. Otra vez.' },
  { id: 'reyes_warning', speaker: 'reyes', trigger: 'act1_reyes_warning', act: 1, priority: 90, text: 'Eso se ve venir. Mira el suelo antes que a ellos.' },
  { id: 'reyes_intro', speaker: 'reyes', trigger: 'act1_reyes_intro', act: 1, priority: 90, text: 'Corrijo los partes de todos. El tuyo traía tres faltas y ninguna queja.' },
  { id: 'kael_reyes_down_ilsa', speaker: 'kael', trigger: 'act1_reyes_down', act: 1, ally: 'ilsa', priority: 95, visibleMs: 2000, text: 'No hay médico. Mantengan la línea.' },
  { id: 'kael_reyes_down_teo', speaker: 'kael', trigger: 'act1_reyes_down', act: 1, ally: 'teo', priority: 95, visibleMs: 2000, text: 'No hay médico. Mantengan la línea.' },
  { id: 'kael_reyes_down_alone', speaker: 'kael', trigger: 'act1_reyes_down', act: 1, priority: 80, visibleMs: 2000, text: 'Reyes no contesta. Siga disparando.' },
  { id: 'ilsa_reyes_knocks', speaker: 'ilsa', trigger: 'act1_reyes_knocks', act: 1, ally: 'ilsa', priority: 95, visibleMs: 3200, text: 'No mires. Tres. No mires.' },
  { id: 'teo_reyes_knocks', speaker: 'teo', trigger: 'act1_reyes_knocks', act: 1, ally: 'teo', priority: 95, visibleMs: 3200, text: 'Eso ha sonado aquí. En nuestra trinchera.' },
  { id: 'kael_reyes_knocks', speaker: 'kael', trigger: 'act1_reyes_knocks', act: 1, priority: 80, visibleMs: 3200, text: 'Oigo dos golpes en su trinchera. Dígame que es usted.' },
  { id: 'kael_reyes_fallen', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['act1.reyes.fallen'], priority: 78, once: true, text: 'El parte de Reyes lo he escrito yo. Tiene faltas. Ella las habría visto.' },
  { id: 'kael_reyes_corrected', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['act1.reyes.report.corrected'], priority: 77, once: true, text: 'Alguien ha corregido mi parte de Reyes. Cuatro tildes. Queda archivado así.' },

  // Act 1 story rooms and Marea conduct: Kael reacts back at the camp on death or victory
  { id: 'kael_story_shared_water', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['story.act1.shared_water'], priority: 66, once: true, text: 'Han visto a un sahri herido con la cantimplora llena. No pregunto quién.' },
  { id: 'kael_story_shot_wounded', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['story.act1.shot_wounded_sahri'], priority: 67, once: true, text: 'Había un herido en el camino. Ya no lo está. No lo he archivado.' },
  { id: 'kael_story_closed_eyes', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['story.act1.closed_eyes'], priority: 62, once: true, text: 'Alguien le cerró los ojos al del puesto. He apuntado su nombre.' },
  { id: 'kael_story_teo_joke', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['story.act1.teo_joke_heard'], priority: 60, once: true, text: 'Teo dice que alguien escucha detrás de las puertas. No quiero detalles.' },
  { id: 'kael_story_teo_note', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['story.act1.teo_note_kept'], priority: 61, once: true, text: 'Esa nota de Teo guárdela usted. Aquí no hay cajón para eso.' },
  { id: 'kael_surrender_shot', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['marea.surrender.shot'], priority: 69, once: true, text: 'El parte habla de un rendido muerto. Lo firmo yo, porque alguien debe.' },
  { id: 'kael_lamps_relit', speaker: 'kael', trigger: 'hub_return_death', alsoTrigger: 'act_cleared', requiresFacts: ['marea.lamps.relit'], priority: 59, once: true, text: 'Las lámparas del corredor vuelven a estar encendidas. Alguien se tomó la molestia.' },

  // Act 1 story rooms: missing-Teo note fallback, barred post Echo recording, and wounded sahri water sharing
  { id: 'ilsa_story_teo_note', speaker: 'ilsa', trigger: 'act1_story_teo_note', act: 1, priority: 95, repeats: true, text: 'Es letra de Teo. Guárdala antes de que se moje.' },
  { id: 'echo_story_barred_radio', speaker: 'echo', trigger: 'act1_story_barred_radio', act: 1, priority: 95, repeats: true, text: 'Cierren por dentro. El relevo ya llegó.' },
  { id: 'kael_story_barred_door', speaker: 'kael', trigger: 'act1_story_barred_door', act: 1, priority: 95, repeats: true, text: 'En el parte no consta ningún relevo para ese puesto. Ninguno.' },
  { id: 'ilsa_story_shared_water', speaker: 'ilsa', trigger: 'act1_story_shared_water', act: 1, ally: 'ilsa', priority: 95, repeats: true, text: 'No te voy a preguntar por qué.' },
  { id: 'teo_story_shared_water', speaker: 'teo', trigger: 'act1_story_shared_water', act: 1, ally: 'teo', priority: 95, repeats: true, text: 'Ojalá se acuerde de tu cara.' },
];

export const RADIO_COMMS_MAP: Readonly<Record<string, RadioCommDef>> = Object.fromEntries(
  RADIO_COMMS.map((c) => [c.id, c]),
);
