/** Everybody who can be in La Mesa at the end, painted with the figure each one already has in the game. */
import type { World } from '../../core/World';
import type { EchoNameId } from '../../data/echoNames';
import type { EndingActor } from '../../systems/endings/endingState';
import { FOOT_RATIO } from '../atlas/compactActor';
import { drawFigure, type Figure } from '../atlas/figureBodies';
import { drawAnchoredShadow } from '../depth/depth25DMetrics';
import { drawNadirFigure } from '../figures/act2CastBodies';
import { drawAnhelFigure } from '../figures/act3CastBodies';
import { drawGoranLealFigure } from '../figures/act4CastBodies';
import { drawMargaSolerFigure } from '../figures/act5CastBodies';
import { personLook } from '../figures/allyFigures';
import { ALLY_FIGURES } from '../figures/allyRoster';
import { ABYSS_ARCHITECT_FIGURE } from '../figures/bosses/hostBosses';
import { BRUN } from '../figures/brunFigure';
import type { FigurePose } from '../figures/figurePose';
import { drawHubResidentFigure } from '../figures/hubResidents';
import { MAREA_ORILLERO } from '../figures/mareaSoldiers';
import { LIA_FIGURE, REPETIDOR_NAME } from '../figures/nameFigures';
import { REYES_FIGURE } from '../figures/reyesFigure';
import { YHARA_FIGURE } from '../figures/yharaFigure';
import { drawDouble } from './followerLayer';

/** Different heads: from afar the hair is what tells them apart. */
const NAME_HEADS: readonly EchoNameId[] = ['rosa_uran', 'tomas_beltran', 'nuria_paz', 'elias_moncada', 'vera_lund', 'sami_orta', 'lia_estevez'];
const STEP_CYCLE_PX = 116;

type Paint = (ctx: CanvasRenderingContext2D, world: World, a: EndingActor, i: number, pose: FigurePose, clock: number) => void;

/** Stands at the origin. */
function put<K>(ctx: CanvasRenderingContext2D, a: EndingActor, figure: Figure<K>, look: K, lookKey: string, pose: FigurePose, clock: number, scale = 1): void {
  const { radius } = figure;
  drawAnchoredShadow(ctx, 0, radius * FOOT_RATIO, radius, radius * 0.38, 0, 0.66);
  drawFigure(ctx, { figure, look, lookKey, actor: a, state: { pose, clock }, facing: a.facing, radius, x: a.x, y: a.y, scaleX: scale, scaleY: scale, flash: 0 });
}

const VOSS_SCALE = 0.62;

const PEOPLE: Readonly<Record<EndingActor['id'], Paint>> = {
  ilsa: (ctx, _w, a, _i, pose, clock) => put(ctx, a, ALLY_FIGURES.ilsa, personLook('ilsa', false), '', pose, clock),
  teo: (ctx, _w, a, _i, pose, clock) => put(ctx, a, ALLY_FIGURES.teo, personLook('teo', false), '', pose, clock),
  brun: (ctx, _w, a, _i, pose, clock) => put(ctx, a, BRUN, { home: true }, '1', pose, clock),
  yhara: (ctx, _w, a, _i, pose, clock) => put(ctx, a, YHARA_FIGURE, { kneeling: false, armed: false }, '00', pose, clock),
  sahri: (ctx, _w, a, _i, pose, clock) => put(ctx, a, MAREA_ORILLERO, { rank: 'orillero' }, 'orillero', pose, clock),
  reyes: (ctx, _w, a, _i, pose, clock) => put(ctx, a, REYES_FIGURE, null as never, '', pose, clock),
  lia: (ctx, _w, a, _i, pose, clock) => put(ctx, a, LIA_FIGURE, null, '', pose, clock),
  voss: (ctx, _w, a, _i, pose, clock) => put(ctx, a, ABYSS_ARCHITECT_FIGURE, { phase: 1 }, 'boss:abyss_architect:p1', pose, clock, VOSS_SCALE),
  name: (ctx, _w, a, i, pose, clock) => {
    const name = NAME_HEADS[i % NAME_HEADS.length];
    put(ctx, a, REPETIDOR_NAME, { name }, name, pose, clock);
  },
  nadir: (ctx, _w, a, _i, pose, clock) => drawNadirFigure(ctx, 0, 0, clock, { facing: a.facing, pose, rangefinderUp: false }),
  anhel: (ctx, _w, a, _i, pose, clock) => drawAnhelFigure(ctx, 0, 0, clock, { facing: a.facing, pose, lanternLit: true }),
  leal: (ctx, _w, a, _i, pose, clock) => drawGoranLealFigure(ctx, 0, 0, clock, { facing: a.facing, pose }),
  marga: (ctx, _w, a, _i, pose, clock) => drawMargaSolerFigure(ctx, 0, 0, clock, { facing: a.facing, pose, doorwayGuard: false }),
  kael: (ctx, _w, a, _i, pose, clock) => drawHubResidentFigure(ctx, 'npc_kael', 0, 0, clock, { facing: a.facing, pose }),
  mara: (ctx, _w, a, _i, pose, clock) => drawHubResidentFigure(ctx, 'mara', 0, 0, clock, { facing: a.facing, pose }),
  mila: (ctx, _w, a, _i, pose, clock) => drawHubResidentFigure(ctx, 'mila', 0, 0, clock, { facing: a.facing, pose }),
  candela: (ctx, _w, a, _i, pose, clock) => drawHubResidentFigure(ctx, 'candela', 0, 0, clock, { facing: a.facing, pose }),
  veyra: (ctx, _w, a, i, pose, clock) => PEOPLE.sahri(ctx, _w, a, i, pose, clock),
  echo: (ctx, world, a) => drawDouble(ctx, world, { x: 0, y: a.seated ? 6 : 0, facing: a.facing, shown: 1, walkDistance: a.walked, moving: a.moving, striking: false, weapon: world.player.activeWeapon, actor: a }),
};

export function drawEndingPerson(ctx: CanvasRenderingContext2D, world: World, a: EndingActor, i: number, x: number, y: number, clock: number): void {
  const pose: FigurePose = a.dead ? 'rest' : a.down ? 'fall' : a.shot > 0 ? 'strike' : a.moving ? 'move' : 'idle';
  ctx.save();
  ctx.translate(x, y);
  PEOPLE[a.id](ctx, world, a, i, pose, a.moving ? (a.walked / STEP_CYCLE_PX) * 0.5 : a.down || a.dead ? 1 : clock);
  ctx.restore();
}
