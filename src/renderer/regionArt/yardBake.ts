/**
 * Ground, openings and walls of every room of the connected maps, baked once per room: in colour, in relief for the
 * lamps, and in light for what burns by itself. What stands on the ground is drawn apart (`yardObjectsLayer.ts`).
 */
import type { WorldRegionRuntimeState, WorldSectorIR } from '../../core/worldRegion/worldRegionTypes';
import { getSectorInfection } from '../../systems/infectionState';
import { paintFloorMarks } from './floorMarks';
import { paintInfectedGround } from './infectedGround';
import { paintPatioWear, paintWagonTrench } from './patioArt';
import { paintGround } from './roomGround';
import { resolveRoomLook } from './roomLook';
import { paintOpenings } from './roomPits';
import { createPainter, type Channel } from './yardPainter';
import { paintSigns, paintWalls } from './yardWalls';

export function paintRoom(ctx: CanvasRenderingContext2D, sector: WorldSectorIR, channel: Channel, state: WorldRegionRuntimeState | null): void {
  const p = createPainter(ctx, sector, resolveRoomLook(sector), channel, state);
  paintGround(p);
  if (channel !== 'glow') paintFloorMarks(p);
  paintInfectedGround(p, getSectorInfection(sector).phase);
  if (p.yard) {
    if (channel === 'color') paintPatioWear(p, p.yard);
    if (channel !== 'glow') paintWagonTrench(p);
  } else paintOpenings(p);
  paintWalls(p);
  if (channel === 'color') paintSigns(p);
}

interface BakedChannel {
  key: string;
  canvas: HTMLCanvasElement | null;
}

const baked: Record<'normal' | 'glow', BakedChannel> = { normal: { key: '', canvas: null }, glow: { key: '', canvas: null } };

/** Relief or light of the whole room, or null without a DOM. Baked again when a hidden wall falls. */
export function getRoomChannel(sector: WorldSectorIR, state: WorldRegionRuntimeState, channel: 'normal' | 'glow'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const slot = baked[channel];
  const key = `${sector.id}:${sector.layoutKey ?? ''}:${state.openedSecretCellsBySector?.[sector.id]?.length ?? 0}`;
  if (slot.key === key) return slot.canvas;
  const canvas = document.createElement('canvas');
  canvas.width = sector.widthPx;
  canvas.height = sector.heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paintRoom(ctx, sector, channel, state);
  slot.key = key;
  slot.canvas = canvas;
  return canvas;
}

export function clearRoomChannels(): void {
  baked.normal = { key: '', canvas: null };
  baked.glow = { key: '', canvas: null };
}
