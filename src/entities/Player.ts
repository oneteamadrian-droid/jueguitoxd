import { BASE_PLAYER_STATS } from '../core/config';
import type { PlayerEntity, Vec2 } from '../core/types';

export function createPlayer(spawn: Vec2): PlayerEntity {
  const stats = { ...BASE_PLAYER_STATS };
  return {
    x: spawn.x,
    y: spawn.y,
    prevX: spawn.x,
    prevY: spawn.y,
    vx: 0,
    vy: 0,
    radius: 17,
    aimAngle: -Math.PI * 0.5,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    trailHp: stats.maxHp,
    invulnTimer: 1.0,
    hitFlashTimer: 0,
    dashTimer: 0,
    dashCooldownTimer: 0,
    dashDirX: 0,
    dashDirY: -1,
    activeWeapon: 'flick',
    flickCooldownTimer: 0,
    sniperCooldownTimer: 0,
    rocketCooldownTimer: 0,
    trackingActive: false,
    trackingLockedEnemyId: null,
    trackingBeamEndX: spawn.x,
    trackingBeamEndY: spawn.y - 120,
    freezeTimer: 0,
    poisonTimer: 0,
    poisonExposure: 0,
    scaleX: 1,
    scaleY: 1,
    walkDistance: 0,
    stats,
  };
}
