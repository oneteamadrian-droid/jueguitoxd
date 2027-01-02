/** Scenes of the three places between acts. What they decide is a fact; what already happened is a mark of the outing. */
import { recordStoryFact, type StoryFactId } from '../../core/narrative/storyFacts';
import type { World } from '../../core/World';
import { interludeDoneFact } from '../../core/worldRegion/interludeRegions';
import { addRegionMark, hasRegionMark } from '../../core/worldRegion/regionMarks';
import { CAL_SCENE, DIQUES_SCENE, POZO_SCENE } from '../../data/interludeScenes';
import { INTERLUDES, SLUICE_COLS, type InterludeRegionId } from '../../data/interludes';
import { BRINE_OVER_MARK, canShutSluice, getSluices, shutSluice } from '../brineFlight';
import { CAL_MARKS, dressInterludeRoom, POZO_DARK_MARK } from '../interludeRules';
import { resetPozoWitnesses, tickPozoWitnesses } from '../pozoWitnesses';
import { getActiveWorldRegion } from '../worldRegionRuntime';
import { requestInterludeExit } from './interludeExit';
import type { ActStoryScript, StoryAnchor, StoryBeat, StoryBeatContext } from './storyBeatTypes';
import { isStoryTalking, type StoryLine } from './storyLinePlayer';

const NO_LINES: readonly StoryLine[] = [];
const marked = ({ world }: StoryBeatContext, mark: string): boolean => hasRegionMark(world.runtime.worldRegion, mark);
const mark = (world: World, id: string): void => addRegionMark(world.runtime.worldRegion, id);

/** Said on its own the first time somebody walks in. */
const said = (id: string, sectorId: string, lines: readonly StoryLine[], ready?: StoryBeat['ready']): StoryBeat => ({
  id, sectorId, ready, done: (ctx) => marked(ctx, id), auto: (world) => { mark(world, id); return lines; },
});
/** Something to read, by standing beside it. */
const read = (id: string, sectorId: string, at: StoryAnchor, what: { readonly label: string; readonly lines: readonly StoryLine[] }, ready?: StoryBeat['ready']): StoryBeat => ({
  id, sectorId, at, ready, done: (ctx) => marked(ctx, id), collect: { label: what.label, run: (world) => { mark(world, id); return what.lines; } },
});
const calm = (ctx: StoryBeatContext): boolean => ctx.sectorCalm;

function onward(regionId: InterludeRegionId, sectorId: string, at: StoryAnchor, label: string, ready: (ctx: StoryBeatContext) => boolean, before?: (world: World, ctx: StoryBeatContext) => void): StoryBeat {
  let seen: StoryBeatContext | null = null;
  return {
    id: `${regionId}:onward`, sectorId, at, answeredBy: 'road', done: () => false,
    ready: (ctx) => { seen = ctx; return ready(ctx) && !isStoryTalking(ctx.world); },
    choices: [{
      id: 'go', label, run: (world) => {
        if (seen) before?.(world, seen);
        recordStoryFact(world, interludeDoneFact(regionId));
        requestInterludeExit(world);
      },
    }],
  };
}

const script = (regionId: InterludeRegionId, beats: readonly StoryBeat[], onTick?: ActStoryScript['onTick']): ActStoryScript => ({
  actId: INTERLUDES.find((d) => d.id === regionId)!.beforeActId, isRegion: (id) => id === regionId, emittedLines: () => NO_LINES, beats, onTick,
});

// ---------------------------------------------------------------- Los Diques

const anyOf = (...facts: readonly StoryFactId[]) => (ctx: StoryBeatContext): boolean => facts.some((f) => ctx.has(f));
const stoneAnswered = anyOf('inter.diques.named', 'inter.diques.blank');

const winch = (index: number): StoryBeat => ({
  id: `winch_${index + 1}`,
  sectorId: 'diques_l4_compuertas',
  at: { spot: (sector) => getSluices(sector)[index].winch },
  done: ({ world }) => world.runtime.brine?.phase === 'over' || Boolean((world.runtime.brine?.used ?? 0) & (1 << index)),
  ready: ({ world }) => world.runtime.brine?.phase === 'running',
  choices: [{
    id: 'drop', label: DIQUES_SCENE.winch,
    locked: ({ world }) => (canShutSluice(world, getActiveWorldRegion(world)!.sector, index) ? null : 'todavía no'),
    run: (world) => shutSluice(world, getActiveWorldRegion(world)!.sector, index),
  }],
});

export const DIQUES_SCRIPT = script('interlude_diques', [
  said('diques:llegada', 'diques_r1_caseta', DIQUES_SCENE.arrival),
  read('diques:cuaderno', 'diques_r1_caseta', { fx: 0.75, fy: 0.3 }, DIQUES_SCENE.logbook),
  read('diques:piedra', 'diques_l1_monumento', { fx: 0.5, fy: 0.36 }, DIQUES_SCENE.stone),
  read('diques:camisas', 'diques_l2_lavanderia', { fx: 0.8, fy: 0.5 }, DIQUES_SCENE.shirts, calm),
  read('diques:parte', 'diques_l3_casco', { fx: 0.5, fy: 0.42 }, DIQUES_SCENE.report, calm),
  {
    id: 'stone', sectorId: 'diques_l1_monumento', at: { fx: 0.5, fy: 0.36 }, opening: DIQUES_SCENE.decision,
    done: stoneAnswered, ready: (ctx) => marked(ctx, 'diques:camisas') && marked(ctx, 'diques:piedra'),
    choices: [
      { id: 'named', label: DIQUES_SCENE.named.label, run: (world) => { recordStoryFact(world, 'inter.diques.named'); return DIQUES_SCENE.named.lines; } },
      { id: 'blank', label: DIQUES_SCENE.blank.label, run: (world) => { recordStoryFact(world, 'inter.diques.blank'); return DIQUES_SCENE.blank.lines; } },
    ],
  },
  ...SLUICE_COLS.map((_, i) => winch(i)),
  onward('interlude_diques', 'diques_l4_compuertas', { fx: 0.93, fy: 0.5 }, DIQUES_SCENE.onward, (ctx) => marked(ctx, BRINE_OVER_MARK), (world, ctx) => {
    if (!stoneAnswered(ctx)) recordStoryFact(world, 'inter.diques.blank');
  }),
]);

// ---------------------------------------------------------------- Puerto Cal

const PLAZA = 'cal_l4_plaza';
/** Seconds without a vote before the town decides it was a no. */
const SILENT_VOTE_SEC = 45;
const CLAP_GAP_SEC = 0.34;
interface CalNight { clapsLeft: number; nextIn: number; waited: number }
const nights = new WeakMap<World, CalNight>();
const nightOf = (world: World): CalNight => {
  let n = nights.get(world);
  if (!n) nights.set(world, (n = { clapsLeft: 0, nextIn: 0, waited: 0 }));
  return n;
};
const clap = (world: World, times: number): void => void Object.assign(nightOf(world), { clapsLeft: times, nextIn: 0.6 });
const voted = (ctx: StoryBeatContext): boolean => marked(ctx, CAL_MARKS.secondVote);

function vote(world: World, fact: 'inter.cal.fausta' | 'inter.cal.eladio' | 'inter.cal.nobody'): void {
  recordStoryFact(world, fact);
  mark(world, fact === 'inter.cal.nobody' ? CAL_MARKS.dark : CAL_MARKS.lit);
  mark(world, CAL_MARKS.secondVote);
  if (fact !== 'inter.cal.nobody') clap(world, 1);
  dressInterludeRoom(world, PLAZA, world.runtime.worldRegion!);
}

function tickCal(ctx: StoryBeatContext, dt: number): void {
  if (ctx.sectorId !== PLAZA) return;
  const { world } = ctx;
  const n = nightOf(world);
  if (n.clapsLeft > 0) {
    n.nextIn -= dt;
    if (n.nextIn <= 0) {
      n.clapsLeft -= 1;
      // Each one from another window.
      n.nextIn = CLAP_GAP_SEC + ((n.clapsLeft * 7) % 5) * 0.09;
      world.bus.emit('calClap', { x: world.room.width * (0.12 + ((n.clapsLeft * 37) % 76) / 100) });
    }
  }
  if (voted(ctx) || !ctx.cleared('cal_l4_noche_2') || isStoryTalking(world)) n.waited = 0;
  else n.waited += dt;
}

export const CAL_SCRIPT = script('interlude_cal', [
  said('cal:llegada', 'cal_r1_apeadero', CAL_SCENE.arrival),
  read('cal:cartel', 'cal_r1_apeadero', { fx: 0.4, fy: 0.25 }, CAL_SCENE.poster),
  {
    id: 'cal:mesa', answeredBy: 'anyone', sectorId: 'cal_r1_apeadero', at: { fx: 0.72, fy: 0.75 }, ready: (ctx) => marked(ctx, 'cal:cartel'), done: (ctx) => marked(ctx, 'cal:mesa'),
    knock: { label: CAL_SCENE.table.label, run: (world) => { mark(world, 'cal:mesa'); world.bus.emit('wallKnock', { x: world.room.width }); return CAL_SCENE.table.lines; } },
  },
  read('cal:atril', 'cal_l2_cafe', { fx: 0.5, fy: 0.35 }, CAL_SCENE.stand),
  read('cal:pared', 'cal_l3_casas', { fx: 0.25, fy: 0.25 }, CAL_SCENE.wall),
  read('cal:lista', 'cal_l3_casas', { fx: 0.75, fy: 0.75 }, CAL_SCENE.ledger),
  said('cal:plaza', PLAZA, CAL_SCENE.square),
  {
    id: 'cal:primera', sectorId: PLAZA, ready: (ctx) => ctx.cleared('cal_l4_noche_1') && !isStoryTalking(ctx.world), done: (ctx) => marked(ctx, 'cal:primera'),
    auto: (world) => { mark(world, 'cal:primera'); clap(world, 14); return CAL_SCENE.firstVote; },
  },
  {
    // The second night starts when the last clap has been heard.
    id: 'cal:sigue', sectorId: PLAZA, done: (ctx) => marked(ctx, CAL_MARKS.firstVote),
    ready: (ctx) => marked(ctx, 'cal:primera') && nightOf(ctx.world).clapsLeft === 0 && !isStoryTalking(ctx.world),
    auto: (world) => mark(world, CAL_MARKS.firstVote),
  },
  {
    id: 'cal:segunda', sectorId: PLAZA, ready: (ctx) => ctx.cleared('cal_l4_noche_2') && !isStoryTalking(ctx.world), done: (ctx) => marked(ctx, 'cal:segunda'),
    auto: (world) => { mark(world, 'cal:segunda'); clap(world, 18); return CAL_SCENE.secondVote; },
  },
  {
    id: 'cal:calla', sectorId: PLAZA, done: voted, ready: (ctx) => marked(ctx, 'cal:segunda') && nightOf(ctx.world).waited >= SILENT_VOTE_SEC,
    auto: (world) => { vote(world, 'inter.cal.nobody'); return CAL_SCENE.silent; },
  },
  {
    id: 'vote', sectorId: PLAZA, at: { fx: 0.5, fy: 0.5 }, done: voted, ready: (ctx) => marked(ctx, 'cal:segunda') && !isStoryTalking(ctx.world),
    knock: { label: CAL_SCENE.nobody.label, run: (world) => { vote(world, 'inter.cal.nobody'); world.bus.emit('wallKnock', { x: world.player.x }); return CAL_SCENE.nobody.lines; } },
    choices: [
      { id: 'fausta', label: CAL_SCENE.fausta.label, run: (world) => { vote(world, 'inter.cal.fausta'); return CAL_SCENE.fausta.lines; } },
      { id: 'eladio', label: CAL_SCENE.eladio.label, run: (world) => { vote(world, 'inter.cal.eladio'); return CAL_SCENE.eladio.lines; } },
    ],
  },
  {
    id: 'cal:amanece', sectorId: PLAZA, ready: (ctx) => ctx.cleared('cal_l4_noche_3') && !isStoryTalking(ctx.world), done: (ctx) => marked(ctx, 'cal:amanece'),
    auto: (world) => { mark(world, 'cal:amanece'); dressInterludeRoom(world, PLAZA, world.runtime.worldRegion!); return CAL_SCENE.morning; },
  },
  onward('interlude_cal', PLAZA, { fx: 0.85, fy: 0.5 }, CAL_SCENE.onward, (ctx) => marked(ctx, 'cal:amanece')),
], tickCal);

// ---------------------------------------------------------------- Pozo Once

const MACHINE = 'pozo_l4_maquina';
const lampAnswered = (ctx: StoryBeatContext): boolean => marked(ctx, 'pozo:decidido');

function tickPozo(ctx: StoryBeatContext, dt: number): void {
  if (ctx.sectorId === 'pozo_l2_osario') tickPozoWitnesses(ctx.world, dt);
  else resetPozoWitnesses(ctx.world);
  if (ctx.sectorId === 'pozo_r1_bocamina' || marked(ctx, 'pozo:disparo')) return;
  ctx.world.projectiles.forEachActive((p) => { if (p.owner === 'player') mark(ctx.world, 'pozo:disparo'); });
}

export const POZO_SCRIPT = script('interlude_pozo', [
  said('pozo:llegada', 'pozo_r1_bocamina', POZO_SCENE.arrival),
  read('pozo:fichas', 'pozo_r1_bocamina', { fx: 0.6, fy: 0.2 }, POZO_SCENE.tokens),
  said('pozo:galeria', 'pozo_l1_galeria', POZO_SCENE.gallery),
  read('pozo:pico', 'pozo_l1_galeria', { fx: 0.62, fy: 0.5 }, POZO_SCENE.pick),
  said('pozo:osario', 'pozo_l2_osario', POZO_SCENE.ossuary),
  {
    id: 'pozo:callan', done: (ctx) => marked(ctx, 'pozo:callan'), ready: (ctx) => marked(ctx, 'pozo:disparo'),
    auto: (world) => { mark(world, 'pozo:callan'); recordStoryFact(world, 'inter.pozo.shot'); return POZO_SCENE.shot; },
  },
  read('pozo:hueco', 'pozo_l3_cuerdas', { fx: 0.5, fy: 0.5 }, POZO_SCENE.socket),
  {
    id: 'lamp', sectorId: MACHINE, at: { fx: 0.5, fy: 0.36 }, opening: POZO_SCENE.machine, done: lampAnswered,
    choices: [
      { id: 'returned', label: POZO_SCENE.returned.label, run: (world) => { mark(world, 'pozo:decidido'); mark(world, POZO_DARK_MARK); recordStoryFact(world, 'inter.pozo.returned'); return POZO_SCENE.returned.lines; } },
      { id: 'kept', label: POZO_SCENE.kept.label, run: (world) => { mark(world, 'pozo:decidido'); recordStoryFact(world, 'inter.pozo.kept'); return POZO_SCENE.kept.lines; } },
    ],
  },
  onward('interlude_pozo', MACHINE, { fx: 0.85, fy: 0.5 }, POZO_SCENE.onward, lampAnswered),
], tickPozo);

export const INTERLUDE_SCRIPTS: readonly ActStoryScript[] = [DIQUES_SCRIPT, CAL_SCRIPT, POZO_SCRIPT];
