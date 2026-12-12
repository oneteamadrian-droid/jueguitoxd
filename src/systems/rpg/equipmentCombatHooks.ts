/**
 * Persistent 8-Slot Equipment Combat Hooks & Deterministic Loot Drops (Phase 4.6A):
 * - Executes data-driven triggers across onFire, onHit, onKill, onDamageTaken, onDash, onRoomEnter, onRoomClear
 * - Bridges tags/statuses/relics/[Q] emergently with strict anti-loop & per-tick caps
 * - Drops deterministic gear via world.rngs.loot from bosses & elites and persists to v4 profile
 * Pure headless TypeScript (SeededRng deterministic, zero DOM).
 */
import { isPlayerRegenShieldPaused, PROC_AND_CADENCE_CAPS, SUSTAIN_CAPS } from '../../core/combat/combatCaps';
import { invalidatePlayerStatCache } from '../../core/combat/playerStatCache';
import {
  canConsumeUnifiedProc,
  commitUnifiedProc,
  resetProcTickBudget,
  runGuardedProc,
  tickProcCooldowns,
} from '../../core/combat/procExecutionContext';
import { EQUIPMENT_BALANCE } from '../../data/balance';
import { EQUIPMENT_RARITY_META, EQUIPMENT_TEMPLATE_MAP } from '../../data/equipment';
import type { RpgProfileV4 } from '../../data/rpgCore';
import type { EnemyEntity, PlayerEntity } from '../../core/types';
import type { World } from '../../core/World';
import { computeBuildCombatSnapshot } from '../../core/rpg/rpgBuilds';
import {
  addGearToInventory,
  computeEquipmentModifiers,
  formatEquipmentInstanceTitle,
  rollGearDrop,
  type CompiledEquipmentTrigger,
  type GearDropSource,
} from '../../core/rpg/rpgEquipment';
import { updateCachedRpgProfile } from '../../core/rpg/rpgPersistence';
import {
  awardBlacksmithCombatDrops,
  ensureRuneDoctrineEventBusBound,
  onRuneAndDoctrineEvent,
  onRuneAndDoctrineShieldAbsorbed,
  tickRuneAndDoctrineTimers,
} from './runeAndDoctrineHooks';

function getMods(world: World, player: PlayerEntity) {
  if (!player.equipmentMods) {
    player.equipmentMods = computeEquipmentModifiers(world.rpgProfile);
  }
  return player.equipmentMods;
}

function canTrigger(world: World, player: PlayerEntity, trig: CompiledEquipmentTrigger): boolean {
  const key = `gear:${trig.sourceUid}:${trig.effectKind}`;
  if (!canConsumeUnifiedProc(world.runtime.procContext, player.slot, key)) return false;
  if (trig.chance < 1 && !world.rngs.combat.chance(trig.chance)) return false;
  commitUnifiedProc(
    world.runtime.procContext,
    player.slot,
    key,
    Math.max(EQUIPMENT_BALANCE.minTriggerCooldownSec, trig.cooldownSec),
  );
  return true;
}

function spawnGearZone(
  world: World,
  player: PlayerEntity,
  kind: 'fire' | 'poison' | 'cryo',
  x: number,
  y: number,
  radius: number,
  life: number,
  dps: number,
): void {
  if (world.statusZones.length >= 16) world.statusZones.shift();
  world.statusZones.push({
    id: world.allocId(),
    kind,
    x,
    y,
    radius,
    life,
    maxLife: life,
    dps,
    tickAccum: 0,
    ownerSlot: player.slot,
  });
}

function findNearestEnemy(world: World, x: number, y: number, maxRange: number, excludeId?: number): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestDist = maxRange;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying || e.id === excludeId) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

function runTriggerEffect(
  world: World,
  player: PlayerEntity,
  trig: CompiledEquipmentTrigger,
  ctx: { enemy?: EnemyEntity; dirX?: number; dirY?: number },
): void {
  if (!canTrigger(world, player, trig)) return;
  runGuardedProc(world.runtime.procContext, () => {
    const eleBoost = 1 + (player.buildSnapshot?.elementalPotencyPct ?? player.rpgBonuses?.elementalPotencyPct ?? 0);
    const ox = ctx.enemy?.x ?? player.x;
    const oy = ctx.enemy?.y ?? player.y;

    switch (trig.effectKind) {
      case 'ricochet_shard': {
        const baseAng = ctx.dirX !== undefined && ctx.dirY !== undefined
          ? Math.atan2(ctx.dirY, ctx.dirX)
          : player.aimAngle;
        const count = trig.sourceSlot === 'boots' ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const ang = baseAng + (count === 2 ? (i === 0 ? -0.22 : 0.22) : 0);
          const p = world.spawnProjectile({
            owner: 'player',
            kind: 'bolt',
            x: player.x + Math.cos(ang) * 14,
            y: player.y + Math.sin(ang) * 14,
            vx: Math.cos(ang) * 760,
            vy: Math.sin(ang) * 760,
            radius: 4.5,
            damage: Math.max(8, Math.round(trig.value)),
            manaRefund: 0,
            maxLife: 0.72,
            pierceLeft: 0,
            bouncesLeft: 2,
            isSplitChild: true,
            relicGen: 1,
            color: '#fde047',
          });
          if (ctx.enemy) p.hitIds.push(ctx.enemy.id);
        }
        break;
      }
      case 'ember_cone': {
        for (let i = 0; i < 2; i++) {
          const ang = player.aimAngle + (i === 0 ? -0.14 : 0.14);
          world.spawnProjectile({
            owner: 'player',
            kind: 'flame',
            x: player.x + Math.cos(ang) * 16,
            y: player.y + Math.sin(ang) * 16,
            vx: Math.cos(ang) * 560,
            vy: Math.sin(ang) * 560,
            radius: 6.5,
            damage: Math.max(8, Math.round(trig.value * eleBoost)),
            manaRefund: 0,
            maxLife: 0.48,
            pierceLeft: 1,
            isSplitChild: true,
            relicGen: 1,
            color: '#f97316',
          });
        }
        if (ctx.enemy && !ctx.enemy.dying) ctx.enemy.burnTimer = Math.max(ctx.enemy.burnTimer ?? 0, 2.8);
        break;
      }
      case 'volt_chain': {
        const first = ctx.enemy && !ctx.enemy.dying ? ctx.enemy : findNearestEnemy(world, player.x, player.y, trig.radius ?? 210);
        if (!first) break;
        const dmg = Math.max(10, Math.round(trig.value * eleBoost));
        const second = findNearestEnemy(world, first.x, first.y, trig.radius ?? 210, first.id);
        const startX = ctx.enemy ? first.x : player.x, startY = ctx.enemy ? first.y : player.y;
        const target = ctx.enemy ? second : first;
        const strike = target ?? (!ctx.enemy ? first : null);
        if (strike) {
          if (world.chainArcs.length >= PROC_AND_CADENCE_CAPS.maxChainArcs) world.chainArcs.shift();
          world.chainArcs.push({ x1: target ? startX : player.x, y1: target ? startY : player.y, x2: strike.x, y2: strike.y, life: 0.2, maxLife: 0.2, color: '#22d3ee', width: 3.0 });
          world.damageEnemy(strike, dmg, 0, 0, false);
        }
        break;
      }
      case 'frost_nova': {
        const rad = trig.radius ?? 105, dur = trig.durationSec ?? 2.2;
        world.spawnShockwave(ox, oy, rad, '#38bdf8', 0.28);
        for (const e of world.enemies) {
          if (!e.dying && Math.hypot(e.x - ox, e.y - oy) <= rad + e.radius) {
            e.freezeTimer = Math.max(e.freezeTimer, dur);
            world.damageEnemy(e, Math.max(6, Math.round(trig.value * eleBoost)), 0, 0, false);
          }
        }
        break;
      }
      case 'venom_cloud': {
        spawnGearZone(world, player, 'poison', ox, oy, trig.radius ?? 95, trig.durationSec ?? 3.2, Math.round(10 * eleBoost));
        world.spawnParticles(ox, oy, '#84cc16', 10, 170, [2, 4]);
        break;
      }
      case 'burn_detonate': {
        if (trig.event === 'onHit' && ctx.enemy && (ctx.enemy.burnTimer ?? 0) <= 0) break;
        world.detonateExplosion(ox, oy, trig.radius ?? 96, Math.max(14, Math.round(trig.value * eleBoost)), 0, 'explosive', false);
        break;
      }
      case 'counter_shockwave': {
        const rad = trig.radius ?? 130;
        const dmg = Math.max(12, Math.round(trig.value * (1 + getMods(world, player).mitigationPct)));
        world.spawnShockwave(player.x, player.y, rad, '#2ea893', 0.28);
        for (const e of world.enemies) {
          if (e.dying) continue;
          const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
          if (d <= rad + e.radius) world.damageEnemy(e, dmg, (d > 0.1 ? dx / d : 1) * 240, (d > 0.1 ? dy / d : 0) * 240, false);
        }
        break;
      }
      case 'aegis_ward': {
        player.equipmentShieldCharges = EQUIPMENT_BALANCE.maxGearShieldCharges;
        player.equipmentShieldRegenTimer = 0;
        world.spawnFloatingText(player.x, player.y - 28, 'ESCUDO DE EQUIPO', '#2ea893', 0.95);
        break;
      }
      case 'stealth_ambush': {
        player.equipmentStealthTimer = Math.max(player.equipmentStealthTimer ?? 0, trig.durationSec ?? 1.8);
        if (trig.event === 'onRoomEnter') {
          const foe = findNearestEnemy(world, player.x, player.y, 900);
          if (foe) foe.markTimer = Math.max(foe.markTimer ?? 0, 4.0);
        }
        invalidatePlayerStatCache(player, 'build');
        player.buildSnapshot = computeBuildCombatSnapshot(player, world.rpgProfile);
        break;
      }
      case 'dash_cooldown_trim': {
        world.restoreMana(8, false);
        player.dashCooldownTimer = Math.max(0.25, player.dashCooldownTimer - trig.value * 0.4);
        break;
      }
      case 'mana_surge': {
        world.restoreMana(trig.value, false);
        player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - 0.65);
        break;
      }
      case 'mark_prey': {
        const foe = findNearestEnemy(world, player.x, player.y, 950);
        if (foe) foe.markTimer = Math.max(foe.markTimer ?? 0, trig.durationSec ?? 4.5);
        break;
      }
      case 'parry_tempo': {
        player.classSkillCooldownTimer = Math.max(0, (player.classSkillCooldownTimer ?? 0) - trig.value);
        player.hyperReflexTimer = Math.max(player.hyperReflexTimer, 1.4);
        break;
      }
    }
  });
}

function fireEventTriggers(
  world: World,
  player: PlayerEntity,
  event: CompiledEquipmentTrigger['event'],
  ctx: { enemy?: EnemyEntity; dirX?: number; dirY?: number } = {},
): void {
  const mods = getMods(world, player);
  for (let i = 0; i < mods.activeTriggers.length; i++) {
    const trig = mods.activeTriggers[i];
    if (trig.event === event) runTriggerEffect(world, player, trig, ctx);
  }
}

export function applyEquipmentStartingLoadout(player: PlayerEntity, profile: RpgProfileV4): void {
  const mods = computeEquipmentModifiers(profile);
  player.equipmentMods = mods;
  player.equipmentShieldCharges = 0;
  player.equipmentShieldRegenTimer = 0;
  player.equipmentStealthTimer = 0;
  player.equipmentHitCounter = 0;
  player.equipmentShotCounter = 0;
  if (mods.hasCustomBaseWeapon && mods.equippedBaseWeaponId) {
    player.unlockedWeapons = [mods.equippedBaseWeaponId];
    player.activeWeapon = mods.equippedBaseWeaponId;
  }
  invalidatePlayerStatCache(player, 'build');
}

export function tickPlayerEquipmentTimers(world: World, player: PlayerEntity, dt: number): void {
  if (world.players[0] === player) {
    resetProcTickBudget(world.runtime.procContext);
  }
  if ((player.equipmentStealthTimer ?? 0) > 0) {
    player.equipmentStealthTimer = Math.max(0, (player.equipmentStealthTimer ?? 0) - dt);
    if (player.equipmentStealthTimer <= 0) {
      invalidatePlayerStatCache(player, 'build');
      player.buildSnapshot = computeBuildCombatSnapshot(player, world.rpgProfile);
    }
  }
  tickProcCooldowns(world.runtime.procContext, player.slot, dt, 'gear:');
  const mit = Math.max(0, player.equipmentMods?.mitigationPct ?? 0);
  if (mit > 0) {
    if (player.poisonTimer > 0) player.poisonTimer = Math.max(0, player.poisonTimer - dt * mit * 0.8);
    if (player.freezeTimer > 0) player.freezeTimer = Math.max(0, player.freezeTimer - dt * mit);
  }
  if ((player.equipmentShieldRegenTimer ?? 0) > 0 && !isPlayerRegenShieldPaused(player)) {
    player.equipmentShieldRegenTimer = Math.max(0, (player.equipmentShieldRegenTimer ?? 0) - dt * (1 + mit));
    if (player.equipmentShieldRegenTimer <= 0 && player.equipmentMods?.activeTriggers.some((t) => t.effectKind === 'aegis_ward')) {
      player.equipmentShieldCharges = EQUIPMENT_BALANCE.maxGearShieldCharges;
    }
  }
  tickRuneAndDoctrineTimers(world, player, dt);
}

export function onEquipmentShotFired(world: World, player: PlayerEntity): void {
  player.equipmentShotCounter = (player.equipmentShotCounter ?? 0) + 1;
  fireEventTriggers(world, player, 'onFire');
  onRuneAndDoctrineEvent(world, player, 'onFire');
}

export function onEquipmentEnemyHit(
  world: World,
  player: PlayerEntity,
  enemy: EnemyEntity,
  finalDamage: number,
  isCrit: boolean,
): void {
  player.equipmentHitCounter = (player.equipmentHitCounter ?? 0) + 1;
  if ((player.equipmentStealthTimer ?? 0) > 0 && isCrit) {
    player.equipmentStealthTimer = 0;
    invalidatePlayerStatCache(player, 'build');
    player.buildSnapshot = computeBuildCombatSnapshot(player, world.rpgProfile);
  }
  fireEventTriggers(world, player, 'onHit', { enemy });
  onRuneAndDoctrineEvent(world, player, 'onHit', { enemy, isCrit, finalDamage });
}

export function persistRunEquipmentProfile(world: World): void {
  if (world.netRole === 'client') return;
  world.rpgProfile = updateCachedRpgProfile(world.rpgProfile);
}

function tryAwardGearDrop(world: World, source: GearDropSource, x: number, y: number): void {
  const luckShift = world.player.rpgBonuses?.lootRarityShift ?? 0;
  const dropped = rollGearDrop(world.rngs.loot, source, world.room.floorNumber, luckShift);
  const res = addGearToInventory(world.rpgProfile, dropped);
  if (!res.added) return;
  world.rpgProfile = res.profile;
  persistRunEquipmentProfile(world);
  const meta = EQUIPMENT_RARITY_META[dropped.rarity];
  const tpl = EQUIPMENT_TEMPLATE_MAP[dropped.templateId];
  const title = formatEquipmentInstanceTitle(dropped);
  world.spawnParticles(x, y, meta.color, 14, 210, [2.2, 4.4]);
  world.spawnFloatingText(x, y - 34, `⛨ ${title.toUpperCase()}`, meta.color, 1.05);
  world.relicBanner = {
    title: `${tpl?.glyph ?? '⛨'} EQUIPO: ${title.toUpperCase()}`,
    subtitle: `${meta.label} · Guardado en Inventario (${world.rpgProfile.gearInventory.length}/${EQUIPMENT_BALANCE.maxInventorySize})`,
    accentColor: meta.color,
    kind: 'relic',
    life: 2.2,
    maxLife: 2.2,
  };
}

export function onEquipmentEnemyKilled(world: World, player: PlayerEntity, enemy: EnemyEntity): void {
  fireEventTriggers(world, player, 'onKill', { enemy });
  onRuneAndDoctrineEvent(world, player, 'onKill', { enemy });
  if (enemy.isBoss) {
    tryAwardGearDrop(world, 'boss', enemy.x, enemy.y);
    awardBlacksmithCombatDrops(world, 'boss', enemy.x, enemy.y);
  } else if (enemy.isElite) {
    if (world.rngs.loot.chance(0.35)) {
      tryAwardGearDrop(world, 'elite', enemy.x, enemy.y);
    }
    awardBlacksmithCombatDrops(world, 'elite', enemy.x, enemy.y);
  }
}

export function onEquipmentPlayerDamageAbsorb(world: World, player: PlayerEntity): boolean {
  if ((player.equipmentShieldCharges ?? 0) <= 0) return false;
  player.equipmentShieldCharges = 0;
  player.equipmentShieldRegenTimer = +(14.0 * SUSTAIN_CAPS.regenShieldCooldownMult).toFixed(1);
  player.invulnTimer = Math.max(player.invulnTimer, 0.45);
  world.spawnShockwave(player.x, player.y, 82, '#2ea893', 0.25);
  world.spawnFloatingText(player.x, player.y - 28, 'RESGUARDO DE CORAZA', '#2ea893', 1.0);
  onRuneAndDoctrineShieldAbsorbed(world, player);
  return true;
}

export function onEquipmentDamageTaken(world: World, player: PlayerEntity, _amount: number): void {
  fireEventTriggers(world, player, 'onDamageTaken');
  onRuneAndDoctrineEvent(world, player, 'onDamageTaken');
}

export function onEquipmentPlayerDash(world: World, player: PlayerEntity, dirX: number, dirY: number): void {
  fireEventTriggers(world, player, 'onDash', { dirX, dirY });
  onRuneAndDoctrineEvent(world, player, 'onDash', { dirX, dirY });
}

export function onEquipmentRoomEnter(world: World): void {
  ensureRuneDoctrineEventBusBound(world);
  for (const p of world.players) {
    if (p.hp <= 0) continue;
    world.withPlayer(p, () => {
      fireEventTriggers(world, p, 'onRoomEnter');
      onRuneAndDoctrineEvent(world, p, 'onRoomEnter');
    });
  }
}

export function onEquipmentRoomClear(world: World): void {
  for (const p of world.players) {
    if (p.hp <= 0) continue;
    world.withPlayer(p, () => {
      fireEventTriggers(world, p, 'onRoomClear');
      onRuneAndDoctrineEvent(world, p, 'onRoomClear');
    });
  }
  if (world.room.mutator === 'elite_hunt' && world.rngs.loot.chance(0.65)) {
    tryAwardGearDrop(world, 'elite', world.room.width * 0.5, world.room.height * 0.5);
  }
}
