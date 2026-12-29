/**
 * Bastión Act 1 Warm Refuge Entry System:
 * - Entering a Bastión refuge (`bastion_r1_casamata_sur`, `bastion_r2_puesto_relevo`) never spawns enemies,
 *   refills manual medkits via `refillPlayerMedkits`, computes a canon-clean Spanish ammo status hint,
 *   and triggers autosave to the active campaign slot (`WorldSaveV2` + solo `RunSuspendSaveV1`).
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type { PlayerEntity } from '../core/types';
import type { World } from '../core/World';
import { getActiveCampaignSlotId, type CampaignSlotId } from '../core/save/campaignSlots';
import { captureRunSuspendSave, isRunSaveEligible } from '../core/save/runSaveSerializer';
import { saveRunSuspendSave } from '../core/save/runSaveStorage';
import type { RunSaveStorageLike } from '../core/save/runSaveTypes';
import {
  getCachedWorldSaveV2,
  syncWorldSaveFromLiveWorld,
  updateCachedWorldSaveV2,
} from '../core/save/worldSaveStore';
import type { RunSessionState } from '../core/world/runStateStore';
import { isBastionRefugeSector } from '../core/worldRegion/bastionAct1Loader';
import { AMMO_TABLE, getWeaponCalibre } from '../data/ammoTable';
import { ACT1_LAMP_HOT_HEX } from '../data/visualPalette';
import { getAmmoReadout } from './ammo';
import { getPlayerMedkitState, refillPlayerMedkits } from './medkitSystem';

export interface BastionRefugeEntryOptions {
  readonly session?: RunSessionState;
  readonly storage?: RunSaveStorageLike | null;
  readonly nowMs?: number;
}

export interface BastionRefugeEntryResult {
  readonly enteredRefuge: boolean;
  readonly sectorId: string;
  readonly slotId: CampaignSlotId;
  readonly medkitsAdded: number;
  readonly ammoHint: string | null;
  readonly autosavedWorld: boolean;
  readonly autosavedRun: boolean;
  readonly enemiesCleared: number;
}

/** Builds a concise, canon-clean Spanish ammo readiness hint for the local player inside a refuge. */
export function buildRefugeAmmoHint(world: World, player: PlayerEntity): string {
  const checked = new Set<string>();
  let lowestRatio = 1;
  let hasBallistic = false;

  const weapons = [...player.unlockedWeapons, player.activeWeapon];
  for (let i = 0; i < weapons.length; i++) {
    const wId = weapons[i];
    if (checked.has(wId)) continue;
    checked.add(wId);
    const calibre = getWeaponCalibre(wId);
    if (!calibre) continue;
    const readout = getAmmoReadout(world, player, wId);
    if (!readout) continue;
    hasBallistic = true;
    const cap = Math.max(1, AMMO_TABLE[calibre].maxReserve);
    const ratio = readout.reserve / cap;
    if (ratio < lowestRatio) lowestRatio = ratio;
  }

  if (!hasBallistic) {
    return 'Armas revisadas · sin munición balística activa';
  }
  if (lowestRatio < 0.4) {
    return 'Munición escasa · revisa las cajas del refugio antes de salir';
  }
  return 'Munición comprobada · reserva lista para el frente';
}

/**
 * Applies Bastión warm refuge arrival effects:
 * 1. Guarantees zero enemies in the refuge.
 * 2. Refills medkits to max for every player via `refillPlayerMedkits`.
 * 3. Emits a diegetic ammo hint without breaking ammo scarcity.
 * 4. Persists `WorldSaveV2` and (when solo + session given) `RunSuspendSaveV1` into the active campaign slot.
 */
export function applyBastionRefugeEntry(
  world: World,
  sectorId: string,
  options?: BastionRefugeEntryOptions,
): BastionRefugeEntryResult {
  const storage = options?.storage;
  const slotId = getActiveCampaignSlotId(storage);
  if (!isBastionRefugeSector(sectorId)) {
    return {
      enteredRefuge: false,
      sectorId,
      slotId,
      medkitsAdded: 0,
      ammoHint: null,
      autosavedWorld: false,
      autosavedRun: false,
      enemiesCleared: 0,
    };
  }

  const enemiesCleared = world.enemies.length;
  if (enemiesCleared > 0) {
    world.enemies = [];
  }
  world.roomClearAnnounced = true;

  let medkitsAdded = 0;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    const st = getPlayerMedkitState(world, p);
    const missing = Math.max(0, st.maxCharges - st.charges);
    if (missing > 0) {
      medkitsAdded += refillPlayerMedkits(world, p, missing, 'refuge');
    }
  }

  const local = world.getLocalPlayer();
  const ammoHint = buildRefugeAmmoHint(world, local);
  world.spawnFloatingText(local.x, local.y - 54, ammoHint, ACT1_LAMP_HOT_HEX, 'callout', 0.96);

  const nowMs = options?.nowMs ?? Date.now();
  const syncedWorld = syncWorldSaveFromLiveWorld(world, getCachedWorldSaveV2(storage), nowMs);
  updateCachedWorldSaveV2(syncedWorld, storage);
  const autosavedWorld = true;

  let autosavedRun = false;
  if (options?.session && isRunSaveEligible(world)) {
    const suspend = captureRunSuspendSave(world, options.session, 'room_calm', nowMs);
    if (suspend) {
      autosavedRun = saveRunSuspendSave(suspend, storage);
    }
  }

  return {
    enteredRefuge: true,
    sectorId,
    slotId,
    medkitsAdded,
    ammoHint,
    autosavedWorld,
    autosavedRun,
    enemiesCleared,
  };
}
