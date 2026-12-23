import { ARENA_CONFIG } from '../config';
import { FEEL } from '../../data/feel';
import type { EnemyEntity, FloatingTextEntity, ParticleEntity, ProjectileEntity, ProjectileKind } from '../types';
import type { World } from '../World';
import { decorateEnemyProjectileForCrucible } from '../../systems/crucibleRuntime';
import { decorateProjectileForRuleAffix } from '../../systems/enemyAI/ruleEliteAffixes';
import { createEmptyProjectile, initProjectile } from '../../entities/Projectile';
import type { SeededRng } from '../../engine/SeededRng';

/**
 * Strictly cosmetic VFX PRNG isolated in `world.rngs.vfx` so variable-FPS visual updates
 * and client-side FX never alter simulation RNG domains, while staying deterministic per run.
 */
export function getVfxRng(world: World): SeededRng {
  return world.rngs.vfx;
}

export function createEmptyParticle(): ParticleEntity {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 3,
    color: '#38bdf8',
    drag: 0.92,
  };
}

export function createEmptyFloatingText(): FloatingTextEntity {
  return {
    active: false,
    x: 0,
    y: 0,
    vy: -52,
    text: '',
    color: '#ffffff',
    life: 0,
    maxLife: 0.75,
    scale: 1,
  };
}

export interface SpawnProjectileParams {
  owner: 'player' | 'enemy';
  kind?: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  damageAmount?: 1 | 2;
  isHeavyTelegraph?: boolean;
  shotManaCost?: number;
  manaRefund?: number;
  splashRadius?: number;
  selfDamage?: number;
  maxLife: number;
  pierceLeft: number;
  bouncesLeft?: number;
  isSplitChild?: boolean;
  derived?: boolean;
  zoneNetworkPierced?: boolean;
  relicGen?: number;
  overcharged?: boolean;
  explosiveOnHit?: boolean;
  relicTint?: string | null;
  chainLeft?: number;
  color: string;
}

export function spawnProjectile(world: World, params: SpawnProjectileParams): ProjectileEntity {
  const slot = world.projectiles.acquire();
  let ruleAffixShooter: EnemyEntity | null = null;
  if (params.owner === 'enemy' && (params.bouncesLeft ?? 0) === 0) {
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!e.dying && e.ruleAffixes?.includes('prismatic_link')) {
        const d = Math.hypot(e.x - params.x, e.y - params.y);
        if (d <= e.radius + 32) {
          ruleAffixShooter = e;
          break;
        }
      }
    }
  }
  const initParams = {
    ...params,
    bouncesLeft: params.bouncesLeft ?? 0,
    // Shots belong to whoever is acting when they are fired (needed for per-player synergies and kill credit).
    ownerSlot: params.owner === 'player' ? world.player.slot : 0,
    id: world.allocId(),
  };
  if (!slot) {
    const dropped = initProjectile(createEmptyProjectile(), initParams);
    decorateProjectileForRuleAffix(ruleAffixShooter, dropped);
    dropped.active = false;
    return dropped;
  }
  const proj = initProjectile(slot, initParams);
  decorateProjectileForRuleAffix(ruleAffixShooter, proj);
  decorateEnemyProjectileForCrucible(world, proj);
  return proj;
}

export function spawnBeamFlash(
  world: World,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 5,
  maxLife = 0.16,
): void {
  world.beamFlashes.push({ x1, y1, x2, y2, life: maxLife, maxLife, color, width });
}

export function spawnSlashEffect(
  world: World,
  x: number,
  y: number,
  angle: number,
  radius: number,
  arc: number,
  color = '#f8fafc',
): void {
  world.slashes.push({ x, y, angle, radius, arc, life: 0.18, maxLife: 0.18, color });
}

export function spawnShockwave(
  world: World,
  x: number,
  y: number,
  maxRadius: number,
  color: string,
  maxLife = 0.34,
): void {
  world.shockwaves.push({ x, y, radius: 10, maxRadius, life: maxLife, maxLife, color });
}

export function spawnMuzzleFlash(
  world: World,
  x: number,
  y: number,
  angle: number,
  color: string,
  radius = 22,
  maxLife = 0.085,
): void {
  world.muzzleFlashes.push({ x, y, angle, radius, life: maxLife, maxLife, color });
}

export function spawnDashGhost(
  world: World,
  x: number,
  y: number,
  aimAngle: number,
  color: string,
): void {
  world.dashGhosts.push({ x, y, aimAngle, life: 0.22, maxLife: 0.22, color });
  if (world.dashGhosts.length > FEEL.particles.maxDashGhosts) {
    world.dashGhosts.shift();
  }
}

export function spawnMortarTelegraph(
  world: World,
  x: number,
  y: number,
  radius: number,
  duration: number,
  damage = 1,
  color = '#f97316',
  spawnZoneKind?: 'cryo' | 'poison' | 'fire',
  isHeavyTelegraph?: boolean,
): void {
  world.mortarTelegraphs.push({
    id: world.allocId(),
    x,
    y,
    radius,
    timer: duration,
    maxTimer: duration,
    damage,
    color,
    spawnZoneKind,
    isHeavyTelegraph: isHeavyTelegraph ?? damage >= 2,
  });
}

export function spawnParticles(
  world: World,
  x: number,
  y: number,
  color: string,
  count: number,
  speed: number,
  sizeRange: [number, number] = [2.2, 4.8],
): void {
  const rng = getVfxRng(world);
  for (let i = 0; i < count; i++) {
    const pt = world.particles.acquire();
    if (!pt) continue;
    const angle = rng.next() * Math.PI * 2;
    const mag = speed * (0.28 + rng.next() * 0.72);
    pt.x = x;
    pt.y = y;
    pt.vx = Math.cos(angle) * mag;
    pt.vy = Math.sin(angle) * mag;
    pt.maxLife = 0.22 + rng.next() * 0.32;
    pt.life = pt.maxLife;
    pt.size = sizeRange[0] + rng.next() * (sizeRange[1] - sizeRange[0]);
    pt.color = color;
    pt.drag = 0.9;
  }
}

export function spawnDirectionalParticles(
  world: World,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
  color: string,
  count: number,
  speed: number,
  spreadRad = 0.65,
): void {
  const rng = getVfxRng(world);
  const baseAngle = Math.atan2(dirY, dirX);
  for (let i = 0; i < count; i++) {
    const pt = world.particles.acquire();
    if (!pt) continue;
    const angle = baseAngle + (rng.next() - 0.5) * spreadRad * 2;
    const mag = speed * (0.45 + rng.next() * 0.65);
    pt.x = x;
    pt.y = y;
    pt.vx = Math.cos(angle) * mag;
    pt.vy = Math.sin(angle) * mag;
    pt.maxLife = 0.18 + rng.next() * 0.24;
    pt.life = pt.maxLife;
    pt.size = 2.0 + rng.next() * 2.8;
    pt.color = color;
    pt.drag = 0.88;
  }
}

export function spawnFloatingText(
  world: World,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1,
): void {
  const ft = world.floatingTexts.acquire();
  if (!ft) return;
  ft.x = x;
  ft.y = y;
  ft.vy = -56;
  ft.text = text;
  ft.color = color;
  ft.maxLife = 0.82;
  ft.life = ft.maxLife;
  ft.scale = scale;
}

export function updateVisualPools(world: World, dt: number): void {
  if (world.lowManaTextCooldown > 0) {
    world.lowManaTextCooldown = Math.max(0, world.lowManaTextCooldown - dt);
  }
  if (world.gashaponMessageTimer > 0) {
    world.gashaponMessageTimer = Math.max(0, world.gashaponMessageTimer - dt);
    if (world.gashaponMessageTimer <= 0) world.gashaponMessage = '';
  }
  if (world.rpgLevelUpBanner) {
    world.rpgLevelUpBanner.timer -= dt;
    if (world.rpgLevelUpBanner.timer <= 0) world.rpgLevelUpBanner = null;
  }
  if (world.room.gashapon && world.room.gashapon.shakeTimer > 0) {
    world.room.gashapon.shakeTimer = Math.max(0, world.room.gashapon.shakeTimer - dt);
  }

  // Drift lightweight ambient motes across the room
  const wall = ARENA_CONFIG.wallThickness;
  const vfxRng = getVfxRng(world);
  for (let i = 0; i < world.ambientMotes.length; i++) {
    const m = world.ambientMotes[i];
    m.phase += dt * 1.6;
    m.x += (m.vx + Math.sin(m.phase) * 8) * dt;
    m.y += m.vy * dt;
    if (m.y < wall) {
      m.y = world.room.height - wall;
      m.x = wall + vfxRng.next() * (world.room.width - wall * 2);
    }
    if (m.x < wall) m.x = world.room.width - wall;
    if (m.x > world.room.width - wall) m.x = wall;
  }

  world.particles.forEachActive((pt) => {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    const damp = Math.pow(pt.drag, dt * 60);
    pt.vx *= damp;
    pt.vy *= damp;
    pt.life -= dt;
    if (pt.life <= 0) {
      world.particles.release(pt);
    }
  });

  world.floatingTexts.forEachActive((ft) => {
    ft.y += ft.vy * dt;
    ft.life -= dt;
    if (ft.life <= 0) {
      world.floatingTexts.release(ft);
    }
  });

  if (world.relicBanner) {
    world.relicBanner.life -= dt;
    if (world.relicBanner.life <= 0) {
      world.relicBanner = null;
    }
  }
  if (world.encounter.bossTauntTimer > 0) {
    world.encounter.bossTauntTimer = Math.max(0, world.encounter.bossTauntTimer - dt);
    if (world.encounter.bossTauntTimer <= 0) world.encounter.bossTaunt = '';
  }
  if (world.encounter.bossPhaseFlashTimer > 0) {
    world.encounter.bossPhaseFlashTimer = Math.max(0, world.encounter.bossPhaseFlashTimer - dt);
  }
  if (world.encounter.mutatorBannerTimer > 0) {
    world.encounter.mutatorBannerTimer = Math.max(0, world.encounter.mutatorBannerTimer - dt);
  }
  for (let i = world.chainArcs.length - 1; i >= 0; i--) {
    world.chainArcs[i].life -= dt;
    if (world.chainArcs[i].life <= 0) {
      world.chainArcs.splice(i, 1);
    }
  }

  for (let i = world.beamFlashes.length - 1; i >= 0; i--) {
    world.beamFlashes[i].life -= dt;
    if (world.beamFlashes[i].life <= 0) {
      world.beamFlashes.splice(i, 1);
    }
  }

  for (let i = world.slashes.length - 1; i >= 0; i--) {
    world.slashes[i].life -= dt;
    if (world.slashes[i].life <= 0) {
      world.slashes.splice(i, 1);
    }
  }

  for (let i = world.shockwaves.length - 1; i >= 0; i--) {
    const sw = world.shockwaves[i];
    sw.life -= dt;
    const progress = 1 - Math.max(0, sw.life / sw.maxLife);
    sw.radius = 10 + (sw.maxRadius - 10) * Math.sqrt(progress);
    if (sw.life <= 0) {
      world.shockwaves.splice(i, 1);
    }
  }

  for (let i = world.muzzleFlashes.length - 1; i >= 0; i--) {
    world.muzzleFlashes[i].life -= dt;
    if (world.muzzleFlashes[i].life <= 0) {
      world.muzzleFlashes.splice(i, 1);
    }
  }

  for (let i = world.dashGhosts.length - 1; i >= 0; i--) {
    world.dashGhosts[i].life -= dt;
    if (world.dashGhosts[i].life <= 0) {
      world.dashGhosts.splice(i, 1);
    }
  }

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p.hitFlashTimer > 0) {
      p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    }
    relaxEntitySquash(p, dt);
    p.scaleX = p.squashX;
    p.scaleY = p.squashY;
  }
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.hitFlashTimer > 0) {
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
    }
    if (e.shieldFlashTimer > 0) {
      e.shieldFlashTimer = Math.max(0, e.shieldFlashTimer - dt);
    }
    relaxEntitySquash(e, dt);
  }
  for (let i = 0; i < world.hazards.length; i++) {
    if (world.hazards[i].hitFlashTimer > 0) {
      world.hazards[i].hitFlashTimer = Math.max(0, world.hazards[i].hitFlashTimer - dt);
    }
  }
}

/**
 * Exponentially eases purely visual squash & stretch and recoil kick back to rest (1, 1, 0)
 * without touching entity coordinates, velocities, hitboxes, or RNG.
 */
export function relaxEntitySquash(
  entity: { squashX: number; squashY: number; recoilKick: number },
  dt: number,
): void {
  if (dt <= 0) return;
  const squashBlend = 1 - Math.exp(-FEEL.squash.recoverRate * dt);
  entity.squashX += (1 - entity.squashX) * squashBlend;
  entity.squashY += (1 - entity.squashY) * squashBlend;
  if (Math.abs(entity.squashX - 1) < 0.002) entity.squashX = 1;
  if (Math.abs(entity.squashY - 1) < 0.002) entity.squashY = 1;

  const recoilBlend = 1 - Math.exp(-FEEL.squash.recoilRecoverRate * dt);
  entity.recoilKick += (0 - entity.recoilKick) * recoilBlend;
  if (Math.abs(entity.recoilKick) < 0.05) entity.recoilKick = 0;
}
