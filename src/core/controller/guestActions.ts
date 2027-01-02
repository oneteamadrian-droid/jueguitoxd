/**
 * What a guest may do with everything the screen offers. The guest's machine asks and the host does it, or the game
 * says why not in its own voice. Whatever is new has to be placed in one of these tables, or the game does not build.
 */
import { asksForPlace, LEAD_LINES, type LeadMatter } from '../../data/guestLines';
import { ACT1_LAMP_AMBER_HEX } from '../../data/visualPalette';
import { WEAPON_META_MAP } from '../../data/weapons';
import { isRunFantasyId } from '../../data/runFantasies';
import type { GameController } from '../GameController';
import type { PlayerEntity } from '../types';
import type { World } from '../World';
import { isAtWaypoint } from '../world/worldHudSnapshot';
import { equipMasteredWeaponInHub, getCachedWorldSaveV2 } from '../save/worldSaveStore';
import { resolveCrossRegionWaypoint } from '../worldRegion/regionRegistry';
import { getWindowOf } from '../../systems/decisionWindows';
import { asPlayer } from './actorFeedback';
import type { DecisionActionPayload } from './controllerDecisions';
import { dispatchDecisionAction } from './controllerDecisions';
import { emitHudNow, notify, type ControllerState } from './controllerState';

/**
 * `ask`: the host does it in the guest's name. `own`: it is resolved on the guest's machine. `door`: only standing
 * there opens it, never a message. Anything else belongs to Tres, and names what the guest is told.
 */
type GuestRule = 'ask' | 'own' | 'door' | LeadMatter;

export const GUEST_RULES: Readonly<Record<DecisionActionPayload['kind'], GuestRule>> = {
  close_modal: 'ask',
  vote_or_pick: 'ask',
  forge_templar: 'ask',
  forge_modulator: 'ask',
  forge_melt: 'ask',
  forge_pick_melted: 'ask',
  forge_free_reroll: 'ask',
  claim_departure_blessing: 'ask',
  equip_mastered_weapon: 'ask',
  fast_travel: 'ask',
  tactical_ping: 'own',
  complete_onboarding: 'own',
  reset_onboarding: 'own',
  open_shrine: 'door',
  open_camp_forge: 'door',
  open_risk_pact: 'door',
  open_reactive_event: 'door',
  open_waypoint: 'door',
  claim_sector_a_supply: 'door',
  activate_shrine_pact: 'door',
  start_wager: 'door',
  select_risk_pact: 'door',
  resolve_event: 'door',
  resolve_squad_breach: 'answer',
  buy_smuggled_stash: 'stash',
  skip_scene: 'scene',
  turn_plate: 'scene',
  say_name: 'answer',
  set_hub_attunement: 'map',
  crucible_toggle_mutator: 'map',
  crucible_set_seed: 'map',
  crucible_reroll_seed: 'map',
  crucible_start_daily: 'map',
};

const SAY_AGAIN_SEC = 4;
const LINE_SEC = 2.6;

/** On the guest's own screen, over their own head. The same thing is not said again and again. */
export function sayLeadOnly(ctrl: GameController, state: ControllerState, matter: LeadMatter): string {
  const line = LEAD_LINES[matter];
  const last = state.leadLine;
  if (!last || last.matter !== matter || state.clientClock - last.at > SAY_AGAIN_SEC) {
    state.leadLine = { matter, at: state.clientClock };
    const me = ctrl.world.getLocalPlayer();
    // A scene may cover the whole screen.
    if (matter === 'scene') notify(state, line);
    else ctrl.world.spawnLocalFloatingText(me.x, me.y - 46, line, ACT1_LAMP_AMBER_HEX, 'voice', 1, 0, LINE_SEC);
  }
  return line;
}

/** For the panels: what a guest gets instead of the action, or null for whoever may do it. */
export function refuseGuest(ctrl: GameController, state: ControllerState, matter: LeadMatter): { ok: false; reason: string } | null {
  return ctrl.world.netRole === 'client' ? { ok: false, reason: sayLeadOnly(ctrl, state, matter) } : null;
}

/** On the guest's machine. Null when this machine goes on with it. */
export function dispatchAsGuest(ctrl: GameController, state: ControllerState, action: DecisionActionPayload): { ok: boolean; message?: string } | null {
  if (ctrl.world.netRole !== 'client') return null;
  const rule = GUEST_RULES[action.kind];
  if (rule === 'own') return null;
  if (rule === 'door') return { ok: false };
  if (rule !== 'ask') return { ok: false, message: sayLeadOnly(ctrl, state, rule) };
  if (action.kind === 'equip_mastered_weapon' && !getCachedWorldSaveV2().masteredWeapons.includes(action.weaponId)) {
    return { ok: false, message: 'Requiere Maestría de Arma (15 bajas o 1 Jefe).' };
  }
  ctrl.net.sendAction({ type: 'decision', decision: action });
  return { ok: true };
}

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;

/** What came by the wire, with only what each thing needs. The systems check the rest: uses, votes, relics. */
function readDecision(raw: unknown): DecisionActionPayload | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.kind !== 'string' || !Object.hasOwn(GUEST_RULES, r.kind)) return null;
  const kind = r.kind as DecisionActionPayload['kind'];
  if (GUEST_RULES[kind] !== 'ask') return null;
  const field = (name: string): boolean => isId(r[name]);
  switch (kind) {
    case 'vote_or_pick': return field('optionId') ? { kind, optionId: String(r.optionId) } : null;
    case 'forge_templar': return field('weaponId') && isRunFantasyId(r.newTag) ? ({ kind, weaponId: r.weaponId, newTag: r.newTag } as DecisionActionPayload) : null;
    case 'forge_modulator': return field('modulatorId') ? ({ kind, modulatorId: r.modulatorId } as DecisionActionPayload) : null;
    case 'forge_melt':
    case 'forge_pick_melted': return field('relicId') ? ({ kind, relicId: r.relicId } as DecisionActionPayload) : null;
    case 'equip_mastered_weapon': return isId(r.weaponId) && Object.hasOwn(WEAPON_META_MAP, r.weaponId) ? ({ kind, weaponId: r.weaponId } as DecisionActionPayload) : null;
    case 'fast_travel': return field('targetId') ? { kind, targetId: String(r.targetId) } : null;
    default: return { kind } as DecisionActionPayload;
  }
}

/** A window only answers to whoever has it open. */
const NEEDS_WINDOW: Partial<Record<DecisionActionPayload['kind'], string>> = {
  forge_templar: 'camp_forge', forge_modulator: 'camp_forge', forge_melt: 'camp_forge', forge_pick_melted: 'camp_forge',
  forge_free_reroll: 'camp_forge', fast_travel: 'waypoint',
};
const ONLY_IN_AMARRA: ReadonlySet<DecisionActionPayload['kind']> = new Set<DecisionActionPayload['kind']>(['claim_departure_blessing', 'equip_mastered_weapon']);

/** On the host: the guest hears that it is for Tres, and Tres hears what the guest asks for. */
export function askLead(ctrl: GameController, state: ControllerState, request: string, matter: LeadMatter = 'road'): void {
  const { hearing } = state;
  if (!hearing) return;
  hearing.refused = matter;
  state.hearing = null;
  notify(state, request);
  state.hearing = hearing;
  state.realAudio?.playTacticalPing('assist');
}

/** On one machine nothing is asked for: player 1 is on the same sofa. */
export function tellLeadDecides(world: World, who: PlayerEntity): void {
  world.spawnFloatingText(who.x, who.y - 46, `Eso lo decide ${world.getLocalPlayer().name}`, ACT1_LAMP_AMBER_HEX, 'voice', 1);
}

/** On the host. */
export function handleGuestDecision(ctrl: GameController, state: ControllerState, slot: number, raw: unknown): void {
  const action = readDecision(raw);
  const guest = ctrl.world.getPlayerBySlot(slot);
  if (!action || !guest) return;
  const inHub = ctrl.fsm.is('hub');
  if (ONLY_IN_AMARRA.has(action.kind) ? !inHub : !inHub && !ctrl.fsm.is('playing')) return;
  const window = getWindowOf(ctrl.world, slot);
  const needed = NEEDS_WINDOW[action.kind];
  const isOnTheMap = action.kind === 'fast_travel' && isAtWaypoint(ctrl.world, guest);
  if (needed && window?.kind !== needed && !isOnTheMap) return;
  if (action.kind === 'vote_or_pick' && !window?.vote) return;
  asPlayer(ctrl, state, slot, () => {
    if (action.kind === 'fast_travel') {
      const place = resolveCrossRegionWaypoint(action.targetId);
      if (!place.ok) return;
      if (window) dispatchDecisionAction(ctrl, state, { kind: 'close_modal' });
      askLead(ctrl, state, asksForPlace(guest.name, place.isHub ? 'Amarra' : place.waypoint!.label));
      return;
    }
    const res = action.kind === 'equip_mastered_weapon' ? equipOwn(ctrl, action.weaponId) : dispatchDecisionAction(ctrl, state, action);
    if (!res.ok && res.message) notify(state, res.message);
  });
  emitHudNow(ctrl, state);
}

function equipOwn(ctrl: GameController, weaponId: Parameters<typeof equipMasteredWeaponInHub>[1]): { ok: boolean; message?: string } {
  const res = equipMasteredWeaponInHub(ctrl.world, weaponId, true);
  if (res.ok) ctrl.audio.playWeaponSwitch();
  return { ok: res.ok, message: res.reason };
}
