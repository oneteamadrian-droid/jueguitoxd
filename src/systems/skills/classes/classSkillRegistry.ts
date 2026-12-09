/**
 * Exhaustive, immutable registry mapping every `RpgClassId` to its dedicated [Q] skill executor.
 */
import type { RpgClassId } from '../../../data/classes';
import { executeAbyssStalkerSkill } from './abyssStalkerSkill';
import { executeChronoWardenSkill } from './chronoWardenSkill';
import type { ClassSkillContext, ClassSkillExecutor } from './classSkillShared';
import { executeIronVanguardSkill } from './ironVanguardSkill';
import { executePlagueAlchemistSkill } from './plagueAlchemistSkill';
import { executeSigilAcolyteSkill } from './sigilAcolyteSkill';

export type { ClassSkillContext, ClassSkillExecutor };

export const CLASS_SKILL_EXECUTORS: Readonly<Record<RpgClassId, ClassSkillExecutor>> =
  Object.freeze({
    iron_vanguard: executeIronVanguardSkill,
    sigil_acolyte: executeSigilAcolyteSkill,
    abyss_stalker: executeAbyssStalkerSkill,
    plague_alchemist: executePlagueAlchemistSkill,
    chrono_warden: executeChronoWardenSkill,
  });
