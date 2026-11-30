/**
 * 2D camera with smooth exponential damping, ambient title-screen pan,
 * aim lookahead, and decaying quadratic trauma screen-shake.
 */
export class Camera {
  public x = 0;
  public y = 0;
  public shakeX = 0;
  public shakeY = 0;
  public trauma = 0;

  private shakePhase = 0;
  private ambientAngle = 0;

  public snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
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
    if (this.trauma <= 0.001) {
      this.trauma = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      return;
    }

    this.shakePhase += dt * 52;
    const mag = this.trauma * this.trauma * 15;
    this.shakeX = Math.sin(this.shakePhase * 1.37) * mag;
    this.shakeY = Math.cos(this.shakePhase * 1.91) * mag;
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
  }
}
