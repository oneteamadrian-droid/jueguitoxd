import assert from 'node:assert/strict';
import test from 'node:test';
import { RADIO_COMMS, type RadioCommDef, type RadioTrigger } from '../../data/radioCommsCatalog';
import { EventBus } from '../../engine/EventBus';
import { selectRadioComm } from '../../systems/radioComms';
import { createSquadAllyEntity, resolveSquadBreachDecision } from '../../systems/squadAllySystem';
import { createSquadAllyWound } from '../../systems/squadAllyTypes';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import {
  createDefaultWorldSaveV2,
  getNarrativeMemory,
  loadWorldSaveV2,
  resetWorldSaveV2CacheForTest,
} from '../save/worldSaveStore';
import { WORLD_SAVE_STORAGE_KEY } from '../save/worldSaveTypes';
import type { BossArchetypeId, GameEvents } from '../types';
import { World } from '../World';
import { createDefaultNarrativeMemory } from './narrativeMemory';
import { recordStoryFact, type StoryFactId } from './storyFacts';

test('a save written before the fact ledger loads with empty lists and keeps its progress', () => {
  const m = new Map<string, string>();
  const store: RunSaveStorageLike = {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
  const { facts: _f, knownNames: _k, restedNames: _r, ...oldMemory } = createDefaultNarrativeMemory();
  store.setItem(WORLD_SAVE_STORAGE_KEY, JSON.stringify({
    ...createDefaultWorldSaveV2(10),
    narrativeMemory: { ...oldMemory, runsCompleted: 3, fallenAllies: ['teo'] },
  }));
  assert.deepEqual(loadWorldSaveV2(store).narrativeMemory, {
    ...createDefaultNarrativeMemory(), runsCompleted: 3, fallenAllies: ['teo'],
  });
  resetWorldSaveV2CacheForTest(null);
});

test('requiresFacts and forbidsFacts filter radio lines, and fact lines sit between first-time and repeat ones', () => {
  const pick = (
    trigger: RadioTrigger,
    facts: StoryFactId[],
    opts: { seen?: string[]; boss?: BossArchetypeId; catalog?: readonly RadioCommDef[] } = {},
  ): string | null => selectRadioComm({
    trigger,
    act: 1,
    riftPressure: 0,
    memory: { ...createDefaultNarrativeMemory(), facts, seenCommsIds: opts.seen ?? [] },
    log: { playedThisRun: [], lastCommId: null },
    boss: opts.boss,
  }, opts.catalog ?? RADIO_COMMS)?.id ?? null;

  const gated: RadioCommDef = {
    id: 'gated', speaker: 'kael', trigger: 'act_entry', priority: 1, text: '-',
    requiresFacts: ['act1.gate.preserved', 'act1.boss.defeated'], forbidsFacts: ['act1.gate.sacrificed'],
  };
  const catalog = [gated];
  assert.equal(pick('act_entry', ['act1.gate.preserved'], { catalog }), null, 'every required fact is needed');
  assert.equal(pick('act_entry', ['act1.gate.preserved', 'act1.boss.defeated'], { catalog }), 'gated');
  assert.equal(pick('act_entry', ['act1.gate.preserved', 'act1.boss.defeated', 'act1.gate.sacrificed'], { catalog }), null);

  const seen = ['kael_act1_entry', 'mara_first_death'];
  assert.equal(pick('act_entry', ['act1.gate.sacrificed']), 'kael_act1_entry');
  assert.equal(pick('act_entry', [], { seen }), 'kael_entry_repeat');
  assert.equal(pick('act_entry', ['act1.gate.preserved'], { seen }), 'kael_act1_gate_preserved');
  const heard = [...seen];
  for (const id of ['kael_act1_gate_sacrificed', 'mara_act1_gate_sacrificed', 'echo_act1_gate_sacrificed', 'kael_entry_repeat']) {
    assert.equal(pick('act_entry', ['act1.gate.sacrificed'], { seen: heard }), id);
    heard.push(id);
    if (id === 'echo_act1_gate_sacrificed') heard.push('mara_entry_repeat');
  }
  assert.equal(pick('hub_return_death', ['act1.gate.preserved'], { seen }), 'orin_act1_gate_preserved_death');
  assert.equal(pick('boss_entry', ['act1.boss.defeated'], { boss: 'iron_warden' }), 'orin_act1_boss_rehearsed');
  assert.equal(pick('boss_entry', ['act1.boss.defeated'], { boss: 'sigil_oracle' }), 'kael_boss_entry', 'not on the Act 1 miniboss');
});

test('the gate leaves exactly one of its two facts, the last decision wins and a guest writes nothing', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const decide = (outcome: 'preserved' | 'sacrificed', netRole?: 'client'): string[] => {
    const world = new World(new EventBus<GameEvents>(), 'GATE-FACTS');
    if (netRole) world.netRole = netRole;
    world.runtime.squadAlly = {
      assignedAllyId: 'ilsa', activeAlly: createSquadAllyEntity('ilsa', 0, 0), wound: createSquadAllyWound(), pendingCharges: [],
      decision: 'pending', decisionPromptPending: true, sacrificeDamageBonusPct: 0, preserveCooldownMult: 1,
    };
    assert.equal(resolveSquadBreachDecision(world, outcome).ok, netRole !== 'client');
    return getNarrativeMemory().facts;
  };
  assert.deepEqual(decide('preserved', 'client'), []);
  assert.deepEqual(decide('sacrificed'), ['act1.gate.sacrificed']);
  assert.deepEqual(decide('preserved'), ['act1.gate.preserved']);
  assert.deepEqual(decide('sacrificed'), ['act1.gate.sacrificed']);
  resetWorldSaveV2CacheForTest(null);
});

test('the truce of Stage 1-1 leaves one fact at a time and does not touch the other groups', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const world = { netRole: 'solo' } as const;
  recordStoryFact(world, 'act1.brun.saved');
  for (const id of ['act1.truce.teru_shot', 'act1.truce.watched', 'act1.truce.broken'] as const) {
    recordStoryFact(world, id);
    assert.deepEqual(getNarrativeMemory().facts, ['act1.brun.saved', id]);
  }
  resetWorldSaveV2CacheForTest(null);
});

test('Act 2 canonical facts enforce mutual exclusion across forge, Rian, and Olmedo groups without disturbing independent facts', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const world = { netRole: 'solo' } as const;
  recordStoryFact(world, 'act2.nadir.joined');
  recordStoryFact(world, 'act2.yield.found');
  recordStoryFact(world, 'act2.joke.found');
  recordStoryFact(world, 'act2.echo.fed');

  for (const id of ['act2.forge.burning', 'act2.forge.doused', 'act2.forge.rekindled'] as const) {
    recordStoryFact(world, id);
    const forgeFacts = getNarrativeMemory().facts.filter((f) => f.startsWith('act2.forge.'));
    assert.deepEqual(forgeFacts, [id]);
  }
  for (const id of ['act2.rian.rested', 'act2.rian.finished'] as const) {
    recordStoryFact(world, id);
    const rianFacts = getNarrativeMemory().facts.filter((f) => f.startsWith('act2.rian.'));
    assert.deepEqual(rianFacts, [id]);
  }
  for (const id of ['act2.olmedo.rested', 'act2.olmedo.finished'] as const) {
    recordStoryFact(world, id);
    const olmedoFacts = getNarrativeMemory().facts.filter((f) => f.startsWith('act2.olmedo.'));
    assert.deepEqual(olmedoFacts, [id]);
  }
  assert.deepEqual(getNarrativeMemory().facts, [
    'act2.nadir.joined',
    'act2.yield.found',
    'act2.joke.found',
    'act2.echo.fed',
    'act2.forge.rekindled',
    'act2.rian.finished',
    'act2.olmedo.finished',
  ]);
  resetWorldSaveV2CacheForTest(null);
});

test('Act 3 canonical facts enforce mutual exclusion across Nera and Seren groups without disturbing independent facts', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const world = { netRole: 'solo' } as const;
  recordStoryFact(world, 'act3.anhel.joined');
  recordStoryFact(world, 'act3.echo.revealed');
  recordStoryFact(world, 'act3.mara.confessed');
  recordStoryFact(world, 'act3.veyra.parley');

  for (const id of ['act3.nera.delivered', 'act3.nera.rested', 'act3.nera.severed'] as const) {
    recordStoryFact(world, id);
    const neraFacts = getNarrativeMemory().facts.filter((f) => f.startsWith('act3.nera.'));
    assert.deepEqual(neraFacts, [id]);
  }
  for (const id of ['act3.seren.told', 'act3.seren.shielded'] as const) {
    recordStoryFact(world, id);
    const serenFacts = getNarrativeMemory().facts.filter((f) => f.startsWith('act3.seren.'));
    assert.deepEqual(serenFacts, [id]);
  }
  assert.deepEqual(getNarrativeMemory().facts, [
    'act3.anhel.joined',
    'act3.echo.revealed',
    'act3.mara.confessed',
    'act3.veyra.parley',
    'act3.nera.severed',
    'act3.seren.shielded',
  ]);
  resetWorldSaveV2CacheForTest(null);
});

test('Act 4 canonical facts enforce mutual exclusion across echo, watch, and Ada groups without disturbing independent facts', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const world = { netRole: 'solo' } as const;
  recordStoryFact(world, 'act4.leal.spared');
  recordStoryFact(world, 'act4.kael.confessed');
  recordStoryFact(world, 'act4.kael.unheard');

  for (const id of ['act4.echo.believed', 'act4.echo.ignored'] as const) {
    recordStoryFact(world, id);
    const echoFacts = getNarrativeMemory().facts.filter((f) => f.startsWith('act4.echo.'));
    assert.deepEqual(echoFacts, [id]);
  }
  for (const id of ['act4.watch.relieved', 'act4.watch.enlisted', 'act4.watch.deceived'] as const) {
    recordStoryFact(world, id);
    const watchFacts = getNarrativeMemory().facts.filter((f) => f.startsWith('act4.watch.'));
    assert.deepEqual(watchFacts, [id]);
  }
  for (const id of ['act4.ada.rested', 'act4.ada.finished'] as const) {
    recordStoryFact(world, id);
    const adaFacts = getNarrativeMemory().facts.filter((f) => f.startsWith('act4.ada.'));
    assert.deepEqual(adaFacts, [id]);
  }
  assert.deepEqual(getNarrativeMemory().facts, [
    'act4.leal.spared',
    'act4.kael.confessed',
    'act4.kael.unheard',
    'act4.echo.ignored',
    'act4.watch.deceived',
    'act4.ada.finished',
  ]);
  resetWorldSaveV2CacheForTest(null);
});

test('Act 5 canonical facts (act5.ishune.freed, act5.tape.found) persist independently and stay read-only on co-op guests', () => {
  resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2(1));
  const guest = { netRole: 'client' } as const;
  recordStoryFact(guest, 'act5.ishune.freed');
  recordStoryFact(guest, 'act5.tape.found');
  assert.deepEqual(getNarrativeMemory().facts, []);

  const solo = { netRole: 'solo' } as const;
  recordStoryFact(solo, 'act4.echo.believed');
  recordStoryFact(solo, 'act5.ishune.freed');
  recordStoryFact(solo, 'act5.tape.found');
  recordStoryFact(solo, 'act5.tape.found');
  assert.deepEqual(getNarrativeMemory().facts, [
    'act4.echo.believed',
    'act5.ishune.freed',
    'act5.tape.found',
  ]);
  resetWorldSaveV2CacheForTest(null);
});
