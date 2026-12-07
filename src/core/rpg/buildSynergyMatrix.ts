/**
 * Unified Multi-Source Build Synergy Matrix:
 * Connects Class (+ active Specialization Branch / [Q]) + Equipped Weapons + Run Relics +
 * Persistent 8-Slot Equipment + Socketed Runes into canonical tags and Build Doctrines.
 * Enforces strict multi-source commitment (thresholds 3 / 5 / 7 from >= 2 / 2 / 3 distinct sources).
 * Pure headless TypeScript (SeededRng deterministic, zero DOM).
 */
import { BLACKSMITH_BALANCE, EQUIPMENT_BALANCE } from '../../data/balance';
import { CLASS_MAP, DEFAULT_RPG_CLASS_ID, isRpgClassId, type SpecBranchId } from '../../data/classes';
import {
  EQUIPMENT_SLOTS,
  EQUIPMENT_TAG_META,
  EQUIPMENT_TEMPLATE_MAP,
  type EquipmentSlot,
  type EquipmentTag,
} from '../../data/equipment';
import { countRelicTags } from '../../data/relics';
import type { RpgProfileV4 } from '../../data/rpgCore';
import {
  BRANCH_SYNERGY_TAGS,
  CLASS_SYNERGY_TAGS,
  DOCTRINE_CATALOG,
  isRuneId,
  RELIC_TAG_TO_EQUIPMENT_TAG,
  RUNE_MAP,
  type DoctrineId,
  type DoctrineTierDesc,
  type RuneDef,
  type RuneId,
} from '../../data/runes';
import { WEAPON_META_MAP } from '../../data/weapons';
import type { WeaponId } from '../types';
import { resolveActiveBranchForClass } from './rpgClasses';
import { canEquipItemInSlot } from './rpgEquipment';

export type SynergySource = 'class' | 'weapon' | 'relic' | 'equipment' | 'rune';

export const SYNERGY_SOURCE_LABELS: Readonly<Record<SynergySource, string>> = {
  class: 'Clase',
  weapon: 'Arma',
  relic: 'Reliquia',
  equipment: 'Equipo',
  rune: 'Runa',
};

export interface TagSynergyBreakdown {
  tag: EquipmentTag;
  label: string;
  color: string;
  total: number;
  bySource: Record<SynergySource, number>;
  sources: SynergySource[];
}

export interface CompiledSocketedRune {
  readonly runeId: RuneId;
  readonly def: RuneDef;
  readonly sourceUid: string;
  readonly sourceSlot: EquipmentSlot;
  readonly cooldownSec: number;
}

export interface EvaluatedDoctrine {
  readonly id: DoctrineId;
  readonly name: string;
  readonly shortName: string;
  readonly glyph: string;
  readonly accentColor: string;
  readonly requiredTags: readonly EquipmentTag[];
  readonly fantasy: string;
  readonly totalTagScore: number;
  readonly contributingSources: SynergySource[];
  readonly activeTier: 0 | 1 | 2 | 3;
  readonly activeTierInfo: DoctrineTierDesc | null;
  readonly nextTierInfo: DoctrineTierDesc | null;
  readonly tagsMissingForNext: number;
  readonly sourcesMissingForNext: number;
  readonly missingHint: string | null;
}

export interface BuildSynergyMatrix {
  tagBreakdown: TagSynergyBreakdown[];
  activeDoctrines: EvaluatedDoctrine[];
  allDoctrines: EvaluatedDoctrine[];
  missingSuggestions: EvaluatedDoctrine[];
  socketedRunes: CompiledSocketedRune[];
}

const ALL_EQUIP_TAGS: readonly EquipmentTag[] = [
  'fuego',
  'veneno',
  'escarcha',
  'rayo',
  'rebote',
  'critico',
  'dash',
  'sigilo',
  'defensa',
];

function createEmptySourceMap(): Record<SynergySource, number> {
  return { class: 0, weapon: 0, relic: 0, equipment: 0, rune: 0 };
}

export function collectEquippedSocketedRunes(profile: RpgProfileV4): CompiledSocketedRune[] {
  const byUid = new Map((profile.gearInventory ?? []).map((g) => [g.uid, g]));
  const seenUids = new Set<string>();
  const out: CompiledSocketedRune[] = [];

  for (const slot of EQUIPMENT_SLOTS) {
    const uid = profile.equippedGear?.[slot];
    if (!uid || seenUids.has(uid)) continue;
    const item = byUid.get(uid);
    if (!item || !EQUIPMENT_TEMPLATE_MAP[item.templateId] || !canEquipItemInSlot(item, slot)) continue;
    seenUids.add(uid);

    const seenInItem = new Set<RuneId>();
    for (let idx = 0; idx < Math.min(item.maxSockets, item.sockets.length); idx++) {
      const rId = item.sockets[idx];
      if (!isRuneId(rId) || seenInItem.has(rId)) continue;
      seenInItem.add(rId);
      const def = RUNE_MAP[rId];
      if (def.allowedSlots !== 'any' && !def.allowedSlots.includes(slot)) continue;
      out.push({
        runeId: rId,
        def,
        sourceUid: `${item.uid}:s${idx}`,
        sourceSlot: slot,
        cooldownSec: Math.max(EQUIPMENT_BALANCE.minTriggerCooldownSec, def.cooldownSec),
      });
    }
  }
  return out;
}

export function computeBuildSynergyMatrix(params: {
  profile: RpgProfileV4;
  activeWeapon?: WeaponId;
  unlockedWeapons?: readonly WeaponId[];
  relics?: Readonly<Record<string, number>>;
}): BuildSynergyMatrix {
  const { profile, relics } = params;
  const perTag = new Map<EquipmentTag, Record<SynergySource, number>>();
  for (const tag of ALL_EQUIP_TAGS) {
    perTag.set(tag, createEmptySourceMap());
  }

  const addTag = (tag: EquipmentTag, source: SynergySource, amount = 1, cap?: number) => {
    const bucket = perTag.get(tag);
    if (!bucket || amount <= 0) return;
    const next = bucket[source] + amount;
    bucket[source] = cap !== undefined ? Math.min(cap, next) : next;
  };

  // 1. Class + active Specialization Branch
  const classId = isRpgClassId(profile.selectedClassId) ? profile.selectedClassId : DEFAULT_RPG_CLASS_ID;
  for (const tag of CLASS_SYNERGY_TAGS[classId] ?? []) {
    addTag(tag, 'class', 1, 2);
  }
  const activeBranch = resolveActiveBranchForClass(profile.unlockedSkills ?? {}, classId) as SpecBranchId | null;
  if (activeBranch && BRANCH_SYNERGY_TAGS[activeBranch]) {
    for (const tag of BRANCH_SYNERGY_TAGS[activeBranch]) {
      addTag(tag, 'class', 1, 2);
    }
  }

  // 2. Active & equipped Weapons
  const byUid = new Map((profile.gearInventory ?? []).map((g) => [g.uid, g]));
  const baseWpnUid = profile.equippedGear?.base_weapon;
  const baseWpnTpl = baseWpnUid ? EQUIPMENT_TEMPLATE_MAP[byUid.get(baseWpnUid)?.templateId ?? ''] : undefined;
  const fallbackWeapon: WeaponId =
    baseWpnTpl && baseWpnTpl.id !== 'starter_base_weapon' && baseWpnTpl.weaponId
      ? baseWpnTpl.weaponId
      : CLASS_MAP[classId].startingWeapon;

  const weaponList: WeaponId[] = [];
  if (params.activeWeapon && WEAPON_META_MAP[params.activeWeapon]) weaponList.push(params.activeWeapon);
  for (const w of params.unlockedWeapons ?? []) {
    if (WEAPON_META_MAP[w] && !weaponList.includes(w)) weaponList.push(w);
  }
  if (weaponList.length === 0) weaponList.push(fallbackWeapon);

  for (let wIdx = 0; wIdx < weaponList.length; wIdx++) {
    const meta = WEAPON_META_MAP[weaponList[wIdx]];
    if (!meta) continue;
    const seenForWeapon = new Set<EquipmentTag>();
    for (const rTag of meta.tags) {
      const mapped = RELIC_TAG_TO_EQUIPMENT_TAG[rTag];
      if (mapped && !seenForWeapon.has(mapped)) {
        seenForWeapon.add(mapped);
        addTag(mapped, 'weapon', 1, 2);
      }
    }
  }

  // 3. Run Relics (bounded per tag so relics alone cannot skip multi-source requirements)
  if (relics) {
    const relicCounts = countRelicTags(relics);
    for (const [rTag, count] of Object.entries(relicCounts)) {
      if (count <= 0) continue;
      const mapped = RELIC_TAG_TO_EQUIPMENT_TAG[rTag as keyof typeof RELIC_TAG_TO_EQUIPMENT_TAG];
      if (mapped) addTag(mapped, 'relic', Math.min(3, count), 3);
    }
  }

  // 4. Persistent 8-slot Equipped Gear + 5. Socketed Runes
  const seenUids = new Set<string>();
  const starterTagsCounted = new Set<EquipmentTag>();
  for (const slot of EQUIPMENT_SLOTS) {
    const uid = profile.equippedGear?.[slot];
    if (!uid || seenUids.has(uid)) continue;
    const item = byUid.get(uid);
    if (!item || !EQUIPMENT_TEMPLATE_MAP[item.templateId] || !canEquipItemInSlot(item, slot)) continue;
    seenUids.add(uid);
    const isUnupgradedStarter = item.templateId.startsWith('starter_') && item.upgradeLevel === 0;
    const uniqueGearTags = new Set<EquipmentTag>(item.tags);
    for (const tag of uniqueGearTags) {
      if (isUnupgradedStarter) {
        if (starterTagsCounted.has(tag)) continue;
        starterTagsCounted.add(tag);
      }
      addTag(tag, 'equipment', 1, 4);
    }
  }

  const socketedRunes = collectEquippedSocketedRunes(profile);
  for (const sr of socketedRunes) {
    addTag(sr.def.tag, 'rune', 1, 3);
  }

  const tagBreakdown: TagSynergyBreakdown[] = ALL_EQUIP_TAGS.map((tag) => {
    const bySource = perTag.get(tag)!;
    const sources = (Object.keys(bySource) as SynergySource[]).filter((s) => bySource[s] > 0);
    const total = bySource.class + bySource.weapon + bySource.relic + bySource.equipment + bySource.rune;
    return {
      tag,
      label: EQUIPMENT_TAG_META[tag].label,
      color: EQUIPMENT_TAG_META[tag].color,
      total,
      bySource,
      sources,
    };
  }).sort((a, b) => b.total - a.total || b.sources.length - a.sources.length);

  const [t1, t2, t3] = BLACKSMITH_BALANCE.doctrineThresholds;
  const [s1, s2, s3] = BLACKSMITH_BALANCE.doctrineMinSources;

  const allDoctrines: EvaluatedDoctrine[] = DOCTRINE_CATALOG.map((doc) => {
    let totalTagScore = 0;
    const sourceSet = new Set<SynergySource>();
    for (const reqTag of doc.requiredTags) {
      const bucket = perTag.get(reqTag);
      if (!bucket) continue;
      for (const src of Object.keys(bucket) as SynergySource[]) {
        if (bucket[src] > 0) {
          totalTagScore += bucket[src];
          sourceSet.add(src);
        }
      }
    }
    const contributingSources = [...sourceSet];
    const srcCount = contributingSources.length;

    let activeTier: 0 | 1 | 2 | 3 = 0;
    if (totalTagScore >= t3 && srcCount >= s3) activeTier = 3;
    else if (totalTagScore >= t2 && srcCount >= s2) activeTier = 2;
    else if (totalTagScore >= t1 && srcCount >= s1) activeTier = 1;

    const activeTierInfo =
      activeTier === 1 ? doc.tiers[0] : activeTier === 2 ? doc.tiers[1] : activeTier === 3 ? doc.tiers[2] : null;
    const nextTierInfo =
      activeTier === 0 ? doc.tiers[0] : activeTier === 1 ? doc.tiers[1] : activeTier === 2 ? doc.tiers[2] : null;
    const tagsMissingForNext = nextTierInfo ? Math.max(0, nextTierInfo.tagThreshold - totalTagScore) : 0;
    const sourcesMissingForNext = nextTierInfo ? Math.max(0, nextTierInfo.minSources - srcCount) : 0;

    let missingHint: string | null = null;
    if (nextTierInfo) {
      const parts: string[] = [];
      if (tagsMissingForNext > 0) parts.push(`+${tagsMissingForNext} tag`);
      if (sourcesMissingForNext > 0) {
        parts.push(`+${sourcesMissingForNext} fuente${sourcesMissingForNext > 1 ? 's' : ''} distinta${sourcesMissingForNext > 1 ? 's' : ''}`);
      }
      missingHint =
        parts.length > 0
          ? `Nivel ${nextTierInfo.tier}: falta ${parts.join(' y ')} (${doc.requiredTags.map((t) => EQUIPMENT_TAG_META[t].label).join('/')})`
          : null;
    }

    return {
      id: doc.id,
      name: doc.name,
      shortName: doc.shortName,
      glyph: doc.glyph,
      accentColor: doc.accentColor,
      requiredTags: doc.requiredTags,
      fantasy: doc.fantasy,
      totalTagScore,
      contributingSources,
      activeTier,
      activeTierInfo,
      nextTierInfo,
      tagsMissingForNext,
      sourcesMissingForNext,
      missingHint,
    };
  });

  const activeDoctrines = allDoctrines
    .filter((d) => d.activeTier >= 1)
    .sort((a, b) => b.activeTier - a.activeTier || b.totalTagScore - a.totalTagScore);

  const missingSuggestions = allDoctrines
    .filter((d) => d.activeTier < 3)
    .sort((a, b) => {
      const distA = a.tagsMissingForNext + a.sourcesMissingForNext * 2;
      const distB = b.tagsMissingForNext + b.sourcesMissingForNext * 2;
      return distA - distB || b.totalTagScore - a.totalTagScore;
    })
    .slice(0, 3);

  return {
    tagBreakdown,
    activeDoctrines,
    allDoctrines,
    missingSuggestions,
    socketedRunes,
  };
}
