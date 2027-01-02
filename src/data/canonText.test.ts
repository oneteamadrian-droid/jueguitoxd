/**
 * Mechanical part of docs/lore/CANON.md: rules a regular expression can check without false positives.
 * Tone, breath and facts still need a person.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ARENA_BOSS_CATALOG } from './arenaBosses';
import { BOSS_CATALOG } from './bosses';
import { CAMPAIGN_ACTS } from './campaignActs';
import { CAMPAIGN_CROSSROADS } from './campaignWorldLore';
import { HUB_NPCS, HUB_RESIDENTS } from './hubNpcs';
import { NARRATIVE_EVENTS } from './narrativeEvents';
import { RADIO_COMMS } from './radioCommsCatalog';
import { REACTIVE_EVENTS } from './reactiveEvents';
import { REYES_NOTEBOOK_PAGES } from './reyesNotebook';
import { ACT1_ROLL_CALL_SCENE, MARAS_TABLE_OPENING_SCENE, POST_DEATH_WAKEUP_SCENE } from './scenes';
import { YHARA_TEXTS } from './yhara';
import { ANUDADO_CALLOUTS } from './mareaRanks';
import { DEPOSITO_ASSAULTS, DEPOSITO_LINES, FALSE_VOICE } from './deposito';
import { ANHEL_LINES, TOWER_LINES } from './breakingPoints';
import { DUEL_LINES } from './duelRoom';
import { DIFFICULTY_MODE_LIST } from './difficultyModes';
import { ACT1_FOOTLOCKER_STATIC_TEXTS } from './act1Footlocker';
import { ACT1_STORY_PROMPTS, ACT1_STORY_TEXTS } from './act1StoryRooms';
import { ACT1_MONTES_SPOKEN_LINES, CENTINELA_SPOKEN_LINES } from './act1CentinelaData';
import { AMARRA_SCENES_ALL_TEXTS, AMARRA_SCENES_SPOKEN_LINES } from './amarraScenes';
import { ACT2_SCENES_ALL_TEXTS, ACT2_SCENES_SPOKEN_LINES, OLMEDO_BOSS_SPOKEN_LINES } from './act2Scenes';
import { DEBT_LINES, QUEUE_LINES } from './allianceScenes';
import { ACT3_SCENES_ALL_TEXTS, ACT3_SCENES_SPOKEN_LINES, SOVEREIGN_BOSS_SPOKEN_LINES } from './act3Scenes';
import { ACT4_SCENES_ALL_TEXTS, ACT4_SCENES_SPOKEN_LINES, ADA_BOSS_SPOKEN_LINES } from './act4Scenes';
import { ACT5_SCENES_ALL_TEXTS, ACT5_SCENES_SPOKEN_LINES, VOSS_BOSS_SPOKEN_LINES } from './act5Scenes';
import { ENDINGS_ALL_TEXTS, ENDINGS_SPOKEN_LINES } from './endings';
import { EPILOGUE_ALL_TEXTS, EPILOGUE_SPOKEN_LINES } from './epilogue';
import { CAMPAIGN_ROUTE_TEXTS } from '../core/narrative/campaignRoutes';

type Line = readonly [where: string, text: string];

/** Every string under a catalog entry, labelled with its path. Ids and colours never match the rules below. */
function strings(where: string, value: unknown): Line[] {
  if (typeof value === 'string') return [[where, value]];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => strings(`${where}.${key}`, child));
}

const bossTaunts: Line[] = [
  ...[...BOSS_CATALOG, ...ARENA_BOSS_CATALOG].flatMap((b) => strings(b.id, b.phaseTaunts)),
  ...CENTINELA_SPOKEN_LINES.map((line, i): Line => [`centinela_narrative.${i}`, line]),
  ...ACT1_MONTES_SPOKEN_LINES.map((line, i): Line => [`montes_ending.${i}`, line]),
  ...OLMEDO_BOSS_SPOKEN_LINES.map((line, i): Line => [`olmedo_narrative.${i}`, line]),
  ...SOVEREIGN_BOSS_SPOKEN_LINES.map((line, i): Line => [`sovereign_narrative.${i}`, line]),
  ...ADA_BOSS_SPOKEN_LINES.map((line, i): Line => [`ada_narrative.${i}`, line]),
  ...VOSS_BOSS_SPOKEN_LINES.map((line, i): Line => [`voss_narrative.${i}`, line]),
];
const spoken: Line[] = [
  ...RADIO_COMMS.map((c): Line => [c.id, c.text]),
  ...HUB_NPCS.flatMap((n) => strings(n.id, n.dialogues)),
  ...HUB_RESIDENTS.flatMap((r) => [...strings(`${r.id}.default`, r.defaultLine), ...strings(`${r.id}.reactive`, r.reactiveLines)]),
  ...AMARRA_SCENES_SPOKEN_LINES.map((line, i): Line => [`amarra_scenes.${i}`, line]),
  ...ACT2_SCENES_SPOKEN_LINES.map((line, i): Line => [`act2_scenes.${i}`, line]),
  ...ACT3_SCENES_SPOKEN_LINES.map((line, i): Line => [`act3_scenes.${i}`, line]),
  ...ACT4_SCENES_SPOKEN_LINES.map((line, i): Line => [`act4_scenes.${i}`, line]),
  ...ACT5_SCENES_SPOKEN_LINES.map((line, i): Line => [`act5_scenes.${i}`, line]),
  ...CAMPAIGN_ROUTE_TEXTS.map((line, i): Line => [`campaign_routes.${i}`, line]),
  ...ENDINGS_SPOKEN_LINES.map((line, i): Line => [`endings.${i}`, line]),
  ...EPILOGUE_SPOKEN_LINES.map((line, i): Line => [`epilogue.${i}`, line]),
  ...bossTaunts,
  ...ANUDADO_CALLOUTS.map((line, i): Line => [`anudado.${i}`, line]),
  ...strings('duelo', DUEL_LINES),
  ...strings('story_rooms', ACT1_STORY_TEXTS),
  ...strings('breaking_points', [TOWER_LINES, ANHEL_LINES]),
  ...strings('alliance', [QUEUE_LINES, DEBT_LINES, DEPOSITO_LINES, DEPOSITO_ASSAULTS.map((a) => a.order), FALSE_VOICE]),
];
const allText: Line[] = [
  ...spoken,
  ...strings('story_prompts', ACT1_STORY_PROMPTS),
  ...strings('hub', HUB_NPCS),
  ...strings('hub_residents', HUB_RESIDENTS),
  ...strings('amarra_scenes_all', AMARRA_SCENES_ALL_TEXTS),
  ...strings('act2_scenes_all', ACT2_SCENES_ALL_TEXTS),
  ...strings('act3_scenes_all', ACT3_SCENES_ALL_TEXTS),
  ...strings('act4_scenes_all', ACT4_SCENES_ALL_TEXTS),
  ...strings('act5_scenes_all', ACT5_SCENES_ALL_TEXTS),
  ...strings('endings_all', ENDINGS_ALL_TEXTS),
  ...strings('epilogue_all', EPILOGUE_ALL_TEXTS),
  ...strings('scenes', [MARAS_TABLE_OPENING_SCENE, POST_DEATH_WAKEUP_SCENE, ACT1_ROLL_CALL_SCENE]),
  ...strings('acts', CAMPAIGN_ACTS),
  ...strings('oaths', CAMPAIGN_CROSSROADS),
  ...strings('events', [NARRATIVE_EVENTS, REACTIVE_EVENTS]),
  ...strings('reyes_notebook', REYES_NOTEBOOK_PAGES),
  ...strings('yhara', YHARA_TEXTS),
  ...strings('difficulty_modes', DIFFICULTY_MODE_LIST),
  ...strings('act1_footlocker', ACT1_FOOTLOCKER_STATIC_TEXTS),
];

const GENDERED_ADDRESS = /bienvenid[oa]s?|(?<!\p{L})(?:sol[oa] tú|tú sol[oa]|ven(?:\.\.\.)? sol[oa])(?!\p{L})/iu;
/** «dieciséis» and «veintiséis» end like a verb; «caos» ends like an imperative. */
const VOSOTROS = /(?<!\p{L})(?!dieciséis|veintiséis)(?:vosotr[oa]s|vuestr[oa]s?|sois|\p{L}+[áé]is|\p{L}{3,}aos)(?!\p{L})/iu;
const DESIGN_JARGON = /(?<!\p{L})(?:builds?|procs?|endgame|hub|tokens?)(?!\p{L})/iu;

function assertNone(lines: readonly Line[], rule: RegExp): void {
  assert.deepEqual(lines.filter(([, text]) => rule.test(text)), []);
}

test('canon rules catch the old lines and spare innocent words', () => {
  assert.match('Bienvenido a la guerra real', GENDERED_ADDRESS);
  assert.match('Ven... solo.', GENDERED_ADDRESS);
  assert.doesNotMatch('Prométeme solo una cosa', GENDERED_ADDRESS);
  assert.match('o caeréis en el Tramo IV', VOSOTROS);
  assert.match('¡CENTINELAS, ALINEAOS!', VOSOTROS);
  assert.doesNotMatch('Dieciséis camas en el caos', VOSOTROS);
});

test('no text assumes the gender of the player or uses vosotros', () => {
  assertNone(allText, GENDERED_ADDRESS);
  assertNone(allText, VOSOTROS);
});

test('characters never use design jargon and bosses never shout in capitals', () => {
  assertNone(spoken, DESIGN_JARGON);
  assertNone(bossTaunts, /\p{Lu}{4,}/u);
});

test('the lies of the Echo stop at act 2', () => {
  const lies = RADIO_COMMS.filter((c) => c.speaker === 'echo' && c.trigger === 'echo_signal');
  assert.ok(lies.length > 0);
  for (const c of lies) assert.ok((c.act ?? c.maxAct ?? Infinity) <= 2, c.id);
});
