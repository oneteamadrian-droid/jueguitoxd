/** Act 4 ("Territorio de las Cenizas") scenes on the map: the three warnings, Goran Leal, kilometre nine and Los Nueve. */
import { isStagedSceneOn } from '../../core/narrative/sceneDirector';
import type { Vec2 } from '../../core/types';
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { ACT4_CENIZAS_ACT_ID, CENIZAS_REFUGE_IDS, isCenizasRegionId, resolveRefineryValveBypass } from '../../core/worldRegion/act4CenizasLoader';
import {
  ACT4_ECHO_WARNINGS, ACT4_WATCH_DECISION_OPTIONS, type Act4EchoWarningId, type Act4WatchChoiceId, type Act4WatchSoldierId,
  answerKm9Call, collectLosNueveMemory, ensureAct4StoryState, hasAllLosNueveMemories, LOS_NUEVE_SOLDIER_IDS, LOS_NUEVE_SOLDIERS,
  resolveAct4EchoWarning, resolveGoranLealEncounter, resolveLosNueveDecision, startLosNueveEncounter,
  triggerEchoRadioExplanation, triggerKaelThirdPostEntry, triggerKm9Confession,
} from '../act4StorySystem';
import { COMPANION_IDS, COMPANION_MARKS, COMPANIONS, type CompanionId } from '../../data/companions';
import { DEPOSITO_LINES, DEPOSITO_POSTS, DEPOSITO_ROOM, DEPOSITO_TOWER, FALSE_VOICE_ROOM } from '../../data/deposito';
import { answerYhara, askForTheTower, canAskForTheTower, isYharaAsking } from '../depositoBattle';
import { ANHEL_LINES, ASK_FOR_A_LIFE_SEC, TOWER_BREAK, TOWER_LINES } from '../../data/breakingPoints';
import { askAnhelToDim, isAnhelStanding, leaveAnhelWithThem, missingForHisTrust, whereAnhelStands } from '../anhelStand';
import { askNadirToHold, isTowerAnswerable, isWatchRelieved, relieveNadir, towerTrust, type TowerTrust } from '../towerBreak';
import { getLine } from '../lineSoldierTypes';
import { callCompanion, canPayCompanion, getCompanion, isCompanionWaiting, isFieldFull } from '../companions';
import type { ActStoryScript, StoryAnchor, StoryBeat, StoryChoice } from './storyBeatTypes';
import { isStoryTalking, type StoryLine } from './storyLinePlayer';
import { returnHomeBeat } from './storyHubReturn';

/** Somebody who waits in this refuge. With two already beside you, one of them takes the place. */
function waitingFor(id: CompanionId, sectorId: string, at: StoryAnchor): StoryBeat {
  const { name } = COMPANIONS[id];
  const costs = id === 'goran_leal' ? COMPANION_MARKS.toll : '';
  const locked: StoryChoice['locked'] = ({ world }) => (canPayCompanion(world, id) ? null : COMPANION_MARKS.noMedkit);
  return {
    id: `refuge_${id}`, sectorId, at, figure: id, answeredBy: 'answer',
    done: ({ world }) => !isCompanionWaiting(world, id),
    choices: [
      { id: 'join', label: COMPANION_MARKS.join(name) + costs, locked, hidden: ({ world }) => isFieldFull(world), run: (world) => callCompanion(world, id, null) },
      ...COMPANION_IDS.filter((other) => other !== id).map((other): StoryChoice => ({
        id: `swap_${other}`, label: COMPANION_MARKS.swap(name, COMPANIONS[other].name) + costs, locked,
        hidden: ({ world }) => !isFieldFull(world) || !getCompanion(world, other), run: (world) => callCompanion(world, id, other),
      })),
    ],
  };
}

/** Far enough from the post for the one who stops in front of it. */
const POST_PX = 102;
function besidePost(sector: WorldSectorIR, nodeId: string): Vec2 {
  const post = sector.interactables.find((n) => n.nodeId === nodeId)!;
  return { x: post.x - POST_PX, y: post.y + 8 };
}

const CHOIR_ZONE = 'cz_l2_refineria_coro';
const read = (text: string): readonly StoryLine[] => [{ speaker: 'narrator', text }];

/** The echo warns first; then the player decides whether to trust it. */
function warning(id: Act4EchoWarningId, sectorId: string, at: StoryAnchor, needsCalm = false): StoryBeat {
  const def = ACT4_ECHO_WARNINGS[id];
  const answer = (decision: 'believe' | 'ignore', label: string, summary: string): StoryChoice => ({
    id: decision,
    label: `${label}: ${summary.charAt(0).toLowerCase()}${summary.slice(1).replace(/\.$/, '')}`,
    run: (world) => void resolveAct4EchoWarning(world, id, decision),
  });
  return {
    id: `warning_${id}`,
    sectorId,
    at,
    done: ({ world, has }) =>
      ensureAct4StoryState(world).warningDecisions[id] !== undefined || has('act4.echo.believed') || has('act4.echo.ignored'),
    ready: ({ sectorCalm }) => !needsCalm || sectorCalm,
    opening: [def.warningLine],
    choices: [answer('believe', 'Creerle', def.believedSummary), answer('ignore', 'No hacerle caso', def.ignoredSummary)],
  };
}

const soldierMemory = (id: Act4WatchSoldierId, sectorId: string, at: StoryAnchor): StoryBeat => ({
  id: `memory_${id}`,
  sectorId,
  at,
  done: ({ world, has }) =>
    ensureAct4StoryState(world).collectedMemories.includes(id) ||
    has('act4.watch.relieved') || has('act4.watch.enlisted') || has('act4.watch.deceived'),
  collect: {
    label: `Algo de ${LOS_NUEVE_SOLDIERS[id].name}`,
    run: (world) => read(`${LOS_NUEVE_SOLDIERS[id].name}. ${collectLosNueveMemory(world, id).soldier.trueMemory}`),
  },
});

/** In the room every one of them hears his own, and the last word is the one of Anhel. */
const nameThem: StoryChoice['told'] = ([, anhel, ...after]) => ({
  seen: [...LOS_NUEVE_SOLDIER_IDS.flatMap((id) => read(`${LOS_NUEVE_SOLDIERS[id].name}. ${LOS_NUEVE_SOLDIERS[id].trueMemory}`)), anhel],
  heard: after,
});

const watch = (id: Act4WatchChoiceId): StoryChoice => ({
  id,
  label: ACT4_WATCH_DECISION_OPTIONS[id].label,
  ...(ACT4_WATCH_DECISION_OPTIONS[id].requiresAllEightMemories
    ? {
        locked: ({ world }) => {
          if (hasAllLosNueveMemories(world)) return null;
          const left = LOS_NUEVE_SOLDIER_IDS.length - ensureAct4StoryState(world).collectedMemories.length;
          return left === 1 ? 'falta un recuerdo' : `faltan ${left} recuerdos`;
        },
      }
    : {}),
  stage: `nine_${id}`,
  ...(id === 'relieved' ? { told: nameThem } : {}),
  run: (world) => void resolveLosNueveDecision(world, id),
});

const TOWER_TRUSTS: readonly TowerTrust[] = ['rested', 'unknown', 'finished'];
const RELIEVE_LABEL: Readonly<Record<TowerTrust, string>> = { rested: TOWER_LINES.knows, unknown: TOWER_LINES.relieve, finished: TOWER_LINES.doubts };
/** The same answer takes her longer to believe from one than from another. Only the one that is yours is on the floor. */
const relieveChoices: readonly StoryChoice[] = TOWER_TRUSTS.flatMap((trust) => [false, true].map((hasRelieved): StoryChoice => ({
  id: `relieve_${trust}${hasRelieved ? '_watch' : ''}`, label: RELIEVE_LABEL[trust],
  holdSec: TOWER_BREAK.reliefSec[trust] + (hasRelieved ? TOWER_BREAK.watchReliefSec : 0),
  hidden: () => towerTrust() !== trust || isWatchRelieved() !== hasRelieved,
  run: relieveNadir,
})));

export const ACT4_STORY_SCRIPT: ActStoryScript = {
  actId: ACT4_CENIZAS_ACT_ID,
  isRegion: isCenizasRegionId,
  emittedLines: (world) => ensureAct4StoryState(world).emittedLines,
  ownedNodeIds: ['cenizas_l1_echo_radio', 'cenizas_l2_valve_bypass', 'cenizas_l3_mariscal_leal', 'cenizas_l3_km9_post', 'cenizas_l4_los_nueve'],
  beats: [
    {
      id: 'third_post', sectorId: 'cenizas_r1_tercer_poste', at: { exact: (s) => besidePost(s, 'cenizas_r1_third_post') },
      done: ({ world }) => ensureAct4StoryState(world).kaelReachedThirdPost,
      collect: { label: 'Kael, delante del poste', run: (world) => void triggerKaelThirdPostEntry(world) },
      stage: 'third_post',
    },
    warning('refinery_valve2', 'cenizas_l1_trinchera_caidos', { nodeId: 'cenizas_l1_echo_radio' }),
    {
      id: 'radio_explanation', sectorId: 'cenizas_l1_trinchera_caidos', at: { nodeId: 'cenizas_l1_echo_radio' },
      done: ({ world }) => ensureAct4StoryState(world).echoExplainedRadio,
      ready: ({ world }) => ensureAct4StoryState(world).warningDecisions.refinery_valve2 !== undefined,
      collect: { label: 'Preguntarle cómo lo sabe', run: (world) => void triggerEchoRadioExplanation(world) },
    },
    {
      id: 'valve_bypass', answeredBy: 'answer', sectorId: 'cenizas_l2_refineria_plagada', at: { nodeId: 'cenizas_l2_valve_bypass' },
      done: ({ cleared }) => cleared(CHOIR_ZONE),
      ready: ({ world, memory }) =>
        world.runtime.worldRegion?.activeEncounterZoneId === null &&
        resolveRefineryValveBypass(memory, ensureAct4StoryState(world).bypassesChoir).bypassAvailable,
      choices: [{
        id: 'bypass', label: 'Rodear por el desvío, sin combate',
        run: (world) => {
          const wr = world.runtime.worldRegion;
          if (wr && !wr.clearedZoneIds.includes(CHOIR_ZONE)) {
            wr.clearedZoneIds.push(CHOIR_ZONE);
            wr.triggeredZoneIds.push(CHOIR_ZONE);
          }
        },
      }],
    },
    warning('marshal_bad_hand', 'cenizas_l2_refineria_plagada', { fx: 0.75, fy: 0.25 }, true),
    {
      id: 'goran_leal', sectorId: 'cenizas_l3_bastion_ceniza', at: { nodeId: 'cenizas_l3_mariscal_leal' }, waits: 'leal_parley',
      done: ({ world, has }) => ensureAct4StoryState(world).lealOutcome !== null || has('act4.leal.spared'),
      ready: ({ sectorCalm }) => sectorCalm,
      choices: [
        { id: 'parley', label: 'Goran Leal · Bajar el arma', stage: (world) => (ensureAct4StoryState(world).lealOutcome === 'spared' ? 'leal_parley' : null), run: (world) => void resolveGoranLealEncounter(world, 'parley_spare') },
        { id: 'fight', label: 'Goran Leal · Seguir apuntando', run: (world) => void resolveGoranLealEncounter(world, 'fight') },
      ],
    },
    {
      id: 'km9', sectorId: 'cenizas_l3_bastion_ceniza', at: { nodeId: 'cenizas_l3_km9_post' },
      done: ({ has }) => has('act4.kael.confessed'),
      ready: ({ sectorCalm }) => sectorCalm,
      collect: { label: 'Kael, junto al poste', run: (world) => void triggerKm9Confession(world) },
      stage: 'km9_confession',
      answer: (world, knocked) => void answerKm9Call(world, knocked),
    },
    {
      id: 'km9_answer', sectorId: 'cenizas_l3_bastion_ceniza', at: { nodeId: 'cenizas_l3_km9_post' },
      done: ({ world }) => !ensureAct4StoryState(world).km9CallOpen,
      ready: ({ world }) => !isStoryTalking(world),
      knock: { label: 'Dos golpes: era yo. Irse también contesta', run: (world) => void answerKm9Call(world, true) },
    },
    warning('fake_kael_voice', 'cenizas_r2_puesto_lluvia', { fx: 0.65, fy: 0.3 }),
    soldierMemory('ciro_vela', 'cenizas_l1_trinchera_caidos', { fx: 0.25, fy: 0.75 }),
    soldierMemory('ines_abarca', 'cenizas_l1_trinchera_caidos', { fx: 0.8, fy: 0.75 }),
    soldierMemory('dov_salcedo', 'cenizas_l2_refineria_plagada', { fx: 0.25, fy: 0.75 }),
    soldierMemory('marta_quiroga', 'cenizas_l3_bastion_ceniza', { fx: 0.2, fy: 0.75 }),
    soldierMemory('pavel_rios', 'cenizas_l3_bastion_ceniza', { fx: 0.8, fy: 0.75 }),
    soldierMemory('lucio_amaya', 'cenizas_r2_puesto_lluvia', { fx: 0.75, fy: 0.75 }),
    soldierMemory('noor_castell', 'cenizas_l4_crater_eclipse', { fx: 0.2, fy: 0.25 }),
    soldierMemory('julian_pena', 'cenizas_l4_crater_eclipse', { nodeId: 'cenizas_l4_memories_cache' }),
    {
      id: 'los_nueve', sectorId: 'cenizas_l4_crater_eclipse', at: { nodeId: 'cenizas_l4_los_nueve' },
      done: ({ world, has }) =>
        ensureAct4StoryState(world).watchEncounterStarted ||
        has('act4.watch.relieved') || has('act4.watch.enlisted') || has('act4.watch.deceived'),
      ready: ({ sectorCalm }) => sectorCalm,
      collect: { label: 'Ocho soldados formados', run: (world) => void startLosNueveEncounter(world) },
      stage: 'nine_open',
    },
    {
      id: 'los_nueve_decision', sectorId: 'cenizas_l4_crater_eclipse', at: { nodeId: 'cenizas_l4_los_nueve' },
      done: ({ world, has }) =>
        ensureAct4StoryState(world).watchDecision !== null ||
        has('act4.watch.relieved') || has('act4.watch.enlisted') || has('act4.watch.deceived'),
      ready: ({ world }) => ensureAct4StoryState(world).watchEncounterStarted && !isStagedSceneOn(world),
      waits: 'nine_open',
      choices: [watch('relieved'), watch('enlisted'), watch('deceived')],
    },
    ...CENIZAS_REFUGE_IDS.flatMap((refuge) => COMPANION_IDS.map((id, i) => waitingFor(id, refuge, { fx: 0.3 + i * 0.2, fy: 0.62 }))),
    {
      id: 'deposito_weapon', sectorId: DEPOSITO_ROOM, at: { exact: (s) => ({ x: DEPOSITO_POSTS.yhara.at[0] * s.tileSize, y: DEPOSITO_POSTS.yhara.at[1] * s.tileSize }) },
      done: ({ world }) => !isYharaAsking(world),
      choices: [
        { id: 'give', label: DEPOSITO_LINES.give, run: (world) => answerYhara(world, true) },
        { id: 'keep', label: DEPOSITO_LINES.keep, run: (world) => answerYhara(world, false) },
      ],
    },
    {
      id: 'deposito_tower', sectorId: DEPOSITO_ROOM, at: { exact: (s) => ({ x: DEPOSITO_TOWER[0] * s.tileSize, y: DEPOSITO_TOWER[1] * s.tileSize }), flat: true },
      done: ({ world }) => !canAskForTheTower(world),
      choices: [{ id: 'ask', label: DEPOSITO_LINES.towerAsk, run: askForTheTower }],
    },
    {
      id: 'deposito_tower_break', sectorId: DEPOSITO_ROOM, at: { exact: (_, world) => getLine(world)?.props.find((p) => p.kind === 'tower') ?? null, flat: true },
      done: ({ world }) => !isTowerAnswerable(world),
      choices: [...relieveChoices, { id: 'hold', label: TOWER_LINES.ask, holdSec: ASK_FOR_A_LIFE_SEC, run: askNadirToHold }],
    },
    {
      id: 'anhel_stand', sectorId: FALSE_VOICE_ROOM, at: { exact: (_, world) => whereAnhelStands(world), flat: true },
      done: ({ world }) => !isAnhelStanding(world),
      choices: [
        { id: 'dim', label: ANHEL_LINES.dim, locked: ({ memory }) => { const left = missingForHisTrust(memory); return left > 0 ? ANHEL_LINES.dimLocked(left) : null; }, run: askAnhelToDim },
        { id: 'leave', label: ANHEL_LINES.leave, holdSec: ASK_FOR_A_LIFE_SEC, run: leaveAnhelWithThem },
      ],
    },
    returnHomeBeat('cenizas_l6_deposito', 'cz_l6_ada_rivas'),
  ],
};
