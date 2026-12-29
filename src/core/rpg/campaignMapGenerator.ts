/**
 * Deterministic 8-Phase Campaign Act Expedition Map Generator & Validator (`SeededRng`).
 * Re-exports sanitization & NPC helpers from `campaignSanitizer.ts`.
 * Pure headless TypeScript (zero DOM).
 */
import {
  CAMPAIGN_JOURNEY_PHASES,
  CAMPAIGN_NODE_META,
  getCampaignActById,
  type CampaignActDef,
  type CampaignActId,
  type CampaignNodeKind,
  type CampaignRouteStyleId,
} from '../../data/campaignActs';
import { CROSSROADS_OPTION_MAP, isRetiredCrossroadsActId } from '../../data/campaignWorldLore';
import type { RpgProfileV4 } from '../../data/rpgCore';
import { SeededRng } from '../../engine/SeededRng';

export {
  createDefaultCampaignState,
  createDefaultFactionRanks,
  getFactionStandingRep,
  getUnlockedHubNpcs,
  MAX_ACTIVE_CONTRACTS,
  resolveHubNpcDialogue,
  sanitizeCampaignProfileExtensions,
} from './campaignSanitizer';

export interface CampaignMapNode {
  readonly id: string;
  readonly actId: CampaignActId;
  readonly depth: number;
  readonly lane: number;
  readonly kind: CampaignNodeKind;
  readonly label: string;
  readonly glyph: string;
  readonly color: string;
  readonly phaseTitle: string;
  readonly riskSkulls: 0 | 1 | 2 | 3;
  readonly rewardHint: string;
  readonly isOptionalBranch: boolean;
  readonly unlockedByRule?: string;
  readonly nextNodeIds: readonly string[];
}

export interface CampaignActMap {
  readonly actId: CampaignActId;
  readonly actName: string;
  readonly seed: string;
  readonly routeStyle: CampaignRouteStyleId;
  readonly bossName: string;
  readonly guardianName: string;
  readonly startNodeId: string;
  readonly guardianNodeId: string;
  readonly antechamberNodeId: string;
  readonly bossNodeId: string;
  readonly nodes: readonly CampaignMapNode[];
  readonly nodeMap: Readonly<Record<string, CampaignMapNode>>;
  readonly hasSecretRoute: boolean;
  readonly hasAlternativeRoutes: boolean;
  readonly activeDecisionEffects: readonly string[];
}

export interface CampaignMapValidation {
  readonly ok: boolean;
  readonly orphanCount: number;
  readonly allReachBoss: boolean;
  readonly hasGuardianBeforeBoss: boolean;
  readonly hasAntechamberBeforeBoss: boolean;
  readonly hasAlternativeRoutes: boolean;
}

function hasSecretRouteAccess(profile?: RpgProfileV4): boolean {
  if (!profile) return false;
  if ((profile.hubUnlocks ?? []).includes('route_secret_breach')) return true;
  if ((profile.factionRanks?.abyss_scavengers?.reputation ?? profile.factions.abyss_scavengers ?? 0) >= 35) return true;
  for (const decisionId of Object.values(profile.campaignDecisions ?? {})) {
    if (CROSSROADS_OPTION_MAP[decisionId]?.ruleEffect.secretNodeGuaranteed) return true;
  }
  return false;
}

export function generateCampaignActMap(
  seed: string,
  actId: CampaignActId,
  profile?: RpgProfileV4,
  extraActs?: readonly CampaignActDef[],
): CampaignActMap {
  const act = getCampaignActById(actId, extraActs);
  const routeStyle = (profile?.campaignState?.selectedRouteStyle as CampaignRouteStyleId) || 'balanced_vanguard';
  const secretUnlocked = hasSecretRouteAccess(profile) || routeStyle === 'secret_breach';
  const decisionSig = Object.entries(profile?.campaignDecisions ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join(',');

  const rng = new SeededRng(`${seed}:campmap:${act.id}:${routeStyle}:${secretUnlocked ? 1 : 0}:${decisionSig}`);
  const nodes: CampaignMapNode[] = [];

  const makeNode = (
    id: string,
    depth: number,
    lane: number,
    kind: CampaignNodeKind,
    nextNodeIds: string[],
    isOptionalBranch = false,
    unlockedByRule?: string,
    customLabel?: string,
  ): CampaignMapNode => {
    const meta = CAMPAIGN_NODE_META[kind];
    const phase = CAMPAIGN_JOURNEY_PHASES[Math.min(depth, CAMPAIGN_JOURNEY_PHASES.length - 1)];
    const riskSkulls: 0 | 1 | 2 | 3 =
      kind === 'boss' || kind === 'guardian' || kind === 'challenge'
        ? 3
        : kind === 'elite' || kind === 'secret'
          ? act.order >= 3 ? 3 : 2
          : kind === 'sanctuary' || kind === 'merchant' || kind === 'boss_antechamber'
            ? 0
            : act.order >= 4 ? 2 : 1;
    const rewardHint =
      kind === 'boss'
        ? isRetiredCrossroadsActId(act.id)
          ? 'Desbloquea siguiente Acto'
          : 'Desbloquea siguiente Acto + Encrucijada'
        : kind === 'guardian'
          ? 'Reliquia Mayor + Esencia Rúnica'
          : kind === 'secret'
            ? 'Contrabando Élite + Plano Rúnico'
            : kind === 'elite'
              ? 'Afijo activo · Escoria + Esencia'
              : kind === 'merchant'
                ? 'Abastecimiento de facción'
                : kind === 'resources'
                  ? 'Escoria Férrea y Oro'
                  : kind === 'event'
                    ? 'Decisión narrativa y reputación'
                    : kind === 'sanctuary'
                      ? 'Altar / Curación táctica'
                      : 'Progreso de expedición';
    return {
      id,
      actId: act.id,
      depth,
      lane,
      kind,
      label: customLabel ?? meta.label,
      glyph: meta.glyph,
      color: meta.color,
      phaseTitle: phase.title,
      riskSkulls,
      rewardHint,
      isOptionalBranch,
      ...(unlockedByRule ? { unlockedByRule } : {}),
      nextNodeIds,
    };
  };

  const startId = `${act.id}_d0_0`;
  const d1Count = act.order >= 3 || routeStyle === 'lore_discovery' ? 3 : 2;
  const d2Count = secretUnlocked ? 3 : 2;
  const d3Count = act.order >= 2 ? 3 : 2;
  const d4Count = 2;

  const d1Ids = Array.from({ length: d1Count }, (_, i) => `${act.id}_d1_${i}`);
  const d2Ids = Array.from({ length: d2Count }, (_, i) => `${act.id}_d2_${i}`);
  const d3Ids = Array.from({ length: d3Count }, (_, i) => `${act.id}_d3_${i}`);
  const d4Ids = Array.from({ length: d4Count }, (_, i) => `${act.id}_d4_${i}`);
  const guardianId = `${act.id}_d5_guardian`;
  const antechamberId = `${act.id}_d6_antechamber`;
  const bossId = `${act.id}_d7_boss`;

  const connectLanes = (idx: number, curCount: number, nextIds: string[]): string[] => {
    const out = new Set<string>();
    const mapped = Math.min(nextIds.length - 1, Math.round((idx / Math.max(1, curCount - 1)) * (nextIds.length - 1)));
    out.add(nextIds[mapped]);
    if (mapped + 1 < nextIds.length) out.add(nextIds[mapped + 1]);
    if (mapped - 1 >= 0 && out.size < 2) out.add(nextIds[mapped - 1]);
    return [...out];
  };

  nodes.push(makeNode(startId, 0, 0, 'combat', [...d1Ids], false, undefined, `Entrada: ${act.landmarks[0] ?? act.name}`));

  const d1Pool: CampaignNodeKind[] =
    routeStyle === 'resource_prep'
      ? ['resources', 'merchant', 'combat']
      : routeStyle === 'elite_hunt'
        ? ['elite', 'combat', 'resources']
        : routeStyle === 'lore_discovery'
          ? ['event', 'resources', 'combat']
          : ['combat', 'resources', 'event'];
  for (let i = 0; i < d1Ids.length; i++) {
    nodes.push(makeNode(d1Ids[i], 1, i, d1Pool[i] ?? rng.pick(['combat', 'resources', 'event'] as const), connectLanes(i, d1Count, d2Ids), i > 0));
  }

  for (let i = 0; i < d2Ids.length; i++) {
    let kind: CampaignNodeKind;
    let rule: string | undefined;
    if (secretUnlocked && i === d2Ids.length - 1) {
      kind = 'secret';
      rule = 'Desbloqueado por Facción/Juramento';
    } else if (i === 0) {
      kind = routeStyle === 'high_risk_plunder' || routeStyle === 'elite_hunt' ? 'elite' : 'combat';
    } else {
      kind = routeStyle === 'resource_prep' ? 'merchant' : rng.pick(['event', 'elite', 'sanctuary'] as const);
    }
    nodes.push(makeNode(d2Ids[i], 2, i, kind, connectLanes(i, d2Count, d3Ids), i > 0, rule));
  }

  const d3Kinds: CampaignNodeKind[] =
    routeStyle === 'high_risk_plunder'
      ? ['challenge', 'elite', 'merchant']
      : routeStyle === 'lore_discovery'
        ? ['event', 'sanctuary', 'elite']
        : ['elite', 'merchant', 'challenge'];
  for (let i = 0; i < d3Ids.length; i++) {
    nodes.push(makeNode(d3Ids[i], 3, i, d3Kinds[i] ?? 'combat', connectLanes(i, d3Count, d4Ids), i > 0));
  }

  nodes.push(makeNode(d4Ids[0], 4, 0, 'elite', [guardianId], false, undefined, `Preámbulo: ${act.landmarks[2] ?? 'Línea Roja'}`));
  nodes.push(makeNode(d4Ids[1], 4, 1, routeStyle === 'resource_prep' ? 'sanctuary' : 'event', [guardianId], true));
  nodes.push(makeNode(guardianId, 5, 0, 'guardian', [antechamberId], false, undefined, `Guardián: ${act.guardianName}`));
  nodes.push(makeNode(antechamberId, 6, 0, 'boss_antechamber', [bossId], false, undefined, `Antesala: ${act.landmarks[3] ?? 'Umbral'}`));
  nodes.push(makeNode(bossId, 7, 0, 'boss', [], false, undefined, `JEFE: ${act.bossName}`));

  const nodeMap: Record<string, CampaignMapNode> = {};
  for (const n of nodes) nodeMap[n.id] = n;

  const activeDecisionEffects: string[] = [];
  for (const decId of Object.values(profile?.campaignDecisions ?? {})) {
    const opt = CROSSROADS_OPTION_MAP[decId];
    if (opt) activeDecisionEffects.push(`${opt.glyph} ${opt.name}: ${opt.mapEffectLabel}`);
  }

  return {
    actId: act.id,
    actName: act.name,
    seed,
    routeStyle,
    bossName: act.bossName,
    guardianName: act.guardianName,
    startNodeId: startId,
    guardianNodeId: guardianId,
    antechamberNodeId: antechamberId,
    bossNodeId: bossId,
    nodes,
    nodeMap,
    hasSecretRoute: nodes.some((n) => n.kind === 'secret'),
    hasAlternativeRoutes: d1Count >= 2 && d2Count >= 2 && d3Count >= 2,
    activeDecisionEffects,
  };
}

export function validateCampaignActMap(map: CampaignActMap): CampaignMapValidation {
  const reachable = new Set<string>([map.startNodeId]);
  const queue: string[] = [map.startNodeId];
  while (queue.length > 0) {
    const cur = map.nodeMap[queue.shift()!];
    if (!cur) continue;
    for (const nextId of cur.nextNodeIds) {
      if (map.nodeMap[nextId] && !reachable.has(nextId)) {
        reachable.add(nextId);
        queue.push(nextId);
      }
    }
  }
  const orphanCount = map.nodes.length - reachable.size;

  const memo = new Map<string, boolean>();
  const reachesBoss = (id: string, stack: Set<string>): boolean => {
    if (id === map.bossNodeId) return true;
    if (memo.has(id)) return memo.get(id)!;
    if (stack.has(id)) return false;
    stack.add(id);
    const node = map.nodeMap[id];
    const ok = Boolean(
      node &&
        node.nextNodeIds.length > 0 &&
        node.nextNodeIds.every((nid) => Boolean(map.nodeMap[nid]) && reachesBoss(nid, stack)),
    );
    stack.delete(id);
    memo.set(id, ok);
    return ok;
  };

  const allReachBoss = map.nodes.every((n) => reachesBoss(n.id, new Set()));
  const guardian = map.nodeMap[map.guardianNodeId];
  const antechamber = map.nodeMap[map.antechamberNodeId];
  const boss = map.nodeMap[map.bossNodeId];
  const hasGuardianBeforeBoss = Boolean(guardian && boss && guardian.depth < boss.depth && guardian.nextNodeIds.includes(map.antechamberNodeId));
  const hasAntechamberBeforeBoss = Boolean(antechamber && boss && antechamber.depth < boss.depth && antechamber.nextNodeIds.includes(map.bossNodeId));

  return {
    ok: orphanCount === 0 && allReachBoss && hasGuardianBeforeBoss && hasAntechamberBeforeBoss && map.hasAlternativeRoutes,
    orphanCount,
    allReachBoss,
    hasGuardianBeforeBoss,
    hasAntechamberBeforeBoss,
    hasAlternativeRoutes: map.hasAlternativeRoutes,
  };
}
