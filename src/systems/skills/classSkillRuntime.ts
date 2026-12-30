/**
 * Class Skill Runtime Updates (Phase 4.5):
 * Ticks class cooldowns, active sigils/zones, reflective aegis,
 * chronal orbital discs, and enemy class statuses deterministically.
 */
import { avoidDangerHue, PLAYER_SLASH_HEX } from '../../data/visualPalette';
import type { World } from '../../core/World';
import type { ClassSkillZoneEntity, EnemyEntity, PlayerEntity } from '../../core/types';
import { isEchoWavering } from '../echoWavering';
import { isEnemyAutoTargetable, isEnemyPassiveDamageTarget } from '../enemyTargetability';
import { isEnemySurrendered } from '../mareaMorale';
import { isTradeTool, tickTradeTool } from './tradeTools';

/** Ticks class cooldowns, active sigils/zones, reflective aegis, chronal orbitals, and enemy class statuses. */
export function updateClassSkillRuntime(world: World, dt: number): void {
  // 1. Per-player timers & active reflective aegis / chronal orbital blades
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if ((p.classSkillCooldownTimer ?? 0) > 0) p.classSkillCooldownTimer = Math.max(0, (p.classSkillCooldownTimer ?? 0) - dt);
    if ((p.aegisReflectTimer ?? 0) > 0) p.aegisReflectTimer = Math.max(0, (p.aegisReflectTimer ?? 0) - dt);
    if ((p.predatorBuffTimer ?? 0) > 0) p.predatorBuffTimer = Math.max(0, (p.predatorBuffTimer ?? 0) - dt);
    if ((p.bloodReapCdTimer ?? 0) > 0) p.bloodReapCdTimer = Math.max(0, (p.bloodReapCdTimer ?? 0) - dt);
    if ((p.classReactionCdTimer ?? 0) > 0) p.classReactionCdTimer = Math.max(0, (p.classReactionCdTimer ?? 0) - dt);

    if (p.hp <= 0) continue;

    // Vanguard Égida Sísmica active projectile block / reflect window
    if ((p.aegisReflectTimer ?? 0) > 0) {
      const reflectMod = p.classSkillMods?.flags.has('q_vanguard_reflect') ?? false;
      world.projectiles.forEachActive((proj) => {
        if (proj.owner !== 'enemy') return;
        if (Math.hypot(proj.x - p.x, proj.y - p.y) <= 78 + proj.radius) {
          const px = proj.x;
          const py = proj.y;
          world.projectiles.release(proj);
          world.spawnParticles(px, py, '#fbbf24', 5, 160, [2, 3.6]);
          if (reflectMod) {
            const target = world.enemies.find((e) => isEnemyAutoTargetable(e));
            const ang = target ? Math.atan2(target.y - py, target.x - px) : p.aimAngle;
            world.withPlayer(p, () => {
              world.spawnProjectile({
                owner: 'player',
                kind: 'bolt',
                x: px,
                y: py,
                vx: Math.cos(ang) * 860,
                vy: Math.sin(ang) * 860,
                radius: 6,
                damage: 42,
                manaRefund: 0,
                maxLife: 0.85,
                pierceLeft: 1,
                relicGen: 1,
                color: '#fbbf24',
              });
            });
          }
        }
      });
    }

    // Chrono Warden orbital discs
    if ((p.classOrbitalTimer ?? 0) > 0) {
      p.classOrbitalTimer = Math.max(0, (p.classOrbitalTimer ?? 0) - dt);
      p.classOrbitalAngle = (p.classOrbitalAngle ?? 0) + dt * 5.2;
      if (world.rngs.combat.chance(0.28)) {
        for (let k = 0; k < 3; k++) {
          const a = (p.classOrbitalAngle ?? 0) + (k * Math.PI * 2) / 3;
          const ox = p.x + Math.cos(a) * 58;
          const oy = p.y + Math.sin(a) * 58;
          for (const e of world.enemies) {
            if (isEnemyPassiveDamageTarget(e) && !isEchoWavering(e) && Math.hypot(e.x - ox, e.y - oy) <= e.radius + 14) {
              e.markTimer = Math.max(e.markTimer ?? 0, 2.5);
              world.withPlayer(p, () => world.damageEnemy(e, 12, 0, 0, false));
            }
          }
        }
      }
    }
  }

  // 2. Active Class Skill Zones (delayed sigils, echoes, mutagenic clouds, stasis domes)
  for (let i = world.classSkillZones.length - 1; i >= 0; i--) {
    const z = world.classSkillZones[i];
    z.timer -= dt;
    const owner = world.getPlayerBySlot(z.ownerSlot) ?? world.player;

    if (isTradeTool(z)) {
      if (tickTradeTool(world, owner, z, dt)) {
        const at = world.classSkillZones.indexOf(z);
        if (at >= 0) world.classSkillZones.splice(at, 1);
      }
      continue;
    }

    if (z.kind === 'alchemist_cloud' || z.kind === 'stasis_dome') {
      z.tickAccum = (z.tickAccum ?? 0) + dt;
      if (z.tickAccum >= 0.4) {
        z.tickAccum = 0;
        for (const e of world.enemies) {
          if (!isEnemyPassiveDamageTarget(e) || isEchoWavering(e)) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
            if (z.kind === 'alchemist_cloud') {
              e.poisonTimer = Math.max(e.poisonTimer, 2.6);
              world.withPlayer(owner, () => world.damageEnemy(e, z.damage, 0, 0, false));
            } else {
              e.freezeTimer = Math.max(e.freezeTimer, 1.4);
              e.markTimer = Math.max(e.markTimer ?? 0, 2.2);
            }
          }
        }
        // Ally mana regen & haste inside mutagenic cloud
        for (const ally of world.playersInCircle(z.x, z.y, z.radius)) {
          if (z.kind === 'alchemist_cloud' && z.flags.includes('alchemist_ally_haste_zone')) {
            world.withPlayer(ally, () => world.restoreMana(4, false));
          }
        }
      }
    }

    if (z.timer <= 0) {
      if (z.kind === 'convergence_seal' || z.kind === 'pyre_seal') {
        detonateAcolyteSigil(world, owner, z);
      } else if (z.kind === 'blade_echo') {
        world.spawnShockwave(z.x, z.y, z.radius, PLAYER_SLASH_HEX, 0.25);
        world.withPlayer(owner, () => {
          for (const e of world.enemies) {
            if (!e.dying && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
              world.damageEnemy(e, z.damage, 0, 0, true);
            }
          }
        });
      } else if (z.kind === 'stasis_dome' && z.flags.includes('keystone_chronal_collapse')) {
        world.spawnShockwave(z.x, z.y, z.radius + 20, '#fde047', 0.36);
        world.spawnFloatingText(z.x, z.y - 20, '¡COLAPSO CRONAL!', '#fde047', 'callout', 1.12);
        world.withPlayer(owner, () => {
          for (const e of world.enemies) {
            if (!e.dying && Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
              world.damageEnemy(e, 46, (z.x - e.x) * 2.1, (z.y - e.y) * 2.1, false);
            }
          }
        });
      }
      world.classSkillZones.splice(i, 1);
    }
  }

  // 3. Enemy Class Statuses (Stun, Fracture, Burn, Bleed, Mark, Shatter CD)
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || isEchoWavering(e) || isEnemySurrendered(e)) continue;
    if ((e.stunTimer ?? 0) > 0) {
      e.stunTimer = Math.max(0, (e.stunTimer ?? 0) - dt);
      if (!e.isBoss) {
        e.vx *= 0.72;
        e.vy *= 0.72;
        e.attackCooldown = Math.max(e.attackCooldown, 0.25);
      }
    }
    if ((e.fractureTimer ?? 0) > 0) e.fractureTimer = Math.max(0, (e.fractureTimer ?? 0) - dt);
    if ((e.markTimer ?? 0) > 0) e.markTimer = Math.max(0, (e.markTimer ?? 0) - dt);
    if ((e.shatterCdTimer ?? 0) > 0) e.shatterCdTimer = Math.max(0, (e.shatterCdTimer ?? 0) - dt);

    if ((e.burnTimer ?? 0) > 0) {
      e.burnTimer = Math.max(0, (e.burnTimer ?? 0) - dt);
      e.burnTickAccum = (e.burnTickAccum ?? 0) + dt;
      if (e.burnTickAccum >= 0.45 && !(e.isBoss && e.phaseTransitionTimer > 0)) {
        e.burnTickAccum = 0;
        world.damageEnemy(e, e.isBoss ? 14 : 11, 0, 0, false);
        if (e.dying) continue;
      }
    }
    if ((e.bleedTimer ?? 0) > 0) {
      e.bleedTimer = Math.max(0, (e.bleedTimer ?? 0) - dt);
      e.bleedTickAccum = (e.bleedTickAccum ?? 0) + dt;
      if (e.bleedTickAccum >= 0.5 && !(e.isBoss && e.phaseTransitionTimer > 0)) {
        e.bleedTickAccum = 0;
        world.damageEnemy(e, e.isBoss ? 13 : 10, 0, 0, false);
      }
    }
  }
}

function detonateAcolyteSigil(world: World, owner: PlayerEntity, z: ClassSkillZoneEntity): void {
  const isPyre = z.kind === 'pyre_seal';
  const isFrost = z.flags.includes('q_acolyte_frost_sigil');
  const isStormTether = z.flags.includes('q_acolyte_storm_tether');

  world.spawnShockwave(z.x, z.y, z.radius, avoidDangerHue(z.color), 0.34);
  world.spawnParticles(z.x, z.y, avoidDangerHue(z.color), 20, 270, [2.4, 5.0]);

  let hits = 0;
  const hitList: EnemyEntity[] = [];
  world.withPlayer(owner, () => {
    for (const e of world.enemies) {
      if (e.dying) continue;
      if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
        hits += 1;
        hitList.push(e);
        e.markTimer = Math.max(e.markTimer ?? 0, 4.5);
        if (isPyre) e.burnTimer = Math.max(e.burnTimer ?? 0, 4.2);
        if (isFrost) e.freezeTimer = Math.max(e.freezeTimer, 3.0);
        world.damageEnemy(e, z.damage, 0, 0, true);
      }
    }

    // Chain arc from hit targets to nearby marked enemies
    if (hitList.length > 0) {
      const origin = hitList[0];
      for (const other of world.enemies) {
        if (other.dying || other.id === origin.id || (other.markTimer ?? 0) <= 0) continue;
        if (Math.hypot(other.x - origin.x, other.y - origin.y) <= 240) {
          world.chainArcs.push({ x1: origin.x, y1: origin.y, x2: other.x, y2: other.y, life: 0.24, maxLife: 0.24, color: z.color, width: 3.4 });
          world.damageEnemy(other, Math.round(z.damage * 0.55), 0, 0, false);
          break;
        }
      }
    }

    if (isPyre && world.statusZones.length < 10) {
      world.statusZones.push({ id: world.allocId(), kind: 'fire', x: z.x, y: z.y, radius: Math.round(z.radius * 0.72), life: 3.4, maxLife: 3.4, dps: 22, tickAccum: 0, ownerSlot: owner.slot });
    }

    if (isFrost) {
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI * 2) / 6;
        world.spawnProjectile({
          owner: 'player',
          kind: 'bolt',
          x: z.x,
          y: z.y,
          vx: Math.cos(a) * 680,
          vy: Math.sin(a) * 680,
          radius: 5,
          damage: 24,
          manaRefund: 0,
          maxLife: 0.55,
          pierceLeft: 1,
          relicGen: 1,
          color: '#38bdf8',
        });
      }
    }

    if (isStormTether) {
      world.chainArcs.push({ x1: owner.x, y1: owner.y, x2: z.x, y2: z.y, life: 0.28, maxLife: 0.28, color: '#c084fc', width: 4.5 });
      if (hits >= 2) {
        owner.classSkillCooldownTimer = Math.max(0, (owner.classSkillCooldownTimer ?? 0) - 1.4);
      }
    }
  });
}
