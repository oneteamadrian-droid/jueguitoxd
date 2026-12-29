/**
 * Act 3 ("Ciudadela del Velo") Story State Machine & Pure Resolvers (`act3StorySystem.ts`):
 * Rehearsed conversation (primero vs antes), Wrong-Memory room inverting Act 1 Compuerta,
 * Anhel recruitment (`act3.anhel.joined`), Mara's confession (`act3.mara.confessed`),
 * First Echo Mirror (`act3.echo.revealed`, + `act2.echo.fed` first-room voice),
 * Seren & Vex list (`act3.seren.told` / `act3.seren.shielded`), Veyra parley (`act3.veyra.parley`),
 * and La decisión: Nera (`act3.nera.delivered` / `act3.nera.rested` / `act3.nera.severed`).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { hasStoryFact, recordStoryFact, type StoryFactId } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  getCachedWorldSaveV2, getNarrativeMemory, updateCachedWorldSaveV2, updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import {
  ACT3_LIST_COPIES, ACT3_LIST_COPY_IDS, ACT3_NERA_DECISION_OPTIONS, ANHEL_RECRUITMENT_SCENE,
  FIRST_ECHO_MIRROR_SCENE, MARA_CONFESSION_SCENE, NERA_ENCOUNTER_OPENING, REHEARSED_CONVERSATION_SCENE,
  SEREN_VEX_LIST_SCENE, VEYRA_PARLEY_SCENE, WRONG_MEMORY_ROOM_LINES,
  type Act3DialogueLine, type Act3ListCopyId, type Act3NeraChoiceId,
  type Act3StoryRuntimeState, type Act3WrongMemoryKind,
} from '../data/act3Scenes';
import { RIFT_PRESSURE_MAX } from '../data/crucibleMutators';
import { ensureCrucibleState } from './crucibleRuntime';

export * from '../data/act3Scenes';

export type Act3MemorySnapshot = Pick<NarrativeMemory, 'facts' | 'restedNames' | 'act1GateSacrificedAllyId'>;

export interface WrongMemoryResolution {
  readonly actualGateFact: 'act1.gate.preserved' | 'act1.gate.sacrificed' | 'act1.gate.batteries' | null;
  readonly invertedKind: Act3WrongMemoryKind;
  readonly lines: readonly Act3DialogueLine[];
}

export interface Act3BeatResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'already_resolved' | 'missing_list_copies' | 'no_echo_recognized';
  readonly factId?: StoryFactId;
  readonly lines: readonly Act3DialogueLine[];
}

export interface FirstEchoMirrorResult extends Act3BeatResult {
  readonly response?: 'answer' | 'silence';
  readonly riftPressure: number;
  readonly spokeWithPlayerVoiceFromFirstRoom: boolean;
}

export interface NeraDecisionResult extends Act3BeatResult {
  readonly choice?: Act3NeraChoiceId;
  readonly architectGainsVoice: boolean;
  readonly orinSleepsLoses3amWarning: boolean;
  readonly orinSafeAndDry: boolean;
}

export function createAct3StoryRuntimeState(): Act3StoryRuntimeState {
  return {
    firstRoomEchoChecked: false, firstRoomEchoSpoken: false, rehearsedHeard: false, rehearsedLiveHeard: false,
    wrongMemoryTriggered: false, wrongMemoryKind: null, anhelRecruited: false, maraConfessed: false,
    echoMirrorActive: false, echoMirrorTimerSec: 0, echoMirrorOutcome: null, listCopiesFound: [],
    serenVexOutcome: null, veyraEncountered: false, veyraParleyGranted: false,
    neraEncounterStarted: false, neraDecision: null, emittedLines: [],
  };
}

export function ensureAct3StoryState(world: World): Act3StoryRuntimeState {
  return (world.runtime.act3Story ??= createAct3StoryRuntimeState());
}

function pushLines(world: World, st: Act3StoryRuntimeState, beat: string, lines: readonly Act3DialogueLine[], factId?: StoryFactId): void {
  for (const line of lines) st.emittedLines.push(line);
  world.bus.emit('act3StoryBeat', { beat, lineCount: lines.length, ...(factId ? { factId } : {}) });
}

/** Pure resolver: inverts the player's Act 1 Compuerta choice for the Wrong-Memory room. */
export function resolveWrongMemoryInversion(memory: Pick<NarrativeMemory, 'facts'>): WrongMemoryResolution {
  if (hasStoryFact(memory, 'act1.gate.preserved')) {
    return { actualGateFact: 'act1.gate.preserved', invertedKind: 'inverted_sacrificed', lines: WRONG_MEMORY_ROOM_LINES.inverted_sacrificed };
  }
  if (hasStoryFact(memory, 'act1.gate.sacrificed')) {
    return { actualGateFact: 'act1.gate.sacrificed', invertedKind: 'inverted_preserved', lines: WRONG_MEMORY_ROOM_LINES.inverted_preserved };
  }
  if (hasStoryFact(memory, 'act1.gate.batteries')) {
    return { actualGateFact: 'act1.gate.batteries', invertedKind: 'inverted_batteries', lines: WRONG_MEMORY_ROOM_LINES.inverted_batteries };
  }
  return { actualGateFact: null, invertedKind: 'inverted_default', lines: WRONG_MEMORY_ROOM_LINES.inverted_default };
}

/** Pure helper: true when the player has recognized at least one echo (enables Veyra parley). */
export function hasRecognizedAnyEcho(memory: Pick<NarrativeMemory, 'facts' | 'restedNames'>): boolean {
  return (
    memory.restedNames.length > 0 ||
    hasStoryFact(memory, 'act1.lia.rested') ||
    hasStoryFact(memory, 'act1.montes.relieved') ||
    hasStoryFact(memory, 'act2.rian.rested') ||
    hasStoryFact(memory, 'act2.olmedo.rested')
  );
}

/** 0. First-room check: if `act2.echo.fed`, First Echo speaks with your voice [C] from room 1. */
export function triggerAct3FirstRoomEcho(
  world: World, storage?: RunSaveStorageLike | null, memoryOverride?: Pick<NarrativeMemory, 'facts'>,
): Act3DialogueLine | null {
  if (world.netRole === 'client') return null;
  const st = ensureAct3StoryState(world);
  if (st.firstRoomEchoChecked) return null;
  st.firstRoomEchoChecked = true;
  if (!hasStoryFact(memoryOverride ?? getNarrativeMemory(storage), 'act2.echo.fed')) return null;
  st.firstRoomEchoSpoken = true;
  pushLines(world, st, 'first_echo_fed_room1', [FIRST_ECHO_MIRROR_SCENE.firstRoomFedLine]);
  return FIRST_ECHO_MIRROR_SCENE.firstRoomFedLine;
}

/** 1. La conversación adelantada: rehearsal («primero») vs live 3 rooms later («antes»). */
export function triggerRehearsedConversation(world: World, stage: 'rehearsal' | 'live'): Act3BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct3StoryState(world);
  if (stage === 'rehearsal') {
    if (st.rehearsedHeard) return { ok: false, reason: 'already_resolved', lines: [] };
    st.rehearsedHeard = true;
    pushLines(world, st, 'rehearsed_conversation_echo', REHEARSED_CONVERSATION_SCENE.rehearsal);
    return { ok: true, lines: REHEARSED_CONVERSATION_SCENE.rehearsal };
  }
  if (st.rehearsedLiveHeard) return { ok: false, reason: 'already_resolved', lines: [] };
  st.rehearsedLiveHeard = true;
  pushLines(world, st, 'rehearsed_conversation_live', REHEARSED_CONVERSATION_SCENE.live);
  return { ok: true, lines: REHEARSED_CONVERSATION_SCENE.live };
}

/** 2. Wrong-Memory room inverting your Act 1 Compuerta choice. */
export function triggerWrongMemoryRoom(
  world: World, storage?: RunSaveStorageLike | null, memoryOverride?: Pick<NarrativeMemory, 'facts'>,
): WrongMemoryResolution & { readonly ok: boolean; readonly reason?: 'client_readonly' | 'already_resolved' } {
  const resolved = resolveWrongMemoryInversion(memoryOverride ?? getNarrativeMemory(storage));
  if (world.netRole === 'client') return { ...resolved, ok: false, reason: 'client_readonly' };
  const st = ensureAct3StoryState(world);
  if (st.wrongMemoryTriggered) return { ...resolved, ok: false, reason: 'already_resolved' };
  st.wrongMemoryTriggered = true;
  st.wrongMemoryKind = resolved.invertedKind;
  pushLines(world, st, `wrong_memory_${resolved.invertedKind}`, resolved.lines);
  return { ...resolved, ok: true };
}

/** 3. Hermano Anhel recruitment (lantern + echo hat talk -> `act3.anhel.joined`). */
export function triggerAnhelRecruitment(world: World, storage?: RunSaveStorageLike | null): Act3BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct3StoryState(world);
  if (st.anhelRecruited) return { ok: false, reason: 'already_resolved', lines: [] };
  const lines: Act3DialogueLine[] = [...ANHEL_RECRUITMENT_SCENE.opening, ANHEL_RECRUITMENT_SCENE.joinLine];
  st.anhelRecruited = true;
  recordStoryFact(world, ANHEL_RECRUITMENT_SCENE.factId, storage);
  pushLines(world, st, 'anhel_joined', lines, ANHEL_RECRUITMENT_SCENE.factId);
  return { ok: true, factId: ANHEL_RECRUITMENT_SCENE.factId, lines };
}

/** 4. Mara's confession (Julio Ferrán 9 minutes; Tres worked; Rift repeats it wrong on corpses). */
export function triggerMaraConfession(world: World, storage?: RunSaveStorageLike | null): Act3BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct3StoryState(world);
  if (st.maraConfessed) return { ok: false, reason: 'already_resolved', lines: [] };
  st.maraConfessed = true;
  recordStoryFact(world, MARA_CONFESSION_SCENE.factId, storage);
  pushLines(world, st, 'mara_confessed', MARA_CONFESSION_SCENE.lines, MARA_CONFESSION_SCENE.factId);
  return { ok: true, factId: MARA_CONFESSION_SCENE.factId, lines: MARA_CONFESSION_SCENE.lines };
}

/** 5a. Opens the First Echo Mirror encounter (silhouette beside you, not facing you). */
export function startFirstEchoMirror(world: World): readonly Act3DialogueLine[] {
  if (world.netRole === 'client') return [];
  const st = ensureAct3StoryState(world);
  if (st.echoMirrorOutcome !== null || st.echoMirrorActive) return [];
  st.echoMirrorActive = true;
  st.echoMirrorTimerSec = FIRST_ECHO_MIRROR_SCENE.promptTimeoutSec;
  pushLines(world, st, 'first_echo_mirror_open', FIRST_ECHO_MIRROR_SCENE.opening);
  return FIRST_ECHO_MIRROR_SCENE.opening;
}

/** 5b. Resolves the First Echo Mirror (answer vs silence -> `act3.echo.revealed`; stops lying). */
export function resolveFirstEchoMirror(
  world: World, response: 'answer' | 'silence', storage?: RunSaveStorageLike | null,
): FirstEchoMirrorResult {
  const spokeEarly = Boolean(world.runtime.act3Story?.firstRoomEchoSpoken);
  if (world.netRole === 'client') {
    return { ok: false, reason: 'client_readonly', lines: [], riftPressure: 0, spokeWithPlayerVoiceFromFirstRoom: spokeEarly };
  }
  const st = ensureAct3StoryState(world);
  if (st.echoMirrorOutcome !== null) {
    return {
      ok: false, reason: 'already_resolved', lines: [],
      riftPressure: ensureCrucibleState(world, storage).riftPressure,
      spokeWithPlayerVoiceFromFirstRoom: st.firstRoomEchoSpoken,
    };
  }
  st.echoMirrorActive = false;
  st.echoMirrorTimerSec = 0;
  st.echoMirrorOutcome = response;

  const crucible = ensureCrucibleState(world, storage);
  if (response === 'answer') {
    const nextPressure = Math.min(RIFT_PRESSURE_MAX, crucible.riftPressure + 1);
    crucible.riftPressure = nextPressure;
    const save = getCachedWorldSaveV2(storage);
    if (nextPressure > (save.riftPressure ?? 0)) updateCachedWorldSaveV2({ ...save, riftPressure: nextPressure }, storage);
    const mem = getNarrativeMemory(storage);
    if (nextPressure > mem.highestRiftPressureSeen) updateNarrativeMemory({ highestRiftPressureSeen: nextPressure }, storage);
  }

  const lines: Act3DialogueLine[] = [
    response === 'answer' ? FIRST_ECHO_MIRROR_SCENE.answeredLine : FIRST_ECHO_MIRROR_SCENE.silenceLine,
    FIRST_ECHO_MIRROR_SCENE.closingLine,
  ];
  recordStoryFact(world, FIRST_ECHO_MIRROR_SCENE.factId, storage);
  pushLines(world, st, `first_echo_mirror_${response}`, lines, FIRST_ECHO_MIRROR_SCENE.factId);
  return {
    ok: true, response, factId: FIRST_ECHO_MIRROR_SCENE.factId, lines,
    riftPressure: crucible.riftPressure, spokeWithPlayerVoiceFromFirstRoom: st.firstRoomEchoSpoken,
  };
}

/** 6a. Collects Seren's or Vex's copy of the Tregua de los Nombres list. */
export function collectAct3ListCopy(world: World, copyId: Act3ListCopyId) {
  const text = ACT3_LIST_COPIES[copyId];
  if (world.netRole === 'client') return { collected: false, totalCopies: 0, bothFound: false, text };
  const st = ensureAct3StoryState(world);
  const already = st.listCopiesFound.includes(copyId);
  if (!already) st.listCopiesFound.push(copyId);
  const bothFound = ACT3_LIST_COPY_IDS.every((id) => st.listCopiesFound.includes(id));
  if (bothFound && !already) pushLines(world, st, 'seren_vex_list_ready', [SEREN_VEX_LIST_SCENE.vexPromptLine]);
  return { collected: !already, totalCopies: st.listCopiesFound.length, bothFound, text };
}

/** 6b. Resolves the Seren & Vex list choice (`act3.seren.told` vs `act3.seren.shielded`). */
export function resolveSerenVexList(
  world: World, choice: 'tell' | 'shield', storage?: RunSaveStorageLike | null,
): Act3BeatResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct3StoryState(world);
  if (st.serenVexOutcome !== null) return { ok: false, reason: 'already_resolved', lines: [] };
  if (!ACT3_LIST_COPY_IDS.every((id) => st.listCopiesFound.includes(id))) {
    return { ok: false, reason: 'missing_list_copies', lines: [] };
  }
  const factId = choice === 'tell' ? SEREN_VEX_LIST_SCENE.toldFactId : SEREN_VEX_LIST_SCENE.shieldedFactId;
  const line = choice === 'tell' ? SEREN_VEX_LIST_SCENE.toldLine : SEREN_VEX_LIST_SCENE.shieldedLine;
  st.serenVexOutcome = choice === 'tell' ? 'told' : 'shielded';
  recordStoryFact(world, factId, storage);
  pushLines(world, st, `seren_list_${st.serenVexOutcome}`, [line], factId);
  return { ok: true, factId, lines: [line] };
}

/** 7. Veyra parley in the Claustro del Silencio (`act3.veyra.parley` when player has recognized an echo). */
export function resolveVeyraParley(
  world: World, storage?: RunSaveStorageLike | null, memoryOverride?: Pick<NarrativeMemory, 'facts' | 'restedNames'>,
): Act3BeatResult & { readonly parleyGranted: boolean } {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', parleyGranted: false, lines: [] };
  const st = ensureAct3StoryState(world);
  if (st.veyraEncountered) return { ok: false, reason: 'already_resolved', parleyGranted: st.veyraParleyGranted, lines: [] };
  st.veyraEncountered = true;
  if (!hasRecognizedAnyEcho(memoryOverride ?? getNarrativeMemory(storage))) {
    const lines: Act3DialogueLine[] = [...VEYRA_PARLEY_SCENE.opening, VEYRA_PARLEY_SCENE.parleyDeniedLine];
    pushLines(world, st, 'veyra_parley_denied', lines);
    return { ok: false, reason: 'no_echo_recognized', parleyGranted: false, lines };
  }
  st.veyraParleyGranted = true;
  const lines: Act3DialogueLine[] = [...VEYRA_PARLEY_SCENE.opening, VEYRA_PARLEY_SCENE.parleyGrantedLine];
  recordStoryFact(world, VEYRA_PARLEY_SCENE.factId, storage);
  pushLines(world, st, 'veyra_parley_granted', lines, VEYRA_PARLEY_SCENE.factId);
  return { ok: true, factId: VEYRA_PARLEY_SCENE.factId, parleyGranted: true, lines };
}

/** 8a. Starts the Nera encounter in the Cúpula del Velo. */
export function startNeraEncounter(world: World): readonly Act3DialogueLine[] {
  if (world.netRole === 'client') return [];
  const st = ensureAct3StoryState(world);
  if (st.neraEncounterStarted) return [];
  st.neraEncounterStarted = true;
  pushLines(world, st, 'nera_encounter_open', NERA_ENCOUNTER_OPENING);
  return NERA_ENCOUNTER_OPENING;
}

/** 8b. Resolves La decisión: Nera (`delivered` / `rested` / `severed`). */
export function resolveNeraDecision(
  world: World, choice: Act3NeraChoiceId, storage?: RunSaveStorageLike | null,
): NeraDecisionResult {
  const empty = { architectGainsVoice: false, orinSleepsLoses3amWarning: false, orinSafeAndDry: false };
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [], ...empty };
  const st = ensureAct3StoryState(world);
  if (st.neraDecision !== null) return { ok: false, reason: 'already_resolved', lines: [], ...empty };
  const def = ACT3_NERA_DECISION_OPTIONS[choice];
  st.neraEncounterStarted = true;
  st.neraDecision = choice;
  recordStoryFact(world, def.factId, storage);
  pushLines(world, st, `nera_decision_${choice}`, def.lines, def.factId);
  return {
    ok: true, choice, factId: def.factId, lines: def.lines,
    architectGainsVoice: def.architectGainsVoice,
    orinSleepsLoses3amWarning: def.orinSleepsLoses3amWarning,
    orinSafeAndDry: def.orinSafeAndDry,
  };
}

/** Per-frame tick: silence after timeout resolves the First Echo Mirror without feeding Rift Pressure. */
export function updateAct3StorySystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.act3Story;
  if (!st || dt <= 0 || world.netRole === 'client') return;
  if (st.echoMirrorActive && st.echoMirrorOutcome === null) {
    st.echoMirrorTimerSec -= dt;
    if (st.echoMirrorTimerSec <= 0) resolveFirstEchoMirror(world, 'silence', storage);
  }
}
