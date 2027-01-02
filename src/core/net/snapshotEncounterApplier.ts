/**
 * Guest hydration for encounter state: reinforcement telegraphs, the Act 1 squad ally, Fallen Echoes, Echo Names,
 * bodies about to rise, null rings and death echoes. The host is the authority, so anything missing from a snapshot is cleared.
 */
import type { AdaptiveInterpolator } from '../../engine/net/netInterpolation';
import { createDefaultFallenEchoRunState } from '../../systems/fallenEchoSystem';
import { resolveEnemyFaction } from '../../systems/corpseRising';
import { COMPANION_RULES } from '../../data/companions';
import { createCompanion, createCompanionRunState } from '../../systems/companionTypes';
import { LINE_RULES } from '../../data/lineSoldiers';
import { createLineSoldier } from '../../systems/lineSoldierTypes';
import { createSquadAllyEntity } from '../../systems/squadAllySystem';
import { createSquadAllyWound } from '../../systems/squadAllyTypes';
import { ensureEchoNamesRunState } from '../../systems/echoNamesSystem';
import type { NetWorldSnapshot } from '../types';
import type { World } from '../World';
import { applyNetEnemyMarea } from './mareaRankNetCodec';
import { applyNetEnemyWounds } from './woundNetCodec';
import { noteStoryVoice } from '../../systems/story/storyLinePlayer';
import { applyNetNarrativeSnapshot } from './narrativeNetSync';

/** Call after `world.enemies` was rebuilt from `snap.enemies` (same order) and before pruning `seen`. */
export function applyNetEncounterSnapshot(
  world: World,
  snap: NetWorldSnapshot,
  interp: AdaptiveInterpolator,
  seen: Set<string>,
  now: number,
): void {
  world.encounter.pendingWaveTelegraphs = (snap.pendingWaveTelegraphs ?? []).map((t) => ({ ...t }));
  applySquadAlly(world, snap.squadAlly, interp, seen, now);
  applyCompanions(world, snap.companions, interp, seen, now);
  applyLine(world, snap.line, interp, seen, now);
  applyFallenEcho(world, snap);
  applyNetNarrativeSnapshot(world, snap.narrative);
  if (snap.narrative?.voice && snap.bossTaunt) noteStoryVoice(world, snap.narrative.voice, snap.bossTaunt);
  if (snap.namePlate) ensureEchoNamesRunState(world).plate = { ...snap.namePlate };
  else if (world.runtime.echoNames) world.runtime.echoNames.plate = null;

  // Rising is the host's: a guest never uses the health or the speed of a body.
  world.runtime.risingCorpses = (snap.risingCorpses ?? []).map((c) => ({ ...c, maxHp: 0, baseSpeed: 0 }));

  world.runtime.nullRings = (snap.nullRings ?? []).map((r) => ({
    id: r.id,
    enemyId: -1,
    x: r.x,
    y: r.y,
    radius: r.radius,
    maxRadius: r.maxRadius,
    speed: 0,
    thickness: r.thickness,
    hitSlots: [],
  }));
  world.runtime.deathEchoes = (snap.deathEchoes ?? []).map((d) => ({
    ...d,
    targetX: d.x,
    targetY: d.y,
    attackKind: 'radial',
  }));
}

function applySquadAlly(
  world: World,
  net: NetWorldSnapshot['squadAlly'],
  interp: AdaptiveInterpolator,
  seen: Set<string>,
  now: number,
): void {
  if (!net) {
    world.runtime.squadAlly = null;
    return;
  }
  const { activeAlly: src, pendingCharges, ...rest } = net;
  const current = world.runtime.squadAlly?.activeAlly;
  // Keep the same entity between snapshots so the interpolator can smooth its movement.
  const ally = src ? (current?.id === src.id ? current : createSquadAllyEntity(src.id, src.x, src.y)) : null;
  if (src && ally) {
    ally.facing = src.facing;
    ally.bobPhase = src.bobPhase;
    ally.actionCooldown = src.actionCooldown;
    ally.shieldPulseTimer = src.shieldPulseTimer;
    ally.shieldPulseAngle = src.shieldPulseAngle;
    interp.pushSample(seen, 'squadAlly', ally, src.x, src.y, now, { estimateVelocity: true });
  }
  world.runtime.squadAlly = {
    ...rest,
    activeAlly: ally,
    // Who is blocked and which line is pending stay with the host.
    wound: { ...createSquadAllyWound(), ...net.wound, returnLinePending: false },
    pendingCharges: pendingCharges.map((c) => ({ ...c })),
    // The breach vote is resolved by the host; guests never open it themselves.
    decisionPromptPending: false,
  };
}

function applyCompanions(
  world: World,
  net: NetWorldSnapshot['companions'],
  interp: AdaptiveInterpolator,
  seen: Set<string>,
  now: number,
): void {
  if (!net) {
    world.runtime.companions = null;
    return;
  }
  const before = world.runtime.companions?.field;
  const field = net.map((src) => {
    const c = before?.find((o) => o.id === src.id) ?? createCompanion(src.id, src);
    Object.assign(c, { facing: src.facing, lit: src.lit, names: src.names, up: src.up, stands: src.stands });
    c.wound = { ...createSquadAllyWound(), ...src.wound, returnLinePending: false };
    c.tracer = src.shot ? { toX: src.shot.x, toY: src.shot.y, timer: COMPANION_RULES.tracerSec } : null;
    interp.pushSample(seen, `companion:${c.id}`, c, src.x, src.y, now, { estimateVelocity: true });
    return c;
  });
  world.runtime.companions = { ...createCompanionRunState(), field };
}

function applyLine(world: World, net: NetWorldSnapshot['line'], interp: AdaptiveInterpolator, seen: Set<string>, now: number): void {
  const sectorId = world.runtime.worldRegion?.activeSectorId;
  if (!net || !sectorId) {
    world.runtime.line = null;
    return;
  }
  const before = world.runtime.line?.soldiers;
  const soldiers = net.soldiers.map((src) => {
    const s = before?.find((o) => o.id === src.id && o.kind === src.kind) ?? createLineSoldier(src.id, src.kind, src);
    Object.assign(s, { facing: src.facing, gesture: src.gesture, armed: src.armed, fights: src.fights, fade: src.fade });
    s.wound = { ...createSquadAllyWound(), ...src.wound, returnLinePending: false };
    s.tracer = src.shot ? { toX: src.shot.x, toY: src.shot.y, timer: LINE_RULES.tracerSec } : null;
    interp.pushSample(seen, `line:${s.id}`, s, src.x, src.y, now, { estimateVelocity: true });
    return s;
  });
  world.runtime.line = { sectorId, soldiers, props: net.props.map((p) => ({ ...p })) };
}

function applyFallenEcho(world: World, snap: NetWorldSnapshot): void {
  for (let i = 0; i < snap.enemies.length; i++) {
    const src = snap.enemies[i];
    const enemy = world.enemies[i];
    enemy.fallenEchoAllyId = src.fallenEchoAllyId;
    enemy.fallenEchoState = src.fallenEchoState ? { ...src.fallenEchoState } : undefined;
    enemy.echoName = src.echoName ? { ...src.echoName } : undefined;
    enemy.risenFromCorpseId = src.risenFromCorpseId;
    enemy.infection = src.infection;
    enemy.faction = resolveEnemyFaction(enemy);
    applyNetEnemyMarea(enemy, src.marea);
    applyNetEnemyWounds(enemy, src.wounds);
  }
  const charges = snap.fallenEchoCharges ?? [];
  if (charges.length > 0) world.runtime.fallenEcho ??= createDefaultFallenEchoRunState();
  if (world.runtime.fallenEcho) world.runtime.fallenEcho.pendingCharges = charges.map((c) => ({ ...c }));
}
