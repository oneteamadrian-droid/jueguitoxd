/** Act 3 ("Ciudadela del Velo") scenes on the map, with the witnesses of Los Nueve Minutos. */
import type { World } from '../../core/World';
import { ACT3_CITADEL_ACT_ID, isAct3CitadelRegionId } from '../../core/worldRegion/act3CitadelLoader';
import {
  advanceAct3NineMinutesToDecisionWindow, type Act3NineMinutesRuntimeState, type Act3NineMinutesWitnessChoice,
  chooseNineMinutesWitness,
} from '../act3NineMinutesSystem';
import {
  ACT3_LIST_COPY_IDS, ACT3_NERA_DECISION_OPTIONS, type Act3ListCopyId, type Act3NeraChoiceId, collectAct3ListCopy,
  ensureAct3StoryState, FIRST_ECHO_MIRROR_SCENE, resolveFirstEchoMirror, resolveNeraDecision, resolveSerenVexList,
  resolveVeyraParley, startFirstEchoMirror, startNeraEncounter, triggerAct3FirstRoomEcho, triggerAnhelRecruitment,
  triggerMaraConfession, triggerRehearsedConversation, triggerWrongMemoryRoom,
} from '../act3StorySystem';
import { isStagedSceneOn } from '../../core/narrative/sceneDirector';
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { isDebtOn } from '../sahriDebt';
import type { ActStoryScript, StoryAnchor, StoryBeat, StoryChoice } from './storyBeatTypes';
import { isStoryTalking, queueStoryLines, type StoryLine } from './storyLinePlayer';
import { returnHomeBeat } from './storyHubReturn';

const LIVE_CONVERSATION_AFTER_ZONES = 3;
const read = (text: string): readonly StoryLine[] => [{ speaker: 'narrator', text }];

const listCopy = (copyId: Act3ListCopyId, label: string, sectorId: string, at: StoryAnchor): StoryBeat => ({
  id: `list_${copyId}`,
  sectorId,
  at,
  done: ({ world, has }) =>
    ensureAct3StoryState(world).listCopiesFound.includes(copyId) || has('act3.seren.told') || has('act3.seren.shielded'),
  collect: {
    label,
    run: (world) => {
      // The page first; Vex speaks only after both have been read.
      queueStoryLines(world, read(collectAct3ListCopy(world, copyId).text));
    },
  },
});

/** The room is wrong about the gate, and not about who was there. */
const whoWasLost = (world: World): string => {
  const { act1GateSacrificedAllyId, fallenAllies } = getNarrativeMemory();
  return `wrong_memory_${[act1GateSacrificedAllyId, ...fallenAllies].includes('ilsa') ? 'ilsa' : 'teo'}`;
};

const nera = (id: Act3NeraChoiceId): StoryChoice => ({
  id,
  label: ACT3_NERA_DECISION_OPTIONS[id].label,
  stage: `nera_${id}`,
  run: (world) => (resolveNeraDecision(world, id).ok ? read(ACT3_NERA_DECISION_OPTIONS[id].summary) : []),
});

const witness = (id: Act3NineMinutesWitnessChoice, label: string): StoryChoice => ({
  id, label, run: (world) => void chooseNineMinutesWitness(world, id, { finalizeNow: true }),
});

const nineMinutesSeen = new WeakMap<World, { readonly of: Act3NineMinutesRuntimeState; readonly phase: string }>();

/** Osvaldo's room keeps its own state; this puts its words on screen when that state moves. */
function followNineMinutes(world: World): void {
  const of = world.runtime.act3NineMinutes;
  if (!of) return;
  const before = nineMinutesSeen.get(world);
  const isNew = before?.of !== of;
  if (isNew || before.phase !== of.phase) {
    nineMinutesSeen.set(world, { of, phase: of.phase });
    if (of.phase === 'hopeful') queueStoryLines(world, [...of.hopefulLines, of.maraWatchLine]);
    if (of.phase === 'ended' && !isNew) queueStoryLines(world, [...(of.outcomeNote ? read(of.outcomeNote) : []), ...of.activeFailureLines]);
  } else if (of.phase === 'hopeful' && !isStoryTalking(world)) {
    advanceAct3NineMinutesToDecisionWindow(world);
  }
}

export const ACT3_STORY_SCRIPT: ActStoryScript = {
  actId: ACT3_CITADEL_ACT_ID,
  isRegion: isAct3CitadelRegionId,
  emittedLines: (world) => ensureAct3StoryState(world).emittedLines,
  beats: [
    {
      id: 'first_room_echo', sectorId: 'sanctum_threshold',
      done: ({ world }) => ensureAct3StoryState(world).firstRoomEchoChecked,
      auto: (world) => void triggerAct3FirstRoomEcho(world),
    },
    {
      id: 'rehearsal', sectorId: 'sanctum_threshold', at: { nodeId: 'vs2_v1_allied_npc' },
      done: ({ world }) => ensureAct3StoryState(world).rehearsedHeard,
      collect: { label: 'Voces en el pasillo', run: (world) => void triggerRehearsedConversation(world, 'rehearsal') },
    },
    {
      id: 'rehearsal_live',
      done: ({ world }) => ensureAct3StoryState(world).rehearsedLiveHeard,
      ready: ({ world, sectorCalm, sectorId }) =>
        ensureAct3StoryState(world).rehearsedHeard && sectorCalm && sectorId !== 'sanctum_threshold' &&
        (world.runtime.worldRegion?.clearedZoneIds.length ?? 0) >= LIVE_CONVERSATION_AFTER_ZONES,
      auto: (world) => void triggerRehearsedConversation(world, 'live'),
    },
    {
      id: 'wrong_memory', sectorId: 'capacitor_nave', at: { fx: 0.5, fy: 0.45 },
      done: ({ world }) => ensureAct3StoryState(world).wrongMemoryTriggered,
      ready: ({ sectorCalm, world }) => sectorCalm && !isDebtOn(world),
      collect: { label: 'Una compuerta que ya cruzaste', run: (world) => void triggerWrongMemoryRoom(world) },
      stage: whoWasLost,
    },
    {
      id: 'anhel', sectorId: 'relay_overlook', at: { fx: 0.3, fy: 0.6 }, stage: 'anhel_joins',
      done: ({ has, memory }) => has('act3.anhel.joined') || memory.fallenAllies.includes('anhel'),
      ready: ({ sectorCalm }) => sectorCalm,
      collect: { label: 'Un farol encendido', run: (world) => void triggerAnhelRecruitment(world) },
    },
    {
      id: 'veyra', sectorId: 'phase_cloister', at: { fx: 0.5, fy: 0.25 },
      done: ({ world, has }) => ensureAct3StoryState(world).veyraEncountered || has('act3.veyra.parley'),
      ready: ({ sectorCalm }) => sectorCalm,
      collect: { label: 'Veyra, sin el arma en alto', run: (world) => void resolveVeyraParley(world) },
      stage: 'veyra_parley',
    },
    {
      id: 'nine_minutes', sectorId: 'phase_cloister', at: { fx: 0.62, fy: 0.6 },
      done: ({ world }) => world.runtime.act3NineMinutes?.phase !== 'decision_window',
      choices: [
        witness('clear_room', 'Sacar a la gente'),
        witness('sit_with_osvaldo', 'Sentarte con Osvaldo'),
        witness('let_all_watch', 'Dejar que se queden'),
      ],
    },
    {
      id: 'mara_confession', sectorId: 'phase_cloister', at: { nodeId: 'vs2_v3_wager' },
      done: ({ has }) => has('act3.mara.confessed'),
      ready: ({ sectorCalm, world }) => {
        const nine = world.runtime.act3NineMinutes;
        return sectorCalm && (!nine || nine.completed || nine.phase === 'inactive');
      },
      collect: { label: 'Mara, que mira su reloj', run: (world) => void triggerMaraConfession(world) },
      stage: 'mara_confession',
    },
    {
      id: 'mirror', sectorId: 'static_promenade', at: { fx: 0.25, fy: 0.3 },
      done: ({ has, world }) =>
        has('act3.echo.revealed') || ensureAct3StoryState(world).echoMirrorOutcome !== null || ensureAct3StoryState(world).echoMirrorActive,
      ready: ({ sectorCalm, world }) => sectorCalm && !isDebtOn(world),
      collect: { label: 'Un espejo sin reflejo', run: (world) => void startFirstEchoMirror(world) },
      stage: 'first_echo_mirror',
      answer: (world, knocked) => void resolveFirstEchoMirror(world, knocked ? 'answer' : 'silence'),
    },
    {
      id: 'mirror_answer', sectorId: 'static_promenade', at: { fx: 0.25, fy: 0.3 },
      done: ({ world }) => !ensureAct3StoryState(world).echoMirrorActive,
      knock: { label: 'Dos golpes: sí. Callar también contesta', run: (world) => void resolveFirstEchoMirror(world, 'answer') },
    },
    listCopy('seren', 'Una lista con la letra de Seren', 'clockwork_vault_entry', { fx: 0.25, fy: 0.7 }),
    listCopy('vex', 'Un tablón con doble fondo', 'resonator_causeway', { fx: 0.8, fy: 0.3 }),
    {
      // Opens where the second copy turned up, whichever it was.
      id: 'seren_list', at: { fx: 0.4, fy: 0.6 },
      done: ({ has, world }) => has('act3.seren.told') || has('act3.seren.shielded') || ensureAct3StoryState(world).serenVexOutcome !== null,
      ready: ({ world, sectorId, sectorCalm }) =>
        sectorCalm && (sectorId === 'resonator_causeway' || sectorId === 'clockwork_vault_entry') &&
        ACT3_LIST_COPY_IDS.every((id) => ensureAct3StoryState(world).listCopiesFound.includes(id)),
      choices: [
        { id: 'tell', label: 'Contárselo a Seren', run: (world) => void resolveSerenVexList(world, 'tell') },
        { id: 'shield', label: 'Dejarla en el doble fondo', run: (world) => void resolveSerenVexList(world, 'shield') },
      ],
    },
    {
      id: 'nera', sectorId: 'resonator_causeway', at: { fx: 0.5, fy: 0.3 },
      done: ({ world, has }) =>
        ensureAct3StoryState(world).neraEncounterStarted || has('act3.nera.delivered') || has('act3.nera.rested') || has('act3.nera.severed'),
      ready: ({ sectorCalm }) => sectorCalm,
      collect: { label: 'Nera, bajo la cúpula', run: (world) => void startNeraEncounter(world) },
      stage: 'nera_opens',
    },
    {
      id: 'nera_decision', sectorId: 'resonator_causeway', at: { fx: 0.5, fy: 0.3 },
      done: ({ world, has }) =>
        ensureAct3StoryState(world).neraDecision !== null || has('act3.nera.delivered') || has('act3.nera.rested') || has('act3.nera.severed'),
      ready: ({ world }) => ensureAct3StoryState(world).neraEncounterStarted && !isStagedSceneOn(world),
      waits: 'nera_opens',
      choices: [nera('delivered'), nera('rested'), nera('severed')],
    },
    returnHomeBeat('sovereign_spire_arena', 'vs2_v8_aether_sovereign'),
  ],
  onTick: ({ world }) => {
    followNineMinutes(world);
    const st = ensureAct3StoryState(world);
    if (st.echoMirrorActive && isStoryTalking(world)) st.echoMirrorTimerSec = FIRST_ECHO_MIRROR_SCENE.promptTimeoutSec;
  },
};
