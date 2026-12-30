/**
 * Active tactical rules for:
 * - `zone_deployable` Tier 2 ("Red de Despliegue"): <= 160 px player<->node tether, +1 pierce for player
 *   projectiles passing through the network, and +25% turret fire rate overdrive for 1.5s per player shot
 *   (refreshable, non-stacking).
 * - `guard_counter` Tier 6 ("Fortaleza Inquebrantable"): 3.5s bullet-blocking dome, 14.0s strict ICD,
 *   max 12 absorbed standard enemy projectiles (1 shock arc per absorb), explicitly bypassing heavy 2-HP
 *   telegraphed enemy/boss attacks.
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import { isTradeTool } from './skills/tradeTools';
import { runGuardedProc } from '../core/combat/procExecutionContext';
import type { PlayerEntity, ProjectileEntity } from '../core/types';
import type { World } from '../core/World';
import { SYNERGY_COMBAT_VALUES } from '../data/synergyBalance';
import { isDomeBreakerThreat } from '../data/telegraphRules';
import { spawnChainArc } from './RelicSystem';
import { ensurePlayerSynergyRuntime, evaluatePlayerSynergies } from './synergyEvaluator';
import { scalePassiveProcDamage } from './weapons/combatCommitmentAndParry';

/** Structured active player<->deployable link state exposed on IGameRenderer for Canvas2D & Pixi parity. */
export interface DeployableNetworkLinkState {
  readonly slot: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly nodeKind: 'turret' | 'zone';
  readonly nodeId: number;
  readonly nodeX: number;
  readonly nodeY: number;
  readonly distancePx: number;
  readonly overdriven: boolean;
  readonly overdriveRemainingSec: number;
}

/** True when an enemy projectile represents a T2 heavy telegraphed 2-HP attack that must never be passively absorbed. */
export function isHeavyTelegraphedEnemyProjectile(proj: ProjectileEntity): boolean {
  return isDomeBreakerThreat(proj.isHeavyTelegraph ? 'T2' : undefined, proj.isHeavyTelegraph, Math.max(proj.damageAmount, proj.damage));
}

/** Pure deterministic collector of all active `zone_deployable` Tier 2 player<->node links (<= 160 px). */
export function collectDeployableNetworkLinks(world: World): DeployableNetworkLinkState[] {
  const links: DeployableNetworkLinkState[] = [];
  const maxDist = SYNERGY_COMBAT_VALUES.zoneLinkRangePx;

  for (let pi = 0; pi < world.players.length; pi++) {
    const p = world.players[pi];
    if (p.hp <= 0) continue;
    const rt = world.runtime.synergyBySlot?.[p.slot];
    if (!rt || rt.tiers.zone_deployable < 2) continue;

    for (let i = 0; i < world.turrets.length; i++) {
      const t = world.turrets[i];
      if (t.ownerSlot !== p.slot || t.life <= 0) continue;
      const d = Math.hypot(t.x - p.x, t.y - p.y);
      if (d <= maxDist) {
        const od = Math.max(0, t.overdriveTimer ?? 0);
        links.push({
          slot: p.slot,
          playerX: p.x,
          playerY: p.y,
          nodeKind: 'turret',
          nodeId: t.id,
          nodeX: t.x,
          nodeY: t.y,
          distancePx: +d.toFixed(1),
          overdriven: od > 0,
          overdriveRemainingSec: +od.toFixed(2),
        });
      }
    }

    for (let i = 0; i < world.statusZones.length; i++) {
      const z = world.statusZones[i];
      if (z.ownerSlot !== p.slot || z.life <= 0) continue;
      const d = Math.hypot(z.x - p.x, z.y - p.y);
      if (d <= maxDist) {
        links.push({
          slot: p.slot,
          playerX: p.x,
          playerY: p.y,
          nodeKind: 'zone',
          nodeId: z.id,
          nodeX: z.x,
          nodeY: z.y,
          distancePx: +d.toFixed(1),
          overdriven: false,
          overdriveRemainingSec: 0,
        });
      }
    }

    for (let i = 0; i < world.classSkillZones.length; i++) {
      const cz = world.classSkillZones[i];
      if (cz.ownerSlot !== p.slot || cz.timer <= 0 || isTradeTool(cz)) continue;
      const d = Math.hypot(cz.x - p.x, cz.y - p.y);
      if (d <= maxDist) {
        links.push({
          slot: p.slot,
          playerX: p.x,
          playerY: p.y,
          nodeKind: 'zone',
          nodeId: cz.id,
          nodeX: cz.x,
          nodeY: cz.y,
          distancePx: +d.toFixed(1),
          overdriven: false,
          overdriveRemainingSec: 0,
        });
      }
    }
  }

  return links;
}

/** True when player has `zone_deployable >= 2` and stands <= 160 px from an owned turret or deployed zone. */
export function isPlayerLinkedToDeployableNetwork(world: World, player: PlayerEntity): boolean {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers.zone_deployable < 2) return false;
  const maxDist = SYNERGY_COMBAT_VALUES.zoneLinkRangePx;

  for (let i = 0; i < world.turrets.length; i++) {
    const t = world.turrets[i];
    if (t.ownerSlot === player.slot && t.life > 0 && Math.hypot(t.x - player.x, t.y - player.y) <= maxDist) {
      return true;
    }
  }
  for (let i = 0; i < world.statusZones.length; i++) {
    const z = world.statusZones[i];
    if (z.ownerSlot === player.slot && z.life > 0 && Math.hypot(z.x - player.x, z.y - player.y) <= maxDist) {
      return true;
    }
  }
  for (let i = 0; i < world.classSkillZones.length; i++) {
    const cz = world.classSkillZones[i];
    if (cz.ownerSlot === player.slot && cz.timer > 0 && !isTradeTool(cz) && Math.hypot(cz.x - player.x, cz.y - player.y) <= maxDist) {
      return true;
    }
  }
  return false;
}

/** Returns +1 pierce while the player is linked to their deployable network (`<= 160 px`), else 0. */
export function getZoneDeployableNetworkPierceBonus(world: World, player: PlayerEntity): number {
  return isPlayerLinkedToDeployableNetwork(world, player) ? SYNERGY_COMBAT_VALUES.zoneLinkPierceBonus : 0;
}

/** Grants +1 pierce once to freshly spawned non-derived player projectiles from a linked shot. */
export function grantZoneNetworkPierceSinceId(world: World, player: PlayerEntity, minProjId: number): number {
  if (!isPlayerLinkedToDeployableNetwork(world, player)) return 0;
  let granted = 0;
  world.projectiles.forEachActive((p) => {
    if (p.id < minProjId) return;
    if (p.owner !== 'player' || p.ownerSlot !== player.slot) return;
    if (p.derived || p.zoneNetworkPierced) return;
    if (p.kind === 'pet_bolt' || p.kind === 'pet_frost' || p.kind === 'rocket' || p.kind === 'acid_flask') return;
    p.pierceLeft += SYNERGY_COMBAT_VALUES.zoneLinkPierceBonus;
    p.zoneNetworkPierced = true;
    granted += 1;
  });
  return granted;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const nx = ax + t * dx;
  const ny = ay + t * dy;
  return (px - nx) * (px - nx) + (py - ny) * (py - ny);
}

/**
 * Grants +1 pierce (idempotently) to a player projectile passing through an active Red de Despliegue
 * node or player<->node tether while the owning player is linked (<= 160 px).
 */
export function applyZoneNetworkPierceToPassingProjectile(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
): boolean {
  if (proj.owner !== 'player' || proj.ownerSlot !== player.slot) return false;
  if (proj.derived || proj.zoneNetworkPierced) return false;
  if (proj.kind === 'pet_bolt' || proj.kind === 'pet_frost' || proj.kind === 'rocket' || proj.kind === 'acid_flask') {
    return false;
  }
  const rt = world.runtime.synergyBySlot?.[player.slot];
  if (!rt || rt.tiers.zone_deployable < 2) return false;

  const maxDist = SYNERGY_COMBAT_VALUES.zoneLinkRangePx;
  const tetherHitSq = 28 * 28;

  for (let i = 0; i < world.turrets.length; i++) {
    const t = world.turrets[i];
    if (t.ownerSlot !== player.slot || t.life <= 0) continue;
    if (Math.hypot(t.x - player.x, t.y - player.y) > maxDist) continue;
    if (
      pointToSegmentDistSq(proj.x, proj.y, player.x, player.y, t.x, t.y) <= tetherHitSq ||
      Math.hypot(proj.x - t.x, proj.y - t.y) <= 36 + proj.radius
    ) {
      proj.pierceLeft += SYNERGY_COMBAT_VALUES.zoneLinkPierceBonus;
      proj.zoneNetworkPierced = true;
      return true;
    }
  }

  for (let i = 0; i < world.statusZones.length; i++) {
    const z = world.statusZones[i];
    if (z.ownerSlot !== player.slot || z.life <= 0) continue;
    if (Math.hypot(z.x - player.x, z.y - player.y) > maxDist) continue;
    if (
      pointToSegmentDistSq(proj.x, proj.y, player.x, player.y, z.x, z.y) <= tetherHitSq ||
      Math.hypot(proj.x - z.x, proj.y - z.y) <= z.radius + proj.radius
    ) {
      proj.pierceLeft += SYNERGY_COMBAT_VALUES.zoneLinkPierceBonus;
      proj.zoneNetworkPierced = true;
      return true;
    }
  }

  for (let i = 0; i < world.classSkillZones.length; i++) {
    const cz = world.classSkillZones[i];
    if (cz.ownerSlot !== player.slot || cz.timer <= 0 || isTradeTool(cz)) continue;
    if (Math.hypot(cz.x - player.x, cz.y - player.y) > maxDist) continue;
    if (
      pointToSegmentDistSq(proj.x, proj.y, player.x, player.y, cz.x, cz.y) <= tetherHitSq ||
      Math.hypot(proj.x - cz.x, cz.y - cz.y) <= cz.radius + proj.radius
    ) {
      proj.pierceLeft += SYNERGY_COMBAT_VALUES.zoneLinkPierceBonus;
      proj.zoneNetworkPierced = true;
      return true;
    }
  }

  return false;
}

/**
 * Triggered on each player shot: overdrives owned turrets within <= 160 px by +25% fire rate
 * for 1.5s (refreshable, non-stacking). Returns true if the player is linked to any owned node.
 */
export function applyZoneDeployableShotOverdrive(world: World, player: PlayerEntity): boolean {
  const rt = evaluatePlayerSynergies(world, player, { recordCodex: false });
  if (rt.tiers.zone_deployable < 2) return false;
  const maxDist = SYNERGY_COMBAT_VALUES.zoneLinkRangePx;
  let linked = false;

  for (let i = 0; i < world.turrets.length; i++) {
    const t = world.turrets[i];
    if (t.ownerSlot !== player.slot || t.life <= 0) continue;
    if (Math.hypot(t.x - player.x, t.y - player.y) <= maxDist) {
      t.overdriveTimer = SYNERGY_COMBAT_VALUES.zoneOverdriveDurationSec;
      linked = true;
    }
  }

  if (!linked) {
    for (let i = 0; i < world.statusZones.length; i++) {
      const z = world.statusZones[i];
      if (z.ownerSlot === player.slot && z.life > 0 && Math.hypot(z.x - player.x, z.y - player.y) <= maxDist) {
        linked = true;
        break;
      }
    }
  }
  if (!linked) {
    for (let i = 0; i < world.classSkillZones.length; i++) {
      const cz = world.classSkillZones[i];
      if (cz.ownerSlot === player.slot && cz.timer > 0 && !isTradeTool(cz) && Math.hypot(cz.x - player.x, cz.y - player.y) <= maxDist) {
        linked = true;
        break;
      }
    }
  }

  return linked;
}

function findNearestLivingEnemy(world: World, x: number, y: number, maxRange: number) {
  let best = null;
  let bestDist = maxRange;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

/**
 * Intercepts a single standard enemy projectile with `Fortaleza Inquebrantable` (`guard_counter` Tier 6):
 * - Explicitly bypasses heavy telegraphed 2-HP enemy/boss attacks (they still require dodge or parry).
 * - Consumes 1 of the max 12 absorbs per activation and fires 1 shock arc per absorbed projectile.
 */
export function tryAbsorbEnemyProjectileWithGuardDome(
  world: World,
  player: PlayerEntity,
  proj: ProjectileEntity,
): boolean {
  if (proj.owner !== 'enemy' || !proj.active) return false;
  if (isHeavyTelegraphedEnemyProjectile(proj)) return false;

  const rt = ensurePlayerSynergyRuntime(world, player.slot);
  const peak = rt.activePeak;
  if (!peak || peak.fantasyId !== 'guard_counter' || peak.remainingSec <= 0) return false;
  const remaining = peak.absorbsRemaining ?? 0;
  if (remaining <= 0) return false;

  const radius = SYNERGY_COMBAT_VALUES.guardDomeRadius;
  if (Math.hypot(proj.x - player.x, proj.y - player.y) > radius + proj.radius) return false;

  const px = proj.x;
  const py = proj.y;
  world.projectiles.release(proj);
  peak.absorbsRemaining = remaining - 1;
  world.spawnParticles(px, py, '#2ea893', 5, 160, [1.8, 3.2]);

  const target = findNearestLivingEnemy(world, player.x, player.y, 320);
  if (target) {
    spawnChainArc(world, px, py, target.x, target.y, '#2ea893', 3.0, 0.22);
    runGuardedProc(world.runtime.procContext, () => {
      world.damageEnemy(target, scalePassiveProcDamage(26, 10), 0, 0, false);
    });
  } else {
    spawnChainArc(world, player.x, player.y, px, py, '#2ea893', 2.6, 0.2);
  }
  return true;
}

/** Sweeps active standard enemy projectiles inside the player's Fortaleza Inquebrantable dome. */
export function sweepGuardDomeProjectiles(world: World, player: PlayerEntity): number {
  const rt = world.runtime.synergyBySlot?.[player.slot];
  const peak = rt?.activePeak;
  if (!peak || peak.fantasyId !== 'guard_counter' || peak.remainingSec <= 0 || (peak.absorbsRemaining ?? 0) <= 0) {
    return 0;
  }
  let absorbed = 0;
  world.projectiles.forEachActive((p) => {
    if ((peak.absorbsRemaining ?? 0) <= 0) return;
    if (tryAbsorbEnemyProjectileWithGuardDome(world, player, p)) {
      absorbed += 1;
    }
  });
  return absorbed;
}
