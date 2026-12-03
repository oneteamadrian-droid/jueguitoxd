import type { World } from '../../core/World';
import { ELITE_AFFIX_MAP } from '../../data/encounters';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import { drawBossTelegraphsAndSigils } from './bossTelegraphsLayer';
import { drawContactShadow, lerp } from './drawUtils';
import { drawAggressiveEnemy } from './enemySilhouettesLayer';

export function drawEnemies(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  pulseClock: number,
): void {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    const cfg = ENEMY_CONFIGS[e.archetype];
    const drawX = lerp(e.prevX, e.x, alpha);
    const drawY = lerp(e.prevY, e.y, alpha);

    if (e.dying) {
      const ratio = Math.max(0, e.deathTimer / e.maxDeathTimer);
      ctx.save();
      ctx.globalAlpha = ratio;
      ctx.translate(drawX, drawY);
      ctx.rotate((1 - ratio) * 2.2);
      ctx.fillStyle = '#ffffff';
      const sz = e.radius * ratio * 1.45;
      ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
      continue;
    }

    // High-visibility Telegraph visuals (Bosses use dedicated sigil telegraph layer)
    if (e.isBoss) {
      drawBossTelegraphsAndSigils(ctx, e, drawX, drawY, pulseClock);
    } else if (e.attackState === 'windup') {
      const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
      ctx.save();
      if (e.archetype === 'blinker') {
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(e.blinkTargetX, e.blinkTargetY, e.radius + 8 * (1 - progress), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle =
          e.archetype === 'sniper'
            ? '#fbbf24'
            : e.archetype === 'bulwark'
              ? '#c084fc'
              : '#f43f5e';
        ctx.lineWidth = 2.2 + progress * 2.2;
        ctx.globalAlpha = 0.5 + progress * 0.5;
        ctx.setLineDash([10, 6]);
        const lineLen = e.archetype === 'sniper' ? 600 : 220;
        ctx.beginPath();
        ctx.moveTo(drawX, drawY);
        ctx.lineTo(drawX + Math.cos(e.telegraphAngle) * lineLen, drawY + Math.sin(e.telegraphAngle) * lineLen);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // Reflex Crit counter diamond
    if (e.reflexWindowTimer > 0) {
      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = Math.min(1, e.reflexWindowTimer * 2.4);
      const rr = e.radius + 10;
      ctx.beginPath();
      ctx.moveTo(0, -rr);
      ctx.lineTo(rr, 0);
      ctx.lineTo(0, rr);
      ctx.lineTo(-rr, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Sharp motion afterimages for dashers
    for (let t = 0; t < e.trail.length; t++) {
      const tp = e.trail[t];
      const ratio = (t + 1) / e.trail.length;
      ctx.fillStyle = cfg.color;
      ctx.globalAlpha = ratio * 0.2;
      ctx.beginPath();
      ctx.moveTo(tp.x, tp.y - tp.r * 0.8);
      ctx.lineTo(tp.x + tp.r * 0.8, tp.y);
      ctx.lineTo(tp.x, tp.y + tp.r * 0.8);
      ctx.lineTo(tp.x - tp.r * 0.8, tp.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const bob = Math.sin(pulseClock * 8 + e.id) * (e.isBoss ? 2.5 : 1.6);
    const isHitFlash = e.hitFlashTimer > 0;
    const affixCfg = e.eliteAffix ? ELITE_AFFIX_MAP[e.eliteAffix] : null;
    const berserkerRaging = e.eliteAffix === 'berserker' && Boolean(e.eliteTriggered);

    ctx.save();
    ctx.translate(drawX, drawY);

    // Crisp grounded contact shadow anchoring enemy/boss to floor
    const shadowScale = 1 - bob * 0.025;
    drawContactShadow(
      ctx,
      0,
      e.radius * 0.9,
      e.radius * (e.isBoss ? 1.05 : 0.98) * shadowScale,
      e.radius * (e.isBoss ? 0.42 : 0.39) * shadowScale,
      e.isBoss ? 0.7 : 0.62,
    );

    if (e.isElite || affixCfg) {
      const auraColor = berserkerRaging ? '#ef4444' : (affixCfg?.accentColor ?? '#fbbf24');
      ctx.save();
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = berserkerRaging ? 3.2 : 2.4;
      ctx.globalAlpha = berserkerRaging ? 0.92 : 0.78;
      ctx.beginPath();
      const er = e.radius + (berserkerRaging ? 10 : 7);
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI) / 3 + pulseClock * (berserkerRaging ? 3.2 : 1.2);
        const x = Math.cos(a) * er;
        const y = Math.sin(a) * er;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    const bodyColor = isHitFlash
      ? '#ffffff'
      : berserkerRaging
        ? '#ef4444'
        : e.freezeTimer > 0
          ? '#38bdf8'
          : e.poisonTimer > 0
            ? '#a3e635'
            : cfg.color;

    ctx.save();
    ctx.translate(e.recoilKick, bob);
    ctx.scale(e.squashX, e.squashY);

    // High-contrast crisp white impact flare halo during hit-flash window
    if (isHitFlash) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 1.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawAggressiveEnemy(ctx, e, bodyColor, world.player.x - drawX, world.player.y - drawY, pulseClock, isHitFlash);
    ctx.restore();

    // Energy Shield Hex-Dome
    if (e.shield > 0) {
      const sRatio = Math.max(0.25, e.shield / Math.max(1, e.maxShield));
      ctx.fillStyle = e.shieldFlashTimer > 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = e.shieldFlashTimer > 0 ? '#ffffff' : '#38bdf8';
      ctx.lineWidth = e.isBoss ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.arc(0, bob, e.radius + 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, bob, e.radius + 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * sRatio);
      ctx.stroke();
    }

    ctx.restore();

    // Sharp crisp enemy HP bar + Elite Affix Badge
    if (!e.isBoss && (e.hp < e.maxHp || e.isElite || affixCfg)) {
      const barW = e.radius * 2.2;
      const bx = drawX - barW * 0.5;
      const by = drawY - e.radius - 14;
      ctx.fillStyle = 'rgba(5, 7, 12, 0.94)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, 6);
      ctx.fillStyle = berserkerRaging ? '#ef4444' : e.isElite ? '#fbbf24' : '#f43f5e';
      ctx.fillRect(bx, by, barW * Math.max(0, e.hp / e.maxHp), 4);

      if (affixCfg) {
        const tag = `${affixCfg.glyph} ${affixCfg.shortTag}`;
        ctx.save();
        ctx.font = '700 9px monospace';
        const tw = ctx.measureText(tag).width + 8;
        const tx = drawX - tw * 0.5;
        const ty = by - 14;
        ctx.fillStyle = 'rgba(7, 10, 18, 0.92)';
        ctx.fillRect(tx, ty, tw, 12);
        ctx.strokeStyle = affixCfg.accentColor;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(tx, ty, tw, 12);
        ctx.fillStyle = affixCfg.accentColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, drawX, ty + 6.5);
        ctx.restore();
      }
    }
  }
}
