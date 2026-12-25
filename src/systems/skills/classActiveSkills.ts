/**
 * Active Class Skill [Q] Execution & Runtime Simulation (Phase 4.5):
 * Thin dispatch facade backed by the exhaustive `CLASS_SKILL_EXECUTORS` registry,
 * deterministic with SeededRng, co-op compatible, and headless-safe.
 */
import type { World } from '../../core/World';
import { CLASS_MAP } from '../../data/classes';
import {
  CLASS_SKILL_EXECUTORS,
  type ClassSkillContext,
  type ClassSkillExecutor,
} from './classes/classSkillRegistry';
import {
  getEffectiveClassSkillCooldown,
  getEffectiveClassSkillManaCost,
  getPlayerClassMods,
} from './skillCombatHooks';

/**
 * Executes the active Class Skill [Q] for `world.player`.
 * Validates alive state, cooldown, and MP cost; returns true if cast succeeded.
 */
export function executeClassActiveSkill(
  world: World,
  aimWorldX?: number,
  aimWorldY?: number,
): boolean {
  const player = world.player;
  if (player.hp <= 0 || (player.classSkillCooldownTimer ?? 0) > 0) return false;

  const mods = getPlayerClassMods(world, player);
  const classDef = CLASS_MAP[mods.classId];
  const manaCost = getEffectiveClassSkillManaCost(world, player);
  if (!world.spendMana(manaCost)) {
    return false;
  }

  const cd = getEffectiveClassSkillCooldown(world, player);
  player.classSkillCooldownTimer = cd;
  player.squashX = 1.22;
  player.squashY = 0.82;

  const hasManaOverflow =
    mods.flags.has('acolyte_mana_overflow') && player.mana >= player.maxMana * 0.65;
  const elemScale =
    1 + (player.buildSnapshot?.elementalPotencyPct ?? 0) + (hasManaOverflow ? 0.18 : 0);
  const overflowRadMult = hasManaOverflow ? 1.22 : 1.0;

  world.spawnFloatingText(
    player.x,
    player.y - 38,
    `¡${classDef.activeSkill.name.toUpperCase()}!`,
    classDef.activeSkill.accentColor,
    'callout',
    1.12,
  );

  CLASS_SKILL_EXECUTORS[mods.classId]({
    world,
    player,
    mods,
    cooldown: cd,
    elemScale,
    overflowRadMult,
    aimWorldX,
    aimWorldY,
  });

  return true;
}

export { CLASS_SKILL_EXECUTORS, type ClassSkillContext, type ClassSkillExecutor };
export { updateClassSkillRuntime } from './classSkillRuntime';
