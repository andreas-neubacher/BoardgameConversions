# Starship Troopers

This is a conversion of the ["Starship Troopers" board game](https://boardgamegeek.com/boardgame/670/starship-troopers) into a pure browser-based, serverless computer game.

Rules have been photographed and stored in the [rules folder](rules/).

The computer version tries to be as close to the original rules as possible, supporting both hot-seat PvP as well as PvE.

# How to Play

Open [index.html](index.html) directly in a modern browser. No server, internet
connection or installation is required to play.

Choose hotseat for two people or play either side against the computer.
Humanoids place their counters first; choose **Use suggested setup** for a
ready-made deployment or select counters and place them on the map.
Turn one starts with Squad A selected. Click a start hex, choose a direction,
review the nine-hex line and drift area, then click **Drop section** and
**Finish movement**. Terrans cannot attack on the drop turn.
In later segments, move units, combine ranged weapons against one hex, and select
attackers and defenders in a shared hex during close combat. Use **Finish
movement** and **End segment** to advance. Hotseat players should pass the
device at each privacy screen.

Unit lists show attack, defense and movement values; selecting a unit shows its
condition and remaining movement. Board labels such as **T1** show side and
counter count, not battle strength. Open **How to play** for a rules guide.
During combat, selecting attackers and defenders shows table odds, terrain
modifiers, each die result and outcome probabilities before rolling.

Games can be saved and loaded as JSON files. Save files contain both sides'
hidden information and should not be inspected by the opposing player.

## MVP limitations

- The map is a provisional original layout: the supplied map photograph is
  cropped. It is not a faithful reconstruction of the original board.
- The computer opponent uses simple heuristics. The MVP covers Scenarios One and Three
  only; later scenarios and optional rules are not implemented.
- Where the combat example conflicts with the Terran attack table, the game
  uses the table, as chosen for the MVP.

The [source photographs and working rules notes](rules/) and the
[development plan](docs/plan.md) provide further context.

## Development

The checked-in HTML is generated from `src/`. With Node.js installed, run:

```sh
npm install
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

The browser tests require Playwright's Chromium and its system libraries.
Only development and testing need Node.js; the generated HTML runs on its own.