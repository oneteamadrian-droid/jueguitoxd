import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCombatDamage } from '../core/combat/combatDamagePipeline';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { NEW_ARCHETYPE_PARAMS, NEW_ENEMY_ARCHETYPES } from '../data/enemyArchetypesNew';
import {
  clampTelegraphWindupSec,
  classifyEnemyAttackTelegraphTier,
  TELEGRAPH_TIERS,
} from '../data/telegraphRules';
import { Camera } from '../engine/Camera';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { createEnemy } from '../entities/Enemy';
import { getProjectileRecyclePriority } from '../entities/Projectile';
import { CanvasRenderer } from '../renderer/CanvasRenderer';
import { RENDER_LAYER_ORDER } from '../renderer/rendererContract';
import { updateCollisionSystem } from './CollisionSystem';
import { updateEnemyAISystem } from './EnemyAISystem';
import { primeVolatileHuskBlast } from './enemyAI/verbArchetypesAI';
import {
  checkChannelInterruptOnHit,
  checkNewArchetypeOrAffixShieldBlock,
  detonateVolatileHuskBlast,
  tickNullSentinelRings,
  tryParryEnemyStrike,
} from './enemyAI/verbCounterplayHooks';
import { ensurePlayerSynergyRuntime } from './synergyEvaluator';
import { tryAbsorbEnemyProjectileWithGuardDome } from './synergyDeployableNetwork';
import {
  armUnifiedEnemyTelegraph,
  collectEnemyEncounterVisualState,
  isEnemyChannelingT3,
  tickTelegraphLockInCues,
  tryInterruptEnemyChannel,
} from './telegraphSystem';
import { openStrictParryWindow } from './weapons/combatCommitmentAndParry';

const DT = 1 / 60;

function makeCleanWorld(seed = 'VERBS01'): World {
  const bus = new EventBus<GameEvents>(6);
  const world = new World(bus, seed);
  world.resetRun(seed, false, 2);
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.mortarTelegraphs = [];
  world.bossBeams = [];
  world.statusZones = [];
  world.projectiles.clear();
  world.runtime.nullRings = [];
  world.runtime.deathEchoes = [];
  world.player.x = 640;
  world.player.y = 460;
  world.player.prevX = 640;
  world.player.prevY = 460;
  world.player.invulnTimer = 0;
  world.player.dashTimer = 0;
  world.player.mana = 50;
  world.player.maxMana = 100;
  world.player.hp = 6;
  world.player.maxHp = 6;
  return world;
}

test('Unified Telegraph System: T1/T2/T3 wind-up bounds, T2 dome bypass & priority 3, T2 lock-in SFX, T3 interrupt stun + 12 MP', () => {
  // 1. Canonical wind-up bounds & legacy classification
  assert.equal(TELEGRAPH_TIERS.T1.windupMinMs, 380);
  assert.equal(TELEGRAPH_TIERS.T1.windupMaxMs, 500);
  assert.equal(TELEGRAPH_TIERS.T2.windupMinMs, 650);
  assert.equal(TELEGRAPH_TIERS.T2.windupMaxMs, 900);
  assert.equal(TELEGRAPH_TIERS.T3.windupMinMs, 1100);
  assert.equal(TELEGRAPH_TIERS.T3.windupMaxMs, 1600);
  assert.equal(clampTelegraphWindupSec('T1', 0.1), 0.38);
  assert.equal(clampTelegraphWindupSec('T1', 0.9), 0.5);
  assert.equal(clampTelegraphWindupSec('T2', 0.2), 0.65);
  assert.equal(clampTelegraphWindupSec('T2', 1.4), 0.9);
  assert.equal(clampTelegraphWindupSec('T3', 0.5), 1.1);
  assert.equal(clampTelegraphWindupSec('T3', 2.4), 1.6);

  assert.equal(classifyEnemyAttackTelegraphTier('sniper', { isHeavy: false }), 'T1');
  assert.equal(classifyEnemyAttackTelegraphTier('sniper', { isHeavy: true }), 'T2');
  assert.equal(classifyEnemyAttackTelegraphTier('boss', { damageAmount: 2 }), 'T2');
  assert.equal(classifyEnemyAttackTelegraphTier('rift_siphon'), 'T3');

  // 2. T2 dome bypass (Fortaleza Inquebrantable absorbs T1, NEVER T2) & ObjectPool priority 3
  const world = makeCleanWorld('TEL_DOME');
  const synRt = ensurePlayerSynergyRuntime(world, world.player.slot);
  synRt.activePeak = {
    fantasyId: 'guard_counter',
    remainingSec: 3.5,
    durationSec: 3.5,
    pulseAccum: 0,
    absorbsRemaining: 12,
  };

  const t1Proj = world.spawnProjectile({
    owner: 'enemy', kind: 'enemy', x: world.player.x + 20, y: world.player.y,
    vx: -240, vy: 0, radius: 6, damage: 1, damageAmount: 1, isHeavyTelegraph: false,
    maxLife: 2, pierceLeft: 0, color: '#f59e0b',
  });
  const t2Proj = world.spawnProjectile({
    owner: 'enemy', kind: 'enemy', x: world.player.x + 20, y: world.player.y,
    vx: -240, vy: 0, radius: 7, damage: 2, damageAmount: 2, isHeavyTelegraph: true,
    maxLife: 2, pierceLeft: 0, color: '#d92638',
  });
  assert.equal(getProjectileRecyclePriority(t1Proj), 1);
  assert.equal(getProjectileRecyclePriority(t2Proj), 3, 'T2 heavy projectile must map to ObjectPool priority 3');
  assert.equal(tryAbsorbEnemyProjectileWithGuardDome(world, world.player, t1Proj), true, 'Passive dome absorbs T1');
  assert.equal(tryAbsorbEnemyProjectileWithGuardDome(world, world.player, t2Proj), false, 'T2 must bypass passive dome');

  // 3. T2 metallic lock-in event fires once at <= 150ms before impact
  const lockIns: boolean[] = [];
  world.bus.on('enemyTelegraph', (ev) => {
    if (ev.tier === 'T2' && ev.lockIn) lockIns.push(true);
  });
  const lancer = createEnemy(world.allocId(), 'aegis_lancer', { x: 820, y: 460 }, 2, world.rng, { noHpBloat: true });
  world.enemies.push(lancer);
  armUnifiedEnemyTelegraph(world, lancer, 'T2', 0.78);
  tickTelegraphLockInCues(world);
  assert.equal(lockIns.length, 0, 'Lock-in must not fire at 780ms remaining');
  lancer.attackTimer = 0.14;
  tickTelegraphLockInCues(world);
  tickTelegraphLockInCues(world);
  assert.equal(lockIns.length, 1, 'Lock-in must fire exactly once at <= 150ms before impact');

  // 4. T3 interruptible channel: heavy hit, melee finisher, and Fracture each stun 1.5s & refund +12 MP
  for (const mode of ['heavy_hit', 'melee_finisher', 'fracture'] as const) {
    const caster = createEnemy(world.allocId(), 'rift_siphon', { x: 760, y: 460 }, 2, world.rng, { noHpBloat: true });
    world.enemies = [caster];
    world.player.mana = 40;
    armUnifiedEnemyTelegraph(world, caster, 'T3', 1.4);
    assert.equal(isEnemyChannelingT3(caster), true);

    if (mode === 'fracture') {
      caster.fractureTimer = 2.0;
      checkChannelInterruptOnHit(world, world.player, caster, 10, false);
    } else if (mode === 'melee_finisher') {
      checkChannelInterruptOnHit(world, world.player, caster, 20, true);
    } else {
      checkChannelInterruptOnHit(world, world.player, caster, 60, false);
    }
    assert.equal(isEnemyChannelingT3(caster), false, `T3 must cancel on ${mode}`);
    assert.ok((caster.stunTimer ?? 0) >= 1.5, `Caster must be stunned >= 1.5s on ${mode}`);
    assert.equal(world.player.mana, 52, `Interrupter must gain +12 MP on ${mode}`);
  }
});

test('Archetype 1 — aegis_lancer (Baluarte): 140° frontal shield blocks front shots, flanks pass, Parry charge shatters 3.0s + Fracture', () => {
  const world = makeCleanWorld('AEGIS_TEST');
  const lancer = createEnemy(world.allocId(), 'aegis_lancer', { x: 760, y: 460 }, 2, world.rng, { noHpBloat: true });
  lancer.verbState = { shieldFacingAngle: Math.PI }; // Facing left toward player at x=640
  lancer.angle = Math.PI;
  world.enemies = [lancer];

  let clangs = 0;
  let breaks = 0;
  world.bus.on('shieldClanged', () => (clangs += 1));
  world.bus.on('shieldBroken', () => (breaks += 1));

  // Frontal shot from x=640 (impactFromAng = Math.PI, inside 140° cone) is blocked
  const frontProj = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: 740, y: 460, vx: 600, vy: 0,
    radius: 5, damage: 30, maxLife: 1, pierceLeft: 0, color: '#38bdf8',
  });
  frontProj.prevX = 700;
  frontProj.prevY = 460;
  assert.equal(checkNewArchetypeOrAffixShieldBlock(world, lancer, frontProj), true, 'Frontal shot inside 140° cone must clang');
  assert.equal(clangs, 1);

  // Flanking shot from behind (x=860, impactFromAng = 0, outside 140° cone) passes cleanly
  const flankProj = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: 780, y: 460, vx: -600, vy: 0,
    radius: 5, damage: 30, maxLife: 1, pierceLeft: 0, color: '#38bdf8',
  });
  flankProj.prevX = 830;
  flankProj.prevY = 460;
  assert.equal(checkNewArchetypeOrAffixShieldBlock(world, lancer, flankProj), false, 'Flank shot must bypass 140° frontal shield');

  // Parrying Aegis Lancer T2 charge shatters its shield for 3.0s + applies Fracture
  lancer.attackState = 'active';
  world.player.parryWindowTimer = 0.16;
  const parried = tryParryEnemyStrike(world, world.player, lancer, 'aegis_charge', lancer.x, lancer.y);
  assert.equal(parried, true);
  assert.equal(breaks, 1);
  assert.equal(lancer.verbState?.shieldBrokenTimer, NEW_ARCHETYPE_PARAMS.aegisLancer.shieldBrokenSec);
  assert.ok((lancer.fractureTimer ?? 0) >= 3.0, 'Parrying charge must apply Fracture');
  assert.equal(checkNewArchetypeOrAffixShieldBlock(world, lancer, frontProj), false, 'Shattered shield must not block frontal shots');
});

test('Archetype 2 — rift_siphon (Canalizador): T3 1.4s channel tethers <=2 allies (haste + 30% DR); interrupt stuns group 1.2s + 12 MP', () => {
  const world = makeCleanWorld('SIPHON_TEST');
  const siphon = createEnemy(world.allocId(), 'rift_siphon', { x: 960, y: 460 }, 2, world.rng, { noHpBloat: true });
  const ally1 = createEnemy(world.allocId(), 'aegis_lancer', { x: 840, y: 420 }, 2, world.rng, { noHpBloat: true });
  const ally2 = createEnemy(world.allocId(), 'feinter', { x: 860, y: 500 }, 2, world.rng, { noHpBloat: true });
  const ally3 = createEnemy(world.allocId(), 'swarmer', { x: 700, y: 460 }, 2, world.rng, { noHpBloat: true });
  siphon.attackCooldown = 0;
  world.roomElapsedTime = 2.0;
  world.enemies = [siphon, ally1, ally2, ally3];

  const input = new InputManager();
  updateEnemyAISystem(world, input.pointer, DT, false);

  assert.equal(isEnemyChannelingT3(siphon), true, 'Rift Siphon must start T3 channel');
  assert.equal(siphon.verbState?.tetherTargetIds?.length, 2, 'Must tether at most 2 allies');

  const tetheredId = siphon.verbState!.tetherTargetIds![0];
  const tetheredAlly = world.enemies.find((e) => e.id === tetheredId)!;
  const untetheredAlly = world.enemies.find((e) => e.id !== siphon.id && !siphon.verbState!.tetherTargetIds!.includes(e.id))!;
  const dmgTethered = resolveCombatDamage({ world, player: world.player, enemy: tetheredAlly, rawDamage: 100, allowReflexCrit: false }).finalDamage;
  const dmgUntethered = resolveCombatDamage({ world, player: world.player, enemy: untetheredAlly, rawDamage: 100, allowReflexCrit: false }).finalDamage;
  assert.ok(dmgTethered < dmgUntethered, `Tethered ally must receive 30% DR (${dmgTethered} vs ${dmgUntethered})`);

  // Interrupting severs links, stuns caster 1.5s & tethered allies 1.2s, grants +12 MP
  world.player.mana = 50;
  const res = tryInterruptEnemyChannel(world, siphon, world.player, 'heavy_hit');
  assert.equal(res.interrupted, true);
  assert.equal(res.stunnedAllies, 2);
  assert.equal(res.manaRefund, 12);
  assert.equal(world.player.mana, 62);
  assert.ok((siphon.stunTimer ?? 0) >= 1.5);
  assert.ok((tetheredAlly.stunTimer ?? 0) >= 1.2, 'Tethered allies must be stunned for 1.2s');
  assert.equal(siphon.verbState?.tetherTargetIds?.length, 0, 'Tether links must sever on interrupt');
});

test('Archetype 3 — cinder_mortar (Artillero): predictive T2 shell leaves 3.5s burning embers & can be parried back at enemies for full impact', () => {
  const world = makeCleanWorld('MORTAR_TEST');
  const mortar = createEnemy(world.allocId(), 'cinder_mortar', { x: 960, y: 460 }, 2, world.rng, { noHpBloat: true });
  const targetEnemy = createEnemy(world.allocId(), 'feinter', { x: 760, y: 460 }, 2, world.rng, { noHpBloat: true });
  targetEnemy.shield = 0;
  targetEnemy.hp = 200;
  targetEnemy.maxHp = 200;
  world.enemies = [mortar, targetEnemy];

  // 1. Unparried mortar shell detonates and leaves 3.5s burning embers
  world.mortarTelegraphs.push({
    id: world.allocId(),
    x: 500,
    y: 460,
    radius: 72,
    timer: 0.01,
    maxTimer: 0.76,
    damage: 2,
    color: '#d92638',
    spawnZoneKind: 'fire',
    emberDurationSec: 3.5,
    isHeavyTelegraph: true,
    telegraphTier: 'T2',
    parryableShell: true,
  });
  updateCollisionSystem(world, DT);
  assert.equal(world.statusZones.length, 1);
  assert.equal(world.statusZones[0].kind, 'fire');
  assert.ok(world.statusZones[0].life >= 3.4, 'Cinder Mortar embers must last 3.5s');

  // 2. Parrying an incoming Cinder Mortar shell reflects it back at enemies for full impact
  const mId = world.allocId();
  world.mortarTelegraphs.push({
    id: mId,
    x: world.player.x,
    y: world.player.y,
    radius: 72,
    timer: 0.2,
    maxTimer: 0.76,
    damage: 2,
    color: '#d92638',
    spawnZoneKind: 'fire',
    emberDurationSec: 3.5,
    isHeavyTelegraph: true,
    telegraphTier: 'T2',
    parryableShell: true,
  });
  const shell = world.spawnProjectile({
    owner: 'enemy', kind: 'enemy', x: world.player.x + 28, y: world.player.y,
    vx: -260, vy: 0, radius: 8.5, damage: 2, damageAmount: 2, isHeavyTelegraph: true,
    maxLife: 0.8, pierceLeft: 0, color: '#ea580c',
  });
  shell.cinderShell = { targetX: world.player.x, targetY: world.player.y, radius: 72, embersSec: 3.5, mortarId: mId };

  world.player.aimAngle = 0;
  const parry = openStrictParryWindow(world, world.player, 110, 1.2, 40, 0);
  assert.ok(parry.deflectedNow >= 1, 'Parry window must deflect Cinder Mortar shell');
  assert.equal(world.mortarTelegraphs.length, 0, 'Hostile mortar telegraph must be canceled on parry');

  // Advance projectile until it impacts targetEnemy
  const hpBefore = targetEnemy.hp;
  for (let t = 0; t < 30; t++) updateCollisionSystem(world, DT);
  assert.ok(hpBefore - targetEnemy.hp >= 70, `Parried shell must deal full impact to enemy (dealt ${hpBefore - targetEnemy.hp})`);
});

test('Archetype 4 — phase_stalker (Cazador): 0.55s phase-out with floor trail -> T1->T2 combo; parrying 2nd (T2) exposes +50% dmg 2.0s & resets Dash', () => {
  const world = makeCleanWorld('STALKER_TEST');
  const stalker = createEnemy(world.allocId(), 'phase_stalker', { x: 860, y: 460 }, 2, world.rng, { noHpBloat: true });
  stalker.attackCooldown = 0;
  world.roomElapsedTime = 2.0;
  world.enemies = [stalker];

  const input = new InputManager();
  updateEnemyAISystem(world, input.pointer, DT, false);
  assert.ok((stalker.verbState?.phasedTimer ?? 0) > 0.5, 'Phase Stalker must phase out for 0.55s');
  assert.ok((stalker.verbState?.phaseTrail?.length ?? 0) >= 3, 'Phase Stalker must leave a readable floor trail');

  // Tick through 0.55s phase-out -> reappears behind player with T1 slash
  for (let i = 0; i < 36; i++) updateEnemyAISystem(world, input.pointer, DT, false);
  assert.equal(stalker.verbState?.comboStep, 1);
  assert.equal(stalker.telegraphTier, 'T1');

  // Parrying 2nd (T2) slash exposes it (+50% dmg taken for 2.0s) and resets player Dash cooldown to 0
  world.player.dashCooldownTimer = 0.95;
  world.player.parryWindowTimer = 0.16;
  const parried = tryParryEnemyStrike(world, world.player, stalker, 'phase_stalker_t2', stalker.x, stalker.y);
  assert.equal(parried, true);
  assert.equal(world.player.dashCooldownTimer, 0, 'Parrying 2nd T2 slash must reset player Dash cooldown');
  assert.equal(stalker.verbState?.exposedTimer, NEW_ARCHETYPE_PARAMS.phaseStalker.exposedDurationSec);

  const exposedDmg = resolveCombatDamage({ world, player: world.player, enemy: stalker, rawDamage: 100, allowReflexCrit: false }).finalDamage;
  stalker.verbState!.exposedTimer = 0;
  const normalDmg = resolveCombatDamage({ world, player: world.player, enemy: stalker, rawDamage: 100, allowReflexCrit: false }).finalDamage;
  assert.equal(exposedDmg, Math.round(normalDmg * 1.5), 'Exposed Phase Stalker must take +50% damage');
});

test('Archetype 5 — null_sentinel (Supresor): expanding rings deal 0 HP damage, drain MP & add +25% trigger heat, and are dash-throughable', () => {
  const world = makeCleanWorld('NULL_TEST');
  world.player.hp = 6;
  world.player.mana = 80;
  world.player.triggerHeat = 0.2;
  world.player.dashTimer = 0;

  world.runtime.nullRings.push({
    id: world.allocId(),
    enemyId: 99,
    x: world.player.x + 100,
    y: world.player.y,
    radius: 96,
    maxRadius: 250,
    speed: 235,
    thickness: 22,
    hitSlots: [],
  });
  tickNullSentinelRings(world, DT);
  assert.equal(world.player.hp, 6, 'Null Sentinel ring must deal 0 HP damage');
  assert.equal(world.player.mana, 80 - NEW_ARCHETYPE_PARAMS.nullSentinel.manaDrain, 'Ring must drain MP');
  assert.equal(world.player.triggerHeat, 0.45, 'Ring must add +25% trigger heat');

  // Counterplay: dashing through ring suffers zero MP drain and zero heat gain
  world.player.mana = 80;
  world.player.triggerHeat = 0.1;
  world.player.dashTimer = 0.15;
  world.runtime.nullRings = [{
    id: world.allocId(),
    enemyId: 99,
    x: world.player.x + 100,
    y: world.player.y,
    radius: 96,
    maxRadius: 250,
    speed: 235,
    thickness: 22,
    hitSlots: [],
  }];
  tickNullSentinelRings(world, DT);
  assert.equal(world.player.hp, 6);
  assert.equal(world.player.mana, 80, 'Dashing through ring must suffer 0 MP drain');
  assert.equal(world.player.triggerHeat, 0.1, 'Dashing through ring must add 0 heat');
});

test('Archetype 6 — volatile_husk (Disruptor): 0.75s T2 blast deals real friendly fire, shatters shields, and interrupts T3 channels', () => {
  const world = makeCleanWorld('HUSK_TEST');
  const husk = createEnemy(world.allocId(), 'volatile_husk', { x: 760, y: 460 }, 2, world.rng, { noHpBloat: true });
  const lancer = createEnemy(world.allocId(), 'aegis_lancer', { x: 820, y: 460 }, 2, world.rng, { noHpBloat: true, hasShield: true });
  const siphon = createEnemy(world.allocId(), 'rift_siphon', { x: 760, y: 520 }, 2, world.rng, { noHpBloat: true });
  world.enemies = [husk, lancer, siphon];

  // Start Rift Siphon T3 channel tethered to Lancer
  siphon.verbState = { tetherTargetIds: [lancer.id] };
  armUnifiedEnemyTelegraph(world, siphon, 'T3', 1.4);
  assert.equal(isEnemyChannelingT3(siphon), true);

  // Lethal hit primes Volatile Husk for 0.75s T2 countdown instead of instant silent pop
  const hpBeforeLancer = lancer.hp;
  world.damageEnemy(husk, 999, 0, 0, false);
  assert.ok((husk.verbState?.primedBlastTimer ?? 0) >= 0.74, 'Death must prime 0.75s T2 blast');
  assert.equal(primeVolatileHuskBlast(world, husk), false, 'Already primed');

  // Detonate inside enemy squad
  detonateVolatileHuskBlast(world, husk);
  assert.ok(lancer.hp < hpBeforeLancer, 'Friendly fire must damage nearby enemies');
  assert.equal(lancer.shield, 0, 'Friendly fire must shatter energy shields');
  assert.ok((lancer.verbState?.shieldBrokenTimer ?? 0) >= 2.9, 'Friendly fire must shatter Aegis Lancer frontal shield');
  assert.equal(isEnemyChannelingT3(siphon), false, 'Friendly fire must interrupt Rift Siphon T3 channel');
  assert.ok((siphon.stunTimer ?? 0) >= 1.5, 'Interrupted Rift Siphon must be stunned');
  assert.equal(husk.dying, true);
});

test('IGameRenderer enemy visual state parity & <= 2 HP Canvas2D telegraph layering above synergy VFX', () => {
  const world = makeCleanWorld('RENDER_TEL');
  world.player.hp = 2; // <= 2 HP clarity test
  const lancer = createEnemy(world.allocId(), 'aegis_lancer', { x: 800, y: 460 }, 2, world.rng, { noHpBloat: true, ruleAffixes: ['coordinated_vanguard'] });
  const siphon = createEnemy(world.allocId(), 'rift_siphon', { x: 920, y: 460 }, 2, world.rng, { noHpBloat: true });
  siphon.verbState = { tetherTargetIds: [lancer.id] };
  world.enemies = [lancer, siphon];
  armUnifiedEnemyTelegraph(world, lancer, 'T2', 0.78);
  armUnifiedEnemyTelegraph(world, siphon, 'T3', 1.4);

  const snap = collectEnemyEncounterVisualState(world);
  assert.ok(snap.telegraphs.some((t) => t.tier === 'T2'));
  assert.ok(snap.telegraphs.some((t) => t.tier === 'T3'));
  assert.ok(snap.directionalShields.some((s) => s.kind === 'aegis_lancer'));
  assert.ok(snap.channels.some((c) => c.enemyId === siphon.id && c.interruptible));
  assert.ok(snap.tethers.some((l) => l.kind === 'rift_siphon' && l.targetId === lancer.id));
  assert.ok(snap.eliteAffixes.some((a) => a.affixId === 'coordinated_vanguard' && a.auraRadius === 180));

  // Verify CanvasRenderer exposes getEnemyVisualState and honors RENDER_LAYER_ORDER
  assert.ok(RENDER_LAYER_ORDER.enemyGroundTelegraphs > RENDER_LAYER_ORDER.synergyPeakWorldVfx);
  assert.equal(NEW_ENEMY_ARCHETYPES.length, 6);

  const drawOps: string[] = [];
  const fakeCtx = new Proxy(
    {
      fill() { drawOps.push('fill'); },
      stroke() { drawOps.push('stroke'); },
      measureText: () => ({ width: 40 }),
      createPattern: () => null,
      createRadialGradient: () => ({ addColorStop() {} }),
      createLinearGradient: () => ({ addColorStop() {} }),
    },
    {
      get: (t, k) => (k in t ? (t as Record<PropertyKey, unknown>)[k] : () => {}),
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  const fakeCanvas = {
    width: 1280, height: 720, style: {}, parentElement: null,
    getContext: () => fakeCtx,
  } as unknown as HTMLCanvasElement;

  const renderer = new CanvasRenderer(fakeCanvas);
  const cam = new Camera();
  const input = new InputManager();
  renderer.render(world, cam, input.pointer, 'playing', 1, DT);
  const exposed = renderer.getEnemyVisualState();
  assert.equal(exposed.telegraphs.length, snap.telegraphs.length);
  assert.equal(exposed.channels.length, 1);
  assert.ok(drawOps.length > 0);
  renderer.dispose();
});
