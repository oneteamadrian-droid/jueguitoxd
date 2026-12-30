# Places: what each room is made of

The cast has its own rules in [VISUAL_BIBLE.md](VISUAL_BIBLE.md). This file is for rooms, objects and light. No place is a recolour of another. What each place should become, and when wood or cobble is allowed, is in [DIRECCION](../design/DIRECCION.md).

| Place | Ground and walls | Lamp | Trap | Learns from |
|---|---|---|---|---|
| Amarra | Decks of ships that lay down when the sea left; portholes, no straight window | Mast lanterns, the lighthouse beam | none | Resident Evil 2 safe rooms |
| Act 1, the wall | Cobble, concrete, planks, mud, sandbags, rails | Sodium posts, few and apart | Bayonets under a grating | Gears of War, CONSCRIPT |
| Act 2, foundry | Firebrick, slag with embers, crucibles | Ladles of molten metal | Crust that gives way | Diablo IV |
| Act 2, aqueduct | Wet ashlar, still water, walkways, reeds | Bowls of oil on stone | as above | Dark Souls |
| Act 3, glass citadel | Panes, cracked frost, needles over a void | The needles | Black ice | Limbo |
| Act 4, the Salinar | Mud, ash, black corn, the road of dropped things | A lamp on a cart pole | Refinery acid | Darkwood, Spec Ops |
| Act 5, the Namar house | Parquet, carpet, marble, armchairs | Shaded floor lamps | A seam in the carpet | Amnesia |

What is taken from a reference is why it works, never its designs.

## Where it lives

- `src/data/regionThemes.ts`: looks of the connected rooms, and `LAMP_LIGHT_HEX`. `src/data/arenaLooks.ts`: looks of the rooms of a run.
- `src/renderer/regionArt/`: ground, walls and the bake. `src/renderer/figures/props/`: objects, each a `Figure`.
- `CoverSet` is the key of a place: cover, lamps, supports, charges and barricades all follow it.

## What no change may remove

1. The munitions yard: crane, wagon, ground by zones.
2. Fights that use the whole room. No cordons and no trigger areas, except for bosses.
3. Detail at full strength. If a threat is hard to read, fix the threat, not the room.
4. Crimson with a cream edge only for what can hurt the player.
5. No light without a lamp, a fire or a rift that gives it, and in its colour.
6. Objects drawn as objects: no circles or boxes with an icon.
7. Everything looks complete with reduced motion.
8. Less than 16.6 ms per frame with a full fight.
