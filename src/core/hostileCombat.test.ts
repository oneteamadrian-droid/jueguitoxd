import assert from 'node:assert/strict';
import test from 'node:test';
import {
  capCoreWeaponDamage,
  capCritChance,
  capCritMultiplier,
  capExoticDamageMult,
  clampOffensiveRelicIcd,
  clampProjectileAmplifiedDamage,
  computeCappedHitManaRefund,
  computeDiminishingForgeMultiplier,
  getRoomCombatHealBudget,
  isPlayerRegenShieldPaused,
  PROC_AND_CADENCE_CAPS,
  resolveEnemyVitalityDrop,
  SUSTAIN_CAPS,
  tryConsumeRoomCombatHeal,
} from './combat/combatCaps';
import {
  assignGeometryAwareSpawns,
  composeTacticalSquad,
  getStageUnlockedArchetypes,
  selectTacticalEncounterCategory,
} from './rpg/tacticalEncounterDirector';
import type { GameEvents, SquadSeat } from './types';
import { World } from './World';
import { applyPlayerDamageSoftCap, BOSS_BALANCE } from '../data/balance';
import { getBossConfig } from '../data/bosses';
import { EventBus } from '../engine/EventBus';
import { InputManager } from '../engine/InputManager';
import { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { updateCollisionSystem } from '../systems/CollisionSystem';
import { updateEnemyAISystem } from '../systems/EnemyAISystem';
import {
  ANTI_STATIC_CONFIG,
  getAntiStaticTier,
  updateAntiStaticForPlayer,
} from '../systems/enemyAI/antiStaticPressure';
import { startBossPatternWindup } from '../systems/enemyAI/bossPatterns';
import {
  ACTIVE_AFFIX_CONSTANTS,
  assignActiveEliteAffix,
  breakOverchargeShieldOnCounter,
  checkFrontalShieldReflection,
  getTetherCadenceMultiplier,
  rollStage3PairedClassicAffix,
  updateActiveEliteAffixTick,
} from '../systems/enemyAI/eliteActiveAffixes';
import {
  getDynamicAttackTokenCap,
  HEAVY_TELEGRAPH_FLOORS,
  trySpawnMidRoomReinforcements,
} from '../systems/enemyAI/stageEscalation';
import {
  beginRelicTick,
  getEffectiveFireCooldown,
  getRelicCritChance,
  getRelicCritMultiplier,
  grantRelic,
  MAX_CHAIN_ARCS,
  MAX_RELIC_PROCS_PER_TICK,
  MAX_RELIC_PROJECTILES_CAP,
  tryConsumeRelicProc,
} from '../systems/RelicSystem';
import { onProjectileBounceRelics, onProjectileHitEnemyRelics } from '../systems/relicCombatHooks';
import { applyExpandedRelicOnHit } from '../systems/relicExpandedHooks';
import {
  onEquipmentPlayerDamageAbsorb,
  tickPlayerEquipmentTimers,
} from '../systems/rpg/equipmentCombatHooks';

const DT = 1 / 60;

function makeWorld(seed: string, startRoom = 1): World {
  const bus = new EventBus<GameEvents>(4);
  const world = new World(bus, seed);
  world.resetRun(seed, false, startRoom);
  world.enemies = [];
  world.hazards = [];
  world.biomeTraps = [];
  world.room.obstacles = [];
  world.player.x = world.room.width * 0.5;
  world.player.y = world.room.height * 0.5;
  world.player.prevX = world.player.x;
  world.player.prevY = world.player.y;
  world.player.invulnTimer = 0;
  return world;
}

test('Combat caps: player damage (1.8x/4.2x), crit (0.70 / 2.4x->3.25x), forge diminishing, projectile <=1.85x, proc/cadence/mana ceilings', () => {
  assert.equal(applyPlayerDamageSoftCap(1.0), 1.0);
  assert.equal(applyPlayerDamageSoftCap(1.8), 1.8);
  const at4 = applyPlayerDamageSoftCap(4.0);
  assert.ok(at4 > 1.8 && at4 < 3.6, `4x raw must taper cleanly above 1.8x, got ${at4}`);
  assert.ok(applyPlayerDamageSoftCap(500) <= 4.2, 'Hard cap must never exceed 4.2x');

  // Crit chance & crit multiplier bounds
  assert.equal(capCritChance(1.4), 0.7);
  assert.equal(capCritMultiplier(2.2), 2.2);
  const critAt4 = capCritMultiplier(4.0);
  assert.ok(critAt4 > 2.4 && critAt4 < 3.25);
  assert.ok(capCritMultiplier(99) <= 3.25);

  const wCrit = makeWorld('CRITCAP01', 2);
  for (let i = 0; i < 4; i++) grantRelic(wCrit, wCrit.player, 'glass_cannon');
  wCrit.player.stats.reflexCritMultiplier = 5.0;
  const dummy = createEnemy(wCrit.allocId(), 'feinter', { x: 640, y: 360 }, 2, wCrit.rng);
  assert.ok(getRelicCritChance(wCrit.player) <= 0.7);
  assert.ok(getRelicCritMultiplier(wCrit.player, dummy) <= 3.25);

  // Forge diminishing returns after level 3 + exotic & core damage caps
  const l3 = computeDiminishingForgeMultiplier(3, 0.24);
  const l4 = computeDiminishingForgeMultiplier(4, 0.24);
  const l5 = computeDiminishingForgeMultiplier(5, 0.24);
  assert.ok(l4 - l3 < 0.24, 'Forge gain after level 3 must diminish');
  assert.ok(l5 - l4 < l4 - l3, 'Forge gain must continue tapering');
  assert.equal(capExoticDamageMult(1.6), 1.6);
  assert.ok(capExoticDamageMult(10) <= 2.25);
  assert.ok(capCoreWeaponDamage(999, 24) <= Math.round(24 * 2.1));

  // Projectile bounce + pierce accumulated cap <= 1.85x initialDamage
  const wProj = makeWorld('PROJCAP01', 3);
  grantRelic(wProj, wProj.player, 'kinetic_ricochet');
  grantRelic(wProj, wProj.player, 'kinetic_ricochet');
  grantRelic(wProj, wProj.player, 'piercing_core');
  grantRelic(wProj, wProj.player, 'piercing_core');
  grantRelic(wProj, wProj.player, 'fractured_prism');
  const proj = wProj.spawnProjectile({
    owner: 'player',
    kind: 'bolt',
    x: 400,
    y: 400,
    vx: 600,
    vy: 0,
    radius: 5,
    damage: 100,
    maxLife: 1,
    pierceLeft: 4,
    bouncesLeft: 4,
    color: '#38bdf8',
  });
  const foe = createEnemy(wProj.allocId(), 'bulwark', { x: 520, y: 400 }, 3, wProj.rng);
  for (let b = 0; b < 5; b++) {
    onProjectileBounceRelics(wProj.player, proj);
    onProjectileHitEnemyRelics(wProj, wProj.player, proj, foe);
  }
  assert.ok(proj.damage <= 185, `Bounce+pierce damage ${proj.damage} exceeded 1.85x cap (185)`);
  assert.equal(clampProjectileAmplifiedDamage(proj, 999), 185);

  // Fire cooldown floor, proc cap, ICD floor, projectile & chain caps
  assert.equal(MAX_RELIC_PROCS_PER_TICK, 5);
  assert.equal(MAX_RELIC_PROJECTILES_CAP, 140);
  assert.equal(MAX_CHAIN_ARCS, 14);
  assert.equal(clampOffensiveRelicIcd(0.05), 0.18);
  assert.ok(getEffectiveFireCooldown(wProj.player, 0.04) >= PROC_AND_CADENCE_CAPS.minFireCooldownSec);

  beginRelicTick(wProj);
  let consumed = 0;
  for (let i = 0; i < 10; i++) {
    if (tryConsumeRelicProc(wProj, wProj.player, `k_${i}`, 0.05)) consumed += 1;
  }
  assert.equal(consumed, 5, 'Per-tick relic procs must cap at 5');
  assert.ok((wProj.player.relicProcCooldowns['k_0'] ?? 0) >= 0.18, 'Offensive ICD must be >= 0.18s');

  // Mana return cap <= 75% of shot cost (except crit/reflex with 0.35s ICD)
  wProj.player.critManaRefundIcdTimer = 0;
  assert.equal(computeCappedHitManaRefund(wProj.player, 20, 12, false), 9); // floor(12 * 0.75) = 9
  const critFirst = computeCappedHitManaRefund(wProj.player, 20, 12, true);
  assert.ok(critFirst > 9, 'First crit refund off ICD may exceed 75%');
  assert.ok((wProj.player.critManaRefundIcdTimer ?? 0) >= 0.34);
  assert.equal(computeCappedHitManaRefund(wProj.player, 20, 12, true), 9, 'Crit refund during 0.35s ICD must stay <= 75%');
});

test('Boss damage clamp cannot be bypassed by expanded on-hit burn relics (relicExpandedHooks)', () => {
  const world = makeWorld('BOSSBURN01', 15);
  grantRelic(world, world.player, 'cinder_oil');
  grantRelic(world, world.player, 'solar_lance');
  grantRelic(world, world.player, 'pact_ash_oath');

  const boss = createEnemy(world.allocId(), 'boss', { x: 700, y: 400 }, 15, world.rng);
  boss.shield = 0;
  boss.maxHp = 2000;
  boss.hp = 2000;
  boss.phaseTransitionTimer = 1.0; // Invulnerable phase transition
  world.enemies.push(boss);

  applyExpandedRelicOnHit(world, world.player, boss);
  assert.equal(boss.hp, 2000, 'Expanded on-hit burn must NEVER bypass boss phaseTransitionTimer invulnerability');

  boss.phaseTransitionTimer = 0;
  const before = boss.hp;
  applyExpandedRelicOnHit(world, world.player, boss);
  const dealt = before - boss.hp;
  const maxSingleHit = Math.ceil(boss.maxHp * BOSS_BALANCE.singleHitMaxHpRatio);
  assert.ok(dealt > 0 && dealt <= maxSingleHit, `Expanded on-hit burn must go through damageEnemy clamp (dealt=${dealt})`);
  assert.ok(boss.bossRecentDamage > 0, 'Expanded on-hit burn must accumulate bossRecentDamage through clamp');
});

test('Punitive 6-HP sustain: vitality drop rates, shared per-room heal budget (1 S1-2 / 2 S3+), 0.62s invuln, paused regen shields', () => {
  const w1 = makeWorld('SUSTAIN01', 1); // Stage 1
  assert.equal(getRoomCombatHealBudget(1), 1);
  assert.equal(getRoomCombatHealBudget(2), 1);
  assert.equal(getRoomCombatHealBudget(3), 2);

  // Normal enemy vitality drop is strictly 0%
  w1.player.hp = 1;
  for (let i = 0; i < 30; i++) {
    const norm = createEnemy(w1.allocId(), 'feinter', { x: 400, y: 400 }, 1, w1.rng);
    assert.equal(resolveEnemyVitalityDrop(w1, norm), 0);
  }
  // Elite drops 0 when player HP > 50%
  w1.player.hp = 5;
  for (let i = 0; i < 20; i++) {
    const elite = createEnemy(w1.allocId(), 'bulwark', { x: 400, y: 400 }, 2, w1.rng, { isElite: true });
    assert.equal(resolveEnemyVitalityDrop(w1, elite), 0, 'Elite must NOT drop HP when player is > 50% HP');
  }
  // Boss drops +1 HP
  const boss = createEnemy(w1.allocId(), 'boss', { x: 500, y: 400 }, 5, w1.rng);
  assert.equal(resolveEnemyVitalityDrop(w1, boss), 1);

  // Shared room combat heal budget = 1 in Stage 1
  w1.player.hp = 2;
  assert.equal(tryConsumeRoomCombatHeal(w1, w1.player, 1), 1);
  assert.equal(w1.player.hp, 3);
  assert.equal(tryConsumeRoomCombatHeal(w1, w1.player, 1), 0, 'Second combat heal in Stage 1 room must be blocked');
  assert.equal(w1.player.hp, 3);

  // Stage 3 allows 2 combat heals per room
  const w3 = makeWorld('SUSTAIN03', 11);
  w3.player.hp = 2;
  assert.equal(tryConsumeRoomCombatHeal(w3, w3.player, 1), 1);
  assert.equal(tryConsumeRoomCombatHeal(w3, w3.player, 1), 1);
  assert.equal(tryConsumeRoomCombatHeal(w3, w3.player, 1), 0, 'Third combat heal in Stage 3 room must be blocked');
  assert.equal(w3.player.hp, 4);

  // Post-hit invuln = 0.62s
  w1.player.invulnTimer = 0;
  w1.damagePlayer(1, 'test');
  assert.equal(w1.player.invulnTimer, SUSTAIN_CAPS.postHitInvulnSec);

  // Regenerative shield +50% CD (21.0s) and pauses at anti-static pressure >= 0.45
  w1.player.equipmentShieldCharges = 1;
  assert.equal(onEquipmentPlayerDamageAbsorb(w1, w1.player), true);
  assert.equal(w1.player.equipmentShieldRegenTimer, 21.0);
  w1.player.pressureLevel = 0.5;
  assert.equal(isPlayerRegenShieldPaused(w1.player), true);
  tickPlayerEquipmentTimers(w1, w1.player, 1.0);
  assert.equal(w1.player.equipmentShieldRegenTimer, 21.0, 'Regen shield timer must pause while pressure >= 0.45');
  w1.player.pressureLevel = 0.1;
  w1.player.shieldRegenBlockedTimer = 0;
  tickPlayerEquipmentTimers(w1, w1.player, 1.0);
  assert.ok((w1.player.equipmentShieldRegenTimer ?? 21) < 21.0, 'Regen shield resumes once moving');
});

test('Stage escalation: dynamic tokens (8/10/14/16 + L3 bonus), heavy 2-HP telegraphs, and Stage 3+ mid-room reinforcements', () => {
  const w1 = makeWorld('TOK1', 1);
  assert.equal(getDynamicAttackTokenCap(w1), 8);
  const w2 = makeWorld('TOK2', 6);
  assert.equal(getDynamicAttackTokenCap(w2), 10);
  const w3 = makeWorld('TOK3', 11);
  assert.equal(getDynamicAttackTokenCap(w3), 14);
  const w4 = makeWorld('TOK4', 16);
  assert.equal(getDynamicAttackTokenCap(w4), 16);

  // Level 3 anti-static in Stage 2+ adds +2 crossfire tokens
  w2.player.pressureLevel = 1.0;
  assert.equal(getDynamicAttackTokenCap(w2), 12);

  // Stage 3+ mid-room tactical reinforcements trigger once >= 55% of initial enemies fall
  w3.room.mutator = 'none';
  w3.encounter.initialEnemyCount = 6;
  w3.encounter.midRoomReinforcementsSpawned = false;
  w3.enemies = [
    createEnemy(w3.allocId(), 'feinter', { x: 500, y: 400 }, 11, w3.rng),
    createEnemy(w3.allocId(), 'sniper', { x: 700, y: 400 }, 11, w3.rng),
  ]; // 2 living out of 6 = 66% defeated >= 55%
  assert.equal(trySpawnMidRoomReinforcements(w3), true);
  assert.ok(w3.enemies.length >= 4, 'Mid-room reinforcements must spawn additional flankers');
  assert.equal(trySpawnMidRoomReinforcements(w3), false, 'Reinforcements must trigger only once per room');

  // Stage 2+ Sniper arms 2-HP heavy windup >= 0.82s and Stage 2 double burst
  w2.player.pressureLevel = 0;
  w2.roomElapsedTime = 3.0;
  const sniper = createEnemy(w2.allocId(), 'sniper', { x: w2.player.x + 280, y: w2.player.y }, 6, w2.rng);
  sniper.attackCooldown = 0;
  w2.enemies = [sniper];
  const input = new InputManager();
  updateEnemyAISystem(w2, input.pointer, DT, false);
  assert.equal(sniper.attackState, 'windup');
  assert.equal(sniper.damageAmount, 2);
  assert.equal(sniper.isHeavyTelegraph, true);
  assert.ok(sniper.telegraphDuration >= HEAVY_TELEGRAPH_FLOORS.directWindupSec);
  assert.equal(sniper.stageBurstStep, 1);

  // Boss Phase 2 signature attack enforces heavy 2-HP telegraph floor
  const wBoss = makeWorld('BOSSHEAVY', 10);
  const boss = createEnemy(wBoss.allocId(), 'boss', { x: 700, y: 360 }, 10, wBoss.rng, { bossArchetype: 'iron_warden' });
  boss.bossPhase = 2;
  boss.bossPatternIndex = 0; // warden_double_charge in Phase 2
  const cfg = getBossConfig('iron_warden');
  startBossPatternWindup(wBoss, boss, wBoss.player, cfg, 0);
  assert.equal(boss.damageAmount, 2);
  assert.equal(boss.isHeavyTelegraph, true);
  assert.ok(boss.telegraphDuration >= HEAVY_TELEGRAPH_FLOORS.directWindupSec);
});

test('All 4 live active elite affixes (suppressor, tether, hunter, overcharge_aura) + Stage 3+ dual pairing', () => {
  const world = makeWorld('AFFIX01', 12); // Stage 3

  // 1. Suppressor sweeps slow player projectiles after windup
  const supp = createEnemy(world.allocId(), 'bulwark', { x: 640, y: 420 }, 12, world.rng, { isElite: true });
  assignActiveEliteAffix(supp, 'suppressor');
  supp.activeAffixState!.cooldown = 0;
  const slowProj = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: 700, y: 420, vx: -500, vy: 0,
    radius: 5, damage: 25, maxLife: 2, pierceLeft: 0, color: '#38bdf8',
  });
  world.enemies = [supp];
  updateActiveEliteAffixTick(world, supp, world.player, 0.05); // enters windup
  updateActiveEliteAffixTick(world, supp, world.player, ACTIVE_AFFIX_CONSTANTS.suppressorWindupSec + 0.05);
  assert.equal(slowProj.active, false, 'Suppressor pulse must sweep slow player projectiles');

  // 2. Tether links nearby allies within 240px and boosts fire cadence (+25% -> 0.8x mult) + light shield
  const teth = createEnemy(world.allocId(), 'censor', { x: 500, y: 400 }, 12, world.rng, { isElite: true });
  assignActiveEliteAffix(teth, 'tether');
  teth.activeAffixState!.cooldown = 0;
  const ally = createEnemy(world.allocId(), 'sniper', { x: 650, y: 400 }, 12, world.rng);
  ally.shield = 0;
  ally.maxShield = 0;
  world.enemies = [teth, ally];
  updateActiveEliteAffixTick(world, teth, world.player, DT);
  assert.ok(teth.activeAffixState!.linkedIds.includes(ally.id));
  assert.equal(getTetherCadenceMultiplier(ally), 0.8);
  assert.ok(ally.shield > 0, 'Tether must grant periodic light shield to linked ally');

  // 3. Hunter blinks behind player firing sustained > 1.1s from > 260px
  const hunt = createEnemy(world.allocId(), 'lancer', { x: 200, y: 400 }, 12, world.rng, { isElite: true });
  assignActiveEliteAffix(hunt, 'hunter');
  hunt.activeAffixState!.cooldown = 0;
  world.player.x = 760;
  world.player.y = 400;
  world.player.aimAngle = Math.PI;
  world.player.sustainedFireSec = 1.4;
  world.enemies = [hunt];
  updateActiveEliteAffixTick(world, hunt, world.player, DT);
  assert.ok((hunt.activeAffixState!.activeWindow ?? 0) > 0, 'Hunter must arm blink ambush windup');
  const prevX = hunt.x;
  updateActiveEliteAffixTick(world, hunt, world.player, ACTIVE_AFFIX_CONSTANTS.hunterWindupSec + 0.05);
  assert.notEqual(hunt.x, prevX, 'Hunter must teleport behind sustained ranged shooter');
  assert.ok(hunt.x > world.player.x, 'Hunter must land behind player facing left');

  // 4. Overcharge Aura completes 0.55s windup then reflects frontal shots, vulnerable to flank & melee/skill break
  const over = createEnemy(world.allocId(), 'bulwark', { x: 640, y: 420 }, 12, world.rng, { isElite: true });
  assignActiveEliteAffix(over, 'overcharge_aura');
  assert.equal(over.activeAffixState!.activeWindow, 0, 'Overcharge must begin in 0.55s windup, not instant reflect');
  updateActiveEliteAffixTick(world, over, world.player, ACTIVE_AFFIX_CONSTANTS.overchargeWindupSec + 0.02);
  over.activeAffixState!.facingAngle = Math.PI; // facing left toward x < 640
  const frontalShot = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: 615, y: 420, vx: 700, vy: 0,
    radius: 5, damage: 30, maxLife: 1, pierceLeft: 0, color: '#38bdf8',
  });
  frontalShot.prevX = 580;
  frontalShot.prevY = 420;
  assert.equal(checkFrontalShieldReflection(world, over, frontalShot), true, 'Frontal shot must reflect');

  const rearShot = world.spawnProjectile({
    owner: 'player', kind: 'bolt', x: 665, y: 420, vx: -700, vy: 0,
    radius: 5, damage: 30, maxLife: 1, pierceLeft: 0, color: '#38bdf8',
  });
  rearShot.prevX = 700;
  rearShot.prevY = 420;
  assert.equal(checkFrontalShieldReflection(world, over, rearShot), false, 'Flank/rear shot must bypass shield');

  assert.equal(breakOverchargeShieldOnCounter(world, over), true, 'Melee/[Q]/[C] counterplay must break shield');
  assert.equal(over.activeAffixState!.activeWindow, 0);

  // Stage 3+ dual pairing rolls compatible classic affix alongside active affix
  const paired = rollStage3PairedClassicAffix(new SeededRng('PAIR03'), 3, 'overcharge_aura');
  assert.ok(paired !== undefined && paired !== 'bastion', 'Stage 3+ dual pairing must pick compatible secondary affix');
});

test('Anti-static 3-level pressure defeats <130px circular micro-strafing, fires Level 2/3 punishments, and tracks co-op independently', () => {
  const world = makeWorld('ANTISTATIC01', 6); // Stage 2
  const roster: SquadSeat[] = [
    { slot: 0, name: 'P1', appearance: world.appearance },
    { slot: 1, name: 'P2', appearance: world.appearance },
  ];
  world.squadRoster = roster;
  world.resetRun('ANTISTATIC01', false, 6);
  const p1 = world.players[0];
  const p2 = world.players[1];
  const cx = world.room.width * 0.5;
  const cy = world.room.height * 0.5;

  // P1 micro-strafes in a tight 45px-radius circle (diameter 90px < 130px) while P2 genuinely relocates across the room
  for (let tick = 0; tick < 210; tick++) {
    world.roomElapsedTime += DT;
    const ang = tick * 0.14;
    p1.x = cx + Math.cos(ang) * 45;
    p1.y = cy + Math.sin(ang) * 45;
    const p2Ang = tick * 0.015;
    p2.x = cx + Math.cos(p2Ang) * 340;
    p2.y = cy + Math.sin(p2Ang) * 220;
    updateAntiStaticForPlayer(world, p1, DT, true);
    updateAntiStaticForPlayer(world, p2, DT, true);
  }

  assert.ok(p1.pressureLevel >= ANTI_STATIC_CONFIG.level2Threshold, `Micro-strafing must escalate pressure >= 0.75, got ${p1.pressureLevel}`);
  assert.ok(getAntiStaticTier(p1, 2) >= 2, 'Micro-strafing player must reach Level 2+');
  assert.ok(
    world.mortarTelegraphs.length > 0 || world.bossBeams.length > 0,
    'Level 2/3 anti-static must trigger roster-independent spatial punishment',
  );
  assert.ok(p2.pressureLevel < 0.25, `Actively relocating teammate must stay low pressure, got ${p2.pressureLevel}`);

  // Push P1 to Level 3 (1.0 in Stage 2) and verify twin scissor punishment
  world.mortarTelegraphs = [];
  p1.pressureLevel = 1.0;
  p1.antiStaticStrikeCd = 0;
  updateAntiStaticForPlayer(world, p1, DT, true);
  assert.equal(getAntiStaticTier(p1, 2), 3);
  assert.equal(world.mortarTelegraphs.length, 2, 'Level 3 anti-static must fire twin scissor punishment');
});

test('New enemy archetypes (aegis_warden, rift_weaver, harrier) and Tactical Encounter Director roles/anti-repeat/geometry', () => {
  // Progressive unlocks: Stage 1 Room 1 has 5 core archetypes; Stage 1 Room 2 adds lancer/blinker/bulwark;
  // Stage 1 Rooms 3-4 unlock aegis_warden, rift_weaver, harrier; Stage 2+ unlocks full 12-archetype roster
  const s1r1Pool = getStageUnlockedArchetypes(1, 1);
  const s1r2Pool = getStageUnlockedArchetypes(1, 2);
  const s1r3Pool = getStageUnlockedArchetypes(1, 3);
  const s2Pool = getStageUnlockedArchetypes(2, 6);
  const s3Pool = getStageUnlockedArchetypes(3, 11);
  assert.equal(s1r1Pool.includes('aegis_warden'), false);
  assert.equal(s1r2Pool.includes('lancer') && s1r2Pool.includes('blinker'), true);
  assert.equal(s1r3Pool.includes('aegis_warden') && s1r3Pool.includes('rift_weaver') && s1r3Pool.includes('harrier'), true);
  assert.equal(s2Pool.includes('mortar') && s2Pool.includes('harrier'), true);
  assert.equal(s3Pool.length, 12);

  // Director never repeats consecutive encounter categories across 10 rooms
  const rng = new SeededRng('DIR01');
  let prev: string | undefined;
  for (let r = 0; r < 10; r++) {
    const bp = selectTacticalEncounterCategory(rng, 3, prev);
    assert.notEqual(bp.id, prev, 'Consecutive rooms must not repeat the same encounter category');
    prev = bp.id;
    const squad = composeTacticalSquad(rng, 3, 11 + r, 'tech', 7, bp);
    assert.equal(squad.length, 7);
    const mortarCount = squad.filter((a) => a === 'mortar').length;
    assert.ok(mortarCount <= 2, 'Director fairness limits must cap mortars per room');
  }

  // Geometry-aware spawns place artillery farther from playerSpawn than skirmishers/anchors
  const wGeom = makeWorld('GEOM01', 11);
  const spawns = assignGeometryAwareSpawns(wGeom.room, ['sniper', 'mortar', 'aegis_warden', 'harrier']);
  assert.equal(spawns.length, 4);

  // Determinism & finite simulation of all 3 new archetypes
  const runNewArchSim = (seed: string) => {
    const w = makeWorld(seed, 11);
    w.player.invulnTimer = 999;
    w.enemies = [
      createEnemy(w.allocId(), 'aegis_warden', { x: 520, y: 400 }, 11, w.rng),
      createEnemy(w.allocId(), 'rift_weaver', { x: 880, y: 400 }, 11, w.rng),
      createEnemy(w.allocId(), 'harrier', { x: 700, y: 240 }, 11, w.rng),
    ];
    const input = new InputManager();
    for (let t = 0; t < 180; t++) {
      w.roomElapsedTime += DT;
      updateEnemyAISystem(w, input.pointer, DT, false);
      updateCollisionSystem(w, DT);
    }
    return w.enemies.map((e) => ({ id: e.id, arch: e.archetype, x: Math.round(e.x), y: Math.round(e.y) }));
  };
  const simA = runNewArchSim('NEWARCH_DET');
  const simB = runNewArchSim('NEWARCH_DET');
  assert.deepEqual(simA, simB, 'All 3 new enemy archetypes must simulate deterministically');
  for (const row of simA) {
    assert.ok(Number.isFinite(row.x) && Number.isFinite(row.y));
  }
});
