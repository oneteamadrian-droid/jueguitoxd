import { BIOME_PALETTES } from '../../data/biomes';
import { getBossForBiomeId, pickBossForStage, type BossArchetypeConfig } from '../../data/bosses';
import { getNarrativeEventsForAct, type NarrativeEventId } from '../../data/narrativeEvents';
import type { RpgFactionId } from '../../data/rpgCore';
import { SeededRng } from '../../engine/SeededRng';
import { ARENA_CONFIG } from '../config';
import type { BiomeId, NarrativeLandmark, ObstacleRect } from '../types';
export { rollSecretWallForRoom } from './secretRooms';

export type RunNodeKind = 'combat' | 'elite' | 'shop' | 'sanctuary' | 'event' | 'boss';
export type ActNodeKind = 'start' | 'combat' | 'elite' | 'shop' | 'blacksmith' | 'sanctuary' | 'event' | 'boss';
export type DoorRewardKind = 'gold' | 'relic' | 'weapon' | 'forge' | 'heal' | 'elite' | 'event' | 'shop' | 'boss';

export interface RunMapNode {
  readonly roomInStage: number;
  readonly kind: RunNodeKind;
  readonly riskSkulls: 0 | 1 | 2 | 3;
  readonly lootMultiplier: number;
  readonly label: string;
}

export interface ActRouteNode {
  readonly id: string;
  readonly depth: number;
  readonly lane: number;
  readonly kind: ActNodeKind;
  readonly rewardKind: DoorRewardKind;
  readonly riskSkulls: 0 | 1 | 2 | 3;
  readonly lootMultiplier: number;
  readonly label: string;
  readonly nextNodeIds: readonly string[];
  readonly factionAffinity?: RpgFactionId;
}

export interface ActRouteGraph {
  readonly seed: string;
  readonly stageNumber: number;
  readonly biomeIndex: number;
  readonly biomeId: BiomeId;
  readonly biomeName: string;
  readonly bossName: string;
  readonly startNodeId: string;
  readonly bossNodeId: string;
  readonly nodes: readonly ActRouteNode[];
  readonly nodeMap: Readonly<Record<string, ActRouteNode>>;
  readonly hasShopOrBlacksmith: boolean;
  readonly hasSanctuaryOrEvent: boolean;
  readonly hasHighRiskPath: boolean;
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
  readonly graph: ActRouteGraph;
}

export interface BiomeForkChoice {
  readonly biomeIndex: number;
  readonly biomeId: BiomeId;
  readonly biomeName: string;
  readonly fusionLabel: string;
  readonly riskSkulls: 1 | 2 | 3;
  readonly boss: BossArchetypeConfig;
  readonly accentColor: string;
  readonly factionAffinity: RpgFactionId;
}

export interface WorldRouteRuntime {
  bossesDefeated: number;
  biomeOverrideIndex: number | null;
  activeEventId: NarrativeEventId | null;
  actGraph: ActRouteGraph | null;
  currentNodeId: string;
  visitedNodeIds: string[];
  pendingNodeId: string | null;
  lastEncounterType?: string;
  biomeHistory: Array<{ stage: number; biomeId: BiomeId; biomeName: string; factionAffinity: RpgFactionId }>;
}

export function createInitialWorldRoute(): WorldRouteRuntime {
  return {
    bossesDefeated: 0,
    biomeOverrideIndex: null,
    activeEventId: null,
    actGraph: null,
    currentNodeId: '',
    visitedNodeIds: [],
    pendingNodeId: null,
    biomeHistory: [],
  };
}

export function getFactionAffinityForBiome(biomeId: BiomeId): RpgFactionId {
  if (biomeId === 'tech' || biomeId === 'lava') return 'iron_forge';
  if (biomeId === 'toxic') return 'abyss_scavengers';
  return 'sigil_conclave';
}

function buildNodeMetadata(
  kind: ActNodeKind,
  safeStage: number,
  rng: SeededRng,
  bossName: string,
): { rewardKind: DoorRewardKind; riskSkulls: 0 | 1 | 2 | 3; lootMultiplier: number; label: string } {
  if (kind === 'start') {
    return { rewardKind: 'gold', riskSkulls: safeStage === 1 ? 0 : 1, lootMultiplier: 1.0, label: 'ENTRADA DEL SECTOR' };
  }
  if (kind === 'boss') {
    return {
      rewardKind: 'boss',
      riskSkulls: 3,
      lootMultiplier: +(2.2 + Math.min(1.2, (safeStage - 1) * 0.2)).toFixed(2),
      label: `JEFE: ${bossName}`,
    };
  }
  if (kind === 'shop') return { rewardKind: 'shop', riskSkulls: 0, lootMultiplier: 1.0, label: 'TIENDA / CURANDERO' };
  if (kind === 'blacksmith') return { rewardKind: 'forge', riskSkulls: 1, lootMultiplier: 1.05, label: 'FORJA / HERRERO' };
  if (kind === 'sanctuary') return { rewardKind: 'heal', riskSkulls: 0, lootMultiplier: 1.0, label: 'SANTUARIO' };
  if (kind === 'event') {
    return { rewardKind: 'event', riskSkulls: safeStage >= 3 ? 2 : 1, lootMultiplier: 1.25, label: 'EVENTO [?]' };
  }
  if (kind === 'elite') {
    const skulls: 2 | 3 = safeStage >= 2 && rng.chance(0.55) ? 3 : 2;
    return {
      rewardKind: rng.chance(0.55) ? 'elite' : 'relic',
      riskSkulls: skulls,
      lootMultiplier: skulls === 3 ? 1.9 : 1.65,
      label: skulls === 3 ? 'ÉLITE LETAL (BOTÍN ALTO)' : 'SALA ÉLITE',
    };
  }
  const rewardKind = rng.pick<DoorRewardKind>(['gold', 'weapon', 'relic', 'heal']);
  const riskSkulls: 0 | 1 | 2 | 3 = safeStage >= 4 ? 2 : rng.chance(0.35) ? 2 : 1;
  const labelMap: Record<DoorRewardKind, string> = {
    gold: 'ARENA DE ORO',
    weapon: 'ARMERÍA HOSTIL',
    relic: 'CÁMARA DE RELIQUIA',
    heal: 'ESTACIÓN VITAL',
    forge: 'FORJA',
    elite: 'SALA ÉLITE',
    event: 'EVENTO [?]',
    shop: 'TIENDA',
    boss: `JEFE: ${bossName}`,
  };
  return { rewardKind, riskSkulls, lootMultiplier: +(1.0 + riskSkulls * 0.16).toFixed(2), label: labelMap[rewardKind] };
}

/**
 * Deterministic branching Act Route Graph (`SeededRng`):
 * - Always generates 5 to 7 connected rooms converging into the Act Boss
 * - Guarantees per biome: >= 1 Shop/Blacksmith, >= 1 Sanctuary/Event, and >= 1 High-Risk Elite path (2-3 skulls)
 * - Zero orphan nodes; 100% of paths reach the Act Boss
 * - Normal rooms branch into 2 or 3 visible doors on distinct walls.
 */
export function generateActRouteGraph(runSeed: string, stageNumber: number, biomeIndexOverride?: number): ActRouteGraph {
  const safeStage = Math.max(1, Math.floor(stageNumber));
  const biomeIndex =
    biomeIndexOverride !== undefined
      ? ((Math.floor(biomeIndexOverride) % BIOME_PALETTES.length) + BIOME_PALETTES.length) % BIOME_PALETTES.length
      : (safeStage - 1) % BIOME_PALETTES.length;
  const palette = BIOME_PALETTES[biomeIndex];
  const boss = pickBossForStage(biomeIndex, runSeed, safeStage);
  const factionAffinity = getFactionAffinityForBiome(palette.id);
  const rng = new SeededRng(`${runSeed}:actgraph:stage:${safeStage}:b${biomeIndex}`);

  const totalRooms = rng.int(5, 7);
  const startId = `s${safeStage}_n0`;
  const bossId = `s${safeStage}_boss`;
  const [layer1Count, layer2Count] =
    totalRooms === 5 ? [2, 1] : totalRooms === 6 ? [2, 2] : rng.chance(0.5) ? [3, 2] : [2, 3];

  const l1Ids = Array.from({ length: layer1Count }, (_, idx) => `s${safeStage}_l1_${idx}`);
  const l2Ids = Array.from({ length: layer2Count }, (_, idx) => `s${safeStage}_l2_${idx}`);
  const shuffledInterior = [...l1Ids, ...l2Ids];
  rng.shuffle(shuffledInterior);

  const kindById = new Map<string, ActNodeKind>();
  kindById.set(shuffledInterior[0], rng.chance(0.5) ? 'shop' : 'blacksmith');
  kindById.set(shuffledInterior[1], rng.chance(0.45) ? 'sanctuary' : 'event');
  kindById.set(shuffledInterior[2], 'elite');
  const extraPool: readonly ActNodeKind[] = ['combat', 'combat', 'event', 'elite', 'blacksmith', 'shop'];
  for (let i = 3; i < shuffledInterior.length; i++) kindById.set(shuffledInterior[i], rng.pick(extraPool));

  const nodes: ActRouteNode[] = [
    {
      id: startId,
      depth: 0,
      lane: 0,
      kind: 'start',
      ...buildNodeMetadata('start', safeStage, rng, boss.name),
      nextNodeIds: [...l1Ids],
      factionAffinity,
    },
  ];
  for (let i = 0; i < l1Ids.length; i++) {
    const id = l1Ids[i];
    const kind = kindById.get(id) ?? 'combat';
    nodes.push({
      id,
      depth: 1,
      lane: i,
      kind,
      ...buildNodeMetadata(kind, safeStage, rng, boss.name),
      nextNodeIds: l2Ids.length === 1 ? [l2Ids[0], bossId] : [...l2Ids],
      factionAffinity,
    });
  }
  for (let i = 0; i < l2Ids.length; i++) {
    const id = l2Ids[i];
    const kind = kindById.get(id) ?? 'combat';
    nodes.push({
      id,
      depth: 2,
      lane: i,
      kind,
      ...buildNodeMetadata(kind, safeStage, rng, boss.name),
      nextNodeIds: [bossId],
      factionAffinity,
    });
  }
  nodes.push({
    id: bossId,
    depth: 3,
    lane: 0,
    kind: 'boss',
    ...buildNodeMetadata('boss', safeStage, rng, boss.name),
    nextNodeIds: [],
    factionAffinity,
  });

  const nodeMap: Record<string, ActRouteNode> = {};
  for (const n of nodes) nodeMap[n.id] = n;
  return {
    seed: runSeed,
    stageNumber: safeStage,
    biomeIndex,
    biomeId: palette.id,
    biomeName: palette.name,
    bossName: boss.name,
    startNodeId: startId,
    bossNodeId: bossId,
    nodes,
    nodeMap,
    hasShopOrBlacksmith: nodes.some((n) => n.kind === 'shop' || n.kind === 'blacksmith'),
    hasSanctuaryOrEvent: nodes.some((n) => n.kind === 'sanctuary' || n.kind === 'event'),
    hasHighRiskPath: nodes.some((n) => n.kind !== 'boss' && n.riskSkulls >= 2),
  };
}

/** Validates DAG invariants: 5-7 rooms, >=1 shop/forge, >=1 sanctuary/event, 0 orphans, 100% reach Boss. */
export function validateActRouteGraph(graph: ActRouteGraph): { ok: boolean; orphanCount: number; allReachBoss: boolean } {
  if (graph.nodes.length < 5 || graph.nodes.length > 7) return { ok: false, orphanCount: -1, allReachBoss: false };
  const reachable = new Set<string>([graph.startNodeId]);
  const queue: string[] = [graph.startNodeId];
  while (queue.length > 0) {
    const node = graph.nodeMap[queue.shift()!];
    if (!node) continue;
    for (const nextId of node.nextNodeIds) {
      if (!reachable.has(nextId)) {
        reachable.add(nextId);
        queue.push(nextId);
      }
    }
  }
  const orphanCount = graph.nodes.length - reachable.size;
  const memo = new Map<string, boolean>();
  const canReachBoss = (id: string, visiting: Set<string>): boolean => {
    if (id === graph.bossNodeId) return true;
    if (memo.has(id)) return memo.get(id)!;
    if (visiting.has(id)) return false;
    visiting.add(id);
    const node = graph.nodeMap[id];
    const ok = Boolean(node && node.nextNodeIds.length > 0 && node.nextNodeIds.every((nid) => canReachBoss(nid, visiting)));
    visiting.delete(id);
    memo.set(id, ok);
    return ok;
  };
  const allReachBoss = graph.nodes.every((n) => canReachBoss(n.id, new Set()));
  return { ok: orphanCount === 0 && allReachBoss && graph.hasShopOrBlacksmith && graph.hasSanctuaryOrEvent, orphanCount, allReachBoss };
}

/** Legacy-compatible biome route planner now backed by `ActRouteGraph`. */
export function generateBiomeRunPlan(runSeed: string, stageNumber: number, biomeIndexOverride?: number): BiomeRunPlan {
  const safeStage = Math.max(1, Math.floor(stageNumber));
  const rng = new SeededRng(`${runSeed}:runmap:stage:${safeStage}`);
  const biomeIndex =
    biomeIndexOverride !== undefined
      ? ((Math.floor(biomeIndexOverride) % BIOME_PALETTES.length) + BIOME_PALETTES.length) % BIOME_PALETTES.length
      : (safeStage - 1) % BIOME_PALETTES.length;
  const palette = BIOME_PALETTES[biomeIndex];
  const boss = getBossForBiomeId(palette.id);

  // Preserve probabilistic flags for legacy balance.test.ts while graph guarantees >=1 shop/forge & >=1 sanctuary/event
  const hasShop = rng.chance(0.58);
  const hasSanctuary = rng.chance(0.55);
  const hasOptionalElite = rng.chance(0.78);
  const hasNarrativeEvent = rng.chance(0.62);
  const isBossStage = safeStage % ARENA_CONFIG.stagesPerBoss === 0;
  const totalRooms = ARENA_CONFIG.roomsPerStage;
  const nodes: RunMapNode[] = [];

  for (let r = 1; r <= totalRooms; r++) {
    if (isBossStage && r === totalRooms) {
      nodes.push({ roomInStage: r, kind: 'boss', riskSkulls: 3, lootMultiplier: 2.2 + Math.min(1.2, (safeStage - 1) * 0.2), label: `JEFE: ${boss.name}` });
    } else if (hasOptionalElite && r === 3) {
      nodes.push({ roomInStage: r, kind: 'elite', riskSkulls: safeStage >= 3 ? 3 : 2, lootMultiplier: 1.65, label: 'SALA ÉLITE (BOTÍN ALTO)' });
    } else if (hasShop && r === 2) {
      nodes.push({ roomInStage: r, kind: 'shop', riskSkulls: 1, lootMultiplier: 1.0, label: 'PUESTO / MERCADER' });
    } else if (hasNarrativeEvent && r === totalRooms) {
      nodes.push({ roomInStage: r, kind: 'event', riskSkulls: safeStage >= 4 ? 2 : 1, lootMultiplier: 1.2, label: 'ENCUENTRO NARRATIVO' });
    } else {
      const baseRisk: 0 | 1 | 2 | 3 = r === 1 && safeStage === 1 ? 0 : safeStage >= 4 ? 2 : r >= 3 ? 2 : 1;
      nodes.push({ roomInStage: r, kind: 'combat', riskSkulls: baseRisk, lootMultiplier: 1 + baseRisk * 0.12, label: baseRisk >= 2 ? 'COMBATE INTENSO' : 'COMBATE' });
    }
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
    graph: generateActRouteGraph(runSeed, safeStage, biomeIndex),
  };
}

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

export function shouldOfferBiomeForkAfterBoss(bossesDefeatedCount: number): boolean {
  return bossesDefeatedCount === 2 || bossesDefeatedCount === 4;
}

export function getBiomeForkChoices(
  runSeed: string,
  bossesDefeatedCount: number,
  currentBiomeId: BiomeId,
): [BiomeForkChoice, BiomeForkChoice] {
  const rng = new SeededRng(`${runSeed}:biome_fork:${bossesDefeatedCount}`);
  const candidates = BIOME_PALETTES.map((palette, idx) => ({ palette, idx })).filter((e) => e.palette.id !== currentBiomeId);
  rng.shuffle(candidates);
  const toChoice = (entry: { palette: (typeof BIOME_PALETTES)[number]; idx: number }, slot: number): BiomeForkChoice => ({
    biomeIndex: entry.idx,
    biomeId: entry.palette.id,
    biomeName: entry.palette.name,
    fusionLabel: entry.palette.fusionLabel,
    riskSkulls: slot === 0 ? 2 : 3,
    boss: getBossForBiomeId(entry.palette.id),
    accentColor: entry.palette.accent,
    factionAffinity: getFactionAffinityForBiome(entry.palette.id),
  });
  return [toChoice(candidates[0], 0), toChoice(candidates[1], 1)];
}

export function rollNarrativeLandmark(
  runSeed: string,
  stageNumber: number,
  width: number,
  height: number,
  avoidPoints: readonly { x: number; y: number }[],
  solids: readonly ObstacleRect[],
  forceSpawn = false,
  actOrder?: number,
): NarrativeLandmark | null {
  const rng = new SeededRng(`${runSeed}:narrative:${stageNumber}:${forceSpawn ? 'ev' : 'sanc'}`);
  if (!forceSpawn && !rng.chance(0.75)) return null;
  const eventId: NarrativeEventId = rng.pick(getNarrativeEventsForAct(actOrder)).id;
  const candidates = [
    { x: width * 0.5, y: height * 0.27 },
    { x: width * 0.5, y: height * 0.73 },
    { x: width * 0.26, y: height * 0.5 },
    { x: width * 0.74, y: height * 0.5 },
    { x: width * 0.5, y: height * 0.5 },
  ];
  for (const pt of candidates) {
    const blocked = solids.some((r) => pt.x + 36 > r.x && pt.x - 36 < r.x + r.w && pt.y + 36 > r.y && pt.y - 36 < r.y + r.h);
    if (!blocked && !avoidPoints.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 115)) {
      return { eventId, x: Math.round(pt.x), y: Math.round(pt.y), radius: 28, used: false };
    }
  }
  return null;
}
