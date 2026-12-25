/**
 * Combat & Tactical Resolution handlers for the 5 Tactical Room Prop families.
 * Strictly headless, deterministic via SeededRng, and compliant with combatCaps (14% boss clamp, zero free HP).
 */
import { FRIENDLY_WARM_HEX } from '../../data/visualPalette';
import type { World } from '../World';
import { createEnemy } from '../../entities/Enemy';
import { grantCraftMaterials } from '../rpg/blacksmithCrafting';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { spawnChainArc, spawnStatusZoneCapped } from '../../systems/RelicSystem';
import { clampEntityToArena, findSafeArenaPosition } from './worldGeometry';
import type { TacticalPropEntity } from './tacticalRoomProps';

function pointNearSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number, halfWidth: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq)) : 0;
  const ox = px - (x1 + t * dx);
  const oy = py - (y1 + t * dy);
  return ox * ox + oy * oy <= halfWidth * halfWidth;
}

export function resolveRiskAltarActivation(world: World, prop: TacticalPropEntity, actorSlot: number): void {
  const actor = world.getPlayerBySlot(actorSlot) ?? world.player;
  prop.state = 'consumed';
  prop.triggeredBySlot = actor.slot;

  const floor = Math.max(1, world.room.floorNumber);
  const slagGain = 12 + floor * 3;
  const essenceGain = 2 + Math.floor(floor * 0.8);
  world.rpgProfile = updateCachedRpgProfile(
    grantCraftMaterials(world.rpgProfile, { slag_shard: slagGain, rune_essence: essenceGain }),
  );

  // Tactical energy recharge (mana + cooldown trim, NEVER free HP heal!)
  world.withPlayer(actor, () => world.restoreMana(Math.round(actor.maxMana * 0.45), false));
  actor.abilityCooldownTimer = +(actor.abilityCooldownTimer * 0.65).toFixed(2);
  if ((actor.classSkillCooldownTimer ?? 0) > 0) {
    actor.classSkillCooldownTimer = +((actor.classSkillCooldownTimer ?? 0) * 0.65).toFixed(2);
  }

  // Real risk price: 2 hostile ambushers + exit relock (+1 minor curse if post-combat)
  if (world.livingEnemyCount() === 0) world.curses += 1;
  const pool = ['lancer', 'zigzag', 'feinter'] as const;
  for (let i = 0; i < 2; i++) {
    const a = i * Math.PI + world.rngs.props.range(-0.5, 0.5);
    const pos = findSafeArenaPosition(
      world.room,
      prop.x + Math.cos(a) * 145,
      prop.y + Math.sin(a) * 145,
      24,
      { x: world.room.width * 0.5, y: world.room.height * 0.5 },
    );
    const arch = pool[world.rngs.props.int(0, pool.length - 1)];
    world.enemies.push(
      createEnemy(world.allocId(), arch, pos, Math.max(2, world.room.roomNumber), world.rngs.props, {
        hasShield: i === 0,
        playerCount: world.playerCount,
      }),
    );
    world.spawnShockwave(pos.x, pos.y, 48, FRIENDLY_WARM_HEX, 0.28);
  }
  world.room.exitGate.unlocked = false;

  world.spawnShockwave(prop.x, prop.y, 132, '#c9973e', 0.38);
  world.spawnParticles(prop.x, prop.y, '#fbbf24', 22, 240, [2.2, 4.8]);
  world.spawnFloatingText(
    prop.x,
    prop.y - 44,
    `ALTAR: +${slagGain} ESCORIA · +${essenceGain} ESENCIA`,
    '#fbbf24',
    'reward',
    1.04,
  );
  world.bus.emit('tacticalPropTriggered', {
    propId: prop.id,
    kind: prop.kind,
    action: 'activated',
    x: prop.x,
    y: prop.y,
    biomeId: prop.biomeId,
  });
}

export function resolveBarricadeShatter(
  world: World,
  prop: TacticalPropEntity,
  impactAngle: number,
  attackerSlot: number,
  onRubbleAdded: () => void,
): void {
  prop.state = 'collapsed';
  prop.hp = 0;
  prop.dirAngle = impactAngle;
  prop.collapseAnimTimer = 0.35;
  onRubbleAdded();

  const cosA = Math.cos(impactAngle);
  const sinA = Math.sin(impactAngle);
  world.spawnShockwave(prop.x + cosA * 24, prop.y + sinA * 24, 96, '#f59e0b', 0.28);
  world.spawnDirectionalParticles(prop.x, prop.y, cosA, sinA, '#cbd5e1', 18, 280, 0.72);
  world.addFloorDecal(prop.x, prop.y, 'crack', '#09090b', 28, 0.5);
  world.spawnFloatingText(prop.x, prop.y - 32, '¡METRALLA!', '#fbbf24', 'callout', 1.0);

  const actor = world.getPlayerBySlot(attackerSlot) ?? world.player;
  world.withPlayer(actor, () => {
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      const dx = e.x - prop.x;
      const dy = e.y - prop.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 128 + e.radius) {
        const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - impactAngle), Math.cos(Math.atan2(dy, dx) - impactAngle)));
        if (dist <= prop.radius + e.radius + 14 || diff <= 0.78) {
          world.damageEnemy(e, 52, cosA * 240, sinA * 240, false);
          if (!e.dying && !e.isBoss) {
            e.attackState = 'recovery';
            e.attackTimer = Math.max(e.attackTimer, 0.75);
          }
        }
      }
    }
  });
  for (let pi = 0; pi < world.players.length; pi++) {
    const v = world.players[pi];
    if (v.hp <= 0) continue;
    const dx = v.x - prop.x;
    const dy = v.y - prop.y;
    if (Math.hypot(dx, dy) <= 76) {
      const diff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - impactAngle), Math.cos(Math.atan2(dy, dx) - impactAngle)));
      if (diff <= 0.72) world.withPlayer(v, () => world.damagePlayer(1, 'Metralla de Barricada'));
    }
  }
  world.bus.emit('tacticalPropTriggered', {
    propId: prop.id,
    kind: prop.kind,
    action: 'collapsed',
    x: prop.x,
    y: prop.y,
    biomeId: prop.biomeId,
  });
}

export function resolvePillarCollapse(world: World, prop: TacticalPropEntity, onRubbleAdded: () => void): void {
  prop.state = 'collapsed';
  prop.collapseAnimTimer = 0.45;
  onRubbleAdded();

  const len = 148;
  const endX = prop.x + Math.cos(prop.dirAngle) * len;
  const endY = prop.y + Math.sin(prop.dirAngle) * len;
  const midX = (prop.x + endX) * 0.5;
  const midY = (prop.y + endY) * 0.5;
  world.spawnShockwave(midX, midY, 108, '#d92638', 0.36);
  world.spawnParticles(midX, midY, '#cbd5e1', 22, 260, [2.4, 5.4]);
  world.addFloorDecal(midX, midY, 'crack', '#09090b', 42, 0.58);
  world.spawnFloatingText(midX, midY - 26, '¡APLASTAMIENTO!', '#fbbf24', 'callout', 1.12);

  const actor = world.getPlayerBySlot(prop.triggeredBySlot) ?? world.player;
  world.withPlayer(actor, () => {
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      if (pointNearSegment(e.x, e.y, prop.x, prop.y, endX, endY, 34 + e.radius)) {
        world.damageEnemy(e, 95, Math.cos(prop.dirAngle) * 190, Math.sin(prop.dirAngle) * 190, false);
        if (!e.dying) {
          e.freezeTimer = Math.max(e.freezeTimer, 1.4);
          if (!e.isBoss) {
            e.attackState = 'recovery';
            e.attackTimer = Math.max(e.attackTimer, 1.4);
          }
        }
      }
    }
  });
  for (let pi = 0; pi < world.players.length; pi++) {
    const v = world.players[pi];
    if (v.hp > 0 && pointNearSegment(v.x, v.y, prop.x, prop.y, endX, endY, 30 + v.radius * 0.6)) {
      world.withPlayer(v, () => world.damagePlayer(1, 'Pilar Colapsado'));
    }
  }
  world.bus.emit('tacticalPropTriggered', {
    propId: prop.id,
    kind: prop.kind,
    action: 'collapsed',
    x: midX,
    y: midY,
    biomeId: prop.biomeId,
  });
}

export function resolveElementalRelay(world: World, prop: TacticalPropEntity): void {
  prop.state = 'cooldown';
  prop.cooldownTimer = prop.maxCooldownTimer;
  const actor = world.getPlayerBySlot(prop.triggeredBySlot) ?? world.player;
  const b = prop.biomeId;

  world.withPlayer(actor, () => {
    if (b === 'tech') {
      world.spawnShockwave(prop.x, prop.y, 130, '#38bdf8', 0.3);
      let hits = 0;
      let prevX = prop.x;
      let prevY = prop.y;
      for (let i = 0; i < world.enemies.length && hits < 3; i++) {
        const e = world.enemies[i];
        if (e.dying || Math.hypot(e.x - prop.x, e.y - prop.y) > 260) continue;
        hits += 1;
        if (e.shield > 0) e.shield = Math.max(0, e.shield - 45);
        spawnChainArc(world, prevX, prevY, e.x, e.y, '#38bdf8', 4.0, 0.28);
        world.damageEnemy(e, 58, 0, 0, false);
        prevX = e.x;
        prevY = e.y;
      }
      world.spawnFloatingText(prop.x, prop.y - 34, 'ARCO VOLTAICO', '#38bdf8', 'callout', 1.05);
    } else if (b === 'lava') {
      world.spawnShockwave(prop.x, prop.y, 158, '#f97316', 0.36);
      world.spawnParticles(prop.x, prop.y, '#f97316', 24, 260, [2.4, 5.2]);
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: prop.x,
        y: prop.y,
        radius: 112,
        life: 3.0,
        maxLife: 3.0,
        dps: 22,
        tickAccum: 0,
        ownerSlot: actor.slot,
      });
      for (const e of world.enemies) {
        if (!e.dying && Math.hypot(e.x - prop.x, e.y - prop.y) <= 158 + e.radius) world.damageEnemy(e, 64, 0, 0, false);
      }
      for (const v of world.playersInCircle(prop.x, prop.y, 68)) {
        world.withPlayer(v, () => world.damagePlayer(1, 'Brasero de Magma'));
      }
      world.spawnFloatingText(prop.x, prop.y - 34, 'ONDA ÍGNEA', '#fb923c', 'callout', 1.05);
    } else if (b === 'ice') {
      world.spawnShockwave(prop.x, prop.y, 164, '#2ea893', 0.36);
      world.spawnParticles(prop.x, prop.y, '#bae6fd', 22, 230, [2.2, 4.8]);
      spawnStatusZoneCapped(world, {
        kind: 'cryo',
        x: prop.x,
        y: prop.y,
        radius: 118,
        life: 3.6,
        maxLife: 3.6,
        ownerSlot: actor.slot,
      });
      for (const e of world.enemies) {
        if (!e.dying && Math.hypot(e.x - prop.x, e.y - prop.y) <= 164 + e.radius) {
          e.freezeTimer = Math.max(e.freezeTimer, 3.4);
          world.damageEnemy(e, 42, 0, 0, false);
        }
      }
      for (const v of world.playersInCircle(prop.x, prop.y, 64)) v.freezeTimer = Math.max(v.freezeTimer, 1.4);
      world.spawnFloatingText(prop.x, prop.y - 34, 'PRISMA CRIOGÉNICO', '#7dd3fc', 'callout', 1.05);
    } else if (b === 'toxic') {
      world.spawnShockwave(prop.x, prop.y, 154, '#b8cc2e', 0.36);
      world.spawnParticles(prop.x, prop.y, '#a3e635', 22, 210, [2.2, 4.6]);
      spawnStatusZoneCapped(world, {
        kind: 'poison',
        x: prop.x,
        y: prop.y,
        radius: 120,
        life: 4.2,
        maxLife: 4.2,
        ownerSlot: actor.slot,
      });
      for (const e of world.enemies) {
        if (!e.dying && Math.hypot(e.x - prop.x, e.y - prop.y) <= 154 + e.radius) {
          if (e.shield > 0) e.shield = Math.max(0, e.shield - 65);
          e.poisonTimer = Math.max(e.poisonTimer, 3.8);
          world.damageEnemy(e, 38, 0, 0, false);
        }
      }
      for (const v of world.playersInCircle(prop.x, prop.y, 64)) v.poisonTimer = Math.max(v.poisonTimer, 1.2);
      world.spawnFloatingText(prop.x, prop.y - 34, 'CORROSIÓN SÉPTICA', '#b8cc2e', 'callout', 1.05);
    } else {
      world.spawnShockwave(prop.x, prop.y, 210, '#be1847', 0.38);
      world.spawnParticles(prop.x, prop.y, '#e879f9', 22, 240, [2.2, 4.6]);
      for (const e of world.enemies) {
        if (e.dying) continue;
        const dx = prop.x - e.x;
        const dy = prop.y - e.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 210 + e.radius && dist > 8) {
          const pull = Math.min(dist * 0.55, e.isBoss ? 28 : 96);
          e.x += (dx / dist) * pull;
          e.y += (dy / dist) * pull;
          clampEntityToArena(e, world.room);
          if (!e.isBoss && e.attackState === 'windup') {
            e.attackState = 'recovery';
            e.attackTimer = 0.85;
          }
          world.damageEnemy(e, 48, 0, 0, false);
        }
      }
      for (const v of world.playersInCircle(prop.x, prop.y, 110)) {
        const dx = prop.x - v.x;
        const dy = prop.y - v.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14) {
          v.x += (dx / dist) * 26;
          v.y += (dy / dist) * 26;
          clampEntityToArena(v, world.room);
        }
      }
      world.spawnFloatingText(prop.x, prop.y - 34, 'TRACCIÓN DE VACÍO', '#e879f9', 'callout', 1.05);
    }
  });
  world.bus.emit('tacticalPropTriggered', {
    propId: prop.id,
    kind: prop.kind,
    action: 'discharged',
    x: prop.x,
    y: prop.y,
    biomeId: prop.biomeId,
  });
}

export function resolveConduitSwitch(world: World, prop: TacticalPropEntity): void {
  prop.state = 'cooldown';
  prop.cooldownTimer = prop.maxCooldownTimer;
  const endX = prop.x + Math.cos(prop.dirAngle) * 330;
  const endY = prop.y + Math.sin(prop.dirAngle) * 330;
  const beamColor =
    prop.biomeId === 'lava' ? '#f97316' : prop.biomeId === 'ice' ? '#38bdf8' : prop.biomeId === 'toxic' ? '#b8cc2e' : prop.biomeId === 'void' ? '#e879f9' : '#fbbf24';
  world.spawnBeamFlash(prop.x, prop.y, endX, endY, beamColor, 14, 0.28);
  world.spawnParticles((prop.x + endX) * 0.5, (prop.y + endY) * 0.5, beamColor, 18, 220, [2, 4.4]);

  const actor = world.getPlayerBySlot(prop.triggeredBySlot) ?? world.player;
  world.withPlayer(actor, () => {
    for (const e of world.enemies) {
      if (!e.dying && pointNearSegment(e.x, e.y, prop.x, prop.y, endX, endY, 22 + e.radius)) {
        world.damageEnemy(e, 68, Math.cos(prop.dirAngle) * 140, Math.sin(prop.dirAngle) * 140, false);
      }
    }
  });
  for (const v of world.players) {
    if (v.hp > 0 && pointNearSegment(v.x, v.y, prop.x, prop.y, endX, endY, 18 + v.radius * 0.6)) {
      world.withPlayer(v, () => world.damagePlayer(1, 'Descarga de Conducto'));
    }
  }
  for (const trap of world.biomeTraps) {
    if (Math.hypot(trap.x - prop.x, trap.y - prop.y) <= 260) {
      trap.cycleTimer = trap.active ? 0 : 2.3;
      trap.active = !trap.active;
    }
  }
  world.bus.emit('tacticalPropTriggered', {
    propId: prop.id,
    kind: prop.kind,
    action: 'discharged',
    x: prop.x,
    y: prop.y,
    biomeId: prop.biomeId,
  });
}
