/** What the decision about the furnace does to the light of Amarra: three streets without any, or all of them pale. */
import type { CityHubState, HubLightAnchor } from '../../core/hub/cityHubState';
import type { World } from '../../core/World';
import { ACT2_FIRE_DECISION_OPTIONS } from '../../data/act2Scenes';
import type { FurnaceFate } from '../../data/furnace';
import { PROP_GLOW_HEX, PROP_HEX } from '../../data/visualPalette';
import { getForgeWhisper } from '../../systems/furnace';

const NIGHT_HEX = '#05070c';
const FORGE_LIGHT = 1;
/** The streets that go dark, in this order: each with its lamp and the middle of its hull. */
const STREETS = [
  { light: 2, x: 1108, y: 372 },
  { light: 3, x: 300, y: 640 },
  { light: 4, x: 1010, y: 640 },
] as const;
const DARK_REACH = 310;
const DARK_FLAT = 0.66;
/** What the neighbours light with, while there is something left to burn. */
const CANDLES = [[-86, 34], [-20, 58], [74, 20]] as const;

const darkStreets = (fate: FurnaceFate | null) => STREETS.slice(0, fate ? ACT2_FIRE_DECISION_OPTIONS[fate].darkAmarraStreets : 0);

const known = new Map<string, readonly HubLightAnchor[]>();

/** The lamps of the square as they are now. Same order and same length: whoever draws them counts on it. */
export function hubLightsFor(hub: CityHubState, fate: FurnaceFate | null): readonly HubLightAnchor[] {
  if (fate === null || fate === 'burning') return hub.lights;
  let lights = known.get(fate);
  if (!lights) {
    const out = new Set<number>(darkStreets(fate).map((s) => s.light));
    lights = hub.lights.map((l, i) => {
      if (fate === 'rekindled') return i === 0 ? l : { ...l, color: PROP_GLOW_HEX.brine, intensity: l.intensity * 0.86 };
      return out.has(i) || i === FORGE_LIGHT ? { ...l, intensity: 0 } : l;
    });
    known.set(fate, lights);
  }
  return lights;
}

/** Colour of a lit window, or null where nobody has light. */
export function hubWindowGlow(x: number, fate: FurnaceFate | null, hub: Pick<CityHubState, 'width'>): string | null {
  if (fate === 'doused') return Math.abs(x - hub.width / 2) < 250 ? PROP_GLOW_HEX.flame : null;
  return fate === 'rekindled' ? PROP_GLOW_HEX.brine : PROP_GLOW_HEX.flame;
}

/** Over everything that stands in those streets, people included. */
export function drawDarkStreets(ctx: CanvasRenderingContext2D, fate: FurnaceFate | null, clock: number): void {
  for (const { x, y } of darkStreets(fate)) {
    ctx.save();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, DARK_FLAT);
    const night = ctx.createRadialGradient(0, 0, 60, 0, 0, DARK_REACH);
    night.addColorStop(0, `${NIGHT_HEX}a8`);
    night.addColorStop(0.6, `${NIGHT_HEX}8c`);
    night.addColorStop(1, `${NIGHT_HEX}00`);
    ctx.fillStyle = night;
    ctx.fillRect(-DARK_REACH, -DARK_REACH, DARK_REACH * 2, DARK_REACH * 2);
    ctx.restore();
    CANDLES.forEach(([dx, dy], i) => {
      const cx = x + dx;
      const cy = y + dy;
      const glow = ctx.createRadialGradient(cx, cy - 4, 1, cx, cy - 4, 38);
      glow.addColorStop(0, PROP_GLOW_HEX.flame);
      glow.addColorStop(1, `${PROP_GLOW_HEX.flame}00`);
      ctx.globalAlpha = 0.3 + 0.05 * Math.sin(clock * 3 + i * 2 + x);
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 38, cy - 42, 76, 76);
      ctx.globalAlpha = 1;
      ctx.fillStyle = PROP_HEX.paper;
      ctx.fillRect(cx - 1.4, cy - 3, 2.8, 6);
      ctx.fillStyle = PROP_GLOW_HEX.flameCore;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 5.4, 1.3, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }
}

/** What whoever stands still by the forge makes out in it. */
export function drawForgeWhisper(ctx: CanvasRenderingContext2D, world: World, hub: CityHubState): void {
  const heard = getForgeWhisper(world);
  const forge = hub.stations.find((s) => s.id === 'blacksmith_forge');
  if (!heard || !forge) return;
  ctx.save();
  ctx.globalAlpha = heard.strength * 0.72;
  ctx.fillStyle = PROP_GLOW_HEX.flameCore;
  ctx.font = 'italic 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(heard.word, forge.x - 26 + ((heard.index * 37) % 58) - 29, forge.y - 84 - ((heard.index * 17) % 26));
  ctx.restore();
}
