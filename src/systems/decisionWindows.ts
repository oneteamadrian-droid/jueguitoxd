/**
 * Whose window it is. The ones of the group (altar, event, pact) open for everybody and are voted; a forge or a map
 * opens only for whoever stands there, and two people can have theirs open at the same time.
 */
import type { HudDecisionSnapshot } from '../core/hudTypes';
import type { World } from '../core/World';
import { createCoopDecisionVote, ensureDecisionWorldState, type ActiveDecisionModalState } from './decisionNodeRuntime';

export type DecisionWindowKind = ActiveDecisionModalState['kind'];

/** A new kind of window has to say here whose it is. */
export const WINDOW_BELONGS_TO: Readonly<Record<DecisionWindowKind, 'one' | 'squad' | 'lead'>> = {
  camp_forge: 'one',
  waypoint: 'one',
  shrine: 'squad',
  wager: 'squad',
  risk_pact: 'squad',
  reactive_event: 'squad',
  squad_breach: 'lead',
};

/** What a guest's screen needs of a window that lives on the host (`NetPrivateState.decisions`). */
export type GuestDecisionView = Pick<
  HudDecisionSnapshot,
  'activeModal' | 'activePacts' | 'activeRiskPact' | 'activeWager' | 'forgeUsesRemaining' | 'pendingMeltDraft' | 'spareRelicIds' | 'activeModulatorLabel'
> & Pick<NonNullable<HudDecisionSnapshot['worldBackbone']>, 'forgeFreeRerollAvailable' | 'shrineFreePactAvailable' | 'fastTravelDestinations'>;

export function openWindow(world: World, slot: number, modal: ActiveDecisionModalState): void {
  const ds = ensureDecisionWorldState(world);
  if (WINDOW_BELONGS_TO[modal.kind] === 'one') (ds.ownWindows ??= {})[slot] = { ...modal, ownerSlot: slot };
  else ds.activeModal = { ...modal, ownerSlot: slot };
}

/** The window this player has in front: the group's first, then their own. */
export function getWindowOf(world: World, slot: number): ActiveDecisionModalState | null {
  const ds = world.runtime.decisions;
  const shared = ds?.activeModal;
  if (shared && !shared.vote?.asideSlots?.includes(slot)) return shared;
  return ds?.ownWindows?.[slot] ?? null;
}

/** Closing a window of the group is stepping aside: it goes away for everybody only when nobody is left at it. */
export function closeWindowOf(world: World, slot: number): boolean {
  const ds = ensureDecisionWorldState(world);
  const window = getWindowOf(world, slot);
  if (!window || WINDOW_BELONGS_TO[window.kind] === 'lead') return false;
  if (window !== ds.activeModal) {
    delete ds.ownWindows![slot];
    return true;
  }
  if (window.vote && world.players.length > 1) {
    const aside = (window.vote.asideSlots ??= []);
    if (!aside.includes(slot)) aside.push(slot);
    delete window.vote.votesBySlot[slot];
    if (world.players.some((p) => !aside.includes(p.slot))) return true;
  }
  ds.activeModal = null;
  return true;
}

/** An answer that could not be paid leaves the question open for everybody. */
export function askAgain(window: ActiveDecisionModalState): void {
  if (window.vote) window.vote = createCoopDecisionVote(window.nodeId, window.vote.optionIds);
}

export function forgetWindowsOf(world: World, slot: number): void {
  if (world.runtime.decisions?.ownWindows) delete world.runtime.decisions.ownWindows[slot];
}
