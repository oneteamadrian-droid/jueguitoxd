/**
 * Act 5 ("El Trono del Fin") Story State Machine & Pure Resolvers (`act5StorySystem.ts`):
 * La antesala survivors, Three Armies, Ishune rescue (`act5.ishune.freed`) or missed rescue,
 * Orrem Dal opening the Voz de Paso (nine million answer at once -> begs to close it),
 * Marga Soler ("La Pretoriana") guarding the doorway, live-Voss tape discovery (`act5.tape.found`),
 * `buildLaMesaChairRoster(memory)` constructing dynamic occupied chairs for every loss/fact
 * OR the nobody-lost living-friends variant, and El primer eco pide su turno (preparing PR 11).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { hasStoryFact, recordStoryFact, type StoryFactId } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import {
  ACT5_ANTESALA_ARRIVAL_LINES, ACT5_THREE_ARMIES_BEAT, DEFAULT_LIVING_SQUAD_KEYS,
  FIRST_ECHO_TURN_SCENE, ISHUNE_RESCUE_SCENE, LA_MESA_LIVING_FRIEND_SEEDS,
  LA_MESA_CAL_CHAIRS, LA_MESA_LOSS_CHAIR_CATALOG, LA_MESA_NOBODY_LOST_LINE, LA_MESA_NOBODY_LOST_NOTE,
  LA_MESA_OPENING_LINES, LIVE_VOSS_TAPE_SCENE, MARGA_SOLER_DOORWAY_SCENE,
  ORREM_DAL_VOZ_DE_PASO_SCENE,
  type Act5DialogueLine, type Act5StoryRuntimeState, type LaMesaChairEntry, type LaMesaChairRoster,
} from '../data/act5Scenes';
import { INTERLUDE_ECHOES } from '../data/interludeScenes';

export * from '../data/act5Scenes';

export type LaMesaMemoryView = Pick<NarrativeMemory, 'facts' | 'fallenAllies' | 'savedAllies' | 'act1GateSacrificedAllyId'>;

export interface Act5BeatResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'already_resolved' | 'ishune_freed_prevented_opening' | 'chair_not_found';
  readonly factId?: StoryFactId;
  readonly lines: readonly Act5DialogueLine[];
}

export interface IshuneRescueResult extends Act5BeatResult {
  readonly outcome?: 'freed' | 'missed';
  readonly preventsVozDePasoOpening: boolean;
}

export interface OrremDalVozDePasoResult extends Act5BeatResult {
  readonly nineMillionAnswered: boolean;
  readonly beggedToClose: boolean;
}

export interface LaMesaRoomResult extends Act5BeatResult {
  readonly roster: LaMesaChairRoster;
}

export interface FirstEchoTurnResult extends Act5BeatResult {
  readonly verdict: 'believed' | 'ignored' | 'neutral';
  readonly endingsChoiceReady: boolean;
}

export function createAct5StoryRuntimeState(): Act5StoryRuntimeState {
  return {
    antesalaArrivals: [], ishuneOutcome: null, orremDalOpenedVozDePaso: false, orremDalBeggedToClose: false,
    margaDoorwayHeard: false, vossTapeFound: false, laMesaEntered: false, laMesaIsNobodyLostVariant: false,
    laMesaHeardChairIds: [], firstEchoTurnStarted: false, firstEchoTurnVerdict: null,
    endingsChoiceReady: false, emittedLines: [],
  };
}

export function ensureAct5StoryState(world: World): Act5StoryRuntimeState {
  return (world.runtime.act5Story ??= createAct5StoryRuntimeState());
}

function pushLines(world: World, st: Act5StoryRuntimeState, beat: string, lines: readonly Act5DialogueLine[], factId?: StoryFactId): void {
  for (const line of lines) st.emittedLines.push(line);
  world.bus.emit('act5StoryBeat', { beat, lineCount: lines.length, ...(factId ? { factId } : {}) });
}

const INTERLUDE_ECHO_FACTS: readonly (readonly [StoryFactId, keyof typeof INTERLUDE_ECHOES])[] = [
  ['inter.diques.named', 'named'], ['inter.diques.blank', 'blank'], ['inter.cal.nobody', 'nobody'],
  ['inter.pozo.returned', 'returned'], ['inter.pozo.kept', 'kept'], ['inter.pozo.shot', 'shot'],
];

const isAllyLost = (memory: LaMesaMemoryView, allyId: 'ilsa' | 'teo'): boolean =>
  memory.fallenAllies.includes(allyId)
  || (hasStoryFact(memory, 'act1.gate.sacrificed') && memory.act1GateSacrificedAllyId === allyId);

function buildLivingFriendChairs(memory: LaMesaMemoryView): LaMesaChairEntry[] {
  const keys: string[] = [];
  const pushKey = (raw: string): void => {
    const key = raw.trim().toLowerCase();
    if (!key || memory.fallenAllies.includes(key) || keys.includes(key)) return;
    if (LA_MESA_LIVING_FRIEND_SEEDS[key]) keys.push(key);
  };
  for (const ally of memory.savedAllies) pushKey(ally);
  if (hasStoryFact(memory, 'act1.brun.saved')) pushKey('brun');
  if (hasStoryFact(memory, 'act2.nadir.joined')) pushKey('nadir');
  if (hasStoryFact(memory, 'act3.anhel.joined')) pushKey('anhel');
  if (hasStoryFact(memory, 'act4.leal.spared')) pushKey('leal');
  for (const base of DEFAULT_LIVING_SQUAD_KEYS) pushKey(base);
  return keys.map((key): LaMesaChairEntry => {
    const seed = LA_MESA_LIVING_FRIEND_SEEDS[key];
    return {
      id: seed.id, name: seed.name, speaker: 'voss', breath: 'C', line: seed.line,
      isLivingNameplate: true, phase2AttackKind: seed.phase2AttackKind, trueMemoryHint: seed.trueMemoryHint,
    };
  });
}

/** What the antechamber and the table keep of the places between acts. */
export function interludeEchoLines(memory: Pick<NarrativeMemory, 'facts'>, where: 'antesala' | 'mesa'): Act5DialogueLine[] {
  return INTERLUDE_ECHO_FACTS.flatMap(([fact, id]) => {
    const text = hasStoryFact(memory, fact) ? INTERLUDE_ECHOES[id][where] : '';
    return text ? [{ speaker: where === 'mesa' ? 'voss' : 'narrator', breath: where === 'mesa' ? 'C' : 'none', text }] : [];
  });
}

/**
 * Pure deterministic builder for La Mesa's seated chairs from NarrativeMemory:
 * - Includes every occupied chair matching a lost ally or recorded cost fact:
 *   Ilsa lost, Teo lost, `act1.gate.preserved`, `act1.lia.finished`,
 *   `act3.nera.delivered`, `act4.watch.enlisted`.
 * - When NOBODY was lost (zero loss/cost chairs), returns the nobody-lost variant where
 *   Voss offers to keep your living friends alive forever and the chairs carry their names.
 */
export function buildLaMesaChairRoster(memory: LaMesaMemoryView): LaMesaChairRoster {
  const occupied: LaMesaChairEntry[] = [];
  if (isAllyLost(memory, 'ilsa')) occupied.push(LA_MESA_LOSS_CHAIR_CATALOG.ilsa);
  if (isAllyLost(memory, 'teo')) occupied.push(LA_MESA_LOSS_CHAIR_CATALOG.teo);
  if (hasStoryFact(memory, 'act1.gate.preserved')) occupied.push(LA_MESA_LOSS_CHAIR_CATALOG.gate_preserved);
  if (hasStoryFact(memory, 'act1.lia.finished')) occupied.push(LA_MESA_LOSS_CHAIR_CATALOG.lia);
  if (hasStoryFact(memory, 'act3.nera.delivered')) occupied.push(LA_MESA_LOSS_CHAIR_CATALOG.nera);
  if (hasStoryFact(memory, 'act4.watch.enlisted')) occupied.push(LA_MESA_LOSS_CHAIR_CATALOG.ada);
  if (hasStoryFact(memory, 'inter.cal.fausta')) occupied.push(LA_MESA_CAL_CHAIRS.fausta);
  if (hasStoryFact(memory, 'inter.cal.eladio')) occupied.push(LA_MESA_CAL_CHAIRS.eladio);
  const road = interludeEchoLines(memory, 'mesa');
  if (occupied.length === 0) {
    return {
      isNobodyLostVariant: true,
      openingLines: [...LA_MESA_OPENING_LINES, ...road, LA_MESA_NOBODY_LOST_LINE, LA_MESA_NOBODY_LOST_NOTE],
      chairs: buildLivingFriendChairs(memory),
    };
  }
  return { isNobodyLostVariant: false, openingLines: [...LA_MESA_OPENING_LINES, ...road], chairs: occupied };
}

/** Pure resolver for La antesala arrivals from NarrativeMemory. */
export function resolveAct5AntesalaArrivals(memory: Pick<NarrativeMemory, 'facts' | 'savedAllies'>): string[] {
  const arrivals: string[] = [];
  if (hasStoryFact(memory, 'act1.brun.saved') || memory.savedAllies.includes('brun')) arrivals.push('brun');
  if (memory.savedAllies.includes('candela')) arrivals.push('candela');
  if (hasStoryFact(memory, 'act4.leal.spared') || memory.savedAllies.includes('leal')) arrivals.push('leal');
  if (hasStoryFact(memory, 'act2.nadir.joined') || memory.savedAllies.includes('nadir')) arrivals.push('nadir');
  if (hasStoryFact(memory, 'act3.anhel.joined') || memory.savedAllies.includes('anhel')) arrivals.push('anhel');
  return arrivals;
}

/** Pure resolver for First Echo's turn dialogue conditional on `act4.echo.believed` vs `act4.echo.ignored`. */
export function buildFirstEchoTurnDialogue(
  memory: Pick<NarrativeMemory, 'facts'>,
): { readonly verdict: 'believed' | 'ignored' | 'neutral'; readonly lines: readonly Act5DialogueLine[] } {
  const believed = hasStoryFact(memory, 'act4.echo.believed');
  const ignored = hasStoryFact(memory, 'act4.echo.ignored');
  const verdict = believed ? 'believed' : ignored ? 'ignored' : 'neutral';
  const conditionalLine = believed
    ? FIRST_ECHO_TURN_SCENE.believedLine
    : ignored ? FIRST_ECHO_TURN_SCENE.ignoredLine : FIRST_ECHO_TURN_SCENE.neutralFallbackLine;
  return { verdict, lines: [FIRST_ECHO_TURN_SCENE.openingNote, ...FIRST_ECHO_TURN_SCENE.coreLines, conditionalLine] };
}

/** 1. La antesala + Three Armies beat on Act 5 entry. */
export function triggerAct5AntesalaBeat(
  world: World, storage?: RunSaveStorageLike | null, memoryOverride?: Pick<NarrativeMemory, 'facts' | 'savedAllies'>,
): Act5BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct5StoryState(world);
  if (st.antesalaArrivals.length > 0) return { ok: false, reason: 'already_resolved', lines: [] };
  const arrivals = resolveAct5AntesalaArrivals(memoryOverride ?? getNarrativeMemory(storage));
  st.antesalaArrivals = arrivals;
  const arrivalLines: Act5DialogueLine[] = arrivals
    .filter((id) => Boolean(ACT5_ANTESALA_ARRIVAL_LINES[id]))
    .map((id) => ({ speaker: 'narrator', breath: 'none', text: ACT5_ANTESALA_ARRIVAL_LINES[id] }));
  const road = interludeEchoLines(memoryOverride ?? getNarrativeMemory(storage), 'antesala');
  const lines = [...arrivalLines, ...road, ...ACT5_THREE_ARMIES_BEAT];
  pushLines(world, st, 'antesala_three_armies', lines);
  return { ok: true, lines };
}

/** 2. Ishune rescue (`act5.ishune.freed`) or missing her in time. */
export function resolveIshuneRescue(
  world: World, outcome: 'freed' | 'missed', storage?: RunSaveStorageLike | null,
): IshuneRescueResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', preventsVozDePasoOpening: false, lines: [] };
  const st = ensureAct5StoryState(world);
  if (st.ishuneOutcome !== null) {
    return {
      ok: false, reason: 'already_resolved', outcome: st.ishuneOutcome,
      preventsVozDePasoOpening: st.ishuneOutcome === 'freed', lines: [],
    };
  }
  st.ishuneOutcome = outcome;
  if (outcome === 'freed') {
    recordStoryFact(world, ISHUNE_RESCUE_SCENE.freedFactId, storage);
    pushLines(world, st, 'ishune_freed', ISHUNE_RESCUE_SCENE.freedLines, ISHUNE_RESCUE_SCENE.freedFactId);
    return {
      ok: true, outcome: 'freed', factId: ISHUNE_RESCUE_SCENE.freedFactId,
      preventsVozDePasoOpening: true, lines: ISHUNE_RESCUE_SCENE.freedLines,
    };
  }
  pushLines(world, st, 'ishune_missed', ISHUNE_RESCUE_SCENE.missedLines);
  return { ok: true, outcome: 'missed', preventsVozDePasoOpening: false, lines: ISHUNE_RESCUE_SCENE.missedLines };
}

/** 3. Orrem Dal opens the Voz de Paso: nine million answer at once -> Orrem Dal begs to close it. */
export function triggerOrremDalVozDePaso(world: World): OrremDalVozDePasoResult {
  if (world.netRole === 'client') {
    return { ok: false, reason: 'client_readonly', nineMillionAnswered: false, beggedToClose: false, lines: [] };
  }
  const st = ensureAct5StoryState(world);
  if (st.orremDalOpenedVozDePaso) {
    return { ok: false, reason: 'already_resolved', nineMillionAnswered: true, beggedToClose: st.orremDalBeggedToClose, lines: [] };
  }
  if (st.ishuneOutcome === 'freed') {
    return { ok: false, reason: 'ishune_freed_prevented_opening', nineMillionAnswered: false, beggedToClose: false, lines: [] };
  }
  st.orremDalOpenedVozDePaso = true;
  st.orremDalBeggedToClose = true;
  const lines: readonly Act5DialogueLine[] = [
    ORREM_DAL_VOZ_DE_PASO_SCENE.openingCall,
    ORREM_DAL_VOZ_DE_PASO_SCENE.nineMillionAnswerBeat,
    ORREM_DAL_VOZ_DE_PASO_SCENE.begToCloseLine,
  ];
  pushLines(world, st, 'orrem_dal_voz_de_paso', lines);
  return { ok: true, nineMillionAnswered: true, beggedToClose: true, lines };
}

/** 4. Marga Soler ("La Pretoriana") guarding the doorway to La Mesa. */
export function triggerMargaDoorwayEncounter(world: World): Act5BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct5StoryState(world);
  if (st.margaDoorwayHeard) return { ok: false, reason: 'already_resolved', lines: [] };
  st.margaDoorwayHeard = true;
  pushLines(world, st, 'marga_doorway', MARGA_SOLER_DOORWAY_SCENE.lines);
  return { ok: true, lines: MARGA_SOLER_DOORWAY_SCENE.lines };
}

/** 5. Discovering the live-Voss tape under the Throne (`act5.tape.found`). */
export function discoverLiveVossTape(world: World, storage?: RunSaveStorageLike | null): Act5BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct5StoryState(world);
  if (st.vossTapeFound) return { ok: false, reason: 'already_resolved', lines: [] };
  st.vossTapeFound = true;
  recordStoryFact(world, LIVE_VOSS_TAPE_SCENE.factId, storage);
  const lines: readonly Act5DialogueLine[] = [
    LIVE_VOSS_TAPE_SCENE.discoveryNote, LIVE_VOSS_TAPE_SCENE.introLine, LIVE_VOSS_TAPE_SCENE.keyLine,
  ];
  pushLines(world, st, 'live_voss_tape_found', lines, LIVE_VOSS_TAPE_SCENE.factId);
  return { ok: true, factId: LIVE_VOSS_TAPE_SCENE.factId, lines };
}

/** 6a. Entering La Mesa room before Voss fights: resolves dynamic chairs or nobody-lost variant. */
export function enterLaMesaRoom(
  world: World, storage?: RunSaveStorageLike | null, memoryOverride?: LaMesaMemoryView,
): LaMesaRoomResult {
  const roster = buildLaMesaChairRoster(memoryOverride ?? getNarrativeMemory(storage));
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', roster, lines: [] };
  const st = ensureAct5StoryState(world);
  if (st.laMesaEntered) return { ok: false, reason: 'already_resolved', roster, lines: [] };
  st.laMesaEntered = true;
  st.laMesaIsNobodyLostVariant = roster.isNobodyLostVariant;
  pushLines(world, st, roster.isNobodyLostVariant ? 'la_mesa_nobody_lost' : 'la_mesa_open', roster.openingLines);
  return { ok: true, roster, lines: roster.openingLines };
}

/** 6b. Walking up to a chair at La Mesa without combat and listening to its seated line. */
export function inspectLaMesaChair(
  world: World, chairId: string, storage?: RunSaveStorageLike | null, memoryOverride?: LaMesaMemoryView,
): Act5BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const roster = buildLaMesaChairRoster(memoryOverride ?? getNarrativeMemory(storage));
  const chair = roster.chairs.find((c) => c.id === chairId);
  if (!chair) return { ok: false, reason: 'chair_not_found', lines: [] };
  const st = ensureAct5StoryState(world);
  if (!st.laMesaHeardChairIds.includes(chair.id)) st.laMesaHeardChairIds.push(chair.id);
  const line: Act5DialogueLine = { speaker: chair.speaker, breath: chair.breath, text: chair.line };
  pushLines(world, st, `la_mesa_chair_${chair.id}`, [line]);
  return { ok: true, lines: [line] };
}

/** 7. El primer eco pide su turno (after Voss is defeated, preparing the 5 Endings choice in PR 11). */
export function triggerFirstEchoTurn(
  world: World, storage?: RunSaveStorageLike | null, memoryOverride?: Pick<NarrativeMemory, 'facts'>,
): FirstEchoTurnResult {
  const resolved = buildFirstEchoTurnDialogue(memoryOverride ?? getNarrativeMemory(storage));
  if (world.netRole === 'client') {
    return { ok: false, reason: 'client_readonly', verdict: resolved.verdict, endingsChoiceReady: false, lines: [] };
  }
  const st = ensureAct5StoryState(world);
  if (st.firstEchoTurnStarted) {
    return {
      ok: false, reason: 'already_resolved', verdict: st.firstEchoTurnVerdict ?? resolved.verdict,
      endingsChoiceReady: st.endingsChoiceReady, lines: [],
    };
  }
  st.firstEchoTurnStarted = true;
  st.firstEchoTurnVerdict = resolved.verdict;
  st.endingsChoiceReady = true;
  pushLines(world, st, `first_echo_turn_${resolved.verdict}`, resolved.lines);
  return { ok: true, verdict: resolved.verdict, endingsChoiceReady: true, lines: resolved.lines };
}

/** Per-frame tick hook for Act 5 story runtime (keeps simulation parity with Acts 1–4). */
export function updateAct5StorySystem(world: World, dt: number): void {
  if (!world.runtime.act5Story || dt <= 0 || world.netRole === 'client') return;
}
