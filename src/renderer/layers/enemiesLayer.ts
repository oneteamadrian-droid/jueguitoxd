import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { ELEMENTAL_LIGHT_HEX, FIGURE_HEX } from '../../data/visualPalette';
import { FEEL } from '../../data/feel';
import { ELITE_AFFIX_MAP } from '../../data/encounters';
import { isHiddenInDark } from '../../data/stalkRoom';
import { computeWaverSignalAlpha, computeWaverSignalJitterX } from '../../core/narrative/echoNamesCues';
import { ENEMY_CONFIGS } from '../../entities/Enemy';
import { evaluateRiftDoubleBeat } from '../../systems/activeReload';
import { isLevantado } from '../../systems/corpseRising';
import { isEchoWavering } from '../../systems/echoWavering';
import { getTruceEmbraceSec, isTruceHeld } from '../../systems/truceState';
import { isEnemySurrendered } from '../../systems/mareaMorale';
import { ACTIVE_ELITE_AFFIX_MAP } from '../../systems/enemyAI/eliteActiveAffixes';
import { getHudMode } from '../../systems/screenClarity';
import { drawEnemyBody, drawFallingEnemy, enemyTopPx, resolveEnemyFigure, restingFill } from '../atlas/enemyBodies';
import { FOOT_RATIO } from '../atlas/compactActor';
import { computeEnemyVisualZ, drawAnchoredShadow } from '../depth/depth25DMetrics';
import { drawBossPhaseDome } from './bossTelegraphsLayer';
import { INK, lerp } from './drawUtils';
import { drawActiveEliteAffixOverlay } from './enemyArticulatedTactical';
import {
  drawFallenEchoCharges,
  drawFallenEchoIlsaPulse,
  drawFallenEchoNameplate,
  drawFallenEchoRimOverlay,
} from './fallenEchoLayer';
import { bendForTruce, drawTruceGesture } from './truceLayer';
import { bendForSurrender, drawMareaRankOverlay } from './mareaRankLayer';

export function drawSingleEnemy(
  ctx: CanvasRenderingContext2D,
  world: World,
  e: EnemyEntity,
  alpha: number,
  pulseClock: number,
  frozenForHitstop = false,
): void {
  const cfg = ENEMY_CONFIGS[e.archetype];
  const effAlpha = frozenForHitstop ? 0 : alpha;
  const effClock = frozenForHitstop ? 0 : pulseClock;
  const drawX = lerp(e.prevX, e.x, effAlpha);
  const drawY = lerp(e.prevY, e.y, effAlpha);

  if (e.dying) {
    if (drawFallingEnemy(ctx, e, drawX, drawY, world.player.x - drawX, world.player.y - drawY)) return;
    const ratio = Math.max(0, e.deathTimer / e.maxDeathTimer);
    ctx.save();
    ctx.globalAlpha = ratio;
    ctx.translate(drawX, drawY);
    ctx.rotate((1 - ratio) * 2.2);
    ctx.fillStyle = '#f5f1e6';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    const sz = e.radius * ratio * 1.45;
    ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
    ctx.strokeRect(-sz * 0.5, -sz * 0.5, sz, sz);
    ctx.restore();
    return;
  }

    if (e.isBoss) drawBossPhaseDome(ctx, e, drawX, drawY, pulseClock);

    // Live active elite affix overlays (tether lines, overcharge shield cone, suppressor charge, hunter target)
    drawActiveEliteAffixOverlay(ctx, world, e, drawX, drawY, pulseClock);

    const painted = resolveEnemyFigure(e, effClock) !== null;
    const lurkAlpha = e.lurk ? e.lurk.shown : 1;
    // Sharp comic motion afterimages for dashers
    for (let t = 0; t < e.trail.length; t++) {
      const tp = e.trail[t];
      const ratio = (t + 1) / e.trail.length;
      ctx.fillStyle = painted ? FIGURE_HEX.noiseSteel : cfg.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = ratio * 0.24 * lurkAlpha;
      ctx.beginPath();
      ctx.moveTo(tp.x, tp.y - tp.r * 0.8);
      ctx.lineTo(tp.x + tp.r * 0.8, tp.y);
      ctx.lineTo(tp.x, tp.y + tp.r * 0.8);
      ctx.lineTo(tp.x - tp.r * 0.8, tp.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const visualZ = computeEnemyVisualZ(e, effClock);
    const bob = -visualZ;
    const solidWhiteThreshold = Math.max(0, FEEL.hitFlash.enemySec - FEEL.hitFlash.enemySolidWhiteSec);
    const isHitFlash = e.hitFlashTimer > solidWhiteThreshold;
    const isHitFlashTail = !isHitFlash && e.hitFlashTimer > 0;
    const isFractured = (e.fractureTimer ?? 0) > 0;
    const isExposed = (e.verbState?.exposedTimer ?? 0) > 0;
    const affixCfg = e.eliteAffix ? ELITE_AFFIX_MAP[e.eliteAffix] : null;
    const activeAffixCfg = e.activeAffix ? ACTIVE_ELITE_AFFIX_MAP[e.activeAffix] : null;
    const berserkerRaging = e.eliteAffix === 'berserker' && Boolean(e.eliteTriggered);

    ctx.save();
    ctx.translate(drawX, drawY);

    // Grounded 2.5D contact shadow scaling dynamically with visual Z (leap / hover / phase lift)
    ctx.save();
    ctx.globalAlpha = lurkAlpha;
    drawAnchoredShadow(
      ctx,
      0,
      e.radius * 0.9,
      e.radius * (e.isBoss ? 1.08 : painted ? 1.3 : 1.02),
      e.radius * (e.isBoss ? 0.44 : painted ? 0.46 : 0.4),
      visualZ,
      e.isBoss ? 0.8 : 0.72,
    );
    ctx.restore();

    if (e.isElite || affixCfg) {
      const auraColor = berserkerRaging ? '#d92638' : (affixCfg?.accentColor ?? '#c9973e');
      ctx.save();
      ctx.globalAlpha = (berserkerRaging ? 0.85 : 0.5) * lurkAlpha;
      ctx.strokeStyle = auraColor;
      ctx.lineWidth = berserkerRaging ? 2 : 1.4;
      ctx.beginPath();
      ctx.ellipse(0, e.radius * 0.9, e.radius * 1.4, e.radius * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawFallenEchoRimOverlay(ctx, world, e, effClock, isHitFlash);

    const bodyColor = berserkerRaging
      ? painted ? ELEMENTAL_LIGHT_HEX.burn : '#d92638'
      : isExposed
        ? '#38bdf8'
        : isFractured
          ? '#f59e0b'
          : e.freezeTimer > 0
            ? '#2ea893'
            : e.poisonTimer > 0
              ? '#b8cc2e'
              : restingFill(e);

    const isWavering = isEchoWavering(e);
    const bodyX = e.recoilKick + (isWavering ? computeWaverSignalJitterX(e.id, effClock) : 0);
    ctx.save();
    if (isWavering) ctx.globalAlpha = computeWaverSignalAlpha(e.id, effClock);
    if (e.truceHold) ctx.globalAlpha = e.truceHold.fade;
    if (e.lurk && !e.dying) ctx.globalAlpha = e.lurk.shown;
    ctx.translate(bodyX, bob);
    // The chest of a Levantado swells in two knocks: nobody is breathing in there.
    const swell = isLevantado(e) ? 1 + evaluateRiftDoubleBeat(effClock + e.id * 0.37) * 0.09 : 1;
    const scaleX = e.squashX * swell;
    ctx.scale(scaleX, e.squashY);

    // Distinct Fractured / Exposed vulnerability outline & subtle tint
    if (!isHitFlash && (isFractured || isExposed)) {
      ctx.save();
      const ringR = e.radius + 4.5;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      if (isFractured) ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = isExposed ? '#fde047' : '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Solid white 60ms impact flash ring + crisp tail diamond
    if (!painted && (isHitFlash || isHitFlashTail)) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = isHitFlash ? 3.0 : 1.8;
      const fr = e.radius * (isHitFlash ? 1.28 : 1.16);
      ctx.beginPath();
      ctx.moveTo(0, -fr);
      ctx.lineTo(fr, 0);
      ctx.lineTo(0, fr);
      ctx.lineTo(-fr, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    const footPx = e.radius * FOOT_RATIO;
    const bent = bendForTruce(ctx, e, footPx) * bendForSurrender(ctx, e, footPx);
    const place = { x: drawX + bodyX, y: drawY + bob + footPx * (1 - bent) * e.squashY, scaleX, scaleY: e.squashY * bent, clock: effClock };
    const topPx = enemyTopPx(e);
    drawEnemyBody(ctx, e, bodyColor, world.player.x - drawX, world.player.y - drawY, place, isHitFlash);
    drawTruceGesture(ctx, e, topPx, footPx, getTruceEmbraceSec(world));
    drawMareaRankOverlay(ctx, e, topPx, footPx, effClock, isHitFlash);
    ctx.restore();

    drawFallenEchoIlsaPulse(ctx, world, e);

    // Embedded Stinger bone-crystal needles visibly sticking into target until Supercombine
    if (e.stingerStacks > 0) {
      const count = Math.min(6, e.stingerStacks);
      const glow = 0.75 + 0.25 * Math.sin(pulseClock * 18);
      ctx.save();
      ctx.globalAlpha = glow * lurkAlpha;
      for (let s = 0; s < count; s++) {
        const sa = -0.8 + s * 0.45 + (e.id % 3) * 0.25;
        ctx.save();
        ctx.rotate(sa);
        ctx.fillStyle = '#e879f9';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(e.radius * 0.5, -2.4);
        ctx.lineTo(e.radius + 11, 0);
        ctx.lineTo(e.radius * 0.5, 2.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Faceted polygonal energy shield dome (ink-cased)
    if (e.shield > 0) {
      const sRatio = Math.max(0.25, e.shield / Math.max(1, e.maxShield));
      const sr = e.radius + 7;
      ctx.beginPath();
      for (let s = 0; s < 6; s++) {
        const a = (s * Math.PI) / 3 + Math.PI / 6;
        const sx = Math.cos(a) * sr;
        const sy = bob + Math.sin(a) * sr;
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fillStyle = e.shieldFlashTimer > 0 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(229, 223, 210, 0.1)';
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = e.isBoss ? 5 : 4;
      ctx.stroke();
      ctx.strokeStyle = e.shieldFlashTimer > 0 ? '#ffffff' : '#dad5c7';
      ctx.lineWidth = e.isBoss ? 2.6 : 2;
      ctx.stroke();

      ctx.strokeStyle = '#2ea893';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, bob, sr + 2, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * sRatio);
      ctx.stroke();
    }

    ctx.restore();

    // Crisp brutalist enemy HP bar + Y2K Elite Affix Tag(s) + Fallen Echo Nameplate
    if (!e.isBoss && !isTruceHeld(e) && !isEnemySurrendered(e) && (!e.lurk || e.lurk.shown >= 1) && (e.hp < e.maxHp || e.isElite || affixCfg || activeAffixCfg || e.fallenEchoAllyId)) {
      const barW = e.radius * 2.2;
      const bx = drawX - barW * 0.5;
      const by = drawY - enemyTopPx(e) - (painted ? 10 : 15);
      ctx.fillStyle = INK;
      ctx.fillRect(bx - 1.5, by - 1.5, barW + 3, 7);
      ctx.fillStyle = '#1b1d24';
      ctx.fillRect(bx, by, barW, 4);
      ctx.fillStyle = berserkerRaging ? '#d92638' : e.isElite ? '#c9973e' : '#d92638';
      ctx.fillRect(bx, by, barW * Math.max(0, e.hp / e.maxHp), 4);

      // Written badges belong to the full HUD; the ring at its feet already says that it is an elite
      const hasAffixBadges = getHudMode() === 'full' && Boolean(affixCfg || activeAffixCfg);
      if (hasAffixBadges) {
        const parts: string[] = [];
        if (activeAffixCfg) parts.push(`${activeAffixCfg.glyph}${activeAffixCfg.shortTag}`);
        if (affixCfg) parts.push(`${affixCfg.glyph}${affixCfg.shortTag}`);
        const tag = parts.join('·');
        const pillColor = activeAffixCfg?.accentColor ?? affixCfg?.accentColor ?? '#c9973e';
        ctx.save();
        ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
        const tw = ctx.measureText(tag).width + 8;
        const tx = drawX - tw * 0.5;
        const ty = by - 15;
        ctx.fillStyle = INK;
        ctx.fillRect(tx + 2, ty + 2, tw, 12);
        ctx.fillStyle = '#0e1015';
        ctx.fillRect(tx, ty, tw, 12);
        ctx.strokeStyle = pillColor;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(tx, ty, tw, 12);
        ctx.fillStyle = pillColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, drawX, ty + 6.5);
        ctx.restore();
      }

      drawFallenEchoNameplate(ctx, world, e, drawX, by, hasAffixBadges, effClock);
    }
}

export function drawEnemies(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  pulseClock: number,
): void {
  drawFallenEchoCharges(ctx, world, pulseClock);
  for (let i = 0; i < world.enemies.length; i++) {
    if (isHiddenInDark(world.enemies[i])) continue;
    drawSingleEnemy(ctx, world, world.enemies[i], alpha, pulseClock);
  }
}
