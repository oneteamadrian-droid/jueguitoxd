import { getCurrentStageNode } from '../expedition/stageRoomPersistence';
import { buildNetHubSnapshot } from '../hub/cityHubState';
import { buildNetWorldRegionSnapshot } from '../worldRegion/worldRegionNetSync';
import { buildNetTacticalProps } from '../world/tacticalRoomProps';
import { buildDecisionView } from '../../systems/decisionHudSnapshot';
import { getCompanions } from '../../systems/companions';
import { getLine } from '../../systems/lineSoldierTypes';
import { getPlayerMedkitState } from '../../systems/medkitSystem';
import type { NetSquadAllyWound, SquadAllyWound } from '../../systems/squadAllyTypes';
import { serializeNetPlayerSynergy } from '../../systems/synergyEvaluator';
import { buildCoopBossNetPayload } from '../../engine/net/coopBossCodec';
import {
  ENEMY_STATUS_BITS,
  type GamePhase,
  type NetFxEvent,
  type NetPrivateState,
  type NetWorldSnapshot,
  type WeaponId,
} from '../types';
import { NOTCH_RULES } from '../../data/heroKit';
import type { PlayerEntity } from '../types';
import type { World } from '../World';
import { buildNetPlayerAmmo } from './ammoNetSync';
import { buildNetEnemyMarea } from './mareaRankNetCodec';
import { buildNetEnemyWounds } from './woundNetCodec';
import { buildNetNarrativeSnapshot } from './narrativeNetSync';
import type { SceneSnapshot } from '../narrative/sceneDirector';

/** Rounds to 1 decimal (keeps the JSON small: positions do not need more precision on screen). */
const r1 = (n: number): number => Math.round(n * 10) / 10;
/** Rounds to 2 decimals (timers). */
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** Deaths per weapon rounded down to the last notch: the picture is all a guest needs. */
function notchedKills(p: PlayerEntity): { weaponKills?: Partial<Record<WeaponId, number>> } {
  const step = NOTCH_RULES.killsPerNotch;
  const cut = Object.entries(p.weaponKills ?? {})
    .filter(([, kills]) => kills >= step)
    .map(([id, kills]) => [id, Math.min(NOTCH_RULES.maxNotches, Math.floor(kills / step)) * step] as const);
  return cut.length > 0 ? { weaponKills: Object.fromEntries(cut) } : {};
}

/**
 * Host -> everyone. A compact picture of the dynamic world. Static room geometry travels separately
 * (once per room) as a `room` event; wire quantization & delta caching run in `netSnapshotCodec.ts`.
 */
export function buildNetSnapshot(
  world: World,
  ctx: {
    tick: number;
    phase: GamePhase;
    roomSerial: number;
    modalSecondsLeft: number;
    fx: NetFxEvent[];
    ackSeqBySlot?: ReadonlyMap<number, number>;
    activeScene?: SceneSnapshot | null;
  },
): NetWorldSnapshot {
  const room = world.room;
  const projectiles: NetWorldSnapshot['projectiles'] = [];
  world.projectiles.forEachActive((p) => {
    projectiles.push({
      id: p.id,
      owner: p.owner,
      kind: p.kind,
      x: r1(p.x),
      y: r1(p.y),
      vx: Math.round(p.vx),
      vy: Math.round(p.vy),
      radius: r1(p.radius),
      color: p.color,
      ...(p.isHeavyTelegraph ? { isHeavyTelegraph: true } : {}),
      ...(p.parryReflected ? { parryReflected: true } : {}),
      ...(p.overcharged ? { overcharged: true } : {}),
      ...(p.relicTint ? { relicTint: p.relicTint } : {}),
    });
  });

  return {
    tick: ctx.tick,
    roomSerial: ctx.roomSerial,
    modalOwnerSlot: world.modalOwnerSlot,
    modalSecondsLeft: r1(ctx.modalSecondsLeft),
    phase: ctx.phase,
    seed: world.seed,
    roomNumber: room.roomNumber,
    floorNumber: room.floorNumber,
    isBonusRoom: room.isBonusRoom,
    entryDirection: room.entryDirection,
    exitUnlocked: room.exitGate.unlocked,
    score: world.score,
    gold: Math.round(world.shards),
    curses: world.curses,
    combo: r2(world.combo),
    bossIntroTimer: r2(world.bossIntroTimer),
    gashaponMessage: world.gashaponMessage,
    upgradeMode: world.upgradeMode,
    bossWeaponOffer: world.bossWeaponOffer,
    pendingWeaponOffer: world.pendingWeaponOffer,
    upgradeChoiceIds: [],
    defeatReason: world.defeatReason,
    players: world.players.map((p) => {
      const ackSeq = ctx.ackSeqBySlot?.get(p.slot);
      const weaponCooldowns: Partial<Record<WeaponId, number>> = {};
      let hasWeaponCooldowns = false;
      for (const k of Object.keys(p.weaponCooldowns) as WeaponId[]) {
        const rem = p.weaponCooldowns[k];
        if (rem !== undefined && rem > 0) {
          weaponCooldowns[k] = r2(rem);
          hasWeaponCooldowns = true;
        }
      }
      return {
        slot: p.slot,
        name: p.name,
        x: r1(p.x),
        y: r1(p.y),
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        ...(p.dashTimer > 0 ? { dashDirX: r2(p.dashDirX), dashDirY: r2(p.dashDirY) } : {}),
        ...(ackSeq && ackSeq > 0 ? { lastProcessedSeq: ackSeq } : {}),
        aimAngle: r2(p.aimAngle),
        hp: p.hp,
        maxHp: p.maxHp,
        mana: Math.round(p.mana),
        maxMana: p.maxMana,
        downed: p.hp <= 0,
        reviveProgress: r2(p.reviveProgress),
        invulnTimer: r2(p.invulnTimer),
        hitFlashTimer: r2(p.hitFlashTimer),
        dashTimer: r2(p.dashTimer),
        dashCooldownTimer: r2(p.dashCooldownTimer),
        meleeCooldownTimer: r2(p.meleeCooldownTimer),
        abilityCooldownTimer: r2(p.abilityCooldownTimer),
        hyperReflexTimer: r2(p.hyperReflexTimer),
        freezeTimer: r2(p.freezeTimer),
        poisonTimer: r2(p.poisonTimer),
        activeWeapon: p.activeWeapon,
        unlockedWeapons: p.unlockedWeapons,
        weaponLevels: p.weaponLevels,
        ...notchedKills(p),
        ...(hasWeaponCooldowns ? { weaponCooldowns } : {}),
        appearance: p.appearance,
        walkDistance: r1(p.walkDistance),
        trackingActive: p.trackingActive,
        trackingBeamEndX: r1(p.trackingBeamEndX),
        trackingBeamEndY: r1(p.trackingBeamEndY),
        ...(p.weaponCharge > 0 ? { weaponCharge: r1(p.weaponCharge * 100) / 100 } : {}),
        ...(p.beamHeat > 0 ? { beamHeat: r1(p.beamHeat * 100) / 100 } : {}),
        ...(p.classId ? { classId: p.classId } : {}),
        ...((p.classSkillCooldownTimer ?? 0) > 0 ? { classSkillCooldownTimer: r2(p.classSkillCooldownTimer ?? 0) } : {}),
        ...((p.classShieldCharges ?? 0) > 0 ? { classShieldCharges: p.classShieldCharges } : {}),
        ...(p.pressureLevel > 0 ? { pressureLevel: r2(p.pressureLevel) } : {}),
        ...(p.lockOnProgress > 0 ? { lockOnProgress: r2(p.lockOnProgress) } : {}),
        ...((p.parryWindowTimer ?? 0) > 0 ? { parryWindowTimer: r2(p.parryWindowTimer ?? 0) } : {}),
        ...((p.parryCooldown ?? 0) > 0 ? { parryCooldown: r2(p.parryCooldown ?? 0) } : {}),
        ...((p.triggerHeat ?? 0) > 0 ? { triggerHeat: r2(p.triggerHeat ?? 0) } : {}),
        ...((p.manaSpendPauseSec ?? 0) > 0 ? { manaSpendPauseSec: r2(p.manaSpendPauseSec ?? 0) } : {}),
        ...(p.lowManaFlashTimer > 0 ? { lowManaFlashTimer: r2(p.lowManaFlashTimer) } : {}),
        ...buildNetPlayerAmmo(world, p),
        ...((p.commitmentSlowTimer ?? 0) > 0 ? { commitmentSlowTimer: r2(p.commitmentSlowTimer ?? 0) } : {}),
        ...(() => {
          const pk = world.runtime.synergyBySlot?.[p.slot]?.activePeak;
          return pk && pk.remainingSec > 0
            ? {
                peakFantasyId: pk.fantasyId,
                peakRemainingSec: r2(pk.remainingSec),
                peakDurationSec: r2(pk.durationSec),
              }
            : {};
        })(),
      };
    }),
    enemies: world.enemies.map((e) => {
      const statusMask =
        ((e.stunTimer ?? 0) > 0 ? ENEMY_STATUS_BITS.STUN : 0) |
        ((e.fractureTimer ?? 0) > 0 ? ENEMY_STATUS_BITS.FRACTURE : 0) |
        ((e.burnTimer ?? 0) > 0 ? ENEMY_STATUS_BITS.BURN : 0) |
        ((e.bleedTimer ?? 0) > 0 ? ENEMY_STATUS_BITS.BLEED : 0) |
        ((e.markTimer ?? 0) > 0 ? ENEMY_STATUS_BITS.MARK : 0);
      return {
        id: e.id,
        archetype: e.archetype,
        isElite: e.isElite,
        ...(e.eliteAffix ? { eliteAffix: e.eliteAffix } : {}),
        ...(e.eliteTriggered ? { eliteTriggered: true } : {}),
        isBoss: e.isBoss,
        ...(e.bossArchetype ? { bossArchetype: e.bossArchetype } : {}),
        bossName: e.bossName,
        bossPhase: e.bossPhase,
        ...(e.phaseTransitionTimer > 0 ? { phaseTransitionTimer: r2(e.phaseTransitionTimer) } : {}),
        ...(e.bossTelegraphKind ? { bossTelegraphKind: e.bossTelegraphKind } : {}),
        x: r1(e.x),
        y: r1(e.y),
        radius: r1(e.radius),
        hp: Math.round(e.hp),
        maxHp: Math.round(e.maxHp),
        shield: Math.round(e.shield),
        maxShield: Math.round(e.maxShield),
        angle: r2(e.angle),
        hitFlashTimer: r2(e.hitFlashTimer),
        freezeTimer: r2(e.freezeTimer),
        poisonTimer: r2(e.poisonTimer),
        feintFlash: r2(e.feintFlash),
        attackState: e.attackState,
        attackTimer: r2(e.attackTimer),
        telegraphAngle: r2(e.telegraphAngle),
        telegraphDuration: r2(e.telegraphDuration),
        blinkTargetX: Math.round(e.blinkTargetX),
        blinkTargetY: Math.round(e.blinkTargetY),
        dying: e.dying,
        deathTimer: r2(e.deathTimer),
        maxDeathTimer: r2(e.maxDeathTimer),
        ...(e.isHeavyTelegraph ? { isHeavyTelegraph: true } : {}),
        ...(e.activeAffix ? { activeAffix: e.activeAffix } : {}),
        ...(statusMask > 0 ? { statusMask } : {}),
        ...(e.stingerStacks > 0 ? { stingerStacks: Math.round(e.stingerStacks) } : {}),
        ...(e.rpgAffix ? { rpgAffix: e.rpgAffix } : {}),
        ...(e.bossVariantId ? { bossVariantId: e.bossVariantId } : {}),
        ...(() => {
          const vs = e.verbState;
          if (!e.telegraphTier && !e.ruleAffixes?.length && !vs) return {};
          return {
            verbVisual: {
              ...(e.telegraphTier ? { telegraphTier: e.telegraphTier } : {}),
              ...(e.ruleAffixes?.length ? { ruleAffixes: [...e.ruleAffixes] } : {}),
              ...(vs?.shieldFacingAngle !== undefined ? { shieldFacingAngle: r2(vs.shieldFacingAngle) } : {}),
              ...((vs?.shieldBrokenTimer ?? 0) > 0 ? { shieldBrokenTimer: r2(vs?.shieldBrokenTimer ?? 0) } : {}),
              ...((vs?.channelTimer ?? 0) > 0 ? { channelTimer: r2(vs?.channelTimer ?? 0) } : {}),
              ...((vs?.channelDuration ?? 0) > 0 ? { channelDuration: r2(vs?.channelDuration ?? 0) } : {}),
              ...(vs?.tetherTargetIds && vs.tetherTargetIds.length > 0 ? { tetherTargetIds: vs.tetherTargetIds.slice(0, 4) } : {}),
              ...((vs?.phasedTimer ?? 0) > 0 ? { phasedTimer: r2(vs?.phasedTimer ?? 0) } : {}),
              ...((vs?.exposedTimer ?? 0) > 0 ? { exposedTimer: r2(vs?.exposedTimer ?? 0) } : {}),
              ...((vs?.primedBlastTimer ?? 0) > 0 ? { primedBlastTimer: r2(vs?.primedBlastTimer ?? 0) } : {}),
              ...(vs?.aegisOrbitAngle !== undefined ? { aegisOrbitAngle: r2(vs.aegisOrbitAngle) } : {}),
              ...((vs?.gravityPullTimer ?? 0) > 0 ? { gravityPullTimer: r2(vs?.gravityPullTimer ?? 0) } : {}),
              ...((vs?.gravitySlashTimer ?? 0) > 0 ? { gravitySlashTimer: r2(vs?.gravitySlashTimer ?? 0) } : {}),
              ...((vs?.thermalVentWindup ?? 0) > 0 ? { thermalVentWindup: r2(vs?.thermalVentWindup ?? 0) } : {}),
              ...(vs?.reflectionPreview ? { reflectionPreview: { ...vs.reflectionPreview } } : {}),
            },
          };
        })(),
        ...(e.fallenEchoAllyId
          ? {
              fallenEchoAllyId: e.fallenEchoAllyId,
              fallenEchoState: {
                cooldown: r2(e.fallenEchoState?.cooldown ?? 0),
                shieldTimer: r2(e.fallenEchoState?.shieldTimer ?? 0),
                shieldAngle: r2(e.fallenEchoState?.shieldAngle ?? 0),
              },
            }
          : {}),
        ...(e.risenFromCorpseId !== undefined ? { risenFromCorpseId: e.risenFromCorpseId } : {}),
        ...(e.infection ? { infection: e.infection } : {}),
        ...buildNetEnemyMarea(e),
        ...buildNetEnemyWounds(e),
        ...(e.echoName
          ? { echoName: { ...e.echoName, waverRemaining: r2(e.echoName.waverRemaining), recognizeSec: r2(e.echoName.recognizeSec) } }
          : {}),
        ...(e.activeAffix && e.activeAffixState
          ? {
              activeAffixVisual: {
                activeWindow: r2(e.activeAffixState.activeWindow),
                ...((e.activeAffixState.windupTimer ?? 0) > 0
                  ? { windupTimer: r2(e.activeAffixState.windupTimer ?? 0) }
                  : {}),
                facingAngle: r2(e.activeAffixState.facingAngle),
                ...(e.activeAffixState.linkedIds.length > 0
                  ? { linkedIds: e.activeAffixState.linkedIds.slice(0, 6) }
                  : {}),
                ...(e.activeAffixState.blinkTargetX !== undefined && e.activeAffixState.blinkTargetY !== undefined
                  ? {
                      blinkTargetX: Math.round(e.activeAffixState.blinkTargetX),
                      blinkTargetY: Math.round(e.activeAffixState.blinkTargetY),
                    }
                  : {}),
              },
            }
          : {}),
      };
    }),
    projectiles,
    hazards: world.hazards
      .filter((h) => !h.detonated)
      .map((h) => ({
        id: h.id,
        kind: h.kind,
        x: Math.round(h.x),
        y: Math.round(h.y),
        radius: h.radius,
        hp: h.hp,
        maxHp: h.maxHp,
        hitFlashTimer: r2(h.hitFlashTimer),
      })),
    pickups: world.pickups.map((p) => ({
      id: p.id,
      kind: p.kind,
      x: r1(p.x),
      y: r1(p.y),
      radius: p.radius,
      value: p.value,
    })),
    statusZones: world.statusZones.map((z) => ({ ...z })),
    ...(world.classSkillZones.length > 0
      ? { classSkillZones: world.classSkillZones.map((z) => ({ ...z, flags: [...z.flags] })) }
      : {}),
    mortarTelegraphs: world.mortarTelegraphs.map((m) => ({ ...m })),
    ...(world.turrets.length > 0 ? { turrets: world.turrets.map((t) => ({ ...t })) } : {}),
    ...(world.bossBeams.length > 0 ? { bossBeams: world.bossBeams.map((b) => ({ ...b })) } : {}),
    ...(world.encounter.bossTauntTimer > 0 && world.encounter.bossTaunt
      ? { bossTaunt: world.encounter.bossTaunt }
      : {}),
    ...(room.mutator && room.mutator !== 'none' ? { roomMutator: room.mutator } : {}),
    ...(world.encounter.ambushTotalWaves > 1 ? { ambushWave: world.encounter.ambushWave } : {}),
    pet: world.pet
      ? {
          kind: world.pet.kind,
          name: world.pet.name,
          abilityLabel: world.pet.abilityLabel,
          x: r1(world.pet.x),
          y: r1(world.pet.y),
          facing: r2(world.pet.facing),
          bobPhase: r2(world.pet.bobPhase),
        }
      : null,
    sanctuaryState: {
      altarUsed: room.bonusAltar?.used,
      gashaponUses: room.gashapon?.usesLeft,
      gashaponExploded: room.gashapon?.exploded,
      obeliskState: room.challengeObelisk?.state,
      obeliskWave: room.challengeObelisk?.currentWave,
      npc: room.npc ? { ...room.npc } : undefined,
      weaponDrop: room.weaponDrop && !room.weaponDrop.collected ? { ...room.weaponDrop } : undefined,
      weaponDropCollected: room.weaponDrop?.collected,
      doorRewardClaimed: getCurrentStageNode(world)?.doorRewardClaimed,
      secretWallOpened: room.secretWall?.opened,
      narrativeUsed: room.narrativeLandmark?.used,
    },
    ...(world.route.currentNodeId ? { routeNodeId: world.route.currentNodeId } : {}),
    ...(world.route.visitedNodeIds.length > 0 ? { visitedNodeIds: [...world.route.visitedNodeIds] } : {}),
    ...(world.doorVote?.active
      ? {
          doorVote: {
            active: true,
            timeLeftSec: r1(world.doorVote.timeLeftSec),
            votesBySlot: { ...world.doorVote.votesBySlot },
            hostSlot: world.doorVote.hostSlot,
            options: [...world.doorVote.options],
          },
        }
      : {}),
    ...(ctx.phase === 'hub' ? { hubState: buildNetHubSnapshot(world) } : {}),
    ...(world.runtime.worldRegion ? { worldRegion: buildNetWorldRegionSnapshot(world) } : {}),
    ...(ctx.phase !== 'hub' ? (() => { const tp = buildNetTacticalProps(world); return tp.length > 0 ? { tacticalProps: tp } : {}; })() : {}),
    ...(world.runtime.nullRings.length > 0
      ? {
          nullRings: world.runtime.nullRings.map((r) => ({
            id: r.id,
            x: Math.round(r.x),
            y: Math.round(r.y),
            radius: r1(r.radius),
            maxRadius: Math.round(r.maxRadius),
            thickness: Math.round(r.thickness),
          })),
        }
      : {}),
    ...(world.runtime.deathEchoes.length > 0
      ? {
          deathEchoes: world.runtime.deathEchoes.map((d) => ({
            id: d.id,
            sourceArchetype: d.sourceArchetype,
            x: Math.round(d.x),
            y: Math.round(d.y),
            radius: Math.round(d.radius),
            angle: r2(d.angle),
            attackRadius: Math.round(d.attackRadius),
            timer: r2(d.timer),
            maxTimer: r2(d.maxTimer),
          })),
        }
      : {}),
    ...(() => { const cb = buildCoopBossNetPayload(world); return cb ? { coopBoss: cb } : {}; })(),
    ...buildNetEncounterFields(world),
    ...(() => { const nv = buildNetNarrativeSnapshot(world, ctx.activeScene); return nv ? { narrative: nv } : {}; })(),
    fxEvents: ctx.fx,
  };
}

/** Reinforcement telegraphs, squad ally and Echo charges; omitted entirely when inactive. */
function buildNetEncounterFields(
  world: World,
): Pick<NetWorldSnapshot, 'pendingWaveTelegraphs' | 'squadAlly' | 'companions' | 'line' | 'fallenEchoCharges' | 'namePlate' | 'risingCorpses'> {
  const waves = world.encounter.pendingWaveTelegraphs ?? [];
  const squad = world.runtime.squadAlly;
  const ally = squad?.activeAlly;
  const companions = getCompanions(world);
  const line = getLine(world);
  const echoCharges = world.runtime.fallenEcho?.pendingCharges ?? [];
  const plate = world.runtime.echoNames?.plate;
  const corpses = world.runtime.risingCorpses;
  return {
    ...(corpses.length > 0
      ? {
          risingCorpses: corpses.map(({ id, archetype, x, y, angle, radius, isElite, elapsed }) => (
            { id, archetype, x: r1(x), y: r1(y), angle: r2(angle), radius: r1(radius), isElite, elapsed: r2(elapsed) }
          )),
        }
      : {}),
    ...(plate ? { namePlate: { ...plate } } : {}),
    ...(waves.length > 0 ? { pendingWaveTelegraphs: waves.map((t) => ({ ...t, timer: r2(t.timer) })) } : {}),
    ...(squad
      ? {
          squadAlly: {
            assignedAllyId: squad.assignedAllyId,
            activeAlly: ally
              ? {
                  id: ally.id,
                  x: r1(ally.x),
                  y: r1(ally.y),
                  facing: r2(ally.facing),
                  bobPhase: r2(ally.bobPhase),
                  actionCooldown: r2(ally.actionCooldown),
                  shieldPulseTimer: r2(ally.shieldPulseTimer),
                  shieldPulseAngle: r2(ally.shieldPulseAngle),
                }
              : null,
            wound: toNetWound(squad.wound),
            pendingCharges: squad.pendingCharges.map(roundSatchelCharge),
            decision: squad.decision,
            preserveCooldownMult: squad.preserveCooldownMult,
            sacrificeDamageBonusPct: squad.sacrificeDamageBonusPct,
          },
        }
      : {}),
    ...(companions.length > 0
      ? {
          companions: companions.map((c) => ({
            id: c.id, x: r1(c.x), y: r1(c.y), facing: r2(c.facing), lit: c.lit, names: c.names, up: c.up, stands: c.stands, wound: toNetWound(c.wound),
            ...(c.tracer ? { shot: { x: r1(c.tracer.toX), y: r1(c.tracer.toY) } } : {}),
          })),
        }
      : {}),
    ...(line && line.soldiers.length + line.props.length > 0
      ? {
          line: {
            soldiers: line.soldiers.map((s) => ({
              id: s.id, kind: s.kind, x: r1(s.x), y: r1(s.y), facing: r2(s.facing), gesture: s.gesture, armed: s.armed, fights: s.fights, fade: r2(s.fade),
              wound: toNetWound(s.wound), ...(s.tracer ? { shot: { x: r1(s.tracer.toX), y: r1(s.tracer.toY) } } : {}),
            })),
            props: line.props.map((p) => ({ ...p, x: r1(p.x), y: r1(p.y), amount: r2(p.amount) })),
          },
        }
      : {}),
    ...(echoCharges.length > 0 ? { fallenEchoCharges: echoCharges.map(roundSatchelCharge) } : {}),
  };
}

/** Who is blocked and which line is pending stay with the host. */
const toNetWound = (w: SquadAllyWound): NetSquadAllyWound => ({
  state: w.state, aguante: w.aguante, invulnTimer: r2(w.invulnTimer), retireTimer: r2(w.retireTimer), coverProgress: r2(w.coverProgress), bandaged: w.bandaged,
});

function roundSatchelCharge<
  T extends { startX: number; startY: number; targetX: number; targetY: number; fuseRemaining: number },
>(c: T): T {
  return {
    ...c,
    startX: r1(c.startX),
    startY: r1(c.startY),
    targetX: r1(c.targetX),
    targetY: r1(c.targetY),
    fuseRemaining: r2(c.fuseRemaining),
  };
}

/** Host -> one squad member. Anything that only matters to that player (stats, upgrade offers). */
export function buildPrivateState(world: World, slot: number, modalSecondsLeft: number): NetPrivateState | null {
  const p = world.getPlayerBySlot(slot);
  if (!p) return null;
  const ownsModal = world.modalOwnerSlot === slot;
  return {
    stats: { ...p.stats },
    synergies: { ...p.synergies },
    relics: { ...p.relics },
    relicOrder: [...p.relicOrder],
    synergy: serializeNetPlayerSynergy(world, slot),
    appliedUpgrades: [...world.appliedUpgrades],
    rerollCost: world.getRerollCost(),
    modalOwnerSlot: world.modalOwnerSlot,
    upgradeMode: world.upgradeMode,
    upgradeChoices: ownsModal ? world.upgradeChoices.map((c) => ({ ...c })) : [],
    bossWeaponOffer: ownsModal ? world.bossWeaponOffer : null,
    pendingWeaponOffer: ownsModal ? world.pendingWeaponOffer : null,
    modalSecondsLeft,
    decisions: world.withPlayer(p, () => buildDecisionView(world, p)),
    medkit: { ...getPlayerMedkitState(world, p) },
  };
}
