/**
 * Act 2 ("Crisol Profano") Story State Machine & Pure Resolvers (`act2StorySystem.ts`):
 * Nadir recruitment, Korvus weapon-voice confession (`weaponMemorySystem`), Galería Nueve Choir
 * (Teo-alive / Teo-echo / Mara-paper fallbacks), Olmedo's 3 brine-well papers + no-upgrade-in-act
 * tracking (`act2.forge.rekindled`), Yield Table (`act2.yield.found`), First Echo reply counter
 * (`act2.echo.fed`), and La decisión: El fuego. Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { hasStoryFact, recordStoryFact, type StoryFactId } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  getCachedWorldSaveV2, getNarrativeMemory, updateCachedWorldSaveV2, updateNarrativeMemory,
} from '../core/save/worldSaveStore';
import type { WeaponId } from '../core/types';
import type { World } from '../core/World';
import {
  ACT2_FIRE_DECISION_OPTIONS, ACT2_JOKE_PART_IDS, ACT2_JOKE_PARTS, ACT2_YIELD_TABLE_TEXT,
  FIRST_ECHO_ACT2_SCENE, GALLERY_NINE_CHOIR_SCENE, KORVUS_CONFESSION_SCENE, NADIR_RECRUITMENT_SCENE,
  OLMEDO_BRINE_WELL_PAPERS, OLMEDO_PAPER_IDS,
  type Act2DialogueLine, type Act2FireChoiceId, type Act2GalleryNineVariant,
  type Act2JokePartId, type Act2StoryRuntimeState, type OlmedoPaperId,
} from '../data/act2Scenes';
import { RIFT_PRESSURE_MAX } from '../data/crucibleMutators';
import { ensureCrucibleState } from './crucibleRuntime';
import { describeWeaponMemory, getWeaponMemoryEntry, recordWeaponLandmark } from './weaponMemorySystem';

export * from '../data/act2Scenes';

export type Act2MemorySnapshot = Pick<NarrativeMemory, 'facts' | 'fallenAllies' | 'restedNames' | 'act1GateSacrificedAllyId'>;

export interface NadirRecruitmentResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'already_joined';
  readonly lines: readonly Act2DialogueLine[];
  readonly factId: StoryFactId;
}

export interface KorvusConfessionResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'already_resolved';
  readonly answer: 'two_tap_yes' | 'silence_no';
  readonly weaponId: WeaponId;
  readonly lines: readonly Act2DialogueLine[];
  readonly weaponMemoryLines: readonly string[];
  readonly recordedLandmarkCount: number;
}

export interface GalleryNineResolutionResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'already_resolved' | 'joke_incomplete';
  readonly outcome?: 'rested' | 'finished';
  readonly variant?: Act2GalleryNineVariant;
  readonly factId?: StoryFactId;
  readonly lines: readonly Act2DialogueLine[];
}

export interface Act2FireDecisionResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly' | 'already_resolved' | 'missing_olmedo_papers' | 'well_not_defended' | 'weapon_upgraded_in_act';
  readonly choice?: Act2FireChoiceId;
  readonly factId?: StoryFactId;
  readonly lines: readonly Act2DialogueLine[];
  readonly opensLastGuardEnding: boolean;
  readonly darkAmarraStreets: number;
  readonly strongerWhisperingWeapons: boolean;
}

export interface FirstEchoAct2ReplyResult {
  readonly ok: boolean;
  readonly reason?: 'client_readonly';
  readonly repliesCount: number;
  readonly echoFedNow: boolean;
  readonly riftPressure: number;
  readonly line: Act2DialogueLine;
}

export function createAct2StoryRuntimeState(): Act2StoryRuntimeState {
  return {
    nadirRecruited: false, korvusPromptActive: false, korvusPromptTimerSec: 0, korvusOutcome: null, korvusWeaponId: null,
    jokePartsFound: [], galleryNineOutcome: null, galleryNineVariant: null, olmedoPapersFound: [],
    yieldTableFound: false, weaponUpgradedInAct2: false, brineWellDefended: false, fireDecision: null,
    firstEchoLineSpoken: false, echoRepliesInAct2: 0, emittedLines: [],
  };
}

export function ensureAct2StoryState(world: World): Act2StoryRuntimeState {
  return (world.runtime.act2Story ??= createAct2StoryRuntimeState());
}

function pushLines(world: World, st: Act2StoryRuntimeState, beat: string, lines: readonly Act2DialogueLine[], factId?: StoryFactId): void {
  for (const line of lines) st.emittedLines.push(line);
  world.bus.emit('act2StoryBeat', { beat, lineCount: lines.length, ...(factId ? { factId } : {}) });
}

/** 1. Nadir recruitment («No subo a torres. Todo lo demás, sí.» -> `act2.nadir.joined`). */
export function triggerNadirRecruitment(world: World, storage?: RunSaveStorageLike | null): NadirRecruitmentResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [], factId: 'act2.nadir.joined' };
  const st = ensureAct2StoryState(world);
  if (st.nadirRecruited) return { ok: false, reason: 'already_joined', lines: [], factId: 'act2.nadir.joined' };
  const mem = getNarrativeMemory(storage);
  const lines: Act2DialogueLine[] = [NADIR_RECRUITMENT_SCENE.coverLine];
  if (hasStoryFact(mem, 'act1.lia.rested')) lines.push(NADIR_RECRUITMENT_SCENE.liaRestedLine);
  else if (hasStoryFact(mem, 'act1.lia.finished')) lines.push(NADIR_RECRUITMENT_SCENE.liaFinishedLine);
  lines.push(NADIR_RECRUITMENT_SCENE.joinLine);
  st.nadirRecruited = true;
  recordStoryFact(world, 'act2.nadir.joined', storage);
  pushLines(world, st, 'nadir_joined', lines, 'act2.nadir.joined');
  return { ok: true, lines, factId: 'act2.nadir.joined' };
}

/** 2a. Begins Korvus's weapon-voice confession at the open crucible hatch. */
export function startKorvusConfession(world: World, storage?: RunSaveStorageLike | null): readonly Act2DialogueLine[] {
  if (world.netRole === 'client') return [];
  const st = ensureAct2StoryState(world);
  if (st.korvusOutcome !== null) return [];
  const weaponId = world.player.activeWeapon;
  st.korvusPromptActive = true;
  st.korvusPromptTimerSec = KORVUS_CONFESSION_SCENE.promptTimeoutSec;
  st.korvusWeaponId = weaponId;
  const memLines = describeWeaponMemory(weaponId, storage);
  const lines: Act2DialogueLine[] = [
    ...KORVUS_CONFESSION_SCENE.opening,
    memLines.length > 0 ? KORVUS_CONFESSION_SCENE.weaponMemoryPrefix : KORVUS_CONFESSION_SCENE.weaponMemoryEmptyLine,
  ];
  pushLines(world, st, 'korvus_confession_open', lines);
  return lines;
}

/** 2b. Resolves Korvus's confession via two-tap yes or silence no, linking to `weaponMemorySystem`. */
export function resolveKorvusConfession(
  world: World,
  answer: 'two_tap_yes' | 'silence_no',
  storage?: RunSaveStorageLike | null,
): KorvusConfessionResult {
  const weaponId = world.runtime.act2Story?.korvusWeaponId ?? world.player.activeWeapon;
  if (world.netRole === 'client') {
    return { ok: false, reason: 'client_readonly', answer, weaponId, lines: [], weaponMemoryLines: [], recordedLandmarkCount: 0 };
  }
  const st = ensureAct2StoryState(world);
  if (st.korvusOutcome !== null) {
    return {
      ok: false, reason: 'already_resolved', answer, weaponId, lines: [],
      weaponMemoryLines: describeWeaponMemory(weaponId, storage),
      recordedLandmarkCount: getWeaponMemoryEntry(weaponId, storage).landmarks.length,
    };
  }
  st.korvusPromptActive = false;
  st.korvusPromptTimerSec = 0;
  st.korvusOutcome = answer;
  st.korvusWeaponId = weaponId;
  recordWeaponLandmark(world, 'crisol_compuerta', storage, weaponId);
  const memoryLines = describeWeaponMemory(weaponId, storage);
  const lines: Act2DialogueLine[] = [answer === 'two_tap_yes' ? KORVUS_CONFESSION_SCENE.twoTapYesLine : KORVUS_CONFESSION_SCENE.silenceNoLine];
  pushLines(world, st, `korvus_confession_${answer}`, lines);
  return {
    ok: true, answer, weaponId, lines, weaponMemoryLines: memoryLines,
    recordedLandmarkCount: getWeaponMemoryEntry(weaponId, storage).landmarks.length,
  };
}

/** 3a. Collects one of the 3 parts of Teo & Rian's joke; all 3 record `act2.joke.found`. */
export function collectAct2JokePart(world: World, partId: Act2JokePartId, storage?: RunSaveStorageLike | null) {
  const text = ACT2_JOKE_PARTS[partId];
  if (world.netRole === 'client') return { collected: false, totalParts: 0, jokeComplete: false, text };
  const st = ensureAct2StoryState(world);
  const already = st.jokePartsFound.includes(partId);
  if (!already) st.jokePartsFound.push(partId);
  const complete = ACT2_JOKE_PART_IDS.every((id) => st.jokePartsFound.includes(id));
  if (complete) recordStoryFact(world, 'act2.joke.found', storage);
  return { collected: !already, totalParts: st.jokePartsFound.length, jokeComplete: complete, text };
}

/** Pure resolver for which voice delivers the joke at Galería Nueve (Teo alive / Teo echo / Mara paper). */
export function resolveGalleryNineVariant(memory: Act2MemorySnapshot): Act2GalleryNineVariant {
  const teoDiedAtGate =
    (hasStoryFact(memory, 'act1.gate.sacrificed') && memory.act1GateSacrificedAllyId === 'teo') ||
    memory.fallenAllies.includes('teo');
  if (!teoDiedAtGate) return 'teo_alive';
  return memory.restedNames.includes('teo') ? 'mara_paper' : 'teo_echo';
}

/** 3b. Resolves Galería Nueve Choir: tell full joke (`act2.rian.rested`) or finish (`act2.rian.finished`). */
export function resolveGalleryNineChoir(
  world: World,
  action: 'tell_joke' | 'finish',
  storage?: RunSaveStorageLike | null,
  memoryOverride?: Act2MemorySnapshot,
): GalleryNineResolutionResult {
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [] };
  const st = ensureAct2StoryState(world);
  if (st.galleryNineOutcome !== null) return { ok: false, reason: 'already_resolved', lines: [] };
  const mem = memoryOverride ?? getNarrativeMemory(storage);

  if (action === 'finish') {
    const lines: Act2DialogueLine[] = [GALLERY_NINE_CHOIR_SCENE.finishLine];
    st.galleryNineOutcome = 'finished';
    recordStoryFact(world, 'act2.rian.finished', storage);
    pushLines(world, st, 'gallery_nine_finished', lines, 'act2.rian.finished');
    return { ok: true, outcome: 'finished', factId: 'act2.rian.finished', lines };
  }

  const jokeComplete = hasStoryFact(mem, 'act2.joke.found') || ACT2_JOKE_PART_IDS.every((id) => st.jokePartsFound.includes(id));
  if (!jokeComplete) {
    return { ok: false, reason: 'joke_incomplete', lines: [GALLERY_NINE_CHOIR_SCENE.choirOpening, GALLERY_NINE_CHOIR_SCENE.choirHold] };
  }

  const variant = resolveGalleryNineVariant(mem);
  const lines: Act2DialogueLine[] = [GALLERY_NINE_CHOIR_SCENE.choirOpening];
  if (variant === 'teo_alive') {
    lines.push(GALLERY_NINE_CHOIR_SCENE.teoCall, GALLERY_NINE_CHOIR_SCENE.choirHold);
    for (const j of GALLERY_NINE_CHOIR_SCENE.fullJokeLines) lines.push({ speaker: 'teo', breath: 'R', text: j });
  } else if (variant === 'teo_echo') {
    lines.push(GALLERY_NINE_CHOIR_SCENE.choirHold);
    for (const j of GALLERY_NINE_CHOIR_SCENE.fullJokeLines) lines.push({ speaker: 'teo', breath: 'S', text: j });
  } else {
    lines.push(GALLERY_NINE_CHOIR_SCENE.choirHold, GALLERY_NINE_CHOIR_SCENE.maraBadReadingIntro);
  }
  lines.push(GALLERY_NINE_CHOIR_SCENE.singleLaughBeat, GALLERY_NINE_CHOIR_SCENE.maraRecognition);

  st.galleryNineOutcome = 'rested';
  st.galleryNineVariant = variant;
  recordStoryFact(world, 'act2.rian.rested', storage);
  pushLines(world, st, `gallery_nine_rested_${variant}`, lines, 'act2.rian.rested');
  return { ok: true, outcome: 'rested', variant, factId: 'act2.rian.rested', lines };
}

/** 4. Olmedo's 3 brine-well papers, Yield Table (`act2.yield.found`), & no-upgrade-in-act tracking. */
export function collectOlmedoPaper(world: World, paperId: OlmedoPaperId) {
  const text = OLMEDO_BRINE_WELL_PAPERS[paperId];
  if (world.netRole === 'client') return { collected: false, totalPapers: 0, allFound: false, text };
  const st = ensureAct2StoryState(world);
  const already = st.olmedoPapersFound.includes(paperId);
  if (!already) st.olmedoPapersFound.push(paperId);
  return { collected: !already, totalPapers: st.olmedoPapersFound.length, allFound: hasCollectedAllOlmedoPapers(world), text };
}

export function hasCollectedAllOlmedoPapers(world: World): boolean {
  const found = world.runtime.act2Story?.olmedoPapersFound;
  return Boolean(found && OLMEDO_PAPER_IDS.every((id) => found.includes(id)));
}

export function collectAct2YieldTable(world: World, storage?: RunSaveStorageLike | null) {
  if (world.netRole === 'client') return { ok: false, text: ACT2_YIELD_TABLE_TEXT };
  ensureAct2StoryState(world).yieldTableFound = true;
  recordStoryFact(world, 'act2.yield.found', storage);
  world.bus.emit('act2StoryBeat', { beat: 'yield_table_found', lineCount: 1, factId: 'act2.yield.found' });
  return { ok: true, text: ACT2_YIELD_TABLE_TEXT };
}

export function markAct2WeaponUpgraded(world: World): void {
  if (world.netRole !== 'client') ensureAct2StoryState(world).weaponUpgradedInAct2 = true;
}

export function markBrineWellDefended(world: World): void {
  if (world.netRole !== 'client') ensureAct2StoryState(world).brineWellDefended = true;
}

export function canChooseRekindleForge(world: World): boolean {
  const st = world.runtime.act2Story;
  return Boolean(st && hasCollectedAllOlmedoPapers(world) && st.brineWellDefended && !st.weaponUpgradedInAct2);
}

/** 5. La decisión: El fuego (`burning` / `doused` / `rekindled`). */
export function resolveAct2FireDecision(world: World, choice: Act2FireChoiceId, storage?: RunSaveStorageLike | null): Act2FireDecisionResult {
  const empty = { opensLastGuardEnding: false, darkAmarraStreets: 0, strongerWhisperingWeapons: false };
  if (world.netRole === 'client') return { ok: false, reason: 'client_readonly', lines: [], ...empty };
  const st = ensureAct2StoryState(world);
  if (st.fireDecision !== null) return { ok: false, reason: 'already_resolved', lines: [], ...empty };
  if (choice === 'rekindled') {
    if (!hasCollectedAllOlmedoPapers(world)) return { ok: false, reason: 'missing_olmedo_papers', lines: [], ...empty };
    if (!st.brineWellDefended) return { ok: false, reason: 'well_not_defended', lines: [], ...empty };
    if (st.weaponUpgradedInAct2) return { ok: false, reason: 'weapon_upgraded_in_act', lines: [], ...empty };
  }
  const def = ACT2_FIRE_DECISION_OPTIONS[choice];
  st.fireDecision = choice;
  recordStoryFact(world, def.factId, storage);
  const lines: Act2DialogueLine[] = [def.korvusLine];
  pushLines(world, st, `fire_decision_${choice}`, lines, def.factId);
  return {
    ok: true, choice, factId: def.factId, lines,
    opensLastGuardEnding: def.opensLastGuardEnding,
    darkAmarraStreets: def.darkAmarraStreets,
    strongerWhisperingWeapons: def.strongerWhisperingWeapons,
  };
}

/** 6. First Echo Act 2 pre-boss line & reply counter (`act2.echo.fed` at 2 replies). */
export function triggerFirstEchoAct2Line(world: World): Act2DialogueLine | null {
  if (world.netRole === 'client') return null;
  const st = ensureAct2StoryState(world);
  if (st.firstEchoLineSpoken) return null;
  st.firstEchoLineSpoken = true;
  pushLines(world, st, 'first_echo_pre_boss', [FIRST_ECHO_ACT2_SCENE.fixedPreBossLine]);
  return FIRST_ECHO_ACT2_SCENE.fixedPreBossLine;
}

export function answerFirstEchoAct2(world: World, storage?: RunSaveStorageLike | null): FirstEchoAct2ReplyResult {
  if (world.netRole === 'client') {
    return { ok: false, reason: 'client_readonly', repliesCount: 0, echoFedNow: false, riftPressure: 0, line: FIRST_ECHO_ACT2_SCENE.firstReplyAck };
  }
  const st = ensureAct2StoryState(world);
  st.echoRepliesInAct2 += 1;
  const crucible = ensureCrucibleState(world, storage);
  const nextPressure = Math.min(RIFT_PRESSURE_MAX, crucible.riftPressure + 1);
  crucible.riftPressure = nextPressure;
  const save = getCachedWorldSaveV2(storage);
  if (nextPressure > (save.riftPressure ?? 0)) updateCachedWorldSaveV2({ ...save, riftPressure: nextPressure }, storage);
  const mem = getNarrativeMemory(storage);
  if (nextPressure > mem.highestRiftPressureSeen) updateNarrativeMemory({ highestRiftPressureSeen: nextPressure }, storage);
  const fedNow = st.echoRepliesInAct2 >= FIRST_ECHO_ACT2_SCENE.repliesRequiredForFed;
  const line = fedNow ? FIRST_ECHO_ACT2_SCENE.secondReplyFedLine : FIRST_ECHO_ACT2_SCENE.firstReplyAck;
  if (fedNow) recordStoryFact(world, 'act2.echo.fed', storage);
  pushLines(world, st, fedNow ? 'first_echo_fed' : 'first_echo_reply', [line], fedNow ? 'act2.echo.fed' : undefined);
  return { ok: true, repliesCount: st.echoRepliesInAct2, echoFedNow: fedNow, riftPressure: nextPressure, line };
}

/** Per-frame tick: silence after timeout counts as declining Korvus's confession («Callar cuenta»). */
export function updateAct2StorySystem(world: World, dt: number, storage?: RunSaveStorageLike | null): void {
  const st = world.runtime.act2Story;
  if (!st || dt <= 0 || world.netRole === 'client') return;
  if (st.korvusPromptActive && st.korvusOutcome === null) {
    st.korvusPromptTimerSec -= dt;
    if (st.korvusPromptTimerSec <= 0) resolveKorvusConfession(world, 'silence_no', storage);
  }
}
