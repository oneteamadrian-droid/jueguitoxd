/**
 * Retrocompatible optional tactical wire-codec helpers for co-op snapshots:
 * - Per-player anti-static telemetry (`pressureLevel`, `lockOnProgress`)
 * - Heavy 2-HP telegraph markers on enemies & projectiles (mortars/beams carry optional `isHeavyTelegraph` directly)
 * - Live active elite affix id (`activeAffix`) & compact visual state (shield cone, windup, tether links, hunter target)
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import type {
  BiomeId,
  NetActiveAffixVisual,
  NetTacticalPropState,
  NetWorldSnapshot,
  TacticalPropKind,
  TacticalPropState,
} from '../../core/types';
import type { NetHubSnapshot } from '../../core/hub/cityHubState';
import {
  q1,
  q2,
  type CompactWireActiveAffixVisual,
  type CompactWireEnemy,
  type CompactWireHubState,
  type CompactWirePlayer,
  type CompactWireProjectile,
  type CompactWireTacticalProp,
} from './netProtocol';

type SnapPlayer = NetWorldSnapshot['players'][number];
type SnapEnemy = NetWorldSnapshot['enemies'][number];
type SnapProjectile = NetWorldSnapshot['projectiles'][number];

export function encodePlayerTacticalWire(p: SnapPlayer, out: CompactWirePlayer): void {
  if (p.pressureLevel && p.pressureLevel > 0) out.pr = q2(p.pressureLevel);
  if (p.lockOnProgress && p.lockOnProgress > 0) out.lo = q2(p.lockOnProgress);
}

export function decodePlayerTacticalWire(
  wp: CompactWirePlayer,
): Pick<SnapPlayer, 'pressureLevel' | 'lockOnProgress'> {
  return {
    ...(wp.pr !== undefined ? { pressureLevel: wp.pr } : {}),
    ...(wp.lo !== undefined ? { lockOnProgress: wp.lo } : {}),
  };
}

export function encodeEnemyTacticalWire(e: SnapEnemy, out: CompactWireEnemy): void {
  if (e.isHeavyTelegraph) out.hv = 1;
  if (e.activeAffix) out.af = e.activeAffix;
  if (e.activeAffixVisual) {
    const v = e.activeAffixVisual;
    const av: CompactWireActiveAffixVisual = {};
    if (v.activeWindow > 0) av.w = q2(v.activeWindow);
    if (v.windupTimer && v.windupTimer > 0) av.wu = q2(v.windupTimer);
    if (v.facingAngle !== 0) av.f = q2(v.facingAngle);
    if (v.linkedIds && v.linkedIds.length > 0) av.l = v.linkedIds.slice(0, 6);
    if (v.blinkTargetX !== undefined && v.blinkTargetY !== undefined) {
      av.x = Math.round(v.blinkTargetX);
      av.y = Math.round(v.blinkTargetY);
    }
    out.av = av;
  }
}

export function decodeEnemyTacticalWire(
  we: CompactWireEnemy,
): Pick<SnapEnemy, 'isHeavyTelegraph' | 'activeAffix' | 'activeAffixVisual'> {
  let activeAffixVisual: NetActiveAffixVisual | undefined;
  if (we.av) {
    activeAffixVisual = {
      activeWindow: we.av.w ?? 0,
      ...(we.av.wu !== undefined ? { windupTimer: we.av.wu } : {}),
      facingAngle: we.av.f ?? 0,
      ...(we.av.l && we.av.l.length > 0 ? { linkedIds: [...we.av.l] } : {}),
      ...(we.av.x !== undefined && we.av.y !== undefined
        ? { blinkTargetX: we.av.x, blinkTargetY: we.av.y }
        : {}),
    };
  }
  return {
    ...(we.hv === 1 ? { isHeavyTelegraph: true } : {}),
    ...(we.af ? { activeAffix: we.af } : {}),
    ...(activeAffixVisual ? { activeAffixVisual } : {}),
  };
}

export function encodeProjectileWire(p: SnapProjectile): CompactWireProjectile {
  const base: CompactWireProjectile = [
    p.id,
    p.owner === 'enemy' ? 1 : 0,
    p.kind,
    q1(p.x),
    q1(p.y),
    Math.round(p.vx),
    Math.round(p.vy),
    q1(p.radius),
    p.color,
  ];
  if (p.isHeavyTelegraph) base.push(1);
  return base;
}

export function decodeProjectileWire(wp: CompactWireProjectile): SnapProjectile {
  return {
    id: wp[0],
    owner: wp[1] === 1 ? 'enemy' : 'player',
    kind: wp[2],
    x: wp[3],
    y: wp[4],
    vx: wp[5],
    vy: wp[6],
    radius: wp[7],
    color: wp[8],
    ...(wp[9] === 1 ? { isHeavyTelegraph: true } : {}),
  };
}

export function encodeHubStateWire(hub?: NetHubSnapshot): CompactWireHubState | undefined {
  if (!hub) return undefined;
  return {
    a: hub.selectedActId,
    r: hub.routeStyle,
    m: hub.dummyMode,
    dp: Math.round(hub.dummyDps),
    lh: Math.round(hub.dummyLastHit),
    ds: Math.round(hub.dummyShield),
    dm: Math.round(hub.dummyMaxShield),
    pr: hub.portalReadySlots.slice(0, 6),
    pc: q1(hub.portalCountdownSec),
    ev: Math.max(0, Math.min(5, Math.floor(hub.evolutionTier))),
  };
}

export function decodeHubStateWire(wh?: CompactWireHubState): NetHubSnapshot | undefined {
  if (!wh) return undefined;
  return {
    selectedActId: wh.a,
    routeStyle: wh.r,
    dummyMode: wh.m === 'armored' || wh.m === 'boss' ? wh.m : 'normal',
    dummyDps: wh.dp,
    dummyLastHit: wh.lh,
    dummyShield: wh.ds,
    dummyMaxShield: wh.dm,
    portalReadySlots: Array.isArray(wh.pr) ? [...wh.pr] : [],
    portalCountdownSec: wh.pc,
    evolutionTier: wh.ev,
  };
}

const PROP_KINDS: readonly TacticalPropKind[] = [
  'collapsible_pillar',
  'elemental_relay',
  'conduit_switch',
  'risk_altar',
  'destructible_barricade',
];
const PROP_BIOMES: readonly BiomeId[] = ['tech', 'lava', 'ice', 'toxic', 'void'];
const PROP_STATES: readonly TacticalPropState[] = ['intact', 'telegraph', 'collapsed', 'cooldown', 'consumed'];

export function encodeTacticalPropsWire(
  props?: readonly NetTacticalPropState[],
): CompactWireTacticalProp[] | undefined {
  if (!props || props.length === 0) return undefined;
  return props.map((p) => {
    const ki = PROP_KINDS.indexOf(p.kind);
    const bi = PROP_BIOMES.indexOf(p.biomeId);
    const si = PROP_STATES.indexOf(p.state);
    return [
      p.id,
      ki >= 0 ? ki : 0,
      bi >= 0 ? bi : 0,
      Math.round(p.x),
      Math.round(p.y),
      Math.round(p.radius),
      Math.round(p.hp),
      Math.round(p.maxHp),
      si >= 0 ? si : 0,
      q2(p.telegraphTimer),
      q2(p.cooldownTimer),
      q2(p.dirAngle),
    ];
  });
}

export function decodeTacticalPropsWire(
  wire?: readonly CompactWireTacticalProp[],
): NetTacticalPropState[] | undefined {
  if (!wire || wire.length === 0) return undefined;
  return wire.map((t) => ({
    id: t[0],
    kind: PROP_KINDS[t[1]] ?? 'collapsible_pillar',
    biomeId: PROP_BIOMES[t[2]] ?? 'tech',
    x: t[3],
    y: t[4],
    radius: t[5],
    hp: t[6],
    maxHp: t[7],
    state: PROP_STATES[t[8]] ?? 'intact',
    telegraphTimer: t[9],
    cooldownTimer: t[10],
    dirAngle: t[11],
  }));
}
