/**
 * Counterplay & combat-rule hooks for the 6 High-Verb Archetypes and Rule-Altering Elite Affixes:
 * - `aegis_lancer`: 140° frontal shield block (metallic clang) + Parry-shatter (3.0s) + Fracture
 * - `rift_siphon`: T3 channel interrupt (heavy hit, melee finisher, Fracture) + 30% ally DR & haste
 * - `cinder_mortar`: Parry reflection of parabolic T2 shells back at enemies for full impact
 * - `phase_stalker`: Parry 2nd (T2) slash -> +50% damage exposed (2.0s) + Dash cooldown reset
 * - `null_sentinel`: Expanding dash-throughable rings (0 HP damage, -MP, +25% trigger heat)
 * - `volatile_husk`: 0.75s primed T2 blast with real friendly fire (damages enemies, shatters shields, interrupts T3)
 * - `rotating_aegis`: 2 orbiting plates blocking standard shots (defeated by timing gaps, pierce, or melee)
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { EnemyEntity, PlayerEntity, ProjectileEntity } from '../../core/types';
import type { World } from '../../core/World';
import { finalizeEnemyDeath } from '../../core/world/worldEnemyDeath';
import { RULE_ELITE_AFFIX_PARAMS } from '../../data/eliteAffixes';
import { NEW_ARCHETYPE_PARAMS } from '../../data/enemyArchetypesNew';
import { TELEGRAPH_FAIRNESS } from '../../data/telegraphRules';
import { onMeleeDeflectRelics } from '../relicMobilityHooks';
import { spawnStatusZoneCapped } from '../RelicSystem';
import { onClassSkillMeleeOrParry } from '../skills/skillCombatHooks';
import { onSynergyParrySuccess } from '../synergyCombatHooks';
import { isEnemyChannelingT3, tryInterruptEnemyChannel } from '../telegraphSystem';
import { hitSquadAllyInCircle } from '../squadAllyWounds';
import { markEnemyDisplaced } from '../systemicInterconnect';
import { damageRegionSecretWallInBlast } from '../worldRegionCollision';
import { cutCorpsesInBlast } from '../corpseRising';
import { isEnemySurrendered } from '../mareaMorale';
import { PARRY_CONFIG } from '../weapons/combatCommitmentAndParry';
import { normalizeAngleDiff } from '../weapons/weaponBallistics';
import { capWeaponCooldown } from '../weapons/weaponStats';
import { releaseAttackToken } from './enemyAITactics';

/**
 * Checks whether a player projectile is blocked by:
 * 1) `aegis_lancer` 140° frontal directional shield (unless shattered), OR
 * 2) `rotating_aegis` 2 orbiting shield plates (bypassed by pierce or melee `slash_wave`).
 */
export function checkNewArchetypeOrAffixShieldBlock(
  world: World,
  enemy: EnemyEntity,
  proj: ProjectileEntity,
): boolean {
  if (proj.owner !== 'player') return false;
  if (proj.kind === 'slash_wave') return false; // Melee slash waves bypass projectile shields

  // Phased Phase Stalker is intangible during its 0.55s phase-out
  if (enemy.archetype === 'phase_stalker' && (enemy.verbState?.phasedTimer ?? 0) > 0) {
    return false;
  }

  const impactFromAng = Math.atan2(proj.prevY - enemy.y, proj.prevX - enemy.x);

  // 1. Aegis Lancer 140° frontal directional shield (active unless shattered or stunned)
  if (enemy.archetype === 'aegis_lancer' && !enemy.shieldDropped && (enemy.verbState?.shieldBrokenTimer ?? 0) <= 0 && (enemy.stunTimer ?? 0) <= 0) {
    const facing = enemy.verbState?.shieldFacingAngle ?? enemy.angle;
    if (Math.abs(normalizeAngleDiff(impactFromAng, facing)) <= NEW_ARCHETYPE_PARAMS.aegisLancer.shieldHalfAngleRad) {
      world.spawnDirectionalParticles(proj.x, proj.y, Math.cos(impactFromAng), Math.sin(impactFromAng), '#fbbf24', 7, 210);
      world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, 'CLANG · FLANQUEA', '#38bdf8', 'damage', 0.84);
      world.bus.emit('shieldClanged', { enemyId: enemy.id, x: proj.x, y: proj.y });
      if (enemy.duel) enemy.duel.provoked = true;
      return true;
    }
  }

  // 2. Rotating Aegis 2 orbiting plates (defeated by timing gaps, pierce > 0, or melee)
  if (enemy.ruleAffixes?.includes('rotating_aegis') && proj.pierceLeft <= 0) {
    const baseAngle = enemy.verbState?.aegisOrbitAngle ?? 0;
    const plateHalf = RULE_ELITE_AFFIX_PARAMS.rotatingAegis.plateArcHalfRad;
    const hitPlate1 = Math.abs(normalizeAngleDiff(impactFromAng, baseAngle)) <= plateHalf;
    const hitPlate2 = Math.abs(normalizeAngleDiff(impactFromAng, baseAngle + Math.PI)) <= plateHalf;
    if (hitPlate1 || hitPlate2) {
      world.spawnDirectionalParticles(proj.x, proj.y, Math.cos(impactFromAng), Math.sin(impactFromAng), '#fbbf24', 6, 195);
      world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 16, '⛨ PLACA BLOQUEA', '#fbbf24', 'damage', 0.82);
      world.bus.emit('shieldClanged', { enemyId: enemy.id, x: proj.x, y: proj.y });
      return true;
    }
  }

  return false;
}

/** True when `phase_stalker` is currently phased out (0.55s intangible window). */
export function isEnemyPhasedIntangible(enemy: EnemyEntity): boolean {
  return enemy.archetype === 'phase_stalker' && (enemy.verbState?.phasedTimer ?? 0) > 0;
}

/** Multiplier applied to incoming enemy damage from Rift Siphon DR (-30%) and Phase Stalker Exposed (+50%). */
export function getEnemyVerbDamageMultiplier(enemy: EnemyEntity): number {
  let mult = 1.0;
  if ((enemy.verbState?.siphonBuffTimer ?? 0) > 0) {
    mult *= 1 - NEW_ARCHETYPE_PARAMS.riftSiphon.allyDamageReduction;
  }
  if ((enemy.verbState?.exposedTimer ?? 0) > 0) {
    mult *= NEW_ARCHETYPE_PARAMS.phaseStalker.exposedDamageMult;
  }
  return +mult.toFixed(4);
}

/** Attack cadence multiplier from Rift Siphon haste (0.78) and Coordinated Vanguard aura (0.80). */
export function getEnemyVerbCadenceMultiplier(enemy: EnemyEntity): number {
  let mult = 1.0;
  if ((enemy.verbState?.siphonBuffTimer ?? 0) > 0) {
    mult *= NEW_ARCHETYPE_PARAMS.riftSiphon.allyHasteCadenceMult;
  }
  if ((enemy.verbState?.commandAuraBuffTimer ?? 0) > 0) {
    mult *= RULE_ELITE_AFFIX_PARAMS.coordinatedVanguard.cadenceMultiplier;
  }
  return mult;
}

/** Movement speed multiplier from Rift Siphon haste (+25%). */
export function getEnemyVerbSpeedMultiplier(enemy: EnemyEntity): number {
  return (enemy.verbState?.siphonBuffTimer ?? 0) > 0 ? NEW_ARCHETYPE_PARAMS.riftSiphon.allyHasteSpeedMult : 1.0;
}

/** Grants standard Perfect Parry rewards when parrying a melee slash, charge, radial strike, or Death Echo. */
function grantMeleeParrySuccessRewards(
  world: World,
  player: PlayerEntity,
  impactX: number,
  impactY: number,
  resetDashCompletely: boolean,
  callout: string,
): void {
  const rt = world.runtime.parryRuntime[player.slot];
  if (rt) {
    rt.succeeded = true;
    rt.reflectedInWindow += 1;
  }
  world.withPlayer(player, () => {
    world.restoreMana(PARRY_CONFIG.perfectManaGain, true);
    player.parryCooldown = 0;
    player.dashCooldownTimer = resetDashCompletely
      ? 0
      : Math.max(0, player.dashCooldownTimer - PARRY_CONFIG.perfectDashCdCutSec);
    player.meleeCooldownTimer = Math.min(player.meleeCooldownTimer, PARRY_CONFIG.chainMeleeCdCapSec);
    capWeaponCooldown(player, player.activeWeapon, PARRY_CONFIG.chainMeleeCdCapSec);
    player.hyperReflexTimer = Math.max(player.hyperReflexTimer, 0.5);

    world.spawnShockwave(impactX, impactY, 94, '#fef08a', 0.28);
    world.spawnParticles(impactX, impactY, '#fef08a', 14, 250, [2.2, 4.6]);
    world.spawnFloatingText(player.x, player.y - 40, callout, '#fde047', 'callout', 1.15);
    onMeleeDeflectRelics(world, player, 1);
    onClassSkillMeleeOrParry(world, player, 0, 1);
    onSynergyParrySuccess(world, player, rt?.meleeDmg ?? player.stats.meleeDamage);
    world.bus.emit('meleeSwung', { x: player.x, y: player.y, angle: player.aimAngle, hits: 0, deflected: 1 });
  });
}

/**
 * Intercepts parryable enemy T2 attacks (Aegis Lancer charge, Phase Stalker 2nd T2 slash,
 * Gravity Anchor radial T2 slash, Death Echo T2 strike) when the player's parry window is open.
 */
export function tryParryEnemyStrike(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity | null,
  kind: 'aegis_charge' | 'phase_stalker_t2' | 'gravity_radial' | 'death_echo',
  impactX: number,
  impactY: number,
): boolean {
  if ((player.parryWindowTimer ?? 0) <= 0) return false;

  if (kind === 'aegis_charge' && enemy) {
    const cfg = NEW_ARCHETYPE_PARAMS.aegisLancer;
    const vs = (enemy.verbState ??= {});
    vs.shieldBrokenTimer = cfg.shieldBrokenSec;
    enemy.fractureTimer = Math.max(enemy.fractureTimer ?? 0, cfg.parryFractureSec);
    enemy.stunTimer = Math.max(enemy.stunTimer ?? 0, cfg.parryStunSec);
    enemy.attackState = 'recovery';
    enemy.attackTimer = 0.7;
    enemy.isHeavyTelegraph = false;
    enemy.telegraphTier = undefined;
    enemy.vx *= -0.35;
    enemy.vy *= -0.35;
    releaseAttackToken(world, enemy);
    world.bus.emit('shieldBroken', { enemyId: enemy.id, x: enemy.x, y: enemy.y, slot: player.slot });
    grantMeleeParrySuccessRewards(world, player, impactX, impactY, false, enemy.shieldDropped ? '¡PARADO + FRACTURA!' : '¡ESCUDO QUEBRADO + FRACTURA!');
    return true;
  }

  if (kind === 'phase_stalker_t2' && enemy) {
    const cfg = NEW_ARCHETYPE_PARAMS.phaseStalker;
    const vs = (enemy.verbState ??= {});
    vs.exposedTimer = cfg.exposedDurationSec;
    vs.comboStep = 0;
    enemy.stunTimer = Math.max(enemy.stunTimer ?? 0, 0.55);
    enemy.attackState = 'recovery';
    enemy.attackTimer = 0.6;
    enemy.isHeavyTelegraph = false;
    enemy.telegraphTier = undefined;
    releaseAttackToken(world, enemy);
    grantMeleeParrySuccessRewards(world, player, impactX, impactY, true, '¡EXPUESTO +50% · DASH LISTO!');
    return true;
  }

  grantMeleeParrySuccessRewards(
    world,
    player,
    impactX,
    impactY,
    false,
    kind === 'death_echo' ? '¡ECO PARRYADO! +28 MP' : '¡PARRY PERFECTO! +28 MP',
  );
  return true;
}

/**
 * Finds the best enemy target to reflect a Cinder Mortar shell toward (prefers living enemy along aim or nearest).
 */
function findReflectedMortarTargetAngle(world: World, player: PlayerEntity, originX: number, originY: number): number {
  let bestEnemy: EnemyEntity | null = null;
  let bestDist = 760;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.hp <= 0) continue;
    const d = Math.hypot(e.x - originX, e.y - originY);
    if (d < bestDist) {
      bestDist = d;
      bestEnemy = e;
    }
  }
  return bestEnemy ? Math.atan2(bestEnemy.y - originY, bestEnemy.x - originX) : player.aimAngle;
}

/**
 * Handles reflection of a `cinder_mortar` parabolic T2 shell (either mid-flight or inside its landing ring):
 * cancels the hostile mortar telegraph and launches a full-impact reflected shell toward enemies.
 */
export function reflectCinderMortarShell(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
): void {
  const meta = proj.cinderShell;
  if (meta?.mortarId !== undefined) {
    const idx = world.mortarTelegraphs.findIndex((m) => m.id === meta.mortarId);
    if (idx >= 0) world.mortarTelegraphs.splice(idx, 1);
  }
  const reflectAngle = findReflectedMortarTargetAngle(world, player, proj.x, proj.y);
  const reflectedSpeed = 760;
  const fullImpact = NEW_ARCHETYPE_PARAMS.cinderMortar.reflectedShellDamage;

  proj.owner = 'player';
  proj.ownerSlot = player.slot;
  proj.kind = 'bolt';
  proj.parryReflected = true;
  proj.vx = Math.cos(reflectAngle) * reflectedSpeed;
  proj.vy = Math.sin(reflectAngle) * reflectedSpeed;
  proj.damage = fullImpact;
  proj.initialDamage = fullImpact;
  proj.damageAmount = 2;
  proj.isHeavyTelegraph = false;
  proj.splashRadius = NEW_ARCHETYPE_PARAMS.cinderMortar.reflectedSplashRadius;
  proj.explosiveOnHit = true;
  proj.life = 1.4;
  proj.maxLife = 1.4;
  proj.pierceLeft = 0;
  proj.color = '#fde047';
  proj.relicTint = '#fde047';
  proj.hitIds.length = 0;
}

/** Parries an incoming `cinder_mortar` landing zone right before impact when player swings melee/parry inside it. */
export function tryParryIncomingMortarTelegraphs(
  world: World,
  player: PlayerEntity,
  range: number,
): number {
  let parried = 0;
  const maxWin = NEW_ARCHETYPE_PARAMS.cinderMortar.parryLandingWindowSec;
  for (let i = world.mortarTelegraphs.length - 1; i >= 0; i--) {
    const m = world.mortarTelegraphs[i];
    if (!m.parryableShell || m.timer > maxWin) continue;
    const dist = Math.hypot(m.x - player.x, m.y - player.y);
    if (dist > m.radius + range) continue;

    // Cancel any linked in-flight enemy shell projectile
    world.projectiles.forEachActive((p) => {
      if (p.owner === 'enemy' && p.cinderShell?.mortarId === m.id) {
        world.projectiles.release(p);
      }
    });
    world.mortarTelegraphs.splice(i, 1);

    const aimAng = findReflectedMortarTargetAngle(world, player, player.x, player.y);
    const reflected = world.spawnProjectile({
      owner: 'player',
      kind: 'bolt',
      x: player.x + Math.cos(aimAng) * 18,
      y: player.y + Math.sin(aimAng) * 18,
      vx: Math.cos(aimAng) * 780,
      vy: Math.sin(aimAng) * 780,
      radius: 9,
      damage: NEW_ARCHETYPE_PARAMS.cinderMortar.reflectedShellDamage,
      damageAmount: 2,
      splashRadius: NEW_ARCHETYPE_PARAMS.cinderMortar.reflectedSplashRadius,
      explosiveOnHit: true,
      maxLife: 1.4,
      pierceLeft: 0,
      color: '#fde047',
      relicTint: '#fde047',
    });
    reflected.parryReflected = true;
    reflected.cinderShell = {
      targetX: m.x,
      targetY: m.y,
      radius: NEW_ARCHETYPE_PARAMS.cinderMortar.reflectedSplashRadius,
      embersSec: NEW_ARCHETYPE_PARAMS.cinderMortar.emberDurationSec,
    };
    grantMeleeParrySuccessRewards(world, player, m.x, m.y, false, '¡OBÚS DEVUELTO! +28 MP');
    parried += 1;
  }
  return parried;
}

/** Triggers splash damage & player-owned burning embers when a parried Cinder Mortar shell impacts an enemy or wall. */
export function detonateReflectedCinderShell(world: World, proj: ProjectileEntity): void {
  if (!proj.cinderShell || proj.owner !== 'player') return;
  const rad = proj.cinderShell.radius || NEW_ARCHETYPE_PARAMS.cinderMortar.reflectedSplashRadius;
  const dmg = Math.max(NEW_ARCHETYPE_PARAMS.cinderMortar.reflectedShellDamage, proj.damage);
  world.detonateExplosion(proj.x, proj.y, rad, dmg, 0, 'explosive', true);
  spawnStatusZoneCapped(world, {
    kind: 'fire',
    x: proj.x,
    y: proj.y,
    radius: Math.round(rad * 0.8),
    life: proj.cinderShell.embersSec,
    maxLife: proj.cinderShell.embersSec,
    dps: NEW_ARCHETYPE_PARAMS.cinderMortar.emberDps,
    tickAccum: 0,
    ownerSlot: proj.ownerSlot,
  });
}

/** Evaluates T3 channel interruption on incoming enemy damage, melee finishers, or Fracture application. */
export function checkChannelInterruptOnHit(
  world: World,
  attacker: PlayerEntity | null,
  enemy: EnemyEntity,
  finalDamage: number,
  isMeleeFinisher = false,
): boolean {
  if (!isEnemyChannelingT3(enemy)) return false;
  const isHeavyHit = finalDamage >= TELEGRAPH_FAIRNESS.heavyHitInterruptDamageThreshold;
  const hasFracture = (enemy.fractureTimer ?? 0) > 0;
  if (!isHeavyHit && !isMeleeFinisher && !hasFracture) return false;
  const res = tryInterruptEnemyChannel(
    world,
    enemy,
    attacker,
    isMeleeFinisher ? 'melee_finisher' : hasFracture ? 'fracture' : 'heavy_hit',
  );
  return res.interrupted;
}

/**
 * Detonates a Volatile Husk T2 blast with REAL friendly fire:
 * - 2-HP T2 hit to players inside blast radius
 * - Full explosion damage to nearby enemies
 * - Shatters energy shields and `aegis_lancer` frontal directional shields
 * - Interrupts any T3 channel (`rift_siphon`) inside the blast
 */
export function detonateVolatileHuskBlast(world: World, husk: EnemyEntity): void {
  const cfg = NEW_ARCHETYPE_PARAMS.volatileHusk;
  const x = husk.x;
  const y = husk.y;
  const radius = cfg.blastRadiusPx;

  world.bus.emit('explosion', { x, y, radius, kind: 'explosive' });
  world.spawnShockwave(x, y, radius, '#d92638', 0.36);
  world.spawnParticles(x, y, '#f97316', 24, 320, [2.6, 5.8]);
  world.spawnParticles(x, y, '#fde047', 12, 220, [2.0, 4.2]);
  world.addFloorDecal(x, y, 'scorch', '#09090b', Math.min(54, radius * 0.42), 0.56);
  damageRegionSecretWallInBlast(world, x, y, radius, 'explosive');

  // 1. Friendly fire on all OTHER living enemies: damage + shield shatter + channel interrupt
  for (let i = 0; i < world.enemies.length; i++) {
    const ally = world.enemies[i];
    if (ally.id === husk.id || ally.dying || ally.hp <= 0 || isEnemySurrendered(ally)) continue;
    const dx = ally.x - x;
    const dy = ally.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + ally.radius) continue;

    // Shatter energy shields & Aegis Lancer directional frontal shields
    if (ally.shield > 0) {
      ally.shield = 0;
      world.bus.emit('shieldBroken', { enemyId: ally.id, x: ally.x, y: ally.y });
      world.spawnFloatingText(ally.x, ally.y - ally.radius - 16, '¡ESCUDO ROTO!', '#38bdf8', 'damage', 1.05);
    }
    if (ally.archetype === 'aegis_lancer' && !ally.shieldDropped) {
      const avs = (ally.verbState ??= {});
      avs.shieldBrokenTimer = Math.max(avs.shieldBrokenTimer ?? 0, cfg.shieldBreakSec);
      ally.fractureTimer = Math.max(ally.fractureTimer ?? 0, cfg.shieldBreakSec);
      world.bus.emit('shieldBroken', { enemyId: ally.id, x: ally.x, y: ally.y });
      world.spawnFloatingText(ally.x, ally.y - ally.radius - 18, '¡ESCUDO QUEBRADO!', '#fbbf24', 'damage', 1.08);
    }

    // Interrupt active T3 channels (e.g. Rift Siphon)
    if (isEnemyChannelingT3(ally)) {
      tryInterruptEnemyChannel(world, ally, world.player, 'friendly_fire');
    }

    const falloff = Math.max(0.65, 1 - (dist / (radius + ally.radius)) * 0.35);
    const dmg = Math.round(cfg.friendlyFireDamage * falloff);
    const nx = dist > 0.1 ? dx / dist : 1;
    const ny = dist > 0.1 ? dy / dist : 0;
    world.damageEnemy(ally, dmg, nx * 240, ny * 240, false);
    if (!ally.dying) markEnemyDisplaced(world, ally, 'volatile_husk', world.player.slot);
  }
  cutCorpsesInBlast(world, x, y, radius);

  // 2. T2 2-HP threat against players in radius
  for (const victim of world.playersInCircle(x, y, radius + 10)) {
    world.withPlayer(victim, () => world.damagePlayer(2, 'Explosión del Disruptor'));
  }
  hitSquadAllyInCircle(world, x, y, radius + 10, { source: 'enemy', blast: true });

  // 3. Finalize Volatile Husk death cleanly
  if (husk.verbState) {
    husk.verbState.primedBlastTimer = 0;
  }
  husk.hp = 0;
  if (!husk.dying) {
    finalizeEnemyDeath(world, husk, cfg.friendlyFireDamage, 0, -1);
  }
}

/**
 * Advances all active Null Sentinel expanding energy rings:
 * - Zero HP damage
 * - Dash-throughable (`player.dashTimer > 0` passes cleanly with zero penalty)
 * - Drains MP and adds +25% trigger heat on contact with non-dashing players
 */
export function tickNullSentinelRings(world: World, dt: number): void {
  const rings = world.runtime.nullRings;
  if (rings.length === 0) return;
  const cfg = NEW_ARCHETYPE_PARAMS.nullSentinel;

  for (let i = rings.length - 1; i >= 0; i--) {
    const ring = rings[i];
    ring.radius += ring.speed * dt;
    if (ring.radius >= ring.maxRadius) {
      rings.splice(i, 1);
      continue;
    }

    const halfBand = ring.thickness * 0.5;
    for (let pi = 0; pi < world.players.length; pi++) {
      const p = world.players[pi];
      if (p.hp <= 0 || ring.hitSlots.includes(p.slot)) continue;
      const dist = Math.hypot(p.x - ring.x, p.y - ring.y);
      if (Math.abs(dist - ring.radius) <= halfBand + p.radius * 0.65) {
        // Counterplay: Dash passes cleanly through expanding null rings!
        if (p.dashTimer > 0) continue;
        ring.hitSlots.push(p.slot);
        p.mana = Math.max(0, p.mana - cfg.manaDrain);
        p.triggerHeat = Math.min(1, +((p.triggerHeat ?? 0) + cfg.heatAdd).toFixed(4));
        p.lowManaFlashTimer = Math.max(p.lowManaFlashTimer, 0.35);
        world.spawnParticles(p.x, p.y, '#22d3ee', 8, 160, [1.8, 3.6]);
        world.spawnFloatingText(p.x, p.y - 28, `-${cfg.manaDrain} MP · +25% CALOR`, '#6366f1', 'damage', 0.96);
      }
    }
  }
}
