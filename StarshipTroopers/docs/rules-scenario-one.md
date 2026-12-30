# Scenario One setup and victory

## Deployment

- Humanoids set up first within 18 hexes of any city or spaceport hex, inclusive. Terrans move first, Humanoids second.
- On turn one, Terran Mobile Infantry uses the [initial drop](rules-movement.md#entry-and-drop-deployment) instead of southern-edge entry.
- Retrieve Terran units before the game ends.

## Forces

- Terrans: 1 Command, 7 Marauders and 1 Scout.
- Humanoids: 12 Warriors, 6 Workers, 6 Strongpoints, 4 Decoys, 2 power sources, 3 communications centers and 1 water supply.
- Terran additions: 2 NUC rocket launchers, 3 HE rocket launchers, 6 DAP charges and 3 DAR charges.
- Humanoid additions: 1 Heavy Beam and 2 Heavy Missiles.
- Both sides use [ranged combat](rules-ranged.md). In addition to destruction by occupation, a Terran NUC rocket fired into a critical installation's hex can destroy it.

## Victory

- Score after the final Humanoid segment of turn 12.
- Terrans gain 1 point per eliminated Warrior and lose 1 per eliminated Worker.
- Each installation scores for the Terrans if destroyed or the Humanoids if intact: 5 per power source, 7 per communications center and 15 per water supply.
- Humanoids score each damaged Terran only once, using the wounded/killed value instead of heavy damage if the unit's condition worsens.
- Terrans must **both** destroy all critical installations and score more points than the Humanoids. The Humanoids win if any installation survives or if they tie or exceed the Terran score.

**Digital early-ending rule (changes the board-game rules):** In Scenario One only, the game may end early after a completed ranged or close-combat resolution, after a completed Terran segment has destroyed the final installation, or when loading an already saved state in this situation. It ends only if no surviving Humanoid Warrior, Heavy Beam, Heavy Missile or critical installation remains. Surviving Workers, Strongpoints and Decoys do not attack or improve the Humanoid score. A Warrior or Heavy Weapon remains a threat even if stunned or otherwise temporarily unable to act, and a surviving installation remains a decisive objective. The remaining Terran and Humanoid scores are then calculated with the existing Scenario One categories and the normal tie rule favors the Humanoids. This is a scoring shortcut: attacking remaining Workers may lower Terran score, so play does not assume an automatic Terran victory. The early check does not apply during setup or to incomplete actions or phase handoffs, and is not used in Scenario Three.

| Terran unit | Heavy damage | Wounded or killed |
| --- | ---: | ---: |
| Command | 7 | 12 |
| Marauder | 2 | 5 |
| Scout | 1 | 3 |

## Implementation notes

New games use the squad drop and ranged combat. Older saves with surface warfare disabled retain southern-edge entry and close combat only. The digital game still decides victory on points alone; nuclear installation destruction, charge detonation and retrieval remain unimplemented.

## Source

- [Scenario Addenda, page 19](../rules/IMG_20261219_181031.jpg)
- [Scenario One setup sheet](../rules/IMG_20261219_180811.jpg)
- [Scenario One working notes](../rules/scenario-one-notes.md)
