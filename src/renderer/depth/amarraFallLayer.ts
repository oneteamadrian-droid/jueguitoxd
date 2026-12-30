/** Draws how Amarra falls (`core/hub/hubVisitor.ts`): the sixth bed, the passage of the north house and who comes out. */
import type { CityHubState } from '../../core/hub/cityHubState';
import { isVisitorAbroad, NORTH_PASSAGE, resolveAmarraFall, SIXTH_BED, VISITOR_RULES, type HubVisitor } from '../../core/hub/hubVisitor';
import type { NarrativeMemory } from '../../core/narrative/narrativeMemory';
import { getReducedViolencePreference } from '../../systems/screenClarity';
import { drawFigure } from '../atlas/figureBodies';
import type { FigurePose } from '../figures/figurePose';
import { levantadoLookKey, wrapLevantadoFigure } from '../figures/levantadoOverlay';
import { AEGIS_LANCER_BARE } from '../figures/noiseSoldiers';
import { NORTH_PASSAGE_DOOR } from '../figures/props/amarraFallProps';
import { BEATING_SHEET } from '../figures/props/infectedProps';
import { drawRegionProp } from '../layers/regionPropDraw';
import type { AmarraVisualProps } from './amarraPropsLayer';
import { drawAnchoredShadow, SORT_SUBLAYER, type YSortableItem } from './depth25DMetrics';

const VISITOR_ACTOR = { id: 'amarra_visitor' };
const VISITOR_PHASE = 2;

/** While he is out there is nobody in the squares and the windows are dark. */
export function withVisitor(props: AmarraVisualProps, hub: CityHubState): AmarraVisualProps {
  if (!isVisitorAbroad(hub.visitor)) return props;
  return { ...props, kidsHelmetJoyActive: false, postCentinela: false, ilsaSquareState: 'absent', brunState: props.brunState === 'desk' ? 'absent' : props.brunState, quarterState: 'default' };
}

/** On the floor pass, over the beds and the house. */
export function drawAmarraFall(ctx: CanvasRenderingContext2D, hub: CityHubState, memory: Pick<NarrativeMemory, 'facts'>, clock: number): void {
  const stage = resolveAmarraFall(hub.evolutionTier, memory);
  const covered = getReducedViolencePreference();
  const phase = hub.visitor?.phase;
  const inBed = phase === 'lying' || phase === 'still' || (!hub.visitor && stage === 'lay_down');
  if (stage === 'beating_bed' || inBed) {
    // Once he is still the clock stops, and with it the double beat.
    const beats = stage === 'beating_bed' || phase === 'lying';
    ctx.save();
    ctx.translate(SIXTH_BED.x, SIXTH_BED.y);
    ctx.scale(0.52, 0.62);
    drawRegionProp(ctx, BEATING_SHEET, { covered, variant: 0 }, covered ? '0c' : '0', 0, 4, beats ? clock : 0.5);
    ctx.restore();
  }
  if (stage === 'calm' || stage === 'beating_bed') return;
  const open = phase ? phase !== 'waiting' && phase !== 'pounding' : stage !== 'nailed_passage';
  const pounded = phase === 'pounding';
  drawRegionProp(ctx, NORTH_PASSAGE_DOOR, { open, pounded, covered }, `${open ? 'o' : 'n'}${pounded ? 'p' : ''}${covered ? 'c' : ''}`, NORTH_PASSAGE.x, NORTH_PASSAGE.y + 2, pounded ? clock : 0);
}

function drawVisitor(ctx: CanvasRenderingContext2D, v: HubVisitor, clock: number): void {
  const covered = getReducedViolencePreference();
  const figure = wrapLevantadoFigure(AEGIS_LANCER_BARE, 'pacto', VISITOR_PHASE);
  const pose: FigurePose = v.phase === 'down' ? 'fall' : 'move';
  if (v.phase !== 'down') drawAnchoredShadow(ctx, v.x, v.y + 14, 17, 6, 0, 0.72);
  ctx.save();
  ctx.translate(v.x, v.y);
  drawFigure(ctx, {
    figure, look: { base: null, originFaction: 'pacto', gesture: 'none', phase: VISITOR_PHASE, covered },
    lookKey: levantadoLookKey('pacto', AEGIS_LANCER_BARE.id, 'none', VISITOR_PHASE, covered),
    actor: VISITOR_ACTOR, state: { pose, clock: v.phase === 'down' ? Math.min(v.timer, 0.99) : clock * 0.6 }, facing: 0,
    radius: VISITOR_RULES.radius, x: v.x, y: v.y, scaleX: 1, scaleY: 1, flash: v.hitFlash > 0 ? 1 : 0,
  });
  ctx.restore();
}

export function appendVisitorYSortItem(queue: YSortableItem[], hub: CityHubState, clock: number): void {
  const v = hub.visitor;
  if (!v || (v.phase !== 'walking' && v.phase !== 'down')) return;
  queue.push({ footY: v.y + 14, subLayer: SORT_SUBLAYER.actor, stableId: 397, draw: (ctx) => drawVisitor(ctx, v, clock) });
}
