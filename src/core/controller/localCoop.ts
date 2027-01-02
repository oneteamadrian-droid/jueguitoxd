/**
 * The second player on the same machine: which pad is whose, coming in, leaving, and what happens when a pad goes
 * quiet. What the two of them share on screen is in `systems/localCoop.ts`. Nothing here talks to the network.
 */
import { GamepadAdapter, isPageActive, readBrowserPads } from '../../engine/GamepadAdapter';
import { LocalPadInput } from '../../engine/LocalPadInput';
import { getModalNavEpoch, hasOpenModalNav, setModalNavPadSelector } from '../../engine/input/gamepadNavigation';
import { globalInputDeviceTracker } from '../../engine/input/inputDeviceTracker';
import { forgetWindowsOf } from '../../systems/decisionWindows';
import { forgetLocalGate, isLocalCoop, localReach, PARTNER_SLOT, stepLocalTether } from '../../systems/localCoop';
import { findWalkableSectorPosition } from '../../systems/worldRegionCollision';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';
import { CHARACTER_PRESETS } from '../character';
import type { GameController } from '../GameController';
import { forgetPortalReady } from '../hub/cityHubSimulation';
import { getCityHubState } from '../hub/cityHubState';
import { loadPlayerName, UNNAMED_SEAT } from '../outfits';
import type { CharacterAppearance, PlayerEntity, SquadSeat, Vec2 } from '../types';
import type { World } from '../World';
import { findSafeArenaPosition } from '../world/worldGeometry';
import { createSeatPlayer, revivePlayer } from '../world/worldSquad';
import { isBlockingSceneActive, isStageFreezing } from './controllerScenes';
import { emitHudNow, type ControllerState } from './controllerState';

/** Whose pad is whose. `p1: null` is the keyboard and the mouse; the second player always has a pad. */
export interface PadPairing {
  readonly p1: number | null;
  readonly p2: number;
}

/** What player 1 gets back up with if they were on the ground when the other one left. */
const LEFT_ALONE_HP_SHARE = 0.25;
const PARTNER_NAME = 'J2';

const isPadThere = (index: number): boolean => Boolean(readBrowserPads()[index]?.connected);

/** Every way of sharing out what is plugged in. With two pads, one each goes first. */
export function listPadPairings(): PadPairing[] {
  const there = readBrowserPads().flatMap((pad, i) => (pad?.connected ? [i] : []));
  return [
    ...there.flatMap((p1, at) => there.slice(at + 1).flatMap((p2) => [{ p1, p2 }, { p1: p2, p2: p1 }])),
    ...there.map((p2) => ({ p1: null, p2 })),
  ];
}

/** The pairing in use, or null when there is nobody else on this machine. */
export function getPadPairing(state: ControllerState): PadPairing | null {
  return state.slot1PadIndex === null ? null : { p1: state.slot0PadIndex, p2: state.slot1PadIndex };
}

/** One pad, one player. Menus listen to player 1's pad, and to none when player 1 has the keyboard. */
export function bindLocalPads(ctrl: GameController, state: ControllerState, { p1, p2 }: PadPairing): boolean {
  if (p1 === p2 || !isPadThere(p2) || (p1 !== null && !isPadThere(p1))) return false;
  state.slot0PadIndex = p1;
  state.slot1PadIndex = p2;
  letGo(ctrl, state);
  state.gamepad.padIndex = p1 ?? -1;
  state.partnerPad.padIndex = p2;
  setModalNavPadSelector((pads) => (p1 === null ? null : pads[p1] ?? null));
  globalInputDeviceTracker.reportActivity(p1 === null ? 'keyboard_mouse' : 'gamepad', performance.now());
  return true;
}

/** Back to one player: the first pad that is connected is theirs. */
export function releaseLocalPads(ctrl: GameController, state: ControllerState): void {
  letGo(ctrl, state);
  state.slot0PadIndex = null;
  state.slot1PadIndex = null;
  state.padLost = null;
  state.gamepad.padIndex = null;
  state.partnerPad = new GamepadAdapter({ padIndex: -1 });
  state.localInputs.clear();
  setModalNavPadSelector(null);
}

/** Both let go of everything, and whatever is still held does not count until it is pressed again. */
export function letGo(ctrl: GameController, state: ControllerState): void {
  state.gamepad.suppressUntilReleased(ctrl.input);
  for (const input of state.localInputs.values()) {
    state.partnerPad.suppressUntilReleased(input);
    input.clearAll();
  }
}

// ---------------------------------------------------------------- coming in and leaving

/** Somebody else from the squad: neither the same plate nor the same light in the visor and, if there is one, nor the same head. */
function partnerLook(own: CharacterAppearance): CharacterAppearance {
  const others = CHARACTER_PRESETS.filter(({ appearance: a }) => a.visorColor !== own.visorColor && a.armorColor !== own.armorColor);
  return (others.find(({ appearance: a }) => a.helmet !== own.helmet) ?? others[0]).appearance;
}

/** Player 1 has changed clothes. If now both have the same light in the visor, the second one takes another outfit. */
export function keepPartnerDistinct(world: World): void {
  if (!isLocalCoop(world)) return;
  const seat = world.squadRoster.find((s) => s.slot === PARTNER_SLOT);
  if (!seat || seat.appearance.visorColor !== world.appearance.visorColor) return;
  const appearance = partnerLook(world.appearance);
  world.squadRoster = world.squadRoster.map((s) => (s === seat ? { ...s, appearance } : s));
  const partner = world.getPlayerBySlot(PARTNER_SLOT);
  if (partner) partner.appearance = appearance;
}

/** Title and Amarra only: nobody drops into the middle of a fight. */
export function addLocalCoopPartner(ctrl: GameController, state: ControllerState, pads: PadPairing | null = listPadPairings()[0] ?? null): boolean {
  const { world, fsm } = ctrl;
  if (!pads || world.netRole !== 'solo' || isLocalCoop(world) || world.players.length > 1 || (!fsm.is('title') && !fsm.is('hub'))) return false;
  if (!bindLocalPads(ctrl, state, pads)) return false;
  state.localInputs.set(PARTNER_SLOT, new LocalPadInput());
  const seat: SquadSeat = { slot: PARTNER_SLOT, name: PARTNER_NAME, appearance: partnerLook(world.appearance) };
  world.squadRoster = [{ slot: world.localSlot, name: loadPlayerName() || UNNAMED_SEAT, appearance: world.appearance }, seat];
  world.multiplayerMode = 'local';
  if (fsm.is('hub')) world.players.push(createSeatPlayer(world, seat, spotBeside(world, world.getLocalPlayer())));
  emitHudNow(ctrl, state);
  return true;
}

/** Player 1 goes on alone, wherever they are, with everything they had. */
export function removeLocalCoopPartner(ctrl: GameController, state: ControllerState): boolean {
  const { world } = ctrl;
  if (!isLocalCoop(world)) return false;
  const lead = world.getLocalPlayer();
  const leftOnTheGround = lead.hp <= 0 && !world.allPlayersDown();
  world.multiplayerMode = 'solo';
  world.squadRoster = [];
  world.players = [lead];
  world.awayPlayers = [];
  world.modalOwnerSlot = world.localSlot;
  forgetWindowsOf(world, PARTNER_SLOT);
  forgetPortalReady(world, PARTNER_SLOT);
  forgetLocalGate(world);
  releaseLocalPads(ctrl, state);
  if (leftOnTheGround) revivePlayer(world, lead, Math.ceil(lead.maxHp * LEFT_ALONE_HP_SHARE));
  emitHudNow(ctrl, state);
  return true;
}

// ---------------------------------------------------------------- every tick

/** The pad of the second player. It only reaches the game: no menu, no map, no glyph and no window. */
export function pollPartnerPad(ctrl: GameController, state: ControllerState): void {
  if (!isLocalCoop(ctrl.world)) return;
  const input = state.localInputs.get(PARTNER_SLOT);
  if (!input) return;
  if (hasOpenModalNav()) {
    state.partnerPad.suppressUntilReleased(input);
    return;
  }
  state.partnerPad.poll(input, input, getModalNavEpoch());
  const inScene = isBlockingSceneActive(ctrl.world) || isStageFreezing(ctrl.world);
  if (input.takeRequest('pause') && !inScene) ctrl.pause();
  // The map, the build, the radio and the pings are player 1's.
  for (const id of ['map', 'build', 'glance', 'ping', 'strike', 'radioKnock'] as const) input.takeRequest(id);
  if (inScene) input.clearTaps();
}

/** With a pad missing, whoever lost it picks up another: the first free one with a button down takes its place. */
function takeSparePad(ctrl: GameController, state: ControllerState, lost: 'J1' | 'J2', pads: ReturnType<typeof readBrowserPads>): boolean {
  const { slot0PadIndex: p1, slot1PadIndex: p2 } = state;
  const spare = pads.findIndex((pad, i) => i !== p1 && i !== p2 && pad?.connected && pad.buttons.some((b) => b.pressed));
  if (spare < 0 || p2 === null) return false;
  return bindLocalPads(ctrl, state, lost === 'J2' ? { p1, p2: spare } : { p1: spare, p2 });
}

/** A pad that goes quiet stops the game for both. When it comes back the notice goes, and the pause stays. */
export function watchLocalPads(ctrl: GameController, state: ControllerState): void {
  const { fsm, world } = ctrl;
  const live = fsm.is('playing') || fsm.is('hub');
  if (!isLocalCoop(world) || (!live && !fsm.is('paused')) || !isPageActive()) return;
  const pads = readBrowserPads();
  const isGone = (index: number | null): boolean => index !== null && !pads[index]?.connected;
  let lost: 'J1' | 'J2' | null = isGone(state.slot1PadIndex) ? 'J2' : isGone(state.slot0PadIndex) ? 'J1' : null;
  if (lost && takeSparePad(ctrl, state, lost, pads)) lost = null;
  const changed = lost !== state.padLost;
  state.padLost = lost;
  if (lost && changed) letGo(ctrl, state);
  // Also when nothing changed: from the pause one can go back to Amarra or start again with the pad still missing.
  if (lost && live) ctrl.pause();
  else if (changed) emitHudNow(ctrl, state);
}

/** Without their pad player 1 goes on with the keyboard. Nobody can go on for the second one. */
export function mayResumeWithPads(ctrl: GameController, state: ControllerState): boolean {
  if (state.padLost === 'J2') return false;
  if (state.padLost === 'J1' && state.slot1PadIndex !== null) {
    state.padLost = null;
    return bindLocalPads(ctrl, state, { p1: null, p2: state.slot1PadIndex });
  }
  return true;
}

function spotBeside(world: World, lead: PlayerEntity): Vec2 {
  return findFreeSpot(world, lead.x + 44, lead.y);
}

function findFreeSpot(world: World, x: number, y: number): Vec2 {
  const region = getActiveWorldRegion(world);
  return region ? findWalkableSectorPosition(region.sector, region.state, x, y) : findSafeArenaPosition(world.room, x, y);
}

/** After both have moved: neither walks off the screen, and whoever is stuck behind something catches up. */
export function keepLocalPairTogether(ctrl: GameController, dt: number): void {
  const { world } = ctrl;
  if (!isLocalCoop(world)) return;
  const view = ctrl.renderer.getViewportMetrics();
  const wide = ctrl.camera.computeTargetZoom(view.width, view.height, !getCityHubState(world) && world.room.isBossRoom);
  stepLocalTether(world, dt, localReach(view, wide), (x, y) => findFreeSpot(world, x, y));
}
