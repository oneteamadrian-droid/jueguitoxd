import type { ProjectileEntity, ProjectileKind } from '../core/types';

export function createEmptyProjectile(): ProjectileEntity {
  return {
    active: false,
    id: 0,
    owner: 'player',
    kind: 'bolt',
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    radius: 5,
    damage: 10,
    splashRadius: 0,
    selfDamage: 0,
    life: 0,
    maxLife: 1,
    pierceLeft: 0,
    hitIds: [],
    color: '#22d3ee',
  };
}

export function initProjectile(
  proj: ProjectileEntity,
  params: {
    id: number;
    owner: 'player' | 'enemy';
    kind?: ProjectileKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    damage: number;
    splashRadius?: number;
    selfDamage?: number;
    maxLife: number;
    pierceLeft: number;
    color: string;
  },
): ProjectileEntity {
  proj.active = true;
  proj.id = params.id;
  proj.owner = params.owner;
  proj.kind = params.kind ?? (params.owner === 'player' ? 'bolt' : 'enemy');
  proj.x = params.x;
  proj.y = params.y;
  proj.prevX = params.x;
  proj.prevY = params.y;
  proj.vx = params.vx;
  proj.vy = params.vy;
  proj.radius = params.radius;
  proj.damage = params.damage;
  proj.splashRadius = params.splashRadius ?? 0;
  proj.selfDamage = params.selfDamage ?? 0;
  proj.life = params.maxLife;
  proj.maxLife = params.maxLife;
  proj.pierceLeft = params.pierceLeft;
  proj.hitIds.length = 0;
  proj.color = params.color;
  return proj;
}
