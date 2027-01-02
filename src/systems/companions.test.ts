import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity, StoryFactId, Vec2 } from '../core/types';
import { createRunSessionState } from '../core/world/runStateStore';
import type { CampaignActId } from '../data/campaignActs';
import { COMPANION_LINES, COMPANION_RULES, LEAL_RULES, NADIR_RULES, type CompanionId } from '../data/companions';
import { RAIN_RULES } from '../data/corrosiveRain';
import { AMMO_TABLE, getWeaponCalibre } from '../data/ammoTable';
import { bindRunSaveEvents, checkpointRoomEntry } from '../core/controller/controllerSaveActions';
import { WEAPON_LIST } from '../data/weapons';
import { createEnemy } from '../entities/Enemy';
import { getPlayerAmmo } from './ammo';
import { anhelNameOf, getCompanion, getCompanions } from './companions';
import { sanitizeCompanionRunState } from './companionTypes';
import { isRainingOn } from './corrosiveRain';
import { resolveEnemyTarget } from './enemyAI/enemyAITactics';
import { getPlayerMedkitState } from './medkitSystem';
import { settleSquadAllyBandage } from './squadAllyWounds';
import { getStoryFigures, getStoryMarkers, getStoryPlaces } from './story/storyBeatDriver';
import { DT, listen, makeRig, place, region, tick, tickRaw, useMarker, withFreshSaves, type Rig } from './story/storySceneRig.testkit';
import { getMagazineSize } from './weapons/weaponMounts';
import { findWalkableSectorPosition } from './worldRegionCollision';

const JOINED: Readonly<Record<CompanionId, StoryFactId>> = { nadir: 'act2.nadir.joined', anhel: 'act3.anhel.joined', goran_leal: 'act4.leal.spared' };
const REGIONS: Readonly<Partial<Record<CampaignActId, string>>> = { act_2_crucible: 'crucible_region_1', act_3_veil: 'voltaic_sanctum_2', act_4_ashes: 'cenizasAct4' };

/** An outing with whoever joined before it, in one of the rooms of its act, and with nobody else in it. */
function outing(seed: string, act: CampaignActId, room: string, who: readonly CompanionId[], facts: readonly StoryFactId[] = []): Rig {
  updateNarrativeMemory({ facts: [...getNarrativeMemory().facts, ...who.map((id) => JOINED[id]), ...facts] });
  const rig = makeRig(seed);
  launchExpeditionFromHub(rig.ctrl, rig.state, act);
  tick(rig, 0.1);
  rig.ctrl.enterWorldRegion(REGIONS[act]!, room);
  tick(rig, 0.1);
  return rig;
}

const empty = (rig: Rig): void => {
  const { state, sector } = region(rig);
  rig.world.enemies.length = 0;
  rig.world.runtime.risingCorpses.length = 0;
  for (const z of sector.encounterZones) if (!state.clearedZoneIds.includes(z.zoneId)) state.clearedZoneIds.push(z.zoneId);
  state.activeEncounterZoneId = null;
  rig.world.encounter.pendingWaveTelegraphs = [];
  tick(rig, DT);
};

/** A soldier who only stands there, near a place of the floor. */
function dummy(rig: Rig, at: Vec2): EnemyEntity {
  const { sector, state } = region(rig);
  const e = createEnemy(rig.world.allocId(), 'sniper', findWalkableSectorPosition(sector, state, at.x, at.y), 1, rig.world.rng, {});
  Object.assign(e, { hp: 1e6, maxHp: 1e6, faction: 'marea', stunTimer: 1e6, speed: 0, baseSpeed: 0, shield: 0 });
  rig.world.enemies.push(e);
  return e;
}

const far = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
const ids = (rig: Rig): string[] => getCompanions(rig.world).map((c) => c.id);
const LIGHT = WEAPON_LIST.find((w) => getWeaponCalibre(w.id) === 'light')!.id;


test('whoever joined the story walks with you in the acts that are theirs, two at most, and nowhere else', () => {
  const cases: Array<[CampaignActId, string, CompanionId[], string[]]> = [
    ['act_2_crucible', 'ruined_courtyard', [], []],
    ['act_2_crucible', 'ruined_courtyard', ['nadir', 'anhel', 'goran_leal'], ['nadir']],
    ['act_3_veil', 'relay_overlook', ['nadir', 'anhel', 'goran_leal'], ['nadir', 'anhel']],
    ['act_4_ashes', 'cenizas_l1_trinchera_caidos', ['nadir', 'anhel', 'goran_leal'], ['nadir', 'anhel']],
    ['act_4_ashes', 'cenizas_l1_trinchera_caidos', ['anhel'], ['anhel']],
  ];
  for (const [act, room, who, expected] of cases) withFreshSaves(() => {
    const rig = outing('QUIEN', act, room, who);
    assert.deepEqual(ids(rig), expected, `${act} with ${who.join()}`);
  });
  withFreshSaves(() => {
    const rig = outing('POZO', 'act_2_crucible', 'descenso_p1', ['nadir']);
    assert.deepEqual(ids(rig), [], 'she stays at the hatch');
    listen(rig);
    assert.ok(rig.said.has(COMPANION_LINES.nadir.descent));
  });
});

test('they join in the scene itself: whoever waits in the yard starts walking, and is not drawn twice', () => {
  withFreshSaves(() => {
    const rig = outing('PATIO', 'act_2_crucible', 'ruined_courtyard', []);
    empty(rig);
    tick(rig, 0.1);
    const mark = getStoryMarkers(rig.world).find((m) => m.beatId === 'nadir')!;
    assert.ok(getStoryPlaces(rig.world).some((p) => p.key === 'nadir_joins'));
    useMarker(rig, mark);
    tick(rig, 0.1);
    assert.deepEqual(ids(rig), ['nadir']);
    assert.ok(far(getCompanion(rig.world, 'nadir')!, mark) < 130, 'from where she was');
    assert.equal(getStoryPlaces(rig.world).length, 0);
  });
});

test('Nadir covers you from near, or from the other side of the room when Lía was finished', () => {
  for (const [facts, near] of [[['act1.lia.rested'], true], [['act1.lia.finished'], false], [[], true]] as const) withFreshSaves(() => {
    const rig = outing('LIA', 'act_2_crucible', 'ruined_courtyard', ['nadir'], facts);
    empty(rig);
    const p = rig.world.player;
    dummy(rig, { x: p.x + 420, y: p.y });
    dummy(rig, { x: p.x + 700, y: p.y + 200 });
    tick(rig, 5);
    const nadir = getCompanion(rig.world, 'nadir')!;
    assert.ok(nadir.post, 'she has a place');
    assert.ok(far(nadir, nadir.post!) < 20, 'and is in it');
    assert.equal(far(nadir, p) <= NADIR_RULES.nearReachPx + 20, near, `${facts.join()}: ${Math.round(far(nadir, p))} px`);
    if (!near) assert.ok(far(nadir, p) >= NADIR_RULES.farFromPx - 20);
    const at = { ...nadir.post! };
    tick(rig, 3);
    assert.deepEqual(nadir.post, at, 'she does not leave it while she sees somebody');
    nadir.wound.aguante -= 1;
    const before = nadir.postAguante;
    tick(rig, DT);
    assert.notEqual(nadir.postAguante, before, 'hurt, she looks for another');
    rig.world.enemies.length = 0;
    tick(rig, 2);
    assert.equal(nadir.post, null);
    assert.ok(far(nadir, p) < 120, 'when it is over she comes back');
  });
});

test('she misses one of every nine, always the same for a seed, and says so after eight', () => {
  const shots = (seed: string): string => {
    let out = '';
    withFreshSaves(() => {
      const rig = outing(seed, 'act_2_crucible', 'ruined_courtyard', ['nadir']);
      empty(rig);
      const p = rig.world.player;
      const e = dummy(rig, { x: p.x + 380, y: p.y });
      let hp = e.hp;
      rig.world.bus.on('companionShot', () => { out += e.hp < hp ? 'x' : '-'; hp = e.hp; });
      tick(rig, NADIR_RULES.shotEverySec * 20);
      assert.ok(rig.said.has(COMPANION_LINES.nadir.eight));
    });
    return out;
  };
  const first = shots('NUEVE');
  assert.ok(first.length >= 18, first);
  for (let i = 0; i + 9 <= first.length; i++) assert.equal([...first.slice(i, i + 9)].filter((s) => s === '-').length, 1, first);
  assert.equal(shots('NUEVE'), first);
  assert.ok(['A', 'B', 'C', 'D'].some((seed) => shots(seed).indexOf('-') !== first.indexOf('-')), 'another seed misses another one');
});

test('each of her shots comes out of your reserve, and the last magazine is yours', () => {
  withFreshSaves(() => {
    const rig = outing('BALAS', 'act_2_crucible', 'ruined_courtyard', ['nadir']);
    empty(rig);
    const { world } = rig;
    const p = world.player;
    p.unlockedWeapons = [LIGHT];
    p.activeWeapon = LIGHT;
    const ammo = getPlayerAmmo(world, p);
    ammo.reserve.light = AMMO_TABLE.light.maxReserve;
    dummy(rig, { x: p.x + 380, y: p.y });
    let fired = 0;
    world.bus.on('companionShot', () => { fired += 1; });
    while (fired < 3) tick(rig, 0.1);
    assert.equal(ammo.reserve.light, AMMO_TABLE.light.maxReserve - 3 * NADIR_RULES.reserveCost.light);
    tick(rig, 90);
    const size = getMagazineSize(p, LIGHT);
    assert.ok(ammo.reserve.light >= size && ammo.reserve.light < size + NADIR_RULES.reserveCost.light, `${ammo.reserve.light} left, a magazine is ${size}`);
    const before = fired;
    tick(rig, 5);
    assert.equal(fired, before);
    assert.ok(rig.said.has(COMPANION_LINES.nadir.dry));
  });
});

test('she leaves names, whoever gave up and a boss about to fall to you', () => {
  withFreshSaves(() => {
    const rig = outing('AJENO', 'act_2_crucible', 'ruined_courtyard', ['nadir']);
    empty(rig);
    const p = rig.world.player;
    const e = dummy(rig, { x: p.x + 380, y: p.y });
    let fired = 0;
    rig.world.bus.on('companionShot', () => { fired += 1; });
    const isLeft = (over: Partial<EnemyEntity>): void => {
      const was = { ...e };
      Object.assign(e, over);
      fired = 0;
      tick(rig, 4);
      assert.equal(fired, 0, JSON.stringify(over));
      for (const key of Object.keys(over)) Object.assign(e, { [key]: was[key as keyof EnemyEntity] });
    };
    isLeft({ fallenEchoAllyId: 'teo' });
    isLeft({ isBoss: true, hp: e.maxHp * COMPANION_RULES.bossShareLeft });
    tick(rig, 4);
    assert.ok(fired > 0);
  });
});

test('the Noise goes to the lantern of Anhel, and after the watch is relieved there is no lantern', () => {
  withFreshSaves(() => {
    updateNarrativeMemory({ restedNames: ['rosa_uran'] });
    const rig = outing('FAROL', 'act_3_veil', 'relay_overlook', ['anhel']);
    empty(rig);
    const { world } = rig;
    tick(rig, 1);
    const anhel = getCompanion(world, 'anhel')!;
    assert.deepEqual([anhel.lit, anhel.names], [true, true]);
    const p = world.player;
    const e = dummy(rig, { x: p.x + 200, y: p.y });
    const goesForHim = (): boolean => resolveEnemyTarget(world, e).slot === -1;
    Object.assign(e, { x: p.x + 100, y: p.y });
    Object.assign(anhel, { x: p.x - 30, y: p.y });
    assert.equal(goesForHim(), false, 'a soldier goes for the nearest');
    e.faction = 'levantado';
    assert.equal(goesForHim(), true, 'the Noise goes to the light');
    updateNarrativeMemory({ facts: [...getNarrativeMemory().facts, 'act4.watch.relieved'] });
    tick(rig, DT);
    Object.assign(anhel, { x: p.x - 30, y: p.y });
    Object.assign(e, { x: p.x + 100, y: p.y });
    assert.deepEqual([anhel.lit, anhel.names, goesForHim()], [false, false, false]);
    listen(rig);
    assert.ok(rig.said.has(COMPANION_LINES.anhel.unlit));
  });
  withFreshSaves(() => {
    const rig = outing('FAROL', 'act_3_veil', 'relay_overlook', ['anhel']);
    assert.equal(getCompanion(rig.world, 'anhel')!.names, false, 'who never laid a name to rest does not read them');
    assert.equal(anhelNameOf('FAROL', 7), anhelNameOf('FAROL', 7));
  });
});

test('Leal halves the rain beside him, asks for a medkit in each refuge and waits there without it', () => {
  withFreshSaves(() => {
    const rig = outing('PEAJE', 'act_4_ashes', 'cenizas_r2_puesto_lluvia', ['goran_leal', 'nadir']);
    const { world } = rig;
    assert.deepEqual(ids(rig), ['nadir'], 'he stops at the door');
    const kit = getPlayerMedkitState(world, world.player);
    kit.charges = 0;
    tick(rig, 0.1);
    const mark = () => getStoryMarkers(world).find((m) => m.beatId === 'refuge_goran_leal')!;
    assert.equal(mark().locked, true);
    assert.equal(mark().answeredBy, 'answer', 'a guest does not spend it');
    kit.charges = 2;
    tick(rig, 0.1);
    useMarker(rig, mark());
    assert.deepEqual([ids(rig), kit.charges], [['nadir', 'goran_leal'], 2 - LEAL_RULES.tollMedkits]);
    rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_r2_puesto_lluvia');
    tick(rig, 0.2);
    assert.deepEqual([ids(rig), kit.charges], [['nadir', 'goran_leal'], 1], 'once in each one');
    rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_r1_tercer_poste');
    tick(rig, 0.2);
    assert.deepEqual(ids(rig), ['nadir'], 'another refuge, another medkit');
  });
});

test('in Act 4 the third one waits in the refuges and you choose who comes', () => {
  withFreshSaves(() => {
    const rig = outing('TRES', 'act_4_ashes', 'cenizas_r1_tercer_poste', ['nadir', 'anhel', 'goran_leal']);
    assert.deepEqual(ids(rig), ['nadir', 'anhel']);
    assert.ok(getStoryFigures(rig.world).some((f) => f.id === 'goran_leal'), 'he is there');
    const swap = getStoryMarkers(rig.world).filter((m) => m.beatId === 'refuge_goran_leal').map((m) => m.choiceId);
    assert.deepEqual(swap, ['swap_nadir', 'swap_anhel']);
    useMarker(rig, getStoryMarkers(rig.world).find((m) => m.choiceId === 'swap_anhel')!);
    assert.deepEqual(ids(rig), ['nadir', 'goran_leal']);
    tick(rig, 0.2);
    assert.ok(getStoryFigures(rig.world).some((f) => f.id === 'anhel'));
    rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_r2_puesto_lluvia');
    tick(rig, 0.2);
    assert.ok(getStoryMarkers(rig.world).some((m) => m.beatId === 'refuge_anhel'), 'whoever waits is in the next one too');
  });
});

test('hurt they kneel, leave for the outing and come back with a bandage, also through a save', () => {
  withFreshSaves(() => {
    const rig = outing('VENDA', 'act_2_crucible', 'ruined_courtyard', ['nadir']);
    const { world } = rig;
    bindRunSaveEvents(rig.ctrl, rig.state);
    checkpointRoomEntry(rig.ctrl, rig.state);
    empty(rig);
    tick(rig, 0.2);
    // Somebody far away keeps the room at war.
    const p = world.player;
    dummy(rig, { x: p.x + 900, y: p.y + 300 });
    const nadir = getCompanion(world, 'nadir')!;
    nadir.wound.aguante = 1;
    world.spawnProjectile({
      owner: 'enemy', kind: 'bolt', x: nadir.x, y: nadir.y, vx: 0, vy: 0, radius: 6, damage: 1, damageAmount: 1, manaRefund: 0, maxLife: 2, pierceLeft: 0, color: '#f43f5e',
    });
    tick(rig, DT);
    assert.equal(nadir.wound.state, 'wounded');
    place(rig, p.x + 500, p.y);
    for (let i = 0; i < 60 * 9 && world.runtime.companions!.field.length > 0; i++) tick(rig, DT);
    assert.deepEqual([ids(rig), world.runtime.companions!.retired], [[], ['nadir']]);
    assert.ok(getNarrativeMemory().bandagedAllies.includes('nadir'));
    assert.deepEqual(rig.state.roomEntryCheckpoint!.world.runtime.companions?.retired, ['nadir'], 'closing the game does not bring her back');
    rig.ctrl.enterWorldRegion('crucible_region_1', 'collapsed_gallery');
    tick(rig, 0.2);
    assert.deepEqual(ids(rig), [], 'gone for the whole outing');
  });
  withFreshSaves(() => {
    updateNarrativeMemory({ bandagedAllies: ['nadir'] });
    const rig = outing('VENDA', 'act_2_crucible', 'ruined_courtyard', ['nadir']);
    assert.equal(getCompanion(rig.world, 'nadir')!.wound.bandaged, true);
    settleSquadAllyBandage(rig.world);
    assert.deepEqual(getNarrativeMemory().bandagedAllies, []);
  });
});

test('a run saved before they could come loads, and they are there; a broken one never breaks', () => {
  withFreshSaves(() => {
    const rig = outing('VIEJA', 'act_3_veil', 'relay_overlook', ['nadir', 'anhel']);
    empty(rig);
    tick(rig, 0.2);
    const save = captureRunSuspendSave(rig.world, createRunSessionState(), 'room_entry')!;
    assert.deepEqual(save.world.runtime.companions?.field.map((c) => c.id), ['nadir', 'anhel']);
    applyRunSuspendSave(rig.world, save);
    assert.deepEqual(ids(rig), ['nadir', 'anhel']);
    const old = structuredClone(save);
    delete (old.world.runtime as Partial<typeof old.world.runtime>).companions;
    applyRunSuspendSave(rig.world, old);
    assert.equal(rig.world.runtime.companions, null);
    tickRaw(rig);
    assert.deepEqual(ids(rig), ['nadir', 'anhel']);
  });
  for (const raw of [undefined, 3, [], 'x']) assert.equal(sanitizeCompanionRunState(raw), null);
  const broken = sanitizeCompanionRunState({ field: [{ id: 'nadir', x: 'a' }, { id: 'nadir' }, { id: 'kael' }, null], waiting: ['anhel', 'anhel', 9], retired: 4 })!;
  assert.deepEqual([broken.field.map((c) => [c.id, c.x, c.wound.state]), broken.waiting, broken.retired], [[['nadir', 0, 'active']], ['anhel'], []]);
});

test('Nadir looks for a roof to shoot from, and the rain tires them without putting them on their knees', () => {
  withFreshSaves(() => {
    const rig = outing('TECHO', 'act_4_ashes', 'cenizas_l1_trinchera_caidos', ['nadir', 'anhel']);
    empty(rig);
    const { world } = rig;
    const { sector } = region(rig);
    place(rig, sector.widthPx * 0.3, sector.heightPx * 0.5);
    dummy(rig, { x: sector.widthPx * 0.6, y: sector.heightPx * 0.5 });
    tick(rig, 3);
    const nadir = getCompanion(world, 'nadir')!;
    assert.ok(nadir.post);
    assert.equal(isRainingOn(world, nadir), false, `at ${Math.round(nadir.x)},${Math.round(nadir.y)}`);
    const anhel = getCompanion(world, 'anhel')!;
    world.enemies.length = 0;
    const open = { x: sector.widthPx * 0.3, y: sector.heightPx * 0.5 };
    for (let i = 0; i < 60 * 12; i++) {
      world.enemies.length = 0;
      place(rig, open.x, open.y);
      Object.assign(anhel, open);
      tick(rig, DT);
    }
    assert.equal(isRainingOn(world, open), true);
    const lost = 6 - anhel.wound.aguante - Math.floor(12 / RAIN_RULES.companionBiteSec);
    assert.ok(anhel.wound.state === 'active' && (lost === 0 || lost === 1), `${anhel.wound.aguante} left`);
    anhel.wound.aguante = 1;
    for (let i = 0; i < 60 * 6; i++) {
      world.enemies.length = 0;
      Object.assign(anhel, open);
      tick(rig, DT);
    }
    assert.deepEqual([anhel.wound.state, anhel.wound.aguante], ['active', 1]);
  });
});
