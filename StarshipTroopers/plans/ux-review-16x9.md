# 16:9 playtest UX review

[Development plan](plan.md) | [Earlier UX review](ux-review.md) | [Requirements](../docs/requirements.md) | [Source overview](../docs/source-code-overview.md)

This review comes from playing the current build in Chromium at 1920 x 1080,
with layout checks at 1366 x 768 and 2560 x 1440. Sessions played: Scenario
One as Terran against the computer (drop, movement, ranged fire, close combat,
two computer turns) and Scenario Three as Humanoid (manual and suggested
setup, first movement segment). Hotseat, save/load and the final result
screen were not played.

Each proposal names the evidence, the change, where to make it and how to
check it. Proposals are sized so that one batch fits one coding session.
None of them changes a game rule. Where a proposal changes a documented UX
requirement, it says so; update `docs/requirements.md` in the same change.

## Measurements

| Measure | 1366 x 768 | 1920 x 1080 | 2560 x 1440 |
| --- | ---: | ---: | ---: |
| Layout columns (roster / map / panel) | 280 / 598 / 430 | 280 / 998 / 430 | 280 / 1032 / 430 |
| Share of viewport width given to the map | 44% | 52% | 40% |
| Area the hexes actually cover | 534 x 324 | 945 x 572 | 945 x 572 |
| Hex width | 26 px | 46 px | 46 px |
| Stack counter size | 23 x 10 px | 41 x 18 px | 41 x 18 px |
| Readiness text on a counter (`.stack-ready`) | 4 px | 7 px | 7 px |
| Page height beyond the viewport | 55 px | 23 px | 55 px |

The map is the smallest it can be on the most common laptop size, and it
does not grow at all above 1080p because `main` is capped at 1800 px and the
map is limited by its column width, not its height.

## Batch 1: defects that block or mislead play

### 1.1 The Humanoid player has no roster during play

- **Seen:** playing Humanoid, the 280 px Force roster panel is empty in every
  phase after setup.
- **Cause:** `renderForceRoster()` in `src/ui.js` ends with an empty
  `else { }` branch for `view.side === 'humanoid'`.
- **Change:** list the Humanoid player's own counters, grouped by type as in
  setup, with the same status labels and click-to-select behavior as Terran
  cards. Show only counters that can act in the current phase first, then
  the rest dimmed.
- **Check:** in Scenario Three as Humanoid, the roster lists 36 mobile
  counters in movement; clicking one selects it and highlights its hex.

### 1.2 The ranged Roll button is far below the fold

- **Seen:** with one weapon selected, 16 target hexes were listed. The
  **Roll ranged attack** button sat at y = 1569 in a panel 848 px tall, and
  the preview below that. A stack of six concealed counters printed
  `Concealed counter · DFN ?` six times in the list and six more times in
  the preview.
- **Change:** in `renderRanged()` and `updateRangedPreview()`:
  1. Collapse identical lines into one, for example `6 concealed counters`.
  2. Sort targets by distance from the first selected weapon.
  3. Put the roll button and a one-line preview summary in a footer that
     stays visible (`position: sticky; bottom: 0` inside `.side-panel`),
     and let only the target list scroll.
- **Check:** at 1366 x 768 and 1920 x 1080, after selecting a weapon and a
  target on the map, the roll button is visible without scrolling.

### 1.3 Computer turns leave no trace

- **Seen:** a full Humanoid turn took 2 to 4 seconds. In one turn a Scout was
  killed and a Marauder stunned, but the only visible text was the last log
  line, about an unrelated miss. In the next turn four Warriors entered a
  Terran-held hex with no indication. In Scenario Three the computer dropped
  six squads in 0.1 seconds. The Combat log is collapsed and below the fold.
  While the computer acts, the player's own roster is replaced by
  "Force details are held private", which is not needed in PvE.
- **Change:**
  1. In `scheduleComputer()`, record the log length before the turn. When
     the turn ends, show a **Computer turn report** card at the top of
     `#panel` listing every new log entry, each a button that sets
     `inspectedHex` to the entry's hex. Dismiss it on the first order.
  2. Mark hexes affected during the computer turn (moved into, fired at,
     attacked) with an outline class until the player's first order.
     Use only information already public to the viewing side.
  3. Add a **Computer speed** select (Fast / Normal / Slow) in the Menu that
     scales the existing 140 ms and 650 ms delays; default Normal at roughly
     twice the current values. Add a delay per squad for computer drops.
  4. In PvE, keep the human's own roster visible during the computer turn,
     with controls disabled. Keep hiding it in hotseat.
- **Requirements:** add the report, markers and speed setting. The engine
  log entries need a hex each; if parsing the text is fragile, add a
  structured `events` array beside `state.log` and keep saves compatible.
- **Check:** after a computer turn with three combat results, all three are
  readable without opening the log, and clicking one highlights its hex.

### 1.4 Ranged results against concealed units say nothing

- **Seen:** a nuclear shot removed five of six counters from hex 7,7. The
  result line read `Unit 1: concealed; Unit 2: concealed; ...` six times.
- **Change:** in the ranged log text in `src/engine.js` (near the
  `Unit ${i + 1}: concealed` lines), summarize what the board already shows:
  `5 counters eliminated, 1 remains`. Removal from the board is public; do
  not add types, defense values, die rolls or non-lethal results for
  concealed units. Add an engine test for the message and a concealment test
  that the opposing view's text contains no type names.
- **Check:** the message states how many counters were removed.

### 1.5 The movement preview shows the wrong numbers and no route

- **Seen:** for a Marauder with 6 MP, hovering a hex two savanna hexes away
  showed `Cost 2 MP / 6 MP left`. After that move the unit has 4 MP. The
  second number is the allowance before the move. The line above it says
  "Savanna: movement cost 2", so two units of cost are on screen at once
  (the engine counts in half points: `budget = move * 2`). No route is
  drawn, and the hovered hex has no visible outline because later polygons
  paint over its stroke.
- **Change:**
  1. In `updateHexInspector()`, print `Cost 2 MP · 4 MP left after move`
     (`remaining - entry.cost / 2`).
  2. Make `terrainInfo()` use the same unit as the preview. Do not change
     `moveCost()`; only the displayed numbers. Confirm the intended unit
     against `docs/rules-movement.md` and state it once in the help dialog.
  3. On hover or focus of a legal destination, draw the stored
     `entry.path` as a polyline through hex centers, in a group appended
     last so it is on top. Add a hover outline polygon in the same group.
     Update that group directly on `mouseenter`; do not call `render()`.
- **Check:** browser test: select a unit, hover a destination two hexes
  away, expect a path element with three points and the text
  `4 MP left after move`.

### 1.6 The legend is invisible and the page scrolls

- **Seen:** `.legend` and the note above it sit at y = 1022, outside
  `.board-card` (bottom edge 996, `overflow: hidden`). The document is
  23 px taller than the viewport at 1080p and 55 px at 768p.
- **Change:** covered by the layout in batch 2. As a minimum fix, move the
  legend into a **Legend** popover button in the board toolbar and make
  `#game` a column flex container of height `100dvh - masthead` so the
  status row, result line and log are part of the fixed layout.
- **Check:** `document.documentElement.scrollHeight === innerHeight` at all
  three sizes during movement, ranged and combat phases.

## Batch 2: give the screen to the map

### 2.1 Layout

Target hex width: at least 36 px at 1366 x 768, 56 px at 1920 x 1080 and
70 px at 2560 x 1440. To get there:

1. Remove `max-width: 1800px` on `main` while `#game` is visible.
2. Merge the masthead into the game bar while playing: scenario name beside
   the turn text, no separate 52 px title strip. Remove the "Current
   operation" eyebrow.
3. Change `.layout` columns to
   `clamp(190px, 13vw, 300px) minmax(0, 1fr) clamp(300px, 20vw, 440px)`.
4. Remove the "Tactical display / Battlefield" heading. Put zoom buttons
   (icons `+`, `−`, fit, center, back, each with `title` and `aria-label`)
   and the overlay checkboxes in one row, absolutely positioned over the
   top-right corner of `.board-scroll`. The map is a parallelogram, so its
   top-right and bottom-left corners are always empty at fit zoom. Put the
   legend popover in the bottom-left corner.
5. Scale type with the screen: `html { font-size: clamp(14px, 0.83vw, 22px); }`
   so 1440p and larger are not shown at 1080p sizes.
6. Put the unit status row and latest result in one line under the layout.

**Requirements:** the three-area layout stays. Update the requirement that
fixes the fit sizes to add 2560 x 1440 and the minimum hex widths above.

**Check:** add the three hex-width minimums and the no-scroll check to
`test/browser.test.js`.

### 2.2 Counters

- **Seen:** a counter is 28 x 12 SVG units with 9, 7 and 5 unit text. The
  ready/total text renders at 7 px (4 px at 768p). Terran counters sit in
  the upper half of a hex and Humanoid counters in the lower half even when
  only one side is present, so a Humanoid counter is 1 unit away from the
  Terran counter of the hex below and they read as one contested stack.
  A stack takes its border from the first member that is stunned, damaged
  or moved (`sideUnits.find(...)` in `renderBoard()`), so one moved unit
  marks five ready ones as moved. Green reachable outlines and red combat
  outlines are hidden under counters.
- **Change:**
  1. When only one side is in a hex, center its counter vertically and make
     it 30 x 16 units. Use the two-row layout only for contested hexes.
  2. Raise text to 11 units for the count and 9 for the glyph. Replace the
     ready/total text with up to six small dots (filled = can act this
     phase); keep the fraction in the inspector.
  3. Derive the border from the whole stack: dotted only if every member
     has moved, red corner pip with a number for damaged or stunned members.
  4. Fill legal destination hexes with a translucent green
     (`fill-opacity` about 0.3 on an overlay polygon) in addition to the
     outline, and fill engagement hexes with translucent red.
- **Check:** screenshot test of a hex with one moved and two ready units
  shows a solid border; adjacent uncontested stacks of opposite sides have
  at least 8 units of vertical gap.

### 2.3 One place for each control

- **Seen:** during movement there are three "Next unit" buttons (game bar,
  command panel, status row) and two "Undo move" buttons. "Undo move" and
  "Next unit" stay in the game bar during setup, ranged fire and combat,
  where they do nothing. The phase badge reads "Phase 2/4" for every
  movement segment because the list includes setup.
- **Change:** keep the phase button, Save, How to play and Menu in the game
  bar. Keep movement controls only in the command panel. Replace the badge
  with a stepper for the acting side, `Move › Ranged › Close combat`, with
  the current step highlighted and the side named and colored. Show the
  objective in one line beside it (points, or installations and casualties
  for Scenario Three) so the player does not need the help dialog to know
  the goal.

## Batch 3: fewer clicks and clearer feedback

### 3.1 Humanoid setup

- **Seen:** 37 cards, one counter each, in a list 2023 px tall. After
  placing a counter it stays selected, so the next map click moves it
  again. Each counter costs a roster click and a map click, with scrolling.
  Legal hexes are not highlighted. **Finish setup** is enabled with nothing
  placed and answers with an error banner that pushes the map down 62 px.
  **Use suggested setup** silently discards manual placements.
- **Change:** in `renderSetup()` and `addUnits()`:
  1. One row per type with a remaining count, for example `Warrior 13 left`.
     Placed counters move to a collapsed "Placed" section.
  2. After a placement, select the next unplaced counter of the same type,
     then the next type. Clicking a placed counter on the map picks it up.
  3. Highlight hexes where the selected counter may be placed.
  4. Disable **Finish setup** until all counters are placed and show
     `36 left to place` on the button.
  5. Confirm **Use suggested setup** only if at least one counter has been
     placed by hand.
  6. Show errors as a toast overlaying the top of the map, so nothing moves.
- **Check:** placing all counters of one type takes one roster click plus
  one map click per counter.

### 3.2 Close combat

- **Seen:** with two defenders in a hex nothing is preselected, so a
  three-on-one attack takes five checkbox clicks before the roll. Using all
  attackers on one defender left the second defender unattackable, with no
  warning. The same three Marauders were listed four times: roster,
  inspector, attacker list and a "Hex 7, 9" card list under the preview.
  The 180 px inspector clipped its last line. After the roll, the panel
  emptied and the result appeared only as small text at the bottom edge.
  The log printed odds as raw strengths, `10:18`.
- **Change:** in `renderCombat()`:
  1. Preselect every eligible attacker. Add **All** and **None** buttons
     over the attacker list. Make each defender row a button that selects
     it as the single target, with checkboxes kept for combined targets.
  2. Select the first engagement automatically on entering the phase.
  3. If the selection leaves an eligible defender with no remaining
     attacker, say so above the roll button.
  4. Remove the duplicate hex card list in this phase. Let the inspector
     grow to its content up to 40% of the panel height.
  5. After a roll, keep a result card where the preview was: die face,
     odds column as a ratio, outcome, and a **Next engagement** button.
     Flash the affected counter for about a second.
  6. Format log odds with the same ratio text as the preview.
- **Check:** an unambiguous attack on one of two defenders takes two clicks:
  defender, roll.

### 3.3 Movement

- **Seen:** selecting another unit ends the previous unit's movement, as
  documented, but silently: Marauder A3 lost 3 MP. A unit that has spent
  part of its allowance still reads "Ready". The remaining allowance is
  printed three times in the panel.
- **Change:** show remaining MP on the roster card while it differs from
  the full allowance (`3 / 6 MP`). When a switch ends a move with MP left,
  show a toast `A3 finished with 3 MP unused` with an **Undo** action. Print
  remaining MP once in the unit card.

### 3.4 Drop planning

- **Seen:** the launch line and the drift area use the same purple fill;
  the line differs only by a dashed outline. The start hex is not marked.
  The log says "launch direction 1". Units appear at their final hexes with
  no transition.
- **Change:** fill only the drift area, draw the launch line as nine
  numbered markers with the start hex emphasized, add both to the legend,
  name directions (E, SE, SW, W, NW, NE) on the buttons and in the log, and
  after the drop draw a thin line from each planned hex to its landing hex
  until the next order.

### 3.5 Keyboard

- **Seen:** shortcuts are ignored whenever a button has focus, which is the
  case after any click on a roster card or panel button (`event.target
  .closest('input, textarea, select, button, dialog')` in the `keydown`
  handler). The help dialog does not list the shortcuts.
- **Change:** ignore keys only for `input`, `textarea`, `select` and open
  dialogs. On a focused button, still let Space and Enter activate the
  button, and handle the letter and digit shortcuts. Add Enter on the map
  for the primary action of the phase (drop, roll) and `N` for next
  engagement. Add a **Shortcuts** section to `#rules-dialog` and put the
  key in each button's `title`.
- **Requirements:** update the shortcut list.

## Batch 4: safety and first impressions

### 4.1 Losing a game by accident

- **Seen:** reloading the page returns to the welcome screen with no
  warning and no way back.
- **Change:** write the save JSON to `localStorage` after each engine
  action (reuse the object built in `save()`), wrapped in `try`/`catch`
  because storage can be unavailable under `file://`. Offer **Resume last
  game** on the welcome screen with scenario, turn and side. Clear it when
  a game finishes. Add a `beforeunload` prompt while a game is in progress.
  The requirements already allow browser-local autosave; the hotseat
  privacy screen must be shown first when resuming a hotseat game.

### 4.2 Welcome screen

- **Seen:** the three mode buttons start the game at once, and the scenario
  selector is below them, so a player who reads top to bottom starts
  Scenario One before seeing the choice. The page title stays
  "Starship Troopers - Scenario One" in Scenario Three.
- **Change:** put the scenario choice first, as two cards with a two-line
  summary each (forces, turn limit, how to win, from `E.SCENARIOS`), then
  the mode buttons. Set `document.title` from the chosen scenario.

## Suggested order

1. Batch 1 items 1.1, 1.2, 1.5 and 1.6: small, local, and each has a
   direct browser check.
2. Batch 2.1, then 2.2 and 2.3: the layout change moves most selectors the
   later work touches, so do it before batch 3.
3. Batch 1 items 1.3 and 1.4: these touch the engine log; add engine and
   concealment tests first.
4. Batch 3, one subsection per session.
5. Batch 4.

For every batch: edit `src/`, run `npm run build`, `npm test` and
`npm run test:browser`, add a browser test for each **Check**, update
`docs/requirements.md` where noted and `docs/source-code-overview.md` if
functions move, and serve `index.html` locally for review.
