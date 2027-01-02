/**
 * Two whole games in one room, as two people would play them: the host here, the guest in its own thread, and the
 * real room server between them. Nothing is faked but the browser and the cable. Only for tests.
 */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import type { IncomingMessage } from 'node:http';
import { MessageChannel, receiveMessageOnPort, Worker } from 'node:worker_threads';
import type { WebSocket, WebSocketServer } from 'ws';
import { attachMultiplayerServer, type MultiplayerServerHandle } from '../../../serverMultiplayer.ts';
import { parseServerAddress } from '../../engine/MultiplayerClient';
import { getHeroKit } from '../heroKit';
import { extractSquadLoadoutSnapshot } from '../rpg/squadLoadout';
import { clock, DT, FakeSocket, makeMachine, type Machine } from './fakeBrowser.testkit';
import type { GuestAnswer, GuestOrder } from './guestMachine.testkit';

/** The server's end of a cable. */
class ServerEnd extends EventEmitter {
  public readyState = 1;
  constructor(readonly deliver: (frame: string) => void) { super(); }
  send(data: string): void { if (this.readyState === 1) this.deliver(String(data)); }
  ping(): void { this.emit('pong'); }
  terminate(): void { this.close(); }
  close(): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    this.emit('close');
  }
}

export class TwoMachines {
  public readonly host: Machine;
  private readonly wss = new EventEmitter();
  private readonly server: MultiplayerServerHandle;
  private readonly flag = new SharedArrayBuffer(4);
  private readonly line = new MessageChannel();
  private worker!: Worker;
  private hostEnd: ServerEnd | null = null;
  private hostSocket: FakeSocket | null = null;
  private guestEnd: ServerEnd | null = null;
  private guestInbox: string[] = [];

  private constructor(seed: string, graceMs?: number) {
    this.host = makeMachine(seed);
    this.server = attachMultiplayerServer(this.wss as unknown as WebSocketServer, { trustProxy: false, ...(graceMs === undefined ? {} : { reconnectGraceMs: graceMs }) });
  }

  static async open(seed: string, before?: { host?: (m: Machine) => void; guest?: (m: Machine) => void; graceMs?: number }): Promise<TwoMachines> {
    const rig = new TwoMachines(seed, before?.graceMs);
    // `--import tsx` does not reach a thread in every Node 22: the thread asks for it itself.
    const start = `import { register } from 'tsx/esm/api'; register(); await import(${JSON.stringify(new URL('./guestMachine.testkit.ts', import.meta.url).href)});`;
    rig.worker = new Worker(start, {
      eval: true, execArgv: ['--input-type=module'], workerData: { flag: rig.flag, line: rig.line.port2 }, transferList: [rig.line.port2],
    });
    await new Promise((resolve, reject) => { rig.line.port1.once('message', resolve); rig.worker.once('error', reject); });
    rig.worker.removeAllListeners('error');
    rig.line.port1.unref();
    const at = parseServerAddress('127.0.0.1:3000')!;
    before?.host?.(rig.host);
    if (before?.guest) rig.guest(before.guest);

    const { ctrl } = rig.host;
    ctrl.net.setServer(at);
    const loadout = { ...extractSquadLoadoutSnapshot(ctrl.world.rpgProfile), kit: getHeroKit(ctrl.world.appearance) };
    await ctrl.net.createRoom({ mode: 'lan', playerName: 'Ana', seed, appearance: ctrl.world.appearance, loadout });
    rig.pump();
    await rig.join(ctrl.net.getState().roomCode!);
    ctrl.net.startGame();
    rig.pump();
    rig.steps(4);
    assert.equal(rig.guest((m) => m.ctrl.world.netRole), 'client', 'the guest is in the game');
    return rig;
  }

  private async join(roomCode: string): Promise<void> {
    this.guest((m, code) => {
      const { ctrl } = m;
      ctrl.net.setServer({ http: 'http://127.0.0.1:3000', ws: 'ws://127.0.0.1:3000/api/multiplayer', display: '' });
      return ctrl.net.joinRoom({
        roomCode: code, playerName: 'Leo', appearance: { ...ctrl.world.appearance, visorColor: '#f472b6' },
        loadout: tools.extractSquadLoadoutSnapshot(ctrl.world.rpgProfile),
      });
    }, roomCode);
    this.pump();
  }

  /** Runs a function on the guest's machine. It travels as text: it can use its two arguments and nothing else. */
  guest<T, A = undefined>(fn: (m: Machine, arg: A) => T | Promise<T>, ...[arg]: A extends undefined ? [] : [A]): T {
    return this.order({ kind: 'run', source: fn.toString(), arg }) as T;
  }

  private order(order: Omit<GuestOrder, 'clockMs' | 'inbox'>): unknown {
    const flag = new Int32Array(this.flag);
    Atomics.store(flag, 0, 0);
    this.line.port1.postMessage({ ...order, clockMs: clock.ms, inbox: this.guestInbox.splice(0) } satisfies GuestOrder);
    // The bell of the answer before can still be ringing: only the flag says that this one is here.
    while (Atomics.load(flag, 0) === 0) assert.notEqual(Atomics.wait(flag, 0, 0, 30_000), 'timed-out', 'the guest answers');
    const answer = receiveMessageOnPort(this.line.port1)!.message as GuestAnswer;
    if (answer.opened) this.guestEnd = this.plug((frame) => this.guestInbox.push(frame), 'guest');
    for (const frame of answer.outbox) this.guestEnd?.emit('message', frame);
    if (answer.error) throw new Error(`On the guest's machine: ${answer.error}`);
    return answer.value;
  }

  private plug(deliver: (frame: string) => void, ip: string): ServerEnd {
    const end = new ServerEnd(deliver);
    const request = { socket: { remoteAddress: ip }, headers: {} } as unknown as IncomingMessage;
    this.wss.emit('connection', end as unknown as WebSocket, request);
    return end;
  }

  /** Moves what the host has sent to the server, and what the server has for the host back. */
  private pump(): void {
    if (FakeSocket.last && FakeSocket.last !== this.hostSocket) {
      const socket = FakeSocket.last;
      this.hostSocket = socket;
      this.hostEnd = this.plug((frame) => socket.onmessage?.({ data: frame }), 'host');
    }
    for (const frame of this.hostSocket?.sent.splice(0) ?? []) this.hostEnd!.emit('message', frame);
  }

  step(): void {
    clock.ms += 1000 * DT;
    this.host.step();
    this.pump();
    if (this.guestEnd?.readyState !== 3 || this.guestInbox.length > 0) this.order({ kind: 'step' });
    this.pump();
  }

  steps(n: number): void {
    for (let i = 0; i < n; i++) this.step();
  }

  seconds(sec: number): void {
    this.steps(Math.ceil(sec / DT));
  }

  /** The key as a finger does it: down, a few frames, up. */
  tap(who: 'host' | 'guest', code: string, frames = 3): void {
    this.hold(who, code, frames);
  }

  hold(who: 'host' | 'guest', code: string, frames: number): void {
    if (who === 'host') this.host.press(code);
    else this.order({ kind: 'press', code });
    this.steps(frames);
    if (who === 'host') this.host.release(code);
    else this.order({ kind: 'release', code });
    this.steps(2);
  }

  /** The guest's cable is pulled. The game on both sides goes on. */
  cut(): void {
    this.guestEnd?.close();
    this.order({ kind: 'drop' });
  }

  /** The cable is back: the guest's own game dials again by itself, a moment later. */
  async mend(): Promise<void> {
    const before = this.guestEnd;
    for (let i = 0; i < 40 && this.guestEnd === before; i++) {
      await new Promise((resolve) => { setTimeout(resolve, 100); });
      this.order({ kind: 'step' });
    }
    assert.notEqual(this.guestEnd, before, 'the guest dials again');
    this.pump();
    this.steps(4);
  }

  async close(): Promise<void> {
    this.server.stopCleanupTimer();
    // Leaving closes the room: a cable that is only pulled would keep a seat waiting.
    this.host.ctrl.net.leaveRoom();
    this.pump();
    this.guestEnd?.close();
    this.hostEnd?.close();
    this.host.ctrl.net.disconnect();
    this.line.port1.close();
    await this.worker.terminate();
  }
}
