/**
 * Act 4 ("Territorio de las Cenizas") Story State Machine & Pure Resolvers (`act4StorySystem.ts`):
 * Kael at the third post, Los tres avisos del primer eco (all 3 true -> `act4.echo.believed` vs `act4.echo.ignored`),
 * Goran Leal (alive, 58, deserted 3 armies -> `act4.leal.spared`), Kilómetro Nueve confession (`act4.kael.confessed`),
 * La decisión: Los Nueve (Ciro Vela + 8 true memories + `relieved`/`enlisted`/`deceived`),
 * and La última orden (`act4.kael.unheard` when both `act4.watch.relieved` and `act4.ada.rested` hold).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { hasStoryFact, recordStoryFact, type StoryFactId } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import {
  ACT4_ECHO_BELIEVE_THRESHOLD, ACT4_ECHO_RADIO_EXPLANATION, ACT4_ECHO_WARNING_IDS,
  ACT4_ECHO_WARNINGS, ACT4_WATCH_DECISION_OPTIONS, GORAN_LEAL_SCENE,
  KAEL_THIRD_POST_ENTRY_LINE, KM9_CONFESSION_SCENE, LA_ULTIMA_ORDEN_SCENE,
  LOS_NUEVE_OPENING, LOS_NUEVE_SOLDIER_IDS, LOS_NUEVE_SOLDIERS,
  type Act4DialogueLine, type Act4EchoWarningId, type Act4StoryRuntimeState,
  type Act4WarningDecision, type Act4WatchChoiceId, type Act4WatchSoldierDef,
  type Act4WatchSoldierId,
} from '../data/act4Scenes';

export * from '../data/act4Scenes';

export interface EchoWarningsVerdict {
  readonly believedCount: number;
  readonly ignoredCount: number;
  readonly resolvedCount: number;
  readonly allResolved: boolean;
  readonly verdictFactId: 'act4.echo.believed' | 'act4.echo.ignored' | null;
}

export interface Act4BeatResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'already_resolved' | 'warning_ignored_fight_forced' | 'missing_memories' | 'requires_relieved_and_ada_rested';
  readonly factId?: StoryFactId;
  readonly lines: readonly Act4DialogueLine[];
}

export interface EchoWarningResolutionResult extends Act4BeatResult {
  readonly warningId: Act4EchoWarningId;
  readonly decision: Act4WarningDecision;
  readonly verdict: EchoWarningsVerdict;
  readonly bypassesChoir: boolean;
  readonly unlocksLealParley: boolean;
  readonly avoidsPortavocesAmbush: boolean;
  readonly lostLineSoldier: boolean;
}

export interface GoranLealResult extends Act4BeatResult {
  readonly outcome?: 'spared' | 'fought';
  readonly parleyUnlockedByEchoWarning: boolean;
  readonly filtersSupplyAct5: boolean;
}

export interface LosNueveDecisionResult extends Act4BeatResult {
  readonly choice?: Act4WatchChoiceId;
  readonly armyAtThrone: boolean;
  readonly kaelRefusesEyeContact: boolean;
  readonly anhelLanternUnlit: boolean;
  readonly laUltimaOrdenTriggered: boolean;
}

export interface LaUltimaOrdenResult extends Act4BeatResult {
  readonly fallbackPlayerCarvesNames: boolean;
  readonly anhelLanternUnlit: boolean;
}

export function createAct4StoryRuntimeState(): Act4StoryRuntimeState {
  return {
    kaelReachedThirdPost: false, warningDecisions: {}, echoExplainedRadio: false, echoVerdictFact: null,
    bypassesChoir: false, unlocksLealParley: false, avoidsPortavocesAmbush: false, lostLineSoldier: false,
    lealOutcome: null, lealFiltersForAct5: false, kaelConfessedKm9: false, km9CallOpen: false, watchEncounterStarted: false,
    collectedMemories: [], watchDecision: null, anhelLanternUnlit: false, laUltimaOrdenTriggered: false,
    playerCarvedNineNames: false, kaelSilentRemainderOfAct: false, emittedLines: [],
  };
}

export function ensureAct4StoryState(world: World): Act4StoryRuntimeState {
  return (world.runtime.act4Story ??= createAct4StoryRuntimeState());
}

function pushLines(world: World, st: Act4StoryRuntimeState, beat: string, lines: readonly Act4DialogueLine[], factId?: StoryFactId): void {
  for (const line of lines) st.emittedLines.push(line);
  world.bus.emit('act4StoryBeat', { beat, lineCount: lines.length, ...(factId ? { factId } : {}) });
}

/** Pure resolver: computes `act4.echo.believed` (>=2 believed) vs `act4.echo.ignored` (<2 believed) once all 3 warnings resolve. */
export function resolveEchoWarningsVerdict(
  decisions: Partial<Record<Act4EchoWarningId, Act4WarningDecision>>,
): EchoWarningsVerdict {
  let believedCount = 0;
  let ignoredCount = 0;
  for (const id of ACT4_ECHO_WARNING_IDS) {
    if (decisions[id] === 'believe') believedCount += 1;
    else if (decisions[id] === 'ignore') ignoredCount += 1;
  }
  const resolvedCount = believedCount + ignoredCount;
  const allResolved = resolvedCount === ACT4_ECHO_WARNING_IDS.length;
  const verdictFactId = allResolved
    ? (believedCount >= ACT4_ECHO_BELIEVE_THRESHOLD ? 'act4.echo.believed' : 'act4.echo.ignored')
    : null;
  return { believedCount, ignoredCount, resolvedCount, allResolved, verdictFactId };
}

/** Pure helper: true when all 8 true memories of Los Nueve have been collected. */
export const hasAllLosNueveMemories = (world: World): boolean =>
  Boolean(world.runtime.act4Story && LOS_NUEVE_SOLDIER_IDS.every((id) => world.runtime.act4Story!.collectedMemories.includes(id)));

/** Pure helper: La última orden (`act4.kael.unheard`) triggers only when both `act4.watch.relieved` and `act4.ada.rested` hold. */
export const canTriggerLaUltimaOrden = (memory: Pick<NarrativeMemory, 'facts'>): boolean =>
  hasStoryFact(memory, 'act4.watch.relieved') && hasStoryFact(memory, 'act4.ada.rested');

/** Pure helper: true when warning 2 was believed so player can parley with Goran Leal without drawing fire. */
export const canParleyWithGoranLeal = (world: World): boolean =>
  world.runtime.act4Story?.warningDecisions.marshal_bad_hand === 'believe';

/** 1. Kael walks with Tres to the third post. */
export function triggerKaelThirdPostEntry(world: World): Act4BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct4StoryState(world);
  if (st.kaelReachedThirdPost) return { ok: false, reason: 'already_resolved', lines: [] };
  st.kaelReachedThirdPost = true;
  pushLines(world, st, 'kael_third_post', [KAEL_THIRD_POST_ENTRY_LINE]);
  return { ok: true, lines: [KAEL_THIRD_POST_ENTRY_LINE] };
}

/** 2a. Optional line if the player lets the First Echo explain how it knows all three warnings. */
export function triggerEchoRadioExplanation(world: World): Act4BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct4StoryState(world);
  if (st.echoExplainedRadio) return { ok: false, reason: 'already_resolved', lines: [] };
  st.echoExplainedRadio = true;
  pushLines(world, st, 'echo_radio_explanation', [ACT4_ECHO_RADIO_EXPLANATION]);
  return { ok: true, lines: [ACT4_ECHO_RADIO_EXPLANATION] };
}

/** 2b. Resolves one of the three true warnings from the First Echo and writes believed/ignored once all 3 resolve. */
export function resolveAct4EchoWarning(
  world: World, warningId: Act4EchoWarningId, decision: Act4WarningDecision, storage?: RunSaveStorageLike | null,
): EchoWarningResolutionResult {
  const emptyVerdict = resolveEchoWarningsVerdict(world.runtime.act4Story?.warningDecisions ?? {});
  if (world.netRole === 'client') {
    return {
      ok: false, reason: 'client_readonly', warningId, decision, verdict: emptyVerdict, lines: [],
      bypassesChoir: false, unlocksLealParley: false, avoidsPortavocesAmbush: false, lostLineSoldier: false,
    };
  }
  const st = ensureAct4StoryState(world);
  if (st.warningDecisions[warningId] !== undefined) {
    return {
      ok: false, reason: 'already_resolved', warningId, decision,
      verdict: resolveEchoWarningsVerdict(st.warningDecisions), lines: [],
      bypassesChoir: st.bypassesChoir, unlocksLealParley: st.unlocksLealParley,
      avoidsPortavocesAmbush: st.avoidsPortavocesAmbush, lostLineSoldier: st.lostLineSoldier,
    };
  }
  const def = ACT4_ECHO_WARNINGS[warningId];
  st.warningDecisions[warningId] = decision;
  if (warningId === 'refinery_valve2') st.bypassesChoir = decision === 'believe';
  else if (warningId === 'marshal_bad_hand') st.unlocksLealParley = decision === 'believe';
  else if (warningId === 'fake_kael_voice') {
    st.avoidsPortavocesAmbush = decision === 'believe';
    st.lostLineSoldier = decision === 'ignore';
  }
  const verdict = resolveEchoWarningsVerdict(st.warningDecisions);
  let factId: StoryFactId | undefined;
  if (verdict.verdictFactId) {
    st.echoVerdictFact = verdict.verdictFactId;
    factId = verdict.verdictFactId;
    recordStoryFact(world, verdict.verdictFactId, storage);
  }
  const lines: Act4DialogueLine[] = [def.warningLine, decision === 'believe' ? def.believedLine : def.ignoredLine];
  pushLines(world, st, `echo_warning_${warningId}_${decision}`, lines, factId);
  return {
    ok: true, warningId, decision, verdict, ...(factId ? { factId } : {}), lines,
    bypassesChoir: st.bypassesChoir, unlocksLealParley: st.unlocksLealParley,
    avoidsPortavocesAmbush: st.avoidsPortavocesAmbush, lostLineSoldier: st.lostLineSoldier,
  };
}

/** 3. El Mariscal de Ceniza: Goran Leal (alive, 58, deserted 3 armies -> spare writes `act4.leal.spared`). */
export function resolveGoranLealEncounter(
  world: World, outcome: 'parley_spare' | 'fight', storage?: RunSaveStorageLike | null,
): GoranLealResult {
  const unlockedByEcho = canParleyWithGoranLeal(world);
  if (world.netRole === 'client') {
    return { ok: false, reason: 'client_readonly', parleyUnlockedByEchoWarning: unlockedByEcho, filtersSupplyAct5: false, lines: [] };
  }
  const st = ensureAct4StoryState(world);
  if (st.lealOutcome !== null) {
    return {
      ok: false, reason: 'already_resolved', outcome: st.lealOutcome,
      parleyUnlockedByEchoWarning: unlockedByEcho, filtersSupplyAct5: st.lealFiltersForAct5, lines: [],
    };
  }
  if (outcome === 'parley_spare' && st.warningDecisions.marshal_bad_hand === 'ignore') {
    st.lealOutcome = 'fought'; st.lealFiltersForAct5 = false;
    const lines: Act4DialogueLine[] = [GORAN_LEAL_SCENE.fightLine];
    pushLines(world, st, 'goran_leal_fight_forced', lines);
    return { ok: false, reason: 'warning_ignored_fight_forced', outcome: 'fought', parleyUnlockedByEchoWarning: false, filtersSupplyAct5: false, lines };
  }
  if (outcome === 'parley_spare') {
    st.lealOutcome = 'spared'; st.lealFiltersForAct5 = true;
    const lines: Act4DialogueLine[] = [...GORAN_LEAL_SCENE.parleyOpening, GORAN_LEAL_SCENE.sparedLine];
    recordStoryFact(world, GORAN_LEAL_SCENE.sparedFactId, storage);
    pushLines(world, st, 'goran_leal_spared', lines, GORAN_LEAL_SCENE.sparedFactId);
    return { ok: true, outcome: 'spared', factId: GORAN_LEAL_SCENE.sparedFactId, parleyUnlockedByEchoWarning: unlockedByEcho, filtersSupplyAct5: true, lines };
  }
  st.lealOutcome = 'fought'; st.lealFiltersForAct5 = false;
  const lines: Act4DialogueLine[] = [GORAN_LEAL_SCENE.fightLine];
  pushLines(world, st, 'goran_leal_fought', lines);
  return { ok: true, outcome: 'fought', parleyUnlockedByEchoWarning: unlockedByEcho, filtersSupplyAct5: false, lines };
}

/** 4. Kilómetro Nueve confession: Kael under the third post (`act4.kael.confessed`). */
export function triggerKm9Confession(world: World, storage?: RunSaveStorageLike | null): Act4BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct4StoryState(world);
  if (st.kaelConfessedKm9) return { ok: false, reason: 'already_resolved', lines: [] };
  st.kaelConfessedKm9 = true;
  st.km9CallOpen = true;
  recordStoryFact(world, KM9_CONFESSION_SCENE.factId, storage);
  pushLines(world, st, 'km9_confession', KM9_CONFESSION_SCENE.lines, KM9_CONFESSION_SCENE.factId);
  return { ok: true, factId: KM9_CONFESSION_SCENE.factId, lines: KM9_CONFESSION_SCENE.lines };
}

/** Both were in the call of that night. Two knocks say so and `act4.kael.shared` is written; silence writes nothing. */
export function answerKm9Call(world: World, knocked: boolean, storage?: RunSaveStorageLike | null): Act4BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct4StoryState(world);
  if (!st.km9CallOpen) return { ok: false, reason: 'already_resolved', lines: [] };
  st.km9CallOpen = false;
  const { sharedFactId, sharedLines, silenceLines } = KM9_CONFESSION_SCENE;
  const lines = knocked ? sharedLines : silenceLines;
  if (knocked) recordStoryFact(world, sharedFactId, storage);
  pushLines(world, st, knocked ? 'km9_shared' : 'km9_silence', lines, knocked ? sharedFactId : undefined);
  return { ok: true, ...(knocked ? { factId: sharedFactId } : {}), lines };
}

/** 5a. Opens La decisión: Los Nueve (Ciro Vela [S]: «¿Es usted el relevo?»). */
export function startLosNueveEncounter(world: World): readonly Act4DialogueLine[] {
  if (world.netRole === 'client') return [];
  const st = ensureAct4StoryState(world);
  if (st.watchEncounterStarted) return [];
  st.watchEncounterStarted = true;
  pushLines(world, st, 'los_nueve_open', LOS_NUEVE_OPENING);
  return LOS_NUEVE_OPENING;
}

/** 5b. Collects one of the 8 canonical true memories scattered across Act 4. */
export function collectLosNueveMemory(
  world: World, soldierId: Act4WatchSoldierId,
): { readonly collected: boolean; readonly soldier: Act4WatchSoldierDef; readonly totalCollected: number; readonly allEightCollected: boolean } {
  const soldier = LOS_NUEVE_SOLDIERS[soldierId];
  if (world.netRole === 'client') return { collected: false, soldier, totalCollected: 0, allEightCollected: false };
  const st = ensureAct4StoryState(world);
  const already = st.collectedMemories.includes(soldierId);
  if (!already) st.collectedMemories.push(soldierId);
  const allEightCollected = LOS_NUEVE_SOLDIER_IDS.every((id) => st.collectedMemories.includes(id));
  if (!already) world.bus.emit('act4StoryBeat', { beat: `los_nueve_memory_${soldierId}`, lineCount: 1 });
  return { collected: !already, soldier, totalCollected: st.collectedMemories.length, allEightCollected };
}

/** 5c. Resolves La decisión: Los Nueve (`relieved` / `enlisted` / `deceived`). */
export function resolveLosNueveDecision(
  world: World, choice: Act4WatchChoiceId, storage?: RunSaveStorageLike | null,
): LosNueveDecisionResult {
  const empty = { armyAtThrone: false, kaelRefusesEyeContact: false, anhelLanternUnlit: false, laUltimaOrdenTriggered: false };
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [], ...empty };
  const st = ensureAct4StoryState(world);
  if (st.watchDecision !== null) return { ok: false, reason: 'already_resolved', lines: [], ...empty };
  const def = ACT4_WATCH_DECISION_OPTIONS[choice];
  if (def.requiresAllEightMemories && !hasAllLosNueveMemories(world)) {
    return { ok: false, reason: 'missing_memories', lines: [], ...empty };
  }
  st.watchEncounterStarted = true;
  st.watchDecision = choice;
  st.anhelLanternUnlit = def.anhelLanternUnlit;
  recordStoryFact(world, def.factId, storage);
  pushLines(world, st, `los_nueve_${choice}`, def.lines, def.factId);
  const laUltimaOrdenTriggered = choice === 'relieved' && canTriggerLaUltimaOrden(getNarrativeMemory(storage))
    ? triggerLaUltimaOrden(world, storage).ok
    : false;
  return {
    ok: true, choice, factId: def.factId, lines: def.lines,
    armyAtThrone: def.armyAtThrone, kaelRefusesEyeContact: def.kaelRefusesEyeContact,
    anhelLanternUnlit: def.anhelLanternUnlit, laUltimaOrdenTriggered,
  };
}

/** Its words. Whoever shows the scene in the room says them there. */
export function tellLaUltimaOrden(world: World): void {
  pushLines(world, ensureAct4StoryState(world), 'la_ultima_orden', LA_ULTIMA_ORDEN_SCENE.lines, LA_ULTIMA_ORDEN_SCENE.factId);
}

/** 6. La última orden (`act4.kael.unheard`): triggers when BOTH `act4.watch.relieved` and `act4.ada.rested` hold. */
export function triggerLaUltimaOrden(
  world: World, storage?: RunSaveStorageLike | null, memoryOverride?: Pick<NarrativeMemory, 'facts'>, untold = false,
): LaUltimaOrdenResult {
  if (world.netRole === 'client') {
    return { ok: false, reason: 'client_readonly', fallbackPlayerCarvesNames: false, anhelLanternUnlit: false, lines: [] };
  }
  const st = ensureAct4StoryState(world);
  if (st.laUltimaOrdenTriggered) {
    return { ok: false, reason: 'already_resolved', fallbackPlayerCarvesNames: false, anhelLanternUnlit: st.anhelLanternUnlit, lines: [] };
  }
  const memory = memoryOverride ?? getNarrativeMemory(storage);
  if (!canTriggerLaUltimaOrden(memory)) {
    const relievedOnly = hasStoryFact(memory, 'act4.watch.relieved');
    if (relievedOnly && !st.playerCarvedNineNames) {
      st.playerCarvedNineNames = true;
      pushLines(world, st, 'player_carves_nine_names', [LA_ULTIMA_ORDEN_SCENE.fallbackPlayerCarvesLine]);
    }
    return {
      ok: false, reason: 'requires_relieved_and_ada_rested',
      fallbackPlayerCarvesNames: relievedOnly, anhelLanternUnlit: st.anhelLanternUnlit,
      lines: relievedOnly ? [LA_ULTIMA_ORDEN_SCENE.fallbackPlayerCarvesLine] : [],
    };
  }
  st.laUltimaOrdenTriggered = true;
  st.anhelLanternUnlit = true;
  recordStoryFact(world, LA_ULTIMA_ORDEN_SCENE.factId, storage);
  if (!untold) tellLaUltimaOrden(world);
  return {
    ok: true, factId: LA_ULTIMA_ORDEN_SCENE.factId,
    fallbackPlayerCarvesNames: false, anhelLanternUnlit: true, lines: LA_ULTIMA_ORDEN_SCENE.lines,
  };
}

/** Per-frame tick hook for Act 4 story runtime (keeps simulation parity with Acts 1–3). */
export function updateAct4StorySystem(world: World, dt: number): void {
  if (!world.runtime.act4Story || dt <= 0 || world.netRole === 'client') return;
}
