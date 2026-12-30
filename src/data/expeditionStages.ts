/**
 * 5-Stage Expedition Structure per Campaign Act (`X-1`..`X-5`), Mini-boss scaling (`X-3`),
 * Act Boss finale (`X-5`), and colorblind-accessible node metadata (shape + symbol + color).
 * Pure static data + deterministic helpers (imports only core/types and sibling data modules).
 */
import type { BossArchetypeId } from '../core/types';
import { BOSS_CATALOG } from './bosses';

export const EXPEDITION_STAGES_PER_ACT = 5 as const;

export type ExpeditionStageIndex = 1 | 2 | 3 | 4 | 5;

export type StageNodeKind =
  | 'start'
  | 'combat'
  | 'elite'
  | 'treasure'
  | 'shop'
  | 'sanctuary'
  | 'historia'
  | 'miniboss'
  | 'boss';

export type StageNodeShape = 'circle' | 'square' | 'diamond' | 'triangle' | 'hex' | 'star';

export interface StageNodeMeta {
  readonly kind: StageNodeKind;
  readonly label: string;
  readonly shortLabel: string;
  readonly glyph: string;
  readonly color: string;
  readonly shape: StageNodeShape;
  readonly riskSkulls: 0 | 1 | 2 | 3;
}

export interface ExpeditionStageDef {
  readonly stageIndex: ExpeditionStageIndex;
  readonly title: string;
  readonly minRooms: number;
  readonly maxRooms: number;
  readonly allowOptionalElite: boolean;
  readonly requirePrepNode: boolean;
  readonly finaleKind: 'combat' | 'elite' | 'miniboss' | 'boss';
  readonly enemyHpScale: number;
  readonly extraEnemyCount: number;
  readonly completesAct: boolean;
}

export const STAGE_NODE_META: Readonly<Record<StageNodeKind, StageNodeMeta>> = {
  start: {
    kind: 'start',
    label: 'Inicio',
    shortLabel: 'INI',
    glyph: '◎',
    color: '#38bdf8',
    shape: 'circle',
    riskSkulls: 1,
  },
  combat: {
    kind: 'combat',
    label: 'Combate',
    shortLabel: 'CMB',
    glyph: '⚔',
    color: '#e5dfd2',
    shape: 'square',
    riskSkulls: 1,
  },
  elite: {
    kind: 'elite',
    label: 'Élite',
    shortLabel: 'ELT',
    glyph: '☠',
    color: '#f43f5e',
    shape: 'diamond',
    riskSkulls: 2,
  },
  treasure: {
    kind: 'treasure',
    label: 'Tesoro',
    shortLabel: 'TES',
    glyph: '◆',
    color: '#fbbf24',
    shape: 'hex',
    riskSkulls: 0,
  },
  shop: {
    kind: 'shop',
    label: 'Tienda',
    shortLabel: 'TND',
    glyph: '⚒',
    color: '#fb923c',
    shape: 'hex',
    riskSkulls: 0,
  },
  sanctuary: {
    kind: 'sanctuary',
    label: 'Santuario',
    shortLabel: 'SNT',
    glyph: '✦',
    color: '#2ea893',
    shape: 'triangle',
    riskSkulls: 0,
  },
  historia: {
    kind: 'historia',
    label: 'Paso',
    shortLabel: 'PAS',
    glyph: '·',
    color: '#c8bca6',
    shape: 'square',
    riskSkulls: 0,
  },
  miniboss: {
    kind: 'miniboss',
    label: 'Mini-Jefe',
    shortLabel: 'MJB',
    glyph: '♛',
    color: '#f59e0b',
    shape: 'star',
    riskSkulls: 3,
  },
  boss: {
    kind: 'boss',
    label: 'Jefe de Acto',
    shortLabel: 'JEF',
    glyph: '★',
    color: '#d92638',
    shape: 'star',
    riskSkulls: 3,
  },
};

export const EXPEDITION_STAGE_DEFS: Readonly<Record<ExpeditionStageIndex, ExpeditionStageDef>> = {
  1: {
    stageIndex: 1,
    title: 'Reconocimiento',
    minRooms: 6,
    maxRooms: 7,
    allowOptionalElite: false,
    requirePrepNode: false,
    finaleKind: 'combat',
    enemyHpScale: 1.0,
    extraEnemyCount: 0,
    completesAct: false,
  },
  2: {
    stageIndex: 2,
    title: 'Avance Táctico',
    minRooms: 6,
    maxRooms: 7,
    allowOptionalElite: true,
    requirePrepNode: false,
    finaleKind: 'combat',
    enemyHpScale: 1.07,
    extraEnemyCount: 1,
    completesAct: false,
  },
  3: {
    stageIndex: 3,
    title: 'Guardián del Umbral',
    minRooms: 6,
    maxRooms: 8,
    allowOptionalElite: true,
    requirePrepNode: false,
    finaleKind: 'miniboss',
    enemyHpScale: 1.14,
    extraEnemyCount: 1,
    completesAct: false,
  },
  4: {
    stageIndex: 4,
    title: 'Asedio y Preparación',
    minRooms: 7,
    maxRooms: 8,
    allowOptionalElite: true,
    requirePrepNode: true,
    finaleKind: 'elite',
    enemyHpScale: 1.22,
    extraEnemyCount: 2,
    completesAct: false,
  },
  5: {
    stageIndex: 5,
    title: 'Dominio del Señor',
    minRooms: 6,
    maxRooms: 8,
    allowOptionalElite: true,
    requirePrepNode: false,
    finaleKind: 'boss',
    enemyHpScale: 1.28,
    extraEnemyCount: 2,
    completesAct: true,
  },
};

/** Intermediate guardian scaling for Stage X-3 Mini-bosses (distinct from Act Boss). */
export const MINIBOSS_BALANCE = {
  hpMult: 0.62,
  shieldMult: 0.68,
  rewardGoldBonus: 28,
  rewardGoldPerAct: 8,
  scoreBonus: 800,
  titlePrefix: 'MINI-JEFE',
} as const;

export const STAGE_ADVANCE_TARGET_ID = '__stage_advance__' as const;
export const ACT_COMPLETE_TARGET_ID = '__act_complete__' as const;

export function getExpeditionStageDef(stageIndex: number): ExpeditionStageDef {
  const clamped = Math.max(1, Math.min(EXPEDITION_STAGES_PER_ACT, Math.floor(stageIndex))) as ExpeditionStageIndex;
  return EXPEDITION_STAGE_DEFS[clamped];
}

export function formatActStageLabel(actRoman: string, actOrder: number, stageIndex: ExpeditionStageIndex): string {
  return `ACTO ${actRoman} · ${actOrder}-${stageIndex}`;
}

export function formatShortActStage(actOrder: number, stageIndex: ExpeditionStageIndex): string {
  return `${actOrder}-${stageIndex}`;
}

export function isPeacefulStageNodeKind(kind: StageNodeKind): boolean {
  return kind === 'treasure' || kind === 'shop' || kind === 'sanctuary' || kind === 'historia';
}

export function isUsefulOptionalKind(kind: StageNodeKind): boolean {
  return kind === 'treasure' || kind === 'shop' || kind === 'sanctuary';
}

/** Canonical Stage X-3 miniboss overrides tied directly to an Act's lore guardian. */
export const CANONICAL_ACT_MINIBOSS_IDS: Readonly<Partial<Record<string, BossArchetypeId>>> = {
  act_1_bastion: 'breach_foreman',
};

/** Act-closing story bosses excluded from Stage X-3 miniboss rolls so later Acts are never spoiled early. */
const CAMPAIGN_STORY_BOSS_IDS: ReadonlySet<BossArchetypeId> = new Set<BossArchetypeId>([
  'iron_warden',
  'sigil_oracle',
  'glass_sovereign',
  'cinder_seraph',
  'abyss_architect',
  'marga_soler',
]);

/**
 * Deterministically picks a Stage X-3 Mini-boss from `BOSS_CATALOG` / `BOSS_PATTERN_REGISTRY`:
 * - Acts with a canonical guardian (`CANONICAL_ACT_MINIBOSS_IDS`, e.g. Act 1 -> `breach_foreman`) always use it.
 * - Other Acts roll from non-story bosses, strictly excluding `actBossId` and all campaign Act closing bosses.
 */
export function selectStageMinibossId(
  seed: string,
  actId: string,
  actBossId: BossArchetypeId,
): BossArchetypeId {
  const canonical = CANONICAL_ACT_MINIBOSS_IDS[actId];
  if (canonical && canonical !== actBossId) return canonical;

  const nonStoryPool = BOSS_CATALOG.map((b) => b.id).filter(
    (id) => id !== actBossId && !CAMPAIGN_STORY_BOSS_IDS.has(id),
  );
  const pool =
    nonStoryPool.length > 0
      ? nonStoryPool
      : BOSS_CATALOG.map((b) => b.id).filter((id) => id !== actBossId);
  if (pool.length === 0) return actBossId;
  let hash = 2166136261;
  const key = `${seed}:act:${actId}:stage:3:miniboss`;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return pool[(hash >>> 0) % pool.length];
}

export interface StageMinimapNode {
  id: string;
  x: number;
  y: number;
  kind: StageNodeKind;
  visited: boolean;
  cleared: boolean;
  discovered: boolean;
  current: boolean;
  isStageExit: boolean;
}

export interface StageMinimapEdge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  discovered: boolean;
}

export interface StageMinimapSnapshot {
  actId: string;
  actOrder: number;
  actRoman: string;
  stageIndex: ExpeditionStageIndex;
  stageLabel: string;
  shortStageLabel: string;
  gridSize: number;
  currentNodeId: string;
  clearedCount: number;
  totalNodes: number;
  stageExitUnlocked: boolean;
  nodes: StageMinimapNode[];
  edges: StageMinimapEdge[];
}

