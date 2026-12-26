/**
 * Which enemies come from the atlas and how their animation loops. Everything else (bosses and the archetypes
 * missing from the table) is painted live by the same art functions.
 */
import type { EnemyArchetype, EnemyEntity } from '../../core/types';
import { ELEMENTAL_LIGHT_HEX, HIT_FLASH_HEX, PLAYER_THREAT_HEX } from '../../data/visualPalette';
import { drawElitePhysicalGear } from '../layers/enemyArticulatedGear';
import { drawArticulatedBody } from '../layers/enemyArticulatedLayer';
import { drawAggressiveEnemy } from '../layers/enemySilhouettesLayer';
import { drawBakedBody, type BodyPlacement } from './actorAtlas';
import { queueLiveActor } from './actorFrameQueue';
import { HEAVY_CELL, LONG_TURNING_CELL, STANDARD_CELL, TURNING_CELL, type BakedBody, type BodyCell, type BodyPart } from './bakedBody';

interface EnemyPartRow {
  /** Undefined when the whole enemy is a single picture. */
  readonly part?: BodyPart;
  readonly cell: BodyCell;
  readonly frames: number;
  readonly facings: number;
  readonly turnsWhole?: boolean;
}

interface EnemyBodyRow {
  /** Angular speed (rad/s) of the slowest motion in the art: one turn of it is one loop. */
  readonly loopRad: number;
  /** The step gets longer with speed. */
  readonly gait?: boolean;
  readonly glow: readonly string[];
  readonly parts: readonly EnemyPartRow[];
}

const upright = (frames: number, facings: number, part?: BodyPart, cell = STANDARD_CELL): EnemyPartRow => ({ part, cell, frames, facings });
const turning = (frames: number, facings: number, part?: BodyPart, cell = TURNING_CELL): EnemyPartRow => ({ part, cell, frames, facings, turnsWhole: true });
const WEAPON = turning(1, 12, 'weapon');

const RESONANTE_GLOW = [PLAYER_THREAT_HEX, ELEMENTAL_LIGHT_HEX.void];

const ENEMY_BODIES: Partial<Record<EnemyArchetype, EnemyBodyRow>> = {
  feinter: { loopRad: 11, glow: ['#ef4444'], parts: [upright(8, 1, 'body'), WEAPON, upright(1, 12, 'head')] },
  zigzag: { loopRad: 24, glow: ['#34d399'], parts: [turning(8, 8)] },
  swarmer: { loopRad: 13, glow: ['#ef4444'], parts: [upright(12, 8)] },
  bulwark: { loopRad: 7.5, glow: ['#ea580c', '#fde047'], parts: [upright(12, 1, 'body', HEAVY_CELL), WEAPON] },
  sniper: { loopRad: 8, glow: ['#ef4444', '#fef08a', '#fde047'], parts: [upright(8, 8, 'body'), WEAPON] },
  lancer: { loopRad: 14, glow: ['#e11d48', '#fef08a'], parts: [upright(8, 1, 'body'), turning(1, 12, 'weapon', LONG_TURNING_CELL)] },
  aegis_lancer: { loopRad: 12, gait: true, glow: ['#7dd3fc', '#fde047'], parts: [turning(8, 8)] },
  rift_siphon: { loopRad: 3.9, glow: ['#38bdf8', '#e879f9'], parts: [upright(16, 6)] },
  cinder_mortar: { loopRad: 9, gait: true, glow: ['#fb923c', '#fde047'], parts: [upright(8, 1, 'body'), WEAPON] },
  phase_stalker: { loopRad: 6, gait: true, glow: ['#38bdf8', '#f43f5e'], parts: [turning(12, 8)] },
  null_sentinel: { loopRad: 4.2, glow: ['#38bdf8', '#22d3ee'], parts: [upright(16, 6)] },
  volatile_husk: { loopRad: 8, gait: true, glow: ['#f59e0b', '#ef4444', '#fef08a'], parts: [upright(8, 8)] },
  resonante_repetidor: { loopRad: 6, gait: true, glow: RESONANTE_GLOW, parts: [upright(14, 2)] },
  resonante_portavoz: { loopRad: 3.4, glow: RESONANTE_GLOW, parts: [upright(14, 8)] },
};

/** Speed (world px/s) at which the art reaches its longest step. */
const FULL_GAIT_SPEED = 160;

interface EnemyPicture {
  readonly enemy: EnemyEntity;
  readonly fill: string;
  readonly speed: number;
  readonly part?: BodyPart;
}

/** The enemy as the bake sees it: no identity, and movement and look snapped to the frame. */
function paintEnemy(ctx: CanvasRenderingContext2D, { enemy, fill, speed, part }: EnemyPicture, clock: number, facing: number): void {
  const posed: EnemyEntity = {
    ...enemy,
    id: 0,
    angle: facing,
    vx: speed,
    vy: 0,
    verbState: enemy.verbState && { ...enemy.verbState, shieldFacingAngle: facing },
  };
  drawArticulatedBody(ctx, posed, fill, Math.cos(facing), Math.sin(facing), clock, false, part);
}

function describeEnemyPart(row: EnemyBodyRow, piece: EnemyPartRow, stateKey: string, fill: string): BakedBody<EnemyPicture> {
  return {
    key: `${stateKey}|${piece.part ?? ''}`,
    cell: piece.cell,
    frames: piece.frames,
    loopSec: (Math.PI * 2) / row.loopRad,
    facings: piece.facings,
    turnsWhole: piece.turnsWhole,
    glow: row.glow.includes(fill) ? row.glow.filter((color) => color !== fill) : row.glow,
    paint: paintEnemy,
  };
}

function resolveStateKey(e: EnemyEntity, fill: string, speed: number): string {
  const verb = e.verbState;
  const flags = `${e.feintFlash > 0.25 ? 'f' : ''}${(verb?.phasedTimer ?? 0) > 0 ? 'p' : ''}${(verb?.primedBlastTimer ?? 0) > 0 ? 'b' : ''}${(verb?.channelTimer ?? 0) > 0 ? 'c' : ''}`;
  return `${e.archetype}|${e.radius}|${fill}|${e.attackState}|${flags}|${speed}`;
}

/** The luring Portavoz glitches at irregular times, which no loop can hold. */
function isBakeable(e: EnemyEntity): boolean {
  return !(e.archetype === 'resonante_portavoz' && (e.verbState?.phasedTimer ?? 0) > 0);
}

/**
 * Draws the body of a living enemy at the origin of `ctx`, already squashed and moved there.
 * `fill` is its colour without the hit flash.
 */
export function drawEnemyBody(
  ctx: CanvasRenderingContext2D, e: EnemyEntity, fill: string, toPlayerX: number, toPlayerY: number,
  place: Omit<BodyPlacement, 'facing' | 'flash'>, isHitFlash: boolean,
): void {
  const row = ENEMY_BODIES[e.archetype];
  if (row && isBakeable(e)) {
    const speed = row.gait ? Math.round(Math.min(1, Math.hypot(e.vx, e.vy) / FULL_GAIT_SPEED) * 2) * 0.5 * FULL_GAIT_SPEED : 0;
    const look = Math.atan2(toPlayerY, toPlayerX);
    const heading = (e.archetype === 'aegis_lancer' ? e.verbState?.shieldFacingAngle : undefined) ?? e.angle;
    // The same body in a pack is one bake: the offset only keeps the pack out of step.
    const clock = place.clock + e.id * 0.37;
    const stateKey = resolveStateKey(e, fill, speed);
    for (const piece of row.parts) {
      const facing = piece.turnsWhole && !piece.part ? heading : look;
      const picture: EnemyPicture = { enemy: e, fill, speed, part: piece.part };
      const at = { ...place, clock, facing, flash: isHitFlash ? 1 : 0 };
      if (drawBakedBody(ctx, describeEnemyPart(row, piece, stateKey, fill), picture, e, at)) continue;
      drawArticulatedBody(ctx, e, isHitFlash ? HIT_FLASH_HEX : fill, toPlayerX, toPlayerY, clock, isHitFlash, piece.part);
    }
    drawElitePhysicalGear(ctx, e, e.radius, place.clock, isHitFlash);
    return;
  }
  drawAggressiveEnemy(ctx, e, isHitFlash ? HIT_FLASH_HEX : fill, toPlayerX, toPlayerY, place.clock, isHitFlash);
  queueLiveActor(place.x, place.y, e.radius * (e.isBoss ? 1.65 : 1.5));
}
