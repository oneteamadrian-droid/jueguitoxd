/**
 * Host -> guests: counted ammunition and the reload in progress of every player.
 * The host owns both; a guest only mirrors them to draw its own gauge, slots and reload bar.
 */
import { AMMO_KINDS } from '../../data/ammoTable';
import { createActiveReloadState, type ActiveReloadState } from '../../systems/activeReload';
import { createPlayerAmmoState, getPlayerAmmo } from '../../systems/ammo';
import type { PlayerEntity, WeaponId } from '../types';
import type { World } from '../World';

/** Magazine rounds per weapon plus the reserves in `AMMO_KINDS` order. */
export interface NetPlayerAmmo {
  r: Partial<Record<WeaponId, number>>;
  s: number[];
}

export interface NetPlayerReload
  extends Pick<
    ActiveReloadState,
    'active' | 'progress' | 'durationSec' | 'sweetStart' | 'sweetEnd' | 'jammed' | 'empoweredRounds' | 'feedbackKind'
  > {
  /** Beat phase, only while the reload follows the Rift. */
  rift?: number;
  feedbackTimer: number;
}

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export function buildNetPlayerAmmo(world: World, player: PlayerEntity): { ammo?: NetPlayerAmmo; reload?: NetPlayerReload } {
  const ammo = getPlayerAmmo(world, player);
  const reload = world.runtime.activeReloadBySlot[player.slot];
  const hasAmmo = Object.keys(ammo.rounds).length > 0 || AMMO_KINDS.some((k) => ammo.reserve[k] > 0);
  const showsReload = reload && (reload.active || reload.empoweredRounds > 0 || reload.feedbackTimer > 0);
  return {
    ...(hasAmmo ? { ammo: { r: { ...ammo.rounds }, s: AMMO_KINDS.map((k) => ammo.reserve[k]) } } : {}),
    ...(showsReload
      ? {
          reload: {
            active: reload.active,
            progress: r3(reload.progress),
            durationSec: r3(reload.durationSec),
            sweetStart: r3(reload.sweetStart),
            sweetEnd: r3(reload.sweetEnd),
            jammed: reload.jammed,
            empoweredRounds: reload.empoweredRounds,
            feedbackKind: reload.feedbackKind,
            feedbackTimer: r3(reload.feedbackTimer),
            ...(reload.riftSynced ? { rift: r3(reload.riftPulsePhase) } : {}),
          },
        }
      : {}),
  };
}

/** Call after the weapons of the player have been applied. */
export function applyNetPlayerAmmo(world: World, player: PlayerEntity, ammo?: NetPlayerAmmo, reload?: NetPlayerReload): void {
  const state = createPlayerAmmoState();
  if (ammo) {
    state.rounds = { ...ammo.r };
    AMMO_KINDS.forEach((k, i) => { state.reserve[k] = ammo.s[i] ?? 0; });
  }
  world.runtime.ammoBySlot[player.slot] = state;

  const mirror = createActiveReloadState(player.activeWeapon);
  if (reload) {
    const { rift, ...rest } = reload;
    Object.assign(mirror, rest, { riftSynced: rift !== undefined, riftPulsePhase: rift ?? 0 });
  }
  world.runtime.activeReloadBySlot[player.slot] = mirror;
}
