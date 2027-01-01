/**
 * The rain of Salinar (Act 4): «La lluvia corroe y no para». Where there is a roof, and what the rain costs under the
 * open sky. Pure static data: the rules run in `systems/corrosiveRain.ts`.
 */
export const RAIN_RULES = {
  /** The rain renews the ordinary poison for this long: under a roof it stops almost at once. */
  poisonTailSec: 0.3,
  /** Share of the ordinary poison that gets through the coat. 1 is the acid pool: a heart every 1.45 s. */
  soakRate: 0.55,
  /** What is left of it beside Goran Leal (`act4DepositoSystem.ts` promised half). */
  filterMult: 0.5,
  filterRadiusPx: 150,
  /** The living of the other side: what each bite takes, and the share of their life it never goes below. */
  soldierBiteSec: 1.45 / 0.55,
  soldierBiteShare: 0.05,
  soldierFloorShare: 0.6,
  /** After this long under the sky whoever is not about to attack looks for a roof this near. */
  soldierSeekSec: 1.2,
  soldierSeekPx: 330,
  /** A companion loses one of aguante per bite, and the rain alone never puts anybody on their knees. */
  companionBiteSec: 1.45 / 0.55,
  /** Longest way under the sky between two roofs, at a walk, on any way somebody has to take. */
  longestOpenWaySec: 1.6,
  defeatLabel: 'la lluvia de Salinar',
} as const;

/**
 * Roofs of each room in cells, `x,y,w,h`. `+` puts one up and `-` opens a hole in it. A room that is not here is
 * indoors or belongs to another act: it has no weather of its own. The same roofs stand over every plan of the room
 * (`regionLayouts.ts`), because the war moves the walls and not the sheds.
 */
export const RAIN_ROOFS: Readonly<Record<string, string>> = {
  // A trench: dugouts at both ends, a stretch with planks over it and two lean-tos.
  cenizas_l1_trinchera_caidos: '+1,7,3,4 +22,7,3,4 +11,7,4,4 +12,1,4,3 +11,14,5,3 +4,13,3,2 +19,1,4,2',
  // The refinery: a hall with the roof fallen in over the vats.
  cenizas_l2_refineria_plagada: '+1,1,24,16 -5,5,3,5 -11,5,5,4 -18,10,5,4 -10,13,5,3',
  cenizas_l3_bastion_ceniza: '+1,8,3,4 +22,8,3,4 +10,7,6,3 +6,2,3,3 +18,3,4,2 +11,14,5,3',
  cenizas_l4_crater_eclipse: '+1,7,3,4 +10,1,6,3 +10,8,5,3 +16,10,4,3 +17,13,4,3 +4,13,4,2',
  // The court: the nave still has its roof, with the glass of the dome on the floor.
  cenizas_l5_tribunal: '+1,1,24,16 -10,7,6,4 -4,2,4,3 -18,2,4,3 -4,11,3,3',
  cenizas_l6_deposito: '+1,9,4,4 +8,3,4,3 +12,9,4,3 +22,8,4,4 +12,16,6,3 +18,2,4,3 +6,14,4,2',
  ruta4_linea: '+1,7,3,4 +10,6,5,3 +18,1,4,3 +17,11,5,3',
};
