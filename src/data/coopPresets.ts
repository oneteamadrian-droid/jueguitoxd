/**
 * What changes when more people come. Nobody has more life for it except bosses, which are only one: there are more
 * people in every fight (`crowdFor`), they move a little faster and one more may attack at the same time.
 */
export interface CoopScalingConfig {
  playerCount: number;
  /** Of an ordinary fight, how many come for each one that would come alone. */
  crowdMult: number;
  bossHpMult: number;
  /** Mini-bosses, and elites that are not made of rules. */
  eliteHpMult: number;
  attackTokensBonus: number;
  enemySpeedMult: number;
  goldMult: number;
  label: string;
  /** Written from the numbers, so the room never promises something else. */
  detail: string;
}

const squadOf = (playerCount: number, cfg: Omit<CoopScalingConfig, 'playerCount' | 'label' | 'detail'>): CoopScalingConfig => {
  const more = (mult: number): string => `+${Math.round((mult - 1) * 100)}%`;
  return {
    playerCount,
    ...cfg,
    label: playerCount === 1 ? 'Estándar (1J)' : `Escuadrón x${playerCount}`,
    detail: playerCount === 1 ? '' : `${more(cfg.crowdMult)} de hostiles · ${cfg.attackTokensBonus} más ${cfg.attackTokensBonus === 1 ? 'ataca' : 'atacan'} a la vez · jefes ${more(cfg.bossHpMult)} de vida`,
  };
};

export const COOP_SCALING: Record<1 | 2 | 3 | 4, CoopScalingConfig> = {
  1: squadOf(1, { crowdMult: 1, bossHpMult: 1, eliteHpMult: 1, attackTokensBonus: 0, enemySpeedMult: 1, goldMult: 1 }),
  2: squadOf(2, { crowdMult: 1.5, bossHpMult: 1.65, eliteHpMult: 1.45, attackTokensBonus: 1, enemySpeedMult: 1.05, goldMult: 1.25 }),
  3: squadOf(3, { crowdMult: 2, bossHpMult: 2.3, eliteHpMult: 1.9, attackTokensBonus: 2, enemySpeedMult: 1.1, goldMult: 1.5 }),
  4: squadOf(4, { crowdMult: 2.5, bossHpMult: 3, eliteHpMult: 2.4, attackTokensBonus: 3, enemySpeedMult: 1.15, goldMult: 1.75 }),
};

export function getCoopScaling(playerCount: number): CoopScalingConfig {
  const clamped = Math.max(1, Math.min(4, Math.floor(playerCount) || 1)) as 1 | 2 | 3 | 4;
  return COOP_SCALING[clamped];
}

/** How many come to a fight that alone would bring `count`. Those who do not fit at the same time come in waves. */
export const crowdFor = (count: number, playerCount: number): number => Math.ceil(count * getCoopScaling(playerCount).crowdMult);

export const PLAYER_SLOT_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6'] as const;

export const PLAYER_SLOT_PRESETS = [
  {
    name: 'J1',
    helmet: 'spartan' as const,
    backGear: 'jetpack' as const,
    shoulderStyle: 'heavy' as const,
    armorColor: '#475569',
    visorColor: '#38bdf8',
  },
  {
    name: 'J2',
    helmet: 'cyber' as const,
    backGear: 'core' as const,
    shoulderStyle: 'sleek' as const,
    armorColor: '#1e3a4c',
    visorColor: '#34d399',
  },
  {
    name: 'J3',
    helmet: 'reaper' as const,
    backGear: 'cape' as const,
    shoulderStyle: 'scarf' as const,
    armorColor: '#3b2d4d',
    visorColor: '#fbbf24',
  },
  {
    name: 'J4',
    helmet: 'oni' as const,
    backGear: 'katana' as const,
    shoulderStyle: 'spiked' as const,
    armorColor: '#3f2438',
    visorColor: '#f472b6',
  },
] as const;
