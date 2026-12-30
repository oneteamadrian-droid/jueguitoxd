import type { CharacterAppearance, NetWorldSnapshot, PickupKind, WeaponId } from '../../core/types';
import type { InfectionPhase } from '../../data/infection';
import { decodeEchoNameWire, encodeEchoNameWire } from './echoNamesNetCodec';
import { decodeMareaRankWire, encodeMareaRankWire } from '../../core/net/mareaRankNetCodec';
import { decodeWoundWire, encodeWoundWire } from '../../core/net/woundNetCodec';
import { decodeFallenEchoWire, encodeFallenEchoWire } from './encounterNetCodec';
import {
  decodeEnemyTacticalWire,
  decodePlayerTacticalWire,
  encodeEnemyTacticalWire,
  encodePlayerTacticalWire,
} from './netTacticalCodec';
import {
  q1,
  q2,
  type CompactPlayerMeta,
  type CompactWireEnemy,
  type CompactWireHazard,
  type CompactWirePickup,
  type CompactWirePlayer,
} from './netProtocol';

export const ATTACK_STATES = ['idle', 'windup', 'active', 'recovery'] as const;
/** Travels as an index: new kinds go at the end. */
export const PICKUP_KINDS: readonly PickupKind[] = ['vitality', 'shard', 'mana', 'ammo_light', 'ammo_heavy', 'ammo_explosive'];

export const FALLBACK_APPEARANCE: CharacterAppearance = {
  helmet: 'spartan',
  backGear: 'jetpack',
  shoulderStyle: 'heavy',
  armorColor: '#475569',
  visorColor: '#38bdf8',
};

export function encodePlayerFieldWire(
  p: NetWorldSnapshot['players'][number],
  isNewRoom: boolean,
  lastPlayerMeta: Map<number, string>,
): CompactWirePlayer {
  const meta: CompactPlayerMeta = {
    n: p.name,
    ap: p.appearance,
    uw: p.unlockedWeapons,
    wl: p.weaponLevels,
    ...(p.weaponKills ? { wk: p.weaponKills } : {}),
    ...(p.classId ? { cl: p.classId } : {}),
  };
  const metaKey = JSON.stringify(meta);
  const sendMeta = isNewRoom || lastPlayerMeta.get(p.slot) !== metaKey;
  if (sendMeta) lastPlayerMeta.set(p.slot, metaKey);

  const flags = (p.downed ? 1 : 0) | (p.trackingActive ? 2 : 0);
  const out: CompactWirePlayer = {
    s: p.slot,
    x: q1(p.x),
    y: q1(p.y),
    a: q2(p.aimAngle),
    hp: p.hp,
    mh: p.maxHp,
    mn: Math.round(p.mana),
    mm: p.maxMana,
    wd: Math.round(p.walkDistance),
    aw: p.activeWeapon,
  };
  if (p.vx) out.vx = Math.round(p.vx);
  if (p.vy) out.vy = Math.round(p.vy);
  if (p.dashTimer > 0 && p.dashDirX !== undefined && p.dashDirY !== undefined) {
    out.dx = q2(p.dashDirX);
    out.dy = q2(p.dashDirY);
  }
  if (p.lastProcessedSeq) out.ak = p.lastProcessedSeq;
  if (flags) out.fl = flags;
  if (p.reviveProgress > 0) out.rv = q2(p.reviveProgress);
  if (p.invulnTimer > 0) out.iv = q2(p.invulnTimer);
  if (p.hitFlashTimer > 0) out.hf = q2(p.hitFlashTimer);
  if (p.dashTimer > 0) out.dt = q2(p.dashTimer);
  if (p.dashCooldownTimer > 0) out.dc = q2(p.dashCooldownTimer);
  if (p.meleeCooldownTimer > 0) out.mc = q2(p.meleeCooldownTimer);
  if (p.abilityCooldownTimer > 0) out.ac = q2(p.abilityCooldownTimer);
  if (p.hyperReflexTimer > 0) out.hr = q2(p.hyperReflexTimer);
  if (p.freezeTimer > 0) out.fz = q2(p.freezeTimer);
  if (p.poisonTimer > 0) out.ps = q2(p.poisonTimer);
  if (p.trackingActive) out.tr = [Math.round(p.trackingBeamEndX), Math.round(p.trackingBeamEndY)];
  if (p.weaponCharge && p.weaponCharge > 0) out.wc = q2(p.weaponCharge);
  if (p.weaponCooldowns) out.wcd = p.weaponCooldowns;
  if (p.beamHeat && p.beamHeat > 0) out.bh = q2(p.beamHeat);
  if (p.classSkillCooldownTimer && p.classSkillCooldownTimer > 0) out.cs = q2(p.classSkillCooldownTimer);
  if (p.classShieldCharges && p.classShieldCharges > 0) out.sh = p.classShieldCharges;
  encodePlayerTacticalWire(p, out);
  if (sendMeta) out.m = meta;
  return out;
}

export function decodePlayerFieldWire(
  wp: CompactWirePlayer,
  playerMeta: Map<number, CompactPlayerMeta>,
): NetWorldSnapshot['players'][number] {
  if (wp.m) playerMeta.set(wp.s, wp.m);
  const cached = playerMeta.get(wp.s);
  const flags = wp.fl ?? 0;
  return {
    slot: wp.s,
    name: cached?.n ?? `J${wp.s + 1}`,
    x: wp.x,
    y: wp.y,
    vx: wp.vx ?? 0,
    vy: wp.vy ?? 0,
    ...(wp.dx !== undefined ? { dashDirX: wp.dx } : {}),
    ...(wp.dy !== undefined ? { dashDirY: wp.dy } : {}),
    ...(wp.ak !== undefined ? { lastProcessedSeq: wp.ak } : {}),
    aimAngle: wp.a,
    hp: wp.hp,
    maxHp: wp.mh,
    mana: wp.mn,
    maxMana: wp.mm,
    downed: (flags & 1) !== 0,
    reviveProgress: wp.rv ?? 0,
    invulnTimer: wp.iv ?? 0,
    hitFlashTimer: wp.hf ?? 0,
    dashTimer: wp.dt ?? 0,
    dashCooldownTimer: wp.dc ?? 0,
    meleeCooldownTimer: wp.mc ?? 0,
    abilityCooldownTimer: wp.ac ?? 0,
    hyperReflexTimer: wp.hr ?? 0,
    freezeTimer: wp.fz ?? 0,
    poisonTimer: wp.ps ?? 0,
    activeWeapon: wp.aw,
    unlockedWeapons: cached?.uw ?? [wp.aw],
    weaponLevels: cached?.wl ?? ({ [wp.aw]: 1 } as Record<WeaponId, number>),
    ...(cached?.wk ? { weaponKills: cached.wk } : {}),
    appearance: cached?.ap ?? FALLBACK_APPEARANCE,
    walkDistance: wp.wd,
    trackingActive: (flags & 2) !== 0,
    trackingBeamEndX: wp.tr ? wp.tr[0] : 0,
    trackingBeamEndY: wp.tr ? wp.tr[1] : 0,
    ...(wp.wc !== undefined ? { weaponCharge: wp.wc } : {}),
    ...(wp.wcd ? { weaponCooldowns: { ...wp.wcd } } : {}),
    ...(wp.bh !== undefined ? { beamHeat: wp.bh } : {}),
    ...(cached?.cl ? { classId: cached.cl } : {}),
    ...(wp.cs !== undefined ? { classSkillCooldownTimer: wp.cs } : {}),
    ...(wp.sh !== undefined ? { classShieldCharges: wp.sh } : {}),
    ...decodePlayerTacticalWire(wp),
  };
}

export function encodeEnemyFieldWire(e: NetWorldSnapshot['enemies'][number]): CompactWireEnemy {
  const asIdx = ATTACK_STATES.indexOf(e.attackState);
  const out: CompactWireEnemy = {
    id: e.id,
    ar: e.archetype,
    x: q1(e.x),
    y: q1(e.y),
    r: q1(e.radius),
    hp: Math.round(e.hp),
    mh: Math.round(e.maxHp),
    a: q2(e.angle),
    as: asIdx >= 0 ? asIdx : 0,
  };
  if (e.attackTimer > 0) out.at = q2(e.attackTimer);
  if (e.shield > 0) out.sh = Math.round(e.shield);
  if (e.maxShield > 0) out.ms = Math.round(e.maxShield);
  if (e.hitFlashTimer > 0) out.hf = q2(e.hitFlashTimer);
  if (e.freezeTimer > 0) out.fz = q2(e.freezeTimer);
  if (e.poisonTimer > 0) out.ps = q2(e.poisonTimer);
  if (e.feintFlash > 0) out.ff = q2(e.feintFlash);
  if (e.telegraphDuration > 0) {
    out.ta = q2(e.telegraphAngle);
    out.td = q2(e.telegraphDuration);
  }
  if (e.blinkTargetX || e.blinkTargetY) {
    out.bx = Math.round(e.blinkTargetX);
    out.by = Math.round(e.blinkTargetY);
  }
  if (e.dying) {
    out.dy = 1;
    out.dt = q2(e.deathTimer);
    out.mdt = q2(e.maxDeathTimer);
  }
  if (e.isElite) out.el = 1;
  if (e.eliteAffix) out.ea = e.eliteAffix;
  if (e.eliteTriggered) out.et = 1;
  if (e.isBoss) {
    out.bs = 1;
    if (e.bossArchetype) out.ba = e.bossArchetype;
    if (e.bossName) out.bn = e.bossName;
    out.bp = e.bossPhase;
    if (e.phaseTransitionTimer && e.phaseTransitionTimer > 0) out.pt = q2(e.phaseTransitionTimer);
    if (e.bossTelegraphKind) out.btk = e.bossTelegraphKind;
  }
  encodeEnemyTacticalWire(e, out);
  const fallenEcho = encodeFallenEchoWire(e);
  if (fallenEcho) out.fe = fallenEcho;
  const echoName = encodeEchoNameWire(e);
  if (echoName) out.en = echoName;
  if (e.risenFromCorpseId !== undefined) out.lv = e.risenFromCorpseId;
  if (e.infection) out.iv = [e.infection.phase, ...e.infection.fused];
  const marea = encodeMareaRankWire(e.marea);
  const wounds = encodeWoundWire(e.wounds);
  if (marea) out.mr = marea;
  if (wounds) out.wd = wounds;
  return out;
}

export function decodeEnemyFieldWire(we: CompactWireEnemy): NetWorldSnapshot['enemies'][number] {
  return {
    id: we.id,
    archetype: we.ar,
    isElite: we.el === 1,
    ...(we.ea ? { eliteAffix: we.ea } : {}),
    ...(we.et === 1 ? { eliteTriggered: true } : {}),
    isBoss: we.bs === 1,
    ...(we.ba ? { bossArchetype: we.ba } : {}),
    ...(we.bn ? { bossName: we.bn } : {}),
    bossPhase: we.bp ?? 1,
    ...(we.pt !== undefined ? { phaseTransitionTimer: we.pt } : {}),
    ...(we.btk ? { bossTelegraphKind: we.btk } : {}),
    x: we.x,
    y: we.y,
    radius: we.r,
    hp: we.hp,
    maxHp: we.mh,
    shield: we.sh ?? 0,
    maxShield: we.ms ?? 0,
    angle: we.a,
    hitFlashTimer: we.hf ?? 0,
    freezeTimer: we.fz ?? 0,
    poisonTimer: we.ps ?? 0,
    feintFlash: we.ff ?? 0,
    attackState: ATTACK_STATES[we.as] ?? 'idle',
    attackTimer: we.at ?? 0,
    telegraphAngle: we.ta ?? 0,
    telegraphDuration: we.td ?? 0,
    blinkTargetX: we.bx ?? 0,
    blinkTargetY: we.by ?? 0,
    dying: we.dy === 1,
    deathTimer: we.dt ?? 0,
    maxDeathTimer: we.mdt ?? 0,
    ...decodeEnemyTacticalWire(we),
    ...decodeFallenEchoWire(we.fe),
    ...decodeEchoNameWire(we.en, we.x, we.y),
    ...(we.lv !== undefined ? { risenFromCorpseId: we.lv } : {}),
    ...(we.iv?.length ? { infection: { phase: we.iv[0] as InfectionPhase, fused: we.iv.slice(1) } } : {}),
    ...decodeMareaRankWire(we.mr),
    ...decodeWoundWire(we.wd),
  };
}

export function encodeHazardsWire(hazards: NetWorldSnapshot['hazards']): CompactWireHazard[] {
  return hazards.map((h) => [
    h.id,
    h.kind,
    Math.round(h.x),
    Math.round(h.y),
    h.radius,
    h.hp,
    h.maxHp,
    q2(h.hitFlashTimer),
  ]);
}

export function decodeHazardsWire(raw: readonly CompactWireHazard[]): NetWorldSnapshot['hazards'] {
  return raw.map((wh) => ({
    id: wh[0],
    kind: wh[1],
    x: wh[2],
    y: wh[3],
    radius: wh[4],
    hp: wh[5],
    maxHp: wh[6],
    hitFlashTimer: wh[7],
  }));
}

export function encodePickupsWire(pickups: NetWorldSnapshot['pickups']): CompactWirePickup[] {
  return pickups.map((p) => {
    const idx = PICKUP_KINDS.indexOf(p.kind);
    return [p.id, idx >= 0 ? idx : 1, q1(p.x), q1(p.y), p.radius, p.value];
  });
}

export function decodePickupsWire(raw?: readonly CompactWirePickup[]): NetWorldSnapshot['pickups'] {
  return (raw ?? []).map((wk) => ({
    id: wk[0],
    kind: PICKUP_KINDS[wk[1]] ?? 'shard',
    x: wk[2],
    y: wk[3],
    radius: wk[4],
    value: wk[5],
  }));
}
