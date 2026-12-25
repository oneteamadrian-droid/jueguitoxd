/**
 * Resonantes: two signature horror archetypes with learnable tells.
 * - `resonante_repetidor` (Repetidor): plants itself at mid range and channels a T3 sonic blast that 28 damage breaks.
 * - `resonante_portavoz` (Portavoz): lures the squad with an ally's voice until approached or hurt, then lunges (T1).
 * Pure static data (zero DOM, zero simulation imports).
 */
import type { NewEnemyArchetypeId } from '../core/enemyVerbTypes';
import type { NewEnemyArchetypeDef } from './enemyArchetypesNew';
import { ELEMENTAL_LIGHT_HEX } from './visualPalette';

export type ResonanteArchetypeId = Extract<NewEnemyArchetypeId, 'resonante_repetidor' | 'resonante_portavoz'>;

export const RESONANTE_ENEMY_ARCHETYPES: readonly (NewEnemyArchetypeDef & { readonly id: ResonanteArchetypeId })[] = [
  {
    id: 'resonante_repetidor',
    name: 'Repetidor',
    tacticalRoleLabel: 'Resonante · Canal T3',
    radius: 17,
    baseHp: 95,
    baseSpeed: 78,
    scoreValue: 140,
    color: '#7a6a94',
    accentColor: ELEMENTAL_LIGHT_HEX.void,
    primaryTelegraphTier: 'T3',
    threatCost: 2.2,
    roomCap: 2,
    codexSummary: 'Se acerca a media distancia, repite una frase y canaliza 1.6s un estallido sónico a su alrededor.',
    codexThreat: 'Canal T3 de 1.6s → estallido sónico de 125px (1 HP)',
    codexCounterplay: 'Hazle 28 de daño durante el canal para interrumpirlo y dejarlo expuesto 1.8s, o sal del anillo.',
    associatedMaterials: 'Cristal Resonante y Escoria de Acero',
  },
  {
    id: 'resonante_portavoz',
    name: 'Portavoz',
    tacticalRoleLabel: 'Resonante · Señuelo T1',
    radius: 18,
    baseHp: 115,
    baseSpeed: 108,
    scoreValue: 170,
    color: '#5b6fa8',
    accentColor: ELEMENTAL_LIGHT_HEX.frost,
    primaryTelegraphTier: 'T1',
    threatCost: 2.4,
    roomCap: 1,
    codexSummary: 'Imita la voz de un aliado para atraerte. Su brillo parpadea de cian a violeta mientras finge.',
    codexThreat: 'Al acercarte a 135px o herirlo se revela y embiste 190px (T1 de 0.50s, 1 HP)',
    codexCounterplay: 'Reconoce el parpadeo violeta, hiérelo desde lejos y esquiva de lado. Vuelve a fingir si te alejas.',
    associatedMaterials: 'Fragmento de Fase y Cristal Resonante',
  },
] as const;

export const RESONANTE_PARAMS = {
  repetidor: {
    preferredMinPx: 150,
    preferredMaxPx: 210,
    /** T3 maximum: `armUnifiedEnemyTelegraph` would clamp anything longer. */
    channelSec: 1.6,
    interruptDamage: 28,
    exposedSec: 1.8,
    blastRadiusPx: 125,
    blastDamage: 1,
    cooldownSec: 5.0,
  },
  portavoz: {
    revealRangePx: 135,
    /** Distance at which it stops creeping forward, so the player is the one who closes the gap. */
    lureHoldPx: 190,
    lureSpeedMult: 0.45,
    lurePhraseIntervalSec: 5.0,
    lungeWindupSec: 0.5,
    lungeDistancePx: 190,
    lungeDurationSec: 0.24,
    relureCooldownSec: 8.5,
    relureMinDistPx: 220,
  },
} as const;

/** First Act 1 stage where each Resonante may appear; from Act 2 on they are eligible in every stage. */
export const RESONANTE_ACT1_MIN_STAGE: Readonly<Record<ResonanteArchetypeId, number>> = {
  resonante_repetidor: 2,
  resonante_portavoz: 3,
};

/** Phrases travel to guests as an index into these lists (`CombatPresentationFx.value`). */
export const RESONANTE_PHRASES: Readonly<Record<ResonanteArchetypeId, readonly string[]>> = {
  resonante_repetidor: ['...no te muevas...', '...sigue ahí...', '...cierra la...'],
  resonante_portavoz: ['¿Ilsa? ...ayuda...', '¡Aquí! ¡Cúbreme!', '...soy yo, no dispares...'],
};

export const PORTAVOZ_REVEAL_TEXT = '¡ES UN ECO!';

export function isResonanteArchetype(archetype: string): archetype is ResonanteArchetypeId {
  return archetype in RESONANTE_ACT1_MIN_STAGE;
}
