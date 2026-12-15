import { evaluateTraumaShake, FEEL } from '../data/feel';

export interface CameraBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * 2D dynamic close-framing camera with responsive zoom (~1.28x-1.35x), smooth exponential damping,
 * capped aim lookahead, tight room-boundary clamping, directional kick impulse, and quadratic trauma shake.
 */
export class Camera {
  public x = 0;
  public y = 0;
  public zoom: number = FEEL.camera.baseZoom;
  public shakeX = 0;
  public shakeY = 0;
  public trauma = 0;
  public shakeScale = 1;

  private shakePhase = 0;
  private kickX = 0;
  private kickY = 0;
  private isMobileViewport = false;
  private ambientAngle = 0;

  public get kickOffsetX(): number {
    return this.kickX;
  }

  public get kickOffsetY(): number {
    return this.kickY;
  }

  public setMobileViewport(isMobile: boolean): void {
    this.isMobileViewport = isMobile;
  }

  public setZoom(nextZoom: number): void {
    if (!Number.isFinite(nextZoom)) return;
    this.zoom = Math.max(FEEL.camera.minZoom, Math.min(FEEL.camera.maxZoom, nextZoom));
  }

  /**
   * Computes the responsive zoom target:
   * - Desktop (>820px wide and >500px tall): close ~1.28x-1.35x framing.
   * - Mobile landscape (height <= 500px, width > height, width <= 1024px): scales to preserve ~470-510 world px vertical sightline.
   * - Mobile portrait (width <= 540px): scales to preserve ~460-500 world px horizontal sightline.
   * - Compact tablet (540px < width <= 820px, height > 500px): gentle mobileZoom framing.
   */
  public computeTargetZoom(viewportWidth: number, viewportHeight: number, isBossRoom = false): number {
    const safeW = Math.max(320, viewportWidth);
    const safeH = Math.max(240, viewportHeight);

    // Mobile landscape (e.g. 667x375, 844x390, 932x430): short height needs wider uniform world zoom.
    if (safeW > safeH && safeH <= 500 && safeW <= 1024) {
      const targetWorldH = FEEL.camera.mobileLandscapeTargetWorldHeight + (isBossRoom ? 40 : 0);
      const rawZoom = safeH / targetWorldH;
      const clamped = Math.max(FEEL.camera.minZoom, Math.min(1.02, rawZoom));
      return +clamped.toFixed(3);
    }

    // Narrow mobile portrait (e.g. 375x667, 390x844, 412x915): preserve horizontal combat sightline.
    if (safeW <= 540) {
      const targetWorldW = FEEL.camera.mobilePortraitTargetWorldWidth + (isBossRoom ? 40 : 0);
      const rawZoom = safeW / targetWorldW;
      const clamped = Math.max(FEEL.camera.minZoom, Math.min(1.05, rawZoom));
      return +clamped.toFixed(3);
    }

    // Compact portrait/square tablet (540px < width <= 820px, height > 500px)
    if (safeW <= 820) {
      return isBossRoom ? Math.max(FEEL.camera.minZoom, +(FEEL.camera.mobileZoom - 0.06).toFixed(3)) : FEEL.camera.mobileZoom;
    }

    const base = isBossRoom ? FEEL.camera.bossZoom : FEEL.camera.baseZoom;
    // Scale gently upward on ultra-wide / 1080p+ screens so hero never shrinks
    const hiResFactor = safeW > 1440 && safeH > 820 ? Math.min(0.08, ((safeW - 1440) / 1100) * 0.08) : 0;
    return Math.min(FEEL.camera.maxZoom, +(base + hiResFactor).toFixed(3));
  }

  public updateZoom(viewportWidth: number, viewportHeight: number, isBossRoom: boolean, dt: number): void {
    const target = this.computeTargetZoom(viewportWidth, viewportHeight, isBossRoom);
    const blend = 1 - Math.exp(-FEEL.camera.zoomLerpRate * Math.max(0, dt));
    this.zoom += (target - this.zoom) * blend;
  }

  public getVisibleWorldSize(viewportWidth: number, viewportHeight: number): { width: number; height: number } {
    const z = Math.max(0.5, this.zoom);
    return {
      width: viewportWidth / z,
      height: viewportHeight / z,
    };
  }

  public getVisibleWorldBounds(viewportWidth: number, viewportHeight: number): CameraBounds {
    const vis = this.getVisibleWorldSize(viewportWidth, viewportHeight);
    const halfW = vis.width * 0.5;
    const halfH = vis.height * 0.5;
    return {
      left: this.x - halfW,
      right: this.x + halfW,
      top: this.y - halfH,
      bottom: this.y + halfH,
    };
  }

  public snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.shakeX = 0;
    this.shakeY = 0;
    this.kickX = 0;
    this.kickY = 0;
  }

  public snapToClamped(
    x: number,
    y: number,
    roomWidth: number,
    roomHeight: number,
    viewportWidth: number,
    viewportHeight: number,
  ): void {
    this.snapTo(x, y);
    this.clampToRoom(roomWidth, roomHeight, viewportWidth, viewportHeight);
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
    let lookX = aimOffsetX * FEEL.camera.lookaheadFactor;
    let lookY = aimOffsetY * FEEL.camera.lookaheadFactor;
    const lookMag = Math.hypot(lookX, lookY);
    if (lookMag > FEEL.camera.maxLookaheadPx && lookMag > 1e-4) {
      const scale = FEEL.camera.maxLookaheadPx / lookMag;
      lookX *= scale;
      lookY *= scale;
    }

    const desiredX = targetX + lookX;
    const desiredY = targetY + lookY;

    const blend = 1 - Math.exp(-FEEL.camera.followLerpRate * dt);
    this.x += (desiredX - this.x) * blend;
    this.y += (desiredY - this.y) * blend;

    this.isMobileViewport =
      viewportWidth <= 820 || (viewportWidth > viewportHeight && viewportHeight <= 500 && viewportWidth <= 1024);
    this.clampToRoom(roomWidth, roomHeight, viewportWidth, viewportHeight);
    this.updateShake(dt);
  }

  public updateAmbientPan(roomWidth: number, roomHeight: number, dt: number): void {
    this.ambientAngle += dt * 0.35;
    const centerX = roomWidth * 0.5;
    const centerY = roomHeight * 0.5;
    this.x = centerX + Math.cos(this.ambientAngle) * 85;
    this.y = centerY + Math.sin(this.ambientAngle * 0.7) * 52;
    this.trauma = 0;
    this.kickX = 0;
    this.kickY = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  private clampToRoom(roomWidth: number, roomHeight: number, viewportWidth: number, viewportHeight: number): void {
    const vis = this.getVisibleWorldSize(viewportWidth, viewportHeight);
    const margin = FEEL.camera.clampMarginWorldPx;

    if (vis.width >= roomWidth + margin * 2) {
      this.x = roomWidth * 0.5;
    } else {
      const halfW = vis.width * 0.5;
      const minX = halfW - margin;
      const maxX = roomWidth - halfW + margin;
      this.x = Math.max(minX, Math.min(maxX, this.x));
    }

    if (vis.height >= roomHeight + margin * 2) {
      this.y = roomHeight * 0.5;
    } else {
      const halfH = vis.height * 0.5;
      const minY = halfH - margin;
      const maxY = roomHeight - halfH + margin;
      this.y = Math.max(minY, Math.min(maxY, this.y));
    }
  }

  public updateShake(dt: number): void {
    const scale = Math.max(0, Math.min(1, this.shakeScale));
    const evalShake = evaluateTraumaShake(this.trauma, scale, this.isMobileViewport, dt);
    if (scale <= 0) {
      this.trauma = evalShake.nextTrauma;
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
      traumaX = Math.sin(this.shakePhase * 1.37) * evalShake.magnitudePx;
      traumaY = Math.cos(this.shakePhase * 1.43) * evalShake.magnitudePx;
      this.trauma = evalShake.nextTrauma;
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
