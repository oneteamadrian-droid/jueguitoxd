import { NARRATIVE_EVENT_MAP, type NarrativeChoiceDef } from '../../data/narrativeEvents';
import { RELIC_CATALOG, RELIC_MAP, isRelicId } from '../../data/relics';
import { RPG_ATTRIBUTE_META, RPG_FACTION_META, RPG_XP_REWARDS, type RpgFactionId } from '../../data/rpgCore';
import { SeededRng } from '../../engine/SeededRng';
import { invalidatePlayerStatCache } from '../combat/playerStatCache';
import { createEnemy } from '../../entities/Enemy';
import { grantRelic, shareRelicsOf } from '../../systems/RelicSystem';
import { countCommonRelicStacks, transmuteThreeCommonsIntoRare } from '../../systems/relicExpandedHooks';
import { recordCodexDiscovery } from '../codex';
import { adjustFactionReputation, syncRpgBonusesToPlayer } from '../rpg/rpgCharacter';
import { awardWorldRpgXp } from '../rpg/rpgEncounterDirector';
import { evolveWeaponItem } from '../rpg/rpgItemization';
import { updateCachedRpgProfile } from '../rpg/rpgPersistence';
import { isRoomPacified } from '../../systems/corpseRising';
import { sharersOf } from '../../systems/localCoop';
import type { PlayerEntity, UpgradeOption } from '../types';
import type { World } from '../World';
import { getBiomeForkChoices } from './runMap';
import { findSafeArenaPosition } from './worldGeometry';
import { profileOf } from '../rpg/squadLoadout';

export function canSelectNarrativeChoice(world: World, choice: NarrativeChoiceDef): {
  allowed: boolean;
  reason?: string;
} {
  if (choice.attributeCheck) {
    const current = profileOf(world, world.player).attributes[choice.attributeCheck.attr] ?? 0;
    if (current < choice.attributeCheck.min) {
      const code = RPG_ATTRIBUTE_META[choice.attributeCheck.attr].shortCode;
      return { allowed: false, reason: `[${code} ${current}/${choice.attributeCheck.min}]` };
    }
  }
  if (choice.goldCost && world.gold < choice.goldCost) {
    return { allowed: false, reason: `Faltan ${choice.goldCost - world.gold} AU` };
  }
  if (choice.minHp && world.player.hp < choice.minHp) {
    return { allowed: false, reason: `Requiere ${choice.minHp} HP` };
  }
  return { allowed: true };
}

/** What an event does to a body and to its numbers. */
function applyNarrativeBody(p: PlayerEntity, eff: NarrativeChoiceDef['effect']): void {
  if (eff.maxHpDelta) {
    p.stats.maxHp = Math.max(2, p.stats.maxHp + eff.maxHpDelta);
    p.maxHp = p.stats.maxHp;
    p.hp = Math.min(p.hp, p.maxHp);
    p.trailHp = Math.min(p.trailHp, p.maxHp);
  }
  if (eff.hpDelta) {
    p.hp = Math.max(1, Math.min(p.maxHp, p.hp + eff.hpDelta));
    p.trailHp = Math.max(p.hp, p.trailHp);
  }
  if (eff.maxManaDelta) {
    p.stats.maxMana += eff.maxManaDelta;
    p.maxMana = p.stats.maxMana;
    p.mana = Math.min(p.maxMana, p.mana + eff.maxManaDelta);
  }
  if (eff.fireRatePct) {
    const mult = Math.max(0.75, 1 - eff.fireRatePct);
    p.stats.flickCooldown = Math.max(0.09, +(p.stats.flickCooldown * mult).toFixed(3));
    p.stats.shotgunCooldown = Math.max(0.28, +(p.stats.shotgunCooldown * mult).toFixed(3));
    p.stats.sniperCooldown = Math.max(0.35, +(p.stats.sniperCooldown * mult).toFixed(3));
    p.stats.plasmaCooldown = Math.max(0.18, +(p.stats.plasmaCooldown * mult).toFixed(3));
    p.stats.rocketCooldown = Math.max(0.42, +(p.stats.rocketCooldown * mult).toFixed(3));
    p.stats.stingerCooldown = Math.max(0.09, +(p.stats.stingerCooldown * mult).toFixed(3));
    p.stats.exoticCooldownMult = Math.max(0.55, +((p.stats.exoticCooldownMult ?? 1) * mult).toFixed(3));
  }
  if (eff.upgradeActiveWeapon) {
    p.stats.flickDamage = Math.round(p.stats.flickDamage * 1.15);
    p.stats.shotgunDamage = Math.round(p.stats.shotgunDamage * 1.15);
    p.stats.sniperDamage = Math.round(p.stats.sniperDamage * 1.15);
    p.stats.plasmaDamage = Math.round(p.stats.plasmaDamage * 1.15);
    p.stats.rocketDamage = Math.round(p.stats.rocketDamage * 1.15);
    p.stats.stingerDamage = Math.round(p.stats.stingerDamage * 1.15);
    p.stats.exoticDamageMult = +((p.stats.exoticDamageMult ?? 1) * 1.15).toFixed(3);
  }
}

export function applyNarrativeChoice(world: World, choice: NarrativeChoiceDef): void {
  const p = world.player;
  const eff = choice.effect;

  for (const one of sharersOf(world, p)) {
    // The numbers reach who is on the ground too, and they stay on the ground.
    const { hp, trailHp } = one;
    applyNarrativeBody(one, eff);
    if (one !== p && hp <= 0) Object.assign(one, { hp, trailHp });
  }
  if (eff.goldDelta) {
    world.gold += eff.goldDelta;
  }
  if (eff.curseDelta) {
    world.curses += eff.curseDelta;
  }
  if (eff.upgradeActiveWeapon) p.weaponLevels[p.activeWeapon] = (p.weaponLevels[p.activeWeapon] ?? 0) + 1;
  if (eff.evolveActiveWeapon) {
    const evolved = evolveWeaponItem(p, p.activeWeapon, profileOf(world, p));
    if (evolved) {
      world.spawnFloatingText(p.x, p.y - 52, `¡EVOLUCIÓN: ${evolved.evolvedTitle}!`, '#fde047', 'callout', 1.2);
    }
  }
  if (eff.sacrificeCommonForGold) {
    let removed = false;
    for (const id of [...p.relicOrder]) {
      if (!isRelicId(id)) continue;
      if (RELIC_MAP[id].rarity !== 'common') continue;
      const held = p.relics[id] ?? 0;
      if (held <= 0) continue;
      if (held <= 1) {
        delete p.relics[id];
        const idx = p.relicOrder.indexOf(id);
        if (idx >= 0) p.relicOrder.splice(idx, 1);
      } else {
        p.relics[id] = held - 1;
      }
      invalidatePlayerStatCache(p, 'all');
      removed = true;
      break;
    }
    if (removed) shareRelicsOf(world, p);
    world.gold += removed ? eff.sacrificeCommonForGold : Math.round(eff.sacrificeCommonForGold * 0.45);
  }
  if (eff.grantRelicRarity) {
    const rng = new SeededRng(`${world.seed}:event:${choice.id}:${world.room.floorNumber}:${world.score}`);
    const pool = RELIC_CATALOG.filter(
      (def) => def.rarity === eff.grantRelicRarity && (p.relics[def.id] ?? 0) < def.maxStacks,
    );
    const chosen = rng.pick(pool.length > 0 ? pool : [...RELIC_CATALOG]);
    grantRelic(world, p, chosen.id);
  }
  if (eff.factionDeltas) {
    let profile = world.rpgProfile;
    for (const [fId, delta] of Object.entries(eff.factionDeltas)) {
      if (typeof delta === 'number' && delta !== 0) {
        const res = adjustFactionReputation(profile, fId as RpgFactionId, delta);
        profile = res.profile;
      }
    }
    world.rpgProfile = updateCachedRpgProfile(profile);
    syncRpgBonusesToPlayer(world.getLocalPlayer(), world.rpgProfile);
  }

  awardWorldRpgXp(world, RPG_XP_REWARDS.narrativeEvent + (eff.bonusXp ?? 0), 'Evento');

  if (eff.triggerAmbush) {
    const ambushRng = new SeededRng(`${world.seed}:evambush:${world.room.roomNumber}`);
    const posA = findSafeArenaPosition(world.room, world.room.width * 0.3, world.room.height * 0.35, 22);
    const posB = findSafeArenaPosition(world.room, world.room.width * 0.7, world.room.height * 0.35, 22);
    world.enemies.push(
      createEnemy(world.allocId(), 'lancer', posA, Math.max(2, world.room.roomNumber), ambushRng, {
        isElite: true,
        playerCount: world.playerCount,
      }),
      createEnemy(world.allocId(), 'feinter', posB, Math.max(2, world.room.roomNumber), ambushRng, {
        playerCount: world.playerCount,
      }),
    );
    world.room.exitGate.unlocked = false;
    world.spawnFloatingText(world.room.width * 0.5, world.room.height * 0.35, '¡EMBOSCADA DEL MERCADER!', '#fbbf24', 'warning', 1.2);
  }
}

export function isNearNarrativeLandmark(world: World): boolean {
  const lm = world.room.narrativeLandmark;
  if (!lm || lm.used) return false;
  if (!isRoomPacified(world)) return false;
  return Math.hypot(world.player.x - lm.x, world.player.y - lm.y) <= lm.radius + world.player.radius + 54;
}

export function openNarrativeLandmarkModal(world: World): boolean {
  const lm = world.room.narrativeLandmark;
  if (!lm || lm.used || !isRoomPacified(world)) return false;
  const ev = NARRATIVE_EVENT_MAP[lm.eventId];
  recordCodexDiscovery('events', ev.id);
  world.route.activeEventId = ev.id;
  world.upgradeMode = 'narrative_event';
  world.bossWeaponOffer = null;
  world.rerollCountInModal = 0;

  world.upgradeChoices = ev.choices.map((choice): UpgradeOption => {
    const check = choice.attributeCheck
      ? {
          attr: choice.attributeCheck.attr,
          min: choice.attributeCheck.min,
          current: profileOf(world, world.player).attributes[choice.attributeCheck.attr] ?? 0,
          passed: (profileOf(world, world.player).attributes[choice.attributeCheck.attr] ?? 0) >= choice.attributeCheck.min,
        }
      : undefined;
    const gate = canSelectNarrativeChoice(world, choice);

    return {
      id: choice.id,
      title: choice.title,
      tag: 'Evento',
      summary: choice.summary,
      buffText: choice.buffText,
      nerfText: choice.nerfText,
      isCursed: true,
      goldCost: choice.goldCost,
      minHp: choice.minHp,
      attributeCheck: check,
      factionDeltas: choice.effect.factionDeltas,
      disabledReason: gate.allowed ? undefined : gate.reason,
      glyph: choice.glyph,
      accentColor: choice.accentColor,
      effect: { kind: 'narrative_choice', targetId: choice.id, eventId: ev.id },
    };
  });
  return true;
}

/** Opens the post-Boss #2 / Boss #4 biome fork modal letting the player choose between 2 distinct biomes, bosses & faction affinities. */
export function openBiomeForkModal(world: World): UpgradeOption[] {
  const [optA, optB] = getBiomeForkChoices(world.seed, world.route.bossesDefeated, world.room.biomeId);
  world.upgradeMode = 'biome_choice';
  world.bossWeaponOffer = null;
  world.rerollCountInModal = 0;
  const skullsText = (n: number) => '☠'.repeat(n);

  const makeChoice = (fork: typeof optA): UpgradeOption => {
    const faction = RPG_FACTION_META[fork.factionAffinity];
    return {
      id: `biome-route-${fork.biomeId}`,
      title: fork.biomeName,
      tag: 'Ruta',
      summary: `${fork.fusionLabel} · Riesgo ${skullsText(fork.riskSkulls)} · Jefe final: ${fork.boss.name} (${fork.boss.title}).`,
      reactionHint: `Afinidad: ${faction.glyph} ${faction.name} · Riesgo ${fork.riskSkulls}/3 Calaveras`,
      glyph: '❖',
      accentColor: fork.accentColor,
      effect: {
        kind: 'biome_fork',
        targetId: fork.biomeId,
        biomeIndex: fork.biomeIndex,
        biomeName: fork.biomeName,
        factionAffinity: fork.factionAffinity,
        bossName: fork.boss.name,
      },
    };
  };

  world.upgradeChoices = [makeChoice(optA), makeChoice(optB)];
  return world.upgradeChoices;
}

/** Combines 3 common relic stacks into 1 guaranteed rare relic inside the Bonus Sanctuary. */
export function transmuteCommonRelicsInSanctuary(world: World): boolean {
  if (!world.room.isBonusRoom) return false;
  if (countCommonRelicStacks(world.player) < 3) return false;
  const reward = transmuteThreeCommonsIntoRare(world, world.player, (w, p, id) => {
    shareRelicsOf(w, p);
    grantRelic(w, p, id);
  });
  if (!reward) return false;
  world.gashaponMessage = `Transmutado: 3 Comunes → ${reward.name} (Rara)`;
  world.gashaponMessageTimer = 3.2;
  return true;
}
