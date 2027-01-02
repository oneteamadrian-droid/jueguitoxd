import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import type { NetWorldSnapshot } from '../core/net/netTypes';
import { resolveHubNpcDialogue } from '../core/rpg/campaignSanitizer';
import { createEmptyRpgProfile } from '../core/rpg/rpgCharacter';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { EnemyEntity, StoryFactId } from '../core/types';
import { createRunSessionState } from '../core/world/runStateStore';
import { ACT_CLIMAXES } from '../data/roomClimax';
import { CAMPAIGN_ACTS, type CampaignActId } from '../data/campaignActs';
import { DEPOSITO_ASSAULTS, DEPOSITO_ROOM, DEPOSITO_ZONE } from '../data/deposito';
import { ECHO_NAME_RULES } from '../data/echoNames';
import { ANHEL_ECHO, NADIR_ECHO, NAMELESS } from '../data/fallenEchoes';
import { HUB_NPC_MAP } from '../data/hubNpcs';
import { FALLEN_ALLY_IDS, type FallenAllyId } from '../data/squadAllies';
import { decodeEncounterWire, encodeEncounterWire } from '../engine/net/encounterNetCodec';
import type { CompactWireSnapshot } from '../engine/net/netProtocol';
import { resolveAmarraResidentLine } from './amarraLivingHub';
import { nameForTheList } from './companionEchoes';
import { isFairTarget } from './companions';
import { layBodyOnTheFloor } from './corpseRising';
import { isEchoWavering } from './echoWavering';
import { getRoomSolids } from './enemyAI/squadTacticsBrain';
import { hasClearLineOfSight } from './enemyAI/tacticalGeometry';
import { sanitizeFallenEchoRunState } from './fallenEchoSystem';
import { getLine } from './lineSoldierTypes';
import { makeRig, place, region, tick, withFreshSaves, type Rig } from './story/storySceneRig.testkit';
import { nextLayoutSeedAfterDeath } from './regionVariation';
import { transitionWorldRegionSector } from './worldRegionRuntime';

const ACTS = CAMPAIGN_ACTS.slice(1).map((act) => act.id);
const echoOf = (rig: Rig): EnemyEntity | undefined => rig.world.enemies.find((e) => e.fallenEchoAllyId && !e.dying);
const wound = (rig: Rig): number => rig.world.player.maxHp - rig.world.player.hp;

/** An outing that begins with these already lost. */
function outing(act: CampaignActId, seed: string, lost: readonly FallenAllyId[], play: (rig: Rig) => void, facts: readonly StoryFactId[] = []): void {
  withFreshSaves(() => {
    updateNarrativeMemory({ fallenAllies: [...lost], facts: [...getNarrativeMemory().facts, ...facts] });
    const rig = makeRig(seed);
    launchExpeditionFromHub(rig.ctrl, rig.state, act);
    play(rig);
  });
}

interface Met { readonly zone: string; readonly who: FallenAllyId }

/** Every room in walking order, and every fight of it over as soon as it starts. */
function walk(rig: Rig, until: (met: readonly Met[]) => boolean = () => false): Met[] {
  const met: Met[] = [];
  const { world } = rig;
  const order = new Map((ACT_CLIMAXES[region(rig).region.regionId]?.rooms ?? []).map((r, i): [string, number] => [r.sectorId, i]));
  const rooms = [...region(rig).region.sectors].filter((s) => s.encounterZones.length > 0).sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
  for (const sector of rooms) {
    if (region(rig).sector.id !== sector.id) transitionWorldRegionSector(world, sector.id, sector.spawns[0].spawnId);
    // In the Deposito the first shot is theirs, and it takes them a while.
    const wait = sector.id === DEPOSITO_ROOM ? 1 : 0.05;
    for (let i = 0; i < 12 * sector.encounterZones.length || (wait === 1 && i < 50 && !region(rig).state.clearedZoneIds.includes(DEPOSITO_ZONE)); i++) {
      tick(rig, wait);
      const { state } = region(rig);
      const zone = state.activeEncounterZoneId;
      const echo = echoOf(rig);
      if (echo && zone) met.push({ zone, who: echo.fallenEchoAllyId! });
      world.enemies = [];
      if (until(met)) return met;
      if (!zone) { state.nextFightDelaySec = 0; continue; }
      state.clearedZoneIds.push(zone);
      state.activeEncounterZoneId = null;
      state.nextFightDelaySec = 0;
    }
  }
  return met;
}

test('whoever was lost waits in one fight of every outing from Act 2 on, one at a time', () => {
  for (const act of ACTS) {
    FALLEN_ALLY_IDS.forEach((who, i) => {
      if (act === 'act_4_ashes' && who === 'nadir') return;
      outing(act, `ECO${i}`, [who], (rig) => {
        const met = walk(rig);
        assert.deepEqual(met.map((m) => m.who), [who], `${act}: ${who}, once`);
        assert.ok(!met[0].zone.startsWith('descenso'), 'not at the bottom of the shaft');
        if (act === 'act_5_throne') assert.equal(met[0].zone, 'tr_l2_salon_armies');
      });
    });
  }
  outing(ACTS[0], 'NADIE', [], (rig) => assert.deepEqual(walk(rig), []));
  outing(CAMPAIGN_ACTS[0].id, 'PRIMERO', ['ilsa', 'nadir', 'anhel'], (rig) => assert.deepEqual(walk(rig), [], 'the first act is the one of those who are still here'));
});

test('with several missing the seed chooses, and whoever rests does not come back', () => {
  const seen = new Set<FallenAllyId>();
  for (const seed of ['UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS']) {
    outing(ACTS[0], seed, ['nadir', 'anhel'], (rig) => {
      const met = walk(rig, (so) => so.length > 0);
      assert.equal(met.length, 1);
      seen.add(met[0].who);
    });
  }
  assert.deepEqual([...seen].sort(), ['anhel', 'nadir']);
  outing(ACTS[0], 'UNO', ['nadir', 'anhel'], (rig) => {
    updateNarrativeMemory({ restedNames: ['nadir', 'anhel'] });
    assert.deepEqual(walk(rig), []);
  });
});

test('the outing in which they fall does not see them, and the next one does', () => {
  outing(ACTS[0], 'HOY', [], (rig) => {
    updateNarrativeMemory({ fallenAllies: ['anhel'] });
    assert.deepEqual(walk(rig), []);
    launchExpeditionFromHub(rig.ctrl, rig.state, ACTS[0]);
    assert.equal(walk(rig, (met) => met.length > 0)[0]?.who, 'anhel');
  });
});

/** Alone with one of them in an open room, with the fight still on. */
function alone(who: FallenAllyId, play: (rig: Rig, echo: EnemyEntity) => void, seed = 'SOLOS'): void {
  outing(ACTS[0], seed, [who], (rig) => {
    let echo: EnemyEntity | undefined;
    for (const sector of region(rig).region.sectors) {
      if (sector.encounterZones.length === 0) continue;
      if (region(rig).sector.id !== sector.id) transitionWorldRegionSector(rig.world, sector.id, sector.spawns[0].spawnId);
      for (let i = 0; i < 60 && !echo; i++) {
        tick(rig, 0.05);
        echo = echoOf(rig);
        const { state } = region(rig);
        if (echo || !state.activeEncounterZoneId) continue;
        rig.world.enemies = [];
        state.clearedZoneIds.push(state.activeEncounterZoneId);
        state.activeEncounterZoneId = null;
        state.nextFightDelaySec = 0;
      }
      if (echo) break;
    }
    assert.ok(echo, `${who} is here`);
    const here = echo!;
    rig.world.enemies = [here];
    region(rig).state.activeEncounterWaves = null;
    rig.world.encounter.pendingWaveTelegraphs = [];
    play(rig, here);
  }, who === 'ilsa' ? ['act1.ilsa.letter.read'] : []);
}

/** Somewhere with this much floor between both and nothing in the middle, or with a wall in the middle. */
function spotFrom(rig: Rig, echo: EnemyEntity, min: number, max: number, isSeen: boolean): { x: number; y: number } {
  const { sector } = region(rig);
  const solids = getRoomSolids(rig.world);
  for (let y = 96; y < sector.heightPx - 96; y += 32) {
    for (let x = 96; x < sector.widthPx - 96; x += 32) {
      const d = Math.hypot(x - echo.x, y - echo.y);
      if (d < min || d > max || hasClearLineOfSight(solids, echo.x, echo.y, x, y, isSeen ? 26 : 0) !== isSeen) continue;
      if (solids.every((s) => x < s.x - 24 || x > s.x + s.w + 24 || y < s.y - 24 || y > s.y + s.h + 24)) return { x, y };
    }
  }
  throw new Error('no such place');
}

test('Nadir tells you where she is: the first shot goes past and touches nobody, and then come two that do not miss', () => {
  alone('nadir', (rig, echo) => {
    const { world } = rig;
    const at = spotFrom(rig, echo, 320, 620, true);
    const post = { x: echo.x, y: echo.y };
    const order: string[] = [];
    world.bus.on('combatPresentation', (fx) => { if (fx.type === 'echo_warning') order.push('past'); });
    world.bus.on('enemyAttack', (e) => { if (e.enemyId === echo.id) order.push('shot'); });
    let warnedAt = 0;
    let firstAt = 0;
    for (let t = 0; t < 7; t += 1 / 60) {
      place(rig, at.x, at.y);
      world.player.invulnTimer = 0;
      echo.vx = 400;
      tick(rig, 1 / 60);
      assert.deepEqual([echo.x, echo.y], [post.x, post.y], 'she does not leave her post');
      if (order.length === 1 && !warnedAt) {
        warnedAt = t;
        let hers = 0;
        world.projectiles.forEachActive((shot) => { if (shot.owner === 'enemy') hers += 1; });
        assert.equal(hers, 0, 'there is nothing in the air that can hit');
      }
      if (order.length === 2 && !firstAt) firstAt = t;
    }
    assert.deepEqual(order.slice(0, 6), ['past', 'shot', 'shot', 'past', 'shot', 'shot']);
    assert.ok(Math.abs(firstAt - warnedAt - NADIR_ECHO.warnSec) < 0.05, 'you have the same time always');
  });
});

test('what stops Nadir is a wall: without seeing you she neither warns nor shoots', () => {
  alone('nadir', (rig, echo) => {
    const behind = spotFrom(rig, echo, 200, 1100, false);
    let fired = 0;
    rig.world.bus.on('combatPresentation', (fx) => { if (fx.type === 'echo_warning') fired += 1; });
    rig.world.bus.on('enemyAttack', (e) => { if (e.enemyId === echo.id) fired += 1; });
    for (let t = 0; t < 6; t += 0.1) {
      place(rig, behind.x, behind.y);
      tick(rig, 0.1);
      assert.ok(!hasClearLineOfSight(getRoomSolids(rig.world), echo.x, echo.y, behind.x, behind.y), 'the wall goes on there');
    }
    assert.equal(fired, 0);
    const open = spotFrom(rig, echo, 320, 620, true);
    place(rig, open.x, open.y);
    tick(rig, 0.1);
    assert.equal(fired, 1, 'and as soon as she sees you she tells you');
  }, 'MURO');
});

test('Anhel says three names, and the third goes after you with yours', () => {
  alone('anhel', (rig, echo) => {
    const { world } = rig;
    world.player.name = 'Adrián';
    const at = spotFrom(rig, echo, 180, 420, true);
    place(rig, at.x, at.y);
    const lights = () => world.runtime.fallenEcho!.pendingCharges;
    const names: string[] = [];
    let yours = lights()[0];
    for (let t = 0; t < 4 && !yours; t += 1 / 60) {
      place(rig, at.x, at.y);
      world.player.invulnTimer = 1;
      tick(rig, 1 / 60);
      for (const c of lights()) if (!names.includes(c.name!)) names.push(c.name!);
      yours = lights().find((c) => c.name === 'Adrián')!;
    }
    assert.deepEqual(names, ['Sivane', 'Efrén', 'Adrián']);
    // It follows you for as long as it is open, and then it stays where it is.
    for (let i = 0; i < 20; i++) { place(rig, at.x + i * 2, at.y); tick(rig, 1 / 60); }
    assert.ok(Math.hypot(yours.targetX - world.player.x, yours.targetY - world.player.y) < 4);
    while (yours.fuseRemaining > ANHEL_ECHO.yoursLockSec - 0.02) { place(rig, at.x + 40, at.y); tick(rig, 1 / 60); }
    const still = yours.targetX;
    place(rig, at.x - 40, at.y);
    tick(rig, 1 / 60);
    assert.equal(yours.targetX, still);
  });
});

test('a light costs a life only to whoever stands in it, and gets up whoever lay in it', () => {
  const close = (gap: number, hasBody: boolean): { readonly hurt: number; readonly up: number } => {
    let out = { hurt: 0, up: 0 };
    alone('anhel', (rig, echo) => {
      const { world } = rig;
      echo.fallenEchoState!.cooldown = 99;
      const at = spotFrom(rig, echo, 260, 700, true);
      if (hasBody) layBodyOnTheFloor(world, 'feinter', { x: at.x, y: at.y }, 0);
      world.runtime.fallenEcho!.pendingCharges = [{
        ownerEnemyId: echo.id, startX: echo.x, startY: echo.y, targetX: at.x, targetY: at.y, fuseRemaining: 0.05, fuseTotal: 1.5, radius: ANHEL_ECHO.radius, damage: 1, name: 'Sivane',
      }];
      place(rig, at.x + gap, at.y);
      world.player.invulnTimer = 0;
      let hurt = 0;
      world.bus.on('playerDamaged', () => { hurt += 1; });
      tick(rig, 0.1);
      out = { hurt, up: world.enemies.filter((e) => e.risenFromCorpseId !== undefined).length };
    });
    return out;
  };
  assert.deepEqual(close(0, false), { hurt: 1, up: 0 });
  assert.deepEqual(close(ANHEL_ECHO.radius + 30, false), { hurt: 0, up: 0 });
  assert.deepEqual(close(ANHEL_ECHO.radius + 30, true), { hurt: 0, up: 1 });
});

test('whoever never wrote a name is called by their place in the line', () => {
  for (const name of ['', '  ', 'J1', 'J3', 'Jugador']) assert.equal(nameForTheList({ name }), NAMELESS);
  assert.equal(nameForTheList({ name: ' Marta ' }), 'Marta');
});

test('Anhel comes to where you are, slowly, and does not let you get on top of him', () => {
  alone('anhel', (rig, echo) => {
    echo.fallenEchoState!.cooldown = 99;
    const at = spotFrom(rig, echo, 430, 620, true);
    const before = Math.hypot(at.x - echo.x, at.y - echo.y);
    for (let t = 0; t < 2; t += 0.1) { place(rig, at.x, at.y); tick(rig, 0.1); }
    const walked = before - Math.hypot(at.x - echo.x, at.y - echo.y);
    assert.ok(walked > 60 && walked < 160, `he walks · ${walked}`);
  });
});

test('both can be laid to rest: nobody shoots them for you, the Wall keeps them and Amarra stops missing them', () => {
  for (const who of ['nadir', 'anhel'] as const) {
    alone(who, (rig, echo) => {
      const { world } = rig;
      assert.ok(!isFairTarget(echo), 'your people do not shoot at one of their own');
      const line = (id: 'kael' | 'mara'): string => (id === 'kael'
        ? resolveHubNpcDialogue(HUB_NPC_MAP.npc_kael, createEmptyRpgProfile(), getNarrativeMemory())
        : resolveAmarraResidentLine('mara', getNarrativeMemory())!);
      const missed = [line('kael'), line('mara')];
      world.damageEnemy(echo, 99999, 1, 0, false);
      assert.ok(isEchoWavering(echo));
      place(rig, echo.x + 40, echo.y);
      rig.ctrl.input.setVirtualInteract(true);
      tick(rig, ECHO_NAME_RULES.recognizeSec + 0.2);
      rig.ctrl.input.setVirtualInteract(false);
      assert.deepEqual(getNarrativeMemory().restedNames, [who]);
      assert.ok(getNarrativeMemory().fallenAllies.includes(who), 'they are still gone');
      assert.equal(echoOf(rig), undefined);
      const now = [line('kael'), line('mara')];
      for (const i of [0, 1]) assert.notEqual(now[i], missed[i]);
    });
  }
});

test('dying in front of them does not let them go: they wait in the same room, until it is over', () => {
  alone('anhel', (rig, echo) => {
    const { world } = rig;
    const back = (): void => {
      const { state } = region(rig);
      const room = state.activeSectorId;
      state.layoutSeed = nextLayoutSeedAfterDeath(state.regionId, state.layoutSeed!);
      rig.ctrl.enterWorldRegion(state.regionId, room);
      for (let i = 0; i < 40 && !region(rig).state.activeEncounterZoneId; i++) tick(rig, 0.1);
    };
    const first = region(rig).state.activeEncounterZoneId;
    back();
    for (let i = 0; i < 4 && region(rig).state.activeEncounterZoneId !== first; i++) {
      const { state } = region(rig);
      world.enemies = [];
      state.clearedZoneIds.push(state.activeEncounterZoneId!);
      state.activeEncounterZoneId = null;
      state.nextFightDelaySec = 0;
      tick(rig, 0.1);
    }
    const again = echoOf(rig);
    assert.equal(again?.fallenEchoAllyId, 'anhel');
    assert.notEqual(again!.id, echo.id);
    world.damageEnemy(again!, 99999, 1, 0, false);
    tick(rig, ECHO_NAME_RULES.waverGraceSec + 0.1);
    world.damageEnemy(again!, 99999, 1, 0, false);
    assert.ok(again!.dying);
    tick(rig, 0.1);
    back();
    assert.deepEqual(walk(rig), [], 'finished is finished, until the next outing');
  });
});

test('in Act 4 Nadir is where you left her, with the whole battle around, and the room can be won', () => {
  outing('act_4_ashes', 'TORRE', ['nadir'], (rig) => {
    rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_l6_deposito');
    const { world } = rig;
    const isOn = (): boolean => region(rig).state.activeEncounterZoneId === DEPOSITO_ZONE;
    for (let t = 0; t < 60 && !isOn(); t += 0.1) tick(rig, 0.1);
    const last = DEPOSITO_ASSAULTS[DEPOSITO_ASSAULTS.length - 1].order;
    const hold = (): void => {
      world.player.invulnTimer = 1;
      for (const s of getLine(world)?.soldiers ?? []) s.wound.aguante = 6;
      tick(rig, 0.1);
      world.runtime.risingCorpses.length = 0;
    };
    for (let t = 0; t < 120 && !rig.said.has(last); t += 0.1) {
      assert.equal(echoOf(rig), undefined, 'she comes back in the assault in which she fell');
      for (const e of [...world.enemies]) if (!e.dying) world.damageEnemy(e, 99999, 1, 0, false);
      hold();
    }
    const echo = echoOf(rig)!;
    assert.equal(echo?.fallenEchoAllyId, 'nadir');
    const tower = getLine(world)!.props.find((p) => p.kind === 'tower')!;
    assert.equal(tower.amount, 1, 'what is left of the tower');
    assert.ok(Math.hypot(echo.x - tower.x, echo.y - tower.y) < 90);
    for (let t = 0; t < 12; t += 0.1) hold();
    assert.ok(isOn() && echoOf(rig));
    for (let t = 0; t < 60 && isOn(); t += 0.1) {
      for (const e of [...world.enemies]) if (!e.dying) world.damageEnemy(e, 99999, 1, 0, false);
      hold();
    }
    assert.ok(!isOn(), 'and when she falls nothing keeps the doors shut');
  });
});

test('a run saved at the door of that room finds the same one inside, and a run from before loads', () => {
  outing(ACTS[1], 'GUARDA', ['nadir'], (rig) => {
    const save = (): string => JSON.stringify(captureRunSuspendSave(rig.world, createRunSessionState(), 'room_entry'));
    const meet = (): { readonly zone: string | null; readonly x: number; readonly y: number } | null => {
      for (let i = 0; i < 20; i++) {
        const echo = echoOf(rig);
        if (echo) return { zone: region(rig).state.activeEncounterZoneId, x: echo.x, y: echo.y };
        tick(rig, 0.05);
      }
      return null;
    };
    let door = '';
    let met = null;
    for (const sector of region(rig).region.sectors) {
      if (sector.encounterZones.length === 0) continue;
      transitionWorldRegionSector(rig.world, sector.id, sector.spawns[0].spawnId);
      door = save();
      met = meet();
      if (met) break;
      const { state } = region(rig);
      rig.world.enemies = [];
      state.clearedZoneIds.push(...sector.encounterZones.map((z) => z.zoneId));
      state.activeEncounterZoneId = null;
    }
    assert.ok(met);
    applyRunSuspendSave(rig.world, JSON.parse(door));
    assert.equal(echoOf(rig), undefined);
    assert.deepEqual(meet(), met);
  });
  withFreshSaves(() => {
    const old = sanitizeFallenEchoRunState({ spawnedThisRun: true, spawnedAllyId: 'teo', eligibleRoomsSeen: 2, targetEligibleRoom: 1, fallenAtRunStart: ['teo'] })!;
    assert.deepEqual([old.zoneId, old.isSettled, old.spawnedAllyId], [null, false, 'teo']);
  });
});

test('a guest gets the names of the list, and the charges of Teo as they were', () => {
  const base = { ownerEnemyId: 4, startX: 10, startY: 20, targetX: 30, targetY: 40, fuseRemaining: 1, fuseTotal: 1.5, radius: 76, damage: 1 as const };
  const wire = {} as CompactWireSnapshot;
  encodeEncounterWire({ fallenEchoCharges: [base, { ...base, name: 'Adrián', follows: 1 }] } as unknown as NetWorldSnapshot, wire);
  assert.deepEqual(decodeEncounterWire(JSON.parse(JSON.stringify(wire))).fallenEchoCharges, [base, { ...base, name: 'Adrián' }]);
});
