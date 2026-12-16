/**
 * 6 Crucible Relics — Rule-changing endgame trophies unlocked the first time you purify
 * a Corrupted Sector while its paired Mutator is the local rotating Mutator.
 * Zero flat % damage/HP inflation; joins normal draft pools after unlock & enters Codex.
 * Pure static data (zero DOM or simulation imports).
 */
import type { RelicDefinition } from './relicsCore';
import type { CrucibleMutatorId, CrucibleRelicId } from './crucibleMutators';

export const CRUCIBLE_RELICS: readonly RelicDefinition[] = [
  {
    id: 'crucible_prisma_astillado',
    name: 'Prisma Astillado',
    shortDesc: 'El primer rebote en muro de tu proyectil se divide en 2 esquirlas derivadas (máx. 1 división).',
    buffText: '1.er rebote en muro → divide el tiro en 2 esquirlas derivadas.',
    rarity: 'epic',
    tags: ['bounce', 'split'],
    glyph: '❖',
    accentColor: '#38bdf8',
    maxStacks: 1,
    weight: 7,
    params: {},
    visualTrait: 'halo',
  },
  {
    id: 'crucible_valvula_crisol',
    name: 'Válvula de Crisol',
    shortDesc: 'Una vez cada 15 s, al llegar al 100% de calor auto-ventea onda de Fractura (160 px) y baja calor a 40%.',
    buffText: '100% calor → auto-venteo 160 px con Fractura, calor → 40% (15 s).',
    rarity: 'epic',
    tags: ['fire', 'explosive'],
    glyph: '♨',
    accentColor: '#f97316',
    maxStacks: 1,
    weight: 7,
    params: {},
    visualTrait: 'trail',
  },
  {
    id: 'crucible_sello_vanguardia',
    name: 'Sello de Vanguardia',
    shortDesc: 'El primer Élite dañado por sector queda Marcado; eliminarlo reinicia [Q]/[C] y da +1 tirada de draft.',
    buffText: 'Marca al 1.er Élite del sector → al caer reinicia [Q]/[C] + 1 reroll.',
    rarity: 'epic',
    tags: ['crit', 'chain'],
    glyph: '♛',
    accentColor: '#c084fc',
    maxStacks: 1,
    weight: 7,
    params: {},
    visualTrait: 'horns',
  },
  {
    id: 'crucible_caliz_hambriento',
    name: 'Cáliz Hambriento',
    shortDesc: 'Parry Perfecto o interrupción T3 cura 1 HP (máx. 1 vez cada 8 s); con HP lleno otorga +20 MP.',
    buffText: 'Parry/Interrupción T3 → +1 HP (o +20 MP si HP lleno, 8 s CD).',
    rarity: 'epic',
    tags: ['vampiric', 'glass'],
    glyph: '🏆',
    accentColor: '#e11d48',
    maxStacks: 1,
    weight: 7,
    params: {},
    visualTrait: 'halo',
  },
  {
    id: 'crucible_espejo_roto',
    name: 'Espejo Roto',
    shortDesc: 'Parryar un Eco de Muerte dispara 5 proyectiles derivados hacia los enemigos más cercanos.',
    buffText: 'Parry a Eco de Muerte → dispara 5 proyectiles derivados.',
    rarity: 'epic',
    tags: ['dash', 'split'],
    glyph: '◈',
    accentColor: '#e879f9',
    maxStacks: 1,
    weight: 7,
    params: {},
    visualTrait: 'wings',
  },
  {
    id: 'crucible_estandarte_saqueado',
    name: 'Estandarte Saqueado',
    shortDesc: 'Mientras haya un Cazador Rival vivo en el sector, tu Fantasía alineada a facción cuenta +1 nivel.',
    buffText: 'Cazador Rival vivo → +1 nivel a tu Fantasía de facción.',
    rarity: 'epic',
    tags: ['orbit', 'crit'],
    glyph: '⚑',
    accentColor: '#fbbf24',
    maxStacks: 1,
    weight: 7,
    params: {},
    visualTrait: 'horns',
  },
] as const;

export const CRUCIBLE_RELIC_TO_MUTATOR: Readonly<Record<CrucibleRelicId, CrucibleMutatorId>> = {
  crucible_prisma_astillado: 'shattered_horizon',
  crucible_valvula_crisol: 'thermal_pressure',
  crucible_sello_vanguardia: 'elite_vanguard',
  crucible_caliz_hambriento: 'blood_economy',
  crucible_espejo_roto: 'mirror_protocol',
  crucible_estandarte_saqueado: 'faction_warfare',
};
