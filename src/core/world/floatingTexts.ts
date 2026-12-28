import { FEEL } from '../../data/feel';
import { avoidDangerHue } from '../../data/visualPalette';
import type { FloatingTextCategory, FloatingTextEntity } from '../floatingTextTypes';
import type { World } from '../World';

/** Absorbs float drift when frame deltas add up to exactly the merge window. */
const TIME_EPSILON = 1e-6;

const RECYCLE_PRIORITY: Readonly<Record<FloatingTextCategory, number>> = {
  reward: 0,
  damage: 1,
  callout: 2,
  warning: 3,
  voice: 4,
};

/** When the pool is saturated, rewards are recycled first and voices last. */
export function getFloatingTextRecyclePriority(ft: FloatingTextEntity): number {
  return RECYCLE_PRIORITY[ft.category];
}

export function createEmptyFloatingText(): FloatingTextEntity {
  return {
    active: false,
    x: 0,
    y: 0,
    vy: 0,
    text: '',
    color: '#ffffff',
    life: 0,
    maxLife: 0.75,
    scale: 1,
    category: 'damage',
    mergeAmount: 0,
    hitX: 0,
    hitY: 0,
    sinceHit: 0,
    queued: false,
    order: 0,
  };
}

/** Adds the hit to the closest total that was struck on the same spot within the merge window. */
function mergeIntoRecentHit(world: World, x: number, y: number, amount: number, color: string, scale: number): boolean {
  const cfg = FEEL.floatingText;
  let target: FloatingTextEntity | null = null;
  let best: number = cfg.mergeRadiusPx;
  world.floatingTexts.forEachActive((ft) => {
    if (ft.mergeAmount <= 0 || ft.sinceHit > cfg.mergeWindowSec + TIME_EPSILON) return;
    const dist = Math.hypot(ft.hitX - x, ft.hitY - y);
    if (dist <= best) {
      best = dist;
      target = ft;
    }
  });
  const total = target as FloatingTextEntity | null;
  if (!total) return false;
  total.mergeAmount += amount;
  total.text = String(Math.round(total.mergeAmount));
  total.x = total.hitX = x;
  total.y = total.hitY = y;
  total.sinceHit = 0;
  total.life = total.maxLife;
  if (scale >= total.scale) {
    total.scale = scale;
    total.color = color;
  }
  return true;
}

/** Makes room for a new callout, dropping the oldest waiting one if the queue is full. */
function reserveCalloutTurn(world: World): { queued: boolean; order: number } {
  let laneBusy = false;
  let waiting = 0;
  let lastOrder = 0;
  let oldest: FloatingTextEntity | null = null;
  world.floatingTexts.forEachActive((ft) => {
    if (ft.category !== 'callout') return;
    laneBusy = true;
    lastOrder = Math.max(lastOrder, ft.order);
    if (!ft.queued) return;
    waiting += 1;
    if (!oldest || ft.order < oldest.order) oldest = ft;
  });
  if (oldest && waiting >= FEEL.floatingText.maxQueuedCallouts) world.floatingTexts.release(oldest);
  return { queued: laneBusy, order: lastOrder + 1 };
}

/**
 * Shows a floating text on this machine only. `mergeAmount` is the numeric value of a non-crit hit:
 * hits that pass it are merged into one rising total; everything else stays separate.
 */
export function spawnFloatingText(
  world: World,
  x: number,
  y: number,
  text: string,
  color: string,
  category: FloatingTextCategory,
  scale = 1,
  mergeAmount = 0,
  lifeSec?: number,
): void {
  const amount = category === 'damage' ? Math.max(0, mergeAmount) : 0;
  if (amount > 0 && mergeIntoRecentHit(world, x, y, amount, color, scale)) return;

  const turn = category === 'callout' ? reserveCalloutTurn(world) : { queued: false, order: 0 };
  const ft = world.floatingTexts.acquire();
  if (!ft) return;
  const style = FEEL.floatingText.styles[category];
  ft.x = ft.hitX = x;
  ft.y = ft.hitY = y;
  ft.vy = style.vy;
  ft.text = text;
  // Rewards and callouts never hurt anyone, whatever accent colour their relic or faction carries.
  ft.color = category === 'reward' || category === 'callout' ? avoidDangerHue(color) : color;
  ft.maxLife = typeof lifeSec === 'number' && Number.isFinite(lifeSec) && lifeSec > 0 ? lifeSec : style.lifeSec;
  ft.life = ft.maxLife;
  ft.scale = Math.min(scale, style.maxScale);
  ft.category = category;
  ft.mergeAmount = amount;
  ft.sinceHit = 0;
  ft.queued = turn.queued;
  ft.order = turn.order;
}

export function updateFloatingTexts(world: World, dt: number): void {
  let laneBusy = false;
  let next: FloatingTextEntity | null = null;
  world.floatingTexts.forEachActive((ft) => {
    if (ft.queued) {
      if (!next || ft.order < next.order) next = ft;
      return;
    }
    ft.y += ft.vy * dt;
    ft.life -= dt;
    ft.sinceHit += dt;
    if (ft.life <= 0) world.floatingTexts.release(ft);
    else if (ft.category === 'callout') laneBusy = true;
  });
  const promoted = next as FloatingTextEntity | null;
  if (promoted && !laneBusy) promoted.queued = false;
}
