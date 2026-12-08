import type { EnemyEntity, PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { RELIC_MAP, TAG_SYNERGY_MAP } from '../data/relics';
import {
  getRelicCount,
  hasTagSynergy,
  spawnChainArc,
  spawnStatusZoneCapped,
  tryConsumeRelicProc,
} from './RelicSystem';

import { getExpandedRelicStats, hasAnchorRule } from './relicExpandedHooks';
import { scalePassiveProcDamage } from './weapons/combatCommitmentAndParry';

/**
 * Dash hooks: Estela de Napalm, Paso Espectral, Velocista Fantasma synergy,
 * expanded Relics 2.0 dash shockwaves, and hyper_dash_assassin Anchor rule.
 */
export function onPlayerDashRelics(
  world: World,
  player: PlayerEntity,
  dirX: number,
  dirY: number,
): void {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const inferno = hasTagSynergy(player, 'sustained_inferno');
  const radiusMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.radiusMult : 1;
  const fireDmgMult = inferno ? TAG_SYNERGY_MAP.sustained_inferno.params.damageMult : 1;
  const expanded = getExpandedRelicStats(player);

  // 1. Estela de Napalm: drops 3 burning ember zones behind the player
  const napalmStacks = getRelicCount(player, 'napalm_trail');
  if (napalmStacks > 0 && tryConsumeRelicProc(world, player, 'napalm_trail', 0.08)) {
    const cfg = RELIC_MAP.napalm_trail.params;
    const emberDps = scalePassiveProcDamage(Math.round((cfg.emberDps + (napalmStacks - 1) * 10) * fireDmgMult), 6);
    for (let i = 0; i < cfg.emberCount; i++) {
      const dist = i * cfg.emberSpacing;
      spawnStatusZoneCapped(world, {
        kind: 'fire',
        x: player.x - nx * dist,
        y: player.y - ny * dist,
        radius: Math.round(cfg.emberRadius * radiusMult),
        life: cfg.emberDuration,
        maxLife: cfg.emberDuration,
        dps: emberDps,
        tickAccum: 0,
        ownerSlot: player.slot,
      });
    }
    world.spawnParticles(player.x, player.y, '#fb923c', 12, 185, [2.2, 4.6]);
  }

  // 2. Paso Espectral: poisons nearby enemies and restores 20% mana
  const spectralStacks = getRelicCount(player, 'spectral_step');
  if (spectralStacks > 0 && tryConsumeRelicProc(world, player, 'spectral_step', 0.08)) {
    const cfg = RELIC_MAP.spectral_step.params;
    const radius = cfg.radius + (spectralStacks - 1) * 16;
    const dmg = scalePassiveProcDamage(cfg.damage + (spectralStacks - 1) * 7, 5);
    const manaGain = Math.round(player.maxMana * cfg.manaRestorePct);
    world.restoreMana(manaGain, true);
    world.spawnShockwave(player.x, player.y, radius, '#a3e635', 0.24);
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= radius + e.radius) {
        e.poisonTimer = Math.max(e.poisonTimer, cfg.poisonSec);
        world.damageEnemy(e, dmg, 0, 0, false);
      }
    }
  }

  // 3. Synergy Velocista Fantasma (2× dash): emits a pushback micro-pulse
  if (hasTagSynergy(player, 'phantom_sprinter') && tryConsumeRelicProc(world, player, 'phantom_sprinter', 0.08)) {
    const cfg = TAG_SYNERGY_MAP.phantom_sprinter.params;
    world.spawnShockwave(player.x, player.y, cfg.pulseRadius, '#22d3ee', 0.24);
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= cfg.pulseRadius + e.radius) {
        const px = dist > 0.1 ? dx / dist : nx;
        const py = dist > 0.1 ? dy / dist : ny;
        world.damageEnemy(e, scalePassiveProcDamage(cfg.pulseDamage, 5), px * cfg.pulseKnockback, py * cfg.pulseKnockback, false);
      }
    }
  }

  // 4. Expanded Relics 2.0 dash shockwave
  if (expanded.onDashShockDmg > 0 && tryConsumeRelicProc(world, player, 'expanded_dash_shock', 0.12)) {
    const r = 112;
    world.spawnShockwave(player.x, player.y, r, '#e11d48', 0.26);
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) continue;
      if (Math.hypot(e.x - player.x, e.y - player.y) <= r + e.radius) {
        world.damageEnemy(e, scalePassiveProcDamage(expanded.onDashShockDmg, 6), nx * 160, ny * 160, false);
      }
    }
  }

  // 5. Anchor Rule hyper_dash_assassin: dash resets weapon cooldown + 1.6s crit surge
  if (hasAnchorRule(player, 'hyper_dash_assassin')) {
    player.flickCooldownTimer = 0;
    player.shotgunCooldownTimer = 0;
    player.sniperCooldownTimer = 0;
    player.plasmaCooldownTimer = 0;
    player.rocketCooldownTimer = 0;
    player.stingerCooldownTimer = 0;
    player.relicTempCritTimer = Math.max(player.relicTempCritTimer, 1.6);
  }
}

/**
 * Melee parry hook: Parry Sobrecargado triggers shockwave + slashes Pulso [C] cooldown.
 */
export function onMeleeDeflectRelics(
  world: World,
  player: PlayerEntity,
  deflectedCount: number,
): void {
  if (deflectedCount <= 0) return;
  const stacks = getRelicCount(player, 'overcharged_parry');
  if (stacks <= 0) return;

  const cfg = RELIC_MAP.overcharged_parry.params;
  const cdCut = cfg.abilityCdReductionSec + (stacks - 1) * 1.5;
  player.abilityCooldownTimer = Math.max(0, player.abilityCooldownTimer - cdCut);

  if (!tryConsumeRelicProc(world, player, 'overcharged_parry', 0.1)) return;
  const radius = cfg.shockRadius + (stacks - 1) * 22;
  const dmg = cfg.shockDamage + (stacks - 1) * 12;
  world.spawnShockwave(player.x, player.y, radius, '#a855f7', 0.34);
  world.spawnFloatingText(player.x, player.y - 46, '¡PARRY SOBRECARGADO!', '#c084fc', 1.08);

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + e.radius) {
      const nx = dist > 0.1 ? dx / dist : 1;
      const ny = dist > 0.1 ? dy / dist : 0;
      world.damageEnemy(e, dmg, nx * 280, ny * 280, false);
    }
  }
}

/**
 * Gold pickup hook: Chispa de Midas fires a homing electric spark at the nearest living enemy.
 */
export function onGoldPickupRelics(
  world: World,
  player: PlayerEntity,
  originX: number,
  originY: number,
): void {
  const stacks = getRelicCount(player, 'midas_spark');
  if (stacks <= 0) return;
  if (!tryConsumeRelicProc(world, player, 'midas_spark', 0.08)) return;

  const cfg = RELIC_MAP.midas_spark.params;
  let nearest: EnemyEntity | null = null;
  let bestDist = cfg.sparkRange;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const d = Math.hypot(e.x - originX, e.y - originY);
    if (d < bestDist) {
      bestDist = d;
      nearest = e;
    }
  }
  if (!nearest) return;

  const dmg = scalePassiveProcDamage(cfg.sparkDamage + (stacks - 1) * 10, 6);
  spawnChainArc(world, originX, originY, nearest.x, nearest.y, '#facc15', 3.2, 0.22);
  world.spawnParticles(nearest.x, nearest.y, '#fde047', 8, 190, [2, 4]);
  world.withPlayer(player, () => {
    world.damageEnemy(nearest, dmg, 0, 0, false);
  });
}

/**
 * Room clear hook: arms Eco de Sala frenzy for the next combat room.
 */
export function onRoomClearedRelics(world: World): void {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (getRelicCount(p, 'room_echo') > 0) {
      p.relicEchoPending = true;
    }
  }
}

/**
 * Called upon entering a new combat room: activates Eco de Sala 4 s rapid-fire frenzy.
 */
export function activatePendingRoomEcho(world: World): void {
  const cfg = RELIC_MAP.room_echo.params;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    const stacks = getRelicCount(p, 'room_echo');
    if (stacks > 0 && p.relicEchoPending) {
      p.relicEchoPending = false;
      p.relicFrenzyTimer = cfg.frenzySec + (stacks - 1) * 1.2;
      if (p.slot === world.localSlot) {
        world.spawnFloatingText(p.x, p.y - 42, '¡ECO DE SALA · FRENESÍ 4s!', '#60a5fa', 1.12);
      }
    }
  }
}
