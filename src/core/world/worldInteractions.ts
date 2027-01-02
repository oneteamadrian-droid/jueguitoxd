import { crowdFor, MAX_EQUIPPED_WEAPONS, WEAPON_META_MAP } from '../config';
import { recordCodexDiscovery } from '../codex';
import { buildBlacksmithUpgrades, buildHealerServices } from '../upgrades';
import type { EnemyArchetype, WeaponId } from '../types';
import type { World } from '../World';
import { computeInflatedCost, ECONOMY_BALANCE } from '../../data/balance';
import { RELIC_CATALOG } from '../../data/relics';
import { rollWeightedWeaponDrop } from '../../data/weapons';
import { createEnemy } from '../../entities/Enemy';
import { createPickup } from '../../entities/Pickup';
import { SeededRng } from '../../engine/SeededRng';
import { RPG_XP_REWARDS } from '../../data/rpgCore';
import type { RolledWeaponItem } from '../../data/rpgItemization';
import { getRelicCount, grantRelic } from '../../systems/RelicSystem';
import { evaluatePlayerSynergies, markPlayerSynergiesDirty } from '../../systems/synergyEvaluator';
import { getExpandedRelicStats } from '../../systems/relicExpandedHooks';
import { recordPlayerManaSpent } from '../../systems/weapons/combatCommitmentAndParry';
import { computeBuildCombatSnapshot } from '../rpg/rpgBuilds';
import { computeRpgDerivedBonuses } from '../rpg/rpgCharacter';
import { awardWorldRpgXp } from '../rpg/rpgEncounterDirector';
import { rollWeaponItemInstance } from '../rpg/rpgItemization';
import { isRoomPacified } from '../../systems/corpseRising';
import { isLocalCoop } from '../../systems/localCoop';
import {
  isAct1SupplyFootlocker,
  openAct1SupplyFootlocker,
  type SanctuaryDispenserResult,
} from './act1SupplyFootlocker';
import { findSafeArenaPosition } from './worldGeometry';
import { profileOf } from '../rpg/squadLoadout';

function ensureWeaponItemAttached(world: World, weapon: WeaponId, preRolled?: RolledWeaponItem): void {
  const p = world.player;
  if (!p.weaponItems) p.weaponItems = {};
  if (preRolled) {
    p.weaponItems[weapon] = preRolled;
  } else if (!p.weaponItems[weapon]) {
    const bonuses = computeRpgDerivedBonuses(profileOf(world, world.player));
    const rng = new SeededRng(`${world.seed}:weproll:${world.room.roomNumber}:${weapon}:${p.unlockedWeapons.length}`);
    p.weaponItems[weapon] = rollWeaponItemInstance(
      rng,
      weapon,
      world.room.floorNumber,
      profileOf(world, world.player).attributes.luck,
      bonuses.lootRarityShift,
      'Hallazgo',
    );
  }
  p.buildSnapshot = computeBuildCombatSnapshot(p, profileOf(world, p));
  markPlayerSynergiesDirty(world, p.slot);
  evaluatePlayerSynergies(world, p, { recordCodex: true, announceChanges: true });
}

/**
 * Equips a weapon if the player has a free slot (< 2 weapons).
 * If already holding 2 weapons, queues `pendingWeaponOffer` and flags `needsSwap = true`.
 */
export function offerWeapon(
  world: World,
  weapon: WeaponId,
  preRolled?: RolledWeaponItem,
): { equipped: boolean; needsSwap: boolean; duplicateGold: number } {
  recordCodexDiscovery('weapons', weapon);
  if (world.player.unlockedWeapons.includes(weapon)) {
    world.gold += 25;
    world.spawnFloatingText(world.player.x, world.player.y - 38, 'ARMA DUPLICADA · +25 ORO', '#fbbf24', 'reward', 0.96);
    return { equipped: false, needsSwap: false, duplicateGold: 25 };
  }
  if (world.player.unlockedWeapons.length < MAX_EQUIPPED_WEAPONS) {
    world.player.unlockedWeapons.push(weapon);
    world.player.activeWeapon = weapon;
    ensureWeaponItemAttached(world, weapon, preRolled);
    const meta = WEAPON_META_MAP[weapon];
    world.appliedUpgrades.push(`Arma: ${meta.label}`);
    world.spawnFloatingText(world.player.x, world.player.y - 42, `EQUIPADA: ${meta.label.toUpperCase()}`, meta.color, 'callout', 1.1);
    return { equipped: true, needsSwap: false, duplicateGold: 0 };
  }
  world.pendingWeaponOffer = weapon;
  if (isLocalCoop(world) && world.player.slot !== world.localSlot) {
    // The window belongs to player 1: the second one swaps what they have in their hands.
    if (preRolled) (world.player.weaponItems ??= {})[weapon] = preRolled;
    replaceWeaponSlot(world, world.player.unlockedWeapons.indexOf(world.player.activeWeapon) === 1 ? 1 : 0);
    return { equipped: true, needsSwap: false, duplicateGold: 0 };
  }
  world.upgradeMode = 'weapon_swap';
  world.upgradeChoices = [];
  return { equipped: false, needsSwap: true, duplicateGold: 0 };
}

export function replaceWeaponSlot(world: World, slotIndex: 0 | 1): boolean {
  const incoming = world.pendingWeaponOffer;
  if (!incoming || slotIndex < 0 || slotIndex >= world.player.unlockedWeapons.length) return false;
  const prev = world.player.unlockedWeapons[slotIndex];
  world.player.unlockedWeapons[slotIndex] = incoming;
  world.player.activeWeapon = incoming;
  world.pendingWeaponOffer = null;
  ensureWeaponItemAttached(world, incoming);
  recordCodexDiscovery('weapons', incoming);
  const meta = WEAPON_META_MAP[incoming];
  const prevMeta = WEAPON_META_MAP[prev];
  world.appliedUpgrades.push(`Cambio: ${meta.shortLabel} (por ${prevMeta.shortLabel})`);
  world.gashaponMessage = `Equipaste ${meta.label} en Ranura ${slotIndex + 1}`;
  world.gashaponMessageTimer = 2.8;
  world.spawnFloatingText(world.player.x, world.player.y - 42, `NUEVA: ${meta.label.toUpperCase()}`, meta.color, 'callout', 1.12);
  return true;
}

export function declineWeaponOffer(world: World): boolean {
  if (!world.pendingWeaponOffer) return false;
  world.pendingWeaponOffer = null;
  world.gold += 20;
  world.gashaponMessage = 'Conservaste tus armas · +20 Oro de chatarra';
  world.gashaponMessageTimer = 2.5;
  world.spawnFloatingText(world.player.x, world.player.y - 38, '+20 ORO CHATARRA', '#fbbf24', 'reward', 0.96);
  return true;
}

export function switchWeaponSlot(world: World, slotIndex: 0 | 1): boolean {
  const target = world.player.unlockedWeapons[slotIndex];
  if (!target) return false;
  return world.switchWeapon(target);
}

export function switchWeapon(world: World, weapon: WeaponId): boolean {
  if (!world.player.unlockedWeapons.includes(weapon)) return false;
  if (world.player.activeWeapon === weapon) return false;
  world.player.activeWeapon = weapon;
  world.player.weaponCharging = false;
  world.player.weaponCharge = 0;
  world.player.beamHeat = 0;
  world.player.meleeComboStep = 0;
  world.player.buildSnapshot = computeBuildCombatSnapshot(world.player, profileOf(world, world.player));
  return true;
}

export function cycleWeapon(world: World, delta: 1 | -1): WeaponId {
  const list = world.player.unlockedWeapons;
  if (list.length <= 1) return world.player.activeWeapon;
  const idx = list.indexOf(world.player.activeWeapon);
  const nextIdx = (idx + delta + list.length) % list.length;
  world.player.activeWeapon = list[nextIdx];
  world.player.weaponCharging = false;
  world.player.weaponCharge = 0;
  world.player.beamHeat = 0;
  world.player.meleeComboStep = 0;
  world.player.buildSnapshot = computeBuildCombatSnapshot(world.player, profileOf(world, world.player));
  return world.player.activeWeapon;
}

export function restoreMana(world: World, amount: number, showText = false): number {
  if (amount <= 0) return 0;
  const before = world.player.mana;
  world.player.mana = Math.min(world.player.maxMana, world.player.mana + amount);
  const gained = world.player.mana - before;
  if (showText && gained >= 4) {
    world.spawnFloatingText(world.player.x, world.player.y - 26, `+${Math.round(gained)} Maná`, '#38bdf8', 'reward', 0.88);
  }
  return gained;
}

export function spendMana(world: World, cost: number): boolean {
  const relicManaMult = getExpandedRelicStats(world.player).manaCostMult;
  const effective = Math.max(1, Math.round(cost * world.player.stats.manaCostMultiplier * relicManaMult));
  if (world.player.mana < effective) {
    world.player.lowManaFlashTimer = 0.45;
    if (world.lowManaTextCooldown <= 0) {
      world.lowManaTextCooldown = 0.9;
      world.spawnFloatingText(world.player.x, world.player.y - 30, 'SIN MP', '#38bdf8', 'warning', 0.95);
      world.bus.emit('lowMana', { slot: world.player.slot, x: world.player.x, y: world.player.y });
    }
    return false;
  }
  world.player.mana = Math.max(0, world.player.mana - effective);
  recordPlayerManaSpent(world.player);
  return true;
}

export function isNearBonusAltar(world: World): boolean {
  const altar = world.room.bonusAltar;
  if (!altar || altar.used) return false;
  if (world.room.challengeObelisk?.state === 'active') return false;
  return Math.hypot(world.player.x - altar.x, world.player.y - altar.y) <= altar.radius + world.player.radius + 50;
}

export function isNearGashapon(world: World): boolean {
  const g = world.room.gashapon;
  if (!g || g.exploded || g.usesLeft <= 0) return false;
  if (world.room.challengeObelisk?.state === 'active') return false;
  return Math.hypot(world.player.x - g.x, world.player.y - g.y) <= g.radius + world.player.radius + 52;
}

export function isNearChallengeObelisk(world: World): boolean {
  const c = world.room.challengeObelisk;
  if (!c || c.state !== 'idle') return false;
  return Math.hypot(world.player.x - c.x, world.player.y - c.y) <= c.radius + world.player.radius + 52;
}

export function isNearNpc(world: World): boolean {
  const npc = world.room.npc;
  if (!npc || npc.usesLeft <= 0) return false;
  if (!isRoomPacified(world)) return false;
  return Math.hypot(world.player.x - npc.x, world.player.y - npc.y) <= npc.radius + world.player.radius + 54;
}

export function isNearWeaponDrop(world: World): boolean {
  const drop = world.room.weaponDrop;
  if (!drop || drop.collected) return false;
  if (!isRoomPacified(world)) return false;
  return Math.hypot(world.player.x - drop.x, world.player.y - drop.y) <= drop.radius + world.player.radius + 48;
}

export function openNpcOffers(world: World): boolean {
  const npc = world.room.npc;
  if (!npc || npc.usesLeft <= 0 || !isRoomPacified(world)) return false;
  // On one machine player 1 buys, whoever called.
  const buyer = isLocalCoop(world) ? world.getLocalPlayer() : world.player;
  world.rerollCountInModal = 0;
  world.bossWeaponOffer = null;
  const rpgBonuses = computeRpgDerivedBonuses(profileOf(world, buyer));
  const buildSnap = computeBuildCombatSnapshot(buyer, profileOf(world, buyer));
  if (npc.kind === 'blacksmith') {
    world.upgradeMode = 'blacksmith';
    world.upgradeChoices = buildBlacksmithUpgrades(
      buyer,
      world.economy.blacksmithUses,
      world.room.floorNumber,
      world.economy.sealedRelicPurchases,
      rpgBonuses.blacksmithDiscountPct + buildSnap.itemBonuses.shopDiscountPct,
      profileOf(world, buyer),
    );
  } else {
    world.upgradeMode = 'healer';
    world.upgradeChoices = buildHealerServices(
      buyer,
      world.curses,
      world.economy.healerUses,
      world.room.floorNumber,
      rpgBonuses.healerDiscountPct + buildSnap.itemBonuses.shopDiscountPct,
    );
  }
  return true;
}

export function interactWithWeaponDrop(world: World): { needsSwap: boolean; equippedWeapon: WeaponId | null } {
  const drop = world.room.weaponDrop;
  if (!drop || drop.collected || !isRoomPacified(world)) {
    return { needsSwap: false, equippedWeapon: null };
  }
  drop.collected = true;
  const res = offerWeapon(world, drop.weaponId, drop.rolledItem);
  world.spawnParticles(drop.x, drop.y, WEAPON_META_MAP[drop.weaponId].color, 18, 220);
  return { needsSwap: res.needsSwap, equippedWeapon: res.equipped ? drop.weaponId : null };
}

/**
 * Soul Knight / Isaac-inspired Gashapon Gambling Machine with progressive per-spin inflation.
 */
export function spinGashapon(world: World): SanctuaryDispenserResult {
  if (isAct1SupplyFootlocker(world)) {
    return openAct1SupplyFootlocker(world);
  }
  const g = world.room.gashapon;
  if (!g || g.exploded || g.usesLeft <= 0) {
    return { ok: false, label: 'Máquina fuera de servicio' };
  }
  const currentCost = g.cost;
  if (world.gold < currentCost) {
    world.gashaponMessage = `Necesitas ${currentCost} Oro para girar`;
    world.gashaponMessageTimer = 2.2;
    world.spawnFloatingText(g.x, g.y - 44, `FALTA ORO (${currentCost})`, '#fbbf24', 'callout', 1.0);
    return { ok: false, label: world.gashaponMessage };
  }

  world.gold -= currentCost;
  g.usesLeft -= 1;
  world.economy.gashaponSpins += 1;
  g.cost = computeInflatedCost(
    ECONOMY_BALANCE.gashaponBaseCost,
    world.economy.gashaponSpins,
    ECONOMY_BALANCE.gashaponInflationPerSpin,
  );
  g.shakeTimer = 0.35;

  const roll = world.rngs.loot.next();
  if (roll < 0.24) {
    g.lastOutcome = 'jackpot';

    let label: string;
    let needsWeaponSwap = false;
    if (world.rngs.loot.chance(0.58)) {
      const w = rollWeightedWeaponDrop(world.rngs.loot, world.room.floorNumber, world.player.unlockedWeapons, 'gashapon');
      const res = world.offerWeapon(w);
      needsWeaponSwap = res.needsSwap;
      const meta = WEAPON_META_MAP[w];
      label = `¡PREMIO GORDO! ${meta.label}`;
    } else {
      const eligible = RELIC_CATALOG.filter((r) => getRelicCount(world.player, r.id) < r.maxStacks);
      const relic = world.rngs.loot.pick(eligible.length > 0 ? eligible : [...RELIC_CATALOG]);
      grantRelic(world, world.player, relic.id);
      world.appliedUpgrades.push(`Gashapon: ${relic.name}`);
      label = `¡RELIQUIA ROTA! ${relic.name}`;
    }
    world.gashaponMessage = label;
    world.gashaponMessageTimer = 3.2;
    world.spawnShockwave(g.x, g.y, 125, '#fbbf24', 0.42);
    world.spawnParticles(g.x, g.y, '#fbbf24', 28, 280, [2.4, 5.2]);
    world.spawnFloatingText(g.x, g.y - 48, label, '#fde047', 'callout', 1.18);
    world.bus.emit('gashaponSpun', { outcome: 'jackpot', label });
    return { ok: true, outcome: 'jackpot', label, needsWeaponSwap };
  }

  if (roll < 0.59) {
    g.lastOutcome = 'consumable';
    const label = 'CÁPSULA DE SUMINISTROS (+VIDA · +MANÁ · +ORO)';
    world.gashaponMessage = label;
    world.gashaponMessageTimer = 2.6;
    world.pickups.push(createPickup(world.allocId(), 'vitality', g.x - 18, g.y + 24, -75, 95, 1));
    world.pickups.push(createPickup(world.allocId(), 'mana', g.x + 18, g.y + 24, 75, 95, 35));
    world.pickups.push(createPickup(world.allocId(), 'shard', g.x, g.y + 30, 0, 120, 22));
    world.spawnParticles(g.x, g.y, '#38bdf8', 18, 210);
    world.spawnFloatingText(g.x, g.y - 46, '¡SUMINISTROS!', '#34d399', 'callout', 1.08);
    world.bus.emit('gashaponSpun', { outcome: 'consumable', label });
    return { ok: true, outcome: 'consumable', label };
  }

  if (roll < 0.82) {
    g.lastOutcome = 'junk';
    const junkNames = ['Tuerca Oxidada', 'Cápsula Vacía', 'Tornillo Maldito', 'Chatarra Estática'];
    const junk = world.rngs.loot.pick(junkNames);
    const label = `BASURA: ${junk} (+50 pts)`;
    world.addScore(50);
    world.gashaponMessage = label;
    world.gashaponMessageTimer = 2.4;
    world.spawnParticles(g.x, g.y, '#94a3b8', 12, 160);
    world.spawnFloatingText(g.x, g.y - 46, junk.toUpperCase(), '#94a3b8', 'callout', 0.96);
    world.bus.emit('gashaponSpun', { outcome: 'junk', label });
    return { ok: true, outcome: 'junk', label };
  }

  // 18% OVERLOAD EXPLOSION!
  g.lastOutcome = 'explode';
  g.exploded = true;
  g.usesLeft = 0;
  const label = '¡SOBRECARGA! LA MÁQUINA EXPLOTÓ';
  world.gashaponMessage = label;
  world.gashaponMessageTimer = 3.0;
  world.addFloorDecal(g.x, g.y, 'scorch', '#09090b', 56, 0.72);
  world.detonateExplosion(g.x, g.y, 138, 90, 1, 'explosive', true);
  world.spawnFloatingText(g.x, g.y - 48, '¡MÁQUINA EXPLOTADA!', '#fb923c', 'callout', 1.2);
  world.bus.emit('gashaponSpun', { outcome: 'explode', label });
  return { ok: true, outcome: 'explode', label };
}

/**
 * Optional 3-Wave Challenge Gauntlet inside the Sanctuary Room.
 * Locks the exit door until all 3 waves are cleared, then pays out Gold + guaranteed Relic/Weapon!
 */
export function startChallengeWaves(world: World): boolean {
  const obelisk = world.room.challengeObelisk;
  if (!obelisk || obelisk.state !== 'idle') return false;
  obelisk.state = 'active';
  obelisk.currentWave = 1;
  obelisk.waveDelayTimer = 0;
  world.room.exitGate.unlocked = false;
  world.spawnChallengeWave(1);
  world.spawnShockwave(obelisk.x, obelisk.y, 160, '#f43f5e', 0.4);
  world.spawnFloatingText(obelisk.x, obelisk.y - 54, 'DESAFÍO · OLEADA 1/3', '#fbbf24', 'warning', 1.22);
  return true;
}

export function spawnChallengeWave(world: World, wave: number): void {
  const waveRng = new SeededRng(`${world.seed}:challenge:${world.room.floorNumber}:${wave}`);
  const count = crowdFor(3 + wave, world.playerCount);
  const pool: EnemyArchetype[] = ['feinter', 'zigzag', 'sniper', 'blinker', 'bulwark', 'swarmer', 'lancer', 'censor'];
  const spawns = world.room.enemySpawns;
  for (let i = 0; i < count; i++) {
    const pt = spawns[i % spawns.length];
    const arch = waveRng.pick(pool);
    const isElite = wave === 3 && i === 0;
    const spawnPt = findSafeArenaPosition(
      world.room,
      pt.x + waveRng.range(-24, 24),
      pt.y + waveRng.range(-24, 24),
      22,
      pt,
    );
    const enemy = createEnemy(
      world.allocId(),
      arch,
      spawnPt,
      Math.max(2, world.room.roomNumber + wave - 1),
      waveRng,
      { isElite, hasShield: wave >= 2 && i % 2 === 0, playerCount: world.playerCount },
    );
    world.enemies.push(enemy);
    world.spawnShockwave(enemy.x, enemy.y, 44, '#f43f5e', 0.28);
  }
}

export function completeChallengeReward(world: World): { needsWeaponSwap: boolean } {
  const obelisk = world.room.challengeObelisk;
  if (!obelisk) return { needsWeaponSwap: false };
  obelisk.state = 'completed';
  world.room.exitGate.unlocked = true;

  const bonusGold = Math.round((55 + world.room.floorNumber * 16) * (1 + world.curses * 0.35));
  world.gold += bonusGold;
  world.addScore(800 * world.room.floorNumber);
  awardWorldRpgXp(world, RPG_XP_REWARDS.challengeComplete, 'Desafío');

  const w = rollWeightedWeaponDrop(world.rngs.loot, world.room.floorNumber, world.player.unlockedWeapons, 'obelisk');
  const res = world.offerWeapon(w);
  const needsWeaponSwap = res.needsSwap;
  const rewardTitle = `¡DESAFÍO SUPERADO! +${bonusGold} ORO · ${WEAPON_META_MAP[w].label.toUpperCase()}`;
  if (!needsWeaponSwap) {
    world.pendingRelicDraft = true;
  }

  world.gashaponMessage = rewardTitle;
  world.gashaponMessageTimer = 3.8;
  world.spawnShockwave(obelisk.x, obelisk.y, 200, '#fbbf24', 0.5);
  world.spawnParticles(obelisk.x, obelisk.y, '#fbbf24', 36, 320, [2.5, 5.5]);
  world.spawnFloatingText(obelisk.x, obelisk.y - 54, rewardTitle, '#fde047', 'callout', 1.18);
  world.pickups.push(createPickup(world.allocId(), 'vitality', obelisk.x - 24, obelisk.y + 24, -60, 80, 1));
  world.pickups.push(createPickup(world.allocId(), 'mana', obelisk.x + 24, obelisk.y + 24, 60, 80, 40));
  return { needsWeaponSwap };
}
