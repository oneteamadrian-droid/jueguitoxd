import type { ProjectileEntity, ProjectileKind } from '../core/types';

export function createEmptyProjectile(): ProjectileEntity {
  return {
    active: false,
    id: 0,
    owner: 'player',
    ownerSlot: 0,
    kind: 'bolt',
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    radius: 5,
    damage: 10,
    initialDamage: 10,
    damageAmount: 1,
    isHeavyTelegraph: false,
    manaRefund: 0,
    splashRadius: 0,
    selfDamage: 0,
    life: 0,
    maxLife: 1,
    pierceLeft: 0,
    bouncesLeft: 0,
    isSplitChild: false,
    derived: false,
    zoneNetworkPierced: false,
    relicGen: 0,
    overcharged: false,
    explosiveOnHit: false,
    relicTint: null,
    chainLeft: 0,
    hitIds: [],
    color: '#38bdf8',
    parryReflected: false,
  };
}

export function initProjectile(
  proj: ProjectileEntity,
  params: {
    id: number;
    owner: 'player' | 'enemy';
    ownerSlot?: number;
    kind?: ProjectileKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    damage: number;
    damageAmount?: 1 | 2;
    isHeavyTelegraph?: boolean;
    shotManaCost?: number;
    manaRefund?: number;
    splashRadius?: number;
    selfDamage?: number;
    maxLife: number;
    pierceLeft: number;
    bouncesLeft?: number;
    isSplitChild?: boolean;
    derived?: boolean;
    zoneNetworkPierced?: boolean;
    relicGen?: number;
    overcharged?: boolean;
    explosiveOnHit?: boolean;
    relicTint?: string | null;
    chainLeft?: number;
    color: string;
    fromBoss?: boolean;
  },
): ProjectileEntity {
  proj.active = true;
  proj.id = params.id;
  proj.owner = params.owner;
  proj.ownerSlot = params.ownerSlot ?? 0;
  proj.kind = params.kind ?? (params.owner === 'player' ? 'bolt' : 'enemy');
  proj.x = params.x;
  proj.y = params.y;
  proj.prevX = params.x;
  proj.prevY = params.y;
  proj.vx = params.vx;
  proj.vy = params.vy;
  proj.radius = params.radius;
  proj.damage = params.damage;
  proj.initialDamage = Math.max(1, params.damage);
  proj.damageAmount = params.damageAmount ?? (params.owner === 'enemy' && params.damage >= 2 ? 2 : 1);
  proj.isHeavyTelegraph = params.isHeavyTelegraph ?? proj.damageAmount >= 2;
  proj.shotManaCost = params.shotManaCost;
  proj.manaRefund = params.manaRefund ?? 0;
  proj.splashRadius = params.splashRadius ?? 0;
  proj.selfDamage = params.selfDamage ?? 0;
  proj.life = params.maxLife;
  proj.maxLife = params.maxLife;
  proj.pierceLeft = params.pierceLeft;
  proj.bouncesLeft = params.bouncesLeft ?? 0;
  proj.isSplitChild = params.isSplitChild ?? Boolean(params.derived);
  proj.derived = params.derived ?? (proj.isSplitChild || (params.relicGen ?? 0) > 0);
  proj.zoneNetworkPierced = params.zoneNetworkPierced ?? false;
  proj.relicGen = params.relicGen ?? (proj.derived || proj.isSplitChild ? 1 : 0);
  proj.overcharged = params.overcharged ?? false;
  proj.explosiveOnHit = params.explosiveOnHit ?? false;
  proj.relicTint = params.relicTint ?? null;
  proj.chainLeft = params.chainLeft ?? 0;
  proj.hitIds.length = 0;
  proj.color = params.color;
  proj.parryReflected = false;
  proj.cinderShell = undefined;
  proj.fromBoss = params.fromBoss ?? false;
  return proj;
}

/**
 * Deterministic priority scorer when the projectile pool hits its hard maxCapacity.
 * Lower scores yield first so derived/split projectiles give way before primary player
 * shots or heavy-telegraphed 2-HP enemy attacks.
 */
export function getProjectileRecyclePriority(proj: ProjectileEntity): number {
  if (proj.derived || proj.isSplitChild || proj.relicGen > 0) return 0;
  if (proj.owner === 'enemy') {
    return proj.isHeavyTelegraph || proj.damageAmount >= 2 ? 3 : 1;
  }
  return 2;
}
