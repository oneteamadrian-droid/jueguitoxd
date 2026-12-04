/**
 * Active Class Skill [Q] Execution & Runtime Simulation (Phase 4.5):
 * Executes Level-1 [Q] abilities for all 5 classes with full `active_mod` and `keystone` support,
 * deterministic with SeededRng, co-op compatible, and headless-safe.
 */
import { ARENA_CONFIG } from '../../core/config';
import type { ClassSkillZoneEntity, EnemyEntity, PlayerEntity } from '../../core/types';
import { clampEntityToArena, type World } from '../../core/World';
import { CLASS_MAP } from '../../data/classes';
import {
  getEffectiveClassSkillCooldown,
  getEffectiveClassSkillManaCost,
  getPlayerClassMods,
} from './skillCombatHooks';

const MAX_CLASS_ZONES = 8;

function clampTarget(world: World, x: number, y: number): { x: number; y: number } {
  const m = ARENA_CONFIG.wallThickness + 28;
  return {
    x: Math.max(m, Math.min(world.room.width - m, x)),
    y: Math.max(m, Math.min(world.room.height - m, y)),
  };
}

function pushClassZone(world: World, zone: Omit<ClassSkillZoneEntity, 'id'>): ClassSkillZoneEntity {
  if (world.classSkillZones.length >= MAX_CLASS_ZONES) {
    world.classSkillZones.shift();
  }
  const ent: ClassSkillZoneEntity = { id: world.allocId(), ...zone };
  world.classSkillZones.push(ent);
  return ent;
}

function resolveAimTarget(world: World, player: PlayerEntity, maxRange: number, aimX?: number, aimY?: number): { x: number; y: number } {
  let tx = aimX !== undefined && Number.isFinite(aimX) ? aimX : player.x + Math.cos(player.aimAngle) * Math.min(180, maxRange);
  let ty = aimY !== undefined && Number.isFinite(aimY) ? aimY : player.y + Math.sin(player.aimAngle) * Math.min(180, maxRange);
  const dx = tx - player.x;
  const dy = ty - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist > maxRange) {
    tx = player.x + (dx / dist) * maxRange;
    ty = player.y + (dy / dist) * maxRange;
  }
  return clampTarget(world, tx, ty);
}

/**
 * Executes the active Class Skill [Q] for `world.player`.
 * Validates alive state, cooldown, and MP cost; returns true if cast succeeded.
 */
export function executeClassActiveSkill(
  world: World,
  aimWorldX?: number,
  aimWorldY?: number,
): boolean {
  const player = world.player;
  if (player.hp <= 0 || (player.classSkillCooldownTimer ?? 0) > 0) return false;

  const mods = getPlayerClassMods(world, player);
  const classDef = CLASS_MAP[mods.classId];
  const manaCost = getEffectiveClassSkillManaCost(world, player);
  if (!world.spendMana(manaCost)) {
    return false;
  }

  const cd = getEffectiveClassSkillCooldown(world, player);
  player.classSkillCooldownTimer = cd;
  player.squashX = 1.22;
  player.squashY = 0.82;

  const elemScale = 1 + (player.buildSnapshot?.elementalPotencyPct ?? 0) + (mods.flags.has('acolyte_mana_overflow') && player.mana >= player.maxMana * 0.65 ? 0.18 : 0);
  const overflowRadMult = mods.flags.has('acolyte_mana_overflow') && player.mana >= player.maxMana * 0.65 ? 1.22 : 1.0;

  world.spawnFloatingText(player.x, player.y - 38, `¡${classDef.activeSkill.name.toUpperCase()}!`, classDef.activeSkill.accentColor, 1.12);

  // ---------------- 1. IRON VANGUARD: ÉGIDA SÍSMICA ----------------
  if (mods.classId === 'iron_vanguard') {
    const radius = Math.round(190 * overflowRadMult);
    const dmg = Math.round(44 * (1 + mods.meleeDamagePct));
    player.aegisReflectTimer = mods.flags.has('q_vanguard_reflect') ? 0.75 : 0.45;
    player.classShieldCharges = Math.min(2, (player.classShieldCharges ?? 0) + 1);
    world.spawnShockwave(player.x, player.y, radius, '#f59e0b', 0.36);
    world.spawnParticles(player.x, player.y, '#fbbf24', 22, 300, [2.4, 5.2]);

    for (const e of world.enemies) {
      if (e.dying) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius + e.radius) {
        const nx = dist > 0.1 ? dx / dist : 0;
        const ny = dist > 0.1 ? dy / dist : -1;
        e.stunTimer = Math.max(e.stunTimer ?? 0, 1.1);
        e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.8);
        if (mods.flags.has('q_vanguard_molten_ring')) {
          e.shield = 0;
          e.burnTimer = Math.max(e.burnTimer ?? 0, 4.0);
        }
        world.damageEnemy(e, dmg, nx * 360, ny * 360, false);
      }
    }

    if (mods.flags.has('vanguard_ally_bulwark')) {
      for (const ally of world.playersInCircle(player.x, player.y, radius + 40)) {
        if (ally.slot !== player.slot) {
          ally.invulnTimer = Math.max(ally.invulnTimer, 0.6);
          ally.classShieldCharges = Math.min(2, (ally.classShieldCharges ?? 0) + 1);
        }
      }
    }

    if (mods.flags.has('q_vanguard_molten_ring') && world.statusZones.length < 10) {
      world.statusZones.push({
        id: world.allocId(),
        kind: 'fire',
        x: player.x,
        y: player.y,
        radius: 135,
        life: 3.8,
        maxLife: 3.8,
        dps: 26,
        tickAccum: 0,
        ownerSlot: player.slot,
      });
    }

    if (mods.flags.has('q_vanguard_siege_turret')) {
      const ownTurrets = world.turrets.filter((t) => t.ownerSlot === player.slot);
      if (ownTurrets.length < 2) {
        const pt = clampTarget(world, player.x + Math.cos(player.aimAngle) * 52, player.y + Math.sin(player.aimAngle) * 52);
        world.turrets.push({
          id: world.allocId(),
          ownerSlot: player.slot,
          weaponId: 'shotgun',
          x: pt.x,
          y: pt.y,
          aimAngle: player.aimAngle,
          life: 9.0 * (1 + mods.turretLifePct),
          maxLife: 9.0 * (1 + mods.turretLifePct),
          fireCooldown: 0.25,
          fireInterval: Math.max(0.28, 0.52 / (1 + mods.turretFireRatePct)),
          damage: 24,
          color: '#f59e0b',
        });
      }
    }

    if (mods.flags.has('keystone_siege_salvo')) {
      const target = world.enemies.find((e) => !e.dying && ((e.fractureTimer ?? 0) > 0 || (e.stunTimer ?? 0) > 0)) ?? world.enemies.find((e) => !e.dying);
      if (target) {
        for (const t of world.turrets) {
          if (t.ownerSlot !== player.slot) continue;
          const ang = Math.atan2(target.y - t.y, target.x - t.x);
          world.spawnProjectile({
            owner: 'player',
            kind: 'rocket',
            x: t.x,
            y: t.y,
            vx: Math.cos(ang) * 540,
            vy: Math.sin(ang) * 540,
            radius: 7,
            damage: 44,
            splashRadius: 92,
            selfDamage: 0,
            maxLife: 1.4,
            pierceLeft: 0,
            relicGen: 1,
            color: '#f97316',
          });
        }
      }
    }

    world.bus.emit('abilityUsed', { x: player.x, y: player.y, converted: 1 });
    return true;
  }

  // ---------------- 2. SIGIL ACOLYTE: SELLO DE CONVERGENCIA ----------------
  if (mods.classId === 'sigil_acolyte') {
    const pt = resolveAimTarget(world, player, 280, aimWorldX, aimWorldY);
    const radius = Math.round(135 * overflowRadMult);
    const dmg = Math.round(56 * elemScale);
    const flagArr = [...mods.flags];

    pushClassZone(world, {
      kind: 'convergence_seal',
      ownerSlot: player.slot,
      x: pt.x,
      y: pt.y,
      radius,
      timer: 0.45,
      maxTimer: 0.45,
      color: '#c084fc',
      secondaryColor: '#38bdf8',
      damage: dmg,
      flags: flagArr,
    });

    if (mods.flags.has('q_acolyte_double_pyre')) {
      const pt2 = clampTarget(world, pt.x + Math.cos(player.aimAngle + 1.2) * 78, pt.y + Math.sin(player.aimAngle + 1.2) * 78);
      pushClassZone(world, {
        kind: 'pyre_seal',
        ownerSlot: player.slot,
        x: pt2.x,
        y: pt2.y,
        radius: Math.round(radius * 0.88),
        timer: 0.55,
        maxTimer: 0.55,
        color: '#f97316',
        secondaryColor: '#fde047',
        damage: Math.round(dmg * 0.85),
        flags: flagArr,
      });
    }

    world.spawnParticles(pt.x, pt.y, '#c084fc', 16, 180, [2.2, 4.4]);
    world.bus.emit('abilityUsed', { x: pt.x, y: pt.y, converted: 0 });
    return true;
  }

  // ---------------- 3. ABYSS STALKER: PASO DE CUCHILLA ----------------
  if (mods.classId === 'abyss_stalker') {
    const startX = player.x;
    const startY = player.y;
    const dist = 225;
    const rawEnd = clampTarget(world, startX + Math.cos(player.aimAngle) * dist, startY + Math.sin(player.aimAngle) * dist);
    player.x = rawEnd.x;
    player.y = rawEnd.y;
    clampEntityToArena(player, world.room);
    player.invulnTimer = Math.max(player.invulnTimer, 0.3);
    player.predatorBuffTimer = 2.6;

    const dmg = Math.round(52 * (1 + mods.damagePct));
    world.spawnBeamFlash(startX, startY, player.x, player.y, '#38bdf8', 11, 0.22);
    world.spawnSlashEffect(player.x, player.y, player.aimAngle, 92, Math.PI * 0.9, '#38bdf8');

    let hitMarkedOrKilled = false;
    let bleedingHits = 0;
    const dx = player.x - startX;
    const dy = player.y - startY;
    const lenSq = Math.max(1, dx * dx + dy * dy);

    for (const e of world.enemies) {
      if (e.dying) continue;
      const t = Math.max(0, Math.min(1, ((e.x - startX) * dx + (e.y - startY) * dy) / lenSq));
      const nx = startX + t * dx;
      const ny = startY + t * dy;
      if (Math.hypot(e.x - nx, e.y - ny) <= e.radius + 46) {
        const wasMarked = (e.markTimer ?? 0) > 0;
        const wasBleeding = (e.bleedTimer ?? 0) > 0;
        if (wasBleeding) bleedingHits += e.isBoss ? 2 : 1;
        e.bleedTimer = Math.max(e.bleedTimer ?? 0, 4.2);
        e.markTimer = Math.max(e.markTimer ?? 0, 4.5);
        const res = world.damageEnemy(e, dmg, 0, 0, true);
        if (wasMarked || res.killed) hitMarkedOrKilled = true;
      }
    }

    // Delayed slashing echo at midpoint
    pushClassZone(world, {
      kind: 'blade_echo',
      ownerSlot: player.slot,
      x: (startX + player.x) * 0.5,
      y: (startY + player.y) * 0.5,
      radius: 96,
      timer: 0.35,
      maxTimer: 0.35,
      color: '#38bdf8',
      secondaryColor: '#d92638',
      damage: Math.round(dmg * 0.7),
      flags: [...mods.flags],
    });

    if (mods.flags.has('q_stalker_reset_blade') && hitMarkedOrKilled) {
      player.classSkillCooldownTimer = +(cd * 0.55).toFixed(2);
      player.dashCooldownTimer = 0;
      world.spawnFloatingText(player.x, player.y - 54, '¡ECO INCESANTE!', '#38bdf8', 1.0);
    }

    if (mods.flags.has('q_stalker_pierce_lance')) {
      world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: player.x,
        y: player.y,
        vx: Math.cos(player.aimAngle) * 1120,
        vy: Math.sin(player.aimAngle) * 1120,
        radius: 6,
        damage: Math.round(dmg * 1.1),
        manaRefund: 8,
        maxLife: 0.9,
        pierceLeft: 5,
        relicGen: 1,
        color: '#fde047',
      });
    }

    if (mods.flags.has('q_stalker_blood_reap') && bleedingHits >= 2 && (player.bloodReapCdTimer ?? 0) <= 0 && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + 1);
      player.trailHp = Math.max(player.trailHp, player.hp);
      player.bloodReapCdTimer = 10.0;
      world.spawnFloatingText(player.x, player.y - 56, '+1 HP (COSECHA)', '#d92638', 1.05);
    }

    if (mods.flags.has('keystone_echo_chain')) {
      for (const e of world.enemies) {
        if (!e.dying && (e.markTimer ?? 0) > 0 && Math.hypot(e.x - player.x, e.y - player.y) <= 260) {
          world.spawnBeamFlash(player.x, player.y, e.x, e.y, '#d92638', 4, 0.16);
          world.damageEnemy(e, Math.round(dmg * 0.65), 0, 0, true);
        }
      }
    }

    world.bus.emit('abilityUsed', { x: player.x, y: player.y, converted: 0 });
    return true;
  }

  // ---------------- 4. PLAGUE ALCHEMIST: ALAMBIQUE VOLÁTIL ----------------
  if (mods.classId === 'plague_alchemist') {
    const center = resolveAimTarget(world, player, 280, aimWorldX, aimWorldY);
    const points = mods.flags.has('q_alchemist_triple_flask')
      ? [
          center,
          clampTarget(world, center.x + Math.cos(player.aimAngle + 0.7) * 84, center.y + Math.sin(player.aimAngle + 0.7) * 84),
          clampTarget(world, center.x + Math.cos(player.aimAngle - 0.7) * 84, center.y + Math.sin(player.aimAngle - 0.7) * 84),
        ]
      : [center];

    const radius = 145;
    const dmg = Math.round(44 * elemScale);

    for (const pt of points) {
      world.spawnShockwave(pt.x, pt.y, radius, '#84cc16', 0.34);
      world.spawnParticles(pt.x, pt.y, '#a3e635', 18, 240, [2.4, 4.8]);
      pushClassZone(world, {
        kind: 'alchemist_cloud',
        ownerSlot: player.slot,
        x: pt.x,
        y: pt.y,
        radius,
        timer: 4.0,
        maxTimer: 4.0,
        color: '#84cc16',
        secondaryColor: '#2ea893',
        damage: 14,
        flags: [...mods.flags],
        tickAccum: 0,
      });

      for (const e of world.enemies) {
        if (e.dying) continue;
        if (Math.hypot(e.x - pt.x, e.y - pt.y) <= radius + e.radius) {
          const hadStatus = e.freezeTimer > 0 || (e.burnTimer ?? 0) > 0 || e.poisonTimer > 0;
          e.poisonTimer = Math.max(e.poisonTimer, 4.5);
          e.fractureTimer = Math.max(e.fractureTimer ?? 0, 3.2);
          world.damageEnemy(e, dmg, 0, 0, false);
          if (mods.flags.has('q_alchemist_detonate_all') && hadStatus) {
            world.triggerElementalReaction(e, e.freezeTimer > 0 ? 'thermal_shock' : 'acid_burst');
          }
        }
      }

      // Co-op Apothecary ally panacea / cleanse
      for (const ally of world.playersInCircle(pt.x, pt.y, radius + 24)) {
        if (mods.flags.has('alchemist_cleanse_pulse')) {
          ally.freezeTimer = 0;
          ally.poisonTimer = 0;
        }
        if (mods.flags.has('q_alchemist_panacea')) {
          ally.classShieldCharges = Math.min(2, (ally.classShieldCharges ?? 0) + 1);
        }
      }
    }

    world.bus.emit('abilityUsed', { x: center.x, y: center.y, converted: 0 });
    return true;
  }

  // ---------------- 5. CHRONO WARDEN: CÚPULA DE ÉXTASIS ----------------
  const pt = resolveAimTarget(world, player, 280, aimWorldX, aimWorldY);
  const radius = 165;
  const dmg = Math.round(38 * elemScale);
  world.spawnShockwave(pt.x, pt.y, radius, '#22d3ee', 0.36);

  pushClassZone(world, {
    kind: 'stasis_dome',
    ownerSlot: player.slot,
    x: pt.x,
    y: pt.y,
    radius,
    timer: 2.6,
    maxTimer: 2.6,
    color: '#22d3ee',
    secondaryColor: '#fde047',
    damage: dmg,
    flags: [...mods.flags],
    accumDamage: 0,
    tickAccum: 0,
  });

  if (mods.flags.has('chrono_orbital_blades')) {
    player.classOrbitalTimer = 5.0;
  }

  let converted = 0;
  if (mods.flags.has('q_chrono_bullet_convert')) {
    world.projectiles.forEachActive((proj) => {
      if (proj.owner !== 'enemy') return;
      if (Math.hypot(proj.x - pt.x, proj.y - pt.y) <= radius + proj.radius) {
        world.projectiles.release(proj);
        if (converted < 6) {
          converted += 1;
          const a = (converted * Math.PI) / 3;
          world.spawnProjectile({
            owner: 'player',
            kind: 'stinger',
            x: proj.x,
            y: proj.y,
            vx: Math.cos(a) * 760,
            vy: Math.sin(a) * 760,
            radius: 5,
            damage: 28,
            manaRefund: 0,
            maxLife: 0.75,
            pierceLeft: 0,
            relicGen: 1,
            color: '#22d3ee',
          });
        }
      }
    });
  }

  if (mods.flags.has('q_chrono_chakram_fan')) {
    for (let k = 0; k < 4; k++) {
      const a = player.aimAngle + (k - 1.5) * 0.28;
      world.spawnProjectile({
        owner: 'player',
        kind: 'chakram',
        x: player.x,
        y: player.y,
        vx: Math.cos(a) * 720,
        vy: Math.sin(a) * 720,
        radius: 9,
        damage: 34,
        manaRefund: 0,
        maxLife: 1.05,
        pierceLeft: 3,
        bouncesLeft: 2,
        relicGen: 1,
        color: '#fde047',
      });
    }
  }

  if (mods.flags.has('q_chrono_rift_pulses')) {
    let target: EnemyEntity | null = null;
    for (const e of world.enemies) {
      if (!e.dying && (!target || e.hp > target.hp)) target = e;
    }
    if (target) {
      const baseAng = Math.atan2(target.y - pt.y, target.x - pt.x);
      for (const d of [-0.16, 0, 0.16]) {
        world.spawnProjectile({
          owner: 'player',
          kind: 'stinger',
          x: pt.x,
          y: pt.y,
          vx: Math.cos(baseAng + d) * 780,
          vy: Math.sin(baseAng + d) * 780,
          radius: 5.5,
          damage: 26,
          manaRefund: 0,
          maxLife: 0.9,
          pierceLeft: 1,
          relicGen: 1,
          color: '#a855f7',
        });
      }
    }
  }

  for (const e of world.enemies) {
    if (!e.dying && Math.hypot(e.x - pt.x, e.y - pt.y) <= radius + e.radius) {
      e.freezeTimer = Math.max(e.freezeTimer, 2.6);
      e.markTimer = Math.max(e.markTimer ?? 0, 4.0);
      world.damageEnemy(e, dmg, 0, 0, false);
    }
  }

  world.bus.emit('abilityUsed', { x: pt.x, y: pt.y, converted });
  return true;
}

export { updateClassSkillRuntime } from './classSkillRuntime';
