/**
 * Whose hand it is. Whatever a player touches is resolved on the host with that player acting, and what it says and
 * sounds like reaches the one who did it: `asPlayer`. What changes the place for everybody goes through `forSquad`.
 * Whoever writes a new interaction only calls `ctrl.audio` and `notify` as always.
 */
import type { AudioEngine } from '../../engine/AudioEngine';
import { LEAD_LINES, type LeadMatter } from '../../data/guestLines';
import type { GameController } from '../GameController';
import { sayLeadOnly } from './guestActions';
import { emitNotice, NOTICES_OF_A_HAND, type ControllerState, type MpNotice } from './controllerState';
import { isLocalCoop } from '../../systems/localCoop';

export type HeardSound = readonly [name: string, ...args: unknown[]];

export interface Hearing {
  readonly to: number | 'squad';
  readonly sounds: HeardSound[];
  readonly notices: MpNotice[];
  /** It belongs to Tres: the guest is told so. */
  refused?: LeadMatter;
}

/** Speech already travels to every guest on its own (`controllerRadioComms.ts`, `narrativeNetSync.ts`). */
const HEARD_BY_ALL = /^play(Radio(Comm|Breath)|DeathRadioEcho)$/;
const SOUND_NAME = /^play[A-Z][A-Za-z0-9]{1,40}$/;
const MAX_HEARD = 24;
const MAX_TEXT = 240;

function listeningAudio(ctrl: GameController, real: AudioEngine, hearing: Hearing): AudioEngine {
  const proxy: AudioEngine = new Proxy(real, {
    get(target, name) {
      const value: unknown = Reflect.get(target, name, target);
      if (typeof value !== 'function') return value;
      if (name === 'atWorldX') {
        // A sound with a place belongs to the place: it is heard here, and guests get it from their own effects.
        return (x: number, play: () => void) => {
          ctrl.audio = target;
          try {
            target.atWorldX(x, play);
          } finally {
            ctrl.audio = proxy;
          }
        };
      }
      const key = String(name);
      if (!key.startsWith('play') || HEARD_BY_ALL.test(key)) return value.bind(target);
      return (...args: unknown[]) => {
        hearing.sounds.push([key, ...args]);
        return hearing.to === 'squad' ? value.apply(target, args) : undefined;
      };
    },
  });
  return proxy;
}

function listen<T>(ctrl: GameController, state: ControllerState, to: Hearing['to'], fn: () => T): T {
  const realAudio = ctrl.audio;
  const outer = state.hearing;
  const hearing: Hearing = { to, sounds: [], notices: [] };
  state.hearing = hearing;
  ctrl.audio = listeningAudio(ctrl, state.realAudio ?? realAudio, hearing);
  state.realAudio ??= realAudio;
  try {
    return fn();
  } finally {
    ctrl.audio = realAudio;
    state.hearing = outer;
    if (!outer) state.realAudio = null;
    if (hearing.sounds.length > 0 || hearing.notices.length > 0 || hearing.refused) {
      const payload = { kind: 'feedback', ...(hearing.refused ? { refused: hearing.refused } : {}), sounds: hearing.sounds.slice(0, MAX_HEARD), notices: hearing.notices.slice(0, MAX_HEARD) };
      if (to === 'squad') ctrl.net.sendRoomEvent(payload);
      else ctrl.net.sendDirect(to, payload);
    }
  }
}

/** Runs what `slot` does. Host and solo only: a guest asks for it (`guestActions.ts`). */
export function asPlayer<T>(ctrl: GameController, state: ControllerState, slot: number, fn: () => T): T {
  const { world } = ctrl;
  const actor = world.getPlayerBySlot(slot) ?? world.getLocalPlayer();
  return world.withPlayer(actor, () => (world.netRole === 'host' && actor.slot !== world.localSlot ? listen(ctrl, state, actor.slot, fn) : fn()));
}

/** What happens to the place, or to everybody: all of them hear it and read it. */
export function forSquad<T>(ctrl: GameController, state: ControllerState, fn: () => T): T {
  return ctrl.world.netRole === 'host' && ctrl.world.players.length > 1 ? listen(ctrl, state, 'squad', fn) : fn();
}

/** Lets go of the keys of whoever is acting, never of somebody else's. */
export function releaseHands(ctrl: GameController, state: ControllerState): void {
  const { world } = ctrl;
  if (isLocalCoop(world)) {
    // The window stops both: on one machine nobody else can let go for them.
    ctrl.input.clearAll();
    for (const input of state.localInputs.values()) input.clearAll();
  } else if (world.player.slot === world.localSlot) ctrl.input.clearAll();
  else state.remoteInputs.get(world.player.slot)?.clear();
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_TEXT;

function readNotice(raw: unknown): MpNotice | null {
  if (!isRecord(raw) || !NOTICES_OF_A_HAND.has(raw.kind as MpNotice['kind'])) return null;
  if (raw.kind === 'toast') return isText(raw.text) ? { kind: 'toast', text: raw.text } : null;
  if (raw.kind === 'hub_station') return isText(raw.station) ? (raw as unknown as MpNotice) : null;
  const { beat } = raw;
  return isRecord(beat) && isText(beat.title) && Array.isArray(beat.lines) && beat.lines.every(isText) ? (raw as unknown as MpNotice) : null;
}

/** On the guest's machine: what the host says that this hand did. */
export function receiveFeedback(ctrl: GameController, state: ControllerState, payload: Record<string, unknown>): void {
  const sounds = Array.isArray(payload.sounds) ? payload.sounds.slice(0, MAX_HEARD) : [];
  for (const heard of sounds) {
    if (!Array.isArray(heard) || typeof heard[0] !== 'string' || !SOUND_NAME.test(heard[0])) continue;
    const play: unknown = Reflect.get(ctrl.audio, heard[0]);
    if (typeof play === 'function') play.apply(ctrl.audio, heard.slice(1));
  }
  const notices = Array.isArray(payload.notices) ? payload.notices.slice(0, MAX_HEARD) : [];
  for (const raw of notices) {
    const notice = readNotice(raw);
    if (notice) emitNotice(state, notice);
  }
  if (typeof payload.refused === 'string' && Object.hasOwn(LEAD_LINES, payload.refused)) sayLeadOnly(ctrl, state, payload.refused as LeadMatter);
}
