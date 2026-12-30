/** The wounded of the connected rooms: breathing, and an arm that looks for whoever comes close. */
import type { World } from '../../core/World';
import { FIGURE_HEX } from '../../data/visualPalette';
import { getActiveWounded } from '../../systems/woundedSystem';
import { WOUNDED_RULES } from '../../data/wounded';
import { SORT_SUBLAYER, type YSortableItem } from '../depth/depth25DMetrics';
import { drawReachingArm, getBodySprite, stampSprite, type BodyCut } from '../figures/remainsArt';

export function appendWoundedYSortItem(queue: YSortableItem[], world: World, clock: number): void {
  const w = getActiveWounded(world);
  if (!w) return;
  const cloth = w.side === 'pacto' ? 'pact' : 'sahri';
  const cut: BodyCut = w.fate === 'tended' ? 'bandaged' : w.fate === 'dead' ? 'back' : 'wounded';
  const alive = w.fate === 'calling' || w.fate === 'tended';
  queue.push({
    footY: w.y + 8,
    subLayer: SORT_SUBLAYER.prop,
    stableId: 79990,
    draw: (ctx) => {
      const sprite = getBodySprite(cloth, cut);
      if (!sprite) return;
      const me = world.getLocalPlayer();
      const breath = alive ? Math.sin(clock * 2.1) * 0.022 : 0;
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.scale(w.facing, 0.88);
      ctx.save();
      ctx.scale(1, 1 + breath);
      stampSprite(ctx, sprite);
      ctx.restore();
      if (cut === 'wounded') {
        const near = w.fate === 'calling' && Math.hypot(me.x - w.x, me.y - w.y) < WOUNDED_RULES.callPx;
        const towards = Math.atan2(me.y - w.y, (me.x - w.x) * w.facing);
        drawReachingArm(ctx, cloth, near ? towards : -1.1, near ? 0.8 + Math.sin(clock * 5.2) * 0.08 : 0);
      }
      ctx.restore();
      if (w.care > 0 && w.fate === 'calling') {
        ctx.save();
        ctx.fillStyle = FIGURE_HEX.ink;
        ctx.fillRect(w.x - 17, w.y + 22, 34, 4);
        ctx.fillStyle = FIGURE_HEX.bandage;
        ctx.fillRect(w.x - 16, w.y + 23, 32 * w.care, 2);
        ctx.restore();
      }
    },
  });
}
