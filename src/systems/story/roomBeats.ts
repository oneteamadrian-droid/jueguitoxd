/**
 * Scenes that belong to the rooms and not to the script of an act: the trail of each act and the rooms of each route.
 * They only leave marks of the outing: nothing here is a fact for the endings.
 */
import type { World } from '../../core/World';
import { addRegionMark, hasRegionMark } from '../../core/worldRegion/regionMarks';
import { getRouteRoom } from '../../data/routeRooms';
import { HOME_SCENES, LISTENING_SCENES, LISTENING_WRONG, POSITION_HELD } from '../../data/routeRoomScenes';
import { ROOM_TRAILS } from '../../data/roomTrails';
import { addReserveAmmo } from '../ammo';
import { restedRoomMark } from '../infectionState';
import { getPlayerMedkitState, refillPlayerMedkits } from '../medkitSystem';
import { raiseRiftPressure } from '../riftPressure';
import { planRoutePiece, planTrailSpot, trailMark } from '../roomTrail';
import type { StoryBeat, StoryBeatContext } from './storyBeatTypes';
import { isStoryTalking, type StoryLine } from './storyLinePlayer';

const say = (lines: readonly string[]): readonly StoryLine[] => lines.map((text) => ({ speaker: 'narrator', text }));
const mark = (world: World, id: string): void => addRegionMark(world.runtime.worldRegion, id);
const marked = ({ world }: StoryBeatContext, id: string): boolean => hasRegionMark(world.runtime.worldRegion, id);
const giveCures = (world: World): void => world.livingPlayers().forEach((p) => refillPlayerMedkits(world, p, 1, 'supply_cache'));

/** Of the whole squad, whoever has most gives one. */
function spendCure(world: World): void {
  const [giver] = [...world.livingPlayers()].map((p) => getPlayerMedkitState(world, p)).sort((a, b) => b.charges - a.charges);
  if (giver && giver.charges > 0) giver.charges -= 1;
}
const hasCure = (world: World): boolean => world.livingPlayers().some((p) => getPlayerMedkitState(world, p).charges > 0);

const trails = ROOM_TRAILS.flatMap((trail): StoryBeat[] => [
  ...trail.scenes.map((scene, i): StoryBeat => ({
    id: trailMark(trail, i), sectorId: scene.sectorId, at: { exact: (s) => planTrailSpot(trail.regionId, s) },
    ready: (ctx) => ctx.sectorCalm, done: (ctx) => marked(ctx, trailMark(trail, i)),
    collect: { label: scene.label, run: (world) => { mark(world, trailMark(trail, i)); return say(scene.lines); } },
  })),
  {
    id: trailMark(trail, 3), sectorId: trail.last.sectorId, at: { exact: (s) => planTrailSpot(trail.regionId, s) },
    ready: (ctx) => ctx.sectorCalm, done: (ctx) => marked(ctx, trailMark(trail, 3)),
    knock: {
      label: trail.last.label,
      run: (world) => {
        const known = trail.scenes.every((_, i) => hasRegionMark(world.runtime.worldRegion, trailMark(trail, i)));
        mark(world, trailMark(trail, 3));
        world.bus.emit('wallKnock', { x: world.player.x });
        if (known) giveCures(world);
        return say(known ? trail.last.known : trail.last.lines);
      },
    },
  },
]);

const said = (id: string, sectorId: string, lines: readonly string[]): StoryBeat => ({
  id, sectorId, done: (ctx) => marked(ctx, id), ready: (ctx) => !isStoryTalking(ctx.world), auto: (world) => { mark(world, id); return say(lines); },
});

const positions = ['ruta2_linea', 'ruta3_linea', 'ruta4_linea', 'ruta5_linea'].map((sectorId): StoryBeat => ({
  id: `${sectorId}:cajas`, sectorId, ready: (ctx) => ctx.sectorCalm, done: (ctx) => marked(ctx, `${sectorId}:cajas`),
  auto: (world) => {
    mark(world, `${sectorId}:cajas`);
    for (const p of world.livingPlayers()) for (const calibre of ['light', 'heavy', 'explosive'] as const) addReserveAmmo(world, p, calibre, 9999);
    return say(POSITION_HELD);
  },
}));

const homes = HOME_SCENES.flatMap(({ sectorId, arrival, note, leave, take }): StoryBeat[] => {
  const chosen = `${sectorId}:hecho`;
  return [
    said(`${sectorId}:llegada`, sectorId, arrival),
    {
      id: `${sectorId}:nota`, sectorId, at: { exact: planRoutePiece }, done: (ctx) => marked(ctx, `${sectorId}:nota`),
      collect: { label: note.label, run: (world) => { mark(world, `${sectorId}:nota`); return say(note.lines); } },
    },
    {
      id: chosen, sectorId, at: { fx: 0.5, fy: 0.6 }, ready: (ctx) => marked(ctx, `${sectorId}:nota`), done: (ctx) => marked(ctx, chosen),
      choices: [
        {
          id: 'leave', label: leave.label, locked: ({ world }) => (hasCure(world) ? null : 'no os queda ninguna'),
          run: (world) => {
            mark(world, chosen);
            mark(world, `${sectorId}:deja`);
            spendCure(world);
            const doors = world.runtime.worldRegion!.unlockedShortcuts;
            if (!doors.includes(leave.opens)) doors.push(leave.opens);
            return say(leave.lines);
          },
        },
        { id: 'take', label: take.label, run: (world) => { mark(world, chosen); giveCures(world); return say(take.lines); } },
      ],
    },
  ];
});

const listenings = LISTENING_SCENES.flatMap((scene): StoryBeat[] => {
  const { sectorId } = scene;
  const over = `${sectorId}:hecho`;
  return [
    said(`${sectorId}:voz`, sectorId, scene.voice),
    {
      id: `${sectorId}:pista`, sectorId, at: { exact: planRoutePiece }, done: (ctx) => marked(ctx, `${sectorId}:pista`),
      collect: { label: scene.clue.label, run: (world) => { mark(world, `${sectorId}:pista`); return say(scene.clue.lines); } },
    },
    {
      id: over, sectorId, at: { fx: 0.5, fy: 0.62 }, done: (ctx) => marked(ctx, over),
      ready: (ctx) => marked(ctx, `${sectorId}:pista`) && !isStoryTalking(ctx.world),
      choices: scene.memories.map((label, i) => ({
        id: `m${i}`, label,
        run: (world: World) => {
          mark(world, over);
          if (i !== scene.own) {
            raiseRiftPressure(world);
            return say(LISTENING_WRONG);
          }
          for (const [next] of getRouteRoom(sectorId)?.from ?? []) mark(world, restedRoomMark(next));
          mark(world, `${sectorId}:descansa`);
          return say(scene.right);
        },
      })),
    },
  ];
});

export const ROOM_BEATS: readonly StoryBeat[] = [...trails, ...positions, ...homes, ...listenings];
