import { PROP_GLOW_HEX } from '../data/visualPalette';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameEvents, ProjectileEntity, TurretPodEntity } from '../core/types';
import { World } from '../core/World';
import { createEnemy } from '../entities/Enemy';
import { createEmptyProjectile, getProjectileRecyclePriority, initProjectile } from '../entities/Projectile';
import { Camera } from '../engine/Camera';
import { EventBus } from '../engine/EventBus';
import type { InputSnapshot, PointerState } from '../engine/InputManager';
import { ObjectPool } from '../engine/ObjectPool';
import { SeededRng } from '../engine/SeededRng';
import { CanvasRenderer } from '../renderer/CanvasRenderer';
import { RENDER_LAYER_ORDER, SYNERGY_VFX_POLICY } from '../renderer/rendererContract';
import { updateCollisionSystem } from './CollisionSystem';
import { grantRelic } from './RelicSystem';
import {
  advancePeakMomentCharge,
  onSynergyDash,
  onSynergyEnemyKilled,
  onSynergyShotFired,
  tickSynergyCombatRuntime,
} from './synergyCombatHooks';
import {
  collectDeployableNetworkLinks,
  isHeavyTelegraphedEnemyProjectile,
  sweepGuardDomeProjectiles,
} from './synergyDeployableNetwork';
import { evaluatePlayerSynergies, markPlayerSynergiesDirty } from './synergyEvaluator';
import { updateExoticSummons } from './weapons/weaponExoticMechanics';
import { handlePrimaryWeaponFire } from './weapons/weaponFiring';

function makeInputSnap(aimX: number, aimY: number): InputSnapshot {
  return {
    moveX: 0,
    moveY: 0,
    primaryHeld: true,
    primaryJustPressed: true,
    secondaryHeld: false,
    dashBuffered: false,
    meleeBuffered: false,
    abilityBuffered: false,
    virtualAimActive: false,
    virtualAimAngle: 0,
    pointer: {
      screenX: aimX,
      screenY: aimY,
      worldX: aimX,
      worldY: aimY,
      inside: true,
      primaryHeld: true,
      secondaryHeld: false,
    },
  };
}

function makeTurret(world: World, x: number, y: number, ownerSlot = 0): TurretPodEntity {
  return {
    id: world.allocId(),
    ownerSlot,
    weaponId: 'turret_pod',
    x,
    y,
    aimAngle: 0,
    life: 11,
    maxLife: 11,
    fireCooldown: 0.34,
    fireInterval: 0.34,
    damage: 26,
    color: '#10b981',
  };
}

test('Rule 1 — zone_deployable Tier 2 (Red de Despliegue): <= 160px tether, +1 pierce, and refreshable non-stacking +25% turret overdrive for 1.5s', () => {
  const world = new World(new EventBus<GameEvents>(8), 'ZONE-T2');
  world.resetRun('ZONE-T2', false, 1);
  world.enemies = [createEnemy(world.allocId(), 'feinter', { x: world.player.x + 240, y: world.player.y }, 1, new SeededRng('Z-E'))];

  // Give player zone_deployable Tier 2 via turret_pod + orbital_aegis
  world.player.unlockedWeapons = ['flick', 'turret_pod'];
  world.player.activeWeapon = 'flick';
  world.player.mana = world.player.maxMana;
  grantRelic(world, world.player, 'orbital_aegis');
  markPlayerSynergiesDirty(world, 0);
  const rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.ok(rt.tiers.zone_deployable >= 2, `Expected zone_deployable >= 2, got ${rt.tiers.zone_deployable}`);

  // Case A: Turret OUTSIDE 160 px (180 px) -> NO link, NO overdrive, NO +1 pierce
  const farTurret = makeTurret(world, world.player.x + 180, world.player.y, 0);
  world.turrets.push(farTurret);
  assert.equal(collectDeployableNetworkLinks(world).length, 0);

  world.player.aimAngle = 0;
  handlePrimaryWeaponFire(world, makeInputSnap(world.player.x + 200, world.player.y));
  onSynergyShotFired(world, world.player);
  assert.equal(farTurret.overdriveTimer ?? 0, 0);
  let farShotPierce = -1;
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'player') farShotPierce = p.pierceLeft;
  });
  assert.equal(farShotPierce, world.player.stats.pierceCount);

  // Case B: Move turret WITHIN <= 160 px (120 px) -> link active, +1 pierce granted once, +25% overdrive for 1.5s
  world.projectiles.clear();
  world.player.weaponCooldowns.flick = 0;
  farTurret.x = world.player.x + 120;
  const links = collectDeployableNetworkLinks(world);
  assert.equal(links.length, 1);
  assert.equal(links[0].nodeKind, 'turret');
  assert.ok(links[0].distancePx <= 160);

  handlePrimaryWeaponFire(world, makeInputSnap(world.player.x + 200, world.player.y));
  onSynergyShotFired(world, world.player);
  assert.equal(farTurret.overdriveTimer, 1.5);

  let linkedShot: ProjectileEntity | null = null;
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'player') linkedShot = p;
  });
  assert.ok(linkedShot !== null);
  assert.equal((linkedShot as ProjectileEntity).pierceLeft, world.player.stats.pierceCount + 1);
  assert.equal((linkedShot as ProjectileEntity).zoneNetworkPierced, true);

  // Stepping CollisionSystem must NOT double-grant +1 pierce to the same projectile
  updateCollisionSystem(world, 0.016);
  assert.equal((linkedShot as ProjectileEntity).pierceLeft, world.player.stats.pierceCount + 1);

  // Shooting again refreshes overdrive back to 1.5s without stacking above +25%
  updateExoticSummons(world, 0.5);
  assert.ok(Math.abs((farTurret.overdriveTimer ?? 0) - 1.0) < 0.02);
  onSynergyShotFired(world, world.player);
  assert.equal(farTurret.overdriveTimer, 1.5);

  // Verify exact +25% fire rate speedup vs baseline turret
  const baseTurret = makeTurret(world, world.player.x + 300, world.player.y, 0);
  const boostTurret = makeTurret(world, world.player.x + 100, world.player.y, 0);
  baseTurret.fireCooldown = 1.0;
  boostTurret.fireCooldown = 1.0;
  boostTurret.overdriveTimer = 1.5;
  world.turrets = [baseTurret, boostTurret];
  updateExoticSummons(world, 0.4);
  assert.ok(Math.abs(baseTurret.fireCooldown - 0.6) < 1e-4, 'Baseline turret cools at 1.0x');
  assert.ok(Math.abs(boostTurret.fireCooldown - 0.5) < 1e-4, 'Overdriven turret cools at 1.25x (+25% fire rate)');

  // After 1.5s without player shots, overdrive expires cleanly
  updateExoticSummons(world, 1.2);
  assert.equal(boostTurret.overdriveTimer, 0);
});

test('Rule 2A — Eclipse Cinético (dash_assassin Tier 6): caps kill-triggered Dash resets at 3 per sliding 4.0s window', () => {
  const world = new World(new EventBus<GameEvents>(8), 'ECLIPSE-CAP');
  world.resetRun('ECLIPSE-CAP', false, 1);
  world.player.classId = 'abyss_stalker';
  world.player.unlockedWeapons = ['gauss_repeater', 'plague_claws'];
  grantRelic(world, world.player, 'spectral_step');
  grantRelic(world, world.player, 'spectral_step');
  grantRelic(world, world.player, 'shadow_step_blade');
  grantRelic(world, world.player, 'shadow_step_blade');
  markPlayerSynergiesDirty(world, 0);
  const rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.tiers.dash_assassin, 5);

  assert.equal(advancePeakMomentCharge(world, world.player, 'dash_assassin', 3), true);
  assert.equal(rt.activePeak?.fantasyId, 'dash_assassin');

  const dummy = createEnemy(world.allocId(), 'feinter', { x: 400, y: 300 }, 1, new SeededRng('ECL-E'));

  // Kills 1, 2, 3 within 4.0s window each reset Dash cooldown to 0
  for (let k = 1; k <= 3; k++) {
    world.player.dashCooldownTimer = 1.2;
    onSynergyEnemyKilled(world, world.player, dummy, 50);
    assert.equal(world.player.dashCooldownTimer, 0, `Kill #${k} should reset Dash`);
    tickSynergyCombatRuntime(world, world.player, 0.2);
  }
  assert.equal(rt.eclipseDashResetTimers.length, 3);

  // Kill 4 inside the same 4.0s window MUST NOT reset Dash (falls back to normal cooldown)
  world.player.dashCooldownTimer = 1.2;
  onSynergyEnemyKilled(world, world.player, dummy, 50);
  assert.equal(world.player.dashCooldownTimer, 1.2, 'Kill #4 inside 4.0s window must keep normal Dash CD');

  // Extend activePeak slightly to verify sliding window expiry clears the oldest slot after 4.0s total
  rt.activePeak!.remainingSec = 4.0;
  tickSynergyCombatRuntime(world, world.player, 3.45); // First reset timer (started at t=0, already ticked 0.6s -> 4.05s elapsed) clears!
  assert.ok(rt.eclipseDashResetTimers.length < 3);

  world.player.dashCooldownTimer = 1.2;
  onSynergyEnemyKilled(world, world.player, dummy, 50);
  assert.equal(world.player.dashCooldownTimer, 0, 'Once sliding 4.0s window clears a slot, Dash reset works again');
});

test('Rule 2B — Rebote de Fase (phase_shatter Catalyst): splits <= 4 projectiles per Dash, marks children derived (non-re-splittable), and maps to ObjectPool recycle priority 0', () => {
  const world = new World(new EventBus<GameEvents>(8), 'PHASE-SHATTER');
  world.resetRun('PHASE-SHATTER', false, 1);
  world.player.classId = 'abyss_stalker';
  world.player.unlockedWeapons = ['chakram', 'sawblade'];
  grantRelic(world, world.player, 'spectral_step');
  grantRelic(world, world.player, 'kinetic_ricochet');
  markPlayerSynergiesDirty(world, 0);
  const rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.ok(rt.activeCatalysts.includes('phase_shatter'));

  // Spawn 7 primary owned projectiles + 1 enemy projectile
  for (let i = 0; i < 7; i++) {
    world.spawnProjectile({
      owner: 'player',
      kind: 'bolt',
      x: 300 + i * 20,
      y: 300,
      vx: 700,
      vy: 0,
      radius: 5,
      damage: 30,
      maxLife: 2.0,
      pierceLeft: 0,
      color: '#38bdf8',
    });
  }
  world.spawnProjectile({
    owner: 'enemy',
    kind: 'enemy',
    x: 500,
    y: 300,
    vx: -400,
    vy: 0,
    radius: 6,
    damage: 1,
    maxLife: 2.0,
    pierceLeft: 0,
    color: '#f43f5e',
  });

  onSynergyDash(world, world.player, 1, 0);

  let primaryCount = 0;
  let derivedCount = 0;
  world.projectiles.forEachActive((p) => {
    if (p.owner !== 'player') return;
    if (p.derived) {
      derivedCount += 1;
      assert.equal(p.isSplitChild, true);
      assert.equal(getProjectileRecyclePriority(p), 0, 'Every derived split child must have recycle priority 0');
    } else {
      primaryCount += 1;
      assert.equal(getProjectileRecyclePriority(p), 2, 'Primary player shots must keep priority 2');
    }
  });
  assert.equal(primaryCount, 7);
  assert.equal(derivedCount, 8, 'At most 4 primary projectiles split into 2 derived shards each (4 * 2 = 8)');

  // Remove primaries, let ICD decay via tickSynergyCombatRuntime, and Dash again: derived shards MUST NOT split!
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'player' && !p.derived) world.projectiles.release(p);
  });
  tickSynergyCombatRuntime(world, world.player, 1.0);
  const beforeSecondDash = world.projectiles.activeCount();
  onSynergyDash(world, world.player, 1, 0);
  assert.equal(world.projectiles.activeCount(), beforeSecondDash, 'Derived split projectiles must NEVER be re-split');

  // Direct ObjectPool saturation test: priority 0 derived projectile is recycled before primary (2) or heavy enemy (3)
  const pool = new ObjectPool<ProjectileEntity>(3, createEmptyProjectile, {
    overflowPolicy: 'recycle-oldest',
    recyclePriority: getProjectileRecyclePriority,
  });
  const heavyEnemy = initProjectile(pool.acquire()!, {
    id: 1, owner: 'enemy', x: 0, y: 0, vx: 100, vy: 0, radius: 6, damage: 2, damageAmount: 2, isHeavyTelegraph: true, maxLife: 2, pierceLeft: 0, color: '#d92638',
  });
  const primaryPlayer = initProjectile(pool.acquire()!, {
    id: 2, owner: 'player', x: 0, y: 0, vx: 100, vy: 0, radius: 5, damage: 20, maxLife: 2, pierceLeft: 0, color: '#38bdf8',
  });
  const derivedChild = initProjectile(pool.acquire()!, {
    id: 3, owner: 'player', x: 0, y: 0, vx: 100, vy: 0, radius: 4, damage: 12, maxLife: 1, pierceLeft: 0, derived: true, color: '#fde047',
  });
  assert.equal(getProjectileRecyclePriority(derivedChild), 0);
  assert.equal(getProjectileRecyclePriority(primaryPlayer), 2);
  assert.equal(getProjectileRecyclePriority(heavyEnemy), 3);
  const recycled = pool.acquire();
  assert.equal(recycled, derivedChild, 'ObjectPool must recycle priority-0 derived projectile first');
});

test('Rule 3 — Fortaleza Inquebrantable (guard_counter Tier 6): 3.5s duration, 14.0s ICD, max 12 absorbs with 1 shock arc each, and heavy 2-HP attacks bypass dome', () => {
  const world = new World(new EventBus<GameEvents>(8), 'GUARD-DOME');
  world.resetRun('GUARD-DOME', false, 1);
  world.enemies = [createEnemy(world.allocId(), 'bulwark', { x: world.player.x + 180, y: world.player.y }, 1, new SeededRng('GD-E'))];

  // Build Tier 6 guard_counter
  world.player.classId = 'iron_vanguard';
  world.player.unlockedWeapons = ['furnace_hammer', 'rust_cleaver'];
  grantRelic(world, world.player, 'orbital_aegis');
  grantRelic(world, world.player, 'orbital_aegis');
  grantRelic(world, world.player, 'overcharged_parry');
  grantRelic(world, world.player, 'overcharged_parry');
  grantRelic(world, world.player, 'brittle_frost');
  markPlayerSynergiesDirty(world, 0);
  const rt = evaluatePlayerSynergies(world, world.player, { recordCodex: false });
  assert.equal(rt.tiers.guard_counter, 5);

  assert.equal(advancePeakMomentCharge(world, world.player, 'guard_counter', 2), true);
  assert.equal(rt.activePeak?.fantasyId, 'guard_counter');
  assert.equal(rt.activePeak?.durationSec, 3.5);
  assert.equal(rt.activePeak?.remainingSec, 3.5);
  assert.equal(rt.activePeak?.absorbsRemaining, 12);
  assert.equal(rt.guardDomeIcdSec, 14.0);

  // Spawn 15 standard 1-HP enemy bullets + 2 heavy 2-HP telegraphed boss bullets right inside the dome
  for (let i = 0; i < 15; i++) {
    world.spawnProjectile({
      owner: 'enemy',
      kind: 'enemy',
      x: world.player.x + 60,
      y: world.player.y + (i - 7) * 3,
      vx: -300,
      vy: 0,
      radius: 5,
      damage: 1,
      damageAmount: 1,
      isHeavyTelegraph: false,
      maxLife: 2,
      pierceLeft: 0,
      color: '#f43f5e',
    });
  }
  const heavyA = world.spawnProjectile({
    owner: 'enemy',
    kind: 'boss_orb',
    x: world.player.x + 50,
    y: world.player.y,
    vx: -250,
    vy: 0,
    radius: 9,
    damage: 2,
    damageAmount: 2,
    isHeavyTelegraph: true,
    maxLife: 2,
    pierceLeft: 0,
    color: '#d92638',
  });
  const heavyB = world.spawnProjectile({
    owner: 'enemy',
    kind: 'enemy',
    x: world.player.x - 50,
    y: world.player.y,
    vx: 250,
    vy: 0,
    radius: 8,
    damage: 2,
    damageAmount: 2,
    maxLife: 2,
    pierceLeft: 0,
    color: '#d92638',
  });
  assert.equal(isHeavyTelegraphedEnemyProjectile(heavyA), true);
  assert.equal(isHeavyTelegraphedEnemyProjectile(heavyB), true);

  world.chainArcs.length = 0;
  const absorbed = sweepGuardDomeProjectiles(world, world.player);
  assert.equal(absorbed, 12, 'Dome must absorb at most 12 standard projectiles');
  assert.equal(rt.activePeak?.absorbsRemaining, 0);
  assert.equal(world.chainArcs.length, 12, 'Dome must fire exactly 1 shock arc per absorbed projectile');

  // Heavy 2-HP shots MUST still be active (explicitly bypassed dome) + 3 leftover standard shots
  assert.equal(heavyA.active, true, 'Heavy 2-HP boss attack must bypass dome');
  assert.equal(heavyB.active, true, 'Heavy 2-HP telegraphed attack must bypass dome');
  assert.equal(world.projectiles.activeCount(), 5, '3 unabsorbed standard + 2 bypassed heavy shots remain');

  // Even colliding heavyA into player deals 2 HP when not dodged/parried (dome active with absorbs remaining)
  // First release the 3 leftover standard shots so only the 2 heavy shots remain inside the active dome
  world.projectiles.forEachActive((p) => {
    if (p.owner === 'enemy' && !isHeavyTelegraphedEnemyProjectile(p)) world.projectiles.release(p);
  });
  rt.activePeak!.absorbsRemaining = 12;
  world.player.invulnTimer = 0;
  world.player.dashTimer = 0;
  world.player.classShieldCharges = 0;
  world.player.equipmentShieldCharges = 0;
  world.player.parryWindowTimer = 0;
  const hpBefore = world.player.hp;
  heavyA.x = world.player.x;
  heavyA.y = world.player.y;
  heavyA.prevX = world.player.x + 10;
  heavyA.prevY = world.player.y;
  heavyA.vx = 0;
  heavyA.vy = 0;
  updateCollisionSystem(world, 0.016);
  assert.equal(world.player.hp, hpBefore - 2, 'Heavy 2-HP attack must still hit through active dome if not dodged/parried');
  assert.equal(rt.activePeak!.absorbsRemaining, 12, 'Heavy 2-HP attack must NOT consume dome absorb charges');

  // Verify 3.5s expiry and strict 14.0s ICD
  tickSynergyCombatRuntime(world, world.player, 3.6);
  assert.equal(rt.activePeak, null, 'Dome must expire after 3.5s');
  assert.ok(rt.guardDomeIcdSec > 10.0);
  assert.equal(advancePeakMomentCharge(world, world.player, 'guard_counter', 2), false, 'Blocked while 14.0s ICD active');

  // Advance to 13.8s total (still < 14.0s) -> still blocked
  tickSynergyCombatRuntime(world, world.player, 10.2);
  assert.equal(advancePeakMomentCharge(world, world.player, 'guard_counter', 2), false, 'Still blocked at 13.8s < 14.0s');

  // Advance past 14.0s -> ready again!
  tickSynergyCombatRuntime(world, world.player, 0.3);
  assert.equal(rt.guardDomeIcdSec, 0);
  assert.equal(advancePeakMomentCharge(world, world.player, 'guard_counter', 2), true, 'Re-triggers cleanly after 14.0s ICD');
});

test('Rule 4 — sacrificial_chalice edge case: dry mode at 1 HP (0 HP cost, no Nova/fire zone, dry SFX event) vs full ritual at >= 2 HP', () => {
  const world = new World(new EventBus<GameEvents>(8), 'CHALICE-1HP');
  world.resetRun('CHALICE-1HP', false, 1);
  world.enemies = [];
  world.player.unlockedWeapons = ['sacrificial_chalice'];
  world.player.activeWeapon = 'sacrificial_chalice';
  world.player.mana = world.player.maxMana;
  world.player.hp = 1;
  world.player.bloodStrain = 3; // Next shot is the 4th blast!

  let dryEvents = 0;
  let explosions = 0;
  world.bus.on('chaliceDryFire', () => { dryEvents += 1; });
  world.bus.on('explosion', () => { explosions += 1; });

  handlePrimaryWeaponFire(world, makeInputSnap(world.player.x + 200, world.player.y));

  assert.equal(world.player.hp, 1, 'sacrificial_chalice at 1 HP must NEVER self-kill (0 HP consumed)');
  assert.equal(dryEvents, 1, 'Dry mode must emit chaliceDryFire for WebAudio dry-click SFX');
  assert.equal(explosions, 0, 'Dry mode must suppress crimson Nova explosion');
  assert.equal(world.statusZones.length, 0, 'Dry mode must suppress ritual fire zone');
  assert.ok((world.player.chaliceDryCueTimer ?? 0) > 0, 'Dry mode must arm empty-chalice visual cue timer');

  let dryPelletDmg = 0;
  world.projectiles.forEachActive((p) => {
    if (p.kind === 'blood_bolt') dryPelletDmg = p.damage;
  });
  assert.ok(dryPelletDmg > 0);

  // Now recover HP to 2 and fire the 4th blast again -> full ritual blast triggers!
  world.projectiles.clear();
  world.player.weaponCooldowns.sacrificial_chalice = 0;
  world.player.hp = 2;
  world.player.mana = world.player.maxMana;
  world.player.bloodStrain = 3;
  world.player.triggerHeat = 0;
  world.player.manaSpendPauseSec = 0;

  handlePrimaryWeaponFire(world, makeInputSnap(world.player.x + 200, world.player.y));

  assert.equal(world.player.hp, 1, 'At >= 2 HP, 4th blast consumes 1 HP (leaving 1 HP)');
  assert.equal(dryEvents, 1, 'Full ritual blast must NOT emit dry-fire event');
  assert.equal(explosions, 1, 'Full ritual blast must erupt crimson Nova');
  assert.equal(world.statusZones.length, 1, 'Full ritual blast must spawn ritual fire zone');
  assert.equal(world.statusZones[0].kind, 'fire');

  let ritualPelletDmg = 0;
  world.projectiles.forEachActive((p) => {
    if (p.kind === 'blood_bolt') ritualPelletDmg = p.damage;
  });
  assert.ok(ritualPelletDmg > dryPelletDmg, 'Full ritual pellets gain 1.25x bonus while dry-mode pellets stay normal');
});

test('Rule 5 & Deliverable (d) — <= 2 HP Canvas2D draw layering, <= 0.45 continuous area opacity cap, and IGameRenderer structured events/links', () => {
  // 1. Contract invariants
  assert.equal(SYNERGY_VFX_POLICY.maxContinuousAreaOpacity, 0.45);
  assert.ok(RENDER_LAYER_ORDER.synergyZonesAndAreaVfx < RENDER_LAYER_ORDER.enemyGroundTelegraphs);
  assert.ok(RENDER_LAYER_ORDER.synergyTethersAndShockwaves < RENDER_LAYER_ORDER.enemyGroundTelegraphs);
  assert.ok(RENDER_LAYER_ORDER.synergyPeakWorldVfx < RENDER_LAYER_ORDER.enemyGroundTelegraphs);
  assert.ok(RENDER_LAYER_ORDER.playerProjectiles < RENDER_LAYER_ORDER.enemyProjectiles);
  assert.ok(RENDER_LAYER_ORDER.synergyEdgeFlare < RENDER_LAYER_ORDER.dangerAlertsAndVignette);

  // 2. Recording mock 2D context to verify live CanvasRenderer draw order & <= 0.45 opacity cap
  const ops: Array<{ op: string; alpha: number; stroke?: string; fill?: string }> = [];
  let currentAlpha = 1;
  let currentStroke = '';
  let currentFill = '';
  const stateStack: Array<{ alpha: number; stroke: string; fill: string }> = [];

  const mockCtx = {
    get globalAlpha() { return currentAlpha; },
    set globalAlpha(v: number) { currentAlpha = v; },
    get strokeStyle() { return currentStroke; },
    set strokeStyle(v: unknown) { currentStroke = typeof v === 'string' ? v : 'grad'; },
    get fillStyle() { return currentFill; },
    set fillStyle(v: unknown) { currentFill = typeof v === 'string' ? v : 'grad'; },
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalCompositeOperation: 'source-over',
    save() { stateStack.push({ alpha: currentAlpha, stroke: currentStroke, fill: currentFill }); },
    restore() {
      const prev = stateStack.pop();
      currentAlpha = prev?.alpha ?? 1;
      currentStroke = prev?.stroke ?? '';
      currentFill = prev?.fill ?? '';
    },
    setTransform() {},
    translate() {},
    scale() {},
    rotate() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    arcTo() {},
    roundRect() {},
    bezierCurveTo() {},
    quadraticCurveTo() {},
    rect() {},
    clip() {},
    setLineDash() {},
    createPattern() { return null; },
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
    fill() { ops.push({ op: 'fill', alpha: currentAlpha, fill: currentFill }); },
    stroke() { ops.push({ op: 'stroke', alpha: currentAlpha, stroke: currentStroke }); },
    fillRect() { ops.push({ op: 'fillRect', alpha: currentAlpha, fill: currentFill }); },
    strokeRect() { ops.push({ op: 'strokeRect', alpha: currentAlpha, stroke: currentStroke }); },
    drawImage() {},
    fillText() {},
    strokeText() {},
    measureText: (text: string) => ({ width: text.length * 8 }),
  } as unknown as CanvasRenderingContext2D;

  const fakeCanvas = {
    width: 1280,
    height: 720,
    style: { width: '', height: '' },
    parentElement: { clientWidth: 1280, clientHeight: 720 },
    getContext: (id: string) => (id === '2d' ? mockCtx : null),
  } as unknown as HTMLCanvasElement;

  const world = new World(new EventBus<GameEvents>(8), 'LAYER-TEST');
  world.resetRun('LAYER-TEST', false, 1);
  world.enemies = [];
  world.player.hp = 2; // <= 2 HP danger state
  world.player.classId = 'iron_vanguard'; // Avoid abyss_stalker scarf (#e11d48) colliding with Ascensión Carmesí aura filter now that ground telegraphs render above Y-sorted actors & darkness mask
  world.player.unlockedWeapons = ['flick', 'turret_pod'];
  grantRelic(world, world.player, 'orbital_aegis');
  markPlayerSynergiesDirty(world, 0);
  evaluatePlayerSynergies(world, world.player, { recordCodex: false });

  // Active Ascensión Carmesí Peak + slag fire zone + linked turret + mortar telegraph + enemy heavy projectile
  world.runtime.synergyBySlot[0].activePeak = {
    fantasyId: 'blood_vampiric',
    remainingSec: 4.0,
    durationSec: 5.0,
    pulseAccum: 0,
  };
  world.turrets.push(makeTurret(world, world.player.x + 90, world.player.y, 0));
  world.statusZones.push({
    id: world.allocId(),
    kind: 'fire',
    x: world.player.x + 40,
    y: world.player.y + 40,
    radius: 90,
    life: 3.0,
    maxLife: 3.6,
    dps: 22,
    ownerSlot: 0,
  });
  world.mortarTelegraphs.push({
    id: world.allocId(),
    x: world.player.x + 120,
    y: world.player.y,
    radius: 56,
    timer: 0.4,
    maxTimer: 1.0,
    damage: 2,
    color: '#d92638',
    isHeavyTelegraph: true,
  });
  world.spawnProjectile({
    owner: 'enemy',
    kind: 'boss_orb',
    x: world.player.x + 140,
    y: world.player.y,
    vx: -200,
    vy: 0,
    radius: 8,
    damage: 2,
    damageAmount: 2,
    isHeavyTelegraph: true,
    maxLife: 2,
    pierceLeft: 0,
    color: '#d92638',
  });

  const renderer = new CanvasRenderer(fakeCanvas);
  const camera = new Camera();
  camera.x = world.player.x;
  camera.y = world.player.y;
  const pointer: PointerState = {
    screenX: 640, screenY: 360, worldX: world.player.x, worldY: world.player.y,
    inside: true, primaryHeld: false, secondaryHeld: false,
  };

  // Verify structured Fantasy / Catalyst / Peak visual events on IGameRenderer
  renderer.notifyFantasyTier({
    slot: 0, fantasyId: 'zone_deployable', tier: 2, name: 'Ingeniero de Campo', color: '#10b981', x: 100, y: 100,
  });
  renderer.notifyCatalyst({
    slot: 0, catalystId: 'slag_artillery', name: 'Mortero de Escoria Viva', color: '#ea580c', x: 100, y: 100,
  });
  renderer.notifyPeakMoment({
    slot: 0, fantasyId: 'blood_vampiric', name: 'Ascensión Carmesí', color: '#e11d48', x: 100, y: 100, durationSec: 5.0,
  });
  assert.equal(renderer.getRecentSynergyEvents().length, 3);
  assert.equal(renderer.getActivePeakMomentState()?.fantasyId, 'blood_vampiric');

  const rngBefore = world.rng.getState();
  renderer.render(world, camera, pointer, 'playing', 1, 0.016);
  assert.equal(world.rng.getState(), rngBefore, 'CanvasRenderer must NEVER mutate world.rng');

  // Verify active deployable link state exposed on IGameRenderer (both owned turret & owned fire zone within <= 160 px)
  const exposedLinks = renderer.getActiveDeployableLinks();
  assert.equal(exposedLinks.length, 2);
  assert.ok(exposedLinks.some((l) => l.nodeKind === 'turret'));
  assert.ok(exposedLinks.some((l) => l.nodeKind === 'zone'));

  // Locate the first heavy enemy mortar telegraph (#f43f5e / #fbbf24 diegetic ring) so we separate pre-telegraph synergy VFX from Pass B telegraphs
  const firstHeavyGoldRingIdx = ops.findIndex(
    (o) => (o.stroke === '#f43f5e' || o.stroke === '#fbbf24' || o.stroke === '#ff6b6b' || o.stroke === '#fff6b8') && o.op === 'stroke',
  );
  assert.ok(firstHeavyGoldRingIdx > 0, 'Expected heavy mortar telegraph / enemy projectile draw ops');
  const preTelegraphOps = ops.slice(0, firstHeavyGoldRingIdx);

  // Verify Ascensión Carmesí (#e11d48) & slag zone (#f97316/#7c2d12) continuous area ops render strictly BEFORE telegraphs & <= 0.45
  const crimsonAreaOps = preTelegraphOps.filter(
    (o) => (o.op === 'fill' && o.fill === '#e11d48') || (o.op === 'stroke' && o.stroke === '#e11d48'),
  );
  assert.ok(crimsonAreaOps.length > 0, 'Expected Ascensión Carmesí world VFX draw ops strictly before telegraphs');
  for (const op of crimsonAreaOps) {
    assert.ok(op.alpha <= 0.45 + 1e-6, `Ascensión Carmesí alpha ${op.alpha} exceeded 0.45 cap`);
  }

  // The burnt ground is the area; the tongues of fire on it are small shapes, and they too stay under the telegraphs
  const isTongue = (o: { op: string; fill?: string }): boolean => o.op === 'fill' && o.fill === PROP_GLOW_HEX.flame;
  const firstTongue = preTelegraphOps.findIndex(isTongue);
  assert.ok(firstTongue > 0, 'Expected slag/fire zone draw ops strictly before telegraphs');
  const burnt = preTelegraphOps[firstTongue - 1];
  assert.ok(burnt.op === 'fill' && burnt.alpha <= 0.45 + 1e-6, `Burnt ground alpha ${burnt.alpha} exceeded 0.45 cap`);

  // Verify heavy enemy plasma bolt (#f43f5e fill) also renders strictly AFTER all pre-telegraph synergy VFX
  const lastHeavyBoltIdx = ops.reduce(
    (acc, o, idx) => ((o.fill === '#f43f5e' || o.fill === '#ff4d6d') && o.op === 'fill' ? idx : acc),
    -1,
  );
  assert.ok(lastHeavyBoltIdx > firstHeavyGoldRingIdx, 'Heavy enemy projectile must draw after ground telegraph & synergy VFX');

  // Verify Peak edge flare (strokeRect #e11d48) rendered BEFORE low-HP danger vignette (grad fillRect) and <= 0.20 alpha at <= 2 HP
  const edgeFlareIdx = ops.findIndex((o) => o.op === 'strokeRect' && o.stroke === '#e11d48');
  assert.ok(edgeFlareIdx >= 0, 'Expected Peak edge flare strokeRect');
  assert.ok(ops[edgeFlareIdx].alpha <= SYNERGY_VFX_POLICY.lowHpEdgeFlareMaxOpacity + 1e-6);
  const lastVignetteIdx = ops.reduce((acc, o, idx) => (o.op === 'fillRect' && o.fill === 'grad' ? idx : acc), -1);
  assert.ok(lastVignetteIdx > edgeFlareIdx, 'Low-HP danger vignette must draw AFTER Peak edge flare');

  // Also verify Fortaleza Inquebrantable dome (#2ea893) stays strictly <= 0.45 opacity
  ops.length = 0;
  world.runtime.synergyBySlot[0].activePeak = {
    fantasyId: 'guard_counter',
    remainingSec: 3.0,
    durationSec: 3.5,
    pulseAccum: 0,
    absorbsRemaining: 10,
  };
  renderer.render(world, camera, pointer, 'playing', 1, 0.016);
  const domeOps = ops.filter(
    (o) => (o.op === 'fill' && o.fill === '#2ea893') || (o.op === 'stroke' && o.stroke === '#2ea893'),
  );
  assert.ok(domeOps.length > 0, 'Expected Fortaleza Inquebrantable dome draw ops');
  for (const op of domeOps) {
    assert.ok(op.alpha <= 0.45 + 1e-6, `Fortaleza dome alpha ${op.alpha} exceeded 0.45 cap`);
  }

  renderer.dispose();
});
