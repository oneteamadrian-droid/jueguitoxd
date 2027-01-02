import assert from 'node:assert/strict';
import test from 'node:test';
import { CAMPAIGN_ACTS } from '../../data/campaignActs';
import { LEAD_LINES } from '../../data/guestLines';
import { ACT2_STORY_SCRIPT } from '../../systems/story/act2StoryBeats';
import { ACT3_STORY_SCRIPT } from '../../systems/story/act3StoryBeats';
import { ACT4_STORY_SCRIPT } from '../../systems/story/act4StoryBeats';
import { ACT5_STORY_SCRIPT } from '../../systems/story/act5StoryBeats';
import { INTERLUDE_SCRIPTS } from '../../systems/story/interludeBeats';
import { ROOM_BEATS } from '../../systems/story/roomBeats';
import { answererOf, getStoryMarkers } from '../../systems/story/storyBeatDriver';
import type { StoryMarker } from '../../systems/story/storyBeatTypes';
import { getStageNow } from '../narrative/sceneDirector';
import { getStageFrame } from '../narrative/stagedScenes';
import { isStoryTalking, queueStoryLines } from '../../systems/story/storyLinePlayer';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { TwoMachines } from '../coopRig/twoMachines.testkit';
import { recordStoryFact, type StoryFactId } from '../narrative/storyFacts';
import { createDefaultWorldSaveV2, getNarrativeMemory, resetWorldSaveV2CacheForTest } from '../save/worldSaveStore';
import { skipCurrentScene } from './controllerScenes';
import type { ControllerState } from './controllerState';
import { enterWorldRegionInController } from './controllerWorldRegion';

const ROADS_WALKED: readonly StoryFactId[] = ['inter.diques.done', 'inter.cal.done', 'inter.pozo.done'];
const stateOf = (rig: TwoMachines): ControllerState => (rig.host.ctrl as unknown as { state: ControllerState }).state;

const openAct = async (actId: string, roads = ROADS_WALKED): Promise<TwoMachines> => {
  const rig = await TwoMachines.open('HISTORIA', { host: (m) => { resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(100)); for (const f of roads) recordStoryFact(m.ctrl.world, f); } });
  rig.tap('host', 'Escape');
  rig.host.ctrl.launchExpeditionFromHub(actId);
  rig.steps(6);
  assert.ok(rig.host.ctrl.fsm.is('playing'), `${actId} starts`);
  return rig;
};

/** Nobody left to fight, nobody gets hurt, and whatever had to be said has been said. */
const settle = (rig: TwoMachines): void => {
  const { world } = rig.host.ctrl;
  const quiet = (): void => {
    const active = getActiveWorldRegion(world)!;
    active.state.activeEncounterZoneId = null;
    for (const z of active.sector.encounterZones) if (!active.state.clearedZoneIds.includes(z.zoneId)) active.state.clearedZoneIds.push(z.zoneId);
    world.enemies.length = world.hazards.length = 0;
    for (const p of world.players) { p.hp = p.maxHp; p.invulnTimer = 30; }
  };
  for (let i = 0; i < 300; i++) {
    quiet();
    // Nor for a scene to end: it is skipped, and its questions are left without an answer.
    if (getStageNow(world)) skipCurrentScene(rig.host.ctrl);
    rig.step();
    if (i > 8 && !isStoryTalking(world) && world.encounter.bossTauntTimer <= 0) return;
    // Nobody waits for the subtitles here.
    world.encounter.bossTauntTimer = Math.min(world.encounter.bossTauntTimer, 0.02);
  }
};
const put = (rig: TwoMachines, slot: number, x: number, y: number): void => {
  Object.assign(rig.host.ctrl.world.getPlayerBySlot(slot)!, { x, y, prevX: x, prevY: y, vx: 0, vy: 0 });
};
const nameOf = (m: StoryMarker): string => `${m.beatId}:${m.choiceId ?? ''}`;

const use = (rig: TwoMachines, who: 'host' | 'guest', m: StoryMarker): void => {
  put(rig, who === 'host' ? 0 : 1, m.x, m.y);
  put(rig, who === 'host' ? 1 : 0, m.x + 260, m.y);
  rig.steps(3);
  if (m.kind === 'collect') rig.steps(44);
  else if (m.kind === 'hold') rig.hold(who, 'KeyE', Math.ceil(((m.holdSec ?? 1.5) + 0.2) * 60));
  else for (let i = 0; i < 2; i++) rig.tap(who, 'KeyE', 6);
};

/** A scene that has started is the same one on both machines, with the same people in the same place. */
const sameScene = (rig: TwoMachines, at: string): string | null => {
  const key = getStageNow(rig.host.ctrl.world)?.key;
  if (!key) return null;
  rig.steps(8);
  const frame = getStageFrame(rig.host.ctrl.world)!;
  const far = rig.guest((g) => {
    const f = tools.getStageFrame(g.ctrl.world);
    return f && { key: f.key, cast: f.cast.map((c) => ({ id: c.id, x: c.x, y: c.y })) };
  }, null);
  assert.equal(far?.key, key, `${at}: the guest sees the scene`);
  for (const c of frame.cast) {
    const other: { x: number; y: number } | undefined = far!.cast.find((q: { id: string }) => q.id === c.id);
    assert.ok(other && Math.hypot(other.x - c.x, other.y - c.y) < 40, `${at}: ${c.id} where the host has them`);
  }
  return key;
};

/** Goes through every room of the map that is being played, with the guest first at every mark. */
function walkScenes(rig: TwoMachines, played: Map<string, string>, said: Set<string>, staged: Set<string>): void {
  const look = (at: string): void => {
    const key = sameScene(rig, at);
    if (key) staged.add(key);
  };
  const { ctrl } = rig.host;
  const { world } = ctrl;
  const region = getActiveWorldRegion(world)!.region;
  for (const sector of region.sectors) {
    enterWorldRegionInController(ctrl, stateOf(rig), region.regionId, sector.id);
    let still = 0;
    for (let round = 0; round < 40; round++) {
      settle(rig);
      const marks = getStoryMarkers(world).filter((m) => !m.locked && !played.has(nameOf(m)));
      // Some scenes come by themselves, one after the other.
      if (marks.length === 0) {
        if (++still > 6) break;
        continue;
      }
      const [m] = marks;
      const at = `${sector.id}, ${nameOf(m)}`;
      const seen = rig.guest((g, name) => tools.getStoryMarkers(g.ctrl.world).find((k) => `${k.beatId}:${k.choiceId ?? ''}` === name)?.label ?? null, nameOf(m));
      assert.equal(seen, m.label, `${at}: the guest sees the mark`);
      if (m.figure) assert.ok(rig.guest((g, id) => tools.getStoryFigures(g.ctrl.world).some((f) => f.id === id), m.figure), `${at}: and whoever is there`);
      const before = JSON.stringify(getNarrativeMemory());
      use(rig, 'guest', m);
      played.set(nameOf(m), m.answeredBy);
      const gone = !getStoryMarkers(world).some((k) => nameOf(k) === nameOf(m));
      if (m.answeredBy === 'anyone') {
        assert.ok(gone, `${at}: a work is done by whoever is there`);
        look(at);
        continue;
      }
      assert.ok(!gone, `${at}: it goes on waiting for Tres`);
      assert.equal(JSON.stringify(getNarrativeMemory()), before, `${at}: and nothing is written`);
      assert.ok(ctrl.fsm.is('playing'));
      const line = m.answeredBy === 'road' ? LEAD_LINES.road : LEAD_LINES.answer;
      if (rig.guest((g, text) => { let found = false; g.ctrl.world.floatingTexts.forEachActive((t) => { found ||= t.text === text; }); return found; }, line)) said.add(line);
      if (m.answeredBy === 'answer' && marks.some((o) => o !== m && o.beatId === m.beatId)) continue;
      if (m.answeredBy === 'road') continue;
      use(rig, 'host', m);
      assert.ok(!getStoryMarkers(world).some((k) => nameOf(k) === nameOf(m)), `${at}: and Tres can`);
      look(at);
    }
  }
}

const PLAYED = [
  ...CAMPAIGN_ACTS.map((act) => ({ actId: act.id, roads: ROADS_WALKED })),
  // The three places between acts come before the act when their road has not been walked.
  ...(['act_3_veil', 'act_4_ashes', 'act_5_throne'] as const).map((actId, i) => ({ actId, roads: ROADS_WALKED.filter((_, at) => at !== i) })),
];

test('Every scene of the game: the guest sees it all, does the work, and what decides is for Tres', async () => {
  const said = new Set<string>();
  const staged = new Set<string>();
  const played = new Map<string, string>();
  for (const { actId, roads } of PLAYED) {
    const rig = await openAct(actId, roads);
    try {
      walkScenes(rig, played, said, staged);
    } finally {
      await rig.close();
    }
  }
  assert.deepEqual([...said].sort(), [LEAD_LINES.answer, LEAD_LINES.road].sort(), 'the game says whose it is');
  for (const key of ['nadir_joins', 'korvus_confesses', 'mara_confession', 'anhel_joins', 'veyra_parley', 'third_post', 'km9_confession']) assert.ok(staged.has(key), `${key} is seen by both · ${[...staged].join()}`);
  const whose = (beat: string): string | undefined => [...played].find(([k]) => k.startsWith(beat))?.[1];
  for (const beat of ['nadir', 'rastro:', 'voz:', 'descent_bell', 'descent_brake_1']) assert.equal(whose(beat), 'anyone', beat);
  for (const beat of ['gallery_nine', 'goran_leal', 'warning_', 'seren_list', 'lamp']) assert.equal(whose(beat), 'answer', beat);
  for (const beat of ['return_home']) assert.equal(whose(beat), 'road', beat);
});

test('The guest reads who is talking, and not only what they say', async () => {
  const rig = await openAct('act_2_crisol');
  try {
    queueStoryLines(rig.host.ctrl.world, [{ speaker: 'korvus', text: 'El hierro se acuerda.' }]);
    rig.steps(12);
    const voice = rig.guest((m) => m.ctrl.getSnapshot().storyVoice);
    assert.deepEqual(voice, rig.host.ctrl.getSnapshot().storyVoice);
    assert.equal(voice?.name, 'Korvus');
  } finally {
    await rig.close();
  }
});

test('Whatever offers two answers is for Tres, and who is an exception is written here', () => {
  const beats = [ACT2_STORY_SCRIPT, ACT3_STORY_SCRIPT, ACT4_STORY_SCRIPT, ACT5_STORY_SCRIPT, ...INTERLUDE_SCRIPTS].flatMap((script) => script.beats).concat(ROOM_BEATS);
  const kind = (id: string): string => id.replace(/^(voz|rastro):[a-z_]+/, '$1').replace(/^interlude_[a-z]+/, 'interlude').replace(/_\d$/, '');
  // The queue of the furnace has one answer with two labels: whoever has to leave a medkit never sees the other.
  const many = beats.filter((b) => b.knock || (b.choices?.length ?? 0) > 1);
  assert.deepEqual([...new Set(many.filter((b) => answererOf(b) === 'anyone').map((b) => kind(b.id)))].sort(), ['cal:mesa', 'furnace_queue', 'rastro:3', 'voz', 'voz:nombre']);
  const one = beats.filter((b) => !b.knock && b.choices?.length === 1);
  assert.deepEqual([...new Set(one.filter((b) => answererOf(b) !== 'anyone').map((b) => kind(b.id)))].sort(), ['ending_door', 'ending_let_stay', 'ending_read', 'ending_sit', 'ending_stay', 'ending_stop', 'interlude:onward', 'return_home', 'valve_bypass']);
  assert.deepEqual([...new Set(one.filter((b) => answererOf(b) === 'anyone').map((b) => kind(b.id)))].sort(), ['deposito_tower', 'descent_bell', 'descent_brake', 'ishune', 'winch']);
});
