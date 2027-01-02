/** The scenes that are seen in the room, played with the real step of the game. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { launchExpeditionFromHub } from '../../core/controller/controllerHubActions';
import { bindSceneEvents, skipCurrentScene } from '../../core/controller/controllerScenes';
import { enterWorldRegionInController } from '../../core/controller/controllerWorldRegion';
import { getSceneSnapshot, getStageNow, handleSceneKnock, isSceneActive, isStageFreezing, stepShownStage, type StageNow } from '../../core/narrative/sceneDirector';
import { crowdedSpots, getStageFrame, requestStage, setStageHost, setStageStill, stagePlaceOf } from '../../core/narrative/stagedScenes';
import { firstShotOf, shotStatesOf, stageFrameAt } from '../../core/narrative/stageFrame';
import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import type { StoryFactId } from '../../core/narrative/storyFacts';
import { applyNetNarrativeSnapshot, buildNetNarrativeSnapshot } from '../../core/net/narrativeNetSync';
import { getNarrativeMemory, updateNarrativeMemory } from '../../core/save/worldSaveStore';
import { OLMEDO_PAPER_IDS } from '../../data/act2Scenes';
import type { CampaignActId } from '../../data/campaignActs';
import { STAGES, type StageStep } from '../../data/stages';
import { createEnemy } from '../../entities/Enemy';
import { addRegionMark } from '../../core/worldRegion/regionMarks';
import { DEBT_MARK } from '../../data/allianceScenes';
import { LOS_NUEVE_SOLDIER_IDS } from '../../data/act4Scenes';
import { ensureAct3StoryState } from '../act3StorySystem';
import { ensureAct4StoryState } from '../act4StorySystem';
import { collectOlmedoPaper } from '../act2StorySystem';
import { finishOlmedo, tryRecognizeOlmedo } from '../enemyAI/bosses/olmedoNarrativeAI';
import { finishAda, tryRecognizeAda } from '../enemyAI/bosses/adaNarrativeAI';
import { spawnRegionBoss } from '../regionActBoss';
import { getStoryMarkers } from './storyBeatDriver';
import type { StoryMarker } from './storyBeatTypes';
import { isStoryTalking } from './storyLinePlayer';
import { makeRig, place, region, tick, tickRaw, withFreshSaves, type Rig } from './storySceneRig.testkit';

interface Played {
  readonly key: string;
  readonly act: CampaignActId;
  readonly sector: string;
  /** Mark that starts it, `beat` or `beat:choice`. Without it, it starts by itself. */
  readonly mark?: string;
  readonly facts?: readonly StoryFactId[];
  /** Writes this. */
  readonly leaves?: StoryFactId;
  /** What has happened before in this outing. */
  readonly before?: (world: World) => void;
}

const neraIsThere = (world: World): void => void (ensureAct3StoryState(world).neraEncounterStarted = true);
const nineAreThere = (world: World): void => void Object.assign(ensureAct4StoryState(world), { watchEncounterStarted: true, collectedMemories: [...LOS_NUEVE_SOLDIER_IDS] });

const PLAYED: readonly Played[] = [
  { key: 'nadir_joins', act: 'act_2_crucible', sector: 'ruined_courtyard', mark: 'nadir', leaves: 'act2.nadir.joined' },
  { key: 'korvus_confesses', act: 'act_2_crucible', sector: 'foundry_watch', mark: 'korvus' },
  { key: 'gallery_nine_joke', act: 'act_2_crucible', sector: 'flooded_catacomb_entry', mark: 'gallery_nine:tell_joke', facts: ['act2.joke.found'], leaves: 'act2.rian.rested' },
  { key: 'gallery_nine_finish', act: 'act_2_crucible', sector: 'flooded_catacomb_entry', mark: 'gallery_nine:finish', leaves: 'act2.rian.finished' },
  { key: 'fire_burning', act: 'act_2_crucible', sector: 'crucible_sanctum', mark: 'fire:burning', facts: ['act2.descent.done'], leaves: 'act2.forge.burning' },
  { key: 'fire_doused', act: 'act_2_crucible', sector: 'crucible_sanctum', mark: 'fire:doused', facts: ['act2.descent.done'], leaves: 'act2.forge.doused' },
  { key: 'mara_confession', act: 'act_3_veil', sector: 'phase_cloister', mark: 'mara_confession', leaves: 'act3.mara.confessed' },
  { key: 'wrong_memory_teo', act: 'act_3_veil', sector: 'capacitor_nave', mark: 'wrong_memory' },
  { key: 'anhel_joins', act: 'act_3_veil', sector: 'relay_overlook', mark: 'anhel', leaves: 'act3.anhel.joined' },
  { key: 'veyra_parley', act: 'act_3_veil', sector: 'phase_cloister', mark: 'veyra' },
  { key: 'first_echo_mirror', act: 'act_3_veil', sector: 'static_promenade', mark: 'mirror', leaves: 'act3.echo.revealed' },
  { key: 'nera_opens', act: 'act_3_veil', sector: 'resonator_causeway', mark: 'nera' },
  ...(['delivered', 'rested', 'severed'] as const).map((id): Played => ({
    key: `nera_${id}`, act: 'act_3_veil', sector: 'resonator_causeway', mark: `nera_decision:${id}`, leaves: `act3.nera.${id}`, before: neraIsThere,
  })),
  { key: 'third_post', act: 'act_4_ashes', sector: 'cenizas_r1_tercer_poste', mark: 'third_post' },
  { key: 'leal_parley', act: 'act_4_ashes', sector: 'cenizas_l3_bastion_ceniza', mark: 'goran_leal:parley', leaves: 'act4.leal.spared' },
  { key: 'km9_confession', act: 'act_4_ashes', sector: 'cenizas_l3_bastion_ceniza', mark: 'km9', leaves: 'act4.kael.confessed' },
  { key: 'nine_open', act: 'act_4_ashes', sector: 'cenizas_l4_crater_eclipse', mark: 'los_nueve' },
  ...(['relieved', 'enlisted', 'deceived'] as const).map((id): Played => ({
    key: `nine_${id}`, act: 'act_4_ashes', sector: 'cenizas_l4_crater_eclipse', mark: `los_nueve_decision:${id}`, leaves: `act4.watch.${id}`, before: nineAreThere,
  })),
];
const LIMIT_SEC = { framing: 20, cinematic: 90 } as const;
const ROADS: readonly StoryFactId[] = ['inter.diques.done', 'inter.cal.done', 'inter.pozo.done'];

/** In the room, with its fights behind and the scene waiting. */
function enter(p: Pick<Played, 'act' | 'sector' | 'facts' | 'before'>, seed = 'STAGED'): Rig {
  const rig = makeRig(seed);
  bindSceneEvents(rig.ctrl, rig.state);
  updateNarrativeMemory({ facts: [...ROADS, ...(p.facts ?? [])] });
  launchExpeditionFromHub(rig.ctrl, rig.state, p.act);
  enterWorldRegionInController(rig.ctrl, rig.state, region(rig).state.regionId, p.sector);
  const { sector, state } = region(rig);
  state.clearedZoneIds.push(...sector.encounterZones.map((z) => z.zoneId));
  // The roof of the debt has already come down.
  addRegionMark(state, DEBT_MARK);
  p.before?.(rig.world);
  tick(rig, 0.2);
  return rig;
}

function start(rig: Rig, p: Played): StageNow {
  const [beat, choice] = (p.mark ?? '').split(':');
  for (let i = 0; i < 60 && !getStageNow(rig.world); i++) {
    const m = getStoryMarkers(rig.world).find((q) => q.beatId === beat && (!choice || q.choiceId === choice));
    if (m) place(rig, m.x, m.y);
    rig.ctrl.input.setVirtualInteract(Boolean(m && m.kind !== 'collect'));
    for (let k = 0; k < 15 && !getStageNow(rig.world); k++) tickRaw(rig);
  }
  rig.ctrl.input.setVirtualInteract(false);
  const now = getStageNow(rig.world);
  assert.equal(now?.key, p.key, `${p.key} starts · ${getStoryMarkers(rig.world).map((m) => m.beatId).join(', ')}`);
  return now!;
}

const bringEnemy = (rig: Rig): void => void rig.world.enemies.push(createEnemy(rig.world.allocId(), 'censor', { x: 200, y: 200 }, 1, rig.world.rng));

/** Seconds until the director lets go. */
function watch(rig: Rig, each?: () => void): number {
  let sec = 0;
  for (; isSceneActive(rig.world) && sec < 120; sec += 1 / 60) {
    each?.();
    tickRaw(rig);
  }
  return sec;
}

const WALKS = new Set(['x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'aimAngle', 'walkDistance']);
/** What a scene may not give nor take: everything of Tres but where he stands. */
function belongings(rig: Rig): unknown {
  const mine = Object.entries(rig.world.player).filter(([key]) => !WALKS.has(key));
  return JSON.parse(JSON.stringify({ mine, run: rig.state.session.runSeconds, rooms: rig.world.roomElapsedTime }));
}

const stepsOf = (script: readonly StageStep[]): readonly StageStep[] => script.flatMap((s) => ('ask' in s ? [s, ...stepsOf(s.yes), ...stepsOf(s.no)] : [s]));

test('every staged scene is complete: its shots, its cast and its rules', () => {
  for (const [key, def] of Object.entries(STAGES)) {
    const shots = Object.keys(def.shots);
    const steps = stepsOf(def.script);
    for (const s of steps) if (s.shot) assert.ok(shots.includes(s.shot), `${key}: shot ${s.shot}`);
    for (const shot of shots.slice(1)) assert.ok(steps.some((s) => s.shot === shot), `${key}: ${shot} is never seen`);
    if (def.rest) assert.ok(shots.includes(def.rest), `${key}: rest`);
    for (const state of shotStatesOf(def).values()) for (const id of state.cast.keys()) assert.ok(def.roles[id], `${key}: ${id} has no role`);
    if (def.kind === 'framing') assert.ok(!steps.some((s) => 'ask' in s), `${key}: a framing can be broken, so it asks nothing`);
    else assert.ok(def.tres, `${key}: Tres has a mark`);
    assert.ok(steps.some((s) => 'say' in s), `${key}: somebody talks`);
  }
});

test('the picture does not jump between shots, and with reduced motion nobody crosses it', () => {
  for (const [key, def] of Object.entries(STAGES)) {
    const shots = Object.keys(def.shots);
    for (let i = 1; i < shots.length; i++) {
      const before = stageFrameAt(def, { from: shots[i - 1], to: shots[i - 1], sec: 60, leaving: null });
      const after = stageFrameAt(def, { from: shots[i - 1], to: shots[i], sec: 0, leaving: null });
      assert.deepEqual({ ...after.camera }, { ...before.camera }, `${key}: camera into ${shots[i]}`);
      assert.ok(Math.abs(after.dark - before.dark) < 1e-9, `${key}: light into ${shots[i]}`);
      for (const c of after.cast) {
        const b = before.cast.find((q) => q.id === c.id)!;
        assert.ok(Math.hypot(b.x - c.x, b.y - c.y) < 1e-9, `${key}: ${c.id} into ${shots[i]}`);
      }
      const eye = stageFrameAt(def, { from: shots[0], to: shots[1], sec: 9, leaving: null }, 1, true).camera;
      for (const sec of [0, 0.4, 9]) {
        const quiet = stageFrameAt(def, { from: shots[i - 1], to: shots[i], sec, leaving: null }, 1, true);
        assert.deepEqual(quiet.camera, eye, `${key}: one camera`);
        assert.ok(quiet.cast.every((c) => c.pose !== 'move'), `${key}: nobody walks`);
      }
    }
  }
});

test('each scene is reached by playing, lasts what it may, and gives nor takes nothing', () => {
  for (const p of PLAYED) {
    withFreshSaves(() => {
      const rig = enter(p);
      const def = STAGES[p.key];
      const waiting = stagePlaceOf(rig.world, p.key);
      if (p.mark) assert.ok(waiting, `${p.key}: its people are there before`);
      start(rig, p);
      const had = belongings(rig);
      const spoken: string[] = [];
      let shot = '';
      const sec = watch(rig, () => {
        shot = getStageNow(rig.world)?.to ?? shot;
        const line = getSceneSnapshot(rig.world).currentLine?.text;
        if (line && line !== spoken.at(-1)) spoken.push(line);
        assert.ok((getStageFrame(rig.world)?.cast ?? []).every((c) => Number.isFinite(c.x) && Number.isFinite(c.y)));
      });
      assert.ok(sec <= LIMIT_SEC[def.kind], `${p.key}: ${sec.toFixed(1)} s`);
      const last = stepsOf(def.script).map((s) => s.shot).filter(Boolean).at(-1);
      assert.equal(shot, last, `${p.key}: it goes on to its end`);
      assert.ok(spoken.length > 0 && new Set(spoken).size === spoken.length, `${p.key}: no line twice`);
      if (def.kind === 'cinematic') assert.deepEqual(belongings(rig), had, `${p.key}: nothing ran below`);
      assert.ok(!isStageFreezing(rig.world));
      if (p.leaves) assert.ok(getNarrativeMemory().facts.includes(p.leaves), p.leaves);
      tick(rig, 1.5);
      for (let i = 0; i < 90; i++) stepShownStage(rig.world, 1 / 60);
      assert.equal(getStageNow(rig.world), null, `${p.key}: the light comes back`);
      assert.ok(!getStoryMarkers(rig.world).some((m) => m.beatId === p.mark?.split(':')[0]), `${p.key}: once`);
    }, ROADS);
  }
});

test('skipping at any moment leaves the same story as watching', () => {
  for (const p of PLAYED) {
    const facts = (after: number | null): readonly string[] => {
      let out: readonly string[] = [];
      withFreshSaves(() => {
        const rig = enter(p);
        start(rig, p);
        if (after !== null) {
          for (let t = 0; t < after && isSceneActive(rig.world); t += 1 / 60) tickRaw(rig);
          // A question is never skipped over: a second press is what stays silent.
          for (let i = 0; i < 2 && isSceneActive(rig.world); i++) skipCurrentScene(rig.ctrl);
        }
        watch(rig);
        out = [...getNarrativeMemory().facts, String(rig.world.runtime.act2Story?.korvusOutcome)].sort();
      }, ROADS);
      return out;
    };
    const whole = facts(null);
    for (const after of [0, 3.1, 9.7]) assert.deepEqual(facts(after), whole, `${p.key}: skipped at ${after} s`);
  }
});

test('the skip stops at a question, and the answer is the one that was given', () => {
  for (const answers of [true, false]) {
    withFreshSaves(() => {
      const p = PLAYED.find((q) => q.key === 'korvus_confesses')!;
      const rig = enter(p);
      start(rig, p);
      skipCurrentScene(rig.ctrl);
      assert.ok(getSceneSnapshot(rig.world).awaitingKnock, 'it waits for you');
      if (answers) assert.ok(handleSceneKnock(rig.world));
      watch(rig);
      assert.equal(rig.world.runtime.act2Story?.korvusOutcome, answers ? 'two_tap_yes' : 'silence_no');
    }, ROADS);
  }
});

test('no scene starts in a fight, and its words are heard as always', () => {
  const p = PLAYED[0];
  withFreshSaves(() => {
    const rig = enter(p);
    tick(rig, 0.5);
    bringEnemy(rig);
    assert.equal(requestStage(rig.world, { key: p.key, x: 800, y: 600, lines: [{ speaker: 'nadir', text: 'x' }] }), false);
    const m = getStoryMarkers(rig.world).find((q) => q.beatId === p.mark)!;
    place(rig, m.x, m.y);
    for (let i = 0; i < 90 && !isStoryTalking(rig.world); i++) tickRaw(rig);
    assert.ok(isStoryTalking(rig.world), 'subtitles');
    assert.equal(getStageNow(rig.world), null);
    assert.equal(stagePlaceOf(rig.world, p.key), null, 'and nobody stays behind as a statue');
  }, ROADS);
});

test('a framing lets go at once when the war comes in, and what was left is heard', () => {
  for (const how of ['enemy', 'far'] as const) {
    withFreshSaves(() => {
      const p = PLAYED[0];
      const rig = enter(p);
      start(rig, p);
      for (let i = 0; i < 30; i++) tickRaw(rig);
      if (how === 'enemy') bringEnemy(rig);
      else place(rig, rig.world.player.x < 900 ? 1500 : 200, 1000);
      tickRaw(rig);
      assert.ok(!isSceneActive(rig.world), how);
      assert.ok(isStoryTalking(rig.world), 'the rest of the words');
      assert.ok(getNarrativeMemory().facts.includes(p.leaves!), 'the story does not go back');
      for (let i = 0; i < 90; i++) tickRaw(rig);
      assert.ok(rig.world.runtime.companions?.field.some((c) => c.id === 'nadir'), 'and she comes all the same');
    }, ROADS);
  }
});

test('whoever joins you does it from where they stood, and is never seen twice', () => {
  withFreshSaves(() => {
    const p = PLAYED[0];
    const rig = enter(p);
    start(rig, p);
    watch(rig, () => assert.ok(!rig.world.runtime.companions?.field.some((c) => c.id === 'nadir')));
    const left = getStageFrame(rig.world)!.cast.find((c) => c.id === 'nadir')!;
    tickRaw(rig);
    const nadir = rig.world.runtime.companions?.field.find((c) => c.id === 'nadir');
    assert.ok(nadir && Math.hypot(nadir.x - left.x, nadir.y - left.y) < 24, 'from her place');
  }, ROADS);
});

test('every place fits in its room, in whatever form the room has this time', () => {
  const places = PLAYED.filter((p, i) => p.mark && PLAYED.findIndex((q) => STAGES[q.key].place === STAGES[p.key].place) === i);
  for (const p of places) {
    for (const seed of ['FIT_A', 'FIT_B', 'FIT_C', 'FIT_D', 'FIT_E']) {
      withFreshSaves(() => {
        const rig = enter(p, seed);
        for (let i = 0; i < 40 && !stagePlaceOf(rig.world, p.key); i++) tick(rig, 0.25);
        const at = stagePlaceOf(rig.world, p.key);
        assert.ok(at, `${p.key} · ${seed}: waits`);
        assert.equal(crowdedSpots(rig.world, STAGES[at.key], at, at.flip), 0, `${p.key} · ${seed}: nobody in a wall`);
      }, ROADS);
    }
  }
});

test('a guest works out the same picture, and stands still when the host does', () => {
  withFreshSaves(() => {
    const p = PLAYED.find((q) => q.key === 'korvus_confesses')!;
    const rig = enter(p);
    start(rig, p);
    const guest = makeRig('GUEST').world;
    guest.netRole = 'client';
    guest.runtime.worldRegion = rig.world.runtime.worldRegion;
    for (const sec of [1, 4, 6, 9]) {
      for (let t = 0; t < sec; t += 1 / 60) tickRaw(rig);
      applyNetNarrativeSnapshot(guest, JSON.parse(JSON.stringify(buildNetNarrativeSnapshot(rig.world) ?? null)));
      assert.equal(isStageFreezing(guest), isStageFreezing(rig.world));
      const [host, far] = [getStageFrame(rig.world), getStageFrame(guest)];
      assert.equal(far === null, host === null);
      if (!host || !far) continue;
      assert.ok(Math.hypot(host.camera.x - far.camera.x, host.camera.y - far.camera.y) < 1, `${sec} s`);
      assert.deepEqual(far.cast.map((c) => c.id), host.cast.map((c) => c.id));
      assert.equal(getSceneSnapshot(guest).currentLine?.text, getSceneSnapshot(rig.world).currentLine?.text);
      assert.equal(getSceneSnapshot(guest).awaitingKnock, getSceneSnapshot(rig.world).awaitingKnock);
    }
  }, ROADS);
});

test('Olmedo: recognised she sits among her pages, and finished they are on the floor all the same', () => {
  for (const key of ['olmedo_rests', 'olmedo_finished'] as const) {
    withFreshSaves(() => {
      const rig = enter({ act: 'act_2_crucible', sector: 'architect_forge_arena' });
      const { world } = rig;
      world.enemies.length = 0;
      const boss = spawnRegionBoss(world, 'sigil_oracle', { x: world.player.x + 160, y: world.player.y });
      for (const id of OLMEDO_PAPER_IDS) collectOlmedoPaper(world, id);
      if (key === 'olmedo_rests') assert.ok(tryRecognizeOlmedo(world, boss).ok);
      else {
        finishOlmedo(world, boss);
        fell(rig, boss);
      }
      for (let i = 0; i < 150 && !getStageNow(world); i++) tickRaw(rig);
      assert.equal(getStageNow(world)?.key, key);
      assert.ok(watch(rig) <= LIMIT_SEC[STAGES[key].kind], key);
      assert.ok(stagePlaceOf(world, key), 'the pages stay');
    }, ROADS);
  }
});

const fell = (rig: Rig, boss: EnemyEntity): void => {
  boss.bossPhase = 3;
  for (let i = 0; i < 9 && !boss.dying; i++) {
    Object.assign(boss, { shield: 0, phaseTransitionTimer: 0, hp: 1 });
    rig.world.damageEnemy(boss, 99999, 1, 0, false);
  }
};

test('the ends of the other bosses are seen, and the last order only if the nine are at rest', () => {
  const ends = [
    { key: 'ada_rests', act: 'act_4_ashes', sector: 'cenizas_l6_deposito', boss: 'cinder_seraph' },
    { key: 'ada_last_order', act: 'act_4_ashes', sector: 'cenizas_l6_deposito', boss: 'cinder_seraph', facts: ['act4.watch.relieved'] },
    { key: 'ada_finished', act: 'act_4_ashes', sector: 'cenizas_l6_deposito', boss: 'cinder_seraph' },
    { key: 'sovereign_falls', act: 'act_3_veil', sector: 'sovereign_spire_arena', boss: 'glass_sovereign' },
  ] as const;
  for (const end of ends) {
    withFreshSaves(() => {
      const rig = enter({ ...end, facts: 'facts' in end ? end.facts : [] });
      const { world } = rig;
      world.enemies.length = 0;
      const boss = spawnRegionBoss(world, end.boss, { x: world.player.x + 160, y: world.player.y });
      if (end.key === 'ada_rests' || end.key === 'ada_last_order') assert.ok(tryRecognizeAda(world, boss).ok);
      else {
        if (end.key === 'ada_finished') finishAda(world, boss);
        fell(rig, boss);
      }
      for (let i = 0; i < 150 && !getStageNow(world); i++) tickRaw(rig);
      assert.equal(getStageNow(world)?.key, end.key);
      const spoken: string[] = [];
      const hear = (text: string | undefined): void => void (text && text !== spoken.at(-1) && spoken.push(text));
      assert.ok(watch(rig, () => hear(getSceneSnapshot(world).currentLine?.text)) <= LIMIT_SEC[STAGES[end.key].kind], end.key);
      for (let i = 0; i < 600; i++) {
        tickRaw(rig);
        hear(world.encounter.bossTauntTimer > 0 ? world.encounter.bossTaunt : undefined);
      }
      const order = 'Se acabó. Pueden descansar.';
      assert.equal(spoken.filter((t) => t === order).length, end.key === 'ada_last_order' ? 1 : 0, `${end.key}: the order, once`);
      assert.equal(getNarrativeMemory().facts.includes('act4.kael.unheard'), end.key === 'ada_last_order');
    }, ROADS);
  }
});

test('the call of the ninth kilometre: two knocks say who it was, and silence writes nothing', () => {
  const p = PLAYED.find((q) => q.key === 'km9_confession')!;
  for (const how of ['knock', 'silence', 'heard'] as const) {
    withFreshSaves(() => {
      const rig = enter(p);
      if (how === 'heard') {
        // With the war in the room he says it all the same, and the two knocks can still be given.
        setStageHost(rig.world, () => false);
        const at = (): StoryMarker => getStoryMarkers(rig.world).find((m) => m.beatId === 'km9' || m.beatId === 'km9_answer')!;
        place(rig, at().x, at().y);
        for (let i = 0; i < 4000 && at()?.beatId !== 'km9_answer'; i++) tickRaw(rig);
        place(rig, at().x, at().y);
        for (const held of [true, false, true, false]) {
          rig.ctrl.input.setVirtualInteract(held);
          for (let i = 0; i < 6; i++) tickRaw(rig);
        }
      } else {
        start(rig, p);
        watch(rig, () => { if (how === 'knock' && getSceneSnapshot(rig.world).awaitingKnock) handleSceneKnock(rig.world); });
      }
      const { facts } = getNarrativeMemory();
      assert.ok(facts.includes('act4.kael.confessed'));
      assert.equal(facts.includes('act4.kael.shared'), how !== 'silence', how);
    }, ROADS);
  }
});

test('if you go on aiming at Leal, nobody stays there as a statue', () => {
  const p = PLAYED.find((q) => q.key === 'leal_parley')!;
  withFreshSaves(() => {
    const rig = enter(p);
    assert.ok(stagePlaceOf(rig.world, p.key));
    const m = getStoryMarkers(rig.world).find((q) => q.choiceId === 'fight')!;
    place(rig, m.x, m.y);
    rig.ctrl.input.setVirtualInteract(true);
    for (let i = 0; i < 200 && stagePlaceOf(rig.world, p.key); i++) tickRaw(rig);
    assert.equal(stagePlaceOf(rig.world, p.key), null);
    assert.equal(getStageNow(rig.world), null);
  }, ROADS);
});

test('before anybody comes near, a place is its first shot', () => {
  setStageStill(false);
  for (const def of Object.values(STAGES)) {
    const f = stageFrameAt(def, { from: null, to: firstShotOf(def), sec: 0, leaving: null });
    assert.ok(f.dark === 0 && f.lights.length === 0, 'with the light of the room');
  }
});
