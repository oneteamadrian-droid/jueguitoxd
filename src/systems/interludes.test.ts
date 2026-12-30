/** The three places between acts, walked from the Hub with the real tick until the first room of the next act. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { updateNarrativeMemory, getNarrativeMemory } from '../core/save/worldSaveStore';
import { applyRunSuspendSave, captureRunSuspendSave } from '../core/save/runSaveSerializer';
import { validateRunSuspendSave } from '../core/save/runSaveStorage';
import { decodeWorldRegionWire, encodeWorldRegionWire, applyNetWorldRegionSnapshot, buildNetWorldRegionSnapshot } from '../core/worldRegion/worldRegionNetSync';
import { hasRegionMark } from '../core/worldRegion/interludeRegions';
import { getBaseWorldRegionById, setActiveRegionOverride } from '../core/worldRegion/ldtkLoader';
import { INTERLUDES, SLUICE_COLS } from '../data/interludes';
import { LA_MESA_NOBODY_LOST_LINE } from '../data/act5Scenes';
import { buildLaMesaChairRoster, interludeEchoLines } from './act5StorySystem';
import { getSluices } from './brineFlight';
import { getFlashlightPower, stepFlashlight } from './flashlightBeats';
import { getPozoWitnesses, planPozoWitnesses, POZO_WITNESS_ROOM } from './pozoWitnesses';
import { cellOf, centreOf, reachFrom } from './regionPaths';
import { resolveRegionForOuting } from './regionVariation';
import { normalizeAngleDiff } from './weapons/weaponBallistics';
import { getStoryMarkers } from './story/storyBeatDriver';
import { clearZones, DT, has, listen, makeRig, place, region, tick, tickRaw, useMarker, walkAct, withFreshSaves, type Rig } from './story/storySceneRig.testkit';

const marker = (rig: Rig, key: string) => getStoryMarkers(rig.world).find((m) => m.beatId === key || m.choiceId === key) ?? assert.fail(`${key} · ${getStoryMarkers(rig.world).map((m) => m.beatId).join()}`);
const onward = (rig: Rig): void => { listen(rig); tick(rig, 0.1); useMarker(rig, getStoryMarkers(rig.world).find((m) => m.beatId.endsWith(':onward')) ?? assert.fail('no way on')); };

/** Runs to the end of the channel without a dash. Gives back the hits taken. */
function runChannel(rig: Rig, useWinches: boolean): number {
  const { world, ctrl } = rig;
  const { sector, state } = region(rig);
  const sluices = getSluices(sector);
  let hits = 0;
  const off = world.bus.on('playerDamaged', () => { hits += 1; });
  let next = 0;
  for (let i = 0; i < 60 / DT && world.runtime.brine?.phase !== 'over'; i++) {
    const p = world.player;
    const goal = useWinches || next === sluices.length - 1 ? sluices[next].winch : sluices[sluices.length - 1].winch;
    const m = getStoryMarkers(world).find((s) => s.beatId === `winch_${next + 1}`);
    const to = m && (useWinches || next === sluices.length - 1) ? m : goal;
    const near = Math.hypot(to.x - p.x, to.y - p.y) < 30;
    if (near) { ctrl.input.setVirtualMove(0, 0); ctrl.input.setVirtualInteract(true); }
    else {
      const reach = reachFrom(sector, state, cellOf(sector, to));
      const step = reach.from[cellOf(sector, p)];
      const at = step >= 0 && Math.hypot(to.x - p.x, to.y - p.y) > 80 ? centreOf(sector, step) : to;
      const len = Math.hypot(at.x - p.x, at.y - p.y) || 1;
      ctrl.input.setVirtualMove((at.x - p.x) / len, (at.y - p.y) / len);
      ctrl.input.setVirtualInteract(false);
    }
    tick(rig, DT);
    if (!useWinches) next = sluices.length - 1;
    else if (world.runtime.brine && world.runtime.brine.used & (1 << next)) next += 1;
  }
  ctrl.input.setVirtualMove(0, 0);
  ctrl.input.setVirtualInteract(false);
  if (typeof off === 'function') off();
  return hits;
}

test('Los Diques: eleven names, a fight in the laundry, and the water at your back until the last sluice', () => {
  withFreshSaves(() => {
    const rig = makeRig('DIQUES_1');
    walkAct(rig, 'act_3_veil', 'diques_l4_compuertas', ['stone:named']);
    assert.equal(region(rig).region.regionId, 'interlude_diques');
    assert.ok(!has('inter.diques.named'), 'the stone is one room back: the names are still in the pocket');
    // Back to the stone with the labels, and down again.
    const back = ['diques_l3_casco', 'diques_l1_monumento'];
    for (const to of back) { const g = region(rig).sector.gates.find((x) => x.targetSectorId === to)!; place(rig, g.x + g.width / 2, g.y + g.height / 2); tick(rig, 0.1); }
    listen(rig);
    tick(rig, 0.1);
    useMarker(rig, marker(rig, 'named'));
    assert.ok(has('inter.diques.named'));
    for (const to of [...back].reverse().slice(1).concat('diques_l4_compuertas')) { const g = region(rig).sector.gates.find((x) => x.targetSectorId === to)!; place(rig, g.x + g.width / 2, g.y + g.height / 2); tick(rig, 0.1); }
    listen(rig);
    const hits = runChannel(rig, true);
    assert.equal(rig.world.runtime.brine?.phase, 'over');
    assert.equal(hits, 0, 'whoever shuts the three sluices arrives whole');
    const st = rig.world.runtime.brine!;
    tick(rig, 5);
    assert.ok(st.x < SLUICE_COLS[2] * 64, 'it stays on the other side');
    rig.world.shards = 777;
    onward(rig);
    assert.equal(region(rig).region.regionId, 'voltaic_sanctum_2');
    assert.equal(rig.world.shards, 777, 'the outing goes on');
    assert.ok(has('inter.diques.done') && has('inter.diques.named'));
  }, []);
});

test('Los Diques: in every shape of the channel, closing the sluices saves you and only running costs blood', () => {
  let [saved, ran] = [0, 0];
  for (const seed of ['CANAL_A', 'CANAL_B', 'CANAL_C', 'CANAL_D', 'CANAL_E']) {
    const run = (useWinches: boolean): number => {
      let hits = -1;
      withFreshSaves(() => {
        const rig = makeRig(seed);
        launchExpeditionFromHub(rig.ctrl, rig.state, 'act_3_veil');
        rig.ctrl.enterWorldRegion('interlude_diques', 'diques_l4_compuertas');
        hits = runChannel(rig, useWinches);
        assert.equal(rig.world.runtime.brine?.phase, 'over', `${seed} ${useWinches}`);
      }, []);
      return hits;
    };
    const [closed, open] = [run(true), run(false)];
    saved += closed;
    ran += open;
    assert.ok(closed <= open, `${seed}: ${closed} hits closing, ${open} running`);
  }
  assert.ok(saved <= 1 && ran >= 3, `${saved} hits closing, ${ran} running`);
});

test('Puerto Cal: three nights in the square, and each vote changes the last one', () => {
  const night = (vote: 'fausta' | 'eladio' | 'nobody' | 'silent'): { foes: number; light: unknown } => {
    let out = { foes: 0, light: null as unknown };
    withFreshSaves(() => {
      const rig = makeRig('CAL_1');
      walkAct(rig, 'act_4_ashes', 'cal_l4_plaza', []);
      const { state } = region(rig);
      const clearNight = (id: string): number => {
        const seen = new Set<number>();
        for (let i = 0; i < 600 && !state.clearedZoneIds.includes(id); i++) {
          for (const e of [...rig.world.enemies]) if (!e.dying) { seen.add(e.id); e.shield = 0; rig.world.damageEnemy(e, 99999, 1, 0, false); }
          tick(rig, 0.1);
        }
        assert.ok(state.clearedZoneIds.includes(id), id);
        return seen.size;
      };
      clearNight('cal_l4_noche_1');
      tick(rig, 1);
      assert.equal(state.activeEncounterZoneId, null, 'the second night waits for the claps');
      clearNight('cal_l4_noche_2');
      tick(rig, 3);
      listen(rig);
      assert.equal(state.activeEncounterZoneId, null, 'the third night waits for the vote');
      if (vote === 'silent') tick(rig, 47);
      else useMarker(rig, vote === 'nobody' ? getStoryMarkers(rig.world).find((m) => m.kind === 'knock')! : marker(rig, vote));
      out.light = rig.world.room.lightKind;
      out.foes = clearNight('cal_l4_noche_3');
      assert.ok(has(vote === 'silent' ? 'inter.cal.nobody' : `inter.cal.${vote}`));
      onward(rig);
      assert.equal(region(rig).region.regionId, 'cenizasAct4');
      assert.ok(has('inter.cal.done'));
    }, []);
    return out;
  };
  const [fausta, eladio, nobody, silent] = [night('fausta'), night('eladio'), night('nobody'), night('silent')];
  assert.equal(fausta.foes, eladio.foes);
  assert.ok(nobody.foes > fausta.foes, `${nobody.foes} in the dark, ${fausta.foes} with somebody burning`);
  assert.equal(silent.foes, nobody.foes);
  assert.equal(nobody.light, 'oscura');
  assert.notEqual(fausta.light, 'oscura');
});

test('Pozo Once: nobody has to be shot, and giving the lamp back leaves you in the dark until the Throne', () => {
  for (const shoot of [false, true]) {
    withFreshSaves(() => {
      const rig = makeRig('POZO_1');
      walkAct(rig, 'act_5_throne', 'pozo_l4_maquina', [shoot ? 'lamp:kept' : 'lamp:returned'], (id) => {
        assert.equal(region(rig).sector.encounterZones.length, 0);
        if (id !== POZO_WITNESS_ROOM) return;
        const people = getPozoWitnesses(rig.world);
        assert.ok(people.length >= 6);
        const w = people[0];
        place(rig, w.x, w.y + 200);
        rig.world.player.aimAngle = Math.PI / 2;
        if (!shoot) return;
        const from = rig.world.projectiles.acquire()!;
        Object.assign(from, { owner: 'player', x: 200, y: 600, vx: 0, vy: 0, life: 1, active: true });
        tick(rig, 0.1);
        from.active = false;
        tick(rig, 3);
        for (const p of people) assert.ok(Math.abs(normalizeAngleDiff(Math.atan2(rig.world.player.y - p.y, rig.world.player.x - p.x), p.facing)) < 0.2, 'everybody looks at you');
      });
      assert.equal(has('inter.pozo.shot'), shoot);
      assert.ok(has(shoot ? 'inter.pozo.kept' : 'inter.pozo.returned'));
      for (let i = 0; i < 240; i++) stepFlashlight(rig.world, {}, DT, true);
      assert.equal(getFlashlightPower(rig.world) > 0.5, shoot);
      onward(rig);
      assert.equal(region(rig).region.regionId, 'tronoAct5');
      for (let i = 0; i < 5; i++) stepFlashlight(rig.world, {}, DT, true);
      assert.equal(getFlashlightPower(rig.world), 1);
    }, []);
  }
});

test('an interlude is walked once; dying in it goes back to its refuge with what was already won', () => {
  withFreshSaves(() => {
    const rig = makeRig('CAIDA_CAL');
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_4_ashes');
    assert.equal(region(rig).region.regionId, 'interlude_cal');
    rig.ctrl.enterWorldRegion('interlude_cal', 'cal_l1_calle_mayor');
    clearZones(rig);
    rig.world.runtime.worldRegion!.marks = ['cal:cartel'];
    const p = rig.world.player;
    for (let i = 0; i < 900 && region(rig).sector.id !== 'cal_r1_apeadero'; i++) {
      p.invulnTimer = 0;
      if (p.hp > 0) rig.world.damagePlayer(999, 'prueba');
      tickRaw(rig);
    }
    assert.equal(region(rig).sector.id, 'cal_r1_apeadero');
    assert.ok(region(rig).state.clearedZoneIds.includes('cal_l1_calle'));
    assert.ok(hasRegionMark(region(rig).state, 'cal:cartel'));
    updateNarrativeMemory({ facts: [...getNarrativeMemory().facts, 'inter.cal.done'] });
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_4_ashes');
    assert.equal(region(rig).region.regionId, 'cenizasAct4');
  }, []);
});

test('marks travel in the save, and the water and the marks in co-op', () => {
  withFreshSaves(() => {
    const rig = makeRig('GUARDA_1');
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_3_veil');
    rig.ctrl.enterWorldRegion('interlude_diques', 'diques_l4_compuertas');
    const g = region(rig).sector;
    place(rig, 7.5 * 64, 14 * 64);
    tick(rig, 6);
    assert.equal(rig.world.runtime.brine?.phase, 'running');
    rig.world.runtime.worldRegion!.marks = ['diques:camisas'];
    const save = captureRunSuspendSave(rig.world, rig.state.session, 'room_entry')!;
    assert.ok(validateRunSuspendSave(JSON.parse(JSON.stringify(save))));
    const again = makeRig('GUARDA_2');
    applyRunSuspendSave(again.world, save, again.state.session);
    assert.deepEqual(again.world.runtime.worldRegion?.marks, ['diques:camisas']);

    const wire = JSON.parse(JSON.stringify(encodeWorldRegionWire(buildNetWorldRegionSnapshot(rig.world))));
    const guest = makeRig('INVITADA').world;
    applyNetWorldRegionSnapshot(guest, decodeWorldRegionWire(wire));
    assert.equal(guest.runtime.worldRegion?.activeSectorId, g.id);
    assert.equal(guest.runtime.brine?.phase, 'running');
    assert.ok(Math.abs(guest.runtime.brine!.waterX - rig.world.runtime.brine!.waterX) <= 1);
    setActiveRegionOverride(null);
  }, []);
});

test('the sluices have an opening in every plan, and the witnesses never stand on a door', () => {
  const channel = getBaseWorldRegionById('interlude_diques')!;
  const well = getBaseWorldRegionById('interlude_pozo')!;
  for (let n = 0; n < 24; n++) {
    for (const s of getSluices(resolveRegionForOuting(channel, `S${n}`).sectorById.diques_l4_compuertas)) assert.equal(s.bottom - s.top, 192, `S${n}`);
    const room = resolveRegionForOuting(well, `S${n}`).sectorById[POZO_WITNESS_ROOM];
    const people = planPozoWitnesses(room);
    assert.ok(people.length >= 6, `S${n}: ${people.length}`);
    for (const p of people) for (const g of room.gates) assert.ok(Math.hypot(g.x + g.width / 2 - p.x, g.y + g.height / 2 - p.y) > 120);
  }
  assert.equal(INTERLUDES.length, 3);
});

test('the end remembers the road: a burnt neighbour takes a chair, the rest is said', () => {
  const memory = (facts: string[]) => ({ facts, fallenAllies: [], savedAllies: [], act1GateSacrificedAllyId: null }) as unknown as Parameters<typeof buildLaMesaChairRoster>[0];
  const burnt = buildLaMesaChairRoster(memory(['inter.cal.eladio', 'inter.pozo.kept']));
  assert.deepEqual(burnt.chairs.map((c) => c.name), ['Eladio Cruz']);
  assert.ok(burnt.openingLines.some((l) => l.text.includes('lámpara')));
  const nobody = buildLaMesaChairRoster(memory(['inter.cal.nobody', 'inter.diques.named']));
  assert.ok(nobody.isNobodyLostVariant, 'nobody was lost on the road');
  assert.ok(nobody.openingLines.includes(LA_MESA_NOBODY_LOST_LINE));
  assert.equal(interludeEchoLines(memory(['inter.cal.nobody', 'inter.diques.blank', 'inter.pozo.returned']), 'antesala').length, 3);
});
