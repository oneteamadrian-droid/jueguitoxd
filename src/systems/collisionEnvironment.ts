import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { tryOpenSecretWallAt } from '../core/world/balanceScaling';
import { updateTacticalRoomProps } from '../core/world/tacticalRoomProps';
import { getVfxRng } from '../core/world/worldVfx';
import { onExtendedAffixHitPlayer } from '../core/rpg/rpgEncounterDirector';
import { FEEL } from '../data/feel';
import { AMMO_TABLE, getPickupCalibre } from '../data/ammoTable';
import { addReserveAmmo, hasReserveRoom } from './ammo';
import { ANTI_STATIC_CONFIG } from './enemyAI/antiStaticPressure';
import { isOddHarmless } from './enemyAI/oddArchetypesAI';
import { isEnemyPhasedIntangible, tryParryEnemyStrike } from './enemyAI/verbCounterplayHooks';
import { getGoldMultiplierFromRelics } from './RelicSystem';
import { onGoldPickupRelics } from './relicMobilityHooks';
import { damageRegionCoverInBlast } from './worldRegionCollision';
import { isOrbOrRestHealingBlocked } from './decisionNodeEffects';
import { cutCorpsesInBlast } from './corpseRising';
import { isEchoWavering } from './echoWavering';
import { hitSquadAlly, hitSquadAllyInCircle, hitSquadAllyOnLine, hittableSquadAlly } from './squadAllyWounds';
import { isWaitingDuelist } from '../data/duelRoom';
import { isEnemyPassiveDamageTarget } from './enemyTargetability';
import { isTruceHeld } from './truceState';
import { isEnemySurrendered } from './mareaMorale';
import { trySpawnVaporConductorCloud, updateSystemicInterconnect } from './systemicInterconnect';
import { damageArenaBossConstruct, isBeamBlockedBySlagPillar } from './enemyAI/arenaBossAI';
import { tickVoltaicTerrainSystem } from './voltaicTerrainSystem';

function contactLabelForEnemy(e: EnemyEntity): string {
  if (e.isBoss) return e.bossName ?? 'Jefe de Etapa';
  if (e.archetype === 'bulwark') return 'Juggernaut Acorazado';
  if (e.archetype === 'zigzag') return 'Sabueso Cibernético';
  if (e.archetype === 'blinker') return 'Acólito de Fase';
  if (e.archetype === 'mortar') return 'Artillero de Asedio';
  if (e.archetype === 'swarmer') return 'Garrapata Ósea';
  if (e.archetype === 'sniper') return 'Vigía de Torre';
  if (e.archetype === 'censor') return 'Capataz de Línea';
  if (e.archetype === 'lancer') return 'Lancero de Hierro';
  if (e.archetype === 'aegis_warden') return 'Guardián Égida';
  if (e.archetype === 'rift_weaver') return 'Tejedor de Grietas';
  if (e.archetype === 'harrier') return 'Hostigador Orbital';
  if (e.archetype === 'aegis_lancer') return 'Baluarte';
  if (e.archetype === 'rift_siphon') return 'Canalizador';
  if (e.archetype === 'cinder_mortar') return 'Artillero';
  if (e.archetype === 'phase_stalker') return 'Cazador';
  if (e.archetype === 'null_sentinel') return 'Supresor';
  if (e.archetype === 'volatile_husk') return 'Disruptor';
  if (e.archetype === 'arc_weaver') return 'Tejedor de Arco';
  if (e.archetype === 'chrono_bulwark') return 'Baluarte Crono';
  if (e.archetype === 'resonante_repetidor') return 'Repetidor';
  if (e.archetype === 'resonante_portavoz') return 'Portavoz';
  if (e.archetype === 'vertido') return 'Vertido';
  if (e.archetype === 'zurdo') return 'Zurdo';
  if (e.archetype === 'quieto') return 'Quieto';
  if (e.archetype === 'comensal') return 'Un Comensal';
  return 'Acechador de Hoja';
}

/** Bodies that touch without hurting: fading, intangible, or just arrived. */
function isTouchHarmless(e: EnemyEntity): boolean {
  return e.dying || isEchoWavering(e) || isTruceHeld(e) || isEnemySurrendered(e) || isOddHarmless(e) || isWaitingDuelist(e) || isEnemyPhasedIntangible(e) || (e.isBoss && e.phaseTransitionTimer > 0) || (e.contactDamageGraceTimer ?? 0) > 0;
}

/** A body that runs into the squad ally. In the middle of a charge it costs double. */
function touchSquadAlly(world: World, queryBuffer: EnemyEntity[]): void {
  const ally = hittableSquadAlly(world);
  if (!ally) return;
  for (const e of world.enemyGrid.queryRadius(ally.x, ally.y, ally.radius + 54, queryBuffer)) {
    if (isTouchHarmless(e) || Math.hypot(ally.x - e.x, ally.y - e.y) > ally.radius + e.radius - 3) continue;
    if (hitSquadAlly(world, { source: e.isBoss ? 'boss' : 'enemy', heavy: e.attackState === 'active' })) return;
  }
}

/**
 * Updates biome traps, lingering elemental status zones, mortar strike detonations,
 * enemy body contact knockback, and magnetic pickup collection.
 */
export function updateEnvironmentCollisions(
  world: World,
  dt: number,
  queryBuffer: EnemyEntity[],
): void {
  updateTacticalRoomProps(world, dt);
  updateSystemicInterconnect(world, dt);
  tickVoltaicTerrainSystem(world, dt);
  if (world.runtime.arenaBoss) {
    world.projectiles.forEachActive((p) => {
      if (p.owner === 'player' && damageArenaBossConstruct(world, p.x, p.y, p.radius, p.damage)) {
        if (p.pierceLeft <= 0) world.projectiles.release(p);
        else p.pierceLeft -= 1;
      }
    });
  }

  // Biome-specific environmental traps
  for (let t = 0; t < world.biomeTraps.length; t++) {
    const trap = world.biomeTraps[t];
    trap.cycleTimer += dt;

    if (trap.kind === 'spikes' || trap.kind === 'lava_vent' || trap.kind === 'void_rift') {
      const cycle = trap.cycleTimer % 3.6;
      const wasActive = trap.active;
      trap.active = cycle >= 2.2 && cycle < 3.2;
      if (trap.active && !wasActive) {
        world.spawnParticles(
          trap.x,
          trap.y,
          trap.kind === 'lava_vent' ? '#f97316' : trap.kind === 'void_rift' ? '#ec4899' : '#e2e8f0',
          10,
          140,
          [2, 4],
        );
      }
      if (trap.active) {
        const label =
          trap.kind === 'lava_vent'
            ? 'Respiradero de Magma'
            : trap.kind === 'void_rift'
              ? 'Grieta del Vacío'
              : 'Pinchos de Hierro';
        for (const victim of world.playersInCircle(trap.x, trap.y, trap.radius - 4)) {
          world.withPlayer(victim, () => world.damagePlayer(1, label));
        }
        for (let i = 0; i < world.enemies.length; i++) {
          const e = world.enemies[i];
          if (!e.dying && !e.isBoss && !isEchoWavering(e) && !isTruceHeld(e) && !isEnemySurrendered(e) && Math.hypot(e.x - trap.x, e.y - trap.y) <= trap.radius) {
            e.hp -= 18 * dt;
            if (e.hp <= 0) {
              world.damageEnemy(e, 1, 0, 0, false);
            }
          }
        }
      }
    } else if (trap.kind === 'ice_patch') {
      for (const victim of world.playersInCircle(trap.x, trap.y, trap.radius)) {
        victim.vx *= 1 + 0.14 * dt * 6;
        victim.vy *= 1 + 0.14 * dt * 6;
      }
    } else if (trap.kind === 'acid_pool') {
      for (const victim of world.playersInCircle(trap.x, trap.y, trap.radius - 4)) {
        victim.poisonTimer = Math.max(victim.poisonTimer, 0.75);
      }
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (isEnemyPassiveDamageTarget(e) && !isEchoWavering(e) && !isTruceHeld(e) && Math.hypot(e.x - trap.x, e.y - trap.y) <= trap.radius) {
          e.poisonTimer = Math.max(e.poisonTimer, 1.5);
        }
      }
    }
  }

  for (let z = world.statusZones.length - 1; z >= 0; z--) {
    const zone = world.statusZones[z];
    zone.life -= dt;
    if (zone.life <= 0) {
      world.statusZones.splice(z, 1);
      continue;
    }

    const vfxRng = getVfxRng(world);
    if (vfxRng.chance(0.25)) {
      const a = vfxRng.next() * Math.PI * 2;
      const dist = vfxRng.next() * zone.radius * 0.85;
      const particleColor =
        zone.kind === 'cryo' ? '#bae6fd' : zone.kind === 'fire' ? '#fb923c' : '#a3e635';
      world.spawnParticles(
        zone.x + Math.cos(a) * dist,
        zone.y + Math.sin(a) * dist,
        particleColor,
        1,
        zone.kind === 'fire' ? 52 : 35,
        [2, 3.8],
      );
    }

    if (zone.kind === 'fire') {
      zone.tickAccum = (zone.tickAccum ?? 0) + dt;
      if (zone.tickAccum >= 0.35) {
        zone.tickAccum -= 0.35;
        const burnDmg = Math.max(5, Math.round((zone.dps ?? 24) * 0.35));
        if (zone.ownerSlot === undefined) {
          for (const victim of world.playersInCircle(zone.x, zone.y, zone.radius - 4)) {
            world.withPlayer(victim, () => world.damagePlayer(1, 'Brasas Ardientes'));
          }
        } else {
          const owner = world.getPlayerBySlot(zone.ownerSlot) ?? world.player;
          world.withPlayer(owner, () => {
            for (let i = 0; i < world.enemies.length; i++) {
              const e = world.enemies[i];
              if (!isEnemyPassiveDamageTarget(e) || isEchoWavering(e) || isTruceHeld(e)) continue;
              if (Math.hypot(e.x - zone.x, e.y - zone.y) <= zone.radius + e.radius * 0.45) {
                world.damageEnemy(e, burnDmg, 0, 0, false);
              }
            }
          });
        }
      }
      continue;
    }

    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!isEnemyPassiveDamageTarget(e) || isEchoWavering(e) || isTruceHeld(e)) continue;
      if (Math.hypot(e.x - zone.x, e.y - zone.y) <= zone.radius + e.radius * 0.4) {
        if (zone.kind === 'cryo') {
          e.freezeTimer = Math.max(e.freezeTimer, 1.4);
        } else {
          e.poisonTimer = Math.max(e.poisonTimer, 2.2);
        }
      }
    }

    // Player-created poison pools (Esporas Necróticas) do not poison allies
    if (zone.ownerSlot === undefined) {
      for (const victim of world.playersInCircle(zone.x, zone.y, zone.radius)) {
        if (zone.kind === 'cryo') {
          victim.freezeTimer = Math.max(victim.freezeTimer, 0.85);
        } else {
          victim.poisonTimer = Math.max(victim.poisonTimer, 0.9);
        }
      }
    }
  }

  for (let m = world.mortarTelegraphs.length - 1; m >= 0; m--) {
    const mortar = world.mortarTelegraphs[m];
    mortar.timer -= dt;
    if (mortar.timer <= 0) {
      world.bus.emit('explosion', { x: mortar.x, y: mortar.y, radius: mortar.radius, kind: 'explosive' });
      world.spawnShockwave(mortar.x, mortar.y, mortar.radius, mortar.color, 0.3);
      world.spawnParticles(mortar.x, mortar.y, mortar.color, 18, 250, [2.4, 5.2]);
      world.addFloorDecal(mortar.x, mortar.y, 'scorch', '#09090b', mortar.radius * 0.45, 0.48);
      tryOpenSecretWallAt(world, mortar.x, mortar.y, mortar.radius, 'mortar');
      damageRegionCoverInBlast(world, mortar.x, mortar.y, mortar.radius, true);
      cutCorpsesInBlast(world, mortar.x, mortar.y, mortar.radius);

      if (mortar.spawnZoneKind && world.statusZones.length < 16) {
        const emberLife = mortar.emberDurationSec ?? ANTI_STATIC_CONFIG.hostileZoneDurationSec;
        world.statusZones.push({
          id: world.allocId(),
          kind: mortar.spawnZoneKind,
          x: mortar.x,
          y: mortar.y,
          radius: Math.max(52, Math.round(mortar.radius * 0.92)),
          life: emberLife,
          maxLife: emberLife,
          dps: mortar.spawnZoneKind === 'fire' ? 14 : undefined,
          tickAccum: 0,
        });
        if (mortar.spawnZoneKind === 'fire') {
          trySpawnVaporConductorCloud(world, mortar.x, mortar.y, mortar.radius);
        }
      }

      for (const victim of world.playersInCircle(mortar.x, mortar.y, mortar.radius + 16 * 0.4)) {
        world.withPlayer(victim, () => world.damagePlayer(mortar.damage, 'Impacto de Mortero'));
      }
      hitSquadAllyInCircle(world, mortar.x, mortar.y, mortar.radius + 16 * 0.4, { source: mortar.fromBoss ? 'boss' : 'enemy', blast: true });
      for (let hIdx = 0; hIdx < world.hazards.length; hIdx++) {
        const h = world.hazards[hIdx];
        if (!h.detonated && Math.hypot(h.x - mortar.x, h.y - mortar.y) <= mortar.radius + h.radius) {
          world.triggerHazard(h);
        }
      }
      world.mortarTelegraphs.splice(m, 1);
    }
  }

  // Boss telegraphed sigil beams & voltaic lightning grid lines
  for (let b = world.bossBeams.length - 1; b >= 0; b--) {
    const beam = world.bossBeams[b];
    if (beam.sweepRate && beam.originX !== undefined && beam.originY !== undefined) {
      const cos = Math.cos(beam.sweepRate * dt);
      const sin = Math.sin(beam.sweepRate * dt);
      const r1x = beam.x1 - beam.originX;
      const r1y = beam.y1 - beam.originY;
      beam.x1 = beam.originX + r1x * cos - r1y * sin;
      beam.y1 = beam.originY + r1x * sin + r1y * cos;
      const r2x = beam.x2 - beam.originX;
      const r2y = beam.y2 - beam.originY;
      beam.x2 = beam.originX + r2x * cos - r2y * sin;
      beam.y2 = beam.originY + r2x * sin + r2y * cos;
    }
    beam.timer -= dt;
    if (beam.timer <= 0) {
      const mx = (beam.x1 + beam.x2) * 0.5;
      const my = (beam.y1 + beam.y2) * 0.5;
      world.spawnBeamFlash(beam.x1, beam.y1, beam.x2, beam.y2, beam.color, Math.max(8, beam.width * 0.65), 0.24);
      world.spawnParticles(mx, my, beam.color, 14, 220, [2.2, 4.6]);
      world.bus.emit('enemyAttack', { enemyId: -1, archetype: 'boss', x: mx, y: my, variant: 'sigil_beam' });

      const dx = beam.x2 - beam.x1;
      const dy = beam.y2 - beam.y1;
      const lenSq = dx * dx + dy * dy;
      for (let pi = 0; pi < world.players.length; pi++) {
        const victim = world.players[pi];
        if (victim.hp <= 0) continue;
        const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((victim.x - beam.x1) * dx + (victim.y - beam.y1) * dy) / lenSq)) : 0;
        const nx = beam.x1 + t * dx;
        const ny = beam.y1 + t * dy;
        const hitRad = victim.radius + beam.width * 0.45;
        if ((victim.x - nx) * (victim.x - nx) + (victim.y - ny) * (victim.y - ny) <= hitRad * hitRad) {
          if (!isBeamBlockedBySlagPillar(world, beam.x1, beam.y1, victim.x, victim.y)) {
            world.withPlayer(victim, () => world.damagePlayer(beam.damage, beam.label ?? 'Haz Sigilista'));
          }
        }
      }
      hitSquadAllyOnLine(world, beam, beam.width * 0.45, { source: beam.fromBoss ? 'boss' : 'enemy', heavy: true });
      if (beam.spawnZoneKind && world.statusZones.length < 16) {
        world.statusZones.push({
          id: world.allocId(),
          kind: beam.spawnZoneKind,
          x: mx,
          y: my,
          radius: 56,
          life: ANTI_STATIC_CONFIG.hostileZoneDurationSec,
          maxLife: ANTI_STATIC_CONFIG.hostileZoneDurationSec,
          dps: beam.spawnZoneKind === 'fire' ? 14 : undefined,
          tickAccum: 0,
        });
      }
      world.bossBeams.splice(b, 1);
    }
  }

  for (let h = world.hazards.length - 1; h >= 0; h--) {
    if (world.hazards[h].detonated) {
      world.hazards.splice(h, 1);
    }
  }

  // Enemy body contact vs every living squad member
  for (let pi = 0; pi < world.players.length; pi++) {
    const victim = world.players[pi];
    if (victim.hp <= 0) continue;
    const nearby = world.enemyGrid.queryRadius(victim.x, victim.y, victim.radius + 54, queryBuffer);
    for (let i = 0; i < nearby.length; i++) {
      const e = nearby[i];
      if (isTouchHarmless(e)) continue;
      const dx = victim.x - e.x;
      const dy = victim.y - e.y;
      const minDist = victim.radius + e.radius - 3;
      if (dx * dx + dy * dy <= minDist * minDist) {
        if (e.archetype === 'aegis_lancer' && e.attackState === 'active' && tryParryEnemyStrike(world, victim, e, 'aegis_charge', e.x, e.y)) {
          continue;
        }
        const contactDmg = e.attackState === 'active' ? (e.damageAmount ?? 1) : 1;
        if (world.withPlayer(victim, () => world.damagePlayer(contactDmg, contactLabelForEnemy(e)))) {
          onExtendedAffixHitPlayer(world, e);
          const dist = Math.hypot(dx, dy) || 1;
          victim.vx += (dx / dist) * FEEL.knockback.contactPlayer;
          victim.vy += (dy / dist) * FEEL.knockback.contactPlayer;
        }
      }
    }
  }

  touchSquadAlly(world, queryBuffer);

  const goldMult = world.getCoop().goldMult;
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const p = world.pickups[i];
    const calibre = getPickupCalibre(p.kind);
    // Ammunition nobody has room for waits on the floor instead of fading.
    if (!calibre || world.players.some((cand) => cand.hp > 0 && hasReserveRoom(world, cand, calibre))) p.life -= dt;
    p.bobPhase += dt * 4.5;
    if (p.life <= 0) {
      world.pickups.splice(i, 1);
      continue;
    }

    // Hearts prefer a hurt squad member; everything else goes to whoever is closest.
    let target: PlayerEntity | null = null;
    let bestD = Infinity;
    for (let k = 0; k < world.players.length; k++) {
      const cand = world.players[k];
      if (cand.hp <= 0) continue;
      if (p.kind === 'vitality' && world.players.length > 1 && cand.hp >= cand.maxHp) continue;
      if (calibre && !hasReserveRoom(world, cand, calibre)) continue;
      const d = Math.hypot(cand.x - p.x, cand.y - p.y);
      if (d < bestD) {
        bestD = d;
        target = cand;
      }
    }
    if (!target && p.kind === 'vitality') {
      for (let k = 0; k < world.players.length; k++) {
        const cand = world.players[k];
        if (cand.hp <= 0) continue;
        const d = Math.hypot(cand.x - p.x, cand.y - p.y);
        if (d < bestD) {
          bestD = d;
          target = cand;
        }
      }
    }

    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 175) {
        const pull = (1 - dist / 175) * 660;
        p.vx += (dx / dist) * pull * dt;
        p.vy += (dy / dist) * pull * dt;
      }
    }

    p.vx *= 0.91;
    p.vy *= 0.91;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (target && Math.hypot(target.x - p.x, target.y - p.y) <= target.radius + p.radius + 6) {
      const collector = target;
      if (p.kind === 'vitality') {
        if (isOrbOrRestHealingBlocked(world)) {
          world.spawnFloatingText(p.x, p.y - 10, 'VOTO: SIN CURA', '#fbbf24', 'reward', 0.92);
        } else {
          collector.hp = Math.min(collector.maxHp, collector.hp + p.value);
          collector.trailHp = Math.max(collector.trailHp, collector.hp);
          world.spawnFloatingText(p.x, p.y - 10, `+${p.value} Vida`, '#10b981', 'reward', 1.0);
          world.spawnParticles(p.x, p.y, '#10b981', 8, 150);
        }
      } else if (p.kind === 'mana') {
        world.withPlayer(collector, () => world.restoreMana(p.value, false));
        world.spawnFloatingText(p.x, p.y - 10, `+${p.value} Maná`, '#38bdf8', 'reward', 0.95);
        world.spawnParticles(p.x, p.y, '#38bdf8', 8, 150);
      } else if (calibre) {
        const kept = addReserveAmmo(world, collector, calibre, p.value);
        world.spawnFloatingText(p.x, p.y - 10, `+${kept} ${AMMO_TABLE[calibre].label}`, AMMO_TABLE[calibre].color, 'reward', 0.95);
        world.spawnParticles(p.x, p.y, AMMO_TABLE[calibre].color, 6, 130);
      } else {
        const gained = Math.max(1, Math.round(p.value * goldMult * getGoldMultiplierFromRelics(collector)));
        world.shards += gained;
        world.addScore(gained * 5);
        world.spawnFloatingText(p.x, p.y - 10, `+${gained} Oro`, '#fbbf24', 'reward', 0.85);
        world.spawnParticles(p.x, p.y, '#f59e0b', 6, 130);
        if (collector.buildSnapshot?.itemBonuses.specialRules.has('gold_restores_mana')) {
          world.withPlayer(collector, () => world.restoreMana(4, false));
        }
        onGoldPickupRelics(world, collector, p.x, p.y);
      }
      world.bus.emit('pickupCollected', { kind: p.kind, value: p.value, x: p.x, y: p.y });
      world.pickups.splice(i, 1);
    }
  }
}
