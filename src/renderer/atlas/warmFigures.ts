/**
 * Bakes ahead: one picture of every body while nobody fights, so a new room has something to show for each; the wave that is already announced on the floor and the poses of whoever is in the room, one picture
 * in each frame that had nothing else to bake. Presentation only: it reads the spawn list and changes nothing.
 */
import type { EnemyArchetype } from '../../core/types';
import type { World } from '../../core/World';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import type { FigurePose } from '../figures/figurePose';
import { NOISE_FIGURES } from '../figures/noiseRoster';
import { canWarmActors } from './actorAtlas';
import { warmFigure } from './figureBodies';

/** In the order they are needed. Falls and hits are short and rare: they wait for their turn. */
const POSES: readonly FigurePose[] = ['move', 'charge', 'strike', 'idle'];
const ROSTER = Object.keys(NOISE_FIGURES) as EnemyArchetype[];
const FACINGS = [0.3, Math.PI - 0.3] as const;
const AT = { x: 0, y: 0, scaleX: 1, scaleY: 1, flash: 0 } as const;

/** Archetypes that were complete in this room: nothing to look for until it changes. */
/** Have the single picture of their strike baked: enough to stand in for any other pose. */
const known = new Set<EnemyArchetype>();
const ready = new Set<EnemyArchetype>();
let readyRoom = '';

function warmArchetype(archetype: EnemyArchetype, poses: readonly FigurePose[]): boolean {
  const figure = NOISE_FIGURES[archetype];
  if (!figure) return false;
  for (const pose of poses) {
    for (const facing of FACINGS) {
      if (warmFigure({ ...AT, figure, look: null, lookKey: '', actor: figure, facing, radius: ENEMY_CONFIGS[archetype].radius }, pose)) return true;
    }
  }
  return false;
}

export function warmRoomFigures(world: World): void {
  if (!canWarmActors()) return;
  const room = `${world.seed}|${world.room.roomNumber}`;
  if (room !== readyRoom) {
    ready.clear();
    readyRoom = room;
  }
  const visit = (archetype: EnemyArchetype): boolean => {
    if (ready.has(archetype)) return false;
    if (warmArchetype(archetype, POSES)) return true;
    ready.add(archetype);
    return false;
  };
  for (const spawn of world.encounter.pendingWaveTelegraphs ?? []) if (visit(spawn.archetype)) return;
  for (const e of world.enemies) if (!e.dying && visit(e.archetype)) return;
  if (world.enemies.length === 0) warmRoster();
}

/** For the quiet moments: the hub and a cleared room. */
export function warmRoster(): void {
  if (!canWarmActors()) return;
  for (const archetype of ROSTER) {
    if (known.has(archetype)) continue;
    if (warmArchetype(archetype, ['strike'])) return;
    known.add(archetype);
  }
}
