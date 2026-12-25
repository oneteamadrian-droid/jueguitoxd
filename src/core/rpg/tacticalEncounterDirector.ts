/**
 * Tactical Encounter Director:
 * - Classifies all 12 non-boss archetypes into 6 recognizable tactical roles
 *   (anchor, artillery, hunter, disruptor, support, skirmisher).
 * - Progressive stage unlocks so fresh enemies & formations keep appearing beyond Room 5.
 * - 7 distinct encounter categories with anti-repetition memory across consecutive rooms.
 * - Threat budgets, compatibility limits, and geometry-aware spawn placement.
 * Pure headless TypeScript (SeededRng only, zero DOM).
 */
import type { BiomeId, EnemyArchetype, RoomLayout, Vec2 } from '../types';
import { BIOME_ADAPTATION_PROFILES } from '../../data/rpgEncounters';

export type TacticalRole = 'anchor' | 'artillery' | 'hunter' | 'disruptor' | 'support' | 'skirmisher';

export type TacticalEncounterCategoryId =
  | 'priority_kill'
  | 'interruption'
  | 'mobile_survival'
  | 'elite_hunt_squad'
  | 'coordinated_ambush'
  | 'territorial_control'
  | 'tactical_attrition';

export interface TacticalEncounterBlueprint {
  readonly id: TacticalEncounterCategoryId;
  readonly label: string;
  readonly minStage: number;
  readonly requiredRoles: readonly TacticalRole[];
  readonly fillerRoles: readonly TacticalRole[];
  readonly bonusElites: number;
}

export const ARCHETYPE_TACTICAL_ROLE: Readonly<Record<Exclude<EnemyArchetype, 'boss'>, TacticalRole>> = {
  bulwark: 'anchor',
  aegis_warden: 'support',
  aegis_lancer: 'anchor',
  rift_siphon: 'support',
  cinder_mortar: 'artillery',
  phase_stalker: 'hunter',
  null_sentinel: 'disruptor',
  volatile_husk: 'disruptor',
  arc_weaver: 'disruptor',
  chrono_bulwark: 'anchor',
  resonante_repetidor: 'disruptor',
  resonante_portavoz: 'hunter',
  sniper: 'artillery',
  mortar: 'artillery',
  zigzag: 'hunter',
  lancer: 'hunter',
  harrier: 'hunter',
  blinker: 'disruptor',
  censor: 'disruptor',
  rift_weaver: 'disruptor',
  feinter: 'skirmisher',
  swarmer: 'skirmisher',
};

export const ARCHETYPE_THREAT_COST: Readonly<Record<Exclude<EnemyArchetype, 'boss'>, number>> = {
  swarmer: 1.0,
  feinter: 1.4,
  zigzag: 1.5,
  sniper: 1.8,
  lancer: 1.9,
  blinker: 2.0,
  censor: 2.1,
  mortar: 2.2,
  bulwark: 2.3,
  harrier: 2.1,
  aegis_warden: 2.4,
  rift_weaver: 2.3,
  aegis_lancer: 2.2,
  rift_siphon: 2.3,
  cinder_mortar: 2.1,
  phase_stalker: 2.2,
  null_sentinel: 2.0,
  volatile_husk: 1.8,
  arc_weaver: 2.3,
  chrono_bulwark: 2.4,
  resonante_repetidor: 2.2,
  resonante_portavoz: 2.4,
};

/** Max copies of heavy/oppressive archetypes in a single normal room to guarantee dodge lanes. */
const ARCHETYPE_ROOM_LIMITS: Partial<Record<Exclude<EnemyArchetype, 'boss'>, number>> = {
  mortar: 2,
  sniper: 3,
  bulwark: 2,
  aegis_warden: 2,
  rift_weaver: 2,
  censor: 3,
  harrier: 3,
};

export const TACTICAL_ENCOUNTER_BLUEPRINTS: readonly TacticalEncounterBlueprint[] = [
  {
    id: 'priority_kill',
    label: 'Eliminación Prioritaria',
    minStage: 1,
    requiredRoles: ['anchor', 'artillery', 'skirmisher'],
    fillerRoles: ['skirmisher', 'support', 'artillery'],
    bonusElites: 0,
  },
  {
    id: 'mobile_survival',
    label: 'Supervivencia Móvil',
    minStage: 1,
    requiredRoles: ['hunter', 'skirmisher', 'hunter'],
    fillerRoles: ['skirmisher', 'hunter', 'disruptor'],
    bonusElites: 0,
  },
  {
    id: 'coordinated_ambush',
    label: 'Emboscada Coordinada',
    minStage: 1,
    requiredRoles: ['disruptor', 'hunter', 'artillery'],
    fillerRoles: ['hunter', 'skirmisher'],
    bonusElites: 0,
  },
  {
    id: 'interruption',
    label: 'Interrupción Táctica',
    minStage: 2,
    requiredRoles: ['disruptor', 'artillery', 'support'],
    fillerRoles: ['skirmisher', 'disruptor'],
    bonusElites: 0,
  },
  {
    id: 'territorial_control',
    label: 'Control Territorial',
    minStage: 2,
    requiredRoles: ['anchor', 'disruptor', 'artillery'],
    fillerRoles: ['support', 'skirmisher', 'disruptor'],
    bonusElites: 0,
  },
  {
    id: 'elite_hunt_squad',
    label: 'Cacería de Élite',
    minStage: 2,
    requiredRoles: ['support', 'hunter', 'artillery'],
    fillerRoles: ['skirmisher', 'anchor'],
    bonusElites: 1,
  },
  {
    id: 'tactical_attrition',
    label: 'Desgaste Táctico',
    minStage: 3,
    requiredRoles: ['anchor', 'support', 'disruptor', 'hunter'],
    fillerRoles: ['artillery', 'hunter', 'skirmisher'],
    bonusElites: 0,
  },
];

export interface DirectorRngLike {
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
}

/**
 * Aggressive progressive roster pool starting hostile from Stage 1 Room 1:
 * - Stage 1 Room 1: feinter, zigzag, swarmer, sniper, censor
 * - Stage 1 Room 2: + lancer, blinker, bulwark
 * - Stage 1 Rooms 3-4: + aegis_warden, rift_weaver, harrier
 * - Stage 2+: + mortar (full 12-archetype tactical ecosystem)
 */
export function getStageUnlockedArchetypes(stageNumber: number, roomNumber: number): Exclude<EnemyArchetype, 'boss'>[] {
  if (stageNumber <= 1 && roomNumber <= 1) {
    return ['feinter', 'zigzag', 'swarmer', 'sniper', 'censor'];
  }
  if (stageNumber <= 1 && roomNumber === 2) {
    return ['feinter', 'zigzag', 'swarmer', 'sniper', 'censor', 'lancer', 'blinker', 'bulwark'];
  }
  if (stageNumber <= 1) {
    return [
      'feinter',
      'zigzag',
      'swarmer',
      'sniper',
      'censor',
      'lancer',
      'blinker',
      'bulwark',
      'aegis_warden',
      'rift_weaver',
      'harrier',
    ];
  }
  return [
    'feinter',
    'zigzag',
    'swarmer',
    'sniper',
    'blinker',
    'lancer',
    'bulwark',
    'mortar',
    'censor',
    'aegis_warden',
    'rift_weaver',
    'harrier',
  ];
}

/** Selects a non-repeating tactical encounter category tailored to the current stage. */
export function selectTacticalEncounterCategory(
  rng: DirectorRngLike,
  stageNumber: number,
  lastCategory?: string,
  isEliteRoom = false,
): TacticalEncounterBlueprint {
  const eligible = TACTICAL_ENCOUNTER_BLUEPRINTS.filter((bp) => bp.minStage <= stageNumber);
  if (isEliteRoom && stageNumber >= 2 && lastCategory !== 'elite_hunt_squad') {
    const eliteBp = eligible.find((bp) => bp.id === 'elite_hunt_squad');
    if (eliteBp && rng.chance(0.55)) return eliteBp;
  }
  const nonRepeat = eligible.filter((bp) => bp.id !== lastCategory);
  const pool = nonRepeat.length > 0 ? nonRepeat : eligible;
  return rng.pick(pool);
}

/**
 * Composes a synergistic, threat-budgeted tactical enemy squad with role coherence,
 * biome flavor, and hard unfair-overlap limits.
 */
export function composeTacticalSquad(
  rng: DirectorRngLike,
  stageNumber: number,
  roomNumber: number,
  biomeId: BiomeId,
  desiredCount: number,
  blueprint: TacticalEncounterBlueprint,
  priorityCoreSquad?: readonly EnemyArchetype[],
): Exclude<EnemyArchetype, 'boss'>[] {
  const unlocked = getStageUnlockedArchetypes(stageNumber, roomNumber);
  const biomePref = BIOME_ADAPTATION_PROFILES[biomeId].preferredArchetypes.filter(
    (a): a is Exclude<EnemyArchetype, 'boss'> => a !== 'boss' && unlocked.includes(a),
  );

  // Threat budget prevents oppressive all-heavy rooms while guaranteeing relentless tactical density
  const threatBudget = 8.5 + desiredCount * (1.58 + Math.min(0.5, (stageNumber - 1) * 0.16));
  let spentThreat = 0;
  const counts = new Map<Exclude<EnemyArchetype, 'boss'>, number>();
  const out: Exclude<EnemyArchetype, 'boss'>[] = [];

  if (priorityCoreSquad) {
    for (let i = 0; i < priorityCoreSquad.length && out.length < desiredCount; i++) {
      const arch = priorityCoreSquad[i];
      if (arch === 'boss' || !unlocked.includes(arch)) continue;
      const cap = ARCHETYPE_ROOM_LIMITS[arch] ?? 99;
      if ((counts.get(arch) ?? 0) >= cap) continue;
      out.push(arch);
      counts.set(arch, (counts.get(arch) ?? 0) + 1);
      spentThreat += ARCHETYPE_THREAT_COST[arch];
    }
  }

  const pickForRole = (role: TacticalRole): Exclude<EnemyArchetype, 'boss'> => {
    const candidates = unlocked.filter((arch) => {
      const cap = ARCHETYPE_ROOM_LIMITS[arch] ?? 99;
      if ((counts.get(arch) ?? 0) >= cap) return false;
      if (role === 'support' && arch === 'bulwark' && !unlocked.includes('aegis_warden')) return true;
      return ARCHETYPE_TACTICAL_ROLE[arch] === role;
    });
    const biomeMatches = candidates.filter((c) => biomePref.includes(c));
    if (biomeMatches.length > 0 && rng.chance(0.6)) return rng.pick(biomeMatches);
    if (candidates.length > 0) return rng.pick(candidates);
    // Fallback to any unlocked archetype within its room limit
    const fallback = unlocked.filter((arch) => (counts.get(arch) ?? 0) < (ARCHETYPE_ROOM_LIMITS[arch] ?? 99));
    return rng.pick(fallback.length > 0 ? fallback : unlocked);
  };

  for (let i = 0; i < blueprint.requiredRoles.length && out.length < desiredCount; i++) {
    const chosen = pickForRole(blueprint.requiredRoles[i]);
    out.push(chosen);
    counts.set(chosen, (counts.get(chosen) ?? 0) + 1);
    spentThreat += ARCHETYPE_THREAT_COST[chosen];
  }

  while (out.length < desiredCount) {
    const remainingSlots = desiredCount - out.length;
    const avgBudgetLeft = (threatBudget - spentThreat) / Math.max(1, remainingSlots);
    const role = avgBudgetLeft < 1.5 ? 'skirmisher' : rng.pick(blueprint.fillerRoles);
    const chosen = pickForRole(role);
    out.push(chosen);
    counts.set(chosen, (counts.get(chosen) ?? 0) + 1);
    spentThreat += ARCHETYPE_THREAT_COST[chosen];
  }

  return out;
}

/**
 * Geometry-aware tactical spawn assignment:
 * - Artillery / Support / Disruptors take rear or cover-sheltered positions far from playerSpawn.
 * - Anchors take midfield positions screening rear units.
 * - Hunters / Skirmishers take wide flanking wing angles relative to playerSpawn.
 */
export function assignGeometryAwareSpawns(
  room: RoomLayout,
  roster: readonly Exclude<EnemyArchetype, 'boss'>[],
): Vec2[] {
  const spawns = room.enemySpawns;
  if (spawns.length === 0) {
    return roster.map(() => ({ x: room.width * 0.5, y: room.height * 0.5 }));
  }

  const px = room.playerSpawn.x;
  const py = room.playerSpawn.y;
  const centerAng = Math.atan2(room.height * 0.5 - py, room.width * 0.5 - px);

  const scored = spawns.map((pt, idx) => {
    const dist = Math.hypot(pt.x - px, pt.y - py);
    const ang = Math.atan2(pt.y - py, pt.x - px);
    const flankAngleAbs = Math.abs(Math.atan2(Math.sin(ang - centerAng), Math.cos(ang - centerAng)));
    let nearCover = 0;
    for (let o = 0; o < room.obstacles.length; o++) {
      const ob = room.obstacles[o];
      const cx = ob.x + ob.w * 0.5;
      const cy = ob.y + ob.h * 0.5;
      if (Math.hypot(pt.x - cx, pt.y - cy) < 165) {
        nearCover = 1;
        break;
      }
    }
    return { idx, pt, dist, flankAngleAbs, nearCover };
  });

  const used = new Set<number>();
  const pickBest = (scoreFn: (s: (typeof scored)[number]) => number): Vec2 => {
    let bestIdx = -1;
    let bestVal = -Infinity;
    for (let i = 0; i < scored.length; i++) {
      if (used.has(i)) continue;
      const val = scoreFn(scored[i]);
      if (val > bestVal) {
        bestVal = val;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) {
      return scored[used.size % scored.length].pt;
    }
    used.add(bestIdx);
    return scored[bestIdx].pt;
  };

  return roster.map((arch) => {
    const role = ARCHETYPE_TACTICAL_ROLE[arch];
    if (role === 'artillery') {
      return pickBest((s) => s.dist + s.nearCover * 140);
    }
    if (role === 'anchor' || role === 'support') {
      return pickBest((s) => -Math.abs(s.dist - 360) - s.flankAngleAbs * 110);
    }
    if (role === 'hunter') {
      return pickBest((s) => s.flankAngleAbs * 260 + (s.dist > 240 ? 90 : 0));
    }
    if (role === 'disruptor') {
      return pickBest((s) => s.flankAngleAbs * 160 + s.nearCover * 100 + s.dist * 0.35);
    }
    return pickBest((s) => -s.dist * 0.4 + s.flankAngleAbs * 120);
  });
}
