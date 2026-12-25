import type { NetWorldSnapshot } from '../../core/types';
import { decodeWorldRegionWire, encodeWorldRegionWire } from '../../core/worldRegion/worldRegionNetSync';
import { decodeCoopBossWire, encodeCoopBossWire } from './coopBossCodec';
import { decodeEncounterWire, encodeEncounterWire } from './encounterNetCodec';
import {
  decodeClassSkillZonesWire,
  decodeDeathEchoesWire,
  decodeHubStateWire,
  decodeNullRingsWire,
  decodeProjectileWire,
  decodeTacticalPropsWire,
  encodeClassSkillZonesWire,
  encodeDeathEchoesWire,
  encodeHubStateWire,
  encodeNullRingsWire,
  encodeProjectileWire,
  encodeTacticalPropsWire,
} from './netTacticalCodec';
import {
  isCompactWireSnapshot,
  q1,
  q2,
  type CompactPlayerMeta,
  type CompactRoomMeta,
  type CompactWireSnapshot,
} from './netProtocol';
import {
  decodeEnemyFieldWire,
  decodeHazardsWire,
  decodePickupsWire,
  decodePlayerFieldWire,
  encodeEnemyFieldWire,
  encodeHazardsWire,
  encodePickupsWire,
  encodePlayerFieldWire,
} from './netSnapshotFieldHelpers';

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

    const pl = snap.players.map((p) => encodePlayerFieldWire(p, isNewRoom, this.lastPlayerMeta));
    const en = snap.enemies.map(encodeEnemyFieldWire);
    const pr = snap.projectiles.map(encodeProjectileWire);

    const hz = encodeHazardsWire(snap.hazards);
    const hzKey = JSON.stringify(hz);
    const sendHz = isNewRoom || hzKey !== this.lastHazardsKey;
    if (sendHz) this.lastHazardsKey = hzKey;

    const pk = encodePickupsWire(snap.pickups);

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
    encodeEncounterWire(snap, wire);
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

    const players = raw.pl.map((wp) => decodePlayerFieldWire(wp, this.playerMeta));
    const enemies = raw.en.map(decodeEnemyFieldWire);
    const projectiles = raw.pr.map(decodeProjectileWire);
    if (raw.hz !== undefined) this.lastHazards = decodeHazardsWire(raw.hz);
    const pickups = decodePickupsWire(raw.pk);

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
      ...decodeEncounterWire(raw),
      fxEvents: raw.fx ?? [],
    };
  }
}
