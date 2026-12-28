/**
 * Sound cues read from `world.room.lampPanel` state transitions: lever clicks while pulling or relighting,
 * ballast dying on entering `failing`, and ballast returning on entering `relit`. Silent on room entry or resume.
 */
import type { LampPanelState, LampState } from '../../data/roomLight';
import type { RoomLayout } from '../types';
import type { World } from '../World';

export interface LampAudioTarget {
  playLampLever(worldX: number): void;
  playLampsDie(): void;
  playLampsReturn(): void;
}

interface LampAudioRuntime {
  room: RoomLayout;
  state: LampState | null;
  leverStep: number;
}

const runtimeByWorld = new WeakMap<World, LampAudioRuntime>();

function readLeverStep(panel: LampPanelState | null): number {
  if (!panel) return 0;
  if (panel.pull > 0) return Math.floor(panel.pull / 0.4);
  if (panel.hold > 0) return Math.floor(panel.hold / 0.5);
  return 0;
}

export function syncLampAudioFrame(world: World, audio: LampAudioTarget, isPlaying: boolean): void {
  const room = world.room;
  const panel = room.lampPanel ?? null;
  const state = panel?.state ?? null;
  const step = readLeverStep(panel);
  const prev = runtimeByWorld.get(world);
  if (!prev || prev.room !== room) {
    runtimeByWorld.set(world, { room, state, leverStep: step });
    return;
  }
  if (!isPlaying) return;
  if (!panel) {
    prev.state = null;
    prev.leverStep = 0;
    return;
  }

  if (step > prev.leverStep) {
    audio.playLampLever(panel.x);
  }
  prev.leverStep = step;

  if (state !== prev.state) {
    if (state === 'failing') audio.playLampsDie();
    else if (state === 'relit') audio.playLampsReturn();
    prev.state = state;
  }
}
