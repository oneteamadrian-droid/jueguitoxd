/** Act 2 ("Crisol Profano") scenes on the map. What each one means lives in `act2StorySystem`; this says where and when. */
import type { World } from '../../core/World';
import { ACT2_CRUCIBLE_ACT_ID, isAct2CrucibleRegionId } from '../../core/worldRegion/act2CrucibleLoader';
import {
  ACT2_FIRE_DECISION_OPTIONS, type Act2FireChoiceId, type Act2JokePartId, type Act2StoryRuntimeState,
  answerFirstEchoAct2, canChooseRekindleForge, collectAct2JokePart, collectAct2YieldTable, collectOlmedoPaper,
  ensureAct2StoryState, FIRST_ECHO_ACT2_SCENE, KORVUS_CONFESSION_SCENE, markAct2WeaponUpgraded, markBrineWellDefended,
  type OlmedoPaperId, resolveAct2FireDecision, resolveGalleryNineChoir, resolveKorvusConfession, startKorvusConfession,
  triggerFirstEchoAct2Line, triggerNadirRecruitment,
} from '../act2StorySystem';
import { DESCENT_BELL, DESCENT_BRAKES, DESCENT_LINES, DESCENT_MARKS, DESCENT_RULES, DESCENT_TO, type DescentCell } from '../../data/descent';
import { addRegionMark, hasRegionMark } from '../../core/worldRegion/regionMarks';
import { QUEUE_LINES, QUEUE_ROOM, QUEUE_RULES } from '../../data/allianceScenes';
import { canJoinQueue, canPayQueue, doesQueueAskMedkit, joinQueue, queuePlace } from '../furnaceQueue';
import { callCage, canDecideFire, releaseBrake } from '../descent';
import type { ActStoryScript, StoryAnchor, StoryBeat, StoryBeatContext, StoryChoice } from './storyBeatTypes';
import { isStoryTalking, type StoryLine } from './storyLinePlayer';
import { returnHomeBeat } from './storyHubReturn';

const read = (text: string): readonly StoryLine[] => [{ speaker: 'narrator', text }];

const paper = (paperId: OlmedoPaperId, sectorId: string, at: StoryAnchor, afterZone?: string): StoryBeat => ({
  id: `olmedo_${paperId}`,
  sectorId,
  at,
  done: ({ world, has }) => ensureAct2StoryState(world).olmedoPapersFound.includes(paperId) || has('act2.forge.rekindled'),
  ready: ({ cleared }) => !afterZone || cleared(afterZone),
  collect: { label: 'Papel de Olmedo', run: (world) => read(collectOlmedoPaper(world, paperId).text) },
});

const joke = (partId: Act2JokePartId, sectorId: string, at: StoryAnchor): StoryBeat => ({
  id: `joke_${partId}`,
  sectorId,
  at,
  done: ({ world, has }) => ensureAct2StoryState(world).jokePartsFound.includes(partId) || has('act2.joke.found'),
  collect: { label: 'Algo escrito', run: (world) => read(collectAct2JokePart(world, partId).text) },
});

/** The queue of the furnace: your place is after the last one. What it costs is on the mark before you pay it. */
const standInQueue = (id: string, label: string, withMedkit: boolean): StoryChoice => ({
  id, label, run: joinQueue,
  hidden: ({ world }) => doesQueueAskMedkit(world) !== withMedkit,
  locked: ({ world }) => (canPayQueue(world) ? null : QUEUE_LINES.noMedkit),
});
const QUEUE_BEAT: StoryBeat = {
  id: 'furnace_queue', answeredBy: 'anyone', sectorId: QUEUE_ROOM, at: { exact: (s) => queuePlace(s, QUEUE_RULES.ahead), flat: true },
  done: ({ world }) => !canJoinQueue(world),
  choices: [standInQueue('join', QUEUE_LINES.join, false), standInQueue('join_medkit', QUEUE_LINES.joinWithMedkit, true)],
};

const FIRE_FACTS = ['act2.forge.burning', 'act2.forge.doused', 'act2.forge.rekindled'] as const;

const fire = (id: Act2FireChoiceId, hidden?: (ctx: StoryBeatContext) => boolean): StoryChoice => ({
  id,
  label: `El horno · ${ACT2_FIRE_DECISION_OPTIONS[id].label}`,
  ...(hidden ? { hidden } : {}),
  stage: `fire_${id}`,
  run: (world) => {
    const res = resolveAct2FireDecision(world, id);
    return res.ok ? read(ACT2_FIRE_DECISION_OPTIONS[id].summary) : [];
  },
});

const onCell = ([col, row]: DescentCell): StoryAnchor => ({ exact: (s) => ({ x: (col + 0.5) * s.tileSize, y: (row + 0.5) * s.tileSize }) });

/** The shaft of the furnace: what is used on its floors. What happens in them lives in `systems/descent.ts`. */
const DESCENT_BEATS: readonly StoryBeat[] = [
  ...DESCENT_BRAKES.map((cell, i): StoryBeat => ({
    id: `descent_brake_${i + 1}`, sectorId: 'descenso_p2', at: onCell(cell),
    done: ({ world }) => hasRegionMark(world.runtime.worldRegion, DESCENT_MARKS.brakes[i]),
    choices: [{ id: 'release', label: 'Soltar el freno', holdSec: DESCENT_RULES.brakeHoldSec, run: (world) => releaseBrake(world, i) }],
  })),
  {
    id: 'descent_bell', sectorId: 'descenso_p3', at: onCell(DESCENT_BELL),
    done: ({ world }) => (world.runtime.descent?.cageIn ?? -1) >= 0,
    choices: [{ id: 'call', label: 'Llamar a la jaula', run: callCage }],
  },
  {
    id: 'fire_door', sectorId: DESCENT_TO,
    done: ({ world }) => canDecideFire(world) || hasRegionMark(world.runtime.worldRegion, DESCENT_MARKS.told),
    ready: ({ world, has }) => !isStoryTalking(world) && !FIRE_FACTS.some(has),
    auto: (world) => {
      addRegionMark(world.runtime.worldRegion, DESCENT_MARKS.told);
      return DESCENT_LINES.fireDoor.map((text) => ({ speaker: 'korvus', text }));
    },
  },
];

/** Improving a weapon anywhere in the act closes the third way out for the forge. */
const weaponLevels = new WeakMap<World, { readonly of: Act2StoryRuntimeState; total: number }>();

function watchWeaponUpgrades(world: World): void {
  const of = ensureAct2StoryState(world);
  const total = Object.values(world.player.weaponLevels).reduce((sum, level) => sum + level, 0);
  const seen = weaponLevels.get(world);
  if (seen?.of === of && total > seen.total) markAct2WeaponUpgraded(world);
  if (seen?.of !== of || seen.total !== total) weaponLevels.set(world, { of, total });
}

export const ACT2_STORY_SCRIPT: ActStoryScript = {
  actId: ACT2_CRUCIBLE_ACT_ID,
  isRegion: isAct2CrucibleRegionId,
  // Where the Tide pit opened there is now a door in the wall behind it.
  ownedNodeIds: ['cr1_s6_tide_pit_portal'],
  emittedLines: (world) => ensureAct2StoryState(world).emittedLines,
  beats: [
    QUEUE_BEAT,
    {
      id: 'nadir', sectorId: 'ruined_courtyard', at: { fx: 0.5, fy: 0.45 }, stage: 'nadir_joins',
      done: ({ has, memory }) => has('act2.nadir.joined') || memory.fallenAllies.includes('nadir'),
      ready: ({ cleared }) => cleared('cr1_s2_west_plaza'),
      collect: { label: 'Nadir', run: (world) => void triggerNadirRecruitment(world) },
    },
    paper('paper_1', 'ruined_courtyard', { nodeId: 'cr1_s2_shrine' }),
    paper('paper_2', 'sunken_aqueduct', { nodeId: 'cr1_s3_wager_shrine' }),
    paper('paper_3', 'obsidian_bridge', { fx: 0.5, fy: 0.5 }, 'cr1_s7_bridge_ambush'),
    joke('joke_a', 'sunken_aqueduct', { fx: 0.78, fy: 0.3 }),
    joke('joke_b', 'slag_crossroads', { fx: 0.25, fy: 0.3 }),
    joke('joke_c', 'flooded_catacomb_entry', { fx: 0.2, fy: 0.75 }),
    {
      id: 'yield_table', sectorId: 'foundry_watch', at: { fx: 0.25, fy: 0.3 },
      done: ({ has }) => has('act2.yield.found'),
      collect: { label: 'Tabla de rendimiento', run: (world) => read(collectAct2YieldTable(world).text) },
    },
    {
      id: 'korvus', sectorId: 'foundry_watch', at: { nodeId: 'cr1_s4_camp_forge' },
      done: ({ world }) => ensureAct2StoryState(world).korvusOutcome !== null || ensureAct2StoryState(world).korvusPromptActive,
      ready: ({ sectorCalm }) => sectorCalm,
      collect: { label: 'Korvus, junto al crisol', run: (world) => void startKorvusConfession(world) },
      stage: 'korvus_confesses',
      answer: (world, knocked) => void resolveKorvusConfession(world, knocked ? 'two_tap_yes' : 'silence_no'),
    },
    {
      id: 'korvus_answer', sectorId: 'foundry_watch', at: { nodeId: 'cr1_s4_camp_forge' },
      done: ({ world }) => !ensureAct2StoryState(world).korvusPromptActive,
      knock: { label: 'Dos golpes: sí. Callar también contesta', run: (world) => void resolveKorvusConfession(world, 'two_tap_yes') },
    },
    {
      id: 'gallery_nine', sectorId: 'flooded_catacomb_entry', at: { fx: 0.5, fy: 0.42 },
      done: ({ has, world }) => has('act2.rian.rested') || has('act2.rian.finished') || ensureAct2StoryState(world).galleryNineOutcome !== null,
      ready: ({ cleared }) => cleared('cr1_s6_catacomb_guard'),
      waits: 'gallery_nine_joke',
      choices: [
        {
          id: 'tell_joke', label: 'Contar el chiste', stage: 'gallery_nine_joke',
          // An unfinished joke changes nothing: the choir answers and keeps waiting.
          run: (world) => {
            const res = resolveGalleryNineChoir(world, 'tell_joke');
            return res.ok ? [] : res.lines;
          },
        },
        { id: 'finish', label: 'Rematar el coro', stage: 'gallery_nine_finish', run: (world) => void resolveGalleryNineChoir(world, 'finish') },
      ],
    },
    {
      id: 'fire', sectorId: 'crucible_sanctum', at: { fx: 0.32, fy: 0.62 },
      done: ({ has, world }) =>
        FIRE_FACTS.some(has) || ensureAct2StoryState(world).fireDecision !== null,
      ready: ({ world }) => canDecideFire(world),
      waits: 'fire_burning',
      choices: [fire('burning'), fire('doused'), fire('rekindled', ({ world }) => !canChooseRekindleForge(world))],
    },
    {
      id: 'first_echo', sectorId: 'architect_forge_arena',
      done: ({ world }) => ensureAct2StoryState(world).firstEchoLineSpoken,
      auto: (world) => void triggerFirstEchoAct2Line(world),
    },
    {
      id: 'first_echo_answer', sectorId: 'architect_forge_arena', at: { fx: 0.5, fy: 0.9 },
      done: ({ world, has, cleared }) =>
        ensureAct2StoryState(world).echoRepliesInAct2 >= FIRST_ECHO_ACT2_SCENE.repliesRequiredForFed || has('act2.echo.fed') || cleared('cr1_s9_world_boss'),
      knock: { label: 'Contestar al eco con dos golpes', run: (world) => void answerFirstEchoAct2(world) },
    },
    ...DESCENT_BEATS,
    returnHomeBeat('architect_forge_arena', 'cr1_s9_world_boss'),
  ],
  onTick: ({ world, sectorId, sectorCalm }) => {
    const st = ensureAct2StoryState(world);
    watchWeaponUpgrades(world);
    if (!st.brineWellDefended && sectorId === 'sunken_aqueduct' && sectorCalm) markBrineWellDefended(world);
    // The time to answer starts when Korvus has finished asking.
    if (st.korvusPromptActive && isStoryTalking(world)) st.korvusPromptTimerSec = KORVUS_CONFESSION_SCENE.promptTimeoutSec;
  },
};
