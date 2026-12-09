import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GameEvents } from './types';
import { World } from './World';
import { CORE_RELICS, isRelicId, RELIC_MAP, type RelicId } from '../data/relics';
import { createEnemy } from '../entities/Enemy';
import { EventBus } from '../engine/EventBus';
import { SeededRng } from '../engine/SeededRng';
import {
  beginRelicTick,
  getEffectiveFireCooldown,
  getOrbitalOrbCount,
  getOrbitalOrbPosition,
  getRelicCritChance,
  getRelicDamageMultiplier,
  getRelicDamageTakenBonus,
  grantRelic,
  MAX_ORBITAL_ORBS,
  updateRelicSystem,
} from '../systems/RelicSystem';
import {
  dispatchDecorateProjectileRelics,
  dispatchEnemyHitRelics,
  dispatchEnemyKilledRelics,
  dispatchPlayerDamageAbsorbRelics,
  dispatchPlayerDashRelics,
  dispatchPrepareShotRelics,
  dispatchProjectileHitEnemyRelics,
  getRegisteredRelicIds,
  getRelicHooks,
  ORDERED_RELIC_HOOKS,
  queryRelicStatModifiers,
  RELIC_HOOK_REGISTRY,
} from '../systems/relics/relicHookRegistry';

function createTestWorld(seed = 'REG01'): World {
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

function spawnDummy(world: World, x: number, y: number, hp = 150) {
  const enemy = createEnemy(
    world.allocId(),
    'feinter',
    { x, y },
    1,
    new SeededRng(`reg-dummy:${x}:${y}:${world.enemies.length}`),
  );
  enemy.hp = hp;
  enemy.maxHp = hp;
  enemy.shield = 0;
  enemy.maxShield = 0;
  world.enemies.push(enemy);
  return enemy;
}

test('RelicHookRegistry integrity: every registered RelicId exists in catalog with zero orphans or duplicates', () => {
  const registeredIds = getRegisteredRelicIds();
  const seen = new Set<string>();

  assert.equal(registeredIds.length, CORE_RELICS.length, 'Registry must cover every core relic 1-to-1');
  assert.equal(ORDERED_RELIC_HOOKS.length, registeredIds.length);

  for (const id of registeredIds) {
    assert.equal(isRelicId(id), true, `Registered relic id "${id}" must exist in RELIC_CATALOG`);
    assert.ok(RELIC_MAP[id], `RELIC_MAP must contain "${id}"`);
    assert.equal(seen.has(id), false, `Duplicate registered relic id: "${id}"`);
    seen.add(id);

    const entry = getRelicHooks(id);
    assert.ok(entry, `getRelicHooks("${id}") must return an entry`);
    assert.equal(entry.id, id, `Entry id must match registry key "${id}"`);
  }

  for (const coreDef of CORE_RELICS) {
    assert.equal(seen.has(coreDef.id), true, `Core relic "${coreDef.id}" must be registered in RELIC_HOOK_REGISTRY`);
  }

  assert.equal(getRelicHooks('non_existent_orphan_id' as RelicId), undefined);
});

test('Relics 1.0 parity via RelicHookRegistry: glass_cannon, orbital_aegis, overload_battery, fractured_prism, voltaic_coil, crimson_fang', () => {
  // 1. glass_cannon: +45% damage, +20% crit, +1 damage taken
  const wGlass = createTestWorld('REG_GLASS');
  grantRelic(wGlass, wGlass.player, 'glass_cannon');
  const glassStats = queryRelicStatModifiers(wGlass.player);
  assert.equal(glassStats.damageBonus, RELIC_MAP.glass_cannon.params.damageBonus);
  assert.equal(glassStats.critChanceBonus, RELIC_MAP.glass_cannon.params.critChanceBonus);
  assert.equal(glassStats.extraDamageTaken, RELIC_MAP.glass_cannon.params.extraDamageTaken);
  assert.equal(getRelicDamageMultiplier(wGlass.player), 1.45);
  assert.ok(getRelicCritChance(wGlass.player) >= 0.2);
  assert.equal(getRelicDamageTakenBonus(wGlass.player), 1);

  // 2. orbital_aegis: tick advances angle, intercepts enemy bullet, damages enemy, caps at 5 orbs
  const wOrb = createTestWorld('REG_ORB');
  grantRelic(wOrb, wOrb.player, 'orbital_aegis');
  assert.equal(getOrbitalOrbCount(wOrb.player), 2);
  for (let i = 0; i < 6; i++) grantRelic(wOrb, wOrb.player, 'orbital_aegis');
  assert.equal(getOrbitalOrbCount(wOrb.player), MAX_ORBITAL_ORBS);
  const orbPos = getOrbitalOrbPosition(wOrb.player, 0, MAX_ORBITAL_ORBS);
  const enemyProj = wOrb.spawnProjectile({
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
  const orbTarget = spawnDummy(wOrb, orbPos.x + 3, orbPos.y, 120);
  const prevAngle = wOrb.player.relicOrbAngle;
  updateRelicSystem(wOrb, 0.01);
  assert.ok(wOrb.player.relicOrbAngle > prevAngle, 'orbital_aegis tick must advance orb angle');
  assert.equal(enemyProj.active, false, 'orbital_aegis must destroy intersecting enemy projectile');
  assert.ok(orbTarget.hp < 120, 'orbital_aegis must deal contact damage');

  // 3. overload_battery: 5th shot overcharged (0 mana, explosiveOnHit) & detonates on impact
  const wBatt = createTestWorld('REG_BATT');
  grantRelic(wBatt, wBatt.player, 'overload_battery');
  wBatt.player.mana = wBatt.player.maxMana;
  for (let s = 1; s <= 4; s++) {
    const plan = dispatchPrepareShotRelics(wBatt, wBatt.player, 12);
    assert.equal(plan.overcharged, false, `Shot ${s} at full mana must not overcharge`);
    assert.equal(plan.manaCost, 12);
  }
  const fifth = dispatchPrepareShotRelics(wBatt, wBatt.player, 12);
  assert.equal(fifth.overcharged, true, '5th shot must overcharge via overload_battery');
  assert.equal(fifth.manaCost, 0);
  assert.ok(fifth.damageMult > 1.3 && fifth.radiusMult > 1.3);

  const blastTarget = spawnDummy(wBatt, 640, 360, 150);
  const blastNeighbor = spawnDummy(wBatt, 675, 360, 150);
  const overchargedProj = wBatt.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: 620,
    y: 360,
    vx: 700,
    vy: 0,
    radius: 7,
    damage: 45,
    maxLife: 1,
    pierceLeft: 0,
    color: '#fbbf24',
  });
  dispatchDecorateProjectileRelics(wBatt.player, overchargedProj, fifth.overcharged);
  assert.equal(overchargedProj.explosiveOnHit, true);
  assert.equal(overchargedProj.relicTint, '#fbbf24');
  beginRelicTick(wBatt);
  dispatchProjectileHitEnemyRelics(wBatt, wBatt.player, overchargedProj, blastTarget);
  assert.equal(overchargedProj.explosiveOnHit, false, 'Explosive flag must be consumed on detonation');
  assert.ok(blastNeighbor.hp < 150, 'Overcharged blast must splash nearby enemies');

  // 4. fractured_prism: spawns 2 relicGen=1 shards on hit and respects tint precedence
  const wPrism = createTestWorld('REG_PRISM');
  grantRelic(wPrism, wPrism.player, 'fractured_prism');
  const prismTarget = spawnDummy(wPrism, 650, 360, 200);
  const mainShot = wPrism.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: 620,
    y: 360,
    vx: 800,
    vy: 0,
    radius: 5,
    damage: 40,
    maxLife: 1,
    pierceLeft: 0,
    color: '#38bdf8',
  });
  dispatchDecorateProjectileRelics(wPrism.player, mainShot, false);
  assert.equal(mainShot.relicTint, '#fde047');
  beginRelicTick(wPrism);
  dispatchProjectileHitEnemyRelics(wPrism, wPrism.player, mainShot, prismTarget);
  const splitChildren: Array<{ relicGen: number }> = [];
  wPrism.projectiles.forEachActive((p) => {
    if (p.isSplitChild) splitChildren.push(p);
  });
  assert.equal(splitChildren.length, 2);
  assert.ok(splitChildren.every((c) => c.relicGen === 1));

  // Verify tint priority parity: brittle_frost > piercing_core > fractured_prism
  grantRelic(wPrism, wPrism.player, 'piercing_core');
  dispatchDecorateProjectileRelics(wPrism.player, mainShot, false);
  assert.equal(mainShot.relicTint, '#c084fc');
  grantRelic(wPrism, wPrism.player, 'brittle_frost');
  dispatchDecorateProjectileRelics(wPrism.player, mainShot, false);
  assert.equal(mainShot.relicTint, '#7dd3fc');

  // 5. voltaic_coil: arcs on crit hit & on kill, silent on non-crit
  const wVolt = createTestWorld('REG_VOLT');
  grantRelic(wVolt, wVolt.player, 'voltaic_coil');
  const v1 = spawnDummy(wVolt, 600, 360, 120);
  const v2 = spawnDummy(wVolt, 660, 360, 120);
  const v3 = spawnDummy(wVolt, 720, 360, 120);
  beginRelicTick(wVolt);
  dispatchEnemyHitRelics(wVolt, wVolt.player, v1, 30, false);
  assert.equal(wVolt.chainArcs.length, 0, 'Non-crit hit must not fire voltaic_coil arcs');
  dispatchEnemyHitRelics(wVolt, wVolt.player, v1, 40, true);
  assert.equal(wVolt.chainArcs.length, 2, 'Crit hit must fire 2 voltaic_coil arcs');
  assert.ok(v2.hp < 120 && v3.hp < 120);

  // 6. crimson_fang: every 8 kills heals injured player OR releases blood shockwave + temp crit at full HP
  const wFang = createTestWorld('REG_FANG');
  grantRelic(wFang, wFang.player, 'crimson_fang');
  wFang.player.hp = wFang.player.maxHp;
  const nearEnemy = spawnDummy(wFang, wFang.player.x + 70, wFang.player.y, 150);
  const critBefore = getRelicCritChance(wFang.player);
  for (let k = 0; k < 8; k++) {
    beginRelicTick(wFang);
    const victim = spawnDummy(wFang, 800, 360, 1);
    victim.dying = true;
    dispatchEnemyKilledRelics(wFang, wFang.player, victim, 30);
  }
  assert.ok(wFang.player.relicTempCritTimer > 0, '8th kill at full HP must grant temp crit timer');
  assert.ok(getRelicCritChance(wFang.player) > critBefore, 'Temp crit timer must boost crit chance');
  assert.ok(nearEnemy.hp < 150, 'Full-HP crimson_fang shockwave must damage nearby enemy');

  // Injured healing path on next 8 kills
  wFang.player.hp = Math.max(1, wFang.player.maxHp - 2);
  const injuredHp = wFang.player.hp;
  for (let k = 0; k < 8; k++) {
    beginRelicTick(wFang);
    const victim = spawnDummy(wFang, 800, 360, 1);
    victim.dying = true;
    dispatchEnemyKilledRelics(wFang, wFang.player, victim, 30);
  }
  assert.equal(wFang.player.hp, injuredHp + 1, '8th kill while injured must heal +1 HP');
});

test('Relics 2.0 unified dispatch through RelicHookRegistry: anchors, on-hit burn/chain, kill blast, and dash shock', () => {
  // 1. Anchor mana_shield (anchor_ether_aegis): acquisition raises maxMana & absorbs incoming hit
  const wShield = createTestWorld('REG2_SHIELD');
  const baseMaxMana = wShield.player.maxMana;
  grantRelic(wShield, wShield.player, 'anchor_ether_aegis');
  assert.equal(wShield.player.maxMana, baseMaxMana + 45, 'Relics 2.0 onAcquire must apply maxManaDelta');
  wShield.player.mana = 100;
  const hpBefore = wShield.player.hp;
  const absorbed = dispatchPlayerDamageAbsorbRelics(wShield, wShield.player);
  assert.equal(absorbed, true, 'mana_shield must absorb incoming damage via registry');
  assert.equal(wShield.player.mana, 45);
  assert.equal(wShield.player.hp, hpBefore);

  // 2. Anchor no_dash_double_shot (anchor_immobile_twin) + expanded fireRate (brass_casings)
  const wTwin = createTestWorld('REG2_TWIN');
  const baseCd = getEffectiveFireCooldown(wTwin.player, 0.5);
  grantRelic(wTwin, wTwin.player, 'anchor_immobile_twin');
  grantRelic(wTwin, wTwin.player, 'brass_casings');
  const plan = dispatchPrepareShotRelics(wTwin, wTwin.player, 10);
  assert.equal(plan.extraParallel, true, 'no_dash_double_shot must set extraParallel via registry');
  assert.ok(getEffectiveFireCooldown(wTwin.player, 0.5) < baseCd, 'Relics 2.0 fireRatePct must lower fire cooldown');

  // 3. Relics 2.0 on-hit burn (cinder_oil) + on-hit chain (crucible_ring) + on-kill blast (blast_primer) + dash shock (furnace_vent)
  const wExp = createTestWorld('REG2_EXP');
  grantRelic(wExp, wExp.player, 'cinder_oil');
  grantRelic(wExp, wExp.player, 'crucible_ring');
  grantRelic(wExp, wExp.player, 'blast_primer');
  grantRelic(wExp, wExp.player, 'furnace_vent');

  const e1 = spawnDummy(wExp, wExp.player.x + 60, wExp.player.y, 160);
  const e2 = spawnDummy(wExp, wExp.player.x + 110, wExp.player.y, 160);
  const proj = wExp.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: wExp.player.x,
    y: wExp.player.y,
    vx: 600,
    vy: 0,
    radius: 5,
    damage: 20,
    maxLife: 1,
    pierceLeft: 0,
    color: '#fff',
  });
  dispatchDecorateProjectileRelics(wExp.player, proj, false);
  assert.equal(proj.relicTint, '#fb923c', 'Relics 2.0 bulletTint must apply when no core tint overrides');

  beginRelicTick(wExp);
  dispatchEnemyHitRelics(wExp, wExp.player, e1, 25, true);
  assert.ok(e1.hp < 160, 'cinder_oil onHitBurnDps must damage target via unified dispatchEnemyHitRelics');
  assert.ok(wExp.chainArcs.length >= 1 && e2.hp < 160, 'crucible_ring onHitChainTargets must fire arc without voltaic_coil');

  const e2HpBeforeKill = e2.hp;
  e1.dying = true;
  beginRelicTick(wExp);
  dispatchEnemyKilledRelics(wExp, wExp.player, e1, 25);
  assert.ok(e2.hp < e2HpBeforeKill, 'blast_primer onKillExplodeDmg must splash nearby enemies via registry');

  const e2HpBeforeDash = e2.hp;
  beginRelicTick(wExp);
  dispatchPlayerDashRelics(wExp, wExp.player, 1, 0);
  assert.ok(e2.hp < e2HpBeforeDash, 'furnace_vent onDashShockDmg must damage nearby enemies via registry');
});

test('RelicHookRegistry determinism & zero new global mutable state', () => {
  // 1. Registry containers and hook entries are deeply frozen
  assert.equal(Object.isFrozen(RELIC_HOOK_REGISTRY), true);
  assert.equal(Object.isFrozen(ORDERED_RELIC_HOOKS), true);
  for (const entry of ORDERED_RELIC_HOOKS) {
    assert.equal(Object.isFrozen(entry), true, `RelicHooks entry "${entry.id}" must be frozen`);
    if (entry.projectileTint) {
      assert.equal(Object.isFrozen(entry.projectileTint), true);
    }
  }

  // 2. Source contract: zero module-level `let` declarations in src/systems/relics/*.ts
  const relicsDir = join(process.cwd(), 'src', 'systems', 'relics');
  const tsFiles = readdirSync(relicsDir).filter((f) => f.endsWith('.ts'));
  assert.ok(tsFiles.length >= 4, 'Expected modular files under src/systems/relics/');
  for (const file of tsFiles) {
    const content = readFileSync(join(relicsDir, file), 'utf8');
    const topLevelLet = content.match(/^let\s+/m);
    assert.equal(topLevelLet, null, `Top-level mutable "let" forbidden in src/systems/relics/${file}`);
  }

  // 3. Two independent worlds with identical seed produce bit-identical outcomes (no cross-world state bleed)
  const runScenario = (seed: string) => {
    const w = createTestWorld(seed);
    const load: RelicId[] = [
      'glass_cannon',
      'orbital_aegis',
      'overload_battery',
      'fractured_prism',
      'voltaic_coil',
      'crimson_fang',
      'cinder_oil',
    ];
    for (const id of load) grantRelic(w, w.player, id);
    const targets = [
      spawnDummy(w, w.player.x + 48, w.player.y, 180),
      spawnDummy(w, w.player.x + 115, w.player.y + 10, 180),
      spawnDummy(w, w.player.x + 170, w.player.y - 12, 180),
    ];

    for (let step = 0; step < 5; step++) {
      beginRelicTick(w);
      const plan = dispatchPrepareShotRelics(w, w.player, 10);
      const shot = w.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: w.player.x + 20,
        y: w.player.y,
        vx: 720,
        vy: 0,
        radius: 5 * plan.radiusMult,
        damage: Math.round(30 * plan.damageMult),
        maxLife: 1,
        pierceLeft: 0,
        color: '#38bdf8',
      });
      dispatchDecorateProjectileRelics(w.player, shot, plan.overcharged);
      dispatchProjectileHitEnemyRelics(w, w.player, shot, targets[0]);
      dispatchEnemyHitRelics(w, w.player, targets[0], shot.damage, step % 2 === 0);
      updateRelicSystem(w, 1 / 60);
    }

    const activeProjectiles: Array<{ x: number; y: number; vx: number; vy: number; damage: number }> = [];
    w.projectiles.forEachActive((p) => {
      activeProjectiles.push({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, damage: p.damage });
    });

    return {
      orbAngle: w.player.relicOrbAngle,
      relicShots: w.player.relicShots,
      targetHps: targets.map((t) => t.hp),
      chainArcCount: w.chainArcs.length,
      activeProjectiles,
    };
  };

  const runA = runScenario('DETERMINISM_RELIC_REG_42');
  const runB = runScenario('DETERMINISM_RELIC_REG_42');
  assert.deepEqual(runA, runB, 'Identical seeds must produce bit-identical relic registry outputs');
});
