/**
 * Post-Centinela Living Amarra State, One-Time Bell, Bed 7 Sequence & Reactive Bark Resolution:
 * - Pure deterministic evaluator (`evaluateAmarraLivingState`) over `NarrativeMemory`.
 * - One-time iron bell (`onEnterAmarraAfterExpedition`): rings strictly once after Act 1 boss defeat.
 * - Bed 7 ("La cama que nadie asignó"): appears once post-Centinela (`bedCount: 7 -> 6`), triggers
 *   music-fade + scripted `bed_7` somatic fear beat, and NEVER writes to `memory.facts`!
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import {
  evaluateAct1RouteSeeds,
  type Act1RouteSeeds,
} from '../core/narrative/campaignRoutes';
import type { NarrativeMemory } from '../core/narrative/narrativeMemory';
import { hasStoryFact, doesRestAllow, matchesStoryFacts } from '../core/narrative/storyFacts';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { World } from '../core/World';
import {
  AMARRA_POST_CENTINELA_VIGNETTES,
  BED7_SCENE_ALLY_SACRIFICED,
  BED7_SCENE_DEFAULT,
  type AmarraVignetteDef,
  type Bed7SceneDescriptor,
} from '../data/amarraScenes';
import {
  HUB_NPC_MAP,
  HUB_RESIDENT_MAP,
  type HubReactiveLine,
  type HubResidentId,
} from '../data/hubNpcs';
import type { FallenAllyId, SquadAllyId } from '../data/squadAllies';
import { triggerSomaticFearBeat, type SomaticFearBeatKind } from './somaticFearSystem';

export type AmarraQuarterState = 'default' | 'lit_laundry' | 'untouched_laundry';
export type AmarraBrunState = 'absent' | 'desk' | 'sealed_crate';
export type AmarraIlsaSquareState = 'absent' | 'postman_letter' | 'mila_asking' | 'present';

export interface AmarraLivingState {
  readonly postCentinela: boolean;
  readonly bellShouldRingNow: boolean;
  readonly bellRung: boolean;
  readonly bedCount: 6 | 7;
  readonly bed7HasAllyTag: boolean;
  readonly bed7SacrificedAllyId: SquadAllyId | null;
  readonly quarterState: AmarraQuarterState;
  readonly brunState: AmarraBrunState;
  readonly ilsaSquareState: AmarraIlsaSquareState;
  readonly candelaGreets: boolean;
  readonly reyesNotebookVisible: boolean;
  readonly serenArrivedWithSuitcases: boolean;
  readonly montesWallPencilNote: boolean;
  readonly civilianWallNamesAdded: boolean;
  readonly kidsHelmetJoyActive: boolean;
  readonly ilsaCheats: boolean;
  readonly routeSeeds: Act1RouteSeeds;
}

export interface AmarraEntryResult {
  readonly ringBellNow: boolean;
  readonly state: AmarraLivingState;
}

export interface Bed7InteractionResult {
  readonly triggered: boolean;
  readonly hadAllyTag: boolean;
  readonly sacrificedAllyId: SquadAllyId | null;
  readonly scene: Bed7SceneDescriptor | null;
  readonly musicFadeToSilence: boolean;
  readonly somaticFearBeat: SomaticFearBeatKind | null;
  readonly nextState: AmarraLivingState;
}

export type AmarraMemorySlice = Pick<
  NarrativeMemory,
  | 'facts'
  | 'fallenAllies'
  | 'restedNames'
  | 'act1GateSacrificedAllyId'
  | 'activeRouteId'
  | 'amarraBellRung'
  | 'amarraBed7Seen'
>;

export type AmarraDialogueMemorySlice = Pick<
  NarrativeMemory,
  'facts' | 'fallenAllies' | 'act1GateSacrificedAllyId'
> & Partial<Pick<NarrativeMemory, 'restedNames'>>;

export function isSquadAllyLostInMemory(
  memory: Pick<NarrativeMemory, 'fallenAllies' | 'act1GateSacrificedAllyId'>,
  allyId: FallenAllyId,
): boolean {
  return memory.fallenAllies.includes(allyId) || memory.act1GateSacrificedAllyId === allyId;
}

function resolveSacrificedAllyId(
  memory: Pick<NarrativeMemory, 'facts' | 'fallenAllies' | 'act1GateSacrificedAllyId'>,
): SquadAllyId | null {
  if (!hasStoryFact(memory, 'act1.gate.sacrificed')) return null;
  if (memory.act1GateSacrificedAllyId === 'ilsa' || memory.act1GateSacrificedAllyId === 'teo') {
    return memory.act1GateSacrificedAllyId;
  }
  if (memory.fallenAllies.includes('ilsa')) return 'ilsa';
  if (memory.fallenAllies.includes('teo')) return 'teo';
  return null;
}

function resolveQuarterState(memory: Pick<NarrativeMemory, 'facts'>): AmarraQuarterState {
  if (hasStoryFact(memory, 'act1.gate.sacrificed') || hasStoryFact(memory, 'act1.gate.batteries')) {
    return 'lit_laundry';
  }
  if (hasStoryFact(memory, 'act1.gate.preserved')) {
    return 'untouched_laundry';
  }
  return 'default';
}

function resolveBrunState(memory: Pick<NarrativeMemory, 'facts'>): AmarraBrunState {
  if (hasStoryFact(memory, 'act1.brun.saved')) return 'desk';
  if (hasStoryFact(memory, 'act1.brun.lure')) return 'sealed_crate';
  return 'absent';
}

function resolveIlsaSquareState(
  memory: Pick<NarrativeMemory, 'facts' | 'fallenAllies' | 'act1GateSacrificedAllyId'>,
  postCentinela: boolean,
): AmarraIlsaSquareState {
  if (isSquadAllyLostInMemory(memory, 'ilsa')) return 'mila_asking';
  if (hasStoryFact(memory, 'act1.ilsa.letter.read')) return 'postman_letter';
  return postCentinela ? 'present' : 'absent';
}

/**
 * Pure deterministic evaluator of Living Amarra from `NarrativeMemory`.
 * Drives art props (`amarraPropsLayer`), physical Hub stations, Name Wall, and Act 2 route seeds.
 */
export function evaluateAmarraLivingState(memory: AmarraMemorySlice): AmarraLivingState {
  const postCentinela = hasStoryFact(memory, 'act1.boss.defeated');
  const bellRung = Boolean(memory.amarraBellRung);
  const bellShouldRingNow = postCentinela && !bellRung;
  const bedCount: 6 | 7 = postCentinela && !memory.amarraBed7Seen ? 7 : 6;
  const bed7HasAllyTag = hasStoryFact(memory, 'act1.gate.sacrificed');
  const bed7SacrificedAllyId = resolveSacrificedAllyId(memory);
  const ilsaLost = isSquadAllyLostInMemory(memory, 'ilsa');

  return {
    postCentinela,
    bellShouldRingNow,
    bellRung,
    bedCount,
    bed7HasAllyTag,
    bed7SacrificedAllyId,
    quarterState: resolveQuarterState(memory),
    brunState: resolveBrunState(memory),
    ilsaSquareState: resolveIlsaSquareState(memory, postCentinela),
    candelaGreets: !hasStoryFact(memory, 'act1.gate.preserved'),
    reyesNotebookVisible: hasStoryFact(memory, 'act1.reyes.fallen'),
    serenArrivedWithSuitcases: postCentinela,
    montesWallPencilNote: hasStoryFact(memory, 'act1.montes.relieved'),
    civilianWallNamesAdded: hasStoryFact(memory, 'act1.gate.preserved'),
    kidsHelmetJoyActive: true,
    ilsaCheats: !ilsaLost,
    routeSeeds: evaluateAct1RouteSeeds(memory),
  };
}

/**
 * Called when Tres returns to Amarra after an expedition.
 * Rings the iron bell strictly once on the first return after defeating the Centinela.
 */
export function onEnterAmarraAfterExpedition(
  storage?: RunSaveStorageLike | null,
): AmarraEntryResult {
  const beforeMemory = getNarrativeMemory(storage);
  const beforeState = evaluateAmarraLivingState(beforeMemory);
  if (!beforeState.bellShouldRingNow) {
    return { ringBellNow: false, state: beforeState };
  }
  const updated = updateNarrativeMemory({ amarraBellRung: true }, storage);
  return {
    ringBellNow: true,
    state: evaluateAmarraLivingState(updated),
  };
}

/**
 * Runs «La cama que nadie asignó» (Bed 7) once on the first return after Centinela:
 * - Marks ONLY `amarraBed7Seen = true` (NEVER writes to `memory.facts`!).
 * - Returns the canonical scene descriptor + music-fade & somatic fear (`bed_7`) cues.
 * - If a live `world` is provided, fires `triggerSomaticFearBeat(world, 'bed_7')` immediately.
 */
export function interactWithAmarraBed7(
  storage?: RunSaveStorageLike | null,
  world?: World | null,
): Bed7InteractionResult {
  const memory = getNarrativeMemory(storage);
  const state = evaluateAmarraLivingState(memory);
  if (state.bedCount !== 7) {
    return {
      triggered: false,
      hadAllyTag: false,
      sacrificedAllyId: null,
      scene: null,
      musicFadeToSilence: false,
      somaticFearBeat: null,
      nextState: state,
    };
  }

  const scene = state.bed7HasAllyTag ? BED7_SCENE_ALLY_SACRIFICED : BED7_SCENE_DEFAULT;
  const updated = updateNarrativeMemory({ amarraBed7Seen: true }, storage);
  if (world) {
    triggerSomaticFearBeat(world, 'bed_7');
  }
  return {
    triggered: true,
    hadAllyTag: state.bed7HasAllyTag,
    sacrificedAllyId: state.bed7SacrificedAllyId,
    scene,
    musicFadeToSilence: true,
    somaticFearBeat: 'bed_7',
    nextState: evaluateAmarraLivingState(updated),
  };
}

/** Selects the highest-priority reactive dialogue line matching `NarrativeMemory` facts and ally fate. */
export function selectReactiveHubLine(
  lines: readonly HubReactiveLine[] | undefined,
  memory: AmarraDialogueMemorySlice,
): HubReactiveLine | null {
  if (!lines || lines.length === 0) return null;
  let best: HubReactiveLine | null = null;
  for (const line of lines) {
    if (!matchesStoryFacts(memory, line.requiresFacts, line.forbidsFacts)) continue;
    if (line.requiresAllyAlive && isSquadAllyLostInMemory(memory, line.requiresAllyAlive)) continue;
    if (line.requiresAllyLost && !isSquadAllyLostInMemory(memory, line.requiresAllyLost)) continue;
    if (!doesRestAllow(line, memory.restedNames)) continue;
    if (!best || line.priority > best.priority) best = line;
  }
  return best;
}

/** Resolves the highest-priority Act 1 reactive line for one of the 5 core Hub NPCs, or null if none matches. */
export function resolveCoreHubNpcReactiveLine(
  npcId: string,
  memory: AmarraDialogueMemorySlice,
): string | null {
  const npc = HUB_NPC_MAP[npcId];
  if (!npc) return null;
  return selectReactiveHubLine(npc.dialogues.reactiveLines, memory)?.text ?? null;
}

/** Resolves the active spoken line for an Amarra resident (`mara`, `brun`, `ilsa`, `teo`, `mila`, `candela`). */
export function resolveAmarraResidentLine(
  residentId: HubResidentId,
  memory: AmarraDialogueMemorySlice,
): string | null {
  const resident = HUB_RESIDENT_MAP[residentId];
  if (!resident) return null;
  if (resident.absentIfFacts && resident.absentIfFacts.some((fact) => hasStoryFact(memory, fact))) {
    return null;
  }
  if (resident.requiresAllyAlive && isSquadAllyLostInMemory(memory, resident.requiresAllyAlive)) {
    return null;
  }
  const reactive = selectReactiveHubLine(resident.reactiveLines, memory);
  return reactive ? reactive.text : resident.defaultLine;
}

/** Collects the active environmental vignettes currently visible in Living Amarra. */
export function getActiveAmarraVignettes(memory: AmarraMemorySlice): AmarraVignetteDef[] {
  const state = evaluateAmarraLivingState(memory);
  const out: AmarraVignetteDef[] = [];

  if (state.bellShouldRingNow) out.push(AMARRA_POST_CENTINELA_VIGNETTES.amarra_bell);
  if (state.quarterState === 'lit_laundry') out.push(AMARRA_POST_CENTINELA_VIGNETTES.quarter_lit_laundry);
  else if (state.quarterState === 'untouched_laundry') out.push(AMARRA_POST_CENTINELA_VIGNETTES.quarter_untouched_laundry);

  if (state.brunState === 'desk') out.push(AMARRA_POST_CENTINELA_VIGNETTES.brun_desk);
  else if (state.brunState === 'sealed_crate') out.push(AMARRA_POST_CENTINELA_VIGNETTES.brun_sealed_crate);

  if (state.ilsaSquareState === 'postman_letter') out.push(AMARRA_POST_CENTINELA_VIGNETTES.ilsa_postman_letter);
  else if (state.ilsaSquareState === 'mila_asking') out.push(AMARRA_POST_CENTINELA_VIGNETTES.mila_burnt_bread);

  out.push(
    state.candelaGreets
      ? AMARRA_POST_CENTINELA_VIGNETTES.candela_open_door
      : AMARRA_POST_CENTINELA_VIGNETTES.candela_refuses_greeting,
  );

  if (state.serenArrivedWithSuitcases) out.push(AMARRA_POST_CENTINELA_VIGNETTES.seren_two_suitcases);
  if (state.reyesNotebookVisible) out.push(AMARRA_POST_CENTINELA_VIGNETTES.reyes_notebook_red_ink);

  if (state.kidsHelmetJoyActive) {
    out.push(
      state.ilsaCheats
        ? AMARRA_POST_CENTINELA_VIGNETTES.kids_helmet_ilsa_cheats
        : AMARRA_POST_CENTINELA_VIGNETTES.kids_helmet_ball,
    );
  }
  return out;
}
