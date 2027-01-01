import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { createDefaultNarrativeMemory } from '../core/narrative/narrativeMemory';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { createRunSessionState } from '../core/world/runStateStore';
import type { CampaignRouteId, StoryFactId } from '../core/types';
import { DEPOSITO_ASSAULTS, DEPOSITO_LINES as LINES, DEPOSITO_RULES as RULES, DEPOSITO_ZONE, FALSE_VOICE, FALSE_VOICE_ROOM, FALSE_VOICE_ZONE } from '../data/deposito';
import { LINE_KIND_MAP } from '../data/lineSoldiers';
import { getPlayerAmmo } from './ammo';
import { resolveDepositoAllies } from './act4DepositoSystem';
import { ensureAct4StoryState } from './act4StorySystem';
import { getCompanion } from './companions';
import { musterDeposito } from './depositoBattle';
import { getLine, isWeaponHandedOver } from './lineSoldierTypes';
import { areRegionDoorsHeld } from './regionRoomFight';
import { canStand } from './regionPaths';
import { getStoryMarkers } from './story/storyBeatDriver';
import { makeRig, place, region, tick, useMarker, withFreshSaves, type Rig } from './story/storySceneRig.testkit';

interface Past {
  readonly route?: CampaignRouteId;
  readonly saved?: readonly string[];
  readonly facts?: readonly StoryFactId[];
  readonly believes?: boolean;
}

/** Walks into a room of Act 4 with this past. Nobody gets hurt: what counts is who is there and what they do. */
function inAct4(seed: string, room: string, past: Past, play: (rig: Rig) => void): void {
  withFreshSaves(() => {
    updateNarrativeMemory({ activeRouteId: past.route ?? 'la_linea', savedAllies: [...(past.saved ?? [])], facts: [...getNarrativeMemory().facts, ...(past.facts ?? [])] });
    const rig = makeRig(seed);
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_4_ashes');
    tick(rig, 0.1);
    if (past.believes !== undefined) {
      const st = ensureAct4StoryState(rig.world);
      st.warningDecisions.fake_kael_voice = past.believes ? 'believe' : 'ignore';
      st.avoidsPortavocesAmbush = past.believes;
      st.lostLineSoldier = !past.believes;
    }
    rig.ctrl.enterWorldRegion('cenizasAct4', room);
    play(rig);
  });
}
const inDeposito = (past: Past, play: (rig: Rig) => void, seed = 'DEPOSITO'): void => inAct4(seed, 'cenizas_l6_deposito', past, play);

const safe = (rig: Rig, seconds: number, each: () => void = () => undefined, until: () => boolean = () => false): void => {
  for (let t = 0; t < seconds && !until(); t += 0.1) {
    for (const p of rig.world.players) { p.hp = p.maxHp; p.invulnTimer = 1; }
    each();
    tick(rig, 0.1);
  }
};
const kindsOf = (rig: Rig, key: string): string[] => getLine(rig.world)!.soldiers.filter((s) => s.id.startsWith(key) && !s.leaves).map((s) => s.kind);
const sent = (rig: Rig): number => DEPOSITO_ASSAULTS.filter((a) => rig.said.has(a.order)).length;
const wipe = (rig: Rig): void => {
  for (const e of [...rig.world.enemies]) if (!e.dying) rig.world.damageEnemy(e, 99999, 1, 0, false);
  rig.world.runtime.risingCorpses.length = 0;
};
const keepLine = (rig: Rig): void => { for (const s of getLine(rig.world)?.soldiers ?? []) if (s.wound.state === 'active') s.wound.aguante = 6; };
const isFighting = (rig: Rig): boolean => region(rig).state.activeEncounterZoneId === DEPOSITO_ZONE;
/** Ends each group a moment after it comes, and stops when the third is on the floor. */
function toThird(rig: Rig): void {
  let here = 0;
  safe(rig, 90, () => {
    keepLine(rig);
    here = rig.world.livingEnemyCount() > 0 ? here + 0.1 : 0;
    if (here > 0.6 && sent(rig) < 3) wipe(rig);
  }, () => sent(rig) >= 3);
}

const ALL: Past = { route: 'la_orilla', saved: ['ilsa', 'teo'], facts: ['act1.truce.teru_shot', 'act1.brun.saved', 'act3.veyra.parley', 'act4.watch.enlisted', 'act4.leal.spared'] };
const NONE: Past = { facts: ['act2.queue.broken', 'act3.debt.broken'], believes: false };

test('whoever is in the line is who you brought, each in their way in', () => {
  const muster = (past: Past, lost = false) => musterDeposito(resolveDepositoAllies({ ...createDefaultNarrativeMemory(), activeRouteId: past.route ?? 'la_linea', savedAllies: [...(past.saved ?? [])], facts: [...(past.facts ?? [])] }), lost);
  const count = (m: ReturnType<typeof muster>) => [m.north.length, m.centre.length, m.south.length];
  assert.deepEqual(count(muster(ALL)), [6, 10, 9]);
  assert.deepEqual(muster(ALL).south.slice(0, 2).map((p) => p.kind), ['yhara', 'ithe']);
  assert.equal([...muster(ALL).north, ...muster(ALL).centre, ...muster(ALL).south].filter((p) => p.kind === 'nueve').length, 8);
  assert.deepEqual(count(muster({})), [0, 4, 0], 'on the route of the line, Kael and three');
  assert.deepEqual(count(muster({}, true)), [0, 3, 0], 'and one less if somebody followed a voice');
  assert.deepEqual(count(muster({ route: 'la_orilla', facts: ['act3.debt.broken'] })), [0, 3, 3], 'strained: Yhara and two');
  assert.deepEqual(muster(NONE).south, []);
});

test('nobody fires until Kael has put everybody in their place, and the four assaults come whoever is there', () => {
  inDeposito(ALL, (rig) => {
    tick(rig, 1);
    assert.ok(!isFighting(rig) && areRegionDoorsHeld(rig.world), 'the doors are shut and nobody has come yet');
    assert.equal(kindsOf(rig, 'n').length, 6);
    safe(rig, RULES.prologueMaxSec + 2, undefined, () => isFighting(rig));
    assert.ok(isFighting(rig));
    for (const text of [LINES.north.veyra, LINES.sight.ithe]) assert.ok(rig.said.has(text), text);
    let most = 0;
    safe(rig, 130, () => { keepLine(rig); most = Math.max(most, rig.world.livingEnemyCount()); if (sent(rig) >= 4) wipe(rig); }, () => !isFighting(rig));
    assert.equal(sent(rig), DEPOSITO_ASSAULTS.length);
    assert.ok(most <= RULES.maxAlive + 3, `${most} at once: no more but the dead that get up`);
    assert.ok(region(rig).state.clearedZoneIds.includes(DEPOSITO_ZONE));
    assert.ok(getLine(rig.world)!.soldiers.every((s) => !s.fights), 'Ada is only yours');
    safe(rig, 14);
    assert.ok(rig.said.has(LINES.last.yhara) && rig.said.has(LINES.last.veyra));
    assert.equal(Object.values(LINES.last).filter((t) => rig.said.has(t)).length, RULES.lastWords);
  });
});

test('with nobody left the way is open, they come for you, and it can still be won alone', () => {
  inDeposito(NONE, (rig) => {
    safe(rig, 20, undefined, () => isFighting(rig));
    assert.ok(rig.said.has(LINES.sight.hostile));
    assert.deepEqual([kindsOf(rig, 'n').length, kindsOf(rig, 's').length], [0, 0]);
    safe(rig, 5);
    for (const s of getLine(rig.world)!.soldiers) Object.assign(s.wound, { state: 'retired', aguante: 0 });
    safe(rig, 8);
    assert.ok(rig.said.has(LINES.broken.south), 'who passes is said once');
    safe(rig, 120, () => wipe(rig), () => !isFighting(rig));
    safe(rig, 4);
    assert.ok(region(rig).state.clearedZoneIds.includes(DEPOSITO_ZONE));
    assert.ok(rig.said.has(LINES.last.nobody));
  });
});

test('the Vigil attacks the north without ranks, and with Veyra there nobody of theirs does', () => {
  for (const [facts, isVigil] of [[[], true], [['act3.veyra.parley'], false]] as const) {
    inDeposito({ facts }, (rig) => {
      safe(rig, 60, () => { if (sent(rig) < 2) wipe(rig); }, () => sent(rig) >= 2);
      tick(rig, 0.2);
      const north = rig.world.enemies.filter((e) => e.y < 6 * 64);
      assert.ok(north.length >= 4);
      assert.equal(north.every((e) => e.mareaRank === undefined), isVigil);
    });
  }
});

const SURRENDER: Past = { route: 'la_orilla', facts: ['act1.truce.broken'] };
const mark = (rig: Rig, choice: string) => getStoryMarkers(rig.world).find((m) => m.beatId === 'deposito_weapon' && m.choiceId === choice);

test('after a broken truce Yhara wants your weapon: it is hers until it is over, and then it comes back', () => {
  inDeposito(SURRENDER, (rig) => {
    const { world } = rig;
    safe(rig, 2);
    world.player.unlockedWeapons = ['stinger', 'flick'];
    world.player.activeWeapon = 'stinger';
    getPlayerAmmo(world, world.player).rounds.stinger = 20;
    useMarker(rig, mark(rig, 'give')!);
    assert.ok(isWeaponHandedOver(world, world.player));
    assert.ok(kindsOf(rig, 's').includes('yhara'));
    const before = world.shotsFired;
    rig.ctrl.input.setVirtualAim(1, 0, true);
    tick(rig, 0.6);
    assert.equal(world.shotsFired, before, 'it does not fire');
    world.switchWeapon('flick');
    tick(rig, 0.6);
    assert.ok(world.shotsFired > before, 'the other one does');
    rig.ctrl.input.setVirtualAim(1, 0, false);
    world.switchWeapon('stinger');
    safe(rig, 160, () => { keepLine(rig); wipe(rig); }, () => region(rig).state.clearedZoneIds.includes(DEPOSITO_ZONE));
    assert.ok(!isWeaponHandedOver(world, world.player));
  });
});

test('keeping it, or saying nothing, sends her and hers away', () => {
  for (const isSaid of [true, false]) {
    inDeposito(SURRENDER, (rig) => {
      safe(rig, 2);
      if (isSaid) useMarker(rig, mark(rig, 'keep')!);
      else safe(rig, 60, undefined, () => isFighting(rig));
      safe(rig, 8);
      assert.deepEqual(kindsOf(rig, 's'), []);
      assert.ok(!isWeaponHandedOver(rig.world, rig.world.player));
    });
  }
});

test('with nobody to translate, the third assault empties the south; with Ithe there, it does not', () => {
  for (const [fact, moves] of [['act1.truce.watched', true], ['act1.truce.teru_shot', false]] as const) {
    inDeposito({ facts: [fact] }, (rig) => {
      toThird(rig);
      safe(rig, 6, () => keepLine(rig));
      const yhara = getLine(rig.world)!.soldiers.find((s) => s.kind === 'yhara')!;
      assert.equal(yhara.post.y < 12 * 64, moves);
      safe(rig, 8, () => keepLine(rig));
      assert.equal(rig.said.has(LINES.broken.south), moves);
    });
  }
});

test('whoever believed the echo hears the voice here: the centre walks out behind it until somebody shuts it up', () => {
  inDeposito({ saved: ['ilsa'], believes: true }, (rig) => {
    safe(rig, 2);
    const ilsa = () => getLine(rig.world)!.soldiers.find((s) => s.kind === 'ilsa')!;
    const home = { ...ilsa().post };
    toThird(rig);
    tick(rig, 0.3);
    const voices = () => rig.world.enemies.filter((e) => e.archetype === 'resonante_portavoz' && !e.dying);
    assert.equal(voices().length, RULES.portavoces);
    safe(rig, 4, () => keepLine(rig));
    assert.ok(rig.said.has(LINES.falseVoice));
    assert.ok(ilsa().post.x - home.x > 3 * 64 || ilsa().x - home.x > 3 * 64);
    for (const e of voices()) rig.world.damageEnemy(e, 99999, 1, 0, false);
    safe(rig, 2, () => keepLine(rig));
    assert.ok(Math.hypot(ilsa().post.x - home.x, ilsa().post.y - home.y) < 40);
  });
});

test('whoever did not listen pays for it in the crater: the soldier who walked ahead goes, and his place stays empty', () => {
  for (const believes of [undefined, false, true]) {
    inAct4('CRATER', FALSE_VOICE_ROOM, { believes }, (rig) => {
      const { state, sector } = region(rig);
      for (const z of sector.encounterZones) { state.clearedZoneIds.push(z.zoneId); state.triggeredZoneIds.push(z.zoneId); }
      assert.ok(state.clearedZoneIds.includes(FALSE_VOICE_ZONE));
      safe(rig, 14);
      const voices = rig.world.enemies.filter((e) => e.archetype === 'resonante_portavoz').length;
      if (believes) {
        assert.equal(voices, 0);
        assert.ok(!ensureAct4StoryState(rig.world).lostLineSoldier);
        return;
      }
      assert.equal(voices, RULES.portavoces);
      assert.ok(areRegionDoorsHeld(rig.world));
      assert.ok(ensureAct4StoryState(rig.world).lostLineSoldier, 'silence is not listening');
      safe(rig, 3, () => wipe(rig));
      assert.ok(!areRegionDoorsHeld(rig.world));
      assert.ok(rig.said.has(FALSE_VOICE.over));
      rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_l5_tribunal');
      rig.ctrl.enterWorldRegion('cenizasAct4', FALSE_VOICE_ROOM);
      safe(rig, 6);
      assert.equal(rig.world.enemies.filter((e) => e.archetype === 'resonante_portavoz').length, 0, 'once');
    });
  }
});

test('Nadir goes up the tower when a way in is lost; if you finished Lía, only if you ask her', () => {
  for (const isAsked of [false, true]) {
    inDeposito({ facts: ['act2.nadir.joined', ...(isAsked ? ['act1.lia.finished' as const] : [])] }, (rig) => {
      const nadir = () => getCompanion(rig.world, 'nadir')!;
      const keep = (): void => { keepLine(rig); nadir().wound.aguante = 6; };
      safe(rig, 20, undefined, () => isFighting(rig));
      safe(rig, 4, keep);
      if (isAsked) {
        assert.ok(!nadir().up);
        useMarker(rig, getStoryMarkers(rig.world).find((m) => m.beatId === 'deposito_tower')!);
      }
      safe(rig, 15, keep, () => nadir().up);
      assert.ok(nadir().up);
      const shots = nadir().shots;
      getPlayerAmmo(rig.world, rig.world.player).reserve.light = 90;
      safe(rig, 8, keep);
      assert.ok(nadir().shots > shots, 'she sees them over the walls');
      safe(rig, 160, () => { keep(); wipe(rig); }, () => !isFighting(rig));
      safe(rig, 1);
      assert.ok(!nadir().up, 'and comes down when it is over');
    });
  }
});

test('the nine get up alone and nobody can hold them up; the rain tires the rest unless the filters of Leal are theirs', () => {
  const dryAfter = (past: Past): number => {
    let left = 0;
    inDeposito(past, (rig) => {
      safe(rig, 20, undefined, () => isFighting(rig));
      const line = getLine(rig.world)!;
      const nine = line.soldiers.find((s) => s.kind === 'nueve');
      if (nine) Object.assign(nine.wound, { state: 'wounded', aguante: 0, retireTimer: 8 });
      safe(rig, 20, () => { rig.world.enemies = []; });
      if (nine) assert.equal(nine.wound.state, 'active');
      const yhara = line.soldiers.find((s) => s.kind === 'yhara')!;
      left = yhara.wound.aguante;
      assert.ok(left >= 1);
    });
    return left;
  };
  assert.ok(dryAfter(ALL) > dryAfter({ ...ALL, facts: ALL.facts!.filter((f) => f !== 'act4.leal.spared') }));
});

test('a run saved in the middle starts the battle again, with the weapon back in your hands', () => {
  inDeposito({ ...SURRENDER, believes: false }, (rig) => {
    safe(rig, 2);
    useMarker(rig, mark(rig, 'give')!);
    safe(rig, 40, undefined, () => isFighting(rig));
    safe(rig, 4);
    const session = createRunSessionState();
    const save = JSON.parse(JSON.stringify(captureRunSuspendSave(rig.world, session, 'room_calm')));
    applyRunSuspendSave(rig.world, save, session);
    assert.ok(!isWeaponHandedOver(rig.world, rig.world.player));
    rig.world.enemies = [];
    tick(rig, 0.5);
    assert.ok(!isFighting(rig));
    assert.ok(ensureAct4StoryState(rig.world).lostLineSoldier, 'and whoever was lost is still lost');
    assert.ok(kindsOf(rig, 's').includes('yhara'), 'the line is set again');
  });
});

test('in every plan of the room everybody stands on the floor and in sight of their way in', () => {
  const plans = new Set<string>();
  for (let i = 0; i < 14; i++) {
    inDeposito(ALL, (rig) => {
      safe(rig, 6);
      const { sector, state } = region(rig);
      plans.add(sector.collisionGrid.join(''));
      const { soldiers, props } = getLine(rig.world)!;
      for (const s of soldiers) {
        assert.ok(canStand(rig.world, sector, state, s.post.x, s.post.y), `${s.id} in plan ${plans.size}`);
        assert.ok(Math.hypot(s.x - s.post.x, s.y - s.post.y) < 40 || LINE_KIND_MAP[s.kind].side !== 'pacto', `${s.id} got there`);
      }
      const tower = props.find((p) => p.kind === 'tower')!;
      assert.ok(canStand(rig.world, sector, state, tower.x, tower.y));
      const spots = soldiers.map((s) => `${Math.round(s.post.x / 24)},${Math.round(s.post.y / 24)}`);
      assert.equal(new Set(spots).size, spots.length, 'nobody stands on somebody');
    }, `PLANO${i}`);
  }
  assert.ok(plans.size >= 3, `${plans.size} plans seen`);
});
