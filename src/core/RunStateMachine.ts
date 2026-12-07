import type { GameEvents, GamePhase } from './types';
import type { EventBus } from '../engine/EventBus';

const VALID_TRANSITIONS: Record<GamePhase, readonly GamePhase[]> = {
  title: ['hub', 'playing', 'boss_intro'],
  hub: ['playing', 'boss_intro', 'paused', 'title'],
  boss_intro: ['playing', 'paused', 'title', 'hub'],
  playing: ['boss_intro', 'paused', 'upgrade', 'gameover', 'title', 'hub'],
  paused: ['playing', 'upgrade', 'boss_intro', 'title', 'hub'],
  upgrade: ['playing', 'boss_intro', 'paused', 'title', 'hub'],
  gameover: ['playing', 'boss_intro', 'title', 'hub'],
};

/**
 * Finite State Machine controlling the Game Shell lifecycle.
 * Mirrors active state cleanly to document.body.dataset.state.
 */
export class RunStateMachine {
  private current: GamePhase = 'title';
  private readonly bus: EventBus<GameEvents>;

  constructor(bus: EventBus<GameEvents>, initialPhase: GamePhase = 'title') {
    this.bus = bus;
    this.current = initialPhase;
    this.syncBodyDataset();
  }

  public get phase(): GamePhase {
    return this.current;
  }

  public is(phase: GamePhase): boolean {
    return this.current === phase;
  }

  public canTransition(next: GamePhase): boolean {
    return VALID_TRANSITIONS[this.current].includes(next);
  }

  public transition(next: GamePhase): boolean {
    if (next === this.current) return false;
    if (!this.canTransition(next)) return false;
    const from = this.current;
    this.current = next;
    this.syncBodyDataset();
    this.bus.emit('phaseChanged', { from, to: next });
    return true;
  }

  public forceSet(next: GamePhase): void {
    const from = this.current;
    this.current = next;
    this.syncBodyDataset();
    if (from !== next) {
      this.bus.emit('phaseChanged', { from, to: next });
    }
  }

  private syncBodyDataset(): void {
    if (typeof document !== 'undefined' && document.body) {
      // Collapse 'upgrade' and 'boss_intro' to 'playing' for external game-shell observers while keeping exact phase in data-phase.
      document.body.dataset.state =
        this.current === 'upgrade' || this.current === 'boss_intro' ? 'playing' : this.current;
      document.body.dataset.phase = this.current;
    }
  }
}
