/**
 * Retrocompatible optional tactical wire-codec helpers for co-op snapshots:
 * - Per-player anti-static telemetry (`pressureLevel`, `lockOnProgress`)
 * - Heavy 2-HP telegraph markers on enemies & projectiles (mortars/beams carry optional `isHeavyTelegraph` directly)
 * - Live active elite affix id (`activeAffix`) & compact visual state (shield cone, windup, tether links, hunter target)
 * Pure headless TypeScript (zero DOM, zero Math.random).
 */
import {
  PROJECTILE_FLAG_BITS,
  type BiomeId,
  type ClassSkillZoneEntity,
  type NetActiveAffixVisual,
  type NetEnemyVerbVisual,
  type NetTacticalPropState,
  type NetWorldSnapshot,
  type TacticalPropKind,
  type TacticalPropState,
} from '../../core/types';
import type { NetHubSnapshot } from '../../core/hub/cityHubState';
import {
  q1,
  q2,
  type CompactWireActiveAffixVisual,
  type CompactWireClassSkillZone,
  type CompactWireEnemy,
  type CompactWireEnemyVerbVisual,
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
  if (p.parryWindowTimer && p.parryWindowTimer > 0) out.pw = q2(p.parryWindowTimer);
  if (p.parryCooldown && p.parryCooldown > 0) out.pc = q2(p.parryCooldown);
  if (p.triggerHeat && p.triggerHeat > 0) out.th = q2(p.triggerHeat);
  if (p.manaSpendPauseSec && p.manaSpendPauseSec > 0) out.mp = q2(p.manaSpendPauseSec);
  if (p.lowManaFlashTimer && p.lowManaFlashTimer > 0) out.lm = q2(p.lowManaFlashTimer);
  if (p.commitmentSlowTimer && p.commitmentSlowTimer > 0) out.cm = q2(p.commitmentSlowTimer);
  if (p.ammo) out.am = p.ammo;
  if (p.reload) out.rl = p.reload;
  if (p.peakFantasyId && (p.peakRemainingSec ?? 0) > 0) {
    out.pkf = p.peakFantasyId;
    out.pkr = q2(p.peakRemainingSec ?? 0);
    if (p.peakDurationSec !== undefined) out.pkd = q2(p.peakDurationSec);
  }
}

export function decodePlayerTacticalWire(
  wp: CompactWirePlayer,
): Pick<
  SnapPlayer,
  | 'pressureLevel'
  | 'lockOnProgress'
  | 'parryWindowTimer'
  | 'parryCooldown'
  | 'triggerHeat'
  | 'manaSpendPauseSec'
  | 'lowManaFlashTimer'
  | 'commitmentSlowTimer'
  | 'peakFantasyId'
  | 'peakRemainingSec'
  | 'peakDurationSec'
  | 'ammo'
  | 'reload'
> {
  return {
    ...(wp.pr !== undefined ? { pressureLevel: wp.pr } : {}),
    ...(wp.lo !== undefined ? { lockOnProgress: wp.lo } : {}),
    ...(wp.pw !== undefined ? { parryWindowTimer: wp.pw } : {}),
    ...(wp.pc !== undefined ? { parryCooldown: wp.pc } : {}),
    ...(wp.th !== undefined ? { triggerHeat: wp.th } : {}),
    ...(wp.mp !== undefined ? { manaSpendPauseSec: wp.mp } : {}),
    ...(wp.lm !== undefined ? { lowManaFlashTimer: wp.lm } : {}),
    ...(wp.cm !== undefined ? { commitmentSlowTimer: wp.cm } : {}),
    ...(wp.pkf !== undefined ? { peakFantasyId: wp.pkf } : {}),
    ...(wp.pkr !== undefined ? { peakRemainingSec: wp.pkr } : {}),
    ...(wp.pkd !== undefined ? { peakDurationSec: wp.pkd } : {}),
    ...(wp.am ? { ammo: wp.am } : {}),
    ...(wp.rl ? { reload: wp.rl } : {}),
  };
}

export function encodeEnemyTacticalWire(e: SnapEnemy, out: CompactWireEnemy): void {
  if (e.isHeavyTelegraph) out.hv = 1;
  if (e.activeAffix) out.af = e.activeAffix;
  if (e.statusMask && e.statusMask > 0) out.st = e.statusMask;
  if (e.stingerStacks && e.stingerStacks > 0) out.sg = Math.round(e.stingerStacks);
  if (e.rpgAffix) out.ra = e.rpgAffix;
  if (e.bossVariantId) out.bv = e.bossVariantId;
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
  if (e.verbVisual) {
    const v = e.verbVisual;
    const vv: CompactWireEnemyVerbVisual = {};
    if (v.telegraphTier) vv.tt = v.telegraphTier;
    if (v.ruleAffixes && v.ruleAffixes.length > 0) vv.rf = [...v.ruleAffixes];
    if (v.shieldFacingAngle !== undefined) vv.sf = q2(v.shieldFacingAngle);
    if (v.shieldBrokenTimer && v.shieldBrokenTimer > 0) vv.sb = q2(v.shieldBrokenTimer);
    if (v.channelTimer && v.channelTimer > 0) vv.ct = q2(v.channelTimer);
    if (v.channelDuration && v.channelDuration > 0) vv.cd = q2(v.channelDuration);
    if (v.tetherTargetIds && v.tetherTargetIds.length > 0) vv.tl = v.tetherTargetIds.slice(0, 4);
    if (v.phasedTimer && v.phasedTimer > 0) vv.ph = q2(v.phasedTimer);
    if (v.exposedTimer && v.exposedTimer > 0) vv.ex = q2(v.exposedTimer);
    if (v.primedBlastTimer && v.primedBlastTimer > 0) vv.pb = q2(v.primedBlastTimer);
    if (v.aegisOrbitAngle !== undefined) vv.ao = q2(v.aegisOrbitAngle);
    if (v.gravityPullTimer && v.gravityPullTimer > 0) vv.gp = q2(v.gravityPullTimer);
    if (v.gravitySlashTimer && v.gravitySlashTimer > 0) vv.gs = q2(v.gravitySlashTimer);
    if (v.thermalVentWindup && v.thermalVentWindup > 0) vv.tv = q2(v.thermalVentWindup);
    if (v.reflectionPreview) {
      const rp = v.reflectionPreview;
      vv.rp = [Math.round(rp.x1), Math.round(rp.y1), Math.round(rp.bx), Math.round(rp.by), Math.round(rp.x2), Math.round(rp.y2)];
    }
    if (Object.keys(vv).length > 0) out.vv = vv;
  }
}

export function decodeEnemyTacticalWire(
  we: CompactWireEnemy,
): Pick<
  SnapEnemy,
  'isHeavyTelegraph' | 'activeAffix' | 'activeAffixVisual' | 'statusMask' | 'stingerStacks' | 'rpgAffix' | 'bossVariantId' | 'verbVisual'
> {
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
  let verbVisual: NetEnemyVerbVisual | undefined;
  if (we.vv) {
    verbVisual = {
      ...(we.vv.tt ? { telegraphTier: we.vv.tt } : {}),
      ...(we.vv.rf && we.vv.rf.length > 0 ? { ruleAffixes: [...we.vv.rf] } : {}),
      ...(we.vv.sf !== undefined ? { shieldFacingAngle: we.vv.sf } : {}),
      ...(we.vv.sb !== undefined ? { shieldBrokenTimer: we.vv.sb } : {}),
      ...(we.vv.ct !== undefined ? { channelTimer: we.vv.ct } : {}),
      ...(we.vv.cd !== undefined ? { channelDuration: we.vv.cd } : {}),
      ...(we.vv.tl && we.vv.tl.length > 0 ? { tetherTargetIds: [...we.vv.tl] } : {}),
      ...(we.vv.ph !== undefined ? { phasedTimer: we.vv.ph } : {}),
      ...(we.vv.ex !== undefined ? { exposedTimer: we.vv.ex } : {}),
      ...(we.vv.pb !== undefined ? { primedBlastTimer: we.vv.pb } : {}),
      ...(we.vv.ao !== undefined ? { aegisOrbitAngle: we.vv.ao } : {}),
      ...(we.vv.gp !== undefined ? { gravityPullTimer: we.vv.gp } : {}),
      ...(we.vv.gs !== undefined ? { gravitySlashTimer: we.vv.gs } : {}),
      ...(we.vv.tv !== undefined ? { thermalVentWindup: we.vv.tv } : {}),
      ...(we.vv.rp
        ? {
            reflectionPreview: {
              x1: we.vv.rp[0],
              y1: we.vv.rp[1],
              bx: we.vv.rp[2],
              by: we.vv.rp[3],
              x2: we.vv.rp[4],
              y2: we.vv.rp[5],
            },
          }
        : {}),
    };
  }
  return {
    ...(we.hv === 1 ? { isHeavyTelegraph: true } : {}),
    ...(we.af ? { activeAffix: we.af } : {}),
    ...(activeAffixVisual ? { activeAffixVisual } : {}),
    ...(we.st !== undefined && we.st > 0 ? { statusMask: we.st } : {}),
    ...(we.sg !== undefined && we.sg > 0 ? { stingerStacks: we.sg } : {}),
    ...(we.ra ? { rpgAffix: we.ra } : {}),
    ...(we.bv ? { bossVariantId: we.bv } : {}),
    ...(verbVisual ? { verbVisual } : {}),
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
  const flags =
    (p.isHeavyTelegraph ? PROJECTILE_FLAG_BITS.HEAVY_TELEGRAPH : 0) |
    (p.parryReflected ? PROJECTILE_FLAG_BITS.PARRY_REFLECTED : 0) |
    (p.overcharged ? PROJECTILE_FLAG_BITS.OVERCHARGED : 0);
  if (flags !== 0 || p.relicTint) {
    base.push(flags);
    if (p.relicTint) base.push(p.relicTint);
  }
  return base;
}

export function decodeProjectileWire(wp: CompactWireProjectile): SnapProjectile {
  const flags = typeof wp[9] === 'number' ? wp[9] : 0;
  const relicTint = typeof wp[10] === 'string' && wp[10].length > 0 ? wp[10] : undefined;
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
    ...((flags & PROJECTILE_FLAG_BITS.HEAVY_TELEGRAPH) !== 0 ? { isHeavyTelegraph: true } : {}),
    ...((flags & PROJECTILE_FLAG_BITS.PARRY_REFLECTED) !== 0 ? { parryReflected: true } : {}),
    ...((flags & PROJECTILE_FLAG_BITS.OVERCHARGED) !== 0 ? { overcharged: true } : {}),
    ...(relicTint ? { relicTint } : {}),
  };
}

const CLASS_ZONE_KINDS: readonly ClassSkillZoneEntity['kind'][] = [
  'convergence_seal',
  'pyre_seal',
  'blade_echo',
  'alchemist_cloud',
  'stasis_dome',
  'parapet',
  'beacon',
  'snare',
  'lime',
  'charge',
];

export function encodeClassSkillZonesWire(
  zones?: readonly ClassSkillZoneEntity[],
): CompactWireClassSkillZone[] | undefined {
  if (!zones || zones.length === 0) return undefined;
  return zones.map((z) => {
    const ki = CLASS_ZONE_KINDS.indexOf(z.kind);
    return [
      z.id,
      ki >= 0 ? ki : 0,
      z.ownerSlot,
      q1(z.x),
      q1(z.y),
      q1(z.radius),
      q2(z.timer),
      q2(z.maxTimer),
      z.color,
      z.secondaryColor,
      ...(z.angle ? [q2(z.angle)] : []),
    ] as CompactWireClassSkillZone;
  });
}

export function decodeClassSkillZonesWire(
  wire?: readonly CompactWireClassSkillZone[],
): ClassSkillZoneEntity[] | undefined {
  if (!wire || wire.length === 0) return undefined;
  return wire.map((z) => ({
    id: z[0],
    kind: CLASS_ZONE_KINDS[z[1]] ?? 'convergence_seal',
    ownerSlot: z[2],
    x: z[3],
    y: z[4],
    radius: z[5],
    timer: z[6],
    maxTimer: z[7],
    color: z[8],
    secondaryColor: z[9],
    damage: 0,
    flags: [],
    ...(z[10] !== undefined ? { angle: z[10] } : {}),
  }));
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
    ...(hub.visitor ? { vi: hub.visitor } : {}),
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
    ...(Array.isArray(wh.vi) ? { visitor: wh.vi.slice(0, 5) } : {}),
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

export function encodeNullRingsWire(
  rings?: NetWorldSnapshot['nullRings'],
): Array<[number, number, number, number, number, number]> | undefined {
  if (!rings || rings.length === 0) return undefined;
  return rings.map((r) => [r.id, Math.round(r.x), Math.round(r.y), q1(r.radius), Math.round(r.maxRadius), Math.round(r.thickness)]);
}

export function decodeNullRingsWire(
  wire?: readonly [number, number, number, number, number, number][],
): NetWorldSnapshot['nullRings'] {
  if (!wire || wire.length === 0) return undefined;
  return wire.map((r) => ({ id: r[0], x: r[1], y: r[2], radius: r[3], maxRadius: r[4], thickness: r[5] }));
}

export function encodeDeathEchoesWire(
  echoes?: NetWorldSnapshot['deathEchoes'],
): Array<[number, NetWorldSnapshot['enemies'][number]['archetype'], number, number, number, number, number, number, number]> | undefined {
  if (!echoes || echoes.length === 0) return undefined;
  return echoes.map((e) => [
    e.id,
    e.sourceArchetype,
    Math.round(e.x),
    Math.round(e.y),
    Math.round(e.radius),
    q2(e.angle),
    Math.round(e.attackRadius),
    q2(e.timer),
    q2(e.maxTimer),
  ]);
}

export function decodeDeathEchoesWire(
  wire?: readonly [number, NetWorldSnapshot['enemies'][number]['archetype'], number, number, number, number, number, number, number][],
): NetWorldSnapshot['deathEchoes'] {
  if (!wire || wire.length === 0) return undefined;
  return wire.map((e) => ({
    id: e[0],
    sourceArchetype: e[1],
    x: e[2],
    y: e[3],
    radius: e[4],
    angle: e[5],
    attackRadius: e[6],
    timer: e[7],
    maxTimer: e[8],
  }));
}
