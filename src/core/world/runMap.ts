import { BIOME_PALETTES } from '../../data/biomes';
import { getBossForBiomeId, type BossArchetypeConfig } from '../../data/bosses';
import { NARRATIVE_EVENTS, type NarrativeEventId } from '../../data/narrativeEvents';
import { SeededRng } from '../../engine/SeededRng';
import { ARENA_CONFIG } from '../config';
import type {
  BiomeId,
  ExitDirection,
  NarrativeLandmark,
  ObstacleRect,
  SecretWallEntity,
} from '../types';

export type RunNodeKind = 'combat' | 'elite' | 'shop' | 'sanctuary' | 'event' | 'boss';

export interface RunMapNode {
  readonly roomInStage: number;
  readonly kind: RunNodeKind;
  readonly riskSkulls: 0 | 1 | 2 | 3;
  readonly lootMultiplier: number;
  readonly label: string;
}

export interface BiomeRunPlan {
  readonly stageNumber: number;
  readonly biomeId: BiomeId;
  readonly biomeName: string;
  readonly hasShop: boolean;
  readonly hasSanctuary: boolean;
  readonly hasOptionalElite: boolean;
  readonly hasNarrativeEvent: boolean;
  readonly bossName: string;
  readonly nodes: readonly RunMapNode[];
}

export interface BiomeForkChoice {
  readonly biomeIndex: number;
  readonly biomeId: BiomeId;
  readonly biomeName: string;
  readonly fusionLabel: string;
  readonly riskSkulls: 1 | 2 | 3;
  readonly boss: BossArchetypeConfig;
  readonly accentColor: string;
}

/**
 * Deterministic biome route planner:
 * - Risk rating (0-3 skulls) per room node
 * - Shop AND Sanctuary MAY or MAY NOT appear per biome (deterministic probabilistic guarantee)
 * - Optional Elite node with boosted loot
 * - Boss finale with proportional loot & rewards
 */
export function generateBiomeRunPlan(
  runSeed: string,
  stageNumber: number,
  biomeIndexOverride?: number,
): BiomeRunPlan {
  const safeStage = Math.max(1, Math.floor(stageNumber));
  const rng = new SeededRng(`${runSeed}:runmap:stage:${safeStage}`);
  const biomeIndex =
    biomeIndexOverride !== undefined
      ? ((Math.floor(biomeIndexOverride) % BIOME_PALETTES.length) + BIOME_PALETTES.length) % BIOME_PALETTES.length
      : (safeStage - 1) % BIOME_PALETTES.length;
  const palette = BIOME_PALETTES[biomeIndex];
  const boss = getBossForBiomeId(palette.id);

  // Shop and Sanctuary MAY or MAY NOT appear in a given biome (never forced 100%, never 0%)
  const hasShop = rng.chance(0.58);
  const hasSanctuary = rng.chance(0.55);
  const hasOptionalElite = rng.chance(0.78);
  const hasNarrativeEvent = rng.chance(0.62);

  const isBossStage = safeStage % ARENA_CONFIG.stagesPerBoss === 0;
  const totalRooms = isBossStage ? ARENA_CONFIG.roomsPerStage + 1 : ARENA_CONFIG.roomsPerStage;
  const nodes: RunMapNode[] = [];

  for (let r = 1; r <= totalRooms; r++) {
    if (isBossStage && r === totalRooms) {
      nodes.push({
        roomInStage: r,
        kind: 'boss',
        riskSkulls: 3,
        lootMultiplier: 2.2 + Math.min(1.2, (safeStage - 1) * 0.2),
        label: `JEFE: ${boss.name}`,
      });
      continue;
    }

    if (hasOptionalElite && r === 3) {
      nodes.push({
        roomInStage: r,
        kind: 'elite',
        riskSkulls: safeStage >= 3 ? 3 : 2,
        lootMultiplier: 1.65,
        label: 'SALA ÉLITE (BOTÍN ALTO)',
      });
      continue;
    }

    if (hasShop && r === 2) {
      nodes.push({
        roomInStage: r,
        kind: 'shop',
        riskSkulls: 1,
        lootMultiplier: 1.0,
        label: 'PUESTO / MERCADER',
      });
      continue;
    }

    if (hasNarrativeEvent && r === totalRooms) {
      nodes.push({
        roomInStage: r,
        kind: 'event',
        riskSkulls: safeStage >= 4 ? 2 : 1,
        lootMultiplier: 1.2,
        label: 'ENCUENTRO NARRATIVO',
      });
      continue;
    }

    const baseRisk: 0 | 1 | 2 | 3 =
      r === 1 && safeStage === 1
        ? 0
        : safeStage >= 4
          ? 2
          : r >= 3
            ? 2
            : 1;
    nodes.push({
      roomInStage: r,
      kind: 'combat',
      riskSkulls: baseRisk,
      lootMultiplier: 1 + baseRisk * 0.12,
      label: baseRisk >= 2 ? 'COMBATE INTENSO' : 'COMBATE',
    });
  }

  return {
    stageNumber: safeStage,
    biomeId: palette.id,
    biomeName: palette.name,
    hasShop,
    hasSanctuary,
    hasOptionalElite,
    hasNarrativeEvent,
    bossName: boss.name,
    nodes,
  };
}

/** Computes room risk skulls (0-3) deterministically for any combat/boss/sanctuary room. */
export function computeRoomRiskSkulls(
  runSeed: string,
  stageNumber: number,
  roomInStage: number,
  isBossRoom: boolean,
  isEliteRoom: boolean,
  isBonusRoom: boolean,
  hasMutator: boolean,
): 0 | 1 | 2 | 3 {
  if (isBonusRoom) return 0;
  if (isBossRoom) return 3;
  const plan = generateBiomeRunPlan(runSeed, stageNumber);
  const node = plan.nodes[Math.max(0, Math.min(plan.nodes.length - 1, roomInStage - 1))];
  let skulls: number = node ? node.riskSkulls : 1;
  if (isEliteRoom) skulls = Math.max(skulls, 2);
  if (hasMutator) skulls = Math.min(3, skulls + 1);
  return Math.max(0, Math.min(3, Math.round(skulls))) as 0 | 1 | 2 | 3;
}

/**
 * After defeating Boss #2 or Boss #4, offers 2 distinct biomes (with distinct final bosses)
 * so the player controls the route of their run.
 */
export function shouldOfferBiomeForkAfterBoss(bossesDefeatedCount: number): boolean {
  return bossesDefeatedCount === 2 || bossesDefeatedCount === 4;
}

export function getBiomeForkChoices(
  runSeed: string,
  bossesDefeatedCount: number,
  currentBiomeId: BiomeId,
): [BiomeForkChoice, BiomeForkChoice] {
  const rng = new SeededRng(`${runSeed}:biome_fork:${bossesDefeatedCount}`);
  const candidates = BIOME_PALETTES.map((palette, idx) => ({ palette, idx })).filter(
    (entry) => entry.palette.id !== currentBiomeId,
  );
  rng.shuffle(candidates);
  const picked = candidates.slice(0, 2);
  const toChoice = (entry: { palette: (typeof BIOME_PALETTES)[number]; idx: number }, slot: number): BiomeForkChoice => {
    const boss = getBossForBiomeId(entry.palette.id);
    const riskSkulls: 1 | 2 | 3 = slot === 0 ? 2 : 3;
    return {
      biomeIndex: entry.idx,
      biomeId: entry.palette.id,
      biomeName: entry.palette.name,
      fusionLabel: entry.palette.fusionLabel,
      riskSkulls,
      boss,
      accentColor: entry.palette.accent,
    };
  };
  return [toChoice(picked[0], 0), toChoice(picked[1], 1)];
}

/**
 * Deterministically places a subtle cracked secret-room wall along a free perimeter side
 * (~48% of combat rooms from Room 2+). Opened by an explosion or charged dash into the crack.
 */
export function rollSecretWallForRoom(
  runSeed: string,
  roomNumber: number,
  entryDirection: ExitDirection,
  exitDirection: ExitDirection,
  width: number,
  height: number,
  wall: number,
): SecretWallEntity | null {
  if (roomNumber < 2) return null;
  const rng = new SeededRng(`${runSeed}:secretwall:${roomNumber}`);
  if (!rng.chance(0.48)) return null;

  const freeSides: ExitDirection[] = (['north', 'south', 'east', 'west'] as const).filter(
    (d) => d !== entryDirection && d !== exitDirection,
  );
  if (freeSides.length === 0) return null;
  const side = rng.pick(freeSides);
  const span = 76;

  if (side === 'north') {
    const x = Math.round(rng.range(width * 0.28, width * 0.72 - span));
    return { x, y: 0, w: span, h: wall, side, opened: false, rewardClaimed: false };
  }
  if (side === 'south') {
    const x = Math.round(rng.range(width * 0.28, width * 0.72 - span));
    return { x, y: height - wall, w: span, h: wall, side, opened: false, rewardClaimed: false };
  }
  if (side === 'west') {
    const y = Math.round(rng.range(height * 0.28, height * 0.72 - span));
    return { x: 0, y, w: wall, h: span, side, opened: false, rewardClaimed: false };
  }
  const y = Math.round(rng.range(height * 0.28, height * 0.72 - span));
  return { x: width - wall, y, w: wall, h: span, side, opened: false, rewardClaimed: false };
}

/** Deterministically spawns a narrative encounter landmark inside Sanctuary or high-stage rooms. */
export function rollNarrativeLandmark(
  runSeed: string,
  stageNumber: number,
  width: number,
  height: number,
  avoidPoints: readonly { x: number; y: number }[],
  solids: readonly ObstacleRect[],
): NarrativeLandmark | null {
  const rng = new SeededRng(`${runSeed}:narrative:${stageNumber}`);
  if (!rng.chance(0.75)) return null;

  const eventId: NarrativeEventId = rng.pick(NARRATIVE_EVENTS).id;
  const candidates = [
    { x: width * 0.5, y: height * 0.27 },
    { x: width * 0.5, y: height * 0.73 },
    { x: width * 0.26, y: height * 0.5 },
    { x: width * 0.74, y: height * 0.5 },
  ];

  for (const pt of candidates) {
    const blockedBySolid = solids.some(
      (r) => pt.x + 36 > r.x && pt.x - 36 < r.x + r.w && pt.y + 36 > r.y && pt.y - 36 < r.y + r.h,
    );
    const tooClose = avoidPoints.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 115);
    if (!blockedBySolid && !tooClose) {
      return { eventId, x: Math.round(pt.x), y: Math.round(pt.y), radius: 28, used: false };
    }
  }
  return null;
}
