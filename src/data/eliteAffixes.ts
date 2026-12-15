/**
 * 6 Rule-Altering Elite Affixes — ZERO flat "+X% HP" sponge inflation (`hpMultiplier = 1.0`).
 * Every affix changes combat geometry, timing, or priority decisions visibly and cleanly:
 * - prismatic_link (Vínculo Prismático): projectiles bounce once off walls with pre-telegraphed T1 reflection line.
 * - gravity_anchor (Ancla Gravitatoria): every 5.0s applies gentle 220px pull for 1.2s, culminating in T2 radial slash.
 * - rotating_aegis (Égida Rotatoria): two orbiting shield plates rotate at constant angular velocity blocking shots; beaten by gaps, pierce, or melee.
 * - thermal_seal (Sello Térmico): leaves short fire trail while moving; close-range hits trigger minor radial T1 thermal vent.
 * - death_echo (Eco de Muerte): on death spawns translucent ghost repeating its last T2 attack once after 0.9s (parryable).
 * - coordinated_vanguard (Vanguardia Coordinada): visible 180px command aura granting +25% attack cadence to nearby allies while alive.
 * Pure static data (zero DOM, zero simulation imports).
 */
import type { RuleEliteAffixId } from '../core/enemyVerbTypes';

export interface RuleEliteAffixDef {
  readonly id: RuleEliteAffixId;
  readonly name: string;
  readonly shortTag: string;
  readonly glyph: string;
  readonly accentColor: string;
  /** Strictly 1.0 — zero flat HP sponge padding. */
  readonly hpMultiplier: 1;
  readonly description: string;
  readonly counterplayHint: string;
}

export const RULE_ELITE_AFFIX_CATALOG: readonly RuleEliteAffixDef[] = [
  {
    id: 'prismatic_link',
    name: 'Vínculo Prismático',
    shortTag: 'PRIS',
    glyph: '◇',
    accentColor: '#38bdf8',
    hpMultiplier: 1,
    description: 'Sus proyectiles rebotan una vez en muros con línea de reflexión T1 pre-telegrafiada.',
    counterplayHint: 'Lee el ángulo del rebote T1 y desvía el disparo con Parry o cobertura diagonal.',
  },
  {
    id: 'gravity_anchor',
    name: 'Ancla Gravitatoria',
    shortTag: 'GRAV',
    glyph: '◎',
    accentColor: '#a855f7',
    hpMultiplier: 1,
    description: 'Cada 5.0s atrae suavemente en 220px durante 1.2s, culminando en un tajo radial T2.',
    counterplayHint: 'Guarda el Dash o ejecuta Parry Perfecto justo cuando cierre el tajo radial T2.',
  },
  {
    id: 'rotating_aegis',
    name: 'Égida Rotatoria',
    shortTag: 'ÉGID',
    glyph: '⛨',
    accentColor: '#fbbf24',
    hpMultiplier: 1,
    description: 'Dos placas orbitan a velocidad constante bloqueando disparos al contacto.',
    counterplayHint: 'Dispara en los huecos entre placas, usa proyectiles perforantes o ataca cuerpo a cuerpo.',
  },
  {
    id: 'thermal_seal',
    name: 'Sello Térmico',
    shortTag: 'TERM',
    glyph: '♨',
    accentColor: '#f97316',
    hpMultiplier: 1,
    description: 'Deja un breve rastro ígneo al moverse; los impactos cercanos disparan un venteo radial T1.',
    counterplayHint: 'No persigas sobre su estela y sal con Dash cuando encienda el anillo térmico T1.',
  },
  {
    id: 'death_echo',
    name: 'Eco de Muerte',
    shortTag: 'ECO',
    glyph: '◈',
    accentColor: '#e879f9',
    hpMultiplier: 1,
    description: 'Al morir genera un espectro translúcido que repite su último ataque T2 tras 0.9s (parryable).',
    counterplayHint: 'No te quedes sobre el cadáver: esquiva o haz Parry al golpe T2 del espectro.',
  },
  {
    id: 'coordinated_vanguard',
    name: 'Vanguardia Coordinada',
    shortTag: 'VANG',
    glyph: '⚑',
    accentColor: '#f43f5e',
    hpMultiplier: 1,
    description: 'Aura de mando visible de 180px que otorga +25% de cadencia de ataque a aliados cercanos.',
    counterplayHint: 'Prioriza abatirlo primero o rompe su formación para apagar el aura de mando.',
  },
] as const;

export const RULE_ELITE_AFFIX_MAP: Readonly<Record<RuleEliteAffixId, RuleEliteAffixDef>> = {
  prismatic_link: RULE_ELITE_AFFIX_CATALOG[0],
  gravity_anchor: RULE_ELITE_AFFIX_CATALOG[1],
  rotating_aegis: RULE_ELITE_AFFIX_CATALOG[2],
  thermal_seal: RULE_ELITE_AFFIX_CATALOG[3],
  death_echo: RULE_ELITE_AFFIX_CATALOG[4],
  coordinated_vanguard: RULE_ELITE_AFFIX_CATALOG[5],
};

export const RULE_ELITE_AFFIX_PARAMS = {
  prismaticLink: {
    wallBounces: 1,
    previewMaxLenPx: 620,
    reflectionSegLenPx: 340,
  },
  gravityAnchor: {
    intervalSec: 5.0,
    pullRadiusPx: 220,
    pullDurationSec: 1.2,
    pullStrengthPxPerSec: 155,
    slashWindupSec: 0.7, // T2 [0.65..0.90]
    slashRadiusPx: 118,
  },
  rotatingAegis: {
    plateCount: 2,
    angularSpeedRadPerSec: 1.9,
    orbitExtraRadiusPx: 14,
    plateArcHalfRad: 0.44, // ~50° per plate -> generous readable gaps
  },
  thermalSeal: {
    trailDropIntervalSec: 0.34,
    trailDurationSec: 1.6,
    trailRadiusPx: 28,
    closeRangeTriggerPx: 138,
    ventWindupSec: 0.44, // T1 [0.38..0.50]
    ventRadiusPx: 98,
    ventCooldownSec: 2.4,
  },
  deathEcho: {
    delaySec: 0.9,
    defaultRadiusPx: 112,
  },
  coordinatedVanguard: {
    auraRadiusPx: 180,
    /** +25% attack cadence -> 1 / 1.25 = 0.80 cooldown multiplier. */
    cadenceMultiplier: 0.8,
    buffRefreshSec: 0.3,
  },
} as const;

export function isRuleEliteAffixId(id: string | undefined): id is RuleEliteAffixId {
  return Boolean(id && id in RULE_ELITE_AFFIX_MAP);
}
