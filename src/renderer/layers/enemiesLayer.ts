import type { EnemyEntity } from '../../core/types';
import type { World } from '../../core/World';
import { FEEL } from '../../data/feel';
import { ELITE_AFFIX_MAP } from '../../data/encounters';
import { getPalette } from '../../data/visualPalette';
import { ACTIVE_ELITE_AFFIX_MAP } from '../../systems/enemyAI/eliteActiveAffixes';
import { getEnemySquadOrder } from '../../systems/enemyAI/squadTacticsBrain';
import { computeEnemyVisualZ, drawAnchoredShadow } from '../depth/depth25DMetrics';
import {
  BLUEPRINT_WORLD_VOID,
  drawBlueprintDangerCircle,
  drawBlueprintDangerLine,
  hexToRgba,
} from './blueprintStylePrimitives';
import { drawBossTelegraphsAndSigils } from './bossTelegraphsLayer';
import { lerp } from './drawUtils';
import { drawActiveEliteAffixOverlay } from './enemyArticulatedTactical';
import { drawAggressiveEnemy } from './enemySilhouettesLayer';
import { drawCrosshairBrackets, drawRitualSigil } from './sigilArt';

export function drawSingleEnemy(
  ctx: CanvasRenderingContext2D,
  world: World,
  e: EnemyEntity,
  alpha: number,
  pulseClock: number,
  frozenForHitstop = false,
): void {
  const pal = getPalette(world.room.biomeId);
  const effAlpha = frozenForHitstop ? 0 : alpha;
  const effClock = frozenForHitstop ? 0 : pulseClock;
  const drawX = lerp(e.prevX, e.x, effAlpha);
  const drawY = lerp(e.prevY, e.y, effAlpha);

  if (e.dying) {
    const ratio = Math.max(0, e.deathTimer / e.maxDeathTimer);
    ctx.save();
    ctx.globalAlpha = ratio;
    ctx.translate(drawX, drawY);
    ctx.rotate((1 - ratio) * 2.2);
    ctx.fillStyle = hexToRgba(pal.construct, 0.22);
    ctx.strokeStyle = pal.construct;
    ctx.lineWidth = 1.8;
    const sz = e.radius * ratio * 1.45;
    ctx.fillRect(-sz * 0.5, -sz * 0.5, sz, sz);
    ctx.strokeRect(-sz * 0.5, -sz * 0.5, sz, sz);
    ctx.restore();
    return;
  }

    // Architect Blueprint danger telegraphs (blazing #fff6b8, zero thick INK borders)
    if (e.isBoss) {
      drawBossTelegraphsAndSigils(ctx, e, drawX, drawY, pulseClock);
    } else if (e.attackState === 'windup') {
      const progress = 1 - Math.max(0, e.attackTimer / Math.max(0.01, e.telegraphDuration));
      ctx.save();
      if (e.archetype === 'blinker') {
        drawRitualSigil(ctx, e.blinkTargetX, e.blinkTargetY, e.radius + 9 * (1 - progress), pulseClock * 2, pal.danger, 1);
      } else {
        const heavy = Boolean(e.isHeavyTelegraph);
        const lineLen = e.archetype === 'sniper' ? 620 : e.archetype === 'lancer' ? 320 : e.archetype === 'aegis_warden' ? 132 : 220;
        const tx = drawX + Math.cos(e.telegraphAngle) * lineLen;
        const ty = drawY + Math.sin(e.telegraphAngle) * lineLen;
        if (e.archetype === 'aegis_warden') {
          drawBlueprintDangerCircle(ctx, drawX, drawY, lineLen, world.room.biomeId, progress, heavy);
        } else {
          drawBlueprintDangerLine(ctx, drawX, drawY, tx, ty, world.room.biomeId, progress, heavy);
          if (heavy) {
            drawRitualSigil(ctx, drawX, drawY, e.radius + 14 + progress * 8, pulseClock * 3.2, pal.danger, 1);
          }
        }
      }
      ctx.restore();
    }

    // Live active elite affix overlays (tether lines, overcharge shield cone, suppressor charge, hunter target)
    drawActiveEliteAffixOverlay(ctx, world, e, drawX, drawY, pulseClock);

    // Subtle diegetic squad-tactics readability cues (cover/peek, tank escort, exit-cut pincer)
    const sqOrder = !e.isBoss ? getEnemySquadOrder(world, e.id) : undefined;
    if (sqOrder) {
      ctx.save();
      if (sqOrder.coverState === 'sheltered' || sqOrder.coverState === 'peeking') {
        const coverCol = sqOrder.coverState === 'peeking' ? '#fbbf24' : '#38bdf8';
        ctx.globalAlpha = 0.65;
        ctx.strokeStyle = coverCol;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(drawX, drawY, e.radius + 6, e.angle - 0.7, e.angle + 0.7);
        ctx.stroke();
      } else if (sqOrder.cutExitActive) {
        ctx.globalAlpha = 0.48;
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.6;
        const tipX = drawX + Math.cos(e.angle) * (e.radius + 10);
        const tipY = drawY + Math.sin(e.angle) * (e.radius + 10);
        ctx.beginPath();
        ctx.moveTo(tipX - Math.cos(e.angle - 0.55) * 6, tipY - Math.sin(e.angle - 0.55) * 6);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(tipX - Math.cos(e.angle + 0.55) * 6, tipY - Math.sin(e.angle + 0.55) * 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Reflex Crit counter target brackets
    if (e.reflexWindowTimer > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, e.reflexWindowTimer * 2.4);
      drawCrosshairBrackets(ctx, drawX, drawY, e.radius + 11, '#c9973e', 2.4);
      ctx.restore();
    }

    // Blueprint motion afterimages for dashers
    for (let t = 0; t < e.trail.length; t++) {
      const tp = e.trail[t];
      const ratio = (t + 1) / e.trail.length;
      ctx.fillStyle = hexToRgba(pal.construct, 0.14);
      ctx.strokeStyle = pal.construct;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = ratio * 0.35;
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
    drawAnchoredShadow(
      ctx,
      0,
      e.radius * 0.9,
      e.radius * (e.isBoss ? 1.08 : 1.02),
      e.radius * (e.isBoss ? 0.44 : 0.4),
      visualZ,
      e.isBoss ? 0.8 : 0.72,
    );

    if (e.isElite || affixCfg) {
      const auraColor = berserkerRaging ? '#d92638' : (affixCfg?.accentColor ?? '#c9973e');
      ctx.save();
      ctx.globalAlpha = berserkerRaging ? 0.92 : 0.72;
      drawRitualSigil(ctx, 0, 2, e.radius + (berserkerRaging ? 12 : 9), pulseClock * (berserkerRaging ? 2.4 : 0.9), auraColor, 1);
      ctx.restore();
    }

    const bodyAccent = isHitFlash
      ? '#ffffff'
      : berserkerRaging
        ? pal.danger
        : isExposed
          ? '#38bdf8'
          : isFractured
            ? '#f59e0b'
            : e.freezeTimer > 0
              ? '#2ea893'
              : e.poisonTimer > 0
                ? '#b8cc2e'
                : '';

    ctx.save();
    ctx.translate(e.recoilKick, bob);
    ctx.scale(e.squashX, e.squashY);

    // Distinct Fractured / Exposed vulnerability outline & subtle tint
    if (!isHitFlash && (isFractured || isExposed)) {
      ctx.save();
      const ringR = e.radius + 4.5;
      ctx.strokeStyle = isExposed ? pal.danger : '#f59e0b';
      ctx.lineWidth = 1.8;
      if (isFractured) ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Solid white 60ms impact flash ring + crisp tail diamond
    if (isHitFlash || isHitFlashTail) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = isHitFlash ? 2.6 : 1.6;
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

    drawAggressiveEnemy(ctx, e, bodyAccent, world.player.x - drawX, world.player.y - drawY, effClock, isHitFlash, world.room.biomeId);
    ctx.restore();

    // Embedded Stinger bone-crystal needles visibly sticking into target until Supercombine
    if (e.stingerStacks > 0) {
      const count = Math.min(6, e.stingerStacks);
      const glow = 0.75 + 0.25 * Math.sin(pulseClock * 18);
      ctx.save();
      ctx.globalAlpha = glow;
      for (let s = 0; s < count; s++) {
        const sa = -0.8 + s * 0.45 + (e.id % 3) * 0.25;
        ctx.save();
        ctx.rotate(sa);
        ctx.fillStyle = hexToRgba(pal.hero, 0.3);
        ctx.strokeStyle = pal.hero;
        ctx.lineWidth = 1.4;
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

    // Faceted polygonal energy shield dome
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
      ctx.fillStyle = e.shieldFlashTimer > 0 ? 'rgba(255, 255, 255, 0.35)' : hexToRgba(pal.construct, 0.12);
      ctx.fill();
      ctx.strokeStyle = e.shieldFlashTimer > 0 ? '#ffffff' : pal.construct;
      ctx.lineWidth = e.isBoss ? 2.2 : 1.8;
      ctx.stroke();

      ctx.strokeStyle = '#2ea893';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, bob, sr + 2, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * sRatio);
      ctx.stroke();
    }

    ctx.restore();

    // Crisp blueprint enemy HP bar + Elite Affix Tag(s)
    if (!e.isBoss && (e.hp < e.maxHp || e.isElite || affixCfg || activeAffixCfg)) {
      const barW = e.radius * 2.2;
      const bx = drawX - barW * 0.5;
      const by = drawY - e.radius - 15;
      ctx.fillStyle = hexToRgba(BLUEPRINT_WORLD_VOID, 0.82);
      ctx.fillRect(bx - 1, by - 1, barW + 2, 6);
      ctx.strokeStyle = hexToRgba(pal.ui, 0.32);
      ctx.lineWidth = 0.8;
      ctx.strokeRect(bx - 1, by - 1, barW + 2, 6);
      ctx.fillStyle = berserkerRaging ? pal.danger : e.isElite ? pal.pickup : pal.construct;
      ctx.fillRect(bx, by, barW * Math.max(0, e.hp / e.maxHp), 4);

      if (affixCfg || activeAffixCfg) {
        const parts: string[] = [];
        if (activeAffixCfg) parts.push(`${activeAffixCfg.glyph}${activeAffixCfg.shortTag}`);
        if (affixCfg) parts.push(`${affixCfg.glyph}${affixCfg.shortTag}`);
        const tag = parts.join('·');
        const pillColor = activeAffixCfg?.accentColor ?? affixCfg?.accentColor ?? pal.pickup;
        ctx.save();
        ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
        const tw = ctx.measureText(tag).width + 8;
        const tx = drawX - tw * 0.5;
        const ty = by - 15;
        ctx.fillStyle = hexToRgba(BLUEPRINT_WORLD_VOID, 0.84);
        ctx.fillRect(tx, ty, tw, 12);
        ctx.strokeStyle = pillColor;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(tx, ty, tw, 12);
        ctx.fillStyle = pillColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, drawX, ty + 6.5);
        ctx.restore();
      }
    }
}

export function drawEnemies(
  ctx: CanvasRenderingContext2D,
  world: World,
  alpha: number,
  pulseClock: number,
): void {
  for (let i = 0; i < world.enemies.length; i++) {
    drawSingleEnemy(ctx, world, world.enemies[i], alpha, pulseClock);
  }
}
