import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchExpeditionFromHub } from '../core/controller/controllerHubActions';
import type { StoryFactId } from '../core/narrative/storyFacts';
import { computeUpgradeCost, grantCraftMaterials, previewUpgradeGear, upgradeGearItem } from '../core/rpg/blacksmithCrafting';
import { createEmptyRpgProfile } from '../core/rpg/rpgCharacter';
import { getNarrativeMemory, updateNarrativeMemory } from '../core/save/worldSaveStore';
import { hasRegionMark } from '../core/worldRegion/regionMarks';
import type { WeaponId } from '../core/types';
import type { World } from '../core/World';
import type { CampaignActId } from '../data/campaignActs';
import { FORGE_WHISPER, FURNACE_AFTER, FURNACE_NAMES, FURNACE_RULES, UNBURNT_MARK, type FurnaceFate } from '../data/furnace';
import { CLEAN_ROOMS } from '../data/infection';
import { WEAPON_META_MAP } from '../data/weapons';
import { hubLightsFor, hubWindowGlow } from '../renderer/depth/hubFurnaceLight';
import { getForgeCostMult, getForgeWhisper, getFurnaceFate, getFurnaceWeaponMult, onFurnaceKill, stepForgeWhisper, tickFurnace } from './furnace';
import { getRoomInfection } from './infectionState';
import { getPlayerAmmo } from './ammo';
import { raiseFromTheFloor } from './corpseRising';
import { listen, makeRig, place, region, tick, withFreshSaves, type Rig } from './story/storySceneRig.testkit';
import { dispatchWeaponFire } from './weapons/weaponDispatchRegistry';
import { getEffectiveWeaponBaseDamage } from './weapons/weaponStats';

const FATES: readonly FurnaceFate[] = ['burning', 'doused', 'rekindled'];
const decide = (fate: FurnaceFate): void => { updateNarrativeMemory({ facts: [...getNarrativeMemory().facts, `act2.forge.${fate}` as StoryFactId] }); };

function inAct(actId: CampaignActId, seed: string): Rig {
  const rig = makeRig(seed);
  launchExpeditionFromHub(rig.ctrl, rig.state, actId);
  tick(rig, 0.3);
  return rig;
}

test('nobody has decided: nothing costs and nothing speaks', () => {
  withFreshSaves(() => {
    const rig = inAct('act_3_veil', 'SIN DECIDIR');
    assert.equal(getFurnaceFate(), null);
    assert.equal(getFurnaceWeaponMult(rig.world), 1);
    assert.equal(getForgeCostMult(), 1);
    assert.equal(hasRegionMark(region(rig).state, UNBURNT_MARK), false);
  });
});

test('burning: every shot hits harder from then on, and only in the campaign', () => {
  withFreshSaves(() => {
    decide('burning');
    const rig = inAct('act_3_veil', 'ARDE');
    const heat = getFurnaceWeaponMult(rig.world);
    assert.equal(heat, FURNACE_RULES.burning.weaponMult);
    for (const id of ['flick', 'shotgun', 'sniper'] as const) {
      const cold = getEffectiveWeaponBaseDamage(rig.world.player, id);
      assert.ok(getEffectiveWeaponBaseDamage(rig.world.player, id, heat) > cold, id);
    }
    // And what comes out of the barrel, not only the number it starts from.
    const shoot = (world: World, id: WeaponId): number => {
      world.projectiles.clear();
      getPlayerAmmo(world, world.player).rounds[id] = 5;
      const at = { world, player: world.player, dirX: 1, dirY: 0, muzzleX: world.player.x, muzzleY: world.player.y, bounces: 0, pierce: 0 };
      dispatchWeaponFire({ ...at, meta: WEAPON_META_MAP[id], snap: makeRig('MANOS').ctrl.input.getSnapshot() });
      let most = 0;
      world.projectiles.forEachActive((p) => { if (p.owner === 'player') most = Math.max(most, p.damage); });
      return most;
    };
    for (const id of ['flick', 'shotgun', 'plasma', 'rocket', 'stinger'] as const) {
      const hot = shoot(rig.world, id);
      const cold = shoot(makeRig('FUERA').world, id);
      assert.ok(hot > cold && hot <= Math.ceil(cold * heat) + 1, `${id}: ${cold} > ${hot}`);
    }
    rig.ctrl.returnToCityHub();
    assert.equal(getFurnaceWeaponMult(rig.world), 1);
  });
  for (const fate of ['doused', 'rekindled'] as const) withFreshSaves(() => {
    decide(fate);
    assert.equal(getFurnaceWeaponMult(inAct('act_3_veil', 'NO ARDE').world), 1);
  });
});

test('burning: now and then the weapon says a name, and whoever was repeating himself nearby comes', () => {
  withFreshSaves(() => {
    decide('burning');
    const speak = (actId: CampaignActId): number => {
      const rig = inAct(actId, `NOMBRE${actId}`);
      listen(rig);
      const { world } = rig;
      let names = 0;
      world.bus.on('weaponName', () => { names += 1; });
      world.enemies.length = 0;
      const { x, y } = world.player;
      const near = raiseFromTheFloor(world, 'zigzag', { x: x + 300, y });
      const away = raiseFromTheFloor(world, 'zigzag', { x: x + FURNACE_AFTER.nameHeardPx + 200, y });
      away.x = x + FURNACE_AFTER.nameHeardPx + 200;
      near.levantadoLoop!.interrupted = away.levantadoLoop!.interrupted = false;
      for (let i = 0; i < 60; i++) onFurnaceKill(world, near);
      assert.ok(names <= 1, 'then it keeps quiet for a while');
      if (names === 1) {
        assert.equal(near.levantadoLoop!.interrupted, true);
        assert.equal(away.levantadoLoop!.interrupted, false);
        rig.said.clear();
        listen(rig);
        assert.ok([...rig.said].some((l) => FURNACE_NAMES.some((n) => l.includes(n))), [...rig.said].join(' | '));
        tickFurnace(world, FURNACE_AFTER.nameEverySec);
        for (let i = 0; i < 60; i++) onFurnaceKill(world, near);
        assert.equal(names, 2);
      }
      return names;
    };
    assert.equal(speak('act_2_crucible'), 0, 'not before Act 3');
    assert.equal(speak('act_3_veil'), 2);
    assert.equal(speak('act_5_throne'), 2);
  });
  withFreshSaves(() => {
    decide('doused');
    const { world } = inAct('act_3_veil', 'CALLADA');
    let names = 0;
    world.bus.on('weaponName', () => { names += 1; });
    const e = raiseFromTheFloor(world, 'zigzag', { x: 200, y: 200 });
    for (let i = 0; i < 80; i++) onFurnaceKill(world, e);
    assert.equal(names, 0);
  });
});

test('doused: the dead get up in more rooms of Acts 3 to 5, never in a refuge, and a guest sees the same ones', () => {
  const risen = (fate: FurnaceFate | null, actId: CampaignActId, seed: string): Map<string, boolean> => {
    const out = new Map<string, boolean>();
    withFreshSaves(() => {
      if (fate) decide(fate);
      const { world } = inAct(actId, seed);
      const { worldRegion } = world.runtime;
      worldRegion!.layoutSeed = `${seed}@la_linea`;
      const { region: map } = region({ world } as Rig);
      for (const s of map.sectors) {
        worldRegion!.activeSectorId = s.id;
        out.set(s.id, getRoomInfection(world).carriesRift);
      }
    });
    return out;
  };
  let more = 0;
  for (const actId of ['act_3_veil', 'act_4_ashes', 'act_5_throne'] as const) for (const seed of ['Q1', 'Q2', 'Q3', 'Q4']) {
    const before = risen(null, actId, seed);
    const after = risen('doused', actId, seed);
    for (const [id, was] of before) {
      if (was) assert.equal(after.get(id), true, `${id} does not go quiet`);
      else if (after.get(id)) more += 1;
      if (CLEAN_ROOMS.has(id)) assert.equal(after.get(id), false, id);
    }
    for (const fate of ['burning', 'rekindled'] as const) assert.deepEqual(risen(fate, actId, seed), before, fate);
  }
  assert.ok(more >= 4, String(more));
  assert.deepEqual(risen('doused', 'act_2_crucible', 'Q1'), risen(null, 'act_2_crucible', 'Q1'), 'Act 2 stays as it was');
});

test('the price of the fire that is left is paid at the forge, over any discount, and shown before paying', () => {
  for (const fate of FATES) withFreshSaves(() => {
    decide(fate);
    const heat = getForgeCostMult();
    assert.equal(heat, FURNACE_RULES[fate].forgeCostMult);
    const profile = grantCraftMaterials(createEmptyRpgProfile(), { slag_shard: 900, rune_essence: 90 });
    const [item] = profile.gearInventory;
    const usual = computeUpgradeCost(item, 0.25)!;
    const now = computeUpgradeCost(item, 0.25, heat)!;
    if (heat === 1) assert.deepEqual(now, usual);
    else assert.ok(now.slag_shard > usual.slag_shard, fate);
    assert.deepEqual(previewUpgradeGear(item, 0.25, heat).cost, now);
    const res = upgradeGearItem(profile, item.uid, 0.25, heat);
    assert.equal(res.ok, true);
    assert.deepEqual(res.costPaid, now);
  });
  assert.ok(FURNACE_RULES.doused.forgeCostMult > FURNACE_RULES.rekindled.forgeCostMult);
});

test('Amarra: three streets without light, or all of it pale, and as it was while nobody decides', () => {
  withFreshSaves(() => {
    const hub = makeRig('PLAZA').world.runtime.cityHub!;
    assert.equal(hubLightsFor(hub, null), hub.lights);
    assert.equal(hubLightsFor(hub, 'burning'), hub.lights);
    const doused = hubLightsFor(hub, 'doused');
    assert.equal(doused.length, hub.lights.length);
    // Three streets and the forge itself.
    assert.equal(doused.filter((l) => l.intensity === 0).length, 4);
    assert.ok(hubLightsFor(hub, 'rekindled').every((l) => l.intensity > 0));
    assert.equal(hubWindowGlow(80, 'doused', hub), null);
    assert.ok(hubWindowGlow(hub.width / 2, 'doused', hub));
  });
});

test('the forge only speaks while it burns, to whoever stands still beside it', () => {
  for (const fate of FATES) withFreshSaves(() => {
    decide(fate);
    const rig = makeRig(`OIDO${fate}`);
    const { world } = rig;
    const forge = world.runtime.cityHub!.stations.find((s) => s.id === 'blacksmith_forge')!;
    let heard = 0;
    const listenFor = (sec: number): void => { for (let t = 0; t < sec; t += 0.05) stepForgeWhisper(world, { playForgeWhisper: () => { heard += 1; } }, 0.05, true); };
    place(rig, forge.x + 60, forge.y + 40);
    listenFor(FORGE_WHISPER.stillSec - 0.5);
    assert.equal(getForgeWhisper(world), null);
    listenFor(FORGE_WHISPER.everySec * 2 + 1);
    assert.equal(heard > 0, fate === 'burning');
    if (fate !== 'burning') return;
    place(rig, forge.x + 90, forge.y + 40);
    listenFor(0.1);
    assert.equal(getForgeWhisper(world), null, 'a step, and it is only a fire again');
  });
});
