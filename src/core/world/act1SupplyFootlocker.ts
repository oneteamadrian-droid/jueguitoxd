/**
 * Act 1 (Bastión Quebrado) diegetic field requisition / locked supply footlocker.
 * Replaces the arcade Gashapon spin in Act 1 sanctuaries while preserving 100% of
 * relics, weapons, synergies, progressive cost inflation, and existing reward APIs.
 * Acts 2+ retain their current Gashapon behavior.
 */
import { ACT1_FOOTLOCKER_TEXTS } from '../../data/act1Footlocker';
import { computeInflatedCost, ECONOMY_BALANCE } from '../../data/balance';
import { DEFAULT_CAMPAIGN_ACT_ID } from '../../data/campaignActs';
import { ACT1_LAMP_AMBER_HEX } from '../../data/visualPalette';
import { rollWeightedWeaponDrop } from '../../data/weapons';
import { WEAPON_META_MAP } from '../config';
import type { World } from '../World';

export interface SanctuaryDispenserResult {
  ok: boolean;
  outcome?: 'jackpot' | 'consumable' | 'junk' | 'explode';
  label: string;
  needsWeaponSwap?: boolean;
  openedDraft?: boolean;
  footlocker?: boolean;
}

/**
 * True whenever the active sanctuary belongs to Act 1 (Bastión Quebrado).
 * Acts 2-5 and standalone non-campaign sanctuaries return false.
 */
export function isAct1SupplyFootlocker(world: World): boolean {
  const stageActId = world.runtime.stageGraph?.actId;
  if (stageActId) return stageActId === DEFAULT_CAMPAIGN_ACT_ID;
  if (world.runtime.worldRegion?.regionId === 'bastionAct1') return true;
  const ctx = world.runtime.campaignCtx;
  if (ctx?.inCampaignExpedition) return ctx.actId === DEFAULT_CAMPAIGN_ACT_ID;
  return false;
}

/**
 * Opens the locked field supply footlocker in Act 1 sanctuaries:
 * - Spends gold with the same progressive cost curve as the sanctuary dispenser.
 * - Grants a relic draft (`rollRelicDraft`) or weapon requisition (`offerWeapon`)
 *   deterministically through `world.rngs.loot`.
 * - Never emits arcade `gashaponSpun`, never drops junk, and never explodes.
 */
export function openAct1SupplyFootlocker(world: World): SanctuaryDispenserResult {
  const g = world.room.gashapon;
  if (!g || g.exploded || g.usesLeft <= 0) {
    return { ok: false, label: ACT1_FOOTLOCKER_TEXTS.emptyNotice, footlocker: true };
  }

  const currentCost = g.cost;
  if (world.gold < currentCost) {
    world.gashaponMessage = ACT1_FOOTLOCKER_TEXTS.notEnoughGold(currentCost);
    world.gashaponMessageTimer = 2.2;
    world.spawnFloatingText(
      g.x,
      g.y - 44,
      ACT1_FOOTLOCKER_TEXTS.notEnoughGoldShort(currentCost),
      ACT1_LAMP_AMBER_HEX,
      'callout',
      1.0,
    );
    return { ok: false, label: world.gashaponMessage, footlocker: true };
  }

  world.gold -= currentCost;
  g.usesLeft -= 1;
  world.economy.gashaponSpins += 1;
  g.cost = computeInflatedCost(
    ECONOMY_BALANCE.gashaponBaseCost,
    world.economy.gashaponSpins,
    ECONOMY_BALANCE.gashaponInflationPerSpin,
  );
  g.shakeTimer = 0.28;
  g.lastOutcome = 'jackpot';

  const roll = world.rngs.loot.next();
  if (roll < 0.65) {
    world.rollRelicDraft(`footlocker_${world.economy.gashaponSpins}`);
    world.appliedUpgrades.push(ACT1_FOOTLOCKER_TEXTS.relicDraftApplied);
    const label = ACT1_FOOTLOCKER_TEXTS.relicDraftLabel;
    world.gashaponMessage = label;
    world.gashaponMessageTimer = 3.0;
    world.spawnShockwave(g.x, g.y, 110, ACT1_LAMP_AMBER_HEX, 0.36);
    world.spawnParticles(g.x, g.y, ACT1_LAMP_AMBER_HEX, 20, 220, [2.0, 4.2]);
    world.spawnFloatingText(g.x, g.y - 48, ACT1_FOOTLOCKER_TEXTS.relicDraftFloating, ACT1_LAMP_AMBER_HEX, 'callout', 1.1);
    return { ok: true, outcome: 'jackpot', label, openedDraft: true, footlocker: true };
  }

  const weapon = rollWeightedWeaponDrop(
    world.rngs.loot,
    world.room.floorNumber,
    world.player.unlockedWeapons,
    'gashapon',
  );
  const res = world.offerWeapon(weapon);
  const meta = WEAPON_META_MAP[weapon];
  const label = ACT1_FOOTLOCKER_TEXTS.weaponRequisitionLabel(meta.label);
  world.gashaponMessage = label;
  world.gashaponMessageTimer = 3.0;
  world.spawnShockwave(g.x, g.y, 110, ACT1_LAMP_AMBER_HEX, 0.36);
  world.spawnParticles(g.x, g.y, ACT1_LAMP_AMBER_HEX, 22, 240, [2.2, 4.4]);
  world.spawnFloatingText(g.x, g.y - 48, meta.label.toUpperCase(), ACT1_LAMP_AMBER_HEX, 'callout', 1.1);
  return { ok: true, outcome: 'jackpot', label, needsWeaponSwap: res.needsSwap, footlocker: true };
}
