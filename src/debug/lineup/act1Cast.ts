/**
 * Act 1 cast for the debug lineup. Every member is a real entity built by the game's own factories and painted by the
 * game's own layer functions, so the sheet changes by itself when the art does. Nothing here draws a character.
 */
import { EventBus } from '../../engine/EventBus';
import { SeededRng } from '../../engine/SeededRng';
import { PLAYER_SLOT_PRESETS } from '../../core/config';
import type { EnemyArchetype, EnemyEntity, GameEvents } from '../../core/types';
import { World } from '../../core/World';
import { ECHO_NAME_RULES, type EchoNameId } from '../../data/echoNames';
import { FEEL } from '../../data/feel';
import { RESONANTE_PARAMS } from '../../data/resonanteEntities';
import { FALLEN_ECHO_NAMES, ILSA_SHIELD_PULSE, TEO_SATCHEL_CHARGE, type SquadAllyId } from '../../data/squadAllies';
import { createEnemy, ENEMY_CONFIGS } from '../../entities/Enemy';
import { createPlayer } from '../../entities/Player';
import { drawBrun } from '../../renderer/layers/act1RoomsLayer';
import { enemyTopPx } from '../../renderer/atlas/enemyBodies';
import { drawSinglePlayer } from '../../renderer/layers/actorsLayer';
import { drawEchoNamesLayer } from '../../renderer/layers/echoNamesLayer';
import { drawSingleEnemy } from '../../renderer/layers/enemiesLayer';
import { drawWeaponChargeIndicator } from '../../renderer/layers/exoticProjectilesLayer';
import { drawStandingReyes } from '../../renderer/layers/reyesLayer';
import { drawSquadAlly } from '../../renderer/layers/squadAllyLayer';
import { drawStandingYhara } from '../../renderer/layers/yharaLayer';
import type { PoseState } from '../../renderer/figures/figurePose';
import { FALLEN_ECHO_ARCHETYPES } from '../../systems/fallenEchoSystem';
import { createReyesRunState } from '../../systems/reyesState';
import { createSquadAllyEntity } from '../../systems/squadAllySystem';
import { createSquadAllyWound } from '../../systems/squadAllyTypes';
import { createYharaRunState } from '../../systems/yharaState';
import type { LineupPose } from './lineupRequest';

export type CastKind = 'Protagonista' | 'Vivo' | 'Ruido' | 'Nombre' | 'Resonante';

export interface CastMember {
  readonly id: string;
  readonly label: string;
  readonly kind: CastKind;
  /** World px above the origin where an always-on HP bar starts: the body is measured below it. */
  readonly bodyTopPx?: number;
  /** `bare` drops elite auras and wavering signals, so only the body gets measured. */
  draw(ctx: CanvasRenderingContext2D, stage: LineupStage, pose: LineupPose, clock: number, bare?: boolean): void;
}

export interface LineupStage {
  readonly world: World;
  /** Every member stands on this same spot, so they all share one floor. */
  readonly x: number;
  readonly y: number;
}

/** Where everyone looks: slightly down and to the right. */
const FACING_RAD = 0.35;
const LOOK_DISTANCE_PX = 200;

/** Empty Bastion room with the default hero, independent of what the player has saved. */
export function createLineupStage(): LineupStage {
  const world = new World(new EventBus<GameEvents>(), 'LINEUP');
  world.enemies.length = 0;
  world.room.obstacles = [];
  world.room.wallBlocks = [];
  const preset = PLAYER_SLOT_PRESETS[0];
  world.appearance = {
    helmet: preset.helmet,
    backGear: preset.backGear,
    shoulderStyle: preset.shoulderStyle,
    armorColor: preset.armorColor,
    visorColor: preset.visorColor,
  };
  // Plain slabs: the room centre holds a bright landmark that is not typical floor.
  return { world, x: world.room.width * 0.3, y: world.room.height * 0.6 };
}

const HERO: CastMember = {
  id: 'hero',
  label: 'Protagonista',
  kind: 'Protagonista',
  draw(ctx, { world, x, y }, pose, clock) {
    const p = createPlayer({ x, y }, { slot: world.localSlot });
    p.classId = 'iron_vanguard';
    p.invulnTimer = 0;
    p.aimAngle = FACING_RAD;
    if (pose === 'move') {
      p.vx = p.stats.moveSpeed;
      p.walkDistance = p.vx * clock;
    } else if (pose === 'charge') {
      p.weaponCharging = true;
      p.weaponCharge = 0.6;
    } else if (pose === 'hit') p.hitFlashTimer = FEEL.hitFlash.playerSec;
    else if (pose === 'hurt') p.hp = 1;
    else if (pose === 'fall') p.hp = 0;
    world.enemies.length = 0;
    world.players = [p];
    world.player = p;
    drawSinglePlayer(ctx, world, p, 1, false, clock, lineupPose(pose, clock));
    drawWeaponChargeIndicator(ctx, world, 1);
  },
};

/** Same moment of each pose that the enemies show. */
function lineupPose(pose: LineupPose, clock: number): PoseState {
  if (pose === 'hit') return { pose, clock: 0.6 };
  return { pose, clock: pose === 'fall' || pose === 'charge' ? 0.7 : clock };
}

/** The sheet has no fight to hurt them in, so it asks for those poses by name. */
function ally(id: SquadAllyId, label: string): CastMember {
  return {
    id,
    label,
    kind: 'Vivo',
    draw(ctx, { world, x, y }, pose, clock) {
      const entity = createSquadAllyEntity(id, x, y);
      entity.facing = FACING_RAD;
      if (pose === 'move') entity.bobPhase = clock * 6.8;
      const charging = pose === 'charge';
      if (charging && id === 'ilsa') {
        entity.shieldPulseTimer = ILSA_SHIELD_PULSE.durationSec * 0.6;
        entity.shieldPulseAngle = FACING_RAD;
      }
      const satchel = {
        x: x + 24,
        y,
        startX: x,
        startY: y,
        targetX: x + 40,
        targetY: y + 10,
        fuseRemaining: TEO_SATCHEL_CHARGE.fuseSec - 0.1,
        fuseTotal: TEO_SATCHEL_CHARGE.fuseSec,
        radius: TEO_SATCHEL_CHARGE.radius,
        damage: 0,
        stunSec: 0,
      };
      drawSquadAlly(
        ctx,
        world,
        {
          assignedAllyId: id,
          activeAlly: entity,
          wound: createSquadAllyWound(),
          pendingCharges: charging && id === 'teo' ? [satchel] : [],
          decision: 'pending',
          decisionPromptPending: false,
          sacrificeDamageBonusPct: 0,
          preserveCooldownMult: 1,
        },
        1,
        clock,
        pose === 'charge' ? undefined : lineupPose(pose, clock),
      );
    },
  };
}

const REYES: CastMember = {
  id: 'reyes',
  label: 'Reyes',
  kind: 'Vivo',
  draw(ctx, { x, y }, pose, clock) {
    const entity = createReyesRunState(x, y);
    entity.facing = FACING_RAD;
    drawStandingReyes(ctx, entity, 1, clock, lineupPose(pose, clock));
  },
};

/** On her feet and with the carbine in her hands, as in the minute. */
const YHARA: CastMember = {
  id: 'yhara',
  label: 'Yhara',
  kind: 'Vivo',
  draw(ctx, { x, y }, pose, clock) {
    const entity = createYharaRunState(x, y);
    Object.assign(entity, { phase: 'beside', fade: 1, facing: FACING_RAD });
    drawStandingYhara(ctx, entity, 1, clock, lineupPose(pose, clock));
  },
};

const BRUN: CastMember = {
  id: 'brun',
  label: 'Brun',
  kind: 'Vivo',
  draw: (ctx, { x, y }, pose, clock) => drawBrun(ctx, x, y, false, clock, lineupPose(pose, clock)),
};

function applyEnemyPose(e: EnemyEntity, pose: LineupPose): void {
  if (pose === 'move') e.vx = ENEMY_CONFIGS[e.archetype].baseSpeed;
  else if (pose === 'charge') {
    e.attackState = 'windup';
    e.telegraphAngle = FACING_RAD;
    e.attackTimer = e.telegraphDuration * 0.4;
    if (e.archetype === 'resonante_repetidor') {
      e.verbState = { ...e.verbState, channelTimer: RESONANTE_PARAMS.repetidor.channelSec * 0.4 };
    } else if (e.archetype === 'resonante_portavoz') e.verbState = { ...e.verbState, phasedTimer: 0 };
  } else if (pose === 'hit') e.hitFlashTimer = FEEL.hitFlash.enemySec;
  else if (pose === 'hurt') e.hp = e.maxHp * 0.35;
  else if (pose === 'fall') {
    e.dying = true;
    e.deathTimer = e.maxDeathTimer * 0.35;
  }
}

/** Between the head of an enemy and its HP bar. */
const BAR_GAP_PX = 6;

function enemy(
  id: string,
  label: string,
  kind: CastKind,
  archetype: EnemyArchetype,
  setup?: (e: EnemyEntity) => void,
): CastMember {
  const create = (x: number, y: number): EnemyEntity => {
    const e = createEnemy(1, archetype, { x, y }, 1, new SeededRng(`LINEUP:${id}`));
    e.angle = FACING_RAD;
    setup?.(e);
    return e;
  };
  return {
    id,
    label,
    kind,
    bodyTopPx: enemyTopPx(create(0, 0)) + BAR_GAP_PX,
    draw(ctx, { world, x, y }, pose, clock, bare = false) {
      const e = create(x, y);
      if (bare) {
        e.isElite = false;
        if (e.echoName) Object.assign(e.echoName, { wavered: false, waverRemaining: 0 });
      }
      applyEnemyPose(e, pose);
      world.enemies.length = 0;
      world.enemies.push(e);
      world.player.x = x + Math.cos(FACING_RAD) * LOOK_DISTANCE_PX;
      world.player.y = y + Math.sin(FACING_RAD) * LOOK_DISTANCE_PX;
      drawSingleEnemy(ctx, world, e, 1, clock);
      drawEchoNamesLayer(ctx, world, 1, clock);
    },
  };
}

function named(e: EnemyEntity, nameId: EchoNameId, wavering: boolean): void {
  e.echoName = {
    nameId,
    waverRemaining: wavering ? ECHO_NAME_RULES.waverSec - ECHO_NAME_RULES.waverGraceSec : 0,
    recognizeSec: 0,
    wavered: wavering,
    anchorX: e.x,
    anchorY: e.y,
  };
}

function fallenEcho(allyId: SquadAllyId, label: string): CastMember {
  const archetype = FALLEN_ECHO_ARCHETYPES[allyId];
  return enemy(`echo_${allyId}`, label, 'Nombre', archetype, (e) => {
    e.isElite = true;
    e.bossName = FALLEN_ECHO_NAMES[allyId];
    e.fallenEchoAllyId = allyId;
    e.fallenEchoState = { cooldown: 1, shieldTimer: 0, shieldAngle: 0 };
  });
}

export const ACT1_CAST: readonly CastMember[] = [
  HERO,
  ally('ilsa', 'Ilsa'),
  ally('teo', 'Teo'),
  REYES,
  YHARA,
  BRUN,
  enemy('lia', 'Lía (vacila)', 'Nombre', 'feinter', (e) => named(e, 'lia_estevez', true)),
  fallenEcho('ilsa', 'Eco de Ilsa'),
  fallenEcho('teo', 'Eco de Teo'),
  enemy('repetidor', 'Repetidor con nombre', 'Nombre', 'resonante_repetidor', (e) => named(e, 'rosa_uran', false)),
  enemy('repetidor_noise', 'Repetidor sin nombre', 'Resonante', 'resonante_repetidor'),
  enemy('portavoz', 'Portavoz', 'Resonante', 'resonante_portavoz'),
  enemy('feinter', 'Acechador de Hoja', 'Ruido', 'feinter'),
  enemy('sniper', 'Vigía de Torre', 'Ruido', 'sniper'),
  enemy('lancer', 'Lancero de Hierro', 'Ruido', 'lancer'),
  enemy('bulwark', 'Juggernaut Acorazado', 'Ruido', 'bulwark'),
  enemy('swarmer', 'Garrapata Ósea', 'Ruido', 'swarmer'),
  enemy('zigzag', 'Sabueso Cibernético', 'Ruido', 'zigzag'),
  enemy('aegis_lancer', 'Baluarte', 'Ruido', 'aegis_lancer'),
  enemy('cinder_mortar', 'Artillero', 'Ruido', 'cinder_mortar'),
  enemy('null_sentinel', 'Supresor', 'Ruido', 'null_sentinel'),
  enemy('phase_stalker', 'Cazador', 'Ruido', 'phase_stalker'),
  enemy('rift_siphon', 'Canalizador', 'Ruido', 'rift_siphon'),
  enemy('volatile_husk', 'Disruptor', 'Ruido', 'volatile_husk'),
  enemy('camillero', 'Camillero', 'Ruido', 'camillero'),
  enemy('vertido', 'Vertido', 'Ruido', 'vertido'),
  enemy('zurdo', 'Zurdo', 'Ruido', 'zurdo'),
  enemy('quieto', 'Quieto', 'Ruido', 'quieto'),
  enemy('comensal', 'Comensal', 'Ruido', 'comensal'),
];
