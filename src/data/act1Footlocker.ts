/**
 * Canon-clean Spanish copy for the Act 1 (Bastión Quebrado) locked supply footlocker
 * ("Arcón de campaña") that replaces the arcade Gashapon station in Act 1 sanctuaries.
 * Pure static data: zero DOM, zero simulation runtime imports.
 */
export const ACT1_FOOTLOCKER_STATIC_TEXTS = {
  stationLabel: 'Arcón de campaña',
  canvasTag: 'ARCÓN DE CAMPAÑA',
  canvasEmpty: 'ARCÓN VACÍO',
  promptEmpty: 'El arcón de campaña está vacío',
  emptyNotice: 'Arcón de campaña vacío',
  relicDraftLabel: 'Requisa abierta · Elige una reliquia de campaña',
  relicDraftApplied: 'Arcón de campaña: requisa de reliquia',
  relicDraftFloating: 'REQUISA DE CAMPAÑA',
} as const;

export const ACT1_FOOTLOCKER_TEXTS = {
  ...ACT1_FOOTLOCKER_STATIC_TEXTS,
  promptOpen: (cost: number): string => `Abrir arcón de campaña: ${cost} de oro`,
  notEnoughGold: (cost: number): string => `Requiere ${cost} de oro para forzar el cierre`,
  notEnoughGoldShort: (cost: number): string => `FALTAN ${cost} AU`,
  weaponRequisitionLabel: (weaponLabel: string): string => `Requisa de armamento · ${weaponLabel}`,
} as const;
