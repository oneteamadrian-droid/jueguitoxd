/**
 * High-difficulty multi-phase attack patterns for the 6 additional bosses:
 * - Obsidian Pendulum (guillotine sweeping beams, metronome rings, clockwork cage)
 * - Glass Sovereign (prism refraction web, mirror blinks, kaleidoscope bursts)
 * - Cinder Seraph (wing fire barrages, aerial cinder dives, eclipse halos)
 * - Ashen Tyrant (Hades-inspired spear lunges, cast skulls, radial hellfire lasers, shadow ambush)
 * - Mithrix Colossus (RoR2-inspired hammer leaps, rotating lunar pizza-cutter walls, lunar vortex)
 * - Blight Matriarch (Isaac/Grim Dawn-inspired continuum bullet curtains, brimstone crosses, brood waves)
 */
import { ARENA_CONFIG } from '../../core/config';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import type { BossArchetypeConfig, BossAttackKind } from '../../data/bosses';
import { FEEL } from '../../data/feel';
import {
  clampArenaPos, finalizeBossWindup, spawnBossAddCapped, spawnBossBeam,
  spawnBossMortarCapped, spawnBossOrb, spawnBossPoisonPool,
} from './bossPatternsLate';

export function isExtraBossAttack(attack: BossAttackKind): boolean {
  return (
    attack.startsWith('pendulum_') ||
    attack.startsWith('glass_') ||
    attack.startsWith('seraph_') ||
    attack.startsWith('tyrant_') ||
    attack.startsWith('colossus_') ||
    attack.startsWith('matriarch_')
  );
}

export function startExtraBossWindup(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  attack: BossAttackKind,
): boolean {
  if (!isExtraBossAttack(attack)) return false;

  if (
    attack === 'pendulum_phase_dash' ||
    attack === 'seraph_cinder_dive' ||
    attack === 'tyrant_spear_thrust' ||
    attack === 'tyrant_crimson_spin'
  ) {
    e.bossTelegraphKind = 'charge';
    e.telegraphDuration = attack === 'tyrant_spear_thrust' ? 0.5 : 0.56;
  } else if (
    attack === 'glass_mirror_blink' ||
    attack === 'tyrant_shadow_ambush'
  ) {
    e.bossTelegraphKind = 'blink';
    const flankAngle = Math.atan2(player.y - e.y, player.x - e.x) + Math.PI;
    const dist = attack === 'tyrant_shadow_ambush' ? 140 : 240;
    const pt = clampArenaPos(world, player.x + Math.cos(flankAngle) * dist, player.y + Math.sin(flankAngle) * dist, ARENA_CONFIG.wallThickness + 80);
    e.blinkTargetX = pt.x;
    e.blinkTargetY = pt.y;
    e.telegraphDuration = 0.52;
  } else if (
    attack === 'colossus_hammer_slam' ||
    attack === 'colossus_hammer_chain' ||
    attack === 'seraph_ash_descent'
  ) {
    e.bossTelegraphKind = 'seismic';
    const pt = clampArenaPos(world, player.x, player.y, ARENA_CONFIG.wallThickness + 82);
    e.blinkTargetX = pt.x;
    e.blinkTargetY = pt.y;
    e.telegraphDuration = 0.64;
  } else if (
    attack === 'pendulum_sweep_arc' ||
    attack === 'pendulum_guillotine_cross' ||
    attack === 'pendulum_clockwork_cage' ||
    attack === 'glass_prism_lance' ||
    attack === 'glass_refraction_web' ||
    attack === 'tyrant_hellfire_beams' ||
    attack === 'colossus_pizza_walls' ||
    attack === 'matriarch_brimstone_cross'
  ) {
    e.bossTelegraphKind = 'sigil_cross';
    e.telegraphDuration = 0.54;
  } else {
    e.bossTelegraphKind = 'finale';
    e.telegraphDuration = 0.52;
  }

  finalizeBossWindup(world, e, attack);
  return true;
}

function spawnSweepingSpokes(
  world: World,
  e: EnemyEntity,
  count: number,
  baseAngle: number,
  sweepRate: number,
  color: string,
  label: string,
  width = 24,
  timer = 0.92,
): void {
  const len = 820;
  for (let i = 0; i < count; i++) {
    const a = baseAngle + (i * Math.PI * 2) / count;
    spawnBossBeam(world, {
      x1: e.x,
      y1: e.y,
      x2: e.x + Math.cos(a) * len,
      y2: e.y + Math.sin(a) * len,
      width,
      timer,
      damage: e.isHeavyTelegraph ? 2 : 1,
      isHeavyTelegraph: e.isHeavyTelegraph,
      color,
      sweepRate,
      originX: e.x,
      originY: e.y,
      label,
    });
  }
}

function setPunishRecovery(world: World, e: EnemyEntity, seconds = 1.05): void {
  e.reflexWindowTimer = seconds;
  e.feintTimestampMs = world.roomElapsedTime * 1000;
  world.spawnFloatingText(e.x, e.y - e.radius - 18, 'VENTANA DE CASTIGO', '#fde047', 1.1);
  e.attackState = 'recovery';
  e.attackTimer = seconds;
}

export function releaseExtraBossPattern(
  world: World,
  e: EnemyEntity,
  player: PlayerEntity,
  cfg: BossArchetypeConfig,
  attack: BossAttackKind,
  chillMult: number,
): boolean {
  if (!isExtraBossAttack(attack)) return false;
  const toPlayer = Math.atan2(player.y - e.y, player.x - e.x);

  // ---------------- 1. OBSIDIAN PENDULUM ----------------
  if (attack === 'pendulum_sweep_arc' || attack === 'pendulum_guillotine_cross' || attack === 'pendulum_clockwork_cage') {
    const dir = e.bossPatternIndex % 2 === 0 ? 1 : -1;
    const spokes = attack === 'pendulum_clockwork_cage' ? 4 : attack === 'pendulum_guillotine_cross' ? 2 : 1;
    spawnSweepingSpokes(world, e, spokes, toPlayer - 0.55 * dir, 0.36 * dir, cfg.sigilColor, 'Guillotina de Obsidiana', 24, 0.88);
    if (attack === 'pendulum_guillotine_cross') {
      spawnSweepingSpokes(world, e, 2, toPlayer + 0.55 * dir, -0.36 * dir, cfg.accentColor, 'Tijera de Obsidiana', 22, 0.88);
    }
    const orbCount = attack === 'pendulum_clockwork_cage' ? 10 : 6;
    for (let k = 0; k < orbCount; k++) {
      if (k === 0) continue; // guaranteed dodge lane
      const a = toPlayer + (k * Math.PI * 2) / orbCount;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 310, 6.5, 2.5, cfg.accentColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'sigil_beam' });
    e.attackState = 'recovery';
    e.attackTimer = 0.62;
    return true;
  }

  if (attack === 'pendulum_metronome_rings' || attack === 'pendulum_final_chime') {
    const ringCount = attack === 'pendulum_final_chime' ? 6 : 4;
    for (let i = 0; i < ringCount; i++) {
      const a = (i * Math.PI * 2) / ringCount + world.roomElapsedTime * 0.5;
      spawnBossMortarCapped(world, player.x + Math.cos(a) * 145, player.y + Math.sin(a) * 145, 62, 0.88 + (i % 2) * 0.24, cfg.accentColor);
    }
    e.attackState = 'active';
    e.attackTimer = 0.66;
    e.bossSubStep = 2;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI * 2) / 8;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 275, 7, 2.5, cfg.sigilColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'slam' });
    return true;
  }

  if (attack === 'pendulum_phase_dash' || attack === 'seraph_cinder_dive' || attack === 'tyrant_spear_thrust' || attack === 'tyrant_crimson_spin') {
    e.attackState = 'active';
    e.attackTimer = attack === 'tyrant_spear_thrust' ? 0.36 : 0.44;
    e.bossSubStep = 1;
    const speedMult = attack === 'tyrant_spear_thrust' ? 4.4 : 3.9;
    e.vx = Math.cos(e.telegraphAngle) * e.baseSpeed * speedMult * chillMult;
    e.vy = Math.sin(e.telegraphAngle) * e.baseSpeed * speedMult * chillMult;
    e.squashX = FEEL.squash.enemyLunge.x;
    e.squashY = FEEL.squash.enemyLunge.y;
    e.reflexWindowTimer = 0.55;
    e.feintTimestampMs = world.roomElapsedTime * 1000;
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'charge' });
    return true;
  }

  // ---------------- 2. GLASS SOVEREIGN ----------------
  if (attack === 'glass_prism_lance' || attack === 'glass_refraction_web' || attack === 'glass_kaleidoscope') {
    const rays = attack === 'glass_prism_lance' ? 2 : 3;
    for (let i = 0; i < rays; i++) {
      const a = toPlayer + (i - (rays - 1) * 0.5) * 0.48;
      spawnBossBeam(world, {
        x1: e.x,
        y1: e.y,
        x2: e.x + Math.cos(a) * 860,
        y2: e.y + Math.sin(a) * 860,
        width: 20,
        timer: 1.02,
        damage: e.isHeavyTelegraph ? 2 : 1,
        isHeavyTelegraph: e.isHeavyTelegraph,
        color: i % 2 === 0 ? cfg.accentColor : cfg.sigilColor,
        sweepRate: attack === 'glass_kaleidoscope' ? 0.25 : undefined,
        originX: e.x,
        originY: e.y,
        label: 'Lanza Prismática',
      });
    }
    for (let k = -2; k <= 2; k++) {
      const a = toPlayer + k * 0.28;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 385, 6.5, 2.4, cfg.sigilColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'sigil_beam' });
    e.attackState = 'recovery';
    e.attackTimer = 0.56;
    return true;
  }

  if (attack === 'glass_mirror_blink' || attack === 'tyrant_shadow_ambush') {
    const oldX = e.x;
    const oldY = e.y;
    spawnBossMortarCapped(world, oldX, oldY, 72, 0.75, cfg.accentColor, attack === 'glass_mirror_blink' ? 'cryo' : 'fire');
    e.x = e.blinkTargetX;
    e.y = e.blinkTargetY;
    e.prevX = e.x;
    e.prevY = e.y;
    world.spawnShockwave(e.x, e.y, 125, cfg.sigilColor, 0.34);
    const aim = Math.atan2(player.y - e.y, player.x - e.x);
    for (const d of [-0.3, -0.14, 0.14, 0.3]) {
      spawnBossOrb(world, e.x + Math.cos(aim + d) * (e.radius + 8), e.y + Math.sin(aim + d) * (e.radius + 8), aim + d, 430, 7, 2.3, cfg.accentColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'blink' });
    e.attackState = 'recovery';
    e.attackTimer = 0.44;
    return true;
  }

  if (attack === 'glass_shard_tempest' || attack === 'glass_shatter_crown' || attack === 'matriarch_spiral_tears') {
    e.attackState = 'active';
    e.attackTimer = 0.68;
    e.bossSubStep = 2;
    const spokes = attack === 'glass_shatter_crown' ? 12 : 10;
    for (let k = 0; k < spokes; k++) {
      if (k === 0 || k === 6) continue;
      const a = world.roomElapsedTime * 1.1 + (k * Math.PI * 2) / spokes;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 305, 6.5, 2.6, k % 2 === 0 ? cfg.accentColor : cfg.sigilColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spiral' });
    return true;
  }

  // ---------------- 3. CINDER SERAPH ----------------
  if (attack === 'seraph_wing_barrage' || attack === 'seraph_solar_halo' || attack === 'seraph_eclipse_burn') {
    for (const wing of [-0.55, 0.55]) {
      for (let k = 0; k < 4; k++) {
        const a = toPlayer + wing + (k - 1.5) * 0.14;
        spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 10), e.y + Math.sin(a) * (e.radius + 10), a, 355 + k * 25, 7, 2.4, cfg.accentColor);
      }
    }
    if (attack === 'seraph_eclipse_burn') {
      spawnSweepingSpokes(world, e, 3, toPlayer + 0.5, 0.28, cfg.sigilColor, 'Eclipse de Brasas', 24, 0.9);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'volley' });
    e.attackState = 'recovery';
    e.attackTimer = 0.54;
    return true;
  }

  if (attack === 'seraph_pyre_pillars' || attack === 'tyrant_cast_skulls') {
    const count = attack === 'seraph_pyre_pillars' ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const a = toPlayer + (i * Math.PI * 2) / count;
      spawnBossMortarCapped(world, player.x + Math.cos(a) * 130, player.y + Math.sin(a) * 130, 68, 0.92 + i * 0.14, cfg.accentColor, 'fire');
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'mortar_ring' });
    e.attackState = 'recovery';
    e.attackTimer = 0.52;
    return true;
  }

  // ---------------- 4. ASHEN TYRANT (Hades-inspired) ----------------
  if (attack === 'tyrant_hellfire_beams' || attack === 'tyrant_underworld_fury') {
    const spokes = attack === 'tyrant_underworld_fury' ? 4 : 3;
    spawnSweepingSpokes(world, e, spokes, toPlayer + 0.35, 0.3, cfg.accentColor, 'Haces del Inframundo', 24, 0.95);
    if (attack === 'tyrant_underworld_fury') {
      for (let i = 0; i < 3; i++) {
        spawnBossMortarCapped(world, player.x + world.rngs.ai.range(-120, 120), player.y + world.rngs.ai.range(-120, 120), 66, 0.85 + i * 0.18, cfg.sigilColor, 'fire');
      }
      world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'finale' });
      setPunishRecovery(world, e, 1.05);
      return true;
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'sigil_beam' });
    e.attackState = 'recovery';
    e.attackTimer = 0.62;
    return true;
  }

  // ---------------- 5. MITHRIX COLOSSUS (RoR2-inspired) ----------------
  if (attack === 'colossus_hammer_slam' || attack === 'colossus_hammer_chain' || attack === 'seraph_ash_descent') {
    e.x = e.blinkTargetX;
    e.y = e.blinkTargetY;
    e.prevX = e.x;
    e.prevY = e.y;
    e.vx = 0;
    e.vy = 0;
    world.spawnShockwave(e.x, e.y, 175, cfg.accentColor, 0.38);
    const spokes = attack === 'colossus_hammer_chain' ? 12 : 8;
    for (let k = 0; k < spokes; k++) {
      const a = (k * Math.PI * 2) / spokes;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 320, 7.5, 2.5, k % 2 === 0 ? cfg.accentColor : cfg.sigilColor);
    }
    if (attack === 'seraph_ash_descent') {
      spawnBossMortarCapped(world, e.x, e.y, 82, 1.04, cfg.accentColor, 'fire', e.isHeavyTelegraph);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'slam' });
    if (attack === 'colossus_hammer_chain' || attack === 'seraph_ash_descent') {
      setPunishRecovery(world, e, 1.0);
    } else {
      e.attackState = 'recovery';
      e.attackTimer = 0.56;
    }
    return true;
  }

  if (attack === 'colossus_lunar_needles') {
    for (let k = -3; k <= 3; k++) {
      const a = toPlayer + k * 0.12;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 490 - Math.abs(k) * 28, 6, 2.2, cfg.accentColor);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'volley' });
    e.attackState = 'recovery';
    e.attackTimer = 0.48;
    return true;
  }

  if (attack === 'colossus_pizza_walls' || attack === 'colossus_lunar_vortex') {
    // Iconic RoR2 Mithrix sweeping rotational walls with clear wide safe wedges!
    const dir = world.rngs.ai.chance(0.5) ? 1 : -1;
    spawnSweepingSpokes(world, e, 4, toPlayer + Math.PI * 0.25, 0.34 * dir, cfg.sigilColor, 'Muro Lunar Giratorio', 28, 1.05);
    if (attack === 'colossus_lunar_vortex') {
      spawnBossMortarCapped(world, player.x, player.y, 72, 0.92, cfg.accentColor);
    }
    world.spawnShockwave(e.x, e.y, 160, cfg.sigilColor, 0.36);
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'collapse' });
    e.attackState = 'recovery';
    e.attackTimer = 0.72;
    return true;
  }

  if (attack === 'colossus_orbital_adds' || attack === 'matriarch_brood_burst') {
    const isMatriarch = attack === 'matriarch_brood_burst';
    spawnBossAddCapped(world, isMatriarch ? 'swarmer' : 'blinker', e.x - 115, e.y + 15, 0.58);
    spawnBossAddCapped(world, isMatriarch ? 'zigzag' : 'sniper', e.x + 115, e.y + 15, 0.58);
    if (isMatriarch) {
      for (let i = 0; i < 3; i++) {
        spawnBossMortarCapped(world, player.x + world.rngs.ai.range(-130, 130), player.y + world.rngs.ai.range(-130, 130), 62, 0.95 + i * 0.14, cfg.accentColor, 'poison');
      }
    } else {
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI * 2) / 8;
        spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 310, 7, 2.5, cfg.accentColor);
      }
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'summon' });
    e.attackState = 'recovery';
    e.attackTimer = 0.6;
    return true;
  }

  // ---------------- 6. BLIGHT MATRIARCH (Isaac + Grim Dawn-inspired) ----------------
  if (attack === 'matriarch_continuum_wave' || attack === 'matriarch_aether_deluge') {
    const count = attack === 'matriarch_aether_deluge' ? 14 : 10;
    for (let k = 0; k < count; k++) {
      if (k % 5 === 2) continue; // sinusoidal safe gaps
      const a = toPlayer + (k - count * 0.5) * 0.18;
      const spd = 250 + Math.sin(k * 0.9) * 75;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, spd, 7, 2.8, k % 2 === 0 ? cfg.accentColor : cfg.sigilColor);
    }
    if (attack === 'matriarch_aether_deluge') {
      spawnBossPoisonPool(world, player.x, player.y, 70, 3.6);
    }
    world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'spores' });
    e.attackState = 'recovery';
    e.attackTimer = 0.54;
    return true;
  }

  // matriarch_brimstone_cross / matriarch_abyssal_choir
  const base = e.bossPatternIndex % 2 === 0 ? 0 : Math.PI * 0.25;
  const len = 840;
  for (let i = 0; i < 2; i++) {
    const a = base + i * Math.PI * 0.5;
    spawnBossBeam(world, {
      x1: e.x - Math.cos(a) * len,
      y1: e.y - Math.sin(a) * len,
      x2: e.x + Math.cos(a) * len,
      y2: e.y + Math.sin(a) * len,
      width: 30,
      timer: 1.04,
      damage: e.isHeavyTelegraph ? 2 : 1,
      isHeavyTelegraph: e.isHeavyTelegraph,
      color: cfg.sigilColor,
      label: 'Cruz de Azufre Aetherial',
    });
  }
  for (let k = 0; k < 10; k++) {
    const a = base + Math.PI / 10 + (k * Math.PI * 2) / 10;
    spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 280, 7, 2.6, cfg.accentColor);
  }
  world.bus.emit('enemyAttack', { enemyId: e.id, archetype: 'boss', x: e.x, y: e.y, variant: 'finale' });
  if (attack === 'matriarch_abyssal_choir') {
    setPunishRecovery(world, e, 1.05);
  } else {
    e.attackState = 'recovery';
    e.attackTimer = 0.62;
  }
  return true;
}

export function updateExtraBossPatternActive(
  world: World,
  e: EnemyEntity,
  cfg: BossArchetypeConfig,
  attack: BossAttackKind,
): boolean {
  if (!isExtraBossAttack(attack)) return false;

  if (attack === 'pendulum_phase_dash' || attack === 'seraph_cinder_dive' || attack === 'tyrant_spear_thrust' || attack === 'tyrant_crimson_spin') {
    if (world.rngs.vfx.chance(0.55)) {
      world.spawnParticles(e.x, e.y, cfg.accentColor, 2, 130, [2.6, 5.0]);
    }
    if (e.attackTimer <= 0) {
      const spokes = attack === 'tyrant_crimson_spin' ? 12 : 8;
      for (let k = 0; k < spokes; k++) {
        const a = (k * Math.PI * 2) / spokes;
        spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 6), e.y + Math.sin(a) * (e.radius + 6), a, 315, 7, 2.3, cfg.sigilColor);
      }
      if (attack === 'seraph_cinder_dive' || attack === 'pendulum_phase_dash') {
        spawnBossMortarCapped(world, e.x, e.y, 70, 0.72, cfg.accentColor, attack === 'seraph_cinder_dive' ? 'fire' : undefined);
      }
      world.spawnShockwave(e.x, e.y, 145, cfg.accentColor, 0.34);
      e.attackState = 'recovery';
      e.attackTimer = 0.52;
    }
    return true;
  }

  e.vx *= 0.86;
  e.vy *= 0.86;

  if (
    (attack === 'pendulum_metronome_rings' ||
      attack === 'pendulum_final_chime' ||
      attack === 'glass_shard_tempest' ||
      attack === 'glass_shatter_crown' ||
      attack === 'matriarch_spiral_tears') &&
    e.bossSubStep > 0 &&
    e.attackTimer <= e.bossSubStep * 0.22
  ) {
    const step = e.bossSubStep;
    e.bossSubStep -= 1;
    const dir = step % 2 === 0 ? 1 : -1;
    for (let k = 0; k < 10; k++) {
      if (k === 0 || k === 5) continue;
      const a = dir * world.roomElapsedTime * 1.15 + (k * Math.PI * 2) / 10 + step * 0.24;
      spawnBossOrb(world, e.x + Math.cos(a) * (e.radius + 8), e.y + Math.sin(a) * (e.radius + 8), a, 290 + step * 25, 6.5, 2.6, step % 2 === 0 ? cfg.sigilColor : cfg.accentColor);
    }
  }

  if (e.attackTimer <= 0) {
    if (attack === 'pendulum_final_chime' || attack === 'glass_shatter_crown') {
      setPunishRecovery(world, e, 1.0);
    } else {
      e.attackState = 'recovery';
      e.attackTimer = 0.5;
    }
  }
  return true;
}
