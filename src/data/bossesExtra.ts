/**
 * 8 Additional High-Difficulty Multi-Phase Bosses (bringing total boss roster to 13):
 * - 5 Original Designs:
 *   1. `obsidian_pendulum` (Péndulo de Obsidiana — sweeping guillotine beams & metronome rings)
 *   2. `glass_sovereign` (Soberano de Vidrio — mirror refraction web & splitting prism lances)
 *   3. `cinder_seraph` (Serafín de Ceniza — aerial dive fire corridors & shrinking pyre halos)
 *   4. `breach_foreman` (Capataz de Brecha — Act 1 Bastión gate-siege guardian: battering charges, piston slams & slag volleys)
 *   8. `marga_soler` (Marga Soler, La Pretoriana — pike thrusts and blows on the floor, no projectiles)
 * - 3 Reference-Inspired Designs:
 *   5. `ashen_tyrant` (Tirano de Ceniza — inspired by Hades: spear lunges, cast skulls & radial hellfire lasers)
 *   6. `mithrix_colossus` (El Campanero Hueco — hammer leap slams & rotating toll walls; the id stays because saved codices hold it)
 *   7. `blight_matriarch` (Matriarca del Llanto — inspired by Binding of Isaac & Grim Dawn: continuum bullet curtains & brimstone crosses)
 */
import type { BossArchetypeConfig } from './bosses';

export type ExtraBossArchetypeId =
  | 'obsidian_pendulum'
  | 'glass_sovereign'
  | 'cinder_seraph'
  | 'ashen_tyrant'
  | 'mithrix_colossus'
  | 'blight_matriarch'
  | 'breach_foreman'
  | 'marga_soler';

export type ExtraBossAttackKind =
  | 'pendulum_sweep_arc'
  | 'pendulum_metronome_rings'
  | 'pendulum_guillotine_cross'
  | 'pendulum_phase_dash'
  | 'pendulum_clockwork_cage'
  | 'pendulum_final_chime'
  | 'glass_prism_lance'
  | 'glass_mirror_blink'
  | 'glass_refraction_web'
  | 'glass_shard_tempest'
  | 'glass_kaleidoscope'
  | 'glass_shatter_crown'
  | 'seraph_wing_barrage'
  | 'seraph_cinder_dive'
  | 'seraph_pyre_pillars'
  | 'seraph_solar_halo'
  | 'seraph_eclipse_burn'
  | 'seraph_ash_descent'
  | 'tyrant_spear_thrust'
  | 'tyrant_cast_skulls'
  | 'tyrant_crimson_spin'
  | 'tyrant_hellfire_beams'
  | 'tyrant_shadow_ambush'
  | 'tyrant_underworld_fury'
  | 'colossus_hammer_slam'
  | 'colossus_lunar_needles'
  | 'colossus_pizza_walls'
  | 'colossus_orbital_adds'
  | 'colossus_lunar_vortex'
  | 'colossus_hammer_chain'
  | 'matriarch_continuum_wave'
  | 'matriarch_brood_burst'
  | 'matriarch_brimstone_cross'
  | 'matriarch_spiral_tears'
  | 'matriarch_aether_deluge'
  | 'matriarch_abyssal_choir'
  | 'breach_ram_charge'
  | 'breach_slag_volley'
  | 'breach_piston_slam'
  | 'breach_shrapnel_barrage'
  | 'breach_gate_sweep'
  | 'breach_seismic_breach'
  | 'marga_pike_thrust'
  | 'marga_pike_butt'
  | 'marga_door_sweep'
  | 'marga_triple_thrust'
  | 'marga_hold_the_door'
  | 'marga_last_order';

export const EXTRA_BOSS_CATALOG: readonly BossArchetypeConfig[] = [
  {
    id: 'obsidian_pendulum',
    name: 'PÉNDULO DE OBSIDIANA',
    title: 'Máquina que mide el último aliento',
    biomeIndex: 0,
    biomeId: 'tech',
    accentColor: '#e11d48',
    sigilColor: '#fde047',
    baseHpMult: 1.06,
    baseSpeed: 154,
    shieldMult: 0.36,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Intervalo: 4 min 11 s. Incompleto.',
      phase2: 'Intervalo: 2 min 5 s. Incompleto.',
      phase3: 'Intervalo: 0 s. Repita la medida.',
    },
    phasePatterns: {
      1: ['pendulum_sweep_arc', 'pendulum_metronome_rings'],
      2: ['pendulum_guillotine_cross', 'pendulum_phase_dash'],
      3: ['pendulum_clockwork_cage', 'pendulum_final_chime'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.18, 3: 1.34 },
    phaseCooldownMult: { 1: 0.96, 2: 0.82, 3: 0.7 },
  },
  {
    id: 'glass_sovereign',
    name: 'SOBERANO DE VIDRIO',
    title: 'Monarca de los Espejos Rotos',
    biomeIndex: 2,
    biomeId: 'ice',
    accentColor: '#38bdf8',
    sigilColor: '#f8fafc',
    baseHpMult: 1.0,
    baseSpeed: 162,
    shieldMult: 0.42,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Yo no habría dudado.',
      phase2: 'Los salvé a todos. Mira.',
      phase3: 'Nunca me tembló la mano.',
    },
    phasePatterns: {
      1: ['glass_prism_lance', 'glass_mirror_blink'],
      2: ['glass_refraction_web', 'glass_shard_tempest'],
      3: ['glass_kaleidoscope', 'glass_shatter_crown'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.16, 3: 1.32 },
    phaseCooldownMult: { 1: 0.96, 2: 0.82, 3: 0.7 },
  },
  {
    id: 'cinder_seraph',
    name: 'SERAFÍN DE CENIZA',
    title: 'La luz del depósito de Salinar',
    biomeIndex: 1,
    biomeId: 'lava',
    accentColor: '#f97316',
    sigilColor: '#fbbf24',
    baseHpMult: 1.05,
    baseSpeed: 166,
    shieldMult: 0.3,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: '¿Quién vive? No lo oigo por la lluvia.',
      phase2: 'Escuadra en su puesto. Falta usted.',
      phase3: '¿Por qué tardó tanto?',
    },
    phasePatterns: {
      1: ['seraph_wing_barrage', 'seraph_cinder_dive'],
      2: ['seraph_pyre_pillars', 'seraph_solar_halo'],
      3: ['seraph_eclipse_burn', 'seraph_ash_descent'],
    },
    phaseSpeedMult: { 1: 1.02, 2: 1.18, 3: 1.36 },
    phaseCooldownMult: { 1: 0.95, 2: 0.82, 3: 0.7 },
  },
  {
    id: 'ashen_tyrant',
    name: 'TIRANO DE CENIZA',
    title: 'Capitán del Turno de Noche',
    biomeIndex: 1,
    biomeId: 'lava',
    accentColor: '#dc2626',
    sigilColor: '#f59e0b',
    baseHpMult: 1.14,
    baseSpeed: 162,
    shieldMult: 0.34,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'De aquí no sale nadie hasta el cambio de turno.',
      phase2: '¿Quién ha pedido permiso?',
      phase3: 'El turno sale completo. Completo, he dicho.',
    },
    phasePatterns: {
      1: ['tyrant_spear_thrust', 'tyrant_cast_skulls'],
      2: ['tyrant_crimson_spin', 'tyrant_hellfire_beams'],
      3: ['tyrant_shadow_ambush', 'tyrant_underworld_fury'],
    },
    phaseSpeedMult: { 1: 1.02, 2: 1.18, 3: 1.36 },
    phaseCooldownMult: { 1: 0.94, 2: 0.8, 3: 0.68 },
  },
  {
    id: 'mithrix_colossus',
    name: 'EL CAMPANERO HUECO',
    title: 'Martillo de la Última Ronda',
    biomeIndex: 4,
    biomeId: 'void',
    accentColor: '#93c5fd',
    sigilColor: '#c084fc',
    baseHpMult: 1.16,
    baseSpeed: 170,
    shieldMult: 0.4,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Última campanada. Que nadie falte en la puerta.',
      phase2: 'Vienen. Si dejo de tocar, no saben adónde.',
      phase3: '¿Ya están? ¿Puedo parar?',
    },
    phasePatterns: {
      1: ['colossus_hammer_slam', 'colossus_lunar_needles'],
      2: ['colossus_pizza_walls', 'colossus_orbital_adds'],
      3: ['colossus_lunar_vortex', 'colossus_hammer_chain'],
    },
    phaseSpeedMult: { 1: 1.04, 2: 1.2, 3: 1.38 },
    phaseCooldownMult: { 1: 0.94, 2: 0.82, 3: 0.68 },
  },
  {
    id: 'blight_matriarch',
    name: 'MATRIARCA DEL LLANTO',
    title: 'Coro de la Refinería',
    biomeIndex: 3,
    biomeId: 'toxic',
    accentColor: '#a3e635',
    sigilColor: '#e879f9',
    baseHpMult: 1.12,
    baseSpeed: 144,
    shieldMult: 0.32,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Más alto. No nos oyen.',
      phase2: 'Segunda estrofa. Todas.',
      phase3: '¿Alguien está escribiendo los nombres?',
    },
    phasePatterns: {
      1: ['matriarch_continuum_wave', 'matriarch_brood_burst'],
      2: ['matriarch_brimstone_cross', 'matriarch_spiral_tears'],
      3: ['matriarch_aether_deluge', 'matriarch_abyssal_choir'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.14, 3: 1.3 },
    phaseCooldownMult: { 1: 0.95, 2: 0.82, 3: 0.7 },
  },
  {
    id: 'breach_foreman',
    name: 'CAPATAZ DE BRECHA',
    title: 'Custodio de Compuerta Blindado',
    biomeIndex: 0,
    biomeId: 'tech',
    accentColor: '#f59e0b',
    sigilColor: '#38bdf8',
    baseHpMult: 1.04,
    baseSpeed: 146,
    shieldMult: 0.38,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Compuerta sellada. Sin orden de relevo no pasa nadie.',
      phase2: 'Los pistones siguen aguantando. Vuelva a su línea.',
      phase3: 'Siete años en la brecha. Cierre el paso.',
    },
    phasePatterns: {
      1: ['breach_ram_charge', 'breach_slag_volley'],
      2: ['breach_piston_slam', 'breach_shrapnel_barrage'],
      3: ['breach_gate_sweep', 'breach_seismic_breach'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.15, 3: 1.3 },
    phaseCooldownMult: { 1: 0.98, 2: 0.84, 3: 0.72 },
  },
  {
    id: 'marga_soler',
    name: 'MARGA SOLER',
    title: 'La Pretoriana. Guarda la puerta porque no quiere entrar',
    biomeIndex: 4,
    biomeId: 'void',
    accentColor: '#c9bfae',
    sigilColor: '#e8dcc2',
    baseHpMult: 1.0,
    baseSpeed: 150,
    shieldMult: 0.5,
    phaseThresholds: [0.66, 0.33],
    phaseTaunts: {
      intro: 'Él me ha dado la orden con mi propia voz.',
      phase2: 'Mi sargento, esto ya lo dije ayer.',
      phase3: 'Déjame la puerta. Solo la puerta.',
    },
    phasePatterns: {
      1: ['marga_pike_thrust', 'marga_pike_butt'],
      2: ['marga_door_sweep', 'marga_triple_thrust'],
      3: ['marga_hold_the_door', 'marga_last_order'],
    },
    phaseSpeedMult: { 1: 1.0, 2: 1.12, 3: 1.2 },
    phaseCooldownMult: { 1: 0.96, 2: 0.84, 3: 0.74 },
  },
];
