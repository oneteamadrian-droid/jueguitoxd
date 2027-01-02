import type { HazardKind, NetFxEvent, PickupKind } from '../types';
import { isFloatingTextCategory } from '../floatingTextTypes';
import type { GameEvents } from '../gameEventTypes';
import type { World } from '../World';
import { AMMO_TABLE, getPickupCalibre } from '../../data/ammoTable';
import { isDescentCue } from '../../data/descent';
import { CATALYST_MAP, RUN_FANTASY_MAP } from '../../data/runFantasies';
import { FALLEN_ECHO_NAMES, isFallenAllyId } from '../../data/squadAllies';
import { SYNERGY_TIER_THRESHOLDS } from '../../data/synergyBalance';
import { avoidDangerHue, ELEMENTAL_LIGHT_HEX, FRIENDLY_WARM_HEX } from '../../data/visualPalette';
import { playCombatPresentationFx } from './combatPresentationFx';

/** Rounds to 1 decimal (keeps the JSON small: positions do not need more precision on screen). */
const r1 = (n: number): number => Math.round(n * 10) / 10;
/** Rounds to 2 decimals (timers). */
const r2 = (n: number): number => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------------------------
// Effects: host -> clients as tiny events, replayed on the client's own bus so the existing
// audio / camera / hit-stop reactions fire exactly as they do in single player.
// ---------------------------------------------------------------------------------------------

type GameEvent = keyof { [K in keyof GameEvents as string extends K ? never : K]: true };

/**
 * How each event of the host reaches a guest. `fx`: as an effect of its own, below. `cue`: it is only heard or seen,
 * and it is played again on the guest's bus. `own`: the same, and only for the player it names. `itself`: the guest's
 * machine finds it out from the snapshot. `host`: it only decides something, or the radio tells it. A new event has to
 * say which one it is, or the game does not build.
 */
export const HOW_A_GUEST_HEARS: Readonly<Record<GameEvent, 'fx' | 'cue' | 'own' | 'itself' | 'host'>> = {
  shotFired: 'fx', meleeSwung: 'fx', abilityUsed: 'fx', elementalReaction: 'fx', explosion: 'fx', enemyHit: 'fx', enemyKilled: 'fx',
  playerDashed: 'fx', playerDamaged: 'fx', pickupCollected: 'fx', roomCleared: 'fx', bossPhaseChanged: 'fx', enemyAttack: 'fx',
  shieldBroken: 'fx', fantasyTierUnlocked: 'fx', catalystTriggered: 'fx', peakMomentTriggered: 'fx', ammoDryFire: 'fx',
  chaliceDryFire: 'fx', enemyChannelInterrupted: 'fx', shieldClanged: 'fx', fallenEchoSpawned: 'fx', combatPresentation: 'fx',
  // A warning that is not heard is a hit that nobody could avoid.
  enemyTelegraph: 'cue', enemyFeint: 'cue',
  tacticalPropTriggered: 'cue', medkitStarted: 'cue', medkitCompleted: 'cue', wallKnock: 'cue', sluiceDrop: 'cue', descentCue: 'cue',
  weaponName: 'cue', calClap: 'cue', wallLampsExtinguishWave: 'cue', adaPhase3Silence: 'cue', riftRoomEntered: 'cue',
  truceShot: 'cue', reyesShot: 'cue', companionShot: 'cue', reyesFell: 'cue',
  lowMana: 'own', relicAcquired: 'own', synergyActivated: 'own',
  roomMachine: 'itself', radioSetBroken: 'itself', radioTrap: 'itself', radioRested: 'itself', radioFreed: 'itself',
  act1MilitarySilenceChanged: 'itself', act1RoomCue: 'itself', phaseChanged: 'itself',
  // His breath is only heard by Tres. The machine of prizes sounds to the hand that spins it (`actorFeedback.ts`), and what follows you only follows somebody alone.
  somaticFearBeat: 'host', gashaponSpun: 'host', followerStep: 'host', rerollUsed: 'host', medkitCanceled: 'host', playerDowned: 'host', playerRevived: 'host',
  echoNameRested: 'host', squadAllyWound: 'host', companionWound: 'host', centinelaVoiceLine: 'host', act2StoryBeat: 'host', olmedoVoiceLine: 'host',
  olmedoHabitBroken: 'host', olmedoRadioFarewell: 'host', act3StoryBeat: 'host', sovereignVoiceLine: 'host', sovereignRoutineBlocked: 'host',
  sovereignRoutineBroken: 'host', sovereignBlankPlate: 'host', sovereignDefeated: 'host', act4StoryBeat: 'host', adaVoiceLine: 'host',
  adaKaelOpenMicBreath: 'host', act5StoryBeat: 'host', vossVoiceLine: 'host', vossChairSummoned: 'host', vossChairRecognized: 'host',
  vossTapeStagger: 'host', vossDefeatedEchoTurn: 'host',
};

const CUES = (Object.keys(HOW_A_GUEST_HEARS) as GameEvent[]).filter((e) => HOW_A_GUEST_HEARS[e] === 'cue' || HOW_A_GUEST_HEARS[e] === 'own');

function onlyPlain(said: object): NonNullable<NetFxEvent['said']> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(said)) {
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = r1(value);
    else if (typeof value === 'boolean' || (typeof value === 'string' && value.length <= 48)) out[key] = value;
  }
  return out;
}

function replayCue(world: World, { cue, said }: NetFxEvent): void {
  const name = CUES.find((e) => e === cue);
  if (!name || !said) return;
  if (HOW_A_GUEST_HEARS[name] === 'own' && said.slot !== world.localSlot) return;
  if (name === 'descentCue' && !isDescentCue(String(said.kind))) return;
  (world.bus.emit as (event: string, payload: unknown) => boolean).call(world.bus, name, onlyPlain(said));
}

function getPickupFxColor(kind: PickupKind): string {
  const calibre = getPickupCalibre(kind);
  if (calibre) return AMMO_TABLE[calibre].color;
  return kind === 'mana' ? '#38bdf8' : kind === 'vitality' ? '#10b981' : '#f59e0b';
}

const FX_CAPS: Record<string, number> = {
  shot: 8, hit: 10, kill: 8, melee: 4, explosion: 5, enemy_attack: 6,
  reinforcement_spawn: 16, 'text:callout': 8, 'text:warning': 16,
};
const MAX_TEXT_LENGTH = 96;

/** Keeps a snapshot's effect list bounded so a 6-player firefight cannot bloat the packet. */
export function capFxEvents(events: NetFxEvent[]): NetFxEvent[] {
  const counts: Record<string, number> = {};
  const out: NetFxEvent[] = [];
  for (const ev of events) {
    // Each text category has its own budget, so a burst of rewards never costs a guest a warning.
    const key = ev.type === 'text' ? `text:${ev.category}` : ev.type === 'cue' ? `cue:${ev.cue}` : ev.type;
    counts[key] = (counts[key] ?? 0) + 1;
    if (counts[key] <= (FX_CAPS[key] ?? 4)) out.push(ev);
  }
  return out;
}

export function applyNetFx(world: World, ev: NetFxEvent): void {
  const x = ev.x ?? 0;
  const y = ev.y ?? 0;
  switch (ev.type) {
    case 'shot': {
      const angle = ev.angle ?? 0;
      const color = world.getPlayerBySlot(ev.slot ?? -1)?.appearance.visorColor ?? '#38bdf8';
      world.spawnMuzzleFlash(x + Math.cos(angle) * 20, y + Math.sin(angle) * 20, angle, color);
      world.bus.emit('shotFired', { x, y, angle, weapon: ev.weapon ?? 'flick' });
      break;
    }
    case 'melee':
      world.spawnSlashEffect(x, y, ev.angle ?? 0, 58, 2.1);
      world.bus.emit('meleeSwung', { x, y, angle: ev.angle ?? 0, hits: ev.hits ?? 0, deflected: ev.deflected ?? 0 });
      break;
    case 'ability':
      world.spawnShockwave(x, y, 190, '#a78bfa', 0.42);
      world.bus.emit('abilityUsed', { x, y, converted: ev.value ?? 0 });
      break;
    case 'reaction':
      world.spawnShockwave(x, y, 120, '#f97316', 0.34);
      world.bus.emit('elementalReaction', { x, y, kind: ev.kind === 'acid_burst' ? 'acid_burst' : 'thermal_shock' });
      break;
    case 'explosion': {
      const radius = ev.radius ?? 90;
      world.spawnShockwave(x, y, radius, '#f97316', 0.32);
      world.spawnParticles(x, y, '#fb923c', 14, 240, [2.4, 5]);
      world.addFloorDecal(x, y, 'scorch', '#09090b', radius * 0.4, 0.42);
      world.bus.emit('explosion', { x, y, radius, kind: (ev.kind as HazardKind | 'rocket') ?? 'rocket' });
      break;
    }
    case 'hit':
      world.spawnParticles(x, y, ev.isReflexCrit ? '#fde047' : '#e2e8f0', ev.isReflexCrit ? 9 : 4, 170);
      if ((ev.amount ?? 0) > 0) {
        world.spawnLocalFloatingText(
          x,
          y - 18,
          String(Math.round(ev.amount ?? 0)),
          ev.isReflexCrit ? '#fde047' : '#f8fafc',
          'damage',
          ev.isReflexCrit ? 1.2 : 0.9,
          ev.isReflexCrit ? 0 : ev.amount,
        );
      }
      world.bus.emit('enemyHit', {
        enemyId: -1,
        damage: ev.amount ?? 0,
        x,
        y,
        isReflexCrit: Boolean(ev.isReflexCrit),
      });
      break;
    case 'text':
      if (ev.text && isFloatingTextCategory(ev.category)) {
        world.spawnLocalFloatingText(
          x, y, ev.text.slice(0, MAX_TEXT_LENGTH), ev.color ?? '#f8fafc', ev.category, ev.scale ?? 1, ev.amount ?? 0,
        );
      }
      break;
    case 'kill':
      world.spawnParticles(x, y, ev.isBoss ? '#fde047' : FRIENDLY_WARM_HEX, ev.isBoss ? 40 : ev.isElite ? 22 : 12, 260, [2.2, 5]);
      world.spawnShockwave(x, y, ev.isBoss ? 160 : 60, '#f8fafc', 0.3);
      world.bus.emit('enemyKilled', {
        enemyId: -1,
        archetype: ev.archetype ?? 'feinter',
        x,
        y,
        scoreAwarded: 0,
        isBoss: Boolean(ev.isBoss),
        isElite: Boolean(ev.isElite),
      });
      break;
    case 'dash':
      world.spawnDashGhost(x, y, ev.angle ?? 0, world.getPlayerBySlot(ev.slot ?? -1)?.appearance.visorColor ?? '#38bdf8');
      world.bus.emit('playerDashed', { x, y, dirX: ev.dirX ?? 0, dirY: ev.dirY ?? 0 });
      break;
    case 'hurt':
      world.spawnParticles(x, y, '#f43f5e', 14, 250);
      world.bus.emit('playerDamaged', { amount: ev.amount ?? 1, remainingHp: ev.value ?? 0, slot: ev.slot });
      break;
    case 'pickup': {
      const kind = (ev.kind as PickupKind | undefined) ?? 'shard';
      world.spawnParticles(x, y, getPickupFxColor(kind), 7, 140);
      world.bus.emit('pickupCollected', {
        kind,
        value: ev.value ?? 1,
        x,
        y,
      });
      break;
    }
    case 'clear':
      world.bus.emit('roomCleared', {
        roomNumber: world.room.roomNumber,
        floorNumber: world.room.floorNumber,
        isBossRoom: Boolean(ev.isBossRoom),
      });
      break;
    case 'boss_phase':
      world.spawnShockwave(x, y, 220, '#f43f5e', 0.5);
      world.encounter.bossPhaseFlashTimer = 0.65;
      if (ev.taunt) {
        world.encounter.bossTaunt = ev.taunt;
        world.encounter.bossTauntTimer = 2.3;
      }
      world.bus.emit('bossPhaseChanged', { x, y, phase: ev.phase ?? 2, ...(ev.taunt ? { taunt: ev.taunt } : {}) });
      break;
    case 'enemy_attack':
      world.bus.emit('enemyAttack', {
        enemyId: -1,
        archetype: ev.archetype ?? 'feinter',
        x,
        y,
        variant: ev.variant,
      });
      break;
    case 'shield_break':
      world.spawnParticles(x, y, '#7dd3fc', 12, 220);
      world.bus.emit('shieldBroken', { enemyId: -1, x, y });
      break;
    case 'fantasy_tier':
      if (
        ev.fantasyId &&
        RUN_FANTASY_MAP[ev.fantasyId] &&
        typeof ev.tier === 'number' &&
        (SYNERGY_TIER_THRESHOLDS as readonly number[]).includes(ev.tier)
      ) {
        const f = RUN_FANTASY_MAP[ev.fantasyId];
        world.bus.emit('fantasyTierUnlocked', {
          slot: ev.slot ?? 0,
          fantasyId: f.id,
          tier: ev.tier as (typeof SYNERGY_TIER_THRESHOLDS)[number],
          name: f.name,
          color: f.accentColor,
          x,
          y,
        });
      }
      break;
    case 'catalyst':
      if (ev.catalystId && CATALYST_MAP[ev.catalystId]) {
        const c = CATALYST_MAP[ev.catalystId];
        world.spawnShockwave(x, y, 120, avoidDangerHue(c.accentColor), 0.3);
        world.bus.emit('catalystTriggered', {
          slot: ev.slot ?? 0,
          catalystId: c.id,
          name: c.name,
          color: c.accentColor,
          x,
          y,
        });
      }
      break;
    case 'peak_moment':
      if (ev.fantasyId && RUN_FANTASY_MAP[ev.fantasyId]) {
        const f = RUN_FANTASY_MAP[ev.fantasyId];
        world.spawnShockwave(x, y, 195, avoidDangerHue(f.accentColor), 0.44);
        world.spawnParticles(x, y, avoidDangerHue(f.accentColor), 22, 300, [2.4, 5.2]);
        world.bus.emit('peakMomentTriggered', {
          slot: ev.slot ?? 0,
          fantasyId: f.id,
          name: f.peakName,
          color: f.accentColor,
          x,
          y,
          durationSec: ev.durationSec ?? f.peakDurationSec,
        });
      }
      break;
    case 'ammo_dry':
      world.bus.emit('ammoDryFire', { slot: ev.slot ?? 0, x, y });
      break;
    case 'chalice_dry':
      world.bus.emit('chaliceDryFire', { slot: ev.slot ?? 0, x, y });
      break;
    case 'channel_interrupt':
      world.spawnShockwave(x, y, 76, '#22d3ee', 0.3);
      world.bus.emit('enemyChannelInterrupted', { enemyId: -1, x, y, stunnedAllies: ev.hits ?? 0, manaRefund: ev.value ?? 12 });
      break;
    case 'shield_clang':
      world.spawnParticles(x, y, '#fbbf24', 6, 180);
      world.bus.emit('shieldClanged', { enemyId: -1, x, y });
      break;
    case 'cue':
      replayCue(world, ev);
      break;
    case 'echo_spawn':
      if (isFallenAllyId(ev.kind)) {
        world.spawnShockwave(x, y, 92, ELEMENTAL_LIGHT_HEX.void, 0.36);
        world.bus.emit('fallenEchoSpawned', { enemyId: -1, allyId: ev.kind, name: FALLEN_ECHO_NAMES[ev.kind], x, y });
      }
      break;
    case 'reinforcement':
    case 'reinforcement_spawn':
    case 'breach_preserved':
    case 'breach_sacrificed':
    case 'ally_shield':
    case 'ally_shield_block':
    case 'ally_charge':
    case 'ally_blast':
    case 'ally_hit':
    case 'ally_wounded':
    case 'ally_revived':
    case 'ally_retired':
    case 'echo_shield':
    case 'echo_shield_block':
    case 'echo_charge':
    case 'echo_blast':
    case 'echo_warning':
    case 'echo_light':
    case 'repetidor_phrase':
    case 'repetidor_blast':
    case 'portavoz_phrase':
    case 'portavoz_reveal':
    case 'echo_waver':
    case 'echo_revive':
    case 'echo_rested':
    case 'name_plate':
    case 'corpse_cut':
    case 'levantado_rise':
    case 'levantado_fall':
    case 'tower_hit':
    case 'tower_falls':
    case 'lantern_out':
    case 'boss_piece':
    case 'body_wound':
    case 'odd_cue':
      playCombatPresentationFx(world, { ...ev, type: ev.type, x, y });
      break;
    default:
      break;
  }
}

/**
 * Host only: forwards the line that just went on air, or a queue flush (`commId` null).
 * Not subject to the collector's size limit: a lost flush would leave stale lines on the guests.
 */
export function forwardRadioFx(world: World, sink: NetFxEvent[], commId: string | null): void {
  if (world.netRole !== 'host') return;
  sink.push(commId === null ? { type: 'radio_flush' } : { type: 'radio', commId });
}

/** Hooks the host's bus so every gameplay event also becomes a compact FX record for the squad. */
export function bindHostFxCollector(world: World, sink: NetFxEvent[], isRecording: () => boolean): () => void {
  const push = (ev: NetFxEvent): void => {
    if (!isRecording()) return;
    if (sink.length < 120) sink.push(ev);
  };
  const bus = world.bus;
  const offs = [
    bus.on('shotFired', ({ x, y, angle, weapon }) => push({ type: 'shot', x: r1(x), y: r1(y), angle: r2(angle), weapon, slot: world.player.slot })),
    bus.on('meleeSwung', ({ x, y, angle, hits, deflected }) => push({ type: 'melee', x: r1(x), y: r1(y), angle: r2(angle), hits, deflected })),
    bus.on('abilityUsed', ({ x, y, converted }) => push({ type: 'ability', x: r1(x), y: r1(y), value: converted })),
    bus.on('elementalReaction', ({ x, y, kind }) => push({ type: 'reaction', x: r1(x), y: r1(y), kind })),
    bus.on('explosion', ({ x, y, radius, kind }) => push({ type: 'explosion', x: r1(x), y: r1(y), radius, kind })),
    bus.on('enemyHit', ({ x, y, damage, isReflexCrit }) => push({ type: 'hit', x: r1(x), y: r1(y), amount: damage, isReflexCrit })),
    bus.on('enemyKilled', ({ x, y, archetype, isBoss, isElite }) => push({ type: 'kill', x: r1(x), y: r1(y), archetype, isBoss, isElite })),
    bus.on('playerDashed', ({ x, y, dirX, dirY }) =>
      push({ type: 'dash', x: r1(x), y: r1(y), dirX: r2(dirX), dirY: r2(dirY), angle: r2(Math.atan2(dirY, dirX)), slot: world.player.slot }),
    ),
    bus.on('playerDamaged', ({ amount, remainingHp, slot }) => {
      const p = world.getPlayerBySlot(slot ?? world.player.slot);
      push({ type: 'hurt', x: r1(p?.x ?? 0), y: r1(p?.y ?? 0), amount, value: remainingHp, slot });
    }),
    bus.on('pickupCollected', ({ x, y, kind, value }) => push({ type: 'pickup', x: r1(x), y: r1(y), kind, value })),
    bus.on('roomCleared', ({ isBossRoom }) => push({ type: 'clear', isBossRoom })),
    bus.on('bossPhaseChanged', ({ x, y, phase, taunt }) =>
      push({ type: 'boss_phase', x: r1(x), y: r1(y), phase, ...(taunt ? { taunt } : {}) }),
    ),
    bus.on('enemyAttack', ({ x, y, archetype, variant }) => push({ type: 'enemy_attack', x: r1(x), y: r1(y), archetype, variant })),
    bus.on('shieldBroken', ({ x, y }) => push({ type: 'shield_break', x: r1(x), y: r1(y) })),
    bus.on('fantasyTierUnlocked', ({ slot, fantasyId, tier, x, y }) =>
      push({ type: 'fantasy_tier', slot, fantasyId, tier, x: r1(x), y: r1(y) }),
    ),
    bus.on('catalystTriggered', ({ slot, catalystId, x, y }) =>
      push({ type: 'catalyst', slot, catalystId, x: r1(x), y: r1(y) }),
    ),
    bus.on('peakMomentTriggered', ({ slot, fantasyId, x, y, durationSec }) =>
      push({ type: 'peak_moment', slot, fantasyId, x: r1(x), y: r1(y), durationSec: r2(durationSec) }),
    ),
    bus.on('ammoDryFire', ({ slot, x, y }) =>
      push({ type: 'ammo_dry', slot, x: r1(x), y: r1(y) }),
    ),
    bus.on('chaliceDryFire', ({ slot, x, y }) =>
      push({ type: 'chalice_dry', slot, x: r1(x), y: r1(y) }),
    ),
    bus.on('enemyChannelInterrupted', ({ x, y, stunnedAllies, manaRefund }) =>
      push({ type: 'channel_interrupt', x: r1(x), y: r1(y), hits: stunnedAllies, value: manaRefund }),
    ),
    bus.on('shieldClanged', ({ x, y }) =>
      push({ type: 'shield_clang', x: r1(x), y: r1(y) }),
    ),
    bus.on('fallenEchoSpawned', ({ allyId, x, y }) => push({ type: 'echo_spawn', kind: allyId, x: r1(x), y: r1(y) })),
    bus.on('combatPresentation', (fx) => push({ ...fx, x: r1(fx.x), y: r1(fx.y) })),
    ...CUES.map((cue) => bus.on(cue, (said) => push({ type: 'cue', cue, said: onlyPlain(said) }))),
  ];
  // Direct relay instead of a bus event: texts are often spawned inside nested bus handlers (depth-limited).
  world.floatingTextRelay = ({ amount, ...fx }) =>
    push({ type: 'text', ...fx, x: r1(fx.x), y: r1(fx.y), ...(amount > 0 ? { amount } : {}) });
  return () => {
    world.floatingTextRelay = null;
    for (const off of offs) off();
  };
}
