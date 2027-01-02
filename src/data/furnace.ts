/**
 * What the furnace of Act 2 goes on costing after it was decided (`docs/design/ENTREGA_DESCENSO.md`, «El horno»).
 * Every number and every line. Which way it went is a fact of the campaign (`act2.forge.*`).
 */
import type { Act2FireChoiceId } from './act2Scenes';

export type FurnaceFate = Act2FireChoiceId;

export interface FurnaceRule {
  /** Damage of every shot, from the moment it is decided. */
  readonly weaponMult: number;
  /** Price of improving a piece at the forge of Amarra. */
  readonly forgeCostMult: number;
  /** Said at the forge beside the price. */
  readonly forgeNote: string | null;
}

export const FURNACE_RULES: Readonly<Record<FurnaceFate, FurnaceRule>> = {
  burning: { weaponMult: 1.1, forgeCostMult: 1, forgeNote: null },
  doused: { weaponMult: 1, forgeCostMult: 1.5, forgeNote: 'FORJA EN FRÍO: +50% COSTE' },
  // The fourteen per cent of the second report.
  rekindled: { weaponMult: 1, forgeCostMult: 1.14, forgeNote: 'CALOR DE SALMUERA: +14% COSTE' },
};

export const FURNACE_AFTER = {
  /** The weapon says nothing before this act, and nobody misses the furnace before it either. */
  fromAct: 3,
  /** Burning: how often a kill brings a name out of the metal, and how long it keeps quiet afterwards. */
  nameChance: 0.16,
  nameEverySec: 20,
  /** Whoever was repeating their last gesture this close stops and comes. */
  nameHeardPx: 640,
  /** Doused: share of the rooms that were quiet where the dead get up too. */
  unburntShare: 0.55,
} as const;

/** Mark of the outing: guests and the renderer read it where they cannot read the campaign of the host. */
export const UNBURNT_MARK = 'horno:apagado';

/** In the metal since they were burnt. None of them is anywhere else in the story. */
export const FURNACE_NAMES: readonly string[] = [
  'Celso Arce', 'Rosalía Penna', 'Bernabé Toro', 'Nieves Calder', 'Gonzalo Riba', 'Ofelia Sanz', 'Mateo Zuloaga',
  'Clara Ibarrola', 'Damián Coll', 'Edelmira Foz', 'Anselma Prieto', 'Isidro Galán',
];

/** What can be made out in the fire of Amarra by whoever stands still beside it. */
export const FORGE_WORDS: readonly string[] = [
  '…me llamo…', '…todavía no…', '…quién es el último…', '…Rosalía…', '…tengo frío…', '…ya me toca…', '…Bernabé…', '…avisad en casa…',
];

export const FORGE_WHISPER = { nearPx: 120, stillSec: 2.4, everySec: 3.4, wordSec: 2.6 } as const;
