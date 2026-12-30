/**
 * Budget-Based Encounter Director & 6 Opposing-Verb Tactical Compositions:
 * 1. Yunque y Martillo: aegis_lancer + cinder_mortar
 * 2. Presión de Recursos: null_sentinel + phase_stalker
 * 3. Reloj de Prioridad: rift_siphon + aegis_lancer
 * 4. Reacción en Cadena: volatile_husk + rift_siphon / dense vanguard
 * 5. Jaula Angular: Elite (prismatic_link) + cinder_mortar
 * 6. Emboscada de Eco: Elite (death_echo) + phase_stalker
 *
 * Enforces deterministic selection (`world.rngs.ai`), co-op composition pressure (NOT HP bloat),
 * Anti-Checkmate Fairness Scheduler (max 2 overlapping T2 impact windows within < 350ms),
 * and strict >= 220px spawn clearance from all active players.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import { recordCodexDiscovery } from '../core/codex';
import { ARENA_CONFIG } from '../core/config';
import { resolveWorldDifficultyContext } from '../core/difficultyCurve';
import type { EnemyArchetype, PlayerEntity, RoomLayout, RuleEliteAffixId, Vec2 } from '../core/types';
import type { World } from '../core/World';
import { findSafeArenaPosition } from '../core/world/worldGeometry';
import { RULE_ELITE_AFFIX_CATALOG } from '../data/eliteAffixes';
import { rollEliteAffix } from '../data/encounters';
import { isNewVerbArchetype, NEW_ENEMY_ARCHETYPE_MAP } from '../data/enemyArchetypesNew';
import { TELEGRAPH_FAIRNESS } from '../data/telegraphRules';
import type { SeededRng } from '../engine/SeededRng';
import { createEnemy } from '../entities/Enemy';
import { ACT_ENCOUNTER_COMPOSITIONS } from './actCompositions';
import { assignRuleEliteAffix } from './enemyAI/ruleEliteAffixes';
import { getCrucibleMinElitesPerSquad } from './crucibleRuntime';
import { maybeNameResonante } from './echoNamesSystem';
import { swapFillerForResonante } from './resonanteSpawning';
import { stackExtraEliteAffixes } from './riftPressureRuntime';
import { countOverlappingT2Impacts, scheduleFairT2ImpactDelay } from './telegraphSystem';

export { countOverlappingT2Impacts, scheduleFairT2ImpactDelay };

export type EncounterCompositionId =
  | 'yunque_y_martillo'
  | 'presion_de_recursos'
  | 'reloj_de_prioridad'
  | 'reaccion_en_cadena'
  | 'jaula_angular'
  | 'emboscada_de_eco'
  | 'red_de_estasis'
  | 'tormenta_de_rele'
  | 'muro_de_escudos'
  | 'turno_de_colada'
  | 'los_mal_recordados'
  | 'retirada_repetida'
  | 'los_del_grano'
  | 'ultima_guardia';

export interface EncounterCompositionDef {
  readonly id: EncounterCompositionId;
  readonly name: string;
  readonly description: string;
  readonly coreArchetypes: readonly Exclude<EnemyArchetype, 'boss'>[];
  readonly fillerArchetypes: readonly Exclude<EnemyArchetype, 'boss'>[];
  readonly forcedEliteAffix?: RuleEliteAffixId;
  readonly eliteArchetype?: Exclude<EnemyArchetype, 'boss'>;
  readonly minStage: number;
}

export const ENCOUNTER_COMPOSITIONS: readonly EncounterCompositionDef[] = [
  {
    id: 'yunque_y_martillo',
    name: 'Yunque y Martillo',
    description: 'Baluarte fija la línea frontal mientras Artillero niega carriles con obuses T2.',
    coreArchetypes: ['aegis_lancer', 'cinder_mortar'],
    fillerArchetypes: ['aegis_lancer', 'cinder_mortar', 'feinter', 'swarmer'],
    minStage: 1,
  },
  {
    id: 'presion_de_recursos',
    name: 'Presión de Recursos',
    description: 'Supresor drena MP y calor mientras Cazador fuerza parries tras fasear a tu espalda.',
    coreArchetypes: ['null_sentinel', 'phase_stalker'],
    fillerArchetypes: ['phase_stalker', 'null_sentinel', 'zigzag', 'feinter'],
    minStage: 1,
  },
  {
    id: 'reloj_de_prioridad',
    name: 'Reloj de Prioridad',
    description: 'Canalizador potencia a Baluarte con prisa y mitigación hasta ser interrumpido.',
    coreArchetypes: ['rift_siphon', 'aegis_lancer', 'aegis_lancer'],
    fillerArchetypes: ['rift_siphon', 'aegis_lancer', 'lancer', 'sniper'],
    minStage: 1,
  },
  {
    id: 'reaccion_en_cadena',
    name: 'Reacción en Cadena',
    description: 'Disruptor irrumpe en vanguardia densa; detónalo para quebrar escudos y canales.',
    coreArchetypes: ['volatile_husk', 'rift_siphon', 'aegis_lancer'],
    fillerArchetypes: ['volatile_husk', 'swarmer', 'aegis_lancer', 'feinter'],
    minStage: 1,
  },
  {
    id: 'jaula_angular',
    name: 'Jaula Angular',
    description: 'Élite con Vínculo Prismático rebota tiros mientras Artillero cierra la escapatoria.',
    coreArchetypes: ['sniper', 'cinder_mortar', 'aegis_lancer'],
    fillerArchetypes: ['cinder_mortar', 'feinter', 'zigzag'],
    forcedEliteAffix: 'prismatic_link',
    eliteArchetype: 'sniper',
    minStage: 1,
  },
  {
    id: 'emboscada_de_eco',
    name: 'Emboscada de Eco',
    description: 'Élite con Eco de Muerte deja réplicas T2 mientras Cazador ataca por la espalda.',
    coreArchetypes: ['aegis_lancer', 'phase_stalker', 'phase_stalker'],
    fillerArchetypes: ['phase_stalker', 'aegis_lancer', 'feinter', 'sniper'],
    forcedEliteAffix: 'death_echo',
    eliteArchetype: 'aegis_lancer',
    minStage: 1,
  },
] as const;

/** Region 2 ("El Sagrario Voltaico") opposing-verb Director squads: (7) Red de Estasis & (8) Tormenta de Relé. */
export const REGION2_ENCOUNTER_COMPOSITIONS: readonly EncounterCompositionDef[] = [
  {
    id: 'red_de_estasis',
    name: 'Red de Estasis',
    description: 'Baluarte Crono frena proyectiles en su cúpula T3 mientras Tejedor de Arco tiende látigos T2.',
    coreArchetypes: ['chrono_bulwark', 'arc_weaver'],
    fillerArchetypes: ['arc_weaver', 'chrono_bulwark', 'null_sentinel', 'feinter'],
    minStage: 2,
  },
  {
    id: 'tormenta_de_rele',
    name: 'Tormenta de Relé',
    description: 'Tejedor de Arco, Cazador y Artillero saturan rieles voltaicos con látigos y obuses T2.',
    coreArchetypes: ['arc_weaver', 'phase_stalker', 'cinder_mortar'],
    fillerArchetypes: ['arc_weaver', 'phase_stalker', 'cinder_mortar', 'volatile_husk'],
    minStage: 2,
  },
] as const;

export const ENCOUNTER_COMPOSITION_MAP: Readonly<Record<EncounterCompositionId, EncounterCompositionDef>> = {
  yunque_y_martillo: ENCOUNTER_COMPOSITIONS[0],
  presion_de_recursos: ENCOUNTER_COMPOSITIONS[1],
  reloj_de_prioridad: ENCOUNTER_COMPOSITIONS[2],
  reaccion_en_cadena: ENCOUNTER_COMPOSITIONS[3],
  jaula_angular: ENCOUNTER_COMPOSITIONS[4],
  emboscada_de_eco: ENCOUNTER_COMPOSITIONS[5],
  red_de_estasis: REGION2_ENCOUNTER_COMPOSITIONS[0],
  tormenta_de_rele: REGION2_ENCOUNTER_COMPOSITIONS[1],
  muro_de_escudos: ACT_ENCOUNTER_COMPOSITIONS[0],
  turno_de_colada: ACT_ENCOUNTER_COMPOSITIONS[1],
  los_mal_recordados: ACT_ENCOUNTER_COMPOSITIONS[2],
  retirada_repetida: ACT_ENCOUNTER_COMPOSITIONS[3],
  los_del_grano: ACT_ENCOUNTER_COMPOSITIONS[4],
  ultima_guardia: ACT_ENCOUNTER_COMPOSITIONS[5],
};

const UNIT_BUDGET_COST: Partial<Record<Exclude<EnemyArchetype, 'boss'>, number>> = {
  aegis_lancer: NEW_ENEMY_ARCHETYPE_MAP.aegis_lancer.threatCost,
  rift_siphon: NEW_ENEMY_ARCHETYPE_MAP.rift_siphon.threatCost,
  cinder_mortar: NEW_ENEMY_ARCHETYPE_MAP.cinder_mortar.threatCost,
  phase_stalker: NEW_ENEMY_ARCHETYPE_MAP.phase_stalker.threatCost,
  null_sentinel: NEW_ENEMY_ARCHETYPE_MAP.null_sentinel.threatCost,
  volatile_husk: NEW_ENEMY_ARCHETYPE_MAP.volatile_husk.threatCost,
  arc_weaver: NEW_ENEMY_ARCHETYPE_MAP.arc_weaver.threatCost,
  chrono_bulwark: NEW_ENEMY_ARCHETYPE_MAP.chrono_bulwark.threatCost,
  camillero: NEW_ENEMY_ARCHETYPE_MAP.camillero.threatCost,
  vertido: NEW_ENEMY_ARCHETYPE_MAP.vertido.threatCost,
  zurdo: NEW_ENEMY_ARCHETYPE_MAP.zurdo.threatCost,
  quieto: NEW_ENEMY_ARCHETYPE_MAP.quieto.threatCost,
  comensal: NEW_ENEMY_ARCHETYPE_MAP.comensal.threatCost,
  swarmer: 1.0,
  feinter: 1.4,
  zigzag: 1.5,
  sniper: 1.8,
  lancer: 1.9,
  blinker: 2.0,
  censor: 2.0,
  mortar: 2.1,
  bulwark: 2.2,
  aegis_warden: 2.3,
  rift_weaver: 2.2,
  harrier: 2.0,
};

const UNIT_ROOM_CAP: Partial<Record<Exclude<EnemyArchetype, 'boss'>, number>> = {
  aegis_lancer: 2,
  rift_siphon: 2,
  cinder_mortar: 2,
  phase_stalker: 2,
  null_sentinel: 2,
  volatile_husk: 3,
  arc_weaver: 2,
  chrono_bulwark: 2,
  camillero: NEW_ENEMY_ARCHETYPE_MAP.camillero.roomCap,
  vertido: NEW_ENEMY_ARCHETYPE_MAP.vertido.roomCap,
  zurdo: NEW_ENEMY_ARCHETYPE_MAP.zurdo.roomCap,
  quieto: NEW_ENEMY_ARCHETYPE_MAP.quieto.roomCap,
  comensal: NEW_ENEMY_ARCHETYPE_MAP.comensal.roomCap,
  mortar: 2,
  sniper: 3,
  bulwark: 2,
  blinker: 2,
  censor: 2,
  aegis_warden: 1,
  rift_weaver: 1,
  harrier: 3,
};

export interface DirectedSquadMemberPlan {
  readonly archetype: Exclude<EnemyArchetype, 'boss'>;
  readonly isElite: boolean;
  readonly ruleAffix?: RuleEliteAffixId;
  readonly position: Vec2;
}

export interface DirectedEncounterPlan {
  readonly composition: EncounterCompositionDef;
  readonly budget: number;
  readonly spentBudget: number;
  readonly members: readonly DirectedSquadMemberPlan[];
}

/**
 * Computes deterministic room encounter threat budget scaled by stage and player count.
 * Co-op adds tactical composition pressure (budget & slots), NOT HP sponge inflation.
 */
export function computeEncounterBudget(stageNumber: number, roomInStage: number, playerCount: number): number {
  const s = Math.max(1, Math.floor(stageNumber));
  const r = Math.max(1, Math.floor(roomInStage));
  const p = Math.max(1, Math.floor(playerCount));
  const base = 10.8 + (s - 1) * 3.4 + (r - 1) * 0.5;
  const coopPressure = (p - 1) * 6.4;
  return +(base + coopPressure).toFixed(2);
}

/** Deterministically picks one of the 6 opposing-verb compositions without back-to-back repeats. */
export function selectEncounterComposition(
  rng: SeededRng,
  stageNumber: number,
  lastCompositionId?: string,
  preferEliteComposition = false,
): EncounterCompositionDef {
  const eligible = ENCOUNTER_COMPOSITIONS.filter((c) => c.minStage <= Math.max(1, stageNumber));
  if (preferEliteComposition) {
    const elitePool = eligible.filter((c) => Boolean(c.forcedEliteAffix) && c.id !== lastCompositionId);
    if (elitePool.length > 0) return rng.pick(elitePool);
  }
  const nonRepeat = eligible.filter((c) => c.id !== lastCompositionId);
  return rng.pick(nonRepeat.length > 0 ? nonRepeat : eligible);
}

function minDistanceToPlayers(pos: Vec2, players: readonly Pick<PlayerEntity, 'x' | 'y'>[]): number {
  let best = Infinity;
  for (let i = 0; i < players.length; i++) {
    const d = Math.hypot(pos.x - players[i].x, pos.y - players[i].y);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Enforces strict >= 220px spawn clearance from ALL active players.
 * Never allows ambush spawns inside the player's reaction bubble.
 */
export function ensureSafeSpawnClearance(
  room: RoomLayout,
  candidatePos: Vec2,
  activePlayers: readonly Pick<PlayerEntity, 'x' | 'y'>[],
  minClearancePx: number = TELEGRAPH_FAIRNESS.minSpawnClearancePx,
): Vec2 {
  const anchors: Array<Pick<PlayerEntity, 'x' | 'y'>> =
    activePlayers.length > 0 ? [...activePlayers] : [room.playerSpawn];

  if (minDistanceToPlayers(candidatePos, anchors) >= minClearancePx) {
    return findSafeArenaPosition(room, candidatePos.x, candidatePos.y, 24, candidatePos);
  }

  // 1. Check all precomputed room enemySpawns for the farthest clear slot
  let bestPt: Vec2 | null = null;
  let bestDist = -1;
  for (let i = 0; i < room.enemySpawns.length; i++) {
    const sp = room.enemySpawns[i];
    const d = minDistanceToPlayers(sp, anchors);
    if (d >= minClearancePx && d > bestDist) {
      bestDist = d;
      bestPt = sp;
    }
  }
  if (bestPt) {
    return findSafeArenaPosition(room, bestPt.x, bestPt.y, 24, bestPt);
  }

  // 2. Deterministic radial push away from nearest player to the room interior
  let nearest = anchors[0];
  let nearestDist = Infinity;
  for (let i = 0; i < anchors.length; i++) {
    const d = Math.hypot(candidatePos.x - anchors[i].x, candidatePos.y - anchors[i].y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = anchors[i];
    }
  }
  const edge = ARENA_CONFIG.wallThickness + 44;
  const fallbackAng = Math.atan2(room.height * 0.5 - nearest.y, room.width * 0.5 - nearest.x);
  const candidates: Vec2[] = [
    {
      x: Math.max(edge, Math.min(room.width - edge, nearest.x + Math.cos(fallbackAng) * (minClearancePx + 64))),
      y: Math.max(edge, Math.min(room.height - edge, nearest.y + Math.sin(fallbackAng) * (minClearancePx + 64))),
    },
    { x: edge + 20, y: edge + 20 },
    { x: room.width - edge - 20, y: edge + 20 },
    { x: edge + 20, y: room.height - edge - 20 },
    { x: room.width - edge - 20, y: room.height - edge - 20 },
  ];

  let chosen = candidates[0];
  let chosenDist = -1;
  for (let i = 0; i < candidates.length; i++) {
    const safe = findSafeArenaPosition(room, candidates[i].x, candidates[i].y, 24, candidates[i]);
    const d = minDistanceToPlayers(safe, anchors);
    if (d > chosenDist) {
      chosenDist = d;
      chosen = safe;
    }
  }
  return chosen;
}

/**
 * Deterministically builds a complete budget-driven opposing-verb encounter plan using `world.rngs.ai`.
 */
export function buildDirectedEncounterPlan(
  world: World,
  options?: {
    compositionId?: EncounterCompositionId;
    extraElites?: number;
    maxUnits?: number;
    extraEnemyCount?: number;
  },
): DirectedEncounterPlan {
  const rng = world.rngs.ai;
  const diff = resolveWorldDifficultyContext(world);
  const stageNumber = diff.stageIndex;
  const roomInStage = Math.max(1, world.room.roomInStage);
  const stageExtra = Math.max(0, options?.extraEnemyCount ?? 0);
  const budget = computeEncounterBudget(stageNumber, roomInStage, world.playerCount) + stageExtra * 1.4;
  const composition = options?.compositionId
    ? ENCOUNTER_COMPOSITION_MAP[options.compositionId]
    : selectEncounterComposition(
        rng,
        stageNumber,
        world.route.lastEncounterType,
        world.room.isEliteRoom || world.room.mutator === 'elite_hunt',
      );

  const isStartRoom = diff.actOrder === 1 && diff.stageIndex === 1 && diff.roomStepFromEntry === 0;
  const maxUnits = Math.min(
    20,
    options?.maxUnits ?? (7 + stageExtra + (world.playerCount - 1) * 4 + Math.floor((stageNumber - 1) * 0.8)),
  );
  const minUnits = Math.min(maxUnits, (isStartRoom ? 7 : 5 + Math.min(2, stageExtra)) + (world.playerCount - 1) * 3);
  const roster: Exclude<EnemyArchetype, 'boss'>[] = [];
  const counts = new Map<Exclude<EnemyArchetype, 'boss'>, number>();
  let spentBudget = 0;

  const tryAdd = (arch: Exclude<EnemyArchetype, 'boss'>, force = false): boolean => {
    const cost = UNIT_BUDGET_COST[arch] ?? 1.6;
    const cap = UNIT_ROOM_CAP[arch] ?? 4;
    if (!force && ((counts.get(arch) ?? 0) >= cap || spentBudget + cost > budget + 0.6)) return false;
    roster.push(arch);
    counts.set(arch, (counts.get(arch) ?? 0) + 1);
    spentBudget = +(spentBudget + cost).toFixed(2);
    return true;
  };

  // 1. Always guarantee the composition's core opposing-verb pair/trio
  for (let i = 0; i < composition.coreArchetypes.length && roster.length < maxUnits; i++) {
    tryAdd(composition.coreArchetypes[i], true);
  }

  // 2. Spend remaining threat budget on coherent fillers
  let guard = 0;
  while (roster.length < maxUnits && (spentBudget < budget - 0.8 || roster.length < minUnits) && guard < 28) {
    guard += 1;
    const pick = rng.pick(composition.fillerArchetypes);
    if (!tryAdd(pick, false)) {
      if (!tryAdd('feinter', false) && !tryAdd('swarmer', false)) {
        tryAdd('swarmer', true);
      }
    }
  }

  // 2b. Resonantes may take one filler slot (own RNG string: `world.rngs.ai` never drifts)
  const resonanteCost = swapFillerForResonante(world, roster, composition.coreArchetypes.length, (a) => UNIT_BUDGET_COST[a] ?? 1.6);
  spentBudget = +(spentBudget + resonanteCost).toFixed(2);

  // 3. Assign rule-altering elite affixes (ZERO flat HP bloat; solo Room 1 stays elite-free unless explicit/elite room)
  const minCrucibleElites = getCrucibleMinElitesPerSquad(world);
  const allowAutoElites = world.room.roomNumber >= 2 || world.playerCount >= 3 || world.room.isEliteRoom || world.room.mutator === 'elite_hunt' || Boolean(options?.compositionId) || minCrucibleElites > 0;
  const baseElites = Math.max(
    minCrucibleElites,
    (allowAutoElites && composition.forcedEliteAffix ? 1 : 0) +
      (world.room.mutator === 'elite_hunt' ? 2 : world.room.isEliteRoom ? 1 : 0) +
      (options?.extraElites ?? 0) +
      (world.playerCount >= 3 ? 1 : 0),
  );
  const eliteCount = Math.min(baseElites, Math.max(0, Math.min(2, roster.length)));

  const activePlayers = world.livingPlayers();
  const anchors = activePlayers.length > 0 ? activePlayers : [world.room.playerSpawn];
  const spawns = world.room.enemySpawns;
  const members: DirectedSquadMemberPlan[] = [];
  const usedAffixes = new Set<RuleEliteAffixId>();

  for (let i = 0; i < roster.length; i++) {
    const arch = roster[i];
    const isElite = i < eliteCount;
    let ruleAffix: RuleEliteAffixId | undefined;
    if (isElite) {
      if (i === 0 && composition.forcedEliteAffix) {
        ruleAffix = composition.forcedEliteAffix;
      } else {
        const remainingAffixes = RULE_ELITE_AFFIX_CATALOG.filter((a) => !usedAffixes.has(a.id));
        ruleAffix = rng.pick(remainingAffixes.length > 0 ? remainingAffixes : RULE_ELITE_AFFIX_CATALOG).id;
      }
      usedAffixes.add(ruleAffix);
    }

    const baseSpawn = spawns.length > 0
      ? spawns[i % spawns.length]
      : { x: world.room.width * 0.5, y: world.room.height * 0.25 };
    const jittered =
      i < spawns.length
        ? baseSpawn
        : { x: baseSpawn.x + rng.range(-48, 48), y: baseSpawn.y + rng.range(-48, 48) };
    const safePos = ensureSafeSpawnClearance(world.room, jittered, anchors);

    members.push({ archetype: arch, isElite, ruleAffix, position: safePos });
  }

  return { composition, budget, spentBudget, members };
}

/** Spawns a directed opposing-verb encounter plan into `world`, auto-unlocking Codex entries. */
export function spawnDirectedEncounter(
  world: World,
  roomNumber: number,
  options?: { compositionId?: EncounterCompositionId; extraElites?: number; extraEnemyCount?: number },
): DirectedEncounterPlan {
  const plan = buildDirectedEncounterPlan(world, options);
  const diff = resolveWorldDifficultyContext(world);
  world.route.lastEncounterType = plan.composition.id;
  world.encounter.encounterType = plan.composition.name;
  world.room.encounterSynergyName = plan.composition.name;

  for (let i = 0; i < plan.members.length; i++) {
    const m = plan.members[i];
    const classicEliteAffix =
      m.isElite && world.room.mutator === 'elite_hunt' ? rollEliteAffix(world.rngs.ai, Math.max(2, diff.stageIndex)) : undefined;
    const enemy = createEnemy(world.allocId(), m.archetype, m.position, diff.stageIndex, world.rngs.ai, {
      isElite: m.isElite,
      eliteAffix: classicEliteAffix,
      ruleAffixes: m.ruleAffix ? [m.ruleAffix] : undefined,
      noHpBloat: true,
      playerCount: world.playerCount,
      actOrder: diff.actOrder,
      stageIndex: diff.stageIndex,
      roomStepFromEntry: diff.roomStepFromEntry,
    });
    const toSpawnAngle = Math.atan2(world.room.playerSpawn.y - m.position.y, world.room.playerSpawn.x - m.position.x);
    enemy.angle = toSpawnAngle;
    if (m.archetype === 'aegis_lancer') {
      (enemy.verbState ??= {}).shieldFacingAngle = toSpawnAngle;
    }
    if (m.ruleAffix) {
      assignRuleEliteAffix(enemy, m.ruleAffix);
    }
    stackExtraEliteAffixes(world, enemy);
    if (isNewVerbArchetype(m.archetype)) {
      recordCodexDiscovery('enemies', m.archetype);
    }
    maybeNameResonante(world, enemy);
    world.enemies.push(enemy);
  }
  world.encounter.initialEnemyCount = world.enemies.length;
  world.encounter.midRoomReinforcementsSpawned = false;
  void roomNumber;
  return plan;
}
