/**
 * Exhaustive, immutable registry mapping every `BossArchetypeId` to its cohesive pattern module.
 * Also verifies at compile time that every `BossAttackKind` belongs to one of the registered modules.
 */
import type { BossArchetypeId, BossAttackKind } from '../../../data/bosses';
import { abyssArchitectPatterns, type AbyssArchitectAttack } from './abyssArchitectPatterns';
import { ashenTyrantPatterns, type AshenTyrantAttack } from './ashenTyrantPatterns';
import { blightMatriarchPatterns, type BlightMatriarchAttack } from './blightMatriarchPatterns';
import { breachForemanPatterns, type BreachForemanAttack } from './breachForemanPatterns';
import type {
  BossActiveContext,
  BossPatternModule,
  BossReleaseContext,
  BossWindupContext,
} from './bossPatternShared';
import { cinderSeraphPatterns, type CinderSeraphAttack } from './cinderSeraphPatterns';
import { glassSovereignPatterns, type GlassSovereignAttack } from './glassSovereignPatterns';
import { ironWardenPatterns, type IronWardenAttack } from './ironWardenPatterns';
import { margaSolerPatterns, type MargaSolerAttack } from './margaSolerPatterns';
import { mithrixColossusPatterns, type MithrixColossusAttack } from './mithrixColossusPatterns';
import { necroticHivePatterns, type NecroticHiveAttack } from './necroticHivePatterns';
import { obsidianPendulumPatterns, type ObsidianPendulumAttack } from './obsidianPendulumPatterns';
import { sigilOraclePatterns, type SigilOracleAttack } from './sigilOraclePatterns';
import { voltaicJudgePatterns, type VoltaicJudgeAttack } from './voltaicJudgePatterns';

export type { BossActiveContext, BossPatternModule, BossReleaseContext, BossWindupContext };

type CoveredBossAttacks =
  | IronWardenAttack
  | SigilOracleAttack
  | NecroticHiveAttack
  | VoltaicJudgeAttack
  | AbyssArchitectAttack
  | ObsidianPendulumAttack
  | GlassSovereignAttack
  | CinderSeraphAttack
  | AshenTyrantAttack
  | MithrixColossusAttack
  | BlightMatriarchAttack
  | BreachForemanAttack
  | MargaSolerAttack;

// Compile-time exhaustiveness guard: fails tsc if any BossAttackKind is not covered by a module.
type AssertAllBossAttacksCovered = Exclude<BossAttackKind, CoveredBossAttacks> extends never ? true : never;
const _ALL_BOSS_ATTACKS_COVERED: AssertAllBossAttacksCovered = true;
void _ALL_BOSS_ATTACKS_COVERED;

export const BOSS_PATTERN_REGISTRY: Readonly<Record<BossArchetypeId, BossPatternModule>> =
  Object.freeze({
    iron_warden: ironWardenPatterns,
    sigil_oracle: sigilOraclePatterns,
    necrotic_hive: necroticHivePatterns,
    voltaic_judge: voltaicJudgePatterns,
    abyss_architect: abyssArchitectPatterns,
    obsidian_pendulum: obsidianPendulumPatterns,
    glass_sovereign: glassSovereignPatterns,
    cinder_seraph: cinderSeraphPatterns,
    ashen_tyrant: ashenTyrantPatterns,
    mithrix_colossus: mithrixColossusPatterns,
    blight_matriarch: blightMatriarchPatterns,
    breach_foreman: breachForemanPatterns,
    marga_soler: margaSolerPatterns,
  });
