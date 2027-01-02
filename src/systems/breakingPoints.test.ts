import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import { createRunSessionState } from '../core/world/runStateStore';
import type { StoryFactId } from '../core/types';
import { hasRegionMark } from '../core/worldRegion/regionMarks';
import { LOS_NUEVE_SOLDIER_IDS } from '../data/act4Scenes';
import { ANHEL_LINES, ANHEL_STAND, DEAD_AT_REST_MARK, LANTERN_OUT_MARK, TOWER_BREAK, TOWER_LINES } from '../data/breakingPoints';
import { DEPOSITO_ASSAULTS, DEPOSITO_ZONE, FALSE_VOICE_ROOM } from '../data/deposito';
import { resolveAntesalaSurvivors } from '../core/worldRegion/act5TronoLoader';
import { resolveDepositoAllies } from './act4DepositoSystem';
import { ensureAct4StoryState } from './act4StorySystem';
import { resolveAmarraResidentLine, resolveCoreHubNpcReactiveLine } from './amarraLivingHub';
import { getPlayerAmmo } from './ammo';
import { missingForHisTrust } from './anhelStand';
import { isCompanionLost, SAVED_FACT } from './companionFate';
import { getCompanion } from './companions';
import { playRoomFight } from './descentBot.testkit';
import { getLine } from './lineSoldierTypes';
import { getPlayerMedkitState } from './medkitSystem';
import { getStoryMarkers } from './story/storyBeatDriver';
import { has, listen, makeRig, place, region, tick, useMarker, withFreshSaves, type Rig } from './story/storySceneRig.testkit';

/** Walks into a room of Act 4 with this past. */
function inAct4(seed: string, room: string, facts: readonly StoryFactId[], play: (rig: Rig) => void, lost: readonly string[] = []): void {
  withFreshSaves(() => {
    updateNarrativeMemory({ fallenAllies: [...lost], facts: [...getNarrativeMemory().facts, ...facts] });
    const rig = makeRig(seed);
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_4_ashes');
    tick(rig, 0.1);
    ensureAct4StoryState(rig.world).warningDecisions.fake_kael_voice = 'believe';
    rig.ctrl.enterWorldRegion('cenizasAct4', room);
    play(rig);
  });
}
const safe = (rig: Rig, seconds: number, each: () => void = () => undefined, until: () => boolean = () => false): void => {
  for (let t = 0; t < seconds && !until(); t += 0.1) {
    for (const p of rig.world.players) { p.hp = p.maxHp; p.invulnTimer = 1; }
    each();
    tick(rig, 0.1);
  }
};
const wipe = (rig: Rig): void => {
  for (const e of [...rig.world.enemies]) if (!e.dying) rig.world.damageEnemy(e, 99999, 1, 0, false);
  rig.world.runtime.risingCorpses.length = 0;
};
const choice = (rig: Rig, beat: string, id: string) => getStoryMarkers(rig.world).find((m) => m.beatId === beat && m.choiceId?.startsWith(id));
const isLost = (id: 'nadir' | 'anhel'): boolean => isCompanionLost(getNarrativeMemory(), id);

// ---------------------------------------------------------------- Nadir

const tower = (rig: Rig) => getLine(rig.world)!.props.find((p) => p.kind === 'tower')!;
const nadir = (rig: Rig) => getCompanion(rig.world, 'nadir');
const isFighting = (rig: Rig): boolean => region(rig).state.activeEncounterZoneId === DEPOSITO_ZONE;
const keep = (rig: Rig): void => {
  for (const s of getLine(rig.world)?.soldiers ?? []) if (s.wound.state === 'active') s.wound.aguante = 6;
  const her = nadir(rig);
  if (her) her.wound.aguante = 6;
};

/** The last assault is on, one way in is open and she is up there. */
function onTheTower(play: (rig: Rig) => void, facts: readonly StoryFactId[] = [], seed = 'TORRE'): void {
  inAct4(seed, 'cenizas_l6_deposito', ['act2.nadir.joined', ...facts], (rig) => {
    place(rig, 8 * 64, 10 * 64);
    const last = DEPOSITO_ASSAULTS[DEPOSITO_ASSAULTS.length - 1].order;
    safe(rig, 120, () => {
      keep(rig);
      const ask = choice(rig, 'deposito_tower', 'ask');
      if (ask) useMarker(rig, ask);
      if (!rig.said.has(last) && nadir(rig)?.up) wipe(rig);
    }, () => Boolean(getLine(rig.world)?.towerBreak));
    assert.ok(getLine(rig.world)!.towerBreak, 'a leg of the tower is hit');
    play(rig);
  });
}

test('the tower burns with Nadir up there and she only comes down if somebody relieves her', () => {
  onTheTower((rig) => {
    safe(rig, 6, () => keep(rig));
    for (const text of [TOWER_LINES.hit, TOWER_LINES.stays]) assert.ok(rig.said.has(text), text);
    assert.ok(tower(rig).amount > 0 && tower(rig).amount < 1);
    useMarker(rig, choice(rig, 'deposito_tower_break', 'relieve')!);
    assert.ok(has(SAVED_FACT.nadir) && !isLost('nadir'));
    assert.ok(nadir(rig) && !nadir(rig)!.up, 'she goes on fighting, on the floor');
    safe(rig, TOWER_BREAK.lastSec + 0.5, () => keep(rig));
    assert.equal(tower(rig).amount, 1, 'and the tower falls with nobody on it');
    assert.ok(!isLost('nadir'));
    assert.equal(choice(rig, 'deposito_tower_break', 'hold'), undefined);
  });
});

test('how long she takes to believe it is what you did to Lía and to the nine', () => {
  const holds = (facts: readonly StoryFactId[]): number => {
    let sec = 0;
    onTheTower((rig) => {
      tick(rig, 0.1);
      const marks = getStoryMarkers(rig.world).filter((m) => m.beatId === 'deposito_tower_break');
      assert.equal(marks.length, 2, 'one way of each');
      for (const m of marks) assert.ok(Math.hypot(m.x - tower(rig).x, m.y - tower(rig).y) < 200);
      sec = marks.find((m) => m.choiceId!.startsWith('relieve'))!.holdSec!;
    }, facts);
    return sec;
  };
  const { rested, unknown, finished } = TOWER_BREAK.reliefSec;
  assert.deepEqual([holds(['act1.lia.rested']), holds([]), holds(['act1.lia.finished'])], [rested, unknown, finished]);
  assert.equal(holds(['act1.lia.finished', 'act4.watch.relieved']), finished + TOWER_BREAK.watchReliefSec);
});

test('nobody goes, or not in time: she falls with the tower, and that is for good', () => {
  onTheTower((rig) => {
    safe(rig, TOWER_BREAK.standsSec + 1, () => keep(rig), () => isLost('nadir'));
    assert.ok(isLost('nadir') && !has(SAVED_FACT.nadir));
    assert.ok(!has('act2.nadir.joined'), 'she is not with you in any act');
    assert.equal(nadir(rig), null);
    safe(rig, 12);
    assert.ok(rig.said.has(TOWER_LINES.last));
    safe(rig, 160, () => wipe(rig), () => !isFighting(rig));
    assert.ok(region(rig).state.clearedZoneIds.includes(DEPOSITO_ZONE), 'the room still ends');
    // The next one finds what is left of it.
    rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_l5_tribunal');
    rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_l6_deposito');
    tick(rig, 0.2);
    assert.equal(tower(rig).amount, 1);
    const other = makeRig('OTRA');
    launchExpeditionFromHub(other.ctrl, other.state, 'act_4_ashes');
    tick(other, 0.5);
    assert.equal(getCompanion(other.world, 'nadir'), null);
  });
});

test('the enemies at its foot bring it down sooner', () => {
  const lasts = (isCrowded: boolean): number => {
    let sec = 0;
    onTheTower((rig) => {
      const at = tower(rig);
      safe(rig, 40, () => {
        keep(rig);
        sec += 0.1;
        rig.world.enemies.forEach((e, i) => { const far = isCrowded && i < 3 ? 60 : 900; Object.assign(e, { x: at.x + Math.cos(i) * far, y: at.y + Math.sin(i) * far, hp: 999 }); });
      }, () => isLost('nadir'));
    });
    return sec;
  };
  assert.ok(lasts(true) < lasts(false) * 0.7);
});

test('asked to hold on, she misses nothing, spends nothing of yours and falls when nobody is left', () => {
  onTheTower((rig) => {
    safe(rig, 1, () => keep(rig));
    useMarker(rig, choice(rig, 'deposito_tower_break', 'hold')!);
    const ammo = getPlayerAmmo(rig.world, rig.world.player).reserve;
    Object.assign(ammo, { light: 90, heavy: 30 });
    const shots = nadir(rig)!.shots;
    place(rig, 6 * 64, 10 * 64);
    safe(rig, TOWER_BREAK.standsSec + 4, () => {
      keep(rig);
      Object.assign(rig.world.enemies.find((e) => !e.dying) ?? {}, { hp: 999 });
    });
    assert.ok(!isLost('nadir'), 'while somebody needs her up there, it stands');
    assert.ok(nadir(rig)!.shots - shots >= 20);
    assert.ok(nadir(rig)!.streak >= nadir(rig)!.shots - shots, 'no miss');
    assert.deepEqual([ammo.light, ammo.heavy], [90, 30]);
    safe(rig, 60, () => wipe(rig), () => isLost('nadir'));
    assert.ok(isLost('nadir'));
    safe(rig, 10, () => wipe(rig));
    assert.ok(region(rig).state.clearedZoneIds.includes(DEPOSITO_ZONE));
  });
});

test('the battle is won before it falls: Kael relieves her', () => {
  onTheTower((rig) => {
    safe(rig, 20, () => { keep(rig); wipe(rig); }, () => !isFighting(rig));
    safe(rig, 8);
    assert.ok(has(SAVED_FACT.nadir) && !isLost('nadir'));
    assert.ok(rig.said.has(TOWER_LINES.kaelRelieves));
    assert.equal(tower(rig).amount, 1);
  });
});

test('the squad falls first: nothing has happened, and she is still with you', () => {
  onTheTower((rig) => {
    for (const p of rig.world.players) p.hp = 0;
    assert.ok(!isLost('nadir') && !has(SAVED_FACT.nadir));
    assert.ok(has('act2.nadir.joined'));
  });
});

test('once it is down nobody goes up again', () => {
  inAct4('OTRO', 'cenizas_l6_deposito', ['act2.nadir.joined', SAVED_FACT.nadir], (rig) => {
    safe(rig, 90, () => { keep(rig); if (rig.world.livingEnemyCount() > 12) wipe(rig); }, () => rig.said.has(DEPOSITO_ASSAULTS[3].order));
    assert.ok(!getLine(rig.world)!.tower && !nadir(rig)!.up);
    assert.equal(tower(rig).amount, 1);
  });
});

// ---------------------------------------------------------------- Anhel

const anhel = (rig: Rig) => getCompanion(rig.world, 'anhel');
const JOINED: readonly StoryFactId[] = ['act3.anhel.joined', 'act4.watch.enlisted'];
const standOf = (rig: Rig) => rig.world.runtime.companions?.stand;

/** The crater is quiet and he has put himself in the hole. */
function amongTheNine(play: (rig: Rig) => void, facts: readonly StoryFactId[] = JOINED, seed = 'NUEVE'): void {
  inAct4(seed, FALSE_VOICE_ROOM, facts, (rig) => {
    const { state, sector } = region(rig);
    for (const z of sector.encounterZones) { state.clearedZoneIds.push(z.zoneId); state.triggeredZoneIds.push(z.zoneId); }
    safe(rig, 30, undefined, () => standOf(rig)?.phase === 'names');
    assert.equal(standOf(rig)?.phase, 'names');
    play(rig);
  });
}
/** Nobody reaches him. */
const guard = (rig: Rig): void => { const him = anhel(rig); if (him) him.wound.aguante = 6; };

test('if nobody relieved the nine he says their names, and the dead go to the light', () => {
  amongTheNine((rig) => {
    assert.ok(rig.said.has(ANHEL_LINES.starts));
    let most = 0;
    let towardHim = 0;
    safe(rig, 90, () => {
      guard(rig);
      most = Math.max(most, rig.world.livingEnemyCount());
      towardHim = Math.max(towardHim, rig.world.enemies.filter((e) => Math.hypot(e.x - anhel(rig)!.x, e.y - anhel(rig)!.y) < 120).length);
      if (rig.world.livingEnemyCount() > 5) wipe(rig);
    }, () => has(SAVED_FACT.anhel));
    assert.ok(has(SAVED_FACT.anhel) && !isLost('anhel'));
    for (const n of ANHEL_LINES.number) assert.ok([...rig.said].some((text) => text.startsWith(`${n}...`)), n);
    assert.ok(most >= 3 && towardHim >= 1, JSON.stringify({ most, towardHim }));
    safe(rig, 1);
    assert.ok(rig.said.has(ANHEL_LINES.done));
    assert.ok(!anhel(rig)!.stands && anhel(rig)!.lit);
    safe(rig, 20, () => wipe(rig));
    assert.ok(!standOf(rig), 'once');
  });
});

test('the ones whose memory you found he says at once', () => {
  const lasts = (isKnown: boolean): number => {
    let sec = 0;
    amongTheNine((rig) => {
      if (isKnown) ensureAct4StoryState(rig.world).collectedMemories.push(...LOS_NUEVE_SOLDIER_IDS);
      safe(rig, 90, () => { guard(rig); sec += 0.1; if (rig.world.livingEnemyCount() > 4) wipe(rig); }, () => has(SAVED_FACT.anhel));
      if (isKnown) assert.ok([...rig.said].some((t) => t.startsWith('Ocho, Julián Peña. Era tu primer día.')));
    });
    return sec;
  };
  assert.ok(lasts(true) < lasts(false) * 0.85);
});

test('on his knees he says nothing, and with nobody near he does not come back', () => {
  amongTheNine((rig) => {
    safe(rig, 8, () => guard(rig));
    const { index } = standOf(rig)!;
    const him = anhel(rig)!;
    Object.assign(him.wound, { state: 'wounded', aguante: 0, retireTimer: 4, coverProgress: 0 });
    place(rig, him.x, him.y);
    safe(rig, 2.5, () => undefined, () => him.wound.state === 'active');
    assert.equal(him.wound.state, 'active', 'covered, he gets up');
    assert.equal(standOf(rig)!.index, index);
    Object.assign(him.wound, { state: 'wounded', aguante: 0, retireTimer: 2, coverProgress: 0 });
    const at = { x: him.x, y: him.y };
    place(rig, him.x > 900 ? him.x - 500 : him.x + 500, him.y);
    safe(rig, 4, () => wipe(rig));
    assert.ok(isLost('anhel') && !has('act3.anhel.joined') && !has(SAVED_FACT.anhel));
    assert.ok(rig.said.has(ANHEL_LINES.last));
    const lantern = getLine(rig.world)!.props.find((p) => p.kind === 'lantern')!;
    assert.ok(Math.hypot(lantern.x - at.x, lantern.y - at.y) < 30);
  });
});

test('leaving the room is an answer too', () => {
  amongTheNine((rig) => {
    safe(rig, 3, () => guard(rig));
    rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_l5_tribunal');
    assert.ok(isLost('anhel'));
    safe(rig, 8);
    assert.ok(rig.said.has(ANHEL_LINES.gone) && !anhel(rig));
    rig.ctrl.enterWorldRegion('cenizasAct4', FALSE_VOICE_ROOM);
    safe(rig, 4);
    assert.ok(getLine(rig.world)!.props.some((p) => p.kind === 'lantern'), 'his lantern is where he was');
  });
});

test('he puts the light out only for somebody who has let three of them go', () => {
  amongTheNine((rig) => {
    tick(rig, 0.2);
    assert.ok(choice(rig, 'anhel_stand', 'dim')!.locked);
    updateNarrativeMemory({ restedNames: ['a', 'b'] as never, facts: [...getNarrativeMemory().facts, 'act1.lia.rested'] });
    assert.equal(missingForHisTrust(getNarrativeMemory()), 0);
    tick(rig, 0.2);
    useMarker(rig, choice(rig, 'anhel_stand', 'dim')!);
    assert.ok(has(SAVED_FACT.anhel) && !isLost('anhel'));
    assert.ok(hasRegionMark(region(rig).state, LANTERN_OUT_MARK) && !anhel(rig)!.lit);
    safe(rig, 3, () => wipe(rig));
    safe(rig, 8);
    assert.equal(rig.world.livingEnemyCount(), 0, 'nobody else comes');
  });
});

test('left with them, they all go to him and nobody gets up in the Deposito', () => {
  amongTheNine((rig) => {
    safe(rig, 12, () => guard(rig));
    const kit = getPlayerMedkitState(rig.world, rig.world.player);
    kit.charges = 0;
    useMarker(rig, choice(rig, 'anhel_stand', 'leave')!);
    safe(rig, ANHEL_STAND.farewellSec + 1);
    assert.ok(isLost('anhel'));
    assert.equal(rig.world.livingEnemyCount(), 0);
    assert.equal(kit.charges, 1);
    assert.ok(hasRegionMark(region(rig).state, DEAD_AT_REST_MARK));
  });
});

test('with the nine relieved, or with him waiting in a refuge, there is nothing to fear', () => {
  for (const facts of [['act3.anhel.joined', 'act4.watch.relieved'], ['act4.watch.deceived'], [...JOINED, SAVED_FACT.anhel]] as const) {
    inAct4('CALMA', FALSE_VOICE_ROOM, facts, (rig) => {
      const { state, sector } = region(rig);
      for (const z of sector.encounterZones) state.clearedZoneIds.push(z.zoneId);
      safe(rig, 12);
      assert.ok(!standOf(rig));
    });
  }
});

test('a run saved in the middle of either starts it again with both of them alive', () => {
  amongTheNine((rig) => {
    safe(rig, 6, () => guard(rig));
    wipe(rig);
    const save = JSON.parse(JSON.stringify(captureRunSuspendSave(rig.world, createRunSessionState(), 'room_calm')));
    const back = makeRig('VUELVE');
    applyRunSuspendSave(back.world, save);
    assert.ok(getCompanion(back.world, 'anhel') && !getCompanion(back.world, 'anhel')!.stands);
    assert.ok(!isLost('anhel'));
  });
});

test('a run saved before she fell does not bring her back', () => {
  onTheTower((rig) => {
    const save = JSON.parse(JSON.stringify(captureRunSuspendSave(rig.world, createRunSessionState(), 'room_calm')));
    safe(rig, TOWER_BREAK.standsSec + 1, () => keep(rig), () => isLost('nadir'));
    assert.ok(isLost('nadir'));
    applyRunSuspendSave(rig.world, save);
    assert.ok(rig.world.runtime.companions!.field.some((c) => c.id === 'nadir'), 'the run was saved with her');
    tick(rig, 0.1);
    assert.equal(nadir(rig), null);
  });
});

/** Steady hands with a good weapon, and enough life to count what it takes. `covers`: they stay beside him. */
function holdTheCrater(seed: string, covers: boolean): { saved: boolean; hits: number } {
  let out = { saved: false, hits: 0 };
  amongTheNine((rig) => {
    ensureAct4StoryState(rig.world).collectedMemories.push(...LOS_NUEVE_SOLDIER_IDS);
    const p = rig.world.player;
    p.unlockedWeapons = [...p.unlockedWeapons, 'stinger'];
    p.activeWeapon = 'stinger';
    getPlayerAmmo(rig.world, p).reserve.light = 900;
    p.maxHp = p.hp = 200;
    const him = { x: anhel(rig)!.x, y: anhel(rig)!.y };
    const away = { x: him.x > region(rig).sector.widthPx / 2 ? him.x - 620 : him.x + 620, y: him.y };
    const { hits } = playRoomFight(rig, 110, covers ? { x: him.x + 40, y: him.y + 30 } : away, () => has(SAVED_FACT.anhel) || isLost('anhel'));
    out = { saved: has(SAVED_FACT.anhel), hits };
  }, JOINED, seed);
  return out;
}

test('with all eight memories and somebody beside him it can be won, it costs like the Deposito, and from afar it is lost', () => {
  const near = ['BAL1', 'BAL3', 'BAL7'].map((seed) => holdTheCrater(seed, true));
  const far = ['BAL1', 'BAL3', 'BAL7'].map((seed) => holdTheCrater(seed, false));
  const said = JSON.stringify({ near, far });
  assert.ok(near.filter((r) => r.saved).length >= 2, said);
  assert.ok(near.reduce((sum, r) => sum + r.hits, 0) / near.length >= 12, said);
  assert.ok(far.filter((r) => r.saved).length <= 1, said);
});

test('played in order: you meet the eight, choose, and the hole of the sergeant is his', () => {
  for (const pick of ['enlisted', 'deceived', 'relieved'] as const) {
    inAct4(`ORDEN${pick}`, FALSE_VOICE_ROOM, ['act3.anhel.joined'], (rig) => {
      const { state, sector } = region(rig);
      for (const z of sector.encounterZones) { state.clearedZoneIds.push(z.zoneId); state.triggeredZoneIds.push(z.zoneId); }
      state.activeEncounterZoneId = null;
      ensureAct4StoryState(rig.world).collectedMemories.push(...LOS_NUEVE_SOLDIER_IDS);
      safe(rig, 2, () => wipe(rig));
      useMarker(rig, getStoryMarkers(rig.world).find((m) => m.beatId === 'los_nueve')!);
      listen(rig);
      useMarker(rig, choice(rig, 'los_nueve_decision', pick)!);
      listen(rig);
      safe(rig, 14, () => guard(rig), () => standOf(rig)?.phase === 'names');
      assert.equal(standOf(rig)?.phase, pick === 'relieved' ? undefined : 'names', pick);
      tick(rig, 0.1);
      if (pick === 'relieved') assert.ok(!anhel(rig)!.lit);
      else assert.ok(choice(rig, 'anhel_stand', 'leave'), 'and you can answer him');
    });
  }
});

test('whoever is lost is nowhere in the acts that come after', () => {
  for (const [act, regionId, room, beat] of [['act_2_crucible', 'crucible_region_1', 'ruined_courtyard', 'nadir'], ['act_3_veil', 'voltaic_sanctum_2', 'relay_overlook', 'anhel']] as const) {
    withFreshSaves(() => {
      updateNarrativeMemory({ fallenAllies: ['nadir', 'anhel'] });
      const rig = makeRig('DESPUES');
      launchExpeditionFromHub(rig.ctrl, rig.state, act);
      rig.ctrl.enterWorldRegion(regionId, room);
      const { state, sector } = region(rig);
      for (const z of sector.encounterZones) { state.clearedZoneIds.push(z.zoneId); state.triggeredZoneIds.push(z.zoneId); }
      state.activeEncounterZoneId = null;
      safe(rig, 2, () => wipe(rig));
      assert.ok(!getStoryMarkers(rig.world).some((m) => m.beatId === beat), `${beat} is not met again`);
      assert.equal(rig.world.runtime.companions, null);
    });
  }
  const memory = { ...createDefaultNarrativeMemory(), fallenAllies: ['nadir', 'anhel'] };
  assert.ok(!resolveAntesalaSurvivors(memory).survivors.some((s) => s.id === 'nadir' || s.id === 'anhel'));
  assert.ok(!resolveDepositoAllies(memory, 'la_linea').nadirTower.joined);
});

test('Amarra speaks of whoever is missing and of whoever came down', () => {
  const says = (who: string, over: Partial<ReturnType<typeof createDefaultNarrativeMemory>>): string | null =>
    who === 'npc_kael' ? resolveCoreHubNpcReactiveLine(who, { ...createDefaultNarrativeMemory(), ...over }) : resolveAmarraResidentLine('mara', { ...createDefaultNarrativeMemory(), ...over });
  const lines = [
    says('npc_kael', { fallenAllies: ['nadir'] }), says('npc_kael', { fallenAllies: ['anhel'] }), says('npc_kael', { facts: [SAVED_FACT.nadir] }),
    says('mara', { fallenAllies: ['nadir'] }), says('mara', { fallenAllies: ['anhel'] }), says('mara', { facts: [SAVED_FACT.anhel] }),
  ];
  assert.equal(new Set(lines).size, 6, JSON.stringify(lines));
  for (const text of lines) assert.match(text ?? '', /Nadir|Anhel|torre|sargento/);
});
