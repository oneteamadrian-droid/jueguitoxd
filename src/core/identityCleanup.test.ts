import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ARENA_BOSS_CATALOG } from '../data/arenaBosses';
import { BOSS_CATALOG } from '../data/bosses';
import { CAMPAIGN_ACTS } from '../data/campaignActs';
import { GAME_TITLE } from '../data/gameIdentity';
import { getNarrativeEventsForAct } from '../data/narrativeEvents';
import { EventBus } from '../engine/EventBus';
import { buildChallengeShareText } from './challenge';
import { generateFreshStageNodeLayout } from './expedition/stageRoomBuilder';
import { beginStageExpedition } from './expedition/stageRoomPersistence';
import type { GameEvents } from './types';
import { World } from './World';

const root = path.resolve(import.meta.dirname, '../..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.(tsx?|json)$/.test(e.name) && !e.name.endsWith('.test.ts') ? [full] : [];
  });
}

test('The game is called Atem: Echoes everywhere the player can read its name', () => {
  assert.equal(GAME_TITLE, 'Atem: Echoes');
  assert.ok(buildChallengeShareText('ABC', 10, 2).includes(GAME_TITLE));
  for (const file of ['index.html', 'vite.config.ts', 'electron/main.cjs']) {
    assert.ok(fs.readFileSync(path.join(root, file), 'utf8').includes(GAME_TITLE), `${file} must show the title`);
  }
  const shells = ['index.html', 'vite.config.ts', 'server.ts', 'electron/main.cjs', 'electron/package.json'];
  for (const file of [...shells.map((f) => path.join(root, f)), ...sourceFiles(path.join(root, 'src'))]) {
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /solo un roguelike normal/i, file);
  }
});

test('Only the Act 5 boss is called Arquitecto', () => {
  const named = [...BOSS_CATALOG, ...ARENA_BOSS_CATALOG].filter((b) => /arquitecto/i.test(`${b.name} ${b.title}`));
  assert.deepEqual(named.map((b) => b.id), ['abyss_architect']);
  assert.equal(ARENA_BOSS_CATALOG.find((b) => b.id === 'crucible_architect')?.name, 'EL MAESTRO DE HORNADA');
  for (const file of ['src/data/classes.ts', 'src/data/skillsExtra.ts', 'src/data/maps/crucibleRegion1.ldtk.json']) {
    assert.doesNotMatch(fs.readFileSync(path.join(root, file), 'utf8'), /arquitecto|fundidor/i, file);
  }
});

test('Act 1 sanctuaries only show its three recorded events, and later acts never show them', () => {
  const act1Ids = getNarrativeEventsForAct(1).map((ev) => ev.id);
  assert.equal(act1Ids.length, 3);
  const seenAct1 = new Set<string>();
  for (const act of CAMPAIGN_ACTS) {
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      const world = new World(new EventBus<GameEvents>(), `EVACT${i}`);
      const graph = beginStageExpedition(world, act.id, 4);
      for (const id of graph.nodeOrder) {
        if (graph.nodes[id].kind !== 'sanctuary') continue;
        const eventId = generateFreshStageNodeLayout(world, graph, graph.nodes[id], 'south').narrativeLandmark?.eventId;
        if (!eventId) continue;
        seen += 1;
        assert.equal(act1Ids.includes(eventId), act.order === 1, `${eventId} in act ${act.order}`);
        if (act.order === 1) seenAct1.add(eventId);
      }
    }
    assert.ok(seen > 0, `Act ${act.order} must still roll events`);
  }
  assert.equal(seenAct1.size, 3, 'Every Act 1 event must be reachable');
  assert.ok(!getNarrativeEventsForAct().some((ev) => act1Ids.includes(ev.id)), 'Direct runs keep the generic events');
});
