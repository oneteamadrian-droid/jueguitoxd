import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { StoryFactId } from '../core/types';
import { getPlayerAmmo } from './ammo';
import { ensureAct4StoryState } from './act4StorySystem';
import { playRoomFight } from './descentBot.testkit';
import { makeRig, place, tick, withFreshSaves } from './story/storySceneRig.testkit';

/**
 * Blows the same hands took in this room when it was a siege of four groups, measured in `main` before the battle
 * (50b8bb4, twenty-four seeds, this weapon and this place): 27 on average in those it won, in 52 seconds.
 */
const SIEGE_HITS = 27;
const SEEDS = 4;
const LIMIT_SEC = 200;

interface Past { readonly route: 'la_linea' | 'la_orilla'; readonly saved: readonly string[]; readonly facts: readonly StoryFactId[]; readonly lost: boolean }
const BEST: Past = { route: 'la_orilla', saved: ['ilsa', 'teo'], facts: ['act1.truce.teru_shot', 'act1.brun.saved', 'act3.veyra.parley', 'act4.watch.enlisted', 'act4.leal.spared'], lost: false };
const WORST: Past = { route: 'la_linea', saved: [], facts: ['act2.queue.broken', 'act3.debt.broken'], lost: true };

/** Steady hands in the middle of the line. Enough life to count what the room takes instead of when it ends. */
function play(seed: string, past: Past): { won: boolean; hits: number } {
  let out = { won: false, hits: 0 };
  withFreshSaves(() => {
    updateNarrativeMemory({ activeRouteId: past.route, savedAllies: [...past.saved], facts: [...getNarrativeMemory().facts, ...past.facts] });
    const rig = makeRig(seed);
    launchExpeditionFromHub(rig.ctrl, rig.state, 'act_4_ashes');
    tick(rig, 0.1);
    const { world } = rig;
    ensureAct4StoryState(world).lostLineSoldier = past.lost;
    rig.ctrl.enterWorldRegion('cenizasAct4', 'cenizas_l6_deposito');
    place(rig, 6.5 * 64, 9 * 64);
    tick(rig, 0.05);
    const p = world.player;
    p.unlockedWeapons = [...p.unlockedWeapons, 'stinger'];
    p.activeWeapon = 'stinger';
    getPlayerAmmo(world, p).reserve.light = 900;
    p.maxHp = p.hp = 200;
    out = playRoomFight(rig, LIMIT_SEC, { x: 8.5 * 64, y: 9.8 * 64 });
  });
  return out;
}

test('with everybody you could bring the Deposito is no easier than it was, and with nobody it is much harder and can be won', () => {
  const run = (past: Past) => Array.from({ length: SEEDS }, (_, i) => play(`DEPO${i}`, past));
  const best = run(BEST);
  const worst = run(WORST);
  const mean = (r: readonly { hits: number }[]): number => r.reduce((s, o) => s + o.hits, 0) / r.length;
  const said = JSON.stringify({ best, worst });
  assert.ok(best.every((r) => r.won), said);
  assert.ok(mean(best) >= SIEGE_HITS * 0.85, said);
  assert.ok(mean(worst) >= mean(best) * 1.25, said);
  assert.ok(worst.filter((r) => r.won).length * 2 >= SEEDS, said);
});
