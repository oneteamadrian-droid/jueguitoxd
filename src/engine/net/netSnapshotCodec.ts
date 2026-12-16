import type { CharacterAppearance, NetWorldSnapshot, WeaponId } from '../../core/types';
import { decodeWorldRegionWire, encodeWorldRegionWire } from '../../core/worldRegion/worldRegionNetSync';
import { decodeCoopBossWire, encodeCoopBossWire } from './coopBossCodec';
import {
  decodeClassSkillZonesWire,
  decodeDeathEchoesWire,
  decodeEnemyTacticalWire,
  decodeHubStateWire,
  decodeNullRingsWire,
  decodePlayerTacticalWire,
  decodeProjectileWire,
  decodeTacticalPropsWire,
  encodeClassSkillZonesWire,
  encodeDeathEchoesWire,
  encodeEnemyTacticalWire,
  encodeHubStateWire,
  encodeNullRingsWire,
  encodePlayerTacticalWire,
  encodeProjectileWire,
  encodeTacticalPropsWire,
} from './netTacticalCodec';
import {
  isCompactWireSnapshot,
  q1,
  q2,
  type CompactPlayerMeta,
  type CompactRoomMeta,
  type CompactWireEnemy,
  type CompactWireHazard,
  type CompactWirePickup,
  type CompactWirePlayer,
  type CompactWireProjectile,
  type CompactWireSnapshot,
} from './netProtocol';

const ATTACK_STATES = ['idle', 'windup', 'active', 'recovery'] as const;
const PICKUP_KINDS = ['vitality', 'shard', 'mana'] as const;

const FALLBACK_APPEARANCE: CharacterAppearance = {
  helmet: 'spartan',
  backGear: 'jetpack',
  shoulderStyle: 'heavy',
  armorColor: '#475569',
  visorColor: '#38bdf8',
};

/**
 * Stateful host-side wire encoder: quantizes coordinates/velocities/angles and caches
 * static per-room & per-player metadata so only dynamic combat deltas travel at 30 Hz.
 */
export class SnapshotDeltaEncoder {
  private lastRoomSerial = -1;
  private lastRoomMetaKey = '';
  private lastPlayerMeta = new Map<number, string>();
  private lastHazardsKey = '';

  public reset(): void {
    this.lastRoomSerial = -1;
    this.lastRoomMetaKey = '';
    this.lastPlayerMeta.clear();
    this.lastHazardsKey = '';
  }

  public encode(snap: NetWorldSnapshot): CompactWireSnapshot {
    const isNewRoom = snap.roomSerial !== this.lastRoomSerial;
    if (isNewRoom) {
      this.reset();
      this.lastRoomSerial = snap.roomSerial;
    }

    const roomMeta: CompactRoomMeta = {
      sd: snap.seed,
      rn: snap.roomNumber,
      fn: snap.floorNumber,
      ...(snap.isBonusRoom ? { br: 1 as const } : {}),
      ed: snap.entryDirection,
    };
    const roomMetaKey = `${roomMeta.sd}|${roomMeta.rn}|${roomMeta.fn}|${roomMeta.br ?? 0}|${roomMeta.ed}`;
    const sendRoomMeta = isNewRoom || roomMetaKey !== this.lastRoomMetaKey;
    if (sendRoomMeta) this.lastRoomMetaKey = roomMetaKey;

    const pl: CompactWirePlayer[] = snap.players.map((p) => {
      const meta: CompactPlayerMeta = {
        n: p.name,
        ap: p.appearance,
        uw: p.unlockedWeapons,
        wl: p.weaponLevels,
        ...(p.classId ? { cl: p.classId } : {}),
      };
      const metaKey = JSON.stringify(meta);
      const sendMeta = isNewRoom || this.lastPlayerMeta.get(p.slot) !== metaKey;
      if (sendMeta) this.lastPlayerMeta.set(p.slot, metaKey);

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
    });

    const en: CompactWireEnemy[] = snap.enemies.map((e) => {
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
      return out;
    });

    const pr: CompactWireProjectile[] = snap.projectiles.map(encodeProjectileWire);

    const hz: CompactWireHazard[] = snap.hazards.map((h) => [
      h.id,
      h.kind,
      Math.round(h.x),
      Math.round(h.y),
      h.radius,
      h.hp,
      h.maxHp,
      q2(h.hitFlashTimer),
    ]);
    const hzKey = JSON.stringify(hz);
    const sendHz = isNewRoom || hzKey !== this.lastHazardsKey;
    if (sendHz) this.lastHazardsKey = hzKey;

    const pk: CompactWirePickup[] = snap.pickups.map((p) => {
      const idx = PICKUP_KINDS.indexOf(p.kind);
      return [p.id, (idx >= 0 ? idx : 1) as 0 | 1 | 2, q1(p.x), q1(p.y), p.radius, p.value];
    });

    const wire: CompactWireSnapshot = {
      v: 2,
      t: snap.tick,
      rs: snap.roomSerial,
      p: snap.phase,
      mo: snap.modalOwnerSlot,
      sc: snap.score,
      g: snap.gold,
      cb: q2(snap.combo),
      um: snap.upgradeMode,
      pl,
      en,
      pr,
    };

    if (snap.modalSecondsLeft > 0) wire.ms = q1(snap.modalSecondsLeft);
    if (snap.exitUnlocked) wire.eu = 1;
    if (snap.curses > 0) wire.cu = snap.curses;
    if (snap.bossIntroTimer > 0) wire.bi = q2(snap.bossIntroTimer);
    if (snap.gashaponMessage) wire.gm = snap.gashaponMessage;
    if (snap.bossWeaponOffer) wire.bw = snap.bossWeaponOffer;
    if (snap.pendingWeaponOffer) wire.pw = snap.pendingWeaponOffer;
    if (snap.defeatReason) wire.dr = snap.defeatReason;
    if (sendRoomMeta) wire.rm = roomMeta;
    if (sendHz) wire.hz = hz;
    if (pk.length > 0) wire.pk = pk;
    if (snap.statusZones.length > 0) wire.sz = snap.statusZones;
    const wireClassZones = encodeClassSkillZonesWire(snap.classSkillZones);
    if (wireClassZones) wire.cz = wireClassZones;
    if (snap.mortarTelegraphs.length > 0) wire.mg = snap.mortarTelegraphs;
    if (snap.bossBeams && snap.bossBeams.length > 0) wire.bb = snap.bossBeams;
    if (snap.turrets && snap.turrets.length > 0) wire.tu = snap.turrets;
    if (snap.bossTaunt) wire.bt = snap.bossTaunt;
    if (snap.roomMutator) wire.mt = snap.roomMutator;
    if (snap.ambushWave) wire.aw = snap.ambushWave;
    if (snap.pet) {
      wire.pet = [
        snap.pet.kind,
        snap.pet.name,
        snap.pet.abilityLabel,
        q1(snap.pet.x),
        q1(snap.pet.y),
        q2(snap.pet.facing),
        q2(snap.pet.bobPhase),
      ];
    }
    if (snap.sanctuaryState) wire.sa = snap.sanctuaryState;
    if (snap.routeNodeId) wire.rni = snap.routeNodeId;
    if (snap.visitedNodeIds && snap.visitedNodeIds.length > 0) wire.vni = snap.visitedNodeIds;
    if (snap.doorVote?.active) wire.dv = snap.doorVote;
    const wireHub = encodeHubStateWire(snap.hubState);
    if (wireHub) wire.hs = wireHub;
    const wireWr = encodeWorldRegionWire(snap.worldRegion);
    if (wireWr) wire.wr = wireWr;
    const wireProps = encodeTacticalPropsWire(snap.tacticalProps);
    if (wireProps) wire.tp = wireProps;
    const wireRings = encodeNullRingsWire(snap.nullRings);
    if (wireRings) wire.nr = wireRings;
    const wireEchoes = encodeDeathEchoesWire(snap.deathEchoes);
    if (wireEchoes) wire.de = wireEchoes;
    const wireCoopBoss = encodeCoopBossWire(snap.coopBoss);
    if (wireCoopBoss) wire.cx = wireCoopBoss;
    if (snap.fxEvents.length > 0) wire.fx = snap.fxEvents;
    return wire;
  }
}

/**
 * Stateful client-side wire decoder: expands compact v2 delta snapshots back into
 * `NetWorldSnapshot` using cached room & player metadata (or passes v1 snapshots through).
 */
export class SnapshotDeltaDecoder {
  private roomMeta: CompactRoomMeta = { sd: '', rn: 1, fn: 1, ed: 'north' };
  private playerMeta = new Map<number, CompactPlayerMeta>();
  private lastHazards: NetWorldSnapshot['hazards'] = [];
  private lastRoomSerial = -1;

  public reset(): void {
    this.playerMeta.clear();
    this.lastHazards = [];
    this.lastRoomSerial = -1;
  }

  public decode(raw: CompactWireSnapshot | NetWorldSnapshot): NetWorldSnapshot {
    if (!isCompactWireSnapshot(raw)) return raw;
    if (raw.rs !== this.lastRoomSerial) {
      this.lastHazards = [];
      this.lastRoomSerial = raw.rs;
    }
    if (raw.rm) this.roomMeta = raw.rm;

    const players: NetWorldSnapshot['players'] = raw.pl.map((wp) => {
      if (wp.m) this.playerMeta.set(wp.s, wp.m);
      const cached = this.playerMeta.get(wp.s);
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
    });

    const enemies: NetWorldSnapshot['enemies'] = raw.en.map((we) => ({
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
    }));

    const projectiles: NetWorldSnapshot['projectiles'] = raw.pr.map(decodeProjectileWire);

    if (raw.hz !== undefined) {
      this.lastHazards = raw.hz.map((wh) => ({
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

    const pickups: NetWorldSnapshot['pickups'] = (raw.pk ?? []).map((wk) => ({
      id: wk[0],
      kind: PICKUP_KINDS[wk[1]] ?? 'shard',
      x: wk[2],
      y: wk[3],
      radius: wk[4],
      value: wk[5],
    }));

    return {
      tick: raw.t,
      roomSerial: raw.rs,
      modalOwnerSlot: raw.mo,
      modalSecondsLeft: raw.ms ?? 0,
      phase: raw.p,
      seed: this.roomMeta.sd,
      roomNumber: this.roomMeta.rn,
      floorNumber: this.roomMeta.fn,
      isBonusRoom: this.roomMeta.br === 1,
      entryDirection: this.roomMeta.ed,
      exitUnlocked: raw.eu === 1,
      score: raw.sc,
      gold: raw.g,
      curses: raw.cu ?? 0,
      combo: raw.cb,
      bossIntroTimer: raw.bi ?? 0,
      gashaponMessage: raw.gm ?? '',
      upgradeMode: raw.um,
      bossWeaponOffer: raw.bw ?? null,
      pendingWeaponOffer: raw.pw ?? null,
      upgradeChoiceIds: [],
      defeatReason: raw.dr ?? '',
      players,
      enemies,
      projectiles,
      hazards: this.lastHazards,
      pickups,
      statusZones: raw.sz ?? [],
      ...(raw.cz ? { classSkillZones: decodeClassSkillZonesWire(raw.cz) } : {}),
      mortarTelegraphs: raw.mg ?? [],
      ...(raw.bb ? { bossBeams: raw.bb } : {}),
      ...(raw.tu ? { turrets: raw.tu } : {}),
      ...(raw.bt ? { bossTaunt: raw.bt } : {}),
      ...(raw.mt ? { roomMutator: raw.mt } : {}),
      ...(raw.aw ? { ambushWave: raw.aw } : {}),
      pet: raw.pet
        ? {
            kind: raw.pet[0],
            name: raw.pet[1],
            abilityLabel: raw.pet[2],
            x: raw.pet[3],
            y: raw.pet[4],
            facing: raw.pet[5],
            bobPhase: raw.pet[6],
          }
        : null,
      ...(raw.sa ? { sanctuaryState: raw.sa } : {}),
      ...(raw.rni ? { routeNodeId: raw.rni } : {}),
      ...(raw.vni ? { visitedNodeIds: raw.vni } : {}),
      ...(raw.dv ? { doorVote: raw.dv } : {}),
      ...(raw.hs ? { hubState: decodeHubStateWire(raw.hs) } : {}),
      ...(raw.wr ? { worldRegion: decodeWorldRegionWire(raw.wr) } : {}),
      ...(raw.tp ? { tacticalProps: decodeTacticalPropsWire(raw.tp) } : {}),
      ...(raw.nr ? { nullRings: decodeNullRingsWire(raw.nr) } : {}),
      ...(raw.de ? { deathEchoes: decodeDeathEchoesWire(raw.de) } : {}),
      ...(raw.cx ? { coopBoss: decodeCoopBossWire(raw.cx) } : {}),
      fxEvents: raw.fx ?? [],
    };
  }
}
