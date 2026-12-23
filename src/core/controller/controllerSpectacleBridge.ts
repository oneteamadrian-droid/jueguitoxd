/**
 * Controller Spectacle & Combat Camera Choreography Bridge (`controllerSpectacleBridge.ts`):
 * Delegates Steam-grade combat camera recoil/micro-zoom, boss spawn & phase-break spectacle
 * (GPU shockwave + emissive radial flare + heavy impact duck + non-blocking diegetic banner),
 * and escalating multi-kill / parry-chain chimes & spark bursts cleanly out of `controllerFeedback.ts`.
 */
import type { GameController } from '../GameController';
import type { WeaponId } from '../types';
import { resolveWeaponRecoilStrengthPx } from '../../renderer/combatCameraChoreography';
import { worldToScreenWithCamera } from '../../systems/atmosphereAndCamera';
import type { ControllerState } from './controllerState';
import { radioOnBossEntry } from './controllerRadioComms';

/** Projects a world coordinate through the active renderer's effective camera view into normalized UV `[0..1]`. */
export function emitAlignedWorldShockwave(
  ctrl: GameController,
  worldX: number,
  worldY: number,
  intensity: number,
): void {
  const fn = ctrl.renderer.triggerShockwave;
  if (!fn) return;
  const metrics = ctrl.renderer.getViewportMetrics();
  const w = Math.max(1, metrics.width);
  const h = Math.max(1, metrics.height);
  const proj = ctrl.renderer.getEffectiveCameraView?.() ?? ctrl.camera.getAimProjection();
  const pt = worldToScreenWithCamera(worldX, worldY, w, h, proj);
  fn.call(
    ctrl.renderer,
    Math.max(0, Math.min(1, pt.x / w)),
    Math.max(0, Math.min(1, pt.y / h)),
    intensity,
  );
}

/** Fires directional weapon recoil choreography opposite to the shot vector. */
export function triggerShotCameraChoreography(
  ctrl: GameController,
  weapon: WeaponId,
  angle: number,
): void {
  ctrl.renderer.notifyCameraRecoil?.(
    Math.cos(angle),
    Math.sin(angle),
    resolveWeaponRecoilStrengthPx(weapon),
  );
}

/** Fires directional melee recoil or escalating parry-chain chime + micro-zoom + emissive spark fan. */
export function triggerMeleeOrParrySpectacle(
  ctrl: GameController,
  hits: number,
  deflected: number,
  angle: number,
  x: number,
  y: number,
  isHammer: boolean,
): void {
  if (deflected > 0) {
    const me = ctrl.world.getLocalPlayer();
    ctrl.renderer.notifyCameraRecoil?.(
      Math.cos(angle),
      Math.sin(angle),
      resolveWeaponRecoilStrengthPx('parry'),
    );
    ctrl.renderer.notifyCameraMicroZoom?.('parry');
    const burst = ctrl.renderer.notifyCombatChainBurst?.({
      kind: 'parry',
      x,
      y,
      angle,
      lowHp: me.hp > 0 && me.hp <= 2,
    });
    if (burst?.shouldPlayChime) {
      ctrl.audio.atWorldX(x, () => ctrl.audio.playComboChainChime('parry', burst.pitchStep));
    }
    return;
  }
  if (hits > 0) {
    ctrl.renderer.notifyCameraRecoil?.(
      Math.cos(angle),
      Math.sin(angle),
      resolveWeaponRecoilStrengthPx(isHammer ? 'hammer' : 'melee'),
    );
  }
}

/** Fires escalating multi-kill spark burst, pitch-stepped harmonic chime, and micro-zoom on kill streaks. */
export function triggerEnemyKilledSpectacle(
  ctrl: GameController,
  input: { readonly isBoss: boolean; readonly isElite: boolean; readonly x: number; readonly y: number },
): void {
  const me = ctrl.world.getLocalPlayer();
  const angle = Math.atan2(input.y - me.y, input.x - me.x);
  const burst = ctrl.renderer.notifyCombatChainBurst?.({
    kind: 'kill',
    x: input.x,
    y: input.y,
    angle,
    isBoss: input.isBoss,
    isElite: input.isElite,
    lowHp: me.hp > 0 && me.hp <= 2,
  });
  if (burst?.shouldPlayChime) {
    ctrl.audio.atWorldX(input.x, () => ctrl.audio.playComboChainChime('kill', burst.pitchStep));
  }
  if (burst?.shouldMicroZoom) {
    ctrl.renderer.notifyCameraMicroZoom?.(input.isBoss ? 'boss_phase' : 'multi_kill');
  }
  if (input.isBoss) {
    emitAlignedWorldShockwave(ctrl, input.x, input.y, 1.15);
  }
}

/** Triggers coordinated non-blocking boss spawn spectacle (GPU shockwave, emissive flare, heavy duck, banner). */
export function triggerBossSpawnSpectacle(ctrl: GameController, state: ControllerState): void {
  const boss = ctrl.world.getLivingBoss();
  if (!boss) return;
  if (state.lastSpectacleBossId === boss.id) return;
  state.lastSpectacleBossId = boss.id;
  ctrl.audio.triggerImpactDuck('heavy');
  emitAlignedWorldShockwave(ctrl, boss.x, boss.y, 0.95);
  ctrl.renderer.notifyCameraMicroZoom?.('boss_phase');
  ctrl.renderer.notifyBossSpectacle?.({
    kind: 'intro',
    title: boss.bossName || 'GUARDIÁN DEL CRISOL',
    subtitle: `FASE I // ${ctrl.world.room.biomeId.toUpperCase()}`,
    x: boss.x,
    y: boss.y,
  });
  radioOnBossEntry(ctrl, state);
}

/** Triggers coordinated boss phase-break spectacle (GPU shockwave, emissive flare, micro-zoom, diegetic banner). */
export function triggerBossPhaseBreakSpectacle(
  ctrl: GameController,
  phase: number,
  taunt?: string,
): void {
  const boss = ctrl.world.getLivingBoss();
  const bx = boss ? boss.x : ctrl.camera.x;
  const by = boss ? boss.y : ctrl.camera.y;
  ctrl.audio.triggerImpactDuck('heavy');
  emitAlignedWorldShockwave(ctrl, bx, by, 1.15);
  ctrl.renderer.notifyCameraMicroZoom?.('boss_phase');
  const roman = phase === 2 ? 'II' : phase === 3 ? 'III' : `${phase}`;
  ctrl.renderer.notifyBossSpectacle?.({
    kind: 'phase',
    title: boss?.bossName || 'JEFE DEL CRISOL',
    subtitle: taunt ? `FASE ${roman} // ${taunt}` : `FASE ${roman} // RUPTURA`,
    x: bx,
    y: by,
  });
}

/** Observes newly spawned bosses during live play/regions so spectacle fires without freezing simulation or co-op. */
export function syncLiveBossSpawnSpectacle(ctrl: GameController, state: ControllerState): void {
  const boss = ctrl.world.getLivingBoss();
  if (!boss) {
    state.lastSpectacleBossId = null;
    return;
  }
  if (state.lastSpectacleBossId !== boss.id) {
    triggerBossSpawnSpectacle(ctrl, state);
  }
}
