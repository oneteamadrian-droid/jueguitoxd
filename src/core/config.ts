import type {
  AestheticStyle,
  BiomeId,
  PetKind,
  PlayerStats,
  ResolvedAesthetic,
  WeaponId,
} from './types';

export const ENGINE_CONFIG = {
  fixedDt: 1 / 60,
  fixedHz: 60,
  maxFrameDt: 0.05,
  maxSubSteps: 5,
  spatialCellSize: 96,
  projectilePoolCapacity: 560,
  particlePoolCapacity: 700,
  floatingTextPoolCapacity: 80,
} as const;

export const ARENA_CONFIG = {
  roomWidth: 1280,
  roomHeight: 820,
  wallThickness: 48,
  tileSize: 64,
  safeSpawnRadius: 270,
  maxAttackTokens: 4,
  roomsPerStage: 4,
  stagesPerBoss: 3,
} as const;

export const MAX_EQUIPPED_WEAPONS = 2;
export const MAX_PLAYERS = 6;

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

export const BASE_PLAYER_STATS: PlayerStats = {
  maxHp: 6,
  maxMana: 100,
  manaRegen: 3.8,
  manaCostMultiplier: 1.0,
  moveSpeed: 320,
  flickDamage: 28,
  flickCooldown: 0.23,
  flickSpeed: 1080,
  flickManaBonus: 0,
  sniperDamage: 88,
  sniperCooldown: 0.76,
  sniperShieldBreak: 1.0,
  rocketDamage: 74,
  rocketCooldown: 0.9,
  rocketSplashRadius: 132,
  rocketSelfDamage: 1,
  shotgunDamage: 18,
  shotgunCooldown: 0.62,
  shotgunPellets: 5,
  plasmaDamage: 36,
  plasmaCooldown: 0.44,
  plasmaChains: 2,
  meleeDamage: 40,
  meleeRange: 92,
  meleeCooldown: 0.35,
  abilityCooldown: 10.0,
  trackDps: 50,
  trackRange: 430,
  dashCooldown: 1.0,
  dashSpeed: 775,
  reflexCritMultiplier: 2.0,
  pierceCount: 0,
  enemySpeedModifier: 1.0,
};

export interface WeaponMeta {
  id: WeaponId;
  keyHint: string;
  label: string;
  shortLabel: string;
  manaCost: number;
  manaRefund: number;
  color: string;
  tagline: string;
}

export const WEAPON_LIST: readonly WeaponMeta[] = [
  {
    id: 'flick',
    keyHint: '1',
    label: 'Pulso Táctico',
    shortLabel: 'Pulso',
    manaCost: 8,
    manaRefund: 11,
    color: '#38bdf8',
    tagline: 'Rápido · 8 Maná (+11 al acertar)',
  },
  {
    id: 'shotgun',
    keyHint: '2',
    label: 'Escopeta de Metralla',
    shortLabel: 'Escopeta',
    manaCost: 16,
    manaRefund: 5,
    color: '#fb923c',
    tagline: '5 perdigones · 16 Maná (+5/impacto)',
  },
  {
    id: 'sniper',
    keyHint: '3',
    label: 'Rifle Riel',
    shortLabel: 'Riel',
    manaCost: 22,
    manaRefund: 26,
    color: '#fbbf24',
    tagline: 'Instantáneo al cursor · 22 Maná (+26)',
  },
  {
    id: 'plasma',
    keyHint: '4',
    label: 'Arco Voltaico',
    shortLabel: 'Volta',
    manaCost: 18,
    manaRefund: 14,
    color: '#a855f7',
    tagline: 'Salta rayos en cadena · Reacciona con Hielo/Veneno',
  },
  {
    id: 'rocket',
    keyHint: '5',
    label: 'Lanzacohetes de Escoria',
    shortLabel: 'Cohete',
    manaCost: 28,
    manaRefund: 16,
    color: '#f43f5e',
    tagline: 'Explosión área (daño propio) · 28 Maná',
  },
];

export const WEAPON_META_MAP: Record<WeaponId, WeaponMeta> = {
  flick: WEAPON_LIST[0],
  shotgun: WEAPON_LIST[1],
  sniper: WEAPON_LIST[2],
  plasma: WEAPON_LIST[3],
  rocket: WEAPON_LIST[4],
};

export interface PetMeta {
  kind: PetKind;
  name: string;
  abilityLabel: string;
  bodyColor: string;
  accentColor: string;
}

export const PET_CONFIGS: Record<PetKind, PetMeta> = {
  hound: {
    kind: 'hound',
    name: 'Mastín de Acero',
    abilityLabel: 'Desgarra enemigos y recoge Oro',
    bodyColor: '#d97706',
    accentColor: '#fde68a',
  },
  owl: {
    kind: 'owl',
    name: 'Dron Nocturno',
    abilityLabel: 'Dispara haces y restaura Maná',
    bodyColor: '#38bdf8',
    accentColor: '#e0f2fe',
  },
  frost_slime: {
    kind: 'frost_slime',
    name: 'Núcleo Criogénico',
    abilityLabel: 'Congela enemigos y cura 1 Vida',
    bodyColor: '#22d3ee',
    accentColor: '#cffafe',
  },
};

export interface AestheticThemeConfig {
  id: ResolvedAesthetic;
  label: string;
  shortLabel: string;
  floorOverlay: string;
  accentOverride: string;
  secondaryAccent: string;
  trimStroke: string;
  vignetteTint: string;
  moteColor: string;
  pattern: 'y2k' | 'gothic' | 'brutalism' | 'cyberpunk' | 'steampunk' | 'nanopunk' | 'futurism' | 'normal';
}

export const AESTHETIC_OPTIONS: ReadonlyArray<{ id: AestheticStyle; label: string }> = [
  { id: 'auto', label: 'Dinámica (Por Bioma)' },
  { id: 'brutalism', label: 'Brutalismo' },
  { id: 'gothic', label: 'Gótico' },
  { id: 'cyberpunk', label: 'Cyberpunk' },
  { id: 'y2k', label: 'Y2K Cromo' },
  { id: 'steampunk', label: 'Steampunk' },
  { id: 'nanopunk', label: 'Nanopunk' },
  { id: 'futurism', label: 'Futurismo' },
  { id: 'normal', label: 'Clásico' },
];

export const AESTHETIC_THEMES: Record<ResolvedAesthetic, AestheticThemeConfig> = {
  brutalism: {
    id: 'brutalism',
    label: 'Brutalismo',
    shortLabel: 'BRUTAL',
    floorOverlay: 'rgba(226, 232, 240, 0.045)',
    accentOverride: '#f59e0b',
    secondaryAccent: '#ef4444',
    trimStroke: '#fbbf24',
    vignetteTint: 'rgba(6, 7, 10, 0.56)',
    moteColor: 'rgba(245, 158, 11, 0.35)',
    pattern: 'brutalism',
  },
  gothic: {
    id: 'gothic',
    label: 'Gótico',
    shortLabel: 'GÓTICO',
    floorOverlay: 'rgba(220, 38, 38, 0.05)',
    accentOverride: '#e11d48',
    secondaryAccent: '#d4af37',
    trimStroke: '#9f1239',
    vignetteTint: 'rgba(12, 4, 8, 0.64)',
    moteColor: 'rgba(244, 63, 94, 0.38)',
    pattern: 'gothic',
  },
  cyberpunk: {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    shortLabel: 'CYBER',
    floorOverlay: 'rgba(6, 182, 212, 0.06)',
    accentOverride: '#00f0ff',
    secondaryAccent: '#ff2a85',
    trimStroke: '#06b6d4',
    vignetteTint: 'rgba(6, 5, 18, 0.58)',
    moteColor: 'rgba(0, 240, 255, 0.45)',
    pattern: 'cyberpunk',
  },
  y2k: {
    id: 'y2k',
    label: 'Y2K Cromo',
    shortLabel: 'Y2K',
    floorOverlay: 'rgba(163, 230, 53, 0.05)',
    accentOverride: '#a3e635',
    secondaryAccent: '#38bdf8',
    trimStroke: '#e2e8f0',
    vignetteTint: 'rgba(5, 11, 20, 0.52)',
    moteColor: 'rgba(226, 232, 240, 0.42)',
    pattern: 'y2k',
  },
  steampunk: {
    id: 'steampunk',
    label: 'Steampunk',
    shortLabel: 'STEAM',
    floorOverlay: 'rgba(217, 119, 6, 0.06)',
    accentOverride: '#f59e0b',
    secondaryAccent: '#b45309',
    trimStroke: '#d97706',
    vignetteTint: 'rgba(16, 9, 4, 0.6)',
    moteColor: 'rgba(251, 191, 36, 0.38)',
    pattern: 'steampunk',
  },
  nanopunk: {
    id: 'nanopunk',
    label: 'Nanopunk',
    shortLabel: 'NANO',
    floorOverlay: 'rgba(52, 211, 153, 0.06)',
    accentOverride: '#10b981',
    secondaryAccent: '#a3e635',
    trimStroke: '#34d399',
    vignetteTint: 'rgba(4, 14, 10, 0.58)',
    moteColor: 'rgba(52, 211, 153, 0.42)',
    pattern: 'nanopunk',
  },
  futurism: {
    id: 'futurism',
    label: 'Futurismo',
    shortLabel: 'FUTURO',
    floorOverlay: 'rgba(148, 163, 184, 0.06)',
    accentOverride: '#38bdf8',
    secondaryAccent: '#f8fafc',
    trimStroke: '#7dd3fc',
    vignetteTint: 'rgba(6, 12, 22, 0.5)',
    moteColor: 'rgba(186, 230, 253, 0.42)',
    pattern: 'futurism',
  },
  normal: {
    id: 'normal',
    label: 'Clásico Oscuro',
    shortLabel: 'CLÁSICO',
    floorOverlay: 'rgba(255, 255, 255, 0.02)',
    accentOverride: '#e2e8f0',
    secondaryAccent: '#f59e0b',
    trimStroke: '#64748b',
    vignetteTint: 'rgba(8, 8, 12, 0.55)',
    moteColor: 'rgba(226, 232, 240, 0.25)',
    pattern: 'normal',
  },
};

export interface BiomePalette {
  id: BiomeId;
  name: string;
  fusionLabel: string;
  defaultAesthetic: ResolvedAesthetic;
  secondaryAesthetic: ResolvedAesthetic;
  bossName: string;
  bossSubtitle: string;
  voidFill: string;
  floorBase: string;
  floorSubtle: string;
  floorAccent: string;
  wallFill: string;
  wallTop: string;
  wallBorder: string;
  pillarFill: string;
  pillarHighlight: string;
  accent: string;
}

/**
 * Distinct high-contrast aggressive dungeon palettes, each fused with
 * signature aesthetic movements (Brutalism, Gothic, Steampunk, Y2K/Futurism, Nanopunk, Cyberpunk).
 */
export const BIOME_PALETTES: readonly BiomePalette[] = [
  {
    id: 'tech',
    name: 'Catacumbas de Hormigón',
    fusionLabel: 'Brutalismo · Gótico',
    defaultAesthetic: 'brutalism',
    secondaryAesthetic: 'gothic',
    bossName: 'VERDUGO DEL MONOLITO',
    bossSubtitle: 'Centinela de Hierro y Ceniza',
    voidFill: '#0b0c10',
    floorBase: '#1b1d24',
    floorSubtle: '#232630',
    floorAccent: 'rgba(245, 158, 11, 0.16)',
    wallFill: '#2b2f3c',
    wallTop: '#41475a',
    wallBorder: '#090a0e',
    pillarFill: '#333846',
    pillarHighlight: '#f59e0b',
    accent: '#f59e0b',
  },
  {
    id: 'lava',
    name: 'Fragua de Escoria',
    fusionLabel: 'Steampunk · Volcánico',
    defaultAesthetic: 'steampunk',
    secondaryAesthetic: 'brutalism',
    bossName: 'COLOSO DE LA CALDERA',
    bossSubtitle: 'Señor del Vapor y Magma',
    voidFill: '#110705',
    floorBase: '#231310',
    floorSubtle: '#2d1814',
    floorAccent: 'rgba(249, 115, 22, 0.24)',
    wallFill: '#3a1d17',
    wallTop: '#592d22',
    wallBorder: '#120604',
    pillarFill: '#45221a',
    pillarHighlight: '#f97316',
    accent: '#fb923c',
  },
  {
    id: 'ice',
    name: 'Cripta de Titanio',
    fusionLabel: 'Futurismo · Y2K Cromo',
    defaultAesthetic: 'y2k',
    secondaryAesthetic: 'futurism',
    bossName: 'ARCONTE CERO ABSOLUTO',
    bossSubtitle: 'Príncipe de Cromo y Escarcha',
    voidFill: '#070d16',
    floorBase: '#132030',
    floorSubtle: '#1a2c42',
    floorAccent: 'rgba(56, 189, 248, 0.22)',
    wallFill: '#203752',
    wallTop: '#33577d',
    wallBorder: '#070f1a',
    pillarFill: '#294666',
    pillarHighlight: '#7dd3fc',
    accent: '#38bdf8',
  },
  {
    id: 'toxic',
    name: 'Cloaca Bio-Sintética',
    fusionLabel: 'Nanopunk · Corrosivo',
    defaultAesthetic: 'nanopunk',
    secondaryAesthetic: 'cyberpunk',
    bossName: 'ENJAMBRE MATRIARCA',
    bossSubtitle: 'Plaga de Nanomáquinas Ácidas',
    voidFill: '#060f09',
    floorBase: '#132117',
    floorSubtle: '#1a2d1f',
    floorAccent: 'rgba(52, 211, 153, 0.22)',
    wallFill: '#1e3525',
    wallTop: '#2f523a',
    wallBorder: '#071009',
    pillarFill: '#26422f',
    pillarHighlight: '#34d399',
    accent: '#34d399',
  },
  {
    id: 'void',
    name: 'Catedral Neón del Abismo',
    fusionLabel: 'Cyberpunk · Gótico',
    defaultAesthetic: 'cyberpunk',
    secondaryAesthetic: 'gothic',
    bossName: 'ÁRBITRO DEL ABISMO',
    bossSubtitle: 'Ejecutor de Neón y Sangre',
    voidFill: '#0a0612',
    floorBase: '#191129',
    floorSubtle: '#221738',
    floorAccent: 'rgba(236, 72, 153, 0.22)',
    wallFill: '#2c1e4a',
    wallTop: '#452e73',
    wallBorder: '#0b0617',
    pillarFill: '#362459',
    pillarHighlight: '#ec4899',
    accent: '#f43f5e',
  },
];
