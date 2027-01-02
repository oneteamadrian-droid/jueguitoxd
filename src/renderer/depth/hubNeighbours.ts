/**
 * The neighbours who walk about Amarra and what they say to each other (`src/core/hub/hubRoutine.ts`). They go in the
 * Y-sorted queue with everybody else; the words go over the weather, and only from close by.
 */
import type { NeighbourId } from '../../data/amarraRoutines';
import { HUB_NPC_MAP, HUB_RESIDENT_MAP } from '../../data/hubNpcs';
import { FIGURE_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import { neighbourSpot, overheardNow, routineClock } from '../../core/hub/hubRoutine';
import { isVisitorAbroad } from '../../core/hub/hubVisitor';
import type { CityHubState } from '../../core/hub/cityHubState';
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { drawHubResidentFigure } from '../figures/hubResidents';
import type { AmarraVisualProps } from './amarraPropsLayer';
import { SORT_SUBLAYER, type YSortableItem } from './depth25DMetrics';

interface At { readonly x: number; readonly y: number }
type Memory = Pick<NarrativeMemory, 'facts' | 'fallenAllies'>;

const FOOT_Y = 13;
const NEAR_PX = 78;
/** Whole words up to the first distance, nothing past the second. */
const HEARD_PX = [130, 215] as const;
const WORDS_OVER_HEAD_PX = 74;
const WORDS_WIDTH_PX = 210;

/** Who is outside today: the five that the campaign has brought, and the people of the war who are still alive. */
export function neighboursPresent(hub: CityHubState, props: AmarraVisualProps, memory: Memory): Set<NeighbourId> {
  const out = new Set<NeighbourId>();
  if (isVisitorAbroad(hub.visitor)) return out;
  for (const npc of hub.npcs) out.add(npc.id as NeighbourId);
  out.add('mara');
  if (props.brunState === 'desk' || memory.facts.includes('act1.brun.saved')) out.add('brun');
  if (!memory.fallenAllies.includes('ilsa') && props.ilsaCheats && props.kidsHelmetJoyActive !== false) out.add('ilsa');
  if (props.postCentinela) {
    out.add('candela');
    if (props.bed7SacrificedAllyId !== 'teo' && !memory.fallenAllies.includes('teo')) out.add('teo');
  }
  return out;
}

const WALKERS: readonly NeighbourId[] = ['npc_korvus', 'npc_vex', 'npc_orin', 'npc_seren', 'npc_kael', 'teo', 'candela'];

export function appendNeighbours(queue: YSortableItem[], hub: CityHubState, props: AmarraVisualProps, memory: Memory, player: At | null, clock: number): void {
  const present = neighboursPresent(hub, props, memory);
  const now = routineClock(hub.clock, memory.facts.length);
  WALKERS.forEach((who, idx) => {
    if (!present.has(who)) return;
    const spot = neighbourSpot(who, now);
    const near = player !== null && Math.hypot(player.x - spot.x, player.y - spot.y) <= NEAR_PX;
    // Candela does not turn to whoever left her street outside.
    const turns = near && !spot.walking && !(who === 'candela' && props.candelaGreets === false);
    const facing = turns && player ? (player.x >= spot.x ? 0 : Math.PI) : spot.facing;
    const def = HUB_NPC_MAP[who];
    const name = def?.name ?? HUB_RESIDENT_MAP[who as 'teo' | 'candela'].name.split(' ')[0];
    queue.push({
      footY: spot.y + FOOT_Y,
      subLayer: SORT_SUBLAYER.actor,
      stableId: 400 + idx,
      draw: (ctx) => drawHubResidentFigure(ctx, who, spot.x, spot.y, clock + idx * 0.41, {
        facing,
        near,
        pose: spot.walking ? 'move' : 'idle',
        label: near ? (def ? name.split(' ').pop() : name) : undefined,
        withSuitcases: who === 'npc_seren' ? props.serenArrivedWithSuitcases !== false && !spot.walking : undefined,
      }),
    });
  });
}

const wrapped = new Map<string, readonly string[]>();

function wrap(ctx: CanvasRenderingContext2D, text: string): readonly string[] {
  const known = wrapped.get(text);
  if (known) return known;
  const rows: string[] = [];
  for (const word of text.split(' ')) {
    const last = rows[rows.length - 1];
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= WORDS_WIDTH_PX) rows[rows.length - 1] = `${last} ${word}`;
    else rows.push(word);
  }
  wrapped.set(text, rows);
  return rows;
}

/** Words without a box, over the head of whoever says them. */
export function drawOverheard(ctx: CanvasRenderingContext2D, hub: CityHubState, props: AmarraVisualProps, memory: Memory, player: At | null): void {
  if (!player) return;
  const lines = overheardNow(routineClock(hub.clock, memory.facts.length), neighboursPresent(hub, props, memory), memory);
  for (const line of lines) {
    const away = Math.hypot(player.x - line.x, player.y - line.y);
    const heard = Math.min(1, (HEARD_PX[1] - away) / (HEARD_PX[1] - HEARD_PX[0]));
    if (heard <= 0) continue;
    ctx.save();
    ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const rows = wrap(ctx, line.text);
    const top = line.y - WORDS_OVER_HEAD_PX - (rows.length - 1) * 14;
    for (let i = 0; i < rows.length; i++) {
      // A dark copy below holds the words over snow, fog or a lamp.
      ctx.globalAlpha = heard * line.alpha * 0.85;
      ctx.fillStyle = FIGURE_HEX.ink;
      ctx.fillText(rows[i], line.x + 1, top + i * 14 + 1);
      ctx.fillText(rows[i], line.x - 1, top + i * 14 + 1);
      ctx.globalAlpha = heard * line.alpha;
      ctx.fillStyle = UI_ROLE_HEX;
      ctx.fillText(rows[i], line.x, top + i * 14);
    }
    ctx.restore();
  }
}
