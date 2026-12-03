import { FEEL } from '../data/feel';

/**
 * 2D camera with smooth exponential damping, ambient title-screen pan,
 * aim lookahead, directional kick impulse, and decaying quadratic trauma screen-shake.
 */
export class Camera {
  public x = 0;
  public y = 0;
  public shakeX = 0;
  public shakeY = 0;
  public trauma = 0;
  public shakeScale = 1;

  private shakePhase = 0;
  private kickX = 0;
  private kickY = 0;
  private ambientAngle = 0;

  public snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.shakeX = 0;
    this.shakeY = 0;
    this.kickX = 0;
    this.kickY = 0;
  }

  public setShakeScale(scale: number): void {
    const clamped = Number.isFinite(scale) ? Math.max(0, Math.min(1, scale)) : 1;
    this.shakeScale = clamped;
    if (clamped <= 0) {
      this.shakeX = 0;
      this.shakeY = 0;
      this.kickX = 0;
      this.kickY = 0;
    }
  }

  public addTrauma(amount: number): void {
    if (amount <= 0) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /**
   * Applies a short directional recoil/impact kick along (dx, dy),
   * attenuated by shakeScale and capped to keep framing crisp.
   */
  public kick(dx: number, dy: number, force: number): void {
    if (this.shakeScale <= 0 || force <= 0) return;
    const len = Math.hypot(dx, dy);
    if (len < 1e-4) return;
    const scaled = force * FEEL.shake.directionalFactor * this.shakeScale;
    this.kickX += (dx / len) * scaled;
    this.kickY += (dy / len) * scaled;

    const maxKick = FEEL.shake.maxKickPx * this.shakeScale;
    const kickMag = Math.hypot(this.kickX, this.kickY);
    if (kickMag > maxKick && kickMag > 1e-4) {
      this.kickX = (this.kickX / kickMag) * maxKick;
      this.kickY = (this.kickY / kickMag) * maxKick;
    }
  }

  public updateFollow(
    targetX: number,
    targetY: number,
    aimOffsetX: number,
    aimOffsetY: number,
    roomWidth: number,
    roomHeight: number,
    viewportWidth: number,
    viewportHeight: number,
    dt: number,
  ): void {
    const desiredX = targetX + aimOffsetX * 0.08;
    const desiredY = targetY + aimOffsetY * 0.08;

    const blend = 1 - Math.exp(-9 * dt);
    this.x += (desiredX - this.x) * blend;
    this.y += (desiredY - this.y) * blend;

    this.clampToRoom(roomWidth, roomHeight, viewportWidth, viewportHeight);
    this.updateShake(dt);
  }

  public updateAmbientPan(roomWidth: number, roomHeight: number, dt: number): void {
    this.ambientAngle += dt * 0.35;
    const centerX = roomWidth * 0.5;
    const centerY = roomHeight * 0.5;
    this.x = centerX + Math.cos(this.ambientAngle) * 70;
    this.y = centerY + Math.sin(this.ambientAngle * 0.7) * 42;
    this.trauma = 0;
    this.kickX = 0;
    this.kickY = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  private clampToRoom(roomWidth: number, roomHeight: number, viewportWidth: number, viewportHeight: number): void {
    const margin = 80;
    if (viewportWidth >= roomWidth + margin * 2) {
      this.x = roomWidth * 0.5;
    } else {
      const halfW = viewportWidth * 0.5;
      const minX = halfW - margin;
      const maxX = roomWidth - halfW + margin;
      this.x = Math.max(minX, Math.min(maxX, this.x));
    }

    if (viewportHeight >= roomHeight + margin * 2) {
      this.y = roomHeight * 0.5;
    } else {
      const halfH = viewportHeight * 0.5;
      const minY = halfH - margin;
      const maxY = roomHeight - halfH + margin;
      this.y = Math.max(minY, Math.min(maxY, this.y));
    }
  }

  public updateShake(dt: number): void {
    const scale = Math.max(0, Math.min(1, this.shakeScale));
    if (scale <= 0) {
      this.trauma = Math.max(0, this.trauma - dt * FEEL.shake.decayPerSec);
      this.kickX = 0;
      this.kickY = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      return;
    }

    let traumaX = 0;
    let traumaY = 0;
    if (this.trauma > 0.001) {
      this.shakePhase += dt * FEEL.shake.phaseSpeed;
      const mag = this.trauma * this.trauma * FEEL.shake.maxOffsetPx * scale;
      traumaX = Math.sin(this.shakePhase * 1.37) * mag;
      traumaY = Math.cos(this.shakePhase * 1.91) * mag;
      this.trauma = Math.max(0, this.trauma - dt * FEEL.shake.decayPerSec);
    } else {
      this.trauma = 0;
    }

    const kickDamp = Math.exp(-FEEL.shake.kickDecayPerSec * dt);
    this.kickX *= kickDamp;
    this.kickY *= kickDamp;
    if (Math.abs(this.kickX) < 0.05) this.kickX = 0;
    if (Math.abs(this.kickY) < 0.05) this.kickY = 0;

    this.shakeX = traumaX + this.kickX;
    this.shakeY = traumaY + this.kickY;
  }
}
