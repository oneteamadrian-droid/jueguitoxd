/** Whoever calls on the radio, in the room they call from (`systems/radioVoices.ts`): where they were caught, and their set. */
import type { World } from '../../core/World';
import type { WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { PROP_GLOW_HEX } from '../../data/visualPalette';
import { getReduceMotionPreference } from '../../systems/atmosphereAndCamera';
import { getSignalHere, planVoiceSpot, type VoiceSignal } from '../../systems/radioVoices';
import { SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { CALLER_PLACES, CALLER_SET, isCallerPlace, type CallerSetState } from '../figures/props/callerProps';
import { getBodySprite, stampSprite } from '../figures/remainsArt';
import { drawSurvivor, type SurvivorId } from '../figures/survivorFigures';
import { drawRegionProp } from './regionPropDraw';

const ID = 79970;

/** How each one is with their place: some are under it, some inside, one at the table. */
interface Seat {
  readonly dx: number;
  readonly dy: number;
  readonly mirrored?: boolean;
  /** The place goes over them. */
  readonly under?: boolean;
  /** Not seen until it is opened. */
  readonly inside?: boolean;
}
const FRONT: Seat = { dx: 0, dy: 6 };
const SEATS: Readonly<Partial<Record<SurvivorId, Seat>>> = {
  lorenzo: { dx: -14, dy: -6, under: true },
  adela: { dx: 0, dy: 6, inside: true },
  pilar: { dx: -2, dy: -20, under: true },
  anselmo: { dx: 58, dy: -30, mirrored: true },
};

/** Whoever was still waiting when you came in stays on their feet until you leave. */
const waiting = new WeakMap<World, string>();

function setOf(s: VoiceSignal): CallerSetState {
  if (s.end === 'silenced') return 'broken';
  return s.end === 'saved' || s.end === 'kept' || s.end === 'rested' || s.end === 'wrong' ? 'off' : 'on';
}

function drawSet(ctx: CanvasRenderingContext2D, state: CallerSetState, x: number, y: number, clock: number): void {
  drawRegionProp(ctx, CALLER_SET, { state }, state, x, y);
  if (state !== 'on') return;
  ctx.save();
  const glow = ctx.createRadialGradient(x + 5, y - 5, 0.5, x + 5, y - 5, 15);
  glow.addColorStop(0, PROP_GLOW_HEX.flame);
  glow.addColorStop(1, `${PROP_GLOW_HEX.flame}00`);
  ctx.globalAlpha = 0.3 + (getReduceMotionPreference() ? 0 : 0.16 * Math.sin(clock * 2.4));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x + 5, y - 5, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBody(ctx: CanvasRenderingContext2D, x: number, y: number, cloth: 'pact' | 'sahri', cut: 'back' | 'clean' | 'bandaged'): void {
  const sprite = getBodySprite(cloth, cut);
  if (!sprite) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.88);
  stampSprite(ctx, sprite);
  ctx.restore();
}

export function appendCallerYSortItems(queue: YSortableItem[], world: World, sector: WorldSectorIR, clock: number): void {
  const s = getSignalHere(world);
  const at = s ? planVoiceSpot(sector) : null;
  if (!s || !at) return;
  const { id, breath } = s.voice;
  const { x, y } = at;
  const cloth = breath === 'sahri' ? 'sahri' : 'pact';
  const visit = `${sector.id}:${world.runtime.worldRegion?.layoutSeed}:${id}`;
  if (s.role === 'dead') {
    queue.push({ footY: y + 4, subLayer: SORT_SUBLAYER.prop, stableId: ID, draw: (ctx) => { drawBody(ctx, x, y, cloth, 'back'); drawSet(ctx, setOf(s), x + 6, y + 3, clock); } });
    return;
  }
  if (!isCallerPlace(id)) return;
  const open = s.end === 'saved';
  if (s.end === null) waiting.set(world, visit);
  const isHere = s.end === null || (open && waiting.get(world) === visit);
  const seat = SEATS[id] ?? FRONT;
  const placeY = y - 18;
  queue.push({ footY: placeY, subLayer: SORT_SUBLAYER.solid, stableId: ID, draw: (ctx) => {
    const paintPlace = (): void => drawRegionProp(ctx, CALLER_PLACES[id], { open }, open ? 'o' : 'c', x, placeY);
    const paintSeated = (): void => { if (s.end === null && !seat.inside) drawSurvivor(ctx, id, x + seat.dx, y + seat.dy, clock, { seated: true, mirrored: seat.mirrored }); };
    if (seat.under) { paintSeated(); paintPlace(); } else { paintPlace(); paintSeated(); }
    if (s.end === 'kept') drawBody(ctx, x, y + 4, cloth, 'bandaged');
    drawSet(ctx, setOf(s), x - 30, y + 14, clock);
  } });
  if (open && isHere) queue.push({ footY: y + 12, subLayer: SORT_SUBLAYER.actor, stableId: ID + 1, draw: (ctx) => drawSurvivor(ctx, id, x + 4, y + 12, clock) });
}
