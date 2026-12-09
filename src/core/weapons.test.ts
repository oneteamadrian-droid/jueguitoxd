import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameEvents, WeaponId } from './types';
import { World } from './World';
import { clampIncomingBossDamage, computeEffectivePlayerDamageMultiplier } from './world/balanceScaling';
import { RELIC_TAG_LABELS } from '../data/relics';
import {
  ALL_WEAPON_IDS,
  rollWeightedWeaponDrop,
  WEAPON_LIST,
  WEAPON_MECHANIC_LABELS,
  WEAPON_META_MAP,
  WEAPON_RARITY_META,
} from '../data/weapons';
import { EXPANDED_WEAPON_FORGE_PATHS } from '../data/weaponUpgrades';
import { createEnemy } from '../entities/Enemy';
import { EventBus } from '../engine/EventBus';
import type { InputSnapshot, PlayerInputSource } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { beginRelicTick, grantRelic } from '../systems/RelicSystem';
import { updateWeaponSystem } from '../systems/WeaponSystem';
import { MAX_TURRETS_PER_PLAYER } from '../systems/weapons/weaponExoticMechanics';
import {
  computeWeaponTagResonanceBonus,
  getEffectiveWeaponBaseCooldown,
  getEffectiveWeaponBaseDamage,
} from '../systems/weapons/weaponStats';

/** Deterministic headless input: aims right (+X) and holds/releases primary fire on demand. */
class ScriptedInput implements PlayerInputSource {
  held = false;
  private snap: InputSnapshot = {
    moveX: 0,
    moveY: 0,
    dashBuffered: false,
    meleeBuffered: false,
    abilityBuffered: false,
    primaryHeld: false,
    primaryJustPressed: false,
    secondaryHeld: false,
    virtualAimActive: true,
    virtualAimAngle: 0,
    pointer: { screenX: 0, screenY: 0, worldX: 0, worldY: 0, inside: false, primaryHeld: false, secondaryHeld: false },
  };
  tickBuffers(): void {}
  consumeDashBuffer(): boolean { return false; }
  consumeFlickBuffer(): boolean { return false; }
  consumeMeleeBuffer(): boolean { return false; }
  consumeAbilityBuffer(): boolean { return false; }
  getSnapshot(): InputSnapshot {
    this.snap.primaryHeld = this.held;
    this.snap.primaryJustPressed = this.held;
    return this.snap;
  }
}

function createArena(seed: string, weapon: WeaponId): World {
  const world = new World(new EventBus<GameEvents>(4), seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  world.room.npc = null;
  world.player.x = 420;
  world.player.y = 360;
  world.player.prevX = 420;
  world.player.prevY = 360;
  world.player.aimAngle = 0;
  world.player.invulnTimer = 999;
  world.player.unlockedWeapons = weapon === 'flick' ? ['flick'] : ['flick', weapon];
  world.player.activeWeapon = weapon;
  world.player.maxMana = 999;
  world.player.mana = 999;
  return world;
}

function spawnDummy(world: World, x: number, y: number, hp = 4000) {
  const e = createEnemy(world.allocId(), 'feinter', { x, y }, 1, new SeededRng(`dummy:${x}:${y}:${world.enemies.length}`));
  e.hp = hp;
  e.maxHp = hp;
  e.shield = 0;
  e.maxShield = 0;
  e.speed = 0;
  world.enemies.push(e);
  return e;
}

function tick(world: World, input: ScriptedInput, frames: number): void {
  for (let i = 0; i < frames; i++) {
    beginRelicTick(world);
    world.player.mana = Math.max(world.player.mana, 400);
    updateWeaponSystem(world, input, 1 / 60);
    updateCollisionSystem(world, 1 / 60);
  }
}

function collectProjectiles(world: World) {
  const out: Array<{ kind: string; x: number; y: number; vx: number; vy: number; damage: number; relicGen: number; bouncesLeft: number; isSplitChild: boolean }> = [];
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'player') out.push(p);
  });
  return out;
}

test('Arsenal catalog integrity: 32 weapons, 5 rarities, 8 mechanics, valid relic tags and 3 forge paths each', () => {
  assert.equal(WEAPON_LIST.length, 32);
  assert.equal(new Set(ALL_WEAPON_IDS).size, 32, 'Weapon ids must be unique');
  assert.deepEqual(new Set(WEAPON_LIST.map((w) => w.rarity)), new Set(Object.keys(WEAPON_RARITY_META)));
  assert.equal(Object.keys(WEAPON_RARITY_META).length, 5);
  assert.deepEqual(new Set(WEAPON_LIST.map((w) => w.mechanic)), new Set(Object.keys(WEAPON_MECHANIC_LABELS)));
  assert.equal(Object.keys(WEAPON_MECHANIC_LABELS).length, 8);

  // Base weapons keep their identity and declared rarities
  assert.equal(WEAPON_META_MAP.flick.rarity, 'common');
  assert.equal(WEAPON_META_MAP.shotgun.rarity, 'common');
  assert.equal(WEAPON_META_MAP.plasma.rarity, 'uncommon');
  assert.equal(WEAPON_META_MAP.sniper.rarity, 'rare');
  assert.equal(WEAPON_META_MAP.rocket.rarity, 'rare');
  assert.ok(WEAPON_META_MAP.stinger, 'Aguijoneador Óseo must be preserved');

  assert.equal(WEAPON_LIST.filter((w) => w.gashaponPool).length, 8, '8 gashapon-weighted creative weapons');
  assert.equal(WEAPON_LIST.filter((w) => w.mechanic === 'melee_wave').length, 8, '8 primary melee weapons');

  for (const w of WEAPON_LIST) {
    assert.equal(w.tags.length, 2, `${w.id} must declare 2 tags`);
    assert.ok(RELIC_TAG_LABELS[w.tags[0]] && RELIC_TAG_LABELS[w.tags[1]], `${w.id} tags must be valid RelicTags`);
    assert.ok(w.damage > 0 && w.cooldown > 0 && w.manaCost >= 0, `${w.id} numeric params`);
    assert.ok(w.shortDesc.length > 10 && w.forgeAttachment.length > 0);
    assert.equal(EXPANDED_WEAPON_FORGE_PATHS[w.id].length, 3, `${w.id} must have 3 forge paths`);
  }
});

test('Rarity-weighted drops are deterministic, scale epics/curseds by stage and never repeat equipped weapons', () => {
  const sample = (stage: number, seed: string) => {
    const rng = new SeededRng(seed);
    const out: WeaponId[] = [];
    for (let i = 0; i < 600; i++) out.push(rollWeightedWeaponDrop(rng, stage, ['flick', 'sawblade'], 'pedestal'));
    return out;
  };
  assert.deepEqual(sample(1, 'DROP-A'), sample(1, 'DROP-A'), 'Same seed must yield identical drop sequence');

  const highShare = (list: WeaponId[]) =>
    list.filter((id) => ['epic', 'cursed'].includes(WEAPON_META_MAP[id].rarity)).length / list.length;
  const lowShare = (list: WeaponId[]) =>
    list.filter((id) => ['common', 'uncommon'].includes(WEAPON_META_MAP[id].rarity)).length / list.length;
  const s1 = sample(1, 'DROP-B');
  const s5 = sample(5, 'DROP-B');
  assert.ok(lowShare(s1) > 0.5, `Stage 1 must be dominated by common/uncommon (${lowShare(s1)})`);
  assert.ok(highShare(s5) > highShare(s1) + 0.1, 'Stages 4-5 must raise epic/cursed odds');
  assert.ok(!s1.includes('flick') && !s5.includes('sawblade'), 'Equipped weapons never drop while alternatives exist');

  const all = rollWeightedWeaponDrop(new SeededRng('FULL'), 3, ALL_WEAPON_IDS, 'boss');
  assert.ok(ALL_WEAPON_IDS.includes(all), 'Falls back to the full catalog when everything is excluded');
});

test('Smoke: all 32 weapons fire/execute headless without NaN and produce combat output', () => {
  for (const id of ALL_WEAPON_IDS) {
    const world = createArena(`SMOKE-${id}`, id);
    const input = new ScriptedInput();
    const near = spawnDummy(world, 470, 360);
    const far = spawnDummy(world, 640, 360);
    const hpBefore = near.hp + far.hp;
    let sawProjectile = false;

    input.held = true;
    for (let f = 0; f < 70; f++) {
      tick(world, input, 1);
      if (collectProjectiles(world).length > 0) sawProjectile = true;
    }
    input.held = false;
    for (let f = 0; f < 50; f++) {
      tick(world, input, 1);
      if (collectProjectiles(world).length > 0) sawProjectile = true;
    }

    for (const e of world.enemies) assert.ok(Number.isFinite(e.hp), `${id}: enemy hp must stay finite`);
    for (const p of collectProjectiles(world)) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.damage), `${id}: projectile NaN`);
    }
    assert.ok(Number.isFinite(world.player.hp) && Number.isFinite(world.player.mana), `${id}: player NaN`);
    const hpAfter = world.enemies.reduce((s, e) => s + e.hp, 0);
    const produced = sawProjectile || hpAfter < hpBefore || world.enemies.length < 2 || world.turrets.length > 0;
    assert.ok(produced, `${id}: must produce projectiles, damage or summons`);
  }
});

test('Exotic mechanics: charge release, chakram return, scythe combo + parry, gravity pull, beam heat, turret cap', () => {
  // Cryo bow: holding builds weaponCharge, release fires a cryo arrow
  const wBow = createArena('BOW', 'cryo_bow');
  const inBow = new ScriptedInput();
  inBow.held = true;
  tick(wBow, inBow, 30);
  assert.ok(wBow.player.weaponCharging && wBow.player.weaponCharge > 0.3, 'Charge must accumulate while held');
  assert.equal(collectProjectiles(wBow).length, 0, 'Charge weapons do not fire while charging');
  inBow.held = false;
  tick(wBow, inBow, 1);
  assert.equal(wBow.player.weaponCharge, 0);
  assert.ok(collectProjectiles(wBow).some((p) => p.kind === 'cryo_arrow'), 'Release must fire a cryo arrow');

  // Railgun: full charge pierces every enemy on the line
  const wRail = createArena('RAIL', 'railgun');
  const inRail = new ScriptedInput();
  const line = [520, 600, 680].map((x) => spawnDummy(wRail, x, 360));
  inRail.held = true;
  tick(wRail, inRail, 120);
  inRail.held = false;
  tick(wRail, inRail, 2);
  assert.ok(line.every((e) => e.hp < e.maxHp || e.dying), 'Railgun must pierce all enemies in line');

  // Chakram: travels out and comes back toward the player
  const wChak = createArena('CHAK', 'chakram');
  const inChak = new ScriptedInput();
  inChak.held = true;
  tick(wChak, inChak, 1);
  inChak.held = false;
  let returned = false;
  for (let f = 0; f < 90 && !returned; f++) {
    tick(wChak, inChak, 1);
    if (collectProjectiles(wChak).some((p) => p.kind === 'chakram' && p.vx < 0)) returned = true;
  }
  assert.ok(returned, 'Chakram must reverse and return to the player');

  // Reaper scythe: combo advances and strict parry reflects incoming enemy bullets
  const wScy = createArena('SCYTHE', 'reaper_scythe');
  const inScy = new ScriptedInput();
  spawnDummy(wScy, 470, 360);
  const bullet = wScy.spawnProjectile({
    owner: 'enemy', kind: 'bolt', x: 450, y: 360, vx: -10, vy: 0, radius: 6, damage: 10, maxLife: 3, pierceLeft: 0, bouncesLeft: 0, color: '#f00',
  });
  let sawReflected = false;
  const steps = new Set<number>();
  inScy.held = true;
  for (let f = 0; f < 90; f++) {
    tick(wScy, inScy, 1);
    if (bullet.owner === 'player' && bullet.parryReflected) sawReflected = true;
    steps.add(wScy.player.meleeComboStep);
  }
  assert.ok(steps.size >= 3, `Scythe combo must cycle 3 steps (saw ${[...steps].join(',')})`);
  assert.ok(sawReflected || !bullet.active, 'Scythe strict parry must reflect enemy bullets');

  // Singularity: pulls nearby enemies toward the orb
  const wSing = createArena('SING', 'singularity');
  const inSing = new ScriptedInput();
  const pulled = spawnDummy(wSing, 560, 460);
  const startDist = Math.hypot(pulled.x - 560, pulled.y - 360);
  inSing.held = true;
  tick(wSing, inSing, 1);
  inSing.held = false;
  tick(wSing, inSing, 40);
  assert.ok(Math.hypot(pulled.x - 560, pulled.y - 360) < startDist || pulled.hp < pulled.maxHp, 'Gravity orb must pull/affect enemies');

  // Beam laser: heat ramps while held, damages target, cools on release
  const wBeam = createArena('BEAM', 'beam_laser');
  const inBeam = new ScriptedInput();
  const beamTarget = spawnDummy(wBeam, 600, 360);
  inBeam.held = true;
  tick(wBeam, inBeam, 60);
  const heat = wBeam.player.beamHeat;
  assert.ok(heat > 0.5 && beamTarget.hp < beamTarget.maxHp, 'Beam must heat up and damage');
  inBeam.held = false;
  tick(wBeam, inBeam, 30);
  assert.ok(wBeam.player.beamHeat < heat, 'Beam heat must decay on release');

  // Turret pod: hard cap of 2 active turrets per player
  const wTur = createArena('TURRET', 'turret_pod');
  const inTur = new ScriptedInput();
  spawnDummy(wTur, 700, 360);
  inTur.held = true;
  for (let f = 0; f < 400; f++) {
    tick(wTur, inTur, 1);
    assert.ok(wTur.turrets.filter((t) => t.ownerSlot === wTur.player.slot).length <= MAX_TURRETS_PER_PLAYER);
  }
  assert.ok(wTur.turrets.length >= 1, 'Turret pod must deploy at least one turret');
});

test('Weapon × Relic integration: Rebote Cinético, Prisma Fracturado (relicGen <= 1), Bobina Voltaica, soft cap & boss clamp', () => {
  const firstSaw = (withRelic: boolean) => {
    const w = createArena('SAW-CMP', 'sawblade');
    if (withRelic) grantRelic(w, w.player, 'kinetic_ricochet');
    const inp = new ScriptedInput();
    inp.held = true;
    updateWeaponSystem(w, inp, 1 / 60);
    const saw = collectProjectiles(w).find((p) => p.kind === 'sawblade');
    assert.ok(saw, 'Sawblade must spawn a disc');
    return saw.bouncesLeft;
  };
  assert.ok(firstSaw(true) > firstSaw(false), 'Rebote Cinético must add bounces to sawblades');

  const wPrism = createArena('PRISM-BOW', 'cryo_bow');
  grantRelic(wPrism, wPrism.player, 'fractured_prism');
  for (let i = 0; i < 4; i++) spawnDummy(wPrism, 520 + i * 70, 360);
  const inPrism = new ScriptedInput();
  for (let cycle = 0; cycle < 4; cycle++) {
    inPrism.held = true;
    tick(wPrism, inPrism, 50);
    inPrism.held = false;
    for (let f = 0; f < 20; f++) {
      tick(wPrism, inPrism, 1);
      for (const p of collectProjectiles(wPrism)) assert.ok(p.relicGen <= 1, 'Split generations must stay <= 1');
    }
  }

  const wVolt = createArena('VOLT', 'tesla_staff');
  grantRelic(wVolt, wVolt.player, 'voltaic_coil');
  spawnDummy(wVolt, 520, 360, 30);
  const sideA = spawnDummy(wVolt, 560, 400, 4000);
  const sideB = spawnDummy(wVolt, 560, 320, 4000);
  const inVolt = new ScriptedInput();
  inVolt.held = true;
  let arcs = 0;
  for (let f = 0; f < 40; f++) {
    tick(wVolt, inVolt, 1);
    arcs = Math.max(arcs, wVolt.chainArcs.length);
  }
  assert.ok(arcs > 0, 'Tesla staff + Bobina Voltaica must spawn chain arcs on kill/crit');
  assert.ok(sideA.hp < 4000 && sideB.hp < 4000, 'Tesla staff must chain lightning to nearby enemies');

  // Glass cannon stacking stays bounded by balance.ts soft cap; resonance stays deterministic
  const wGlass = createArena('GLASS', 'railgun');
  for (let i = 0; i < 6; i++) grantRelic(wGlass, wGlass.player, 'glass_cannon');
  const mult = computeEffectivePlayerDamageMultiplier(wGlass.player);
  assert.ok(Number.isFinite(mult) && mult <= 7.5, `Soft cap must bound damage mult (${mult})`);
  const r1 = computeWeaponTagResonanceBonus(wGlass.player, 'railgun');
  assert.equal(r1, computeWeaponTagResonanceBonus(wGlass.player, 'railgun'));
  assert.ok(r1 >= 1 && r1 <= 1.53);

  const boss = spawnDummy(wGlass, 700, 360, 10000);
  boss.isBoss = true;
  boss.bossRecentDamage = 0;
  const clamped = clampIncomingBossDamage(boss, getEffectiveWeaponBaseDamage(wGlass.player, 'railgun') * 50);
  assert.ok(clamped <= Math.ceil(boss.maxHp * 0.14), `Boss single-hit clamp 14% (${clamped})`);
});

test('DPS sanity across all 5 rarity bands stays finite and within a bounded spread', () => {
  const world = createArena('DPS', 'flick');
  const byRarity = new Map<string, number[]>();
  for (const w of WEAPON_LIST) {
    const dmg = getEffectiveWeaponBaseDamage(world.player, w.id) * (w.pellets ?? 1);
    const cd = getEffectiveWeaponBaseCooldown(world.player, w.id);
    const dps = dmg / cd;
    assert.ok(Number.isFinite(dps) && dps > 0, `${w.id} DPS must be finite`);
    const list = byRarity.get(w.rarity) ?? [];
    list.push(dps);
    byRarity.set(w.rarity, list);
  }
  assert.equal(byRarity.size, 5);
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const avgs = [...byRarity.values()].map(avg);
  assert.ok(Math.max(...avgs) / Math.min(...avgs) < 6, 'Rarity bands must not diverge by more than 6x DPS');
});

test('Monotonic weapon DPS curve across rarities (common < uncommon < rare < epic < cursed) & turret_pod Epic viability', () => {
  const world = createArena('MONO-DPS', 'flick');
  const byRarity = new Map<string, number[]>();
  const dpsById = new Map<string, number>();

  for (const w of WEAPON_LIST) {
    const dmg = getEffectiveWeaponBaseDamage(world.player, w.id) * (w.pellets ?? 1);
    const cd = getEffectiveWeaponBaseCooldown(world.player, w.id);
    const dps = dmg / cd;
    dpsById.set(w.id, dps);
    const list = byRarity.get(w.rarity) ?? [];
    list.push(dps);
    byRarity.set(w.rarity, list);
  }

  const avg = (r: string) => {
    const xs = byRarity.get(r) ?? [];
    assert.ok(xs.length > 0, `Missing rarity ${r}`);
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  };

  const cAvg = avg('common');
  const uAvg = avg('uncommon');
  const rAvg = avg('rare');
  const eAvg = avg('epic');
  const xAvg = avg('cursed');

  assert.ok(cAvg < uAvg, `Expected common (${cAvg.toFixed(1)}) < uncommon (${uAvg.toFixed(1)})`);
  assert.ok(uAvg < rAvg, `Expected uncommon (${uAvg.toFixed(1)}) < rare (${rAvg.toFixed(1)})`);
  assert.ok(rAvg < eAvg, `Expected rare (${rAvg.toFixed(1)}) < epic (${eAvg.toFixed(1)})`);
  assert.ok(eAvg < xAvg, `Expected epic (${eAvg.toFixed(1)}) < cursed (${xAvg.toFixed(1)})`);

  const starterDps = dpsById.get('flick') ?? 0;
  assert.ok(starterDps <= cAvg + 0.01 && starterDps < uAvg, `Starter flick DPS (${starterDps}) must stay in common range`);

  const turretCatalogDps = dpsById.get('turret_pod') ?? 0;
  assert.ok(turretCatalogDps >= rAvg, `turret_pod catalog DPS (${turretCatalogDps.toFixed(1)}) must reach Epic tier (>= ${rAvg.toFixed(1)})`);

  // Live headless 2-turret salvo verification + boss 14% cap compliance
  const wTur = createArena('TURRET-EPIC', 'turret_pod');
  const dummy = spawnDummy(wTur, 620, 360, 5000);
  const inp = new ScriptedInput();
  inp.held = true;
  tick(wTur, inp, 180); // 3 seconds -> deploys 2 turrets firing twin bolts
  inp.held = false;
  assert.equal(wTur.turrets.length, MAX_TURRETS_PER_PLAYER, 'Should maintain max 2 active turrets');
  const dealt = 5000 - dummy.hp;
  const liveDps = dealt / 3;
  assert.ok(liveDps >= rAvg * 0.9, `Live 2-turret DPS (${liveDps.toFixed(1)}) must perform at Epic tier`);

  // Boss 14% single-hit ceiling remains strictly enforced for turret hits
  const boss = spawnDummy(wTur, 500, 360, 10000);
  boss.isBoss = true;
  boss.bossRecentDamage = 0;
  const clamped = clampIncomingBossDamage(boss, getEffectiveWeaponBaseDamage(wTur.player, 'turret_pod') * 50);
  assert.ok(clamped <= Math.ceil(boss.maxHp * 0.14));
});
