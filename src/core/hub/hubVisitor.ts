/**
 * Amarra falls slowly (`docs/design/DIRECCION.md`). After Act 1 a man dies in the sixth bed and goes on beating. After
 * Act 2 they have moved him to the passage of the north house and nailed it shut. After Act 4 he comes out, once in the
 * whole campaign, and walks back to his bed: lying down was the last thing he did. He touches nobody. The player can
 * bring him down or let him pass. Pure headless TypeScript; the guest only draws what the host sends.
 */
import { emitCombatPresentationFx } from '../net/combatPresentationFx';
import { hasStoryFact, recordStoryFact } from '../narrative/storyFacts';
import type { NarrativeMemory } from '../narrative/narrativeMemory';
import type { World } from '../World';
import type { CityHubState } from './cityHubState';

export type AmarraFallStage = 'calm' | 'beating_bed' | 'nailed_passage' | 'passage_open' | 'lay_down' | 'shot_down';
export type HubVisitorPhase = 'waiting' | 'pounding' | 'walking' | 'lying' | 'still' | 'down';

export interface HubVisitor {
  phase: HubVisitorPhase;
  x: number;
  y: number;
  /** Of the current phase, in seconds. */
  timer: number;
  /** Next point of the way. */
  leg: number;
  hp: number;
  hitFlash: number;
}

export const HUB_VISITOR_PHASES: readonly HubVisitorPhase[] = ['waiting', 'pounding', 'walking', 'lying', 'still', 'down'];
export const NORTH_PASSAGE = { x: 850, y: 82 } as const;
export const SIXTH_BED = { x: 1223, y: 240 } as const;

/** Round the locker and the mast, to the side of the bed. */
const WAY: readonly (readonly [number, number])[] = [[868, 108], [905, 236], [1120, 302], [1212, 262]];
export const VISITOR_RULES = { waitSec: 5, poundSec: 5, poundEverySec: 1.3, speed: 36, lyingSec: 6, radius: 19, hp: 190 } as const;

export function resolveAmarraFall(actsDone: number, memory: Pick<NarrativeMemory, 'facts'>): AmarraFallStage {
  if (hasStoryFact(memory, 'amarra.visitor.finished')) return 'shot_down';
  if (hasStoryFact(memory, 'amarra.visitor.rested')) return 'lay_down';
  if (hasStoryFact(memory, 'amarra.visitor.came')) return 'passage_open';
  if (actsDone >= 2) return 'nailed_passage';
  return actsDone >= 1 ? 'beating_bed' : 'calm';
}

/** He comes the first time somebody returns with Act 4 behind them. */
export function createHubVisitor(actsDone: number, memory: Pick<NarrativeMemory, 'facts'>): HubVisitor | null {
  if (actsDone < 4 || resolveAmarraFall(actsDone, memory) !== 'nailed_passage') return null;
  return { phase: 'waiting', x: NORTH_PASSAGE.x, y: NORTH_PASSAGE.y, timer: 0, leg: 0, hp: VISITOR_RULES.hp, hitFlash: 0 };
}

/** People are indoors and there is no music. */
export function isVisitorAbroad(visitor: HubVisitor | null | undefined): boolean {
  return visitor?.phase === 'pounding' || visitor?.phase === 'walking' || visitor?.phase === 'lying';
}

function enter(visitor: HubVisitor, phase: HubVisitorPhase): void {
  visitor.phase = phase;
  visitor.timer = 0;
}

/** True when the blow lands on him. */
export function hitHubVisitor(world: World, hub: CityHubState, damage: number): boolean {
  const v = hub.visitor;
  if (!v || world.netRole === 'client' || (v.phase !== 'walking' && v.phase !== 'lying') || damage <= 0) return false;
  v.hp -= damage;
  v.hitFlash = 0.12;
  if (v.hp <= 0) {
    enter(v, 'down');
    recordStoryFact(world, 'amarra.visitor.finished');
    emitCombatPresentationFx(world, { type: 'levantado_fall', x: v.x, y: v.y, radius: VISITOR_RULES.radius });
  }
  return true;
}

export function isOnHubVisitor(hub: CityHubState, x: number, y: number, reach: number): boolean {
  const v = hub.visitor;
  return Boolean(v) && (v!.phase === 'walking' || v!.phase === 'lying') && Math.hypot(x - v!.x, y - v!.y) <= reach + VISITOR_RULES.radius;
}

/** Host/solo tick. */
export function updateHubVisitor(world: World, hub: CityHubState, dt: number): void {
  const v = hub.visitor;
  if (!v || world.netRole === 'client' || dt <= 0) return;
  const before = v.timer;
  v.timer += dt;
  v.hitFlash = Math.max(0, v.hitFlash - dt);
  if (v.phase === 'waiting') {
    if (v.timer >= VISITOR_RULES.waitSec) enter(v, 'pounding');
    return;
  }
  if (v.phase === 'pounding') {
    const every = VISITOR_RULES.poundEverySec;
    if (before === 0 || Math.floor(before / every) !== Math.floor(v.timer / every)) {
      emitCombatPresentationFx(world, { type: 'levantado_rise', x: v.x, y: v.y, radius: VISITOR_RULES.radius });
    }
    if (v.timer >= VISITOR_RULES.poundSec) {
      enter(v, 'walking');
      // Written as he comes out: leaving in the middle does not bring him back.
      recordStoryFact(world, 'amarra.visitor.came');
    }
    return;
  }
  if (v.phase === 'walking') {
    const [tx, ty] = WAY[v.leg];
    const away = Math.hypot(tx - v.x, ty - v.y);
    const step = VISITOR_RULES.speed * dt;
    if (away > step) {
      v.x += ((tx - v.x) / away) * step;
      v.y += ((ty - v.y) / away) * step;
      return;
    }
    v.x = tx;
    v.y = ty;
    v.leg++;
    if (v.leg >= WAY.length) {
      v.leg = WAY.length - 1;
      v.x = SIXTH_BED.x;
      v.y = SIXTH_BED.y;
      enter(v, 'lying');
    }
    return;
  }
  if (v.phase === 'lying' && v.timer >= VISITOR_RULES.lyingSec) {
    enter(v, 'still');
    recordStoryFact(world, 'amarra.visitor.rested');
  }
}

/** `[phase, x, y, timer in tenths, flash]` */
export function packHubVisitor(v: HubVisitor | null | undefined): number[] | undefined {
  return v ? [HUB_VISITOR_PHASES.indexOf(v.phase), Math.round(v.x), Math.round(v.y), Math.round(v.timer * 10), v.hitFlash > 0 ? 1 : 0] : undefined;
}

export function unpackHubVisitor(wire: readonly number[] | undefined): HubVisitor | null {
  const phase = Array.isArray(wire) && wire.length >= 5 && wire.every(Number.isFinite) ? HUB_VISITOR_PHASES[wire[0]] : undefined;
  if (!wire || !phase) return null;
  return { phase, x: wire[1], y: wire[2], timer: wire[3] / 10, leg: 0, hp: 1, hitFlash: wire[4] ? 0.12 : 0 };
}

const BED_LINES: Readonly<Record<AmarraFallStage, readonly string[]>> = {
  calm: ['Seis catres alineados bajo lámpara cálida. Mara revisa las gasas en silencio.'],
  beating_bed: ['La sexta cama está tapada hasta arriba. Debajo, algo late dos veces.', 'Mara: «Murió anoche. Aquí la Grieta llega floja y no puede con él. Todavía.»'],
  nailed_passage: ['La sexta cama está vacía y nadie ha cambiado la sábana.', 'Mara: «Lo pasamos al pasillo de la casa norte. Anoche clavamos la puerta.»'],
  passage_open: ['La sexta cama está vacía. Hay barro hasta la puerta.', 'Mara: «Vino a acostarse y no lo dejamos. Eso es lo que pasó.»'],
  lay_down: ['La sexta cama está tapada. Ya no late.', 'Mara: «Volvió a acostarse. Era lo último que había hecho.»'],
  shot_down: ['La sexta cama tiene la sábana limpia.', 'Mara: «Solo quería acostarse. Usted no tenía por qué saberlo.»'],
};

export function getSixthBedLines(stage: AmarraFallStage): readonly string[] {
  return BED_LINES[stage];
}
