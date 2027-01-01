import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import type { StoryFactId } from '../core/types';
import type { CampaignActId } from '../data/campaignActs';
import { getPlayerAmmo } from './ammo';
import { playRoomFight } from './descentBot.testkit';
import { makeRig, place, region, tick, withFreshSaves } from './story/storySceneRig.testkit';
import { findWalkableSectorPosition } from './worldRegionCollision';

/** What a companion may spare you, over the same rooms alone. They cost what they give. */
const MARGIN = { hits: 0.2, won: 0.1 } as const;
const SEEDS = 5;
const LIMIT_SEC = 40;

const ROOMS: ReadonlyArray<readonly [CampaignActId, string, readonly string[], readonly StoryFactId[]]> = [
  ['act_2_crucible', 'crucible_region_1', ['ruined_courtyard', 'obsidian_bridge'], ['act2.nadir.joined']],
  ['act_3_veil', 'voltaic_sanctum_2', ['relay_overlook'], ['act2.nadir.joined', 'act3.anhel.joined']],
  ['act_4_ashes', 'cenizasAct4', ['cenizas_l1_trinchera_caidos', 'cenizas_l4_crater_eclipse'], ['act2.nadir.joined', 'act4.leal.spared']],
];

interface Fight { readonly won: boolean; readonly hits: number; readonly shots: number }

/** The same hands, weapon and seed in the same room. Null when the room let him out before it was over. */
function fight(seed: string, act: CampaignActId, regionId: string, room: string, facts: readonly StoryFactId[]): Fight | null {
  let out: Fight | null = null;
  withFreshSaves(() => {
    updateNarrativeMemory({ facts: [...getNarrativeMemory().facts, ...facts] });
    const rig = makeRig(seed);
    launchExpeditionFromHub(rig.ctrl, rig.state, act);
    tick(rig, 0.1);
    const { world } = rig;
    // Leal has been paid.
    if (world.runtime.companions) world.runtime.companions.waiting = [];
    rig.ctrl.enterWorldRegion(regionId, room);
    const { sector, state } = region(rig);
    const at = findWalkableSectorPosition(sector, state, sector.widthPx / 2, sector.heightPx / 2);
    place(rig, at.x, at.y);
    tick(rig, 0.05);
    const p = world.player;
    p.unlockedWeapons = [...p.unlockedWeapons, 'stinger'];
    p.activeWeapon = 'stinger';
    getPlayerAmmo(world, p).reserve.light = 90;
    // Enough life to count how much the room takes instead of when it ends.
    p.maxHp = p.hp = 200;
    let shots = 0;
    world.bus.on('companionShot', () => { shots += 1; });
    const { won, hits } = playRoomFight(rig, LIMIT_SEC);
    if (hits < 150) out = { won, hits, shots };
  });
  return out;
}

test('with somebody beside you no act is easier than alone past a small margin', () => {
  const sum = { alone: 0, together: 0, wonAlone: 0, wonTogether: 0, shots: 0, n: 0 };
  for (const [act, regionId, rooms, facts] of ROOMS) for (const room of rooms) for (let i = 0; i < SEEDS; i++) {
    const alone = fight(`PAREJA${i}`, act, regionId, room, []);
    const together = alone && fight(`PAREJA${i}`, act, regionId, room, facts);
    if (!alone || !together) continue;
    sum.n += 1;
    sum.alone += alone.hits;
    sum.together += together.hits;
    sum.wonAlone += Number(alone.won);
    sum.wonTogether += Number(together.won);
    sum.shots += together.shots;
  }
  const said = JSON.stringify(sum);
  assert.ok(sum.n >= 12, said);
  assert.ok(sum.shots >= sum.n * 2, `they do fight: ${said}`);
  assert.ok(sum.together >= sum.alone * (1 - MARGIN.hits), said);
  assert.ok(sum.wonTogether <= sum.wonAlone + sum.n * MARGIN.won, said);
});
