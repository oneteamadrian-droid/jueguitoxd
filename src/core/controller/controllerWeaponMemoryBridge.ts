/**
 * Controller bridge that hooks existing EventBus events to silent per-weapon memory recording
 * (Tregua, Compuerta, Centinela, and known Act 1 Bastión landmarks). Never surfaces anything on HUD.
 */
import type { GameController } from '../GameController';
import type { RunSaveStorageLike } from '../save/runSaveTypes';
import {
  ACT1_WEAPON_LANDMARK_LABELS,
  recordWeaponLandmark,
  recordWeaponWitness,
} from '../../systems/weaponMemorySystem';

function isAct1CentinelaContext(ctrl: Pick<GameController, 'world'>): boolean {
  const w = ctrl.world;
  if (w.runtime.stageGraph?.actId === 'act_1_bastion') return true;
  if (w.runtime.campaignCtx?.actId === 'act_1_bastion') return true;
  return w.room.isBossRoom && w.room.biomeId === 'tech';
}

/** Subscribes silent weapon-memory recording to canonical gameplay bus events. */
export function bindWeaponMemoryEvents(
  ctrl: Pick<GameController, 'bus' | 'world'>,
  storage?: RunSaveStorageLike | null,
): void {
  ctrl.bus.on('act1RoomCue', ({ cue }) => {
    if (cue === 'act1_truce_rise' || cue === 'act1_truce_together') {
      recordWeaponWitness(ctrl.world, 'tregua', storage);
    } else if (cue === 'act1_batteries_chosen') {
      recordWeaponWitness(ctrl.world, 'compuerta', storage);
    }
  });

  ctrl.bus.on('reyesFell', () => {
    recordWeaponWitness(ctrl.world, 'tregua', storage);
  });

  ctrl.bus.on('combatPresentation', (fx) => {
    if (fx.type === 'breach_preserved' || fx.type === 'breach_sacrificed') {
      recordWeaponWitness(ctrl.world, 'compuerta', storage);
    }
  });

  ctrl.bus.on('enemyKilled', ({ isBoss, enemyId }) => {
    const archetype = ctrl.world.enemies?.find((e) => e.id === enemyId)?.bossArchetype;
    if (archetype && archetype !== 'iron_warden') return;
    if (isBoss && isAct1CentinelaContext(ctrl)) {
      recordWeaponWitness(ctrl.world, 'centinela', storage);
    }
  });

  ctrl.bus.on('roomCleared', () => {
    const routeId = ctrl.world.room.routeNodeId;
    if (routeId && Object.prototype.hasOwnProperty.call(ACT1_WEAPON_LANDMARK_LABELS, routeId)) {
      recordWeaponLandmark(ctrl.world, routeId, storage);
    }
  });
}
