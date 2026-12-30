/** Which figure each boss wears. */
import type { BossBodyId } from '../../../data/bossParts';
import type { Figure } from '../../atlas/figureBodies';
import type { BossLook } from './bossRig';
import { BLIGHT_MATRIARCH_FIGURE, CINDER_SERAPH_FIGURE, NECROTIC_HIVE_FIGURE, RIFT_WEAVER_BOSS_FIGURE } from './crowdBosses';
import { ASHEN_TYRANT_FIGURE, BREACH_FOREMAN_FIGURE, CRUCIBLE_ARCHITECT_FIGURE, IRON_WARDEN_FIGURE } from './gateBosses';
import { ABYSS_ARCHITECT_FIGURE, GLASS_SOVEREIGN_FIGURE, MARGA_BOSS_FIGURE, MITHRIX_COLOSSUS_FIGURE } from './hostBosses';
import { AETHER_SOVEREIGN_FIGURE, OBSIDIAN_PENDULUM_FIGURE, SIGIL_ORACLE_FIGURE, VOLTAIC_JUDGE_FIGURE } from './measureBosses';

export const BOSS_FIGURES: Readonly<Record<BossBodyId, Figure<BossLook>>> = {
  iron_warden: IRON_WARDEN_FIGURE,
  sigil_oracle: SIGIL_ORACLE_FIGURE,
  glass_sovereign: GLASS_SOVEREIGN_FIGURE,
  cinder_seraph: CINDER_SERAPH_FIGURE,
  necrotic_hive: NECROTIC_HIVE_FIGURE,
  voltaic_judge: VOLTAIC_JUDGE_FIGURE,
  abyss_architect: ABYSS_ARCHITECT_FIGURE,
  mithrix_colossus: MITHRIX_COLOSSUS_FIGURE,
  obsidian_pendulum: OBSIDIAN_PENDULUM_FIGURE,
  ashen_tyrant: ASHEN_TYRANT_FIGURE,
  blight_matriarch: BLIGHT_MATRIARCH_FIGURE,
  breach_foreman: BREACH_FOREMAN_FIGURE,
  marga_soler: MARGA_BOSS_FIGURE,
  crucible_architect: CRUCIBLE_ARCHITECT_FIGURE,
  rift_weaver: RIFT_WEAVER_BOSS_FIGURE,
  aether_sovereign: AETHER_SOVEREIGN_FIGURE,
};
