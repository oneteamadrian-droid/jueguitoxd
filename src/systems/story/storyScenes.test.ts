/**
 * Acts 2 to 5 walked from the Hub with the real fixed tick: every scene must be reachable, playable by standing or
 * holding [E] on its mark, and the act must end with its own boss.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { ENDING_SPOTS } from '../../data/endings';
import { launchExpeditionFromHub } from '../../core/controller/controllerHubActions';
import { interactWorldRegionInController } from '../../core/controller/interactions';
import { applyRunSuspendSave, captureRunSuspendSave } from '../../core/save/runSaveSerializer';
import type { CampaignActId } from '../../data/campaignActs';
import { getStoryMarkers } from './storyBeatDriver';
import { isStoryTalking } from './storyLinePlayer';
import { clearZones, has, listen, makeRig, place, region, tick, useMarker, walkAct, withFreshSaves, type Rig } from './storySceneRig.testkit';

/** Three times the hand on the pendulum, and the plates turn alone. */
function liveSilence(rig: Rig): void {
  const { pendulum } = ENDING_SPOTS;
  rig.ctrl.input.setVirtualInteract(true);
  for (let s = 0; s < 260 && rig.world.runtime.ending; s++) {
    if (rig.world.runtime.ending.step === 0) place(rig, pendulum.x, pendulum.y + 40);
    tick(rig, 0.5);
  }
  rig.ctrl.input.setVirtualInteract(false);
  tick(rig, 0.5);
  assert.ok(has('end.silence.chosen'));
}

function finishAct(rig: Rig, actId: CampaignActId, archetype: string, recognise: boolean): void {
  clearZones(rig);
  const { world, ctrl } = rig;
  const boss = world.getLivingBoss();
  assert.equal(boss?.bossArchetype, archetype);
  listen(rig);
  const hit = (hp: number): void => {
    boss!.shield = 0;
    boss!.phaseTransitionTimer = 0;
    boss!.hp = Math.max(1, hp + 1);
    world.damageEnemy(boss!, hp <= 0 ? 9999 : 1, 1, 0, false);
  };
  for (const ratio of [0.6, 0.3]) { hit(Math.round(boss!.maxHp * ratio)); tick(rig, 1.3); }
  assert.equal(boss!.bossPhase, 3);
  hit(0);
  if (recognise) {
    assert.ok(!boss!.dying, 'the last blow waits for a decision');
    place(rig, boss!.x + 50, boss!.y);
    ctrl.input.setVirtualInteract(true);
    tick(rig, 4);
    ctrl.input.setVirtualInteract(false);
  }
  for (let i = 0; i < 60 && !region(rig).state.clearedZoneIds.includes(region(rig).sector.encounterZones.at(-1)!.zoneId); i++) {
    for (const e of [...world.enemies]) if (!e.dying) { e.shield = 0; world.damageEnemy(e, 99999, 1, 0, false); }
    tick(rig, 0.25);
  }
  assert.equal(rig.clears.filter(Boolean).length, 1, 'one boss clear, announced once');
  const cs = world.rpgProfile.campaignState!;
  assert.ok(cs.completedActIds.includes(actId));
  assert.ok(cs.actBossesDefeated.includes(archetype));
  assert.equal(world.getLivingBoss(), null);
  assert.ok(ctrl.getSnapshot().storyVoice?.text, 'the closing words are on screen without a boss');
  listen(rig);
  tick(rig, 0.1);
  // The last act does not go home by itself: one of its endings has to be lived.
  const home = getStoryMarkers(world).find((m) => m.beatId === (actId === 'act_5_throne' ? 'ending_stop' : 'return_home'));
  assert.ok(home, `a way home · ${ctrl.fsm.phase} ${world.upgradeMode} ${isStoryTalking(world)} ${world.encounter.bossTauntTimer} ${world.encounter.bossTaunt}`);
  useMarker(rig, home);
  if (actId === 'act_5_throne') liveSilence(rig);
  assert.ok(ctrl.fsm.is('hub'));
}

test('Act 2: papers, joke, Korvus, Gallery Nine and the forge with another source, and Olmedo recognised', () => {
  withFreshSaves(() => {
    const rig = makeRig('SCENES_A2');
    walkAct(rig, 'act_2_crucible', 'architect_forge_arena', ['gallery_nine:tell_joke', 'fire:rekindled']);
    for (const fact of ['act2.nadir.joined', 'act2.yield.found', 'act2.joke.found', 'act2.rian.rested', 'act2.forge.rekindled'] as const) {
      assert.ok(has(fact), `${fact} · played ${rig.played.join(', ')}`);
    }
    finishAct(rig, 'act_2_crucible', 'sigil_oracle', true);
    assert.ok(has('act2.olmedo.rested'));
  });
});

test('Act 2: the other two ways out of the fire', () => {
  for (const pick of ['burning', 'doused'] as const) {
    withFreshSaves(() => {
      const rig = makeRig(`SCENES_A2_${pick}`);
      walkAct(rig, 'act_2_crucible', 'architect_forge_arena', ['gallery_nine:finish', `fire:${pick}`]);
      assert.ok(has(pick === 'burning' ? 'act2.forge.burning' : 'act2.forge.doused'));
      assert.ok(has('act2.rian.finished'));
    });
  }
});

test('Act 3: Anhel, Veyra, Mara, the nine minutes, the mirror, the list and Nera, and the Sovereign at the end', () => {
  withFreshSaves(() => {
    const rig = makeRig('SCENES_A3');
    walkAct(rig, 'act_3_veil', 'sovereign_spire_arena', ['nine_minutes:sit_with_osvaldo', 'nera_decision:rested', 'seren_list:tell'], (id) => {
      if (id !== 'phase_cloister') return;
      const node = region(rig).sector.interactables.find((n) => n.nodeId === 'vs2_v3_event')!;
      place(rig, node.x, node.y);
      assert.equal(interactWorldRegionInController(rig.ctrl, rig.state), true);
    });
    for (const fact of ['act3.anhel.joined', 'act3.mara.confessed', 'act3.echo.revealed', 'act3.nera.rested', 'act3.seren.told'] as const) {
      assert.ok(has(fact), `${fact} · played ${rig.played.join(', ')}`);
    }
    for (const scene of ['rehearsal', 'veyra', 'nine_minutes:sit_with_osvaldo']) assert.ok(rig.played.includes(scene), rig.played.join(', '));
    finishAct(rig, 'act_3_veil', 'glass_sovereign', false);
  });
});

test('Act 4: warnings believed, Leal spared, eight memories and the watch relieved, and Ada recognised', () => {
  withFreshSaves(() => {
    const rig = makeRig('SCENES_A4');
    walkAct(rig, 'act_4_ashes', 'cenizas_l6_deposito', ['los_nueve_decision:relieved']);
    for (const fact of ['act4.echo.believed', 'act4.leal.spared', 'act4.kael.confessed', 'act4.watch.relieved'] as const) {
      assert.ok(has(fact), `${fact} · played ${rig.played.join(', ')}`);
    }
    assert.ok(rig.played.includes('valve_bypass:bypass'));
    finishAct(rig, 'act_4_ashes', 'cinder_seraph', true);
    assert.ok(has('act4.ada.rested'));
  });
});

test('Act 5: Ishune freed in time, the tape, Marga, the seats, and Voss at the head of the table', () => {
  withFreshSaves(() => {
    const rig = makeRig('SCENES_A5');
    walkAct(rig, 'act_5_throne', 'trono_l5_la_mesa', []);
    for (const fact of ['act5.ishune.freed', 'act5.tape.found'] as const) assert.ok(has(fact), `${fact} · played ${rig.played.join(', ')}`);
    assert.ok(rig.played.includes('marga') && rig.played.some((p) => p.startsWith('chair_')), rig.played.join(', '));
    finishAct(rig, 'act_5_throne', 'abyss_architect', false);
  });
});

test('Act 1 has no marks, and a resumed run does not say its old lines again', () => {
  withFreshSaves(() => {
    const act1 = makeRig('SCENES_A1');
    launchExpeditionFromHub(act1.ctrl, act1.state, 'act_1_bastion');
    tick(act1, 1);
    assert.equal(getStoryMarkers(act1.world).length, 0);

    const rig = makeRig('SCENES_SAVE');
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_4_ashes');
    tick(rig, 0.5);
    useMarker(rig, getStoryMarkers(rig.world).find((m) => m.beatId === 'third_post')!);
    listen(rig);
    assert.ok(rig.said.size > 0);
    const save = captureRunSuspendSave(rig.world, rig.state.session, 'room_entry');
    const again = makeRig('SCENES_SAVE_2');
    applyRunSuspendSave(again.world, save!, again.state.session);
    again.ctrl.fsm.forceSet('playing');
    tick(again, 3);
    for (const line of again.said) assert.ok(!rig.said.has(line), line);
  });
});
