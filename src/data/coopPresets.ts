export interface CoopScalingConfig {
  playerCount: number;
  enemyHpMult: number;
  bossHpMult: number;
  enemyCountBonus: number;
  attackTokensBonus: number;
  enemySpeedMult: number;
  goldMult: number;
  label: string;
  shortLabel: string;
}

export const COOP_SCALING: Record<1 | 2 | 3 | 4 | 5 | 6, CoopScalingConfig> = {
  1: {
    playerCount: 1,
    enemyHpMult: 1.0,
    bossHpMult: 1.0,
    enemyCountBonus: 0,
    attackTokensBonus: 0,
    enemySpeedMult: 1.0,
    goldMult: 1.0,
    label: 'Estándar (1J)',
    shortLabel: '1J · 100%',
  },
  2: {
    playerCount: 2,
    enemyHpMult: 1.45,
    bossHpMult: 1.65,
    enemyCountBonus: 2,
    attackTokensBonus: 1,
    enemySpeedMult: 1.05,
    goldMult: 1.25,
    label: 'Escuadrón x2 (+45% Vida · +2 Hostiles)',
    shortLabel: '2J · 145%',
  },
  3: {
    playerCount: 3,
    enemyHpMult: 1.9,
    bossHpMult: 2.3,
    enemyCountBonus: 4,
    attackTokensBonus: 2,
    enemySpeedMult: 1.1,
    goldMult: 1.5,
    label: 'Escuadrón x3 (+90% Vida · +4 Hostiles)',
    shortLabel: '3J · 190%',
  },
  4: {
    playerCount: 4,
    enemyHpMult: 2.4,
    bossHpMult: 3.0,
    enemyCountBonus: 6,
    attackTokensBonus: 3,
    enemySpeedMult: 1.15,
    goldMult: 1.75,
    label: 'Asalto x4 (+140% Vida · +6 Hostiles)',
    shortLabel: '4J · 240%',
  },
  5: {
    playerCount: 5,
    enemyHpMult: 2.85,
    bossHpMult: 3.7,
    enemyCountBonus: 8,
    attackTokensBonus: 4,
    enemySpeedMult: 1.18,
    goldMult: 2.0,
    label: 'Asalto x5 (+185% Vida · +8 Hostiles)',
    shortLabel: '5J · 285%',
  },
  6: {
    playerCount: 6,
    enemyHpMult: 3.3,
    bossHpMult: 4.4,
    enemyCountBonus: 10,
    attackTokensBonus: 5,
    enemySpeedMult: 1.2,
    goldMult: 2.25,
    label: 'Legión x6 (+230% Vida · +10 Hostiles)',
    shortLabel: '6J · 330%',
  },
};

export function getCoopScaling(playerCount: number): CoopScalingConfig {
  const clamped = Math.max(1, Math.min(6, Math.floor(playerCount) || 1)) as 1 | 2 | 3 | 4 | 5 | 6;
  return COOP_SCALING[clamped];
}

export const PLAYER_SLOT_COLORS = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#fb923c', '#a78bfa'] as const;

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
  {
    name: 'J5',
    helmet: 'knight' as const,
    backGear: 'halo_ring' as const,
    shoulderStyle: 'sleek' as const,
    armorColor: '#4a3b1e',
    visorColor: '#fb923c',
  },
  {
    name: 'J6',
    helmet: 'cyber' as const,
    backGear: 'katana' as const,
    shoulderStyle: 'scarf' as const,
    armorColor: '#2e2a4a',
    visorColor: '#a78bfa',
  },
] as const;
