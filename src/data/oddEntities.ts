/**
 * Five odd per-act enemy archetypes (Entrega 2, one per act):
 * - `camillero` (Act I): two bearers with a stretcher who lift fallen enemies back up; never attacks.
 * - `vertido` (Act II): half-cooled slag worker that burns the floor while hot and hardens under steady fire into a statue.
 * - `zurdo` (Act III): left-handed mirror copy of the player soldier that mirrors movement and fires when you fire.
 * - `quieto` (Act IV): ash-plastered scarecrow that freezes completely while aimed at and rushes when unwatched.
 * - `comensal` (Act V): dinner guest who stays calm until touched; hurting one wakes every Comensal in the room.
 * Pure static data (zero DOM, zero simulation imports).
 */
import type { NewEnemyArchetypeId } from '../core/enemyVerbTypes';
import type { NewEnemyArchetypeDef } from './enemyArchetypesNew';
import { FIGURE_HEX } from './visualPalette';

export type OddEnemyArchetypeId = Extract<
  NewEnemyArchetypeId,
  'camillero' | 'vertido' | 'zurdo' | 'quieto' | 'comensal'
>;

export const ODD_ENEMY_ARCHETYPES: readonly (NewEnemyArchetypeDef & { readonly id: OddEnemyArchetypeId })[] = [
  {
    id: 'camillero',
    name: 'Camillero',
    tacticalRoleLabel: 'Acto I · Levanta caídos',
    radius: 22,
    baseHp: 150,
    baseSpeed: 118,
    scoreValue: 220,
    color: FIGURE_HEX.oddMedicCoat,
    accentColor: FIGURE_HEX.noiseCoatOlive,
    primaryTelegraphTier: 'T1',
    threatCost: 2.4,
    roomCap: 1,
    codexSummary: 'Recoge a los caídos de la sala y los devuelve de pie. No ataca a nadie.',
    codexThreat: 'Sin ataque directo; levanta de nuevo a los enemigos caídos.',
    codexCounterplay: 'Abátelo antes de que llegue hasta los caídos para evitar que vuelvan al combate.',
    associatedMaterials: 'Escoria de Acero y Vendaje de Campaña',
  },
  {
    id: 'vertido',
    name: 'Vertido',
    tacticalRoleLabel: 'Acto II · Escoria enfriada',
    radius: 21,
    baseHp: 190,
    baseSpeed: 92,
    scoreValue: 240,
    color: FIGURE_HEX.oddSlagHot,
    accentColor: FIGURE_HEX.oddSlagCrust,
    primaryTelegraphTier: 'T2',
    threatCost: 2.2,
    roomCap: 2,
    codexSummary: 'Metal a medio enfriar. Caliente, quema el suelo; si le disparas seguido se endurece hasta quedarse en estatua.',
    codexThreat: 'Deja suelo ardiente mientras está blando (T2).',
    codexCounterplay: 'Dispárale seguido para endurecerlo y dejarlo quieto como estatua; entonces se rompe de un solo golpe.',
    associatedMaterials: 'Escoria Térmica y Ceniza Alquímica',
  },
  {
    id: 'zurdo',
    name: 'Zurdo',
    tacticalRoleLabel: 'Acto III · Copia en espejo',
    radius: 18,
    baseHp: 120,
    baseSpeed: 165,
    scoreValue: 230,
    color: FIGURE_HEX.heroSuit,
    accentColor: FIGURE_HEX.heroPlateLight,
    primaryTelegraphTier: 'T1',
    threatCost: 2.2,
    roomCap: 1,
    codexSummary: 'Una copia tuya con el fusil en la mano izquierda. Repite tus pasos en espejo y dispara cuando disparas.',
    codexThreat: 'Disparo en espejo T1 cada vez que abres fuego.',
    codexCounterplay: 'Controla tu ritmo de disparo y usa su movimiento en espejo para dejarlo sin ángulo.',
    associatedMaterials: 'Fragmento de Fase y Escoria de Acero',
  },
  {
    id: 'quieto',
    name: 'Quieto',
    tacticalRoleLabel: 'Acto IV · Inmóvil bajo mira',
    radius: 18,
    baseHp: 140,
    baseSpeed: 230,
    scoreValue: 235,
    color: FIGURE_HEX.oddPlasterAsh,
    accentColor: FIGURE_HEX.noiseCoat,
    primaryTelegraphTier: 'T1',
    threatCost: 2.2,
    roomCap: 2,
    codexSummary: 'Un espantapájaros cubierto de ceniza. No se mueve mientras lo apuntas y avanza rápido cuando dejas de mirarlo.',
    codexThreat: 'Acometida rápida T1 en cuanto apartas la mira.',
    codexCounterplay: 'Mantenlo en tu línea de mira para inmovilizarlo o abátelo antes de darle la espalda.',
    associatedMaterials: 'Ceniza Alquímica y Filo Sombrío',
  },
  {
    id: 'comensal',
    name: 'Comensal',
    tacticalRoleLabel: 'Acto V · Respuesta en grupo',
    radius: 18,
    baseHp: 125,
    baseSpeed: 96,
    scoreValue: 160,
    color: FIGURE_HEX.oddFormalWool,
    accentColor: FIGURE_HEX.bandage,
    primaryTelegraphTier: 'T1',
    threatCost: 1.4,
    roomCap: 4,
    codexSummary: 'Viene a cenar. No hace nada si no lo tocas; si hieres a uno, se levantan todos.',
    codexThreat: 'Carga en grupo T1 con su silla si provocas a cualquiera en la sala.',
    codexCounterplay: 'No los toques si puedes evitarlo; si hieres a uno, prepárate para contener a todos a la vez.',
    associatedMaterials: 'Escoria de Acero y Cristal Resonante',
  },
] as const;

export function isOddEnemyArchetype(archetype: string): archetype is OddEnemyArchetypeId {
  return (
    archetype === 'camillero' ||
    archetype === 'vertido' ||
    archetype === 'zurdo' ||
    archetype === 'quieto' ||
    archetype === 'comensal'
  );
}
