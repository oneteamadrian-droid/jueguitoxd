/**
 * RPG Class Selection, Skill Tree Engine, Allocation Validation, 100% Respec,
 * and Bounded Modifier Aggregation (Phase 4.5).
 * Pure headless TypeScript (zero DOM dependencies).
 */
import { RPG_BALANCE } from '../../data/balance';
import {
  CLASS_MAP,
  DEFAULT_RPG_CLASS_ID,
  getBranchesForClass,
  isRpgClassId,
  SKILL_NODE_MAP,
  SKILL_NODES,
  type RpgClassId,
  type SpecBranchId,
} from '../../data/skills';
import type { RpgProfileV4 } from '../../data/rpgCore';
import type { PlayerEntity } from '../types';
import { invalidatePlayerStatCache } from '../combat/playerStatCache';
import { cloneEquipmentState } from './rpgEquipment';

export interface ClassSkillModifiers {
  readonly classId: RpgClassId;
  readonly damagePct: number;
  readonly meleeDamagePct: number;
  readonly fireRatePct: number;
  readonly moveSpeedPct: number;
  readonly critChanceBonus: number;
  readonly critMultBonus: number;
  readonly elementalPotencyPct: number;
  readonly dashCdPct: number;
  readonly classSkillCdPct: number;
  readonly pulseCdPct: number;
  readonly manaRegenBonus: number;
  readonly maxHpBonus: number;
  readonly healEfficiencyPct: number;
  readonly extraPierce: number;
  readonly extraBounces: number;
  readonly turretFireRatePct: number;
  readonly turretLifePct: number;
  readonly goldBonusPct: number;
  readonly chargeSpeedPct: number;
  readonly flags: ReadonlySet<string>;
  readonly activeBranchId: SpecBranchId | null;
  readonly spentPointsInClass: number;
}

/**
 * Progression curve: 1 Skill Point at Level 1 + 1 Skill Point per level reached.
 * (Level 1 -> 1 pt, Level 5 -> 5 pts, capped at maxLevel).
 */
export function computeTotalSkillPointsForLevel(level: number): number {
  const safe = Number.isFinite(level) ? Math.floor(level) : 1;
  return Math.max(1, Math.min(RPG_BALANCE.maxLevel, safe));
}

/** Counts skill points spent in a specific class's skill tree. */
export function countSpentSkillPointsForClass(
  unlockedSkills: Record<string, number>,
  classId: RpgClassId,
): number {
  let spent = 0;
  for (const [nodeId, rawRank] of Object.entries(unlockedSkills)) {
    const def = SKILL_NODE_MAP[nodeId];
    if (!def || def.classId !== classId) continue;
    const rank = typeof rawRank === 'number' && Number.isFinite(rawRank) ? Math.max(0, Math.min(def.maxRank, Math.floor(rawRank))) : 0;
    spent += rank;
  }
  return spent;
}

/** Computes available skill points for the given profile & class. */
export function computeAvailableSkillPoints(
  level: number,
  unlockedSkills: Record<string, number>,
  classId: RpgClassId,
): number {
  const total = computeTotalSkillPointsForLevel(level);
  const spent = countSpentSkillPointsForClass(unlockedSkills, classId);
  return Math.max(0, total - spent);
}

/** Determines the dominant invested specialization branch for a class. */
export function resolveActiveBranchForClass(
  unlockedSkills: Record<string, number>,
  classId: RpgClassId,
): SpecBranchId | null {
  const branches = getBranchesForClass(classId);
  let bestBranch: SpecBranchId | null = null;
  let bestScore = 0;

  for (const b of branches) {
    let score = 0;
    for (const node of SKILL_NODES) {
      if (node.branchId !== b.id) continue;
      const rank = unlockedSkills[node.id] ?? 0;
      if (rank > 0) {
        score += rank * (node.tier === 3 ? 4 : node.tier === 2 ? 2 : 1);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestBranch = b.id;
    }
  }
  return bestBranch;
}

/** Sanitizes an untrusted unlockedSkills map, enforcing class bounds, prerequisites, and per-class level budget. */
export function sanitizeUnlockedSkills(
  raw: unknown,
  level: number,
): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const src = raw as Record<string, unknown>;
  const cleaned: Record<string, number> = {};

  // First pass: clamp ranks to valid catalog entries
  for (const node of SKILL_NODES) {
    const v = src[node.id];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
      cleaned[node.id] = Math.min(node.maxRank, Math.floor(v));
    }
  }

  // Second pass: drop nodes whose prerequisites are not satisfied (tier order 1 -> 2 -> 3)
  for (const tier of [1, 2, 3] as const) {
    for (const node of SKILL_NODES) {
      if (node.tier !== tier || !(node.id in cleaned)) continue;
      const reqsMet = node.requires.every((reqId) => (cleaned[reqId] ?? 0) >= 1);
      if (!reqsMet) {
        delete cleaned[node.id];
      }
    }
  }

  // Third pass: enforce total level budget per class (trim highest tiers first if overspent)
  const budget = computeTotalSkillPointsForLevel(level);
  const byClass = new Map<RpgClassId, typeof SKILL_NODES[number][]>();
  for (const node of SKILL_NODES) {
    if (!(node.id in cleaned)) continue;
    const list = byClass.get(node.classId) ?? [];
    list.push(node);
    byClass.set(node.classId, list);
  }
  for (const [classId, nodes] of byClass) {
    let spent = countSpentSkillPointsForClass(cleaned, classId);
    if (spent <= budget) continue;
    nodes.sort((a, b) => b.tier - a.tier);
    for (const node of nodes) {
      while (spent > budget && (cleaned[node.id] ?? 0) > 0) {
        cleaned[node.id] -= 1;
        spent -= 1;
        if (cleaned[node.id] <= 0) delete cleaned[node.id];
      }
    }
  }

  return cleaned;
}

/** Pure: switches selected class and recalculates skillPointsAvailable for that class. */
export function selectRpgClass(
  prev: RpgProfileV4,
  classId: RpgClassId,
): RpgProfileV4 {
  const safeClass: RpgClassId = isRpgClassId(classId) ? classId : DEFAULT_RPG_CLASS_ID;
  const available = computeAvailableSkillPoints(prev.level, prev.unlockedSkills, safeClass);
  const equip = cloneEquipmentState(prev);
  return {
    ...prev,
    attributes: { ...prev.attributes },
    factions: { ...prev.factions },
    masteries: { ...prev.masteries },
    levelHistory: prev.levelHistory.map((m) => ({ ...m })),
    daily: { ...prev.daily },
    unlockedSkills: { ...prev.unlockedSkills },
    activeSpecBranchByClass: { ...(prev.activeSpecBranchByClass ?? {}) },
    ...equip,
    selectedClassId: safeClass,
    skillPointsAvailable: available,
  };
}

/** Checks strictly whether `nodeId` can be unlocked/ranked up for the profile's active class. */
export function canAllocateSkillNode(
  profile: RpgProfileV4,
  nodeId: string,
): { ok: boolean; reason?: string } {
  const def = SKILL_NODE_MAP[nodeId];
  if (!def) return { ok: false, reason: 'Nodo inexistente' };
  if (def.classId !== profile.selectedClassId) {
    return { ok: false, reason: 'El nodo pertenece a otra clase' };
  }
  const available = computeAvailableSkillPoints(profile.level, profile.unlockedSkills, profile.selectedClassId);
  if (available <= 0) {
    return { ok: false, reason: 'Sin puntos de habilidad disponibles' };
  }
  const curRank = profile.unlockedSkills[nodeId] ?? 0;
  if (curRank >= def.maxRank) {
    return { ok: false, reason: 'Rango máximo alcanzado' };
  }
  for (const reqId of def.requires) {
    if ((profile.unlockedSkills[reqId] ?? 0) < 1) {
      const reqDef = SKILL_NODE_MAP[reqId];
      return { ok: false, reason: `Requiere ${reqDef?.name ?? reqId}` };
    }
  }
  return { ok: true };
}

/** Pure: allocates 1 skill point into a validated node of the active class. */
export function allocateSkillNode(
  prev: RpgProfileV4,
  nodeId: string,
): { ok: boolean; profile: RpgProfileV4; reason?: string } {
  const check = canAllocateSkillNode(prev, nodeId);
  if (!check.ok) {
    return { ok: false, profile: prev, reason: check.reason };
  }
  const unlockedSkills = { ...prev.unlockedSkills };
  unlockedSkills[nodeId] = (unlockedSkills[nodeId] ?? 0) + 1;
  const classId = prev.selectedClassId;
  const available = computeAvailableSkillPoints(prev.level, unlockedSkills, classId);
  const dominantBranch = resolveActiveBranchForClass(unlockedSkills, classId);
  const activeSpecBranchByClass: Partial<Record<RpgClassId, string>> = {
    ...(prev.activeSpecBranchByClass ?? {}),
  };
  if (dominantBranch) {
    activeSpecBranchByClass[classId] = dominantBranch;
  }
  const equip = cloneEquipmentState(prev);

  return {
    ok: true,
    profile: {
      ...prev,
      attributes: { ...prev.attributes },
      factions: { ...prev.factions },
      masteries: { ...prev.masteries },
      levelHistory: prev.levelHistory.map((m) => ({ ...m })),
      daily: { ...prev.daily },
      ...equip,
      unlockedSkills,
      skillPointsAvailable: available,
      activeSpecBranchByClass,
    },
  };
}

/** Pure: clean 100% Respec for the currently selected class, returning all spent skill points. */
export function resetClassSkills(
  prev: RpgProfileV4,
): { profile: RpgProfileV4; refundedPoints: number } {
  const classId = prev.selectedClassId;
  const unlockedSkills = { ...prev.unlockedSkills };
  let refunded = 0;

  for (const nodeId of Object.keys(unlockedSkills)) {
    const def = SKILL_NODE_MAP[nodeId];
    if (def && def.classId === classId) {
      refunded += unlockedSkills[nodeId] ?? 0;
      delete unlockedSkills[nodeId];
    }
  }

  const activeSpecBranchByClass: Partial<Record<RpgClassId, string>> = {
    ...(prev.activeSpecBranchByClass ?? {}),
  };
  delete activeSpecBranchByClass[classId];

  const available = computeAvailableSkillPoints(prev.level, unlockedSkills, classId);
  const equip = cloneEquipmentState(prev);
  return {
    refundedPoints: refunded,
    profile: {
      ...prev,
      attributes: { ...prev.attributes },
      factions: { ...prev.factions },
      masteries: { ...prev.masteries },
      levelHistory: prev.levelHistory.map((m) => ({ ...m })),
      daily: { ...prev.daily },
      ...equip,
      unlockedSkills,
      skillPointsAvailable: available,
      activeSpecBranchByClass,
    },
  };
}

/**
 * Pure: aggregates all passive modifiers and mechanical flags for the active class's skill tree,
 * enforcing strict ceilings so builds stay balanced under `balance.ts` soft caps.
 */
export function computeClassSkillModifiers(profile: RpgProfileV4): ClassSkillModifiers {
  const classId = isRpgClassId(profile.selectedClassId) ? profile.selectedClassId : DEFAULT_RPG_CLASS_ID;
  const flags = new Set<string>();
  let damagePct = 0;
  let meleeDamagePct = 0;
  let fireRatePct = 0;
  let moveSpeedPct = 0;
  let critChanceBonus = 0;
  let critMultBonus = 0;
  let elementalPotencyPct = 0;
  let dashCdPct = 0;
  let classSkillCdPct = 0;
  let pulseCdPct = 0;
  let manaRegenBonus = 0;
  let maxHpBonus = 0;
  let healEfficiencyPct = 0;
  let extraPierce = 0;
  let extraBounces = 0;
  let turretFireRatePct = 0;
  let turretLifePct = 0;
  let goldBonusPct = 0;
  let chargeSpeedPct = 0;
  let spentPointsInClass = 0;

  for (const node of SKILL_NODES) {
    if (node.classId !== classId) continue;
    const rank = Math.min(node.maxRank, Math.max(0, Math.floor(profile.unlockedSkills[node.id] ?? 0)));
    if (rank <= 0) continue;
    spentPointsInClass += rank;
    for (const f of node.flags) flags.add(f);
    const m = node.modifiers;
    if (m.damagePctPerRank) damagePct += m.damagePctPerRank * rank;
    if (m.meleeDamagePctPerRank) meleeDamagePct += m.meleeDamagePctPerRank * rank;
    if (m.fireRatePctPerRank) fireRatePct += m.fireRatePctPerRank * rank;
    if (m.moveSpeedPctPerRank) moveSpeedPct += m.moveSpeedPctPerRank * rank;
    if (m.critChancePerRank) critChanceBonus += m.critChancePerRank * rank;
    if (m.critMultPerRank) critMultBonus += m.critMultPerRank * rank;
    if (m.elementalPotencyPctPerRank) elementalPotencyPct += m.elementalPotencyPctPerRank * rank;
    if (m.dashCdPctPerRank) dashCdPct += m.dashCdPctPerRank * rank;
    if (m.classSkillCdPctPerRank) classSkillCdPct += m.classSkillCdPctPerRank * rank;
    if (m.pulseCdPctPerRank) pulseCdPct += m.pulseCdPctPerRank * rank;
    if (m.manaRegenPerRank) manaRegenBonus += m.manaRegenPerRank * rank;
    if (m.maxHpBonusPerRank) maxHpBonus += m.maxHpBonusPerRank * rank;
    if (m.healEfficiencyPctPerRank) healEfficiencyPct += m.healEfficiencyPctPerRank * rank;
    if (m.extraPiercePerRank) extraPierce += rank >= 2 && node.id === 'co_ricochet_geometry' ? 1 : m.extraPiercePerRank * rank;
    if (m.extraBouncesPerRank) extraBounces += node.id === 'co_ricochet_geometry' ? 1 : m.extraBouncesPerRank * rank;
    if (m.turretFireRatePctPerRank) turretFireRatePct += m.turretFireRatePctPerRank * rank;
    if (m.turretLifePctPerRank) turretLifePct += m.turretLifePctPerRank * rank;
    if (m.goldBonusPctPerRank) goldBonusPct += m.goldBonusPctPerRank * rank;
    if (m.chargeSpeedPctPerRank) chargeSpeedPct += m.chargeSpeedPctPerRank * rank;
  }

  return {
    classId,
    damagePct: Math.min(0.28, +damagePct.toFixed(4)),
    meleeDamagePct: Math.min(0.4, +meleeDamagePct.toFixed(4)),
    fireRatePct: Math.min(0.26, +fireRatePct.toFixed(4)),
    moveSpeedPct: Math.min(0.2, +moveSpeedPct.toFixed(4)),
    critChanceBonus: Math.min(0.24, +critChanceBonus.toFixed(4)),
    critMultBonus: Math.min(0.55, +critMultBonus.toFixed(3)),
    elementalPotencyPct: Math.min(0.45, +elementalPotencyPct.toFixed(4)),
    dashCdPct: Math.min(0.26, +dashCdPct.toFixed(4)),
    classSkillCdPct: Math.min(0.3, +classSkillCdPct.toFixed(4)),
    pulseCdPct: Math.min(0.25, +pulseCdPct.toFixed(4)),
    manaRegenBonus: Math.min(2.6, +manaRegenBonus.toFixed(2)),
    maxHpBonus: Math.min(3, Math.floor(maxHpBonus)),
    healEfficiencyPct: Math.min(0.4, +healEfficiencyPct.toFixed(4)),
    extraPierce: Math.min(2, Math.floor(extraPierce)),
    extraBounces: Math.min(2, Math.floor(extraBounces)),
    turretFireRatePct: Math.min(0.45, +turretFireRatePct.toFixed(4)),
    turretLifePct: Math.min(0.45, +turretLifePct.toFixed(4)),
    goldBonusPct: Math.min(0.25, +goldBonusPct.toFixed(4)),
    chargeSpeedPct: Math.min(0.36, +chargeSpeedPct.toFixed(4)),
    flags,
    activeBranchId: resolveActiveBranchForClass(profile.unlockedSkills, classId),
    spentPointsInClass,
  };
}

/** Equips the active class's starting weapon and initializes runtime class skill fields on a PlayerEntity. */
export function applyClassStartingLoadout(player: PlayerEntity, profile: RpgProfileV4): void {
  const classId = isRpgClassId(profile.selectedClassId) ? profile.selectedClassId : DEFAULT_RPG_CLASS_ID;
  const def = CLASS_MAP[classId];
  player.classId = classId;
  player.unlockedWeapons = [def.startingWeapon];
  player.activeWeapon = def.startingWeapon;
  player.classSkillCooldownTimer = 0;
  player.classShieldCharges = 0;
  player.aegisReflectTimer = 0;
  player.predatorBuffTimer = 0;
  player.classOrbitalTimer = 0;
  player.classOrbitalAngle = 0;
  player.classSkillMods = computeClassSkillModifiers(profile);
  invalidatePlayerStatCache(player, 'build');
}
