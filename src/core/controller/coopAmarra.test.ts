import assert from 'node:assert/strict';
import test from 'node:test';
import { LEAD_LINES } from '../../data/guestLines';
import { REYES_FACT_ID } from '../../data/reyes';
import { TwoMachines } from '../coopRig/twoMachines.testkit';
import { AMARRA_LIVING_STATIONS, CITY_HUB_STATIONS, getCityHubState, REYES_NOTEBOOK_STATION, type HubStationDef, type HubStationId } from '../hub/cityHubState';
import { recordStoryFact } from '../narrative/storyFacts';
import { getNarrativeMemory } from '../save/worldSaveStore';

const EVERY_STATION: readonly HubStationDef[] = [...CITY_HUB_STATIONS, REYES_NOTEBOOK_STATION, ...AMARRA_LIVING_STATIONS];

const openAmarra = async (facts: readonly string[] = []): Promise<TwoMachines> => {
  const rig = await TwoMachines.open('AMARRA', { host: (m) => { for (const f of facts) recordStoryFact(m.ctrl.world, f as never); } });
  rig.tap('host', 'Escape');
  rig.seconds(1.2);
  return rig;
};

const standAt = (rig: TwoMachines, station: HubStationDef): void => {
  const guest = rig.host.ctrl.world.getPlayerBySlot(1)!;
  guest.x = station.x;
  guest.y = station.y + station.radius + guest.radius + 4;
  rig.steps(20);
};

interface Seen { near: HubStationId | null; sounds: string[]; notices: { kind: string; station?: string; beat?: { title: string; lines: string[] } }[]; texts: string[] }

const look = (rig: TwoMachines): Seen => rig.guest((m) => {
  const seen = {
    near: m.ctrl.getSnapshot().hub?.nearStation?.id ?? null,
    sounds: m.sounds.splice(0), notices: m.notices.splice(0) as never,
    texts: [] as string[],
  };
  m.ctrl.world.floatingTexts.forEachActive((t) => seen.texts.push(t.text));
  return seen;
});

test('Amarra: a guest gets the prompt and the use of every station, on their own screen and not on the host’s', async () => {
  const rig = await openAmarra([REYES_FACT_ID, 'act1.brun.saved']);
  try {
    for (const station of EVERY_STATION) {
      standAt(rig, station);
      look(rig);
      rig.host.notices.length = 0;
      const modeBefore = getCityHubState(rig.host.ctrl.world)!.dummy.mode;
      const near = rig.guest((m) => m.ctrl.getSnapshot().hub?.nearStation?.id ?? null);
      assert.equal(near, station.id, `${station.id}: the guest reads its name`);
      rig.tap('guest', 'KeyE');
      rig.steps(4);
      const seen = look(rig);
      assert.ok(seen.sounds.length > 0, `${station.id}: the guest hears it`);
      if (station.id === 'training_dummy') assert.notEqual(getCityHubState(rig.host.ctrl.world)!.dummy.mode, modeBefore, 'the dummy changes');
      else if (station.id === 'expedition_portal') {
        assert.deepEqual(getCityHubState(rig.host.ctrl.world)!.portal.readySlots, [1], 'the guest is ready');
        rig.tap('guest', 'KeyE');
        rig.steps(3);
        assert.deepEqual(getCityHubState(rig.host.ctrl.world)!.portal.readySlots, [], 'and can take it back');
      } else assert.ok(seen.notices.some((n) => n.station === station.id), `${station.id}: it opens for the guest`);
      assert.equal(rig.host.notices.filter((n) => n.kind !== 'toast').length, 0, `${station.id}: and nothing opens on the host`);
    }
  } finally {
    await rig.close();
  }
});

test('Amarra: what the guest reads is the campaign of the host, and nothing of it stays in either save', async () => {
  const rig = await openAmarra([REYES_FACT_ID, 'act1.brun.saved', 'act1.boss.defeated']);
  try {
    const theirs = rig.guest((m) => ({
      facts: tools.getNarrativeMemory().facts,
      own: tools.getCachedWorldSaveV2().narrativeMemory?.facts ?? [],
      day: m.ctrl.getSnapshot().hub!.bed7Active,
    }));
    assert.ok(theirs.facts.includes(REYES_FACT_ID), 'the notebook of the host');
    assert.ok(!theirs.own.includes(REYES_FACT_ID), 'not written in the guest’s own save');
    assert.equal(theirs.day, true, 'the seventh bed is there');

    const pages = getNarrativeMemory().notebookPagesRead;
    rig.guest((m) => m.ctrl.readReyesNotebookPage(0));
    rig.seconds(1.2);
    assert.equal(getNarrativeMemory().notebookPagesRead, pages, 'a guest reading does not spend the page of Tres');

    recordStoryFact(rig.host.ctrl.world, 'act1.montes.relieved' as never);
    rig.seconds(1.2);
    assert.ok(rig.guest(() => tools.getNarrativeMemory().facts.includes('act1.montes.relieved')), 'it follows what changes');
  } finally {
    await rig.close();
  }
});

test('Amarra: the map, the board, the report and the seventh bed are for Tres, and the game says so', async () => {
  const rig = await openAmarra([REYES_FACT_ID, 'act1.boss.defeated']);
  try {
    const before = JSON.stringify(rig.host.ctrl.world.rpgProfile.campaignState);
    const answers = rig.guest((m) => [
      m.ctrl.selectCampaignAct('act_2_crisol' as never).ok,
      m.ctrl.acceptHubContract('whatever').ok,
      m.ctrl.rerollHubContracts().ok,
      m.ctrl.correctReyesReport(),
    ]);
    assert.deepEqual(answers, [false, false, false, false]);
    standAt(rig, AMARRA_LIVING_STATIONS.find((s) => s.id === 'infirmary')!);
    look(rig);
    rig.tap('guest', 'KeyE');
    assert.equal(look(rig).texts.at(-1), LEAD_LINES.bed7);
    assert.equal(getCityHubState(rig.host.ctrl.world)!.bed7Active, true, 'it waits for Tres');
    assert.equal(JSON.stringify(rig.host.ctrl.world.rpgProfile.campaignState), before);
  } finally {
    await rig.close();
  }
});

test('Amarra: what the guest forges and learns is theirs, in the fight too, and does not touch the host', async () => {
  const rig = await TwoMachines.open('FORJA', {
    guest: (m) => { m.ctrl.world.rpgProfile = tools.updateCachedRpgProfile({ ...m.ctrl.world.rpgProfile, level: 6, unspentPoints: 5 }); },
  });
  try {
    rig.tap('host', 'Escape');
    rig.steps(30);
    const { world } = rig.host.ctrl;
    const host = JSON.stringify(world.getPlayerBySlot(0)!.stats);
    const attr = Object.keys(world.rpgProfile.attributes)[0];
    const hostPoints = world.rpgProfile.attributes[attr as never];
    const spent = rig.guest((m, a) => m.ctrl.allocateRpgAttribute(a as never), attr);
    assert.equal(spent, true);
    rig.steps(6);
    assert.equal(world.squadRoster[1].loadout!.attributes[attr as never], 1, 'the host fights for the guest with it');
    assert.equal(world.rpgProfile.attributes[attr as never], hostPoints);
    assert.equal(JSON.stringify(world.getPlayerBySlot(0)!.stats), host);

    const given = world.getPlayerBySlot(1)!;
    rig.host.ctrl.allocateRpgAttribute(attr as never);
    assert.equal(world.getPlayerBySlot(1), given);
    assert.equal(world.squadRoster[1].loadout!.attributes[attr as never], 1, 'and what the host learns does not change the guest');
  } finally {
    await rig.close();
  }
});
