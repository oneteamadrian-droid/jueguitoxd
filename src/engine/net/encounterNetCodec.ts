/**
 * Compact wire codec for reinforcement telegraphs, the Act 1 squad ally and Fallen Echoes.
 * Every field is sent in full while it exists and omitted once it ends, so an absent key always means
 * "cleared" (no delta cache that could leave stale markers on guests).
 */
import type { NetWorldSnapshot, PendingWaveSpawnTelegraph } from '../../core/types';
import { SQUAD_ALLY_WOUND_RULES, type FallenAllyId, type SquadAllyId } from '../../data/squadAllies';
import { COMPANION_IDS } from '../../data/companions';
import { LINE_KINDS, LINE_PROP_KINDS } from '../../data/lineSoldiers';
import type { LineGesture } from '../../systems/lineSoldierTypes';
import type { NetSquadAllyWound } from '../../systems/squadAllyTypes';
import { decodeNamePlateWire, encodeNamePlateWire, type CompactWireNamePlate } from './echoNamesNetCodec';
import { decodeCorpsesWire, encodeCorpsesWire, type CompactWireCorpse } from './corpseNetCodec';
import {
  decodeNarrativeWire,
  encodeNarrativeWire,
  type CompactWireNarrativeSnapshot,
} from '../../core/net/narrativeNetSync';
import { q1, q2, type CompactWireSnapshot } from './netProtocol';

type SnapEnemy = NetWorldSnapshot['enemies'][number];
type EncounterFields = Pick<
  NetWorldSnapshot,
  'pendingWaveTelegraphs' | 'squadAlly' | 'companions' | 'line' | 'fallenEchoCharges' | 'namePlate' | 'risingCorpses' | 'narrative'
>;
type SquadDecision = NonNullable<NetWorldSnapshot['squadAlly']>['decision'];

/** [id, x, y, archetype, flags(1=elite, 2=shield), timer, maxTimer, waveIndex, ruleAffix?] */
export type CompactWireWaveTelegraph = [
  number,
  number,
  number,
  PendingWaveSpawnTelegraph['archetype'],
  number,
  number,
  number,
  number,
  PendingWaveSpawnTelegraph['ruleAffix']?,
];

/** [startX, startY, targetX, targetY, fuseRemaining, fuseTotal, radius, damage, stunSec] */
type CompactWireSquadCharge = [number, number, number, number, number, number, number, number, number];
/** [ownerEnemyId, startX, startY, targetX, targetY, fuseRemaining, fuseTotal, radius] */
/** The last one is there only when it is a name of Anhel's list, and not a charge of Teo's. */
type CompactWireEchoCharge = [number, number, number, number, number, number, number, number, string?];

export interface CompactWireSquadAlly {
  /** Assigned ally id. */
  i?: SquadAllyId;
  /** Active ally: [id, x, y, facing, bobPhase, actionCooldown, shieldPulseTimer, shieldPulseAngle] */
  a?: [SquadAllyId, number, number, number, number, number, number, number];
  /** Wound: [condition index, aguante, invulnTimer, retireTimer, coverProgress, bandaged (1)]. Absent = standing and whole. */
  w?: [number, number, number, number, number, number];
  c?: CompactWireSquadCharge[];
  /** Breach decision index (absent = pending). */
  d?: number;
  /** Preserve cooldown multiplier (absent = 1). */
  m?: number;
  /** Sacrifice damage bonus (absent = 0). */
  b?: number;
}

/** [allyId, cooldown, shieldTimer, shieldAngle] */
export type CompactWireFallenEcho = [FallenAllyId, number, number, number];

/** [index in COMPANION_IDS, x, y, facing, flags (1 = lantern lit, 2 = knows names, 4 = on the tower, 8 = in the minute that is theirs), wound or 0, shotX?, shotY?] */
export type CompactWireCompanion = [number, number, number, number, number, NonNullable<CompactWireSquadAlly['w']> | 0, number?, number?];

/** [id, index in LINE_KINDS, x, y, facing, flags (1 = armed, 2 = fights, gesture << 2), fade, wound or 0, shotX?, shotY?] */
type CompactWireLineSoldier = [string, number, number, number, number, number, number, NonNullable<CompactWireSquadAlly['w']> | 0, number?, number?];
/** [id, index in LINE_PROP_KINDS, x, y, amount, cloth (1 = Pact)] */
type CompactWireLineProp = [string, number, number, number, number, number];
const LINE_GESTURES: readonly LineGesture[] = ['still', 'work', 'aim'];

export interface CompactWireEncounterFields {
  wt?: CompactWireWaveTelegraph[];
  sq?: CompactWireSquadAlly;
  co?: CompactWireCompanion[];
  ln?: [CompactWireLineSoldier[], CompactWireLineProp[]];
  ec?: CompactWireEchoCharge[];
  np?: CompactWireNamePlate;
  rc?: CompactWireCorpse[];
  nv?: CompactWireNarrativeSnapshot;
}

const SQUAD_CONDITIONS: readonly NetSquadAllyWound['state'][] = ['active', 'wounded', 'retired'];

function encodeWound(w: NetSquadAllyWound): CompactWireSquadAlly['w'] {
  if (w.state === 'active' && w.aguante === SQUAD_ALLY_WOUND_RULES.maxAguante && w.invulnTimer <= 0 && !w.bandaged) return undefined;
  return [SQUAD_CONDITIONS.indexOf(w.state), w.aguante, q2(w.invulnTimer), q2(w.retireTimer), q2(w.coverProgress), w.bandaged ? 1 : 0];
}

function decodeWound(w: CompactWireSquadAlly['w']): NetSquadAllyWound {
  return {
    state: SQUAD_CONDITIONS[w?.[0] ?? 0] ?? 'active',
    aguante: w?.[1] ?? SQUAD_ALLY_WOUND_RULES.maxAguante,
    invulnTimer: w?.[2] ?? 0,
    retireTimer: w?.[3] ?? SQUAD_ALLY_WOUND_RULES.retireSec,
    coverProgress: w?.[4] ?? 0,
    bandaged: w?.[5] === 1,
  };
}

const SQUAD_DECISIONS: readonly SquadDecision[] = ['pending', 'preserved', 'sacrificed'];

export function encodeEncounterWire(snap: NetWorldSnapshot, wire: CompactWireSnapshot): void {
  const plate = encodeNamePlateWire(snap.namePlate);
  if (plate) wire.np = plate;
  const corpses = encodeCorpsesWire(snap.risingCorpses);
  if (corpses) wire.rc = corpses;
  const narrative = encodeNarrativeWire(snap.narrative);
  if (narrative) wire.nv = narrative;
  if (snap.pendingWaveTelegraphs && snap.pendingWaveTelegraphs.length > 0) {
    wire.wt = snap.pendingWaveTelegraphs.map((t) => {
      const out: CompactWireWaveTelegraph = [
        t.id,
        Math.round(t.x),
        Math.round(t.y),
        t.archetype,
        (t.isElite ? 1 : 0) | (t.hasShield ? 2 : 0),
        q2(t.timer),
        q2(t.maxTimer),
        t.waveIndex,
      ];
      if (t.ruleAffix) out.push(t.ruleAffix);
      return out;
    });
  }
  const sq = snap.squadAlly;
  if (sq) {
    const a = sq.activeAlly;
    const decision = SQUAD_DECISIONS.indexOf(sq.decision);
    const wound = encodeWound(sq.wound);
    wire.sq = {
      ...(sq.assignedAllyId ? { i: sq.assignedAllyId } : {}),
      ...(a
        ? {
            a: [
              a.id,
              q1(a.x),
              q1(a.y),
              q2(a.facing),
              q2(a.bobPhase),
              q2(a.actionCooldown),
              q2(a.shieldPulseTimer),
              q2(a.shieldPulseAngle),
            ],
          }
        : {}),
      ...(wound ? { w: wound } : {}),
      ...(sq.pendingCharges.length > 0
        ? {
            c: sq.pendingCharges.map((c): CompactWireSquadCharge => [
              q1(c.startX),
              q1(c.startY),
              q1(c.targetX),
              q1(c.targetY),
              q2(c.fuseRemaining),
              q2(c.fuseTotal),
              c.radius,
              c.damage,
              q2(c.stunSec),
            ]),
          }
        : {}),
      ...(decision > 0 ? { d: decision } : {}),
      ...(sq.preserveCooldownMult !== 1 ? { m: q2(sq.preserveCooldownMult) } : {}),
      ...(sq.sacrificeDamageBonusPct > 0 ? { b: q2(sq.sacrificeDamageBonusPct) } : {}),
    };
  }
  if (snap.companions && snap.companions.length > 0) {
    wire.co = snap.companions.map((c) => {
      const out: CompactWireCompanion = [
        COMPANION_IDS.indexOf(c.id), q1(c.x), q1(c.y), q2(c.facing), (c.lit ? 1 : 0) | (c.names ? 2 : 0) | (c.up ? 4 : 0) | (c.stands ? 8 : 0), encodeWound(c.wound) ?? 0,
      ];
      if (c.shot) out.push(q1(c.shot.x), q1(c.shot.y));
      return out;
    });
  }
  if (snap.line) {
    wire.ln = [
      snap.line.soldiers.map((s) => {
        const out: CompactWireLineSoldier = [
          s.id, LINE_KINDS.indexOf(s.kind), q1(s.x), q1(s.y), q2(s.facing), (s.armed ? 1 : 0) | (s.fights ? 2 : 0) | (LINE_GESTURES.indexOf(s.gesture) << 2), q2(s.fade), encodeWound(s.wound) ?? 0,
        ];
        if (s.shot) out.push(q1(s.shot.x), q1(s.shot.y));
        return out;
      }),
      snap.line.props.map((p) => [p.id, LINE_PROP_KINDS.indexOf(p.kind), q1(p.x), q1(p.y), q2(p.amount), p.cloth === 'pact' ? 1 : 0]),
    ];
  }
  if (snap.fallenEchoCharges && snap.fallenEchoCharges.length > 0) {
    wire.ec = snap.fallenEchoCharges.map((c): CompactWireEchoCharge => [
      c.ownerEnemyId,
      q1(c.startX),
      q1(c.startY),
      q1(c.targetX),
      q1(c.targetY),
      q2(c.fuseRemaining),
      q2(c.fuseTotal),
      c.radius,
      ...(c.name === undefined ? [] as const : [c.name] as const),
    ]);
  }
}

export function decodeEncounterWire(wire: CompactWireEncounterFields): EncounterFields {
  const { wt, sq, ec } = wire;
  return {
    ...decodeNamePlateWire(wire.np),
    ...decodeCorpsesWire(wire.rc),
    ...decodeNarrativeWire(wire.nv),
    ...(wt
      ? {
          pendingWaveTelegraphs: wt.map((t) => ({
            id: t[0],
            x: t[1],
            y: t[2],
            archetype: t[3],
            isElite: (t[4] & 1) !== 0,
            hasShield: (t[4] & 2) !== 0,
            timer: t[5],
            maxTimer: t[6],
            waveIndex: t[7],
            ...(t[8] ? { ruleAffix: t[8] } : {}),
          })),
        }
      : {}),
    ...(sq
      ? {
          squadAlly: {
            assignedAllyId: sq.i ?? null,
            activeAlly: sq.a
              ? {
                  id: sq.a[0],
                  x: sq.a[1],
                  y: sq.a[2],
                  facing: sq.a[3],
                  bobPhase: sq.a[4],
                  actionCooldown: sq.a[5],
                  shieldPulseTimer: sq.a[6],
                  shieldPulseAngle: sq.a[7],
                }
              : null,
            wound: decodeWound(sq.w),
            pendingCharges: (sq.c ?? []).map((c) => ({
              startX: c[0],
              startY: c[1],
              targetX: c[2],
              targetY: c[3],
              fuseRemaining: c[4],
              fuseTotal: c[5],
              radius: c[6],
              damage: c[7],
              stunSec: c[8],
            })),
            decision: SQUAD_DECISIONS[sq.d ?? 0] ?? 'pending',
            preserveCooldownMult: sq.m ?? 1,
            sacrificeDamageBonusPct: sq.b ?? 0,
          },
        }
      : {}),
    ...(wire.co
      ? {
          companions: wire.co.filter((c) => COMPANION_IDS[c[0]]).map((c) => ({
            id: COMPANION_IDS[c[0]], x: c[1], y: c[2], facing: c[3], lit: (c[4] & 1) !== 0, names: (c[4] & 2) !== 0, up: (c[4] & 4) !== 0, stands: (c[4] & 8) !== 0,
            wound: decodeWound(c[5] || undefined),
            ...(c[6] !== undefined && c[7] !== undefined ? { shot: { x: c[6], y: c[7] } } : {}),
          })),
        }
      : {}),
    ...(wire.ln
      ? {
          line: {
            soldiers: wire.ln[0].filter((s) => LINE_KINDS[s[1]]).map((s) => ({
              id: s[0], kind: LINE_KINDS[s[1]], x: s[2], y: s[3], facing: s[4], armed: (s[5] & 1) !== 0, fights: (s[5] & 2) !== 0, gesture: LINE_GESTURES[s[5] >> 2] ?? 'still', fade: s[6],
              wound: decodeWound(s[7] || undefined),
              ...(s[8] !== undefined && s[9] !== undefined ? { shot: { x: s[8], y: s[9] } } : {}),
            })),
            props: wire.ln[1].filter((p) => LINE_PROP_KINDS[p[1]]).map((p) => ({ id: p[0], kind: LINE_PROP_KINDS[p[1]], x: p[2], y: p[3], amount: p[4], cloth: p[5] === 1 ? 'pact' as const : 'sahri' as const })),
          },
        }
      : {}),
    ...(ec
      ? {
          fallenEchoCharges: ec.map((c) => ({
            ownerEnemyId: c[0],
            startX: c[1],
            startY: c[2],
            targetX: c[3],
            targetY: c[4],
            fuseRemaining: c[5],
            fuseTotal: c[6],
            radius: c[7],
            damage: 1 as const,
            ...(c[8] === undefined ? {} : { name: c[8] }),
          })),
        }
      : {}),
  };
}

export function encodeFallenEchoWire(e: SnapEnemy): CompactWireFallenEcho | undefined {
  if (!e.fallenEchoAllyId) return undefined;
  const st = e.fallenEchoState;
  return [e.fallenEchoAllyId, q2(st?.cooldown ?? 0), q2(st?.shieldTimer ?? 0), q2(st?.shieldAngle ?? 0)];
}

export function decodeFallenEchoWire(
  wire?: CompactWireFallenEcho,
): Pick<SnapEnemy, 'fallenEchoAllyId' | 'fallenEchoState'> {
  if (!wire) return {};
  return {
    fallenEchoAllyId: wire[0],
    fallenEchoState: { cooldown: wire[1], shieldTimer: wire[2], shieldAngle: wire[3] },
  };
}
