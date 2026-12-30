# Dimension Demons

This is a conversion of [MicroGame 17 by Metagaming](https://boardgamegeek.com/boardgame/5204/dimension-demons).

## How To

Open [`index.html`](index.html) directly in a browser. The game is a single file with no installation, server, or internet connection required. Play either faction against the computer, or share the screen for a two-player hotseat match.

Choose a scenario, optional rules, and either quick start or custom force selection and deployment. Click a unit to see legal moves or targets; click a highlighted hex to move, aim a projection, or select a target. In a fire phase, click additional friendly units to combine their strength. For keyboard play, Tab to a map and use the arrow keys and Enter.

Select **Winning conditions** in the header to see the current scenario's objective without taking up space in the action panel.

Open **How to play** for the counter legend and unit stats. Select a hex to see any opponent units occupying it in the action panel.

Use **Computer delay** above the action panel to set the preview delay from Fast to 2.7 seconds. At slower settings, counters are highlighted before computer actions and end-of-turn pop-back.

Projection and fire phases skip automatically when the acting side has no legal action.

Demon Warriors can build a Transport when they enter a city on Ishom during ground movement or advance after combat. Pair one Breeder with one Warrior on a Transport to project both. For ground movement, select the Warrior and use **Carry**.

- [Complete rules, sections 1.0–17.4](docs/rules.md)
- [Terrain, unit, combat, and projection tables](docs/tables.md)
- [Original map and rulebook photos](rules/README.md)

The maps and interface use original graphics. `docs/rules.md` restates every rule from the photographed booklet pages in new wording, using the booklet's section numbers.

Run the engine tests with `node --test game.test.cjs`. For a local preview, run `python -m http.server 8765 --bind 127.0.0.1` and open `http://127.0.0.1:8765/`.
