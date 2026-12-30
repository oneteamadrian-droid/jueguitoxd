/**
 * The listening table of Amarra (`docs/design/ENTREGA_RADIO.md`): whoever was brought back from the air works there. One
 * thing per visit: what they remember of one of the dead, or how they are and who is heard in the act that is chosen.
 */
import { updateNarrativeMemory } from '../core/save/worldSaveStore';
import { DEAD_VOICES, LISTENING_TABLE_TEXTS as TEXTS, LIVING_VOICES, type LivingVoice } from '../data/radioVoices';
import { getVoiceLedger, whoCalls } from './radioVoices';

/** Everybody who was brought back, in the order of the acts. */
export const getListeners = (): readonly LivingVoice[] => {
  const { people } = getVoiceLedger();
  return LIVING_VOICES.filter((v) => people[v.id]?.fate === 'saved');
};

const firstName = (v: LivingVoice): string => v.name.split(' ')[0];

function hearsWho(who: string, act: 1 | 2 | 3 | 4 | 5): string {
  const { living, dead } = whoCalls(act);
  const place = TEXTS.acts[act - 1];
  if (living) return TEXTS.hears(who, place);
  return dead ? TEXTS.hearsOnlyDead(who, place) : TEXTS.quiet(who);
}

/** Sits down with them. Writes down that somebody was told, so there is something to say at the radio of the dead. */
export function visitListeningTable(act: 1 | 2 | 3 | 4 | 5): { readonly title: string; readonly lines: readonly string[] } {
  const listeners = getListeners();
  if (listeners.length === 0) return { title: TEXTS.title, lines: TEXTS.empty };
  const ledger = getVoiceLedger();
  const untold = DEAD_VOICES.find((d) => !ledger.told.includes(d.id) && listeners.some((v) => v.id === d.toldBy));
  const visits = ledger.visits + 1;
  if (untold) {
    updateNarrativeMemory({ voices: { ...ledger, visits, told: [...ledger.told, untold.id] } });
    return { title: listeners.find((v) => v.id === untold.toldBy)!.name, lines: [untold.told] };
  }
  updateNarrativeMemory({ voices: { ...ledger, visits } });
  const who = listeners[ledger.visits % listeners.length];
  // What was told once can be heard again when it is their turn.
  const about = DEAD_VOICES.find((d) => d.toldBy === who.id && ledger.people[d.id]?.fate !== 'rested');
  const says = [...who.home, ...(about ? [about.told] : [])];
  return { title: who.name, lines: [says[Math.floor(ledger.visits / listeners.length) % says.length], hearsWho(firstName(who), act)] };
}
