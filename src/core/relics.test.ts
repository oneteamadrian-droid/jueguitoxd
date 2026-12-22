import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_CONFIG, ENGINE_CONFIG } from './config';
import type { GameEvents } from './types';
import { World } from './World';
import {
  computeActiveTagSynergies,
  previewSynergiesIfAdded,
  RELIC_CATALOG,
  RELIC_MAP,
  RELIC_TAG_LABELS,
  TAG_SYNERGIES,
  type RelicId,
} from '../data/relics';
import { createEnemy } from '../entities/Enemy';
import { createPickup } from '../entities/Pickup';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateMovementSystem } from '../systems/MovementSystem';
import { updateProgressionSystem } from '../systems/ProgressionSystem';
import { setWeaponCooldown } from '../systems/weapons/weaponStats';
import {
  beginRelicTick,
  countActiveProjectiles,
  getEffectiveDashCooldown,
  getOrbitalOrbCount,
  getOrbitalOrbPosition,
  grantRelic,
  MAX_CHAIN_ARCS,
  MAX_ORBITAL_ORBS,
  MAX_RELIC_PROCS_PER_TICK,
  MAX_STATUS_ZONES,
  updateRelicSystem,
} from '../systems/RelicSystem';
import { executeMeleeSlash, updateWeaponSystem } from '../systems/WeaponSystem';

function createTestWorld(seed = 'RELIC01'): World {
  const bus = new EventBus<GameEvents>(4);
  const world = new World(bus, seed);
  world.resetRun(seed, false, 1);
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.player.x = 560;
  world.player.y = 360;
  world.player.prevX = 560;
  world.player.prevY = 360;
  world.player.invulnTimer = 0;
  return world;
}

function spawnDummy(world: World, x: number, y: number, hp = 120) {
  const e = createEnemy(world.allocId(), 'feinter', { x, y }, 1, new SeededRng(`dummy:${x}:${y}:${world.enemies.length}`));
  e.hp = hp;
  e.maxHp = hp;
  e.shield = 0;
  e.maxShield = 0;
  world.enemies.push(e);
  return e;
}

test('Relic catalog integrity: 140+ rule-changing relics and 2/4/6 emergent tag synergies', () => {
  assert.ok(RELIC_CATALOG.length >= 140, `Catalog must define at least 140 relics, got ${RELIC_CATALOG.length}`);
  assert.ok(TAG_SYNERGIES.length >= 18, `Catalog must define at least 18 tag synergies, got ${TAG_SYNERGIES.length}`);

  const ids = new Set<string>();
  const validRarities = new Set(['common', 'rare', 'epic', 'cursed']);

  for (const def of RELIC_CATALOG) {
    assert.equal(ids.has(def.id), false, `Duplicate relic id: ${def.id}`);
    ids.add(def.id);
    assert.equal(RELIC_MAP[def.id], def);
    assert.ok(def.name.trim().length > 0);
    assert.ok(def.shortDesc.trim().length > 10);
    assert.ok(validRarities.has(def.rarity), `Invalid rarity for ${def.id}`);
    assert.equal(def.tags.length, 2, `Relic ${def.id} must have exactly 2 tags`);
    assert.ok(RELIC_TAG_LABELS[def.tags[0]] && RELIC_TAG_LABELS[def.tags[1]]);
    assert.ok(def.weight > 0);
    assert.ok(def.maxStacks >= 1);
    assert.ok(def.glyph.length > 0);
    assert.ok(def.accentColor.startsWith('#'));
  }

  const seenThresholds = new Set<number>();
  for (const syn of TAG_SYNERGIES) {
    assert.ok(syn.threshold === 2 || syn.threshold === 4 || syn.threshold === 6);
    seenThresholds.add(syn.threshold);
    assert.ok(syn.requiredTags.length >= 1);
    assert.ok(syn.name.trim().length > 0);
  }
  assert.ok(seenThresholds.has(2) && seenThresholds.has(4) && seenThresholds.has(6));
});

test('Relic combat rules: Rebote Cinético, Prisma Fracturado (relicGen <= 1), and Bobina Voltaica', () => {
  // 1. Rebote Cinético bounces off wall and gains +18% damage
  const wBounce = createTestWorld('BOUNCE1');
  grantRelic(wBounce, wBounce.player, 'kinetic_ricochet');
  const wallX = ARENA_CONFIG.wallThickness;
  const shot = wBounce.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: wallX + 4,
    y: 360,
    vx: -600,
    vy: 0,
    radius: 5,
    damage: 100,
    maxLife: 1.0,
    pierceLeft: 0,
    bouncesLeft: 1,
    color: '#38bdf8',
  });
  updateCollisionSystem(wBounce, 1 / 60);
  assert.equal(shot.active, true, 'Rebote Cinético bolt must survive wall bounce');
  assert.ok(shot.vx > 0, 'Bounced bolt must invert horizontal velocity');
  assert.equal(shot.damage, 118, 'Rebote Cinético must increase damage by +18% on bounce');

  // 2. Prisma Fracturado splits on hit into 2 shards with relicGen = 1 that NEVER split again
  const wPrism = createTestWorld('PRISM1');
  grantRelic(wPrism, wPrism.player, 'fractured_prism');
  const targetA = spawnDummy(wPrism, 640, 360, 200);
  const baseBolt = wPrism.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: 610,
    y: 360,
    vx: 900,
    vy: 0,
    radius: 5,
    damage: 40,
    maxLife: 1.0,
    pierceLeft: 0,
    bouncesLeft: 0,
    color: '#38bdf8',
  });
  assert.equal(baseBolt.relicGen, 0);
  beginRelicTick(wPrism);
  updateCollisionSystem(wPrism, 1 / 60);
  assert.ok(targetA.hp < 200);

  const shards: Array<{ relicGen: number; isSplitChild: boolean }> = [];
  wPrism.projectiles.forEachActive((p) => {
    if (p.isSplitChild) shards.push(p);
  });
  assert.equal(shards.length, 2, 'Prisma Fracturado must spawn 2 micro-shards on hit');
  assert.ok(shards.every((s) => s.relicGen === 1), 'Split shards must have relicGen = 1');

  // Verify gen-1 shard hitting another enemy does NOT split again
  wPrism.projectiles.clear();
  const targetB = spawnDummy(wPrism, 720, 360, 200);
  wPrism.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: 700,
    y: 360,
    vx: 900,
    vy: 0,
    radius: 4,
    damage: 20,
    maxLife: 1.0,
    pierceLeft: 0,
    bouncesLeft: 0,
    isSplitChild: true,
    relicGen: 1,
    color: '#fde047',
  });
  beginRelicTick(wPrism);
  updateRelicSystem(wPrism, 0.2);
  updateCollisionSystem(wPrism, 1 / 60);
  assert.ok(targetB.hp < 200);
  assert.equal(countActiveProjectiles(wPrism), 0, 'relicGen >= 1 shard must never split again');

  // 3. Bobina Voltaica emits visible zigzag chainArcs and damages 2 nearby enemies on crit/kill
  const wVolt = createTestWorld('VOLT1');
  grantRelic(wVolt, wVolt.player, 'voltaic_coil');
  const e1 = spawnDummy(wVolt, 600, 360, 20);
  const e2 = spawnDummy(wVolt, 680, 360, 120);
  const e3 = spawnDummy(wVolt, 750, 360, 120);
  beginRelicTick(wVolt);
  wVolt.damageEnemy(e1, 30, 0, 0, true);
  assert.equal(e1.dying, true);
  assert.equal(wVolt.chainArcs.length, 2, 'Bobina Voltaica must spawn 2 visible lightning arcs');
  assert.ok(e2.hp < 120 && e3.hp < 120, 'Voltaic arcs must jump to and damage 2 nearby enemies');
});

test('Relic combat rules: Égida Orbital, Estela de Napalm, Cañón de Cristal, Parry Sobrecargado, Chispa de Midas', () => {
  // 1. Égida Orbital blocks enemy projectiles, damages enemies, and caps at 5 orbs
  const wOrb = createTestWorld('ORBIT1');
  grantRelic(wOrb, wOrb.player, 'orbital_aegis');
  assert.equal(getOrbitalOrbCount(wOrb.player), 2);
  for (let i = 0; i < 6; i++) grantRelic(wOrb, wOrb.player, 'orbital_aegis');
  assert.equal(getOrbitalOrbCount(wOrb.player), MAX_ORBITAL_ORBS, 'Égida Orbital must cap at 5 orbs');

  const orbPos = getOrbitalOrbPosition(wOrb.player, 0, getOrbitalOrbCount(wOrb.player));
  const enemyBullet = wOrb.spawnProjectile({
    owner: 'enemy',
    kind: 'enemy',
    x: orbPos.x,
    y: orbPos.y,
    vx: 0,
    vy: 0,
    radius: 6,
    damage: 1,
    maxLife: 2,
    pierceLeft: 0,
    color: '#ff2a55',
  });
  const closeEnemy = spawnDummy(wOrb, orbPos.x + 4, orbPos.y, 100);
  updateRelicSystem(wOrb, 0.001);
  assert.equal(enemyBullet.active, false, 'Égida Orbital must destroy colliding enemy projectiles');
  assert.ok(closeEnemy.hp < 100, 'Égida Orbital must damage enemies on contact');

  // 2. Estela de Napalm leaves 3 fire zones on dash that burn enemies
  const wNapalm = createTestWorld('NAPALM1');
  grantRelic(wNapalm, wNapalm.player, 'napalm_trail');
  const input = new InputManager();
  input.setVirtualMove(1, 0);
  input.triggerVirtualDash();
  beginRelicTick(wNapalm);
  updateMovementSystem(wNapalm, input, 1 / 60);
  const fireZones = wNapalm.statusZones.filter((z) => z.kind === 'fire');
  assert.equal(fireZones.length, 3, 'Estela de Napalm must spawn 3 fire ember zones on dash');
  const burnerTarget = spawnDummy(wNapalm, fireZones[0].x, fireZones[0].y, 100);
  for (let t = 0; t < 30; t++) updateCollisionSystem(wNapalm, 1 / 60);
  assert.ok(burnerTarget.hp < 100, 'Fire zones must burn enemies standing inside');

  // 3. Cañón de Cristal gives +45% damage dealt and +1 damage taken
  const wGlass = createTestWorld('GLASS1');
  const baseEnemy = spawnDummy(wGlass, 700, 360, 200);
  const baseRes = wGlass.damageEnemy(baseEnemy, 40, 0, 0, false);
  grantRelic(wGlass, wGlass.player, 'glass_cannon');
  const glassRes = wGlass.damageEnemy(baseEnemy, 40, 0, 0, false);
  assert.ok(glassRes.finalDamage >= Math.round(baseRes.finalDamage * 1.4), 'Cañón de Cristal must boost damage by +45%');
  const hpBefore = wGlass.player.hp;
  wGlass.damagePlayer(1, 'test');
  assert.equal(wGlass.player.hp, hpBefore - 2, 'Cañón de Cristal must add +1 extra damage taken per hit');

  // 4. Parry Sobrecargado cuts Pulso [C] CD and emits shockwave
  const wParry = createTestWorld('PARRY1');
  grantRelic(wParry, wParry.player, 'overcharged_parry');
  wParry.player.aimAngle = 0;
  wParry.player.abilityCooldownTimer = 8;
  const parryEnemy = spawnDummy(wParry, wParry.player.x + 115, wParry.player.y, 120);
  wParry.spawnProjectile({
    owner: 'enemy',
    x: wParry.player.x + 42,
    y: wParry.player.y,
    vx: -100,
    vy: 0,
    radius: 6,
    damage: 1,
    maxLife: 2,
    pierceLeft: 0,
    color: '#ff2a55',
  });
  beginRelicTick(wParry);
  executeMeleeSlash(wParry);
  assert.ok(wParry.player.abilityCooldownTimer < 4, 'Parry Sobrecargado must slash Pulso [C] cooldown');
  assert.ok(parryEnemy.hp < 120, 'Parry Sobrecargado shockwave must damage nearby enemies');

  // 5. Chispa de Midas boosts gold and zaps nearest enemy on gold pickup
  const wMidas = createTestWorld('MIDAS1');
  grantRelic(wMidas, wMidas.player, 'midas_spark');
  const midasTarget = spawnDummy(wMidas, wMidas.player.x + 180, wMidas.player.y, 100);
  const goldBefore = wMidas.gold;
  wMidas.pickups.push(createPickup(wMidas.allocId(), 'shard', wMidas.player.x, wMidas.player.y, 0, 0, 20));
  beginRelicTick(wMidas);
  updateCollisionSystem(wMidas, 1 / 60);
  assert.ok(wMidas.gold >= goldBefore + 27, 'Chispa de Midas must grant +35% gold');
  assert.ok(midasTarget.hp < 100, 'Chispa de Midas must fire a homing spark at nearest enemy');
});

test('Emergent tag synergies activate automatically at >= 2 matching tags without hardcoded pairs', () => {
  const world = createTestWorld('SYNERGY1');
  const events: string[] = [];
  world.bus.on('synergyActivated', ({ synergyId }) => events.push(synergyId));

  // Preview detects synergy before pickup
  grantRelic(world, world.player, 'volatile_corpse'); // [explosive, fire]
  assert.equal(computeActiveTagSynergies(world.player.relics).length, 0);
  const previewFire = previewSynergiesIfAdded(world.player.relics, 'napalm_trail');
  assert.ok(previewFire.some((s) => s.id === 'sustained_inferno'), 'Preview must flag Infierno Sostenido');

  // 2x fire -> Infierno Sostenido
  const fireRes = grantRelic(world, world.player, 'napalm_trail'); // [dash, fire]
  assert.ok(fireRes.activatedSynergies.includes('sustained_inferno'));
  assert.equal(world.relicBanner?.kind, 'synergy');

  // 2x dash -> Velocista Fantasma (-25% dash CD)
  const baseDashCd = world.player.stats.dashCooldown;
  grantRelic(world, world.player, 'spectral_step'); // [dash, poison]
  assert.ok(events.includes('phantom_sprinter'));
  assert.ok(getEffectiveDashCooldown(world.player) < baseDashCd * 0.8);

  // 2x chain -> Tormenta Voltaica (+2 extra jump targets => 4 arcs total)
  const wChain = createTestWorld('CHAIN2');
  grantRelic(wChain, wChain.player, 'voltaic_coil'); // [chain, crit]
  grantRelic(wChain, wChain.player, 'orbital_aegis'); // [orbit, chain]
  assert.ok(computeActiveTagSynergies(wChain.player.relics).some((s) => s.id === 'voltaic_storm'));
  const origin = spawnDummy(wChain, 400, 360, 15);
  for (let i = 1; i <= 4; i++) spawnDummy(wChain, 400 + i * 60, 360, 120);
  beginRelicTick(wChain);
  wChain.damageEnemy(origin, 30, 0, 0, true);
  assert.equal(wChain.chainArcs.length, 4, 'Tormenta Voltaica must expand arcs by +2 extra targets');

  // 2x bounce / 2x split -> Lluvia Prismática, 2x poison/frost -> Plaga Criogénica, 2x crit/glass -> Verdugo
  const wMatrix = createTestWorld('MATRIX1');
  grantRelic(wMatrix, wMatrix.player, 'kinetic_ricochet'); // [bounce, crit]
  grantRelic(wMatrix, wMatrix.player, 'fractured_prism'); // [split, bounce]
  grantRelic(wMatrix, wMatrix.player, 'brittle_frost'); // [frost, crit]
  grantRelic(wMatrix, wMatrix.player, 'brittle_frost'); // 2x frost
  const activeIds = new Set(computeActiveTagSynergies(wMatrix.player.relics).map((s) => s.id));
  assert.ok(activeIds.has('prismatic_rain'), '2x bounce must activate Lluvia Prismática');
  assert.ok(activeIds.has('executioner'), '2x crit must activate Verdugo');
  assert.ok(activeIds.has('cryo_plague'), '2x frost must activate Plaga Criogénica');
});

test('RNG control: 3 unique offers, excludes max-stacked relics, skip-for-gold, and Room 1 clear hook', () => {
  const world = createTestWorld('RNGCTRL1');

  // Max out 4 relics and verify they NEVER appear in drafts
  const maxedIds: RelicId[] = ['kinetic_ricochet', 'fractured_prism', 'glass_cannon', 'orbital_aegis'];
  for (const id of maxedIds) {
    const max = RELIC_MAP[id].maxStacks;
    for (let s = 0; s < max; s++) grantRelic(world, world.player, id);
  }

  for (let trial = 0; trial < 12; trial++) {
    const offers = world.rollRelicDraft(`trial-${trial}`);
    assert.equal(offers.length, 3, 'Draft must always offer 3 options');
    const uniqueIds = new Set(offers.map((o) => o.id));
    assert.equal(uniqueIds.size, 3, 'All 3 draft offers must be unique');
    for (const offer of offers) {
      assert.equal(maxedIds.includes(offer.id as RelicId), false, `Max-stacked relic ${offer.id} must be excluded`);
    }
  }

  // Skip for gold awards balanced gold (18-32 AU across stages) and closes choices
  world.rollRelicDraft('skip-check');
  const goldBefore = world.gold;
  const rewarded = world.skipUpgradeForGold();
  assert.ok(rewarded >= 18, 'Skipping draft must award balanced skip gold (>= 18 AU)');
  assert.equal(world.gold, goldBefore + rewarded);
  assert.equal(world.upgradeChoices.length, 0);

  // Room 1 clear (all waves) unlocks exit gate cleanly WITHOUT triggering a free automatic relic draft (long-run pacing)
  const wRoom1 = createTestWorld('ROOM1HOOK');
  wRoom1.enemies = [];
  for (let step = 0; step < 4 && !wRoom1.room.exitGate.unlocked; step++) {
    updateProgressionSystem(wRoom1, 0.95);
    wRoom1.enemies = [];
  }
  updateProgressionSystem(wRoom1, 1 / 60);
  assert.equal(wRoom1.room.exitGate.unlocked, true);
  assert.equal(wRoom1.pendingRelicDraft, false, 'Room 1 clear must NOT trigger a free automatic relic draft');
});

test('Anti-loop stress test: all offensive relics across 40 hits/kills respect proc caps, no NaN, pool bounded', () => {
  const world = createTestWorld('STRESS40');
  const offensiveRelics: RelicId[] = [
    'kinetic_ricochet',
    'fractured_prism',
    'voltaic_coil',
    'volatile_corpse',
    'necrotic_spores',
    'brittle_frost',
    'overload_battery',
    'piercing_core',
    'crimson_fang',
    'glass_cannon',
    'room_echo',
    'orbital_aegis',
  ];
  for (const id of offensiveRelics) {
    grantRelic(world, world.player, id);
  }

  const input = new InputManager();
  input.setVirtualAim(1, 0, true);

  let maxObservedProcs = 0;

  // Simulate 40 rapid hit/kill waves under maximum synergy load
  for (let wave = 0; wave < 40; wave++) {
    beginRelicTick(world);
    world.player.mana = world.player.maxMana;
    setWeaponCooldown(world.player, 'flick', 0);

    // Spawn clustered enemies in front of the player
    const baseX = Math.min(world.room.width - 120, world.player.x + 80 + (wave % 4) * 24);
    const baseY = world.player.y + ((wave % 3) - 1) * 28;
    const eA = spawnDummy(world, baseX, baseY, 22);
    const eB = spawnDummy(world, baseX + 26, baseY + 12, 22);

    updateWeaponSystem(world, input, 1 / 60);
    updateRelicSystem(world, 1 / 60);
    updateCollisionSystem(world, 1 / 60);

    // Direct hits & kills to force simultaneous on-hit + on-kill relic cascades
    world.damageEnemy(eA, 45, 50, 0, true);
    world.damageEnemy(eB, 45, 50, 0, true);

    const procsThisTick = world.runtime.procContext.procsThisTick;
    maxObservedProcs = Math.max(maxObservedProcs, procsThisTick);
    assert.ok(
      procsThisTick <= MAX_RELIC_PROCS_PER_TICK,
      `Tick proc cap exceeded: ${procsThisTick} > ${MAX_RELIC_PROCS_PER_TICK}`,
    );
    assert.ok(
      countActiveProjectiles(world) <= ENGINE_CONFIG.projectilePoolCapacity,
      'Projectile pool must never overflow capacity',
    );
    assert.ok(world.chainArcs.length <= MAX_CHAIN_ARCS, 'chainArcs pool must stay capped');
    assert.ok(world.statusZones.length <= MAX_STATUS_ZONES, 'statusZones pool must stay capped');

    world.projectiles.forEachActive((proj) => {
      assert.ok(proj.relicGen <= 1, `Split loop detected: projectile relicGen=${proj.relicGen}`);
      assert.ok(Number.isFinite(proj.x) && Number.isFinite(proj.y), 'Projectile coords must stay finite');
      assert.ok(Number.isFinite(proj.vx) && Number.isFinite(proj.vy), 'Projectile velocity must stay finite');
      assert.ok(Number.isFinite(proj.damage), 'Projectile damage must stay finite');
    });

    world.updateVisualPools(1 / 60);
  }

  assert.ok(maxObservedProcs > 0, 'Stress test must actually exercise relic procs');
  assert.ok(Number.isFinite(world.score) && Number.isFinite(world.player.hp) && Number.isFinite(world.player.mana));
  for (const e of world.enemies) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp));
  }
});
