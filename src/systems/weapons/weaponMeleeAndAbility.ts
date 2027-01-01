import { avoidDangerHue, FRIENDLY_WARM_HEX, HEAL_HEX, PLAYER_SLASH_HEX } from '../../data/visualPalette';
import { tryConsumeRoomCombatHeal } from '../../core/combat/combatCaps';
import type { World } from '../../core/World';
import { tryOpenSecretWallAt } from '../../core/world/balanceScaling';
import { applyMeleeToTacticalProps, applyPulseToTacticalProps } from '../../core/world/tacticalRoomProps';
import { damageArenaBossConstruct } from '../enemyAI/arenaBossAI';
import { damageRegionSecretWallInBlast } from '../worldRegionCollision';
import { FEEL } from '../../data/feel';
import { ABILITY_MOD_MAP } from '../../data/rpgMasteries';
import { cutCorpsesInMeleeArc } from '../corpseRising';
import { tryHitStoryRoomTargetWithArc } from '../storyRoomSystem';
import { breakOverchargeShieldOnCounter } from '../enemyAI/eliteActiveAffixes';
import { loadRounds } from '../ammo';
import { getRelicCount, spawnChainArc, spawnStatusZoneCapped } from '../RelicSystem';
import { getExpandedRelicStats } from '../relicExpandedHooks';
import { onClassSkillMeleeOrParry, onClassSkillPulseSynergy } from '../skills/skillCombatHooks';
import { grantAggressiveVitalityTrickle, MP_ECONOMY_CONFIG, openStrictParryWindow } from './combatCommitmentAndParry';
import { normalizeAngleDiff } from './weaponBallistics';
import { hasBayonet, MOUNT_RULES } from './weaponMounts';
import { profileOf } from '../../core/rpg/squadLoadout';

/**
 * Active Character Ability [C]: PULSO DE RUPTURA (0 Maná, 10s CD)
 * Supports 6 functional RPG Ability Modifiers (`selectedAbilityMod`) plus Relic Set 3pc rings.
 */
export function executeActiveAbility(world: World): boolean {
  const player = world.player;
  if (player.hp <= 0 || player.abilityCooldownTimer > 0) return false;

  const modId = profileOf(world, player).selectedAbilityMod ?? 'pulse_standard';
  const mod = ABILITY_MOD_MAP[modId] ?? ABILITY_MOD_MAP.pulse_standard;
  const cdMult = player.buildSnapshot?.abilityCooldownMult ?? 1;
  const radius = Math.round(215 * mod.radiusMult);
  const dmgMult = modId === 'pulse_wide_nova' ? 1.45 : modId === 'pulse_frost_shatter' ? 0.8 : 1.0;
  const pulseDamage = Math.round(34 * dmgMult * (1 + (player.rpgBonuses?.elementalPotencyPct ?? 0)));
  const pulseKnock = FEEL.knockback.ability * (modId === 'pulse_wide_nova' ? 1.35 : 1.0);

  player.abilityCooldownTimer = +(player.stats.abilityCooldown * cdMult * mod.cooldownMult).toFixed(2);
  player.hyperReflexTimer = mod.hyperReflexSec;
  player.invulnTimer = Math.max(player.invulnTimer, 0.35);
  if (modId === 'pulse_crit_overclock') {
    player.dashCooldownTimer = 0;
  }
  player.squashX = 1.24;
  player.squashY = 0.8;
  player.scaleX = player.squashX;
  player.scaleY = player.squashY;

  world.spawnShockwave(player.x, player.y, radius, avoidDangerHue(mod.accentColor), 0.38);
  world.spawnShockwave(player.x, player.y, radius * 0.68, FRIENDLY_WARM_HEX, 0.28);
  world.spawnParticles(player.x, player.y, avoidDangerHue(mod.accentColor), 28, 340, [2.4, 5.2]);
  tryOpenSecretWallAt(world, player.x, player.y, radius, 'ability_pulse');
  damageRegionSecretWallInBlast(world, player.x, player.y, radius, 'heavy');

  const showCallouts = world.players.length <= 1 || player.slot === world.localSlot;
  if (showCallouts) {
    world.spawnFloatingText(player.x, player.y - 40, `¡${mod.name.toUpperCase()}!`, mod.accentColor, 'callout', 1.18);
  }

  let converted = 0;
  let goldEarned = 0;
  world.projectiles.forEachActive((proj) => {
    if (proj.owner !== 'enemy') return;
    if (Math.hypot(proj.x - player.x, proj.y - player.y) <= radius + proj.radius) {
      converted += 1;
      if (goldEarned < 8) {
        goldEarned += 1;
        world.gold += 1;
      }
      world.restoreMana(6, false);
      world.spawnParticles(proj.x, proj.y, '#fbbf24', 5, 160, [2, 3.6]);
      world.projectiles.release(proj);
    }
  });

  let enemiesHit = 0;
  let chainLeft = modId === 'pulse_chain_surge' ? 4 : 0;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= radius + e.radius) {
      enemiesHit += 1;
      const nx = dist > 0.1 ? dx / dist : 0;
      const ny = dist > 0.1 ? dy / dist : -1;
      if (e.shield > 0) e.shield = Math.max(0, e.shield - 45);
      breakOverchargeShieldOnCounter(world, e);
      if (modId === 'pulse_frost_shatter') e.freezeTimer = Math.max(e.freezeTimer, 3.0);
      world.damageEnemy(e, pulseDamage, nx * pulseKnock, ny * pulseKnock, true);
      if (chainLeft > 0) {
        chainLeft -= 1;
        spawnChainArc(world, player.x, player.y, e.x, e.y, mod.accentColor, 3.6, 0.24);
      }
    }
  }

  if (modId === 'pulse_frost_shatter') {
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI * 2) / 6;
      world.spawnProjectile({
        owner: 'player',
        kind: 'bolt',
        x: player.x + Math.cos(a) * 18,
        y: player.y + Math.sin(a) * 18,
        vx: Math.cos(a) * 640,
        vy: Math.sin(a) * 640,
        radius: 4.5,
        damage: Math.max(12, Math.round(pulseDamage * 0.65)),
        manaRefund: 0,
        maxLife: 0.52,
        pierceLeft: 0,
        bouncesLeft: 0,
        relicGen: 1,
        relicTint: '#38bdf8',
        color: '#38bdf8',
      });
    }
  }

  // Vampiric Siphon mod: heals +1 HP (subject to shared room combat heal budget)
  if (modId === 'pulse_vampiric_siphon' && (enemiesHit >= 3 || converted >= 4) && player.hp < player.maxHp) {
    tryConsumeRoomCombatHeal(
      world,
      player,
      1,
      showCallouts ? '+1 HP (SIFÓN)' : undefined,
      HEAL_HEX,
    );
  }

  // Relic Set `set_forge_juggernaut` 3pc: Pulso leaves an incendiary ring
  if (player.buildSnapshot?.itemBonuses.specialRules.has('pulse_fire_ring')) {
    spawnStatusZoneCapped(world, {
      kind: 'fire',
      x: player.x,
      y: player.y,
      radius: Math.round(radius * 0.6),
      life: 3.2,
      maxLife: 3.2,
      dps: 22,
      tickAccum: 0,
      ownerSlot: player.slot,
    });
  }

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (!h.detonated && Math.hypot(h.x - player.x, h.y - player.y) <= radius) {
      world.damageHazard(h, 40);
    }
  }
  applyPulseToTacticalProps(world, player.x, player.y, radius, player.slot);

  if (converted > 0 && showCallouts) {
    world.spawnFloatingText(player.x, player.y - 60, `+${goldEarned} ORO · +${converted * 6} MANÁ`, '#fbbf24', 'reward', 0.96);
  }

  onClassSkillPulseSynergy(world, player);
  world.bus.emit('abilityUsed', { x: player.x, y: player.y, converted });
  return true;
}

/**
 * Executes the safe mid-low range Melee Sword Slash (0 Mana cost).
 * Integrates Strength melee scaling and `blade_melee` weapon family mastery perks.
 */
export function executeMeleeSlash(world: World): boolean {
  const player = world.player;
  if (player.hp <= 0 || player.meleeCooldownTimer > 0) return false;

  const bladeRank = profileOf(world, player).masteries.blade_melee?.rank ?? 0;
  const bayonet = hasBayonet(player) ? MOUNT_RULES.bayonet : null;
  const range = Math.round(player.stats.meleeRange * (bladeRank >= 1 ? 1.1 : 1) * (bayonet?.meleeRangeMult ?? 1));
  const arcHalf = (135 * Math.PI) / 360;
  const dirX = Math.cos(player.aimAngle);
  const dirY = Math.sin(player.aimAngle);
  const meleeMult = player.buildSnapshot?.meleeDamageMult ?? 1 + (player.rpgBonuses?.meleeDamagePct ?? 0);
  const meleeDmg = Math.round(player.stats.meleeDamage * (1 + getExpandedRelicStats(player).meleeDamagePct) * meleeMult * (bayonet?.meleeDamageMult ?? 1));
  const knockMult = 1 + (player.rpgBonuses?.knockbackPct ?? 0);

  player.meleeCooldownTimer = player.stats.meleeCooldown;
  player.squashX = FEEL.squash.playerMelee.x;
  player.squashY = FEEL.squash.playerMelee.y;
  player.scaleX = player.squashX;
  player.scaleY = player.squashY;
  player.recoilKick = FEEL.squash.playerMelee.recoil;
  world.spawnSlashEffect(player.x, player.y, player.aimAngle, range, arcHalf * 2, '#f8fafc');
  world.addFloorDecal(
    player.x + dirX * (range * 0.45),
    player.y + dirY * (range * 0.45),
    'slash',
    '#94a3b8',
    20,
    0.22,
  );
  world.spawnDirectionalParticles(
    player.x + dirX * (range * 0.5),
    player.y + dirY * (range * 0.5),
    dirX,
    dirY,
    '#fde68a',
    7,
    210,
  );

  // Synergy: Phantom Slash fires a piercing crescent wave!
  if (player.synergies.phantomSlash) {
    world.spawnProjectile({
      owner: 'player',
      kind: 'slash_wave',
      x: player.x + dirX * 26,
      y: player.y + dirY * 26,
      vx: dirX * 760,
      vy: dirY * 760,
      radius: 15,
      damage: Math.round(meleeDmg * 0.72),
      manaRefund: 8,
      maxLife: 0.48,
      pierceLeft: 3,
      bouncesLeft: player.synergies.ricochet,
      color: PLAYER_SLASH_HEX,
    });
  }

  let hits = 0;
  let finishers = 0;

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dying) continue;
    const dx = e.x - player.x;
    const dy = e.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= range + e.radius) {
      const ang = Math.atan2(dy, dx);
      if (dist <= player.radius + e.radius + 12 || Math.abs(normalizeAngleDiff(ang, player.aimAngle)) <= arcHalf + 0.14) {
        hits += 1;
        const nx = dist > 0.1 ? dx / dist : dirX;
        const ny = dist > 0.1 ? dy / dist : dirY;
        breakOverchargeShieldOnCounter(world, e);
        const dmgRes = world.damageEnemy(e, meleeDmg, nx * FEEL.knockback.melee * knockMult, ny * FEEL.knockback.melee * knockMult, true, { x: player.x, y: player.y, dirX: nx, dirY: ny, kind: 'melee' });
        if (dmgRes.killed) finishers += 1;
        if (player.synergies.cryoRounds || getRelicCount(player, 'brittle_frost') > 0) {
          e.freezeTimer = Math.max(e.freezeTimer, 2.2);
        }
        if (player.synergies.venomRounds) e.poisonTimer = Math.max(e.poisonTimer, 3.0);
      }
    }
  }
  cutCorpsesInMeleeArc(world, player, range, arcHalf + 0.14, 12);
  tryHitStoryRoomTargetWithArc(world, player.x, player.y, player.aimAngle, range, arcHalf + 0.14);

  for (let i = 0; i < world.hazards.length; i++) {
    const h = world.hazards[i];
    if (h.detonated) continue;
    const dx = h.x - player.x;
    const dy = h.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= range + h.radius) {
      const ang = Math.atan2(dy, dx);
      if (Math.abs(normalizeAngleDiff(ang, player.aimAngle)) <= arcHalf + 0.14) {
        world.damageHazard(h, meleeDmg);
      }
    }
  }
  applyMeleeToTacticalProps(world, player.x, player.y, player.aimAngle, range, arcHalf, meleeDmg, player.slot);
  damageArenaBossConstruct(world, player.x + Math.cos(player.aimAngle) * (range * 0.6), player.y + Math.sin(player.aimAngle) * (range * 0.6), range * 0.6, meleeDmg);

  const parryRes = openStrictParryWindow(world, player, range, arcHalf, meleeDmg, bladeRank);
  const deflected = parryRes.deflectedNow;

  if (hits > 0) {
    world.restoreMana(hits * MP_ECONOMY_CONFIG.meleeHitManaGain, true);
    onClassSkillMeleeOrParry(world, player, hits, 0);
    if (finishers > 0) {
      grantAggressiveVitalityTrickle(world, player, 'finisher');
      if (bayonet) loadRounds(world, player, finishers * bayonet.roundsPerKill);
    }
  }

  world.bus.emit('meleeSwung', {
    x: player.x,
    y: player.y,
    angle: player.aimAngle,
    hits,
    deflected,
  });
  return true;
}
