/**
 * Class Passive, Skill Tree & Status Reaction Combat Hooks (Phase 4.5):
 * - Status interactions: Fractura, Quemadura, Sangrado, Marca, Aturdimiento, Escarcha, Veneno
 * - Anti-loop internal cooldown guards (zero infinite cascades)
 * - Strictly respects `balance.ts` soft cap & 14% boss single-hit cap
 * Pure headless TypeScript (zero DOM dependencies).
 */
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { CLASS_MAP, DEFAULT_RPG_CLASS_ID, type RpgClassId } from '../../data/classes';
import { breakOverchargeShieldOnCounter } from '../enemyAI/eliteActiveAffixes';
import { recordCoopThermalSetup } from '../coopSynergyAndRescue';
import { computeClassSkillModifiers, type ClassSkillModifiers } from '../../core/rpg/rpgClasses';

const MAX_REACTION_GOLD_PER_ROOM = 18;

export function getPlayerClassMods(world: World, player: PlayerEntity): ClassSkillModifiers {
  if (player.classSkillMods && player.classSkillMods.classId === (player.classId ?? world.rpgProfile.selectedClassId)) {
    return player.classSkillMods;
  }
  const mods = computeClassSkillModifiers(world.rpgProfile);
  player.classId = mods.classId;
  player.classSkillMods = mods;
  return mods;
}

export function getEffectiveClassSkillCooldown(world: World, player: PlayerEntity): number {
  const mods = getPlayerClassMods(world, player);
  const def = CLASS_MAP[mods.classId] ?? CLASS_MAP[DEFAULT_RPG_CLASS_ID];
  const gearCdr = Math.max(0, player.equipmentMods?.cdrPct ?? 0);
  const totalCdr = Math.min(0.45, mods.classSkillCdPct + gearCdr);
  return Math.max(2.2, +(def.activeSkill.cooldownSec * (1 - totalCdr)).toFixed(2));
}

export function getEffectiveClassSkillManaCost(world: World, player: PlayerEntity): number {
  const mods = getPlayerClassMods(world, player);
  const def = CLASS_MAP[mods.classId] ?? CLASS_MAP[DEFAULT_RPG_CLASS_ID];
  const mult = player.buildSnapshot?.manaCostMult ?? 1;
  return Math.max(8, Math.round(def.activeSkill.manaCost * mult));
}

function triggerPhilosopherTransmute(world: World, player: PlayerEntity, x: number, y: number, mods: ClassSkillModifiers): void {
  if (!mods.flags.has('keystone_philosopher_stone')) return;
  if (world.classRoomGoldTransmuted < MAX_REACTION_GOLD_PER_ROOM) {
    world.classRoomGoldTransmuted += 3;
    world.gold += 3;
    world.spawnFloatingText(x, y - 28, '+3 AU (CRISOL)', '#fde047', 'reward', 0.92);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + world.rngs.combat.range(-0.2, 0.2);
    world.spawnProjectile({
      owner: 'player',
      kind: 'stinger',
      x,
      y,
      vx: Math.cos(a) * 680,
      vy: Math.sin(a) * 680,
      radius: 4.5,
      damage: 18,
      manaRefund: 0,
      maxLife: 0.65,
      pierceLeft: 0,
      relicGen: 1,
      color: '#eab308',
    });
  }
}

/**
 * Computes the bounded outgoing damage multiplier (<= 1.75x) from class statuses
 * (Fracture, Mark, Alchemist Poison, Stasis) and Executioner/Vanguard passives.
 * Consumed by `resolveCombatDamage` Layer 3 BEFORE the 4.2x player soft cap.
 */
export function computeClassSkillDamageMultiplier(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  isCrit: boolean,
): number {
  const mods = getPlayerClassMods(world, player);
  let mult = 1.0;

  // Squad-wide cooperative vulnerability statuses
  if ((enemy.fractureTimer ?? 0) > 0) mult += 0.2;
  if ((enemy.markTimer ?? 0) > 0) mult += 0.14;
  if (enemy.poisonTimer > 0 && mods.classId === 'plague_alchemist') mult += 0.15;
  if (enemy.freezeTimer > 0 && mods.flags.has('chrono_slow_vuln')) mult += 0.16;
  if ((enemy.bleedTimer ?? 0) > 0 && mods.flags.has('stalker_bleed_amp')) mult += 0.15;

  // Executioner Keystone: Final Verdict on marked low-HP targets or crits on marked foes
  if (mods.flags.has('keystone_final_verdict') && (enemy.markTimer ?? 0) > 0) {
    if (isCrit || (!enemy.isBoss && enemy.hp / Math.max(1, enemy.maxHp) <= 0.3)) {
      mult += 0.32;
    }
  }
  if (mods.flags.has('vanguard_ordnance_guard') && (enemy.stunTimer ?? 0) > 0) {
    mult += 0.14;
  }

  return Math.min(1.75, +mult.toFixed(4));
}

export function applyClassSkillDamageModifiers(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  damage: number,
  isCrit: boolean,
): number {
  return Math.max(1, Math.round(damage * computeClassSkillDamageMultiplier(world, player, enemy, isCrit)));
}

/**
 * Fires after an enemy takes damage: applies class passives, status reactions, and Tier-3 keystones
 * with strict internal cooldowns to prevent infinite chains.
 */
export function onClassSkillEnemyHit(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
  isCrit: boolean,
): void {
  const mods = getPlayerClassMods(world, player);
  const canReact = (player.classReactionCdTimer ?? 0) <= 0;
  if ((player.classSkillCooldownTimer ?? 0) > 0 && isCrit) {
    breakOverchargeShieldOnCounter(world, enemy);
  }

  // Consume Stalker predator window & grant ambush momentum on crit
  if (isCrit && mods.classId === 'abyss_stalker') {
    if ((player.predatorBuffTimer ?? 0) > 0) {
      player.predatorBuffTimer = 0;
    }
    if (mods.flags.has('stalker_crit_momentum')) {
      world.restoreMana(12, false);
    }
    if (mods.flags.has('stalker_crit_marks')) {
      enemy.markTimer = Math.max(enemy.markTimer ?? 0, 4.5);
    }
  }

  // Vanguard Breaker / Siege Fracture application
  if (mods.flags.has('vanguard_fracture_apply') && (player.activeWeapon === 'shotgun' || player.activeWeapon === 'rust_cleaver')) {
    enemy.fractureTimer = Math.max(enemy.fractureTimer ?? 0, 3.5);
  }
  if (mods.flags.has('vanguard_sustained_fracture')) {
    enemy.classHeavyHits = (enemy.classHeavyHits ?? 0) + 1;
    if (enemy.classHeavyHits >= 4) {
      enemy.classHeavyHits = 0;
      enemy.fractureTimer = Math.max(enemy.fractureTimer ?? 0, 3.5);
    }
  }
  if (mods.flags.has('vanguard_heavy_siphon') && ((enemy.fractureTimer ?? 0) > 0 || (enemy.stunTimer ?? 0) > 0)) {
    world.restoreMana(6, false);
  }

  // Alchemist Acid Erosion: poison applies Fracture & melts enemy shields faster
  if (mods.flags.has('alchemist_acid_fracture') && enemy.poisonTimer > 0) {
    enemy.fractureTimer = Math.max(enemy.fractureTimer ?? 0, 3.2);
    if (enemy.shield > 0) enemy.shield = Math.max(0, enemy.shield - Math.round(finalDamage * 0.6));
  }

  // Acolyte passive: Arcane Resonance MP refund + Pyro Burn CDR
  if (mods.classId === 'sigil_acolyte' && (enemy.freezeTimer > 0 || (enemy.burnTimer ?? 0) > 0 || enemy.poisonTimer > 0)) {
    world.restoreMana(4, false);
    if (mods.flags.has('acolyte_burn_cdr') && (enemy.burnTimer ?? 0) > 0 && canReact) {
      player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - 0.35);
    }
  }

  // --- EMERGENT STATUS REACTIONS & TIER-3 KEYSTONES (COOLDOWN-GATED) ---
  if (!canReact || enemy.dying) return;

  // 1. Breaker Keystone: Fractura + Aturdido -> Ruptura Sísmica
  if (mods.flags.has('keystone_tectonic_fault') && (enemy.fractureTimer ?? 0) > 0 && ((enemy.stunTimer ?? 0) > 0 || finalDamage >= 45)) {
    player.classReactionCdTimer = 0.6;
    player.meleeCooldownTimer = 0;
    world.spawnShockwave(enemy.x, enemy.y, 155, '#f97316', 0.34);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, '¡RUPTURA SÍSMICA!', '#fb923c', 'callout', 1.12);
    for (const other of world.enemies) {
      if (other.dying || other.id === enemy.id) continue;
      if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 155 + other.radius) {
        other.fractureTimer = Math.max(other.fractureTimer ?? 0, 3.5);
        world.damageEnemy(other, 34, 0, 0, false);
      }
    }
    return;
  }

  // 2. Cryo-Arcane Keystone: Escarcha + Crítico/Pesado -> Estallido Glacial
  if (mods.flags.has('keystone_frost_shatter') && enemy.freezeTimer > 0 && (isCrit || finalDamage >= 42) && (enemy.shatterCdTimer ?? 0) <= 0) {
    player.classReactionCdTimer = 0.45;
    enemy.shatterCdTimer = 1.2;
    world.spawnShockwave(enemy.x, enemy.y, 150, '#38bdf8', 0.34);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, '¡ESTALLIDO GLACIAL!', '#7dd3fc', 'callout', 1.14);
    for (const other of world.enemies) {
      if (other.dying || other.id === enemy.id) continue;
      if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 150 + other.radius) {
        other.freezeTimer = Math.max(other.freezeTimer, 2.2);
        world.damageEnemy(other, 38, 0, 0, false);
      }
    }
    triggerPhilosopherTransmute(world, player, enemy.x, enemy.y, mods);
    return;
  }

  // 3. Pyromancer Keystone: Quemadura + Eléctrico/Crítico -> Reacción Termovoltaica
  if (mods.flags.has('keystone_chain_combustion') && (enemy.burnTimer ?? 0) > 0 && (player.activeWeapon === 'plasma' || player.activeWeapon === 'tesla_staff' || isCrit)) {
    player.classReactionCdTimer = 0.38;
    enemy.burnTimer = 0;
    world.spawnShockwave(enemy.x, enemy.y, 135, '#fb923c', 0.32);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, '¡TERMOVOLTAICA!', '#fde047', 'callout', 1.14);
    for (const other of world.enemies) {
      if (other.dying || other.id === enemy.id) continue;
      if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 135 + other.radius) {
        other.burnTimer = Math.max(other.burnTimer ?? 0, 3.6);
        world.damageEnemy(other, 40, 0, 0, false);
      }
    }
    return;
  }

  // 4. Blight Keystone: Veneno + Fractura -> Ruptura Corrosiva
  if (mods.flags.has('keystone_catalytic_pandemic') && enemy.poisonTimer > 0 && (enemy.fractureTimer ?? 0) > 0) {
    player.classReactionCdTimer = 0.52;
    world.spawnShockwave(enemy.x, enemy.y, 145, '#84cc16', 0.34);
    world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, '¡RUPTURA CORROSIVA!', '#a3e635', 'callout', 1.12);
    for (const other of world.enemies) {
      if (other.dying || other.id === enemy.id) continue;
      if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 145 + other.radius) {
        other.poisonTimer = Math.max(other.poisonTimer, 3.6);
        world.damageEnemy(other, 34, 0, 0, false);
      }
    }
    triggerPhilosopherTransmute(world, player, enemy.x, enemy.y, mods);
    return;
  }

  // 5. Voltaic Weaver & Perpetual Orbit proc counters
  if (mods.flags.has('keystone_smart_storm') || mods.flags.has('keystone_perpetual_orbit')) {
    player.classProcCounter = (player.classProcCounter ?? 0) + 1;
    const threshold = mods.flags.has('keystone_smart_storm') ? 3 : 5;
    if (player.classProcCounter >= threshold) {
      player.classProcCounter = 0;
      player.classReactionCdTimer = 0.8;
      player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - 1.1);
      world.chainArcs.push({
        x1: player.x,
        y1: player.y,
        x2: enemy.x,
        y2: enemy.y,
        life: 0.25,
        maxLife: 0.25,
        color: mods.flags.has('keystone_smart_storm') ? '#c084fc' : '#22d3ee',
        width: 3.6,
      });
      world.spawnFloatingText(enemy.x, enemy.y - enemy.radius - 18, mods.flags.has('keystone_smart_storm') ? '¡TORMENTA!' : '¡ÓRBITA!', '#22d3ee', 'callout', 1.06);
      if (!enemy.dying && enemy.hp > 0) {
        world.damageEnemy(enemy, 32, 0, 0, false);
      }
    }
  }
}

export function onClassSkillEnemyKilled(world: World, player: PlayerEntity, enemy: EnemyEntity): void {
  const mods = getPlayerClassMods(world, player);

  if ((enemy.bleedTimer ?? 0) > 0 && mods.flags.has('stalker_bleed_amp')) {
    world.restoreMana(14, false);
  }
  if ((enemy.burnTimer ?? 0) > 0 && mods.flags.has('acolyte_ember_spread')) {
    let spread = 2;
    for (const other of world.enemies) {
      if (spread <= 0 || other.dying || other.id === enemy.id) continue;
      if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 145 + other.radius) {
        other.burnTimer = Math.max(other.burnTimer ?? 0, 3.6);
        recordCoopThermalSetup(world, player, other);
        spread -= 1;
      }
    }
  }
  if (enemy.poisonTimer > 0 && (mods.classId === 'plague_alchemist' || mods.flags.has('alchemist_virulent_spread'))) {
    const rad = mods.flags.has('alchemist_virulent_spread') ? 120 : 82;
    world.spawnShockwave(enemy.x, enemy.y, rad, '#84cc16', 0.28);
    for (const other of world.enemies) {
      if (other.dying || other.id === enemy.id) continue;
      if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= rad + other.radius) {
        other.poisonTimer = Math.max(other.poisonTimer, 3.2);
      }
    }
  }
  if (mods.flags.has('keystone_final_verdict') && (enemy.markTimer ?? 0) > 0) {
    let best: EnemyEntity | null = null;
    for (const other of world.enemies) {
      if (other.dying || other.id === enemy.id) continue;
      if (!best || other.hp > best.hp) best = other;
    }
    if (best) best.markTimer = Math.max(best.markTimer ?? 0, 5.0);
  }
}

/** Absorbs incoming player damage with active Class Shield Charges (Escudo Férreo / Panacea / Hemático). */
export function onClassSkillPlayerDamageAbsorb(world: World, player: PlayerEntity): boolean {
  if ((player.classShieldCharges ?? 0) <= 0) return false;
  player.classShieldCharges = Math.max(0, (player.classShieldCharges ?? 0) - 1);
  player.invulnTimer = Math.max(player.invulnTimer, 0.55);
  world.spawnShockwave(player.x, player.y, 92, '#fbbf24', 0.28);
  world.spawnFloatingText(player.x, player.y - 30, '¡ESCUDO ABSORBIDO!', '#fde047', 'callout', 1.05);

  const mods = getPlayerClassMods(world, player);
  if (mods.flags.has('keystone_retribution_wall')) {
    world.spawnShockwave(player.x, player.y, 170, '#f59e0b', 0.34);
    world.spawnFloatingText(player.x, player.y - 48, '¡REPRESALIA SÍSMICA!', '#fbbf24', 'callout', 1.12);
    for (const e of world.enemies) {
      if (e.dying) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= 170 + e.radius) {
        e.stunTimer = Math.max(e.stunTimer ?? 0, 1.0);
        e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.8);
        world.damageEnemy(e, 46, 0, 0, false);
      }
    }
  }
  return true;
}

export function onClassSkillPlayerDash(world: World, player: PlayerEntity, dirX: number, dirY: number): void {
  const mods = getPlayerClassMods(world, player);

  if (mods.classId === 'iron_vanguard') {
    world.spawnShockwave(player.x, player.y, 115, '#f59e0b', 0.26);
    for (const e of world.enemies) {
      if (e.dying) continue;
      const dist = Math.hypot(e.x - player.x, e.y - player.y);
      if (dist <= 115 + e.radius) {
        e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.0);
        world.damageEnemy(e, 18, dirX * 260, dirY * 260, false);
      }
    }
  } else if (mods.classId === 'abyss_stalker') {
    player.predatorBuffTimer = 2.4;
    if (mods.flags.has('stalker_dash_echo')) {
      world.spawnShockwave(player.x, player.y, 88, '#38bdf8', 0.24);
      for (const e of world.enemies) {
        if (e.dying) continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) <= 88 + e.radius) {
          e.bleedTimer = Math.max(e.bleedTimer ?? 0, 3.5);
          world.damageEnemy(e, 30, 0, 0, false);
        }
      }
    }
  } else if (mods.flags.has('alchemist_dash_vial')) {
    world.spawnShockwave(player.x, player.y, 95, '#84cc16', 0.28);
    for (const e of world.enemies) {
      if (e.dying) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= 95 + e.radius) {
        e.poisonTimer = Math.max(e.poisonTimer, 3.4);
        world.damageEnemy(e, 24, 0, 0, false);
      }
    }
  } else if (mods.flags.has('chrono_dash_reflex')) {
    player.hyperReflexTimer = Math.max(player.hyperReflexTimer, 1.1);
    world.restoreMana(14, false);
  }
}

export function onClassSkillMeleeOrParry(
  world: World,
  player: PlayerEntity,
  hits: number,
  deflected: number,
): void {
  const mods = getPlayerClassMods(world, player);
  if (hits > 0 && (mods.classId === 'iron_vanguard' || mods.flags.has('vanguard_fracture_apply'))) {
    for (const e of world.enemies) {
      if (e.dying) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= player.stats.meleeRange + e.radius + 16) {
        e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.5);
      }
    }
  }
  if (deflected > 0 && mods.flags.has('vanguard_parry_shield')) {
    world.restoreMana(14, false);
    player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - 1.0);
    player.classShieldCharges = Math.min(2, (player.classShieldCharges ?? 0) + 1);
    if (mods.flags.has('keystone_retribution_wall')) {
      world.spawnShockwave(player.x, player.y, 165, '#fbbf24', 0.3);
      for (const e of world.enemies) {
        if (!e.dying && Math.hypot(e.x - player.x, e.y - player.y) <= 165 + e.radius) {
          e.stunTimer = Math.max(e.stunTimer ?? 0, 0.9);
          e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.5);
          world.damageEnemy(e, 38, 0, 0, false);
        }
      }
    }
  }
}

/** Connects Pulso [C] with Class Skills [Q] and team synergies without replacing either ability. */
export function onClassSkillPulseSynergy(world: World, player: PlayerEntity): void {
  const mods = getPlayerClassMods(world, player);
  if (mods.flags.has('vanguard_ally_bulwark')) {
    for (const ally of world.playersInCircle(player.x, player.y, 230)) {
      ally.invulnTimer = Math.max(ally.invulnTimer, 0.5);
      ally.classShieldCharges = Math.min(2, (ally.classShieldCharges ?? 0) + 1);
    }
  }
  if (mods.flags.has('acolyte_glacial_pulse')) {
    for (const e of world.enemies) {
      if (!e.dying && Math.hypot(e.x - player.x, e.y - player.y) <= 230 + e.radius) {
        e.freezeTimer = Math.max(e.freezeTimer, 2.4);
      }
    }
  }
  if (mods.flags.has('alchemist_cleanse_pulse')) {
    for (const ally of world.playersInCircle(player.x, player.y, 240)) {
      ally.freezeTimer = 0;
      ally.poisonTimer = 0;
    }
  }
  if (mods.flags.has('keystone_hematic_verdict')) {
    const riskScale = 1 + (1 - player.hp / Math.max(1, player.maxHp)) * 0.85;
    for (const e of world.enemies) {
      if (!e.dying && (e.bleedTimer ?? 0) > 0 && Math.hypot(e.x - player.x, e.y - player.y) <= 240 + e.radius) {
        e.bleedTimer = 0;
        world.damageEnemy(e, Math.round(48 * riskScale), 0, 0, false);
        world.spawnFloatingText(e.x, e.y - e.radius - 16, '¡JUICIO HEMÁTICO!', '#fbbf24', 'callout', 1.1);
      }
    }
  }
  // Nexus Convergence / Chronal Collapse: Pulso triggers active Chrono zones
  for (const z of world.classSkillZones) {
    if (z.kind === 'stasis_dome' && (mods.flags.has('keystone_nexus_convergence') || mods.flags.has('keystone_chronal_collapse'))) {
      world.spawnShockwave(z.x, z.y, z.radius + 25, '#22d3ee', 0.34);
      for (const e of world.enemies) {
        if (!e.dying && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
          world.damageEnemy(e, 36, (z.x - e.x) * 1.4, (z.y - e.y) * 1.4, false);
        }
      }
    }
  }
}
