# Source code overview

Use this document to locate implementation code quickly. Update it when code structure or ownership changes significantly.

## Repository entry points

- `index.html`: generated, standalone release. Open directly or rebuild after source changes. It contains the HTML, CSS and JavaScript bundles inline.
- `src/template.html`: page structure and the locations of build placeholders.
- `src/style.css`: all interface styles, including the board, terrain details, panels and privacy handoff.
- `src/engine.js`: authoritative game state and rules engine.
- `src/ai.js`: computer setup, movement and close-combat decisions.
- `src/ui.js`: DOM/SVG rendering, input, handoffs, save/load, computer-turn sequencing and ranged target selection.
- `scripts/build.js`: combines source files into `index.html`.
- `test/engine.test.js`: rules-engine tests.
- `test/ai.test.js`: computer-view and AI legality tests.
- `test/browser.test.js`: direct-file and browser interaction tests.

## Generated and source files

Edit files under `src/`, `scripts/` or `test/`, then run `npm run build`. Do not hand-edit `index.html` unless the generated release is intentionally being updated as part of the build output.

The build script replaces these markers in `src/template.html`:

- `/* GAME_STYLES */` from `src/style.css`
- `/* GAME_ENGINE */` from `src/engine.js`
- `/* GAME_AI */` from `src/ai.js`
- `/* GAME_UI */` from `src/ui.js`

## Rules engine: `src/engine.js`

The engine is framework-independent and is also used by Node.js tests.

Arachnid setup foundation lives in the `ARACHNID_RULES` constants and the
`createArachnidSetup`, `placeArachnidComplex`, `addPrimaryTunnel`,
`addSecondaryTunnel`, `validateArachnidSetup` and `arachnidPlayerView`
helpers. Engineer-only setup, connected tunnel reachability, underground
movement and breach creation are handled by `setupArachnidEngineer`,
`reachableArachnidTunnelHexes`, `moveArachnidEngineer` and
`createArachnidBreach`. Per-hex demolition, shared-intersection destruction,
parent connectivity and isolation use `destroyArachnidTunnelHex`,
`isArachnidTunnelHexDestroyed` and `isArachnidTunnelHexIsolated`. The
`groundListeningDistance` helper returns only the nearest intact tunnel
distance at the verified four-hex radius and is separate from LD activation or
player authorization. Dormant explicit authorization and same-phase repair/
construction monitoring are owned by `activateGroundListeningDevice` and
`groundListeningChangeReports`; they expose scalar proximity only. Explicit special-phase bookkeeping is owned by
`beginArachnidSpecialFunctionPhase`, `beginArachnidTunnelRepair` and
`finishArachnidSpecialFunctionPhase`; construction is handled by
`constructArachnidTunnel` with the same explicit
phase/action bookkeeping; HNG wreckage remains explicitly unavailable.
Arachnid scenario force pools can be assigned to individual Combat Brains with
`addArachnidPopulation`; tunnel demolition applies only to population already
stored as a tunnel occupant. No production occupancy-update or movement API is
exported. `resolveCombatBrainDestruction` idempotently removes Warrior, Worker
and Heavy Weapon population assigned to one destroyed Combat Brain but does not
validate the destruction cause.
`resolveActivatedHng` resolves only already-activated gas at an intact tunnel,
including V.I.5.c's adjacent-primary Brain consequence; activation and live
delivery/entry effects remain unimplemented. Movement, combat, public
underground occupancy and scenario exposure
remain unimplemented. The subsystem is disconnected from `SCENARIOS` until a
complete, verified scenario can be exposed.

Start with these sections:

- Constants and counter types: `WIDTH`, `HEIGHT`, `DIRECTIONS`, `TYPES`, `INSTALLATIONS`, `MOBILE`, `COMBATANTS`
- Terrain and roads: `terrain()`, `road()`
- Movement costs: `moveCost()`
- Scenario configuration, forces and equipment: `SCENARIOS`, `newGame()`, `assignTerranSquads()`
- Setup: `setupPlace()`, `finishSetup()`
- Strongpoint position: `shelter()`
- Movement: `move()`, `undoMove()`, `finishMovement()`
- Both scenarios use `isDropPhase()`, `planMiDrop()`, `potentialDriftArea()`, `driftVector()` and `dropMiGroup()`. `finishMovement()` ends the drop segment without attacks. Legacy saves with surface warfare disabled keep edge entry.
- Ranged fire: `canFire()`, `rangedWeaponStrength()`, `lineBlocked()`, `inWeaponRange()` and `rangedTargets()` determine eligible hexes. `rangedPreview()` takes weapon IDs and one hex; `rangedAttack()` also takes a die callback per resolution. `finishRanged()` resets saved `firedHexes` and close-combat eligibility.
- Close combat: `combatPreview()`, `attack()`, `finishCombat()` (also resolves installation destruction and segment transitions)
- Shared combat helpers: `oddsColumn()`, `combatRolls()`, `previewUnit()`, `garrisonTarget()`, `removeDefeatedStrongpoint()`
- Scenario One points: `scoreDetails()`, `scoring()`; `checkScenarioOneEarlyEnd()` ends only the precise no-threat scoring situation, and `finishCombat()` decides the final-turn winner.
- Scenario Three objectives: `scenarioThreeObjectives()`, `checkScenarioThreeVictory()`. Check casualties after attacks, installations at segment end and city control after the last Humanoid segment. The UI also checks early victory on load.
- Hidden information: `playerView()`

Use `E` in `src/ui.js` and `src/ai.js` for the exported engine API. The export is assembled near the end of `src/engine.js`.

## Computer player: `src/ai.js`

The AI receives a sanitized `playerView` instead of the full internal state.

- `setup(view)`: generates setup and strongpoint actions.
- `drops(view)`: plans launch lines for undeployed Terran squads.
- `movement(view, id)`: chooses a movement path for one unit.
- `attacks(view)`: identifies close-combat attacker/defender groups.

`scheduleComputer()` in `src/ui.js` runs these decisions and handles drop and ranged orders directly. It uses the engine's `rangedTargets()` to combine weapons on a hex without friendly fire. A combat result can end Scenario Three before the next phase.

The AI should never read hidden fields directly from the full engine state. Add hidden-information tests in `test/ai.test.js` when changing it.

## UI: `src/ui.js`

`state` is the full local game state. `currentView()` renders the human side in PvE (even during computer turns) or the active side in hotseat. Computer decisions use a separate `E.playerView(state, side)`. Concealed counters can lack `type`; do not look up private values to fill gaps.

Important sections:

- Counter identity, condition and details: `name()`, `unitLabel()`, `unitStatus()`, `basicValues()`, `unitDetails()`
- New game and phase transitions: `start()`, `setHandoff()`, `nextPhase()`
- SVG board and map rendering: `center()`, `renderBoard()`
- Hex hover/click inspection: `terrainInfo()`, `updateHexInspector()`, `highlightHexUnits()`, `onHex()`
- Movement paths and destination highlights: `reachableSteps()`, `legalSteps()`; `onHex()` executes the chosen path.
- Setup and squad rosters: `renderSetup()`, `addUnits()`, `squadOrder()`
- Movement selection and scrolling: `selectMovementHex()`, `selectUnit()`, `renderMovement()` (also builds the initial drop controls)
- Next/previous, auto-advance and hold: `eligibleMovementUnits()`, `selectMovementUnit()`, `completeMovement()`, `holdPosition()`. Keyboard shortcuts are registered at the end of the file.
- Combat input: `onHex()` and `checkbox()` update `attackSelection` and `defenseSelection`.
- Ranged targets: `rangedHex` synchronizes map and radio selection. `renderRanged()` and its nested `refreshTargets()` list affected units; `updateRangedPreview()` renders per-target outcomes.
- Both the UI and AI use the engine's `canCloseAttack()` to exclude dedicated heavy weapons.
- Close combat: `combatChoices()` filters targets by achievable odds for map highlights, auto-selection and `renderCombat()`. `renderBoard()` returns those engagements for readiness counts and navigation. `updateCombatPreview()` refreshes the preview.
- Both combat previews use `showCombatOutcomes()` for odds, modifiers, probabilities and the six die results used by the engine.
- Main render cycle: `render()` updates phase progress, readiness, latest outcome and final results. Its nested `addScore()` builds Scenario One score cards; Scenario Three displays objectives instead.
- Save/load: `validSave()`, `save()`, `load()`. Loading restores missing squad assignments in older saves before rendering or scheduling the computer.

The board uses SVG in `renderBoard()`. Terrain classes and visual details are in `src/style.css`. The inspector element is `#hex-inspector` in `src/template.html`.

## Page structure: `src/template.html`

Key elements:

- `#welcome` and `#scenario-select`: mode, side and scenario selection
- `#game`: active game layout
- `#force-panel`: left force-management roster
- `#status`, `#phase-help` and `#phase-progress`: current turn and phase guidance
- `#next-phase`, `#next-unit` and `#undo-move`: game bar controls
- `#board`: interactive SVG hex map
- `#hex-inspector`: hover/clicked hex coordinates, terrain and contents
- `#panel`: right-side contextual setup, movement, combat or final-result content
- `#unit-status-row` and `#combat-result`: readiness and latest outcome below the battlefield
- `#handoff`: hotseat privacy screen
- `#rules-dialog`: in-game rules guide
- `#log`: combat log
- `#save`, `#load-start` and `#load-game`: exported JSON save controls

`src/ui.js` creates `#unit-details`, `.squad-tabs`, `.unit-list`, `#ranged-preview`, `#combat-preview`, `.winner-result` and `.score-card` dynamically. Look in `src/style.css` for their layout and desktop scrolling rules.

## Common change routes

- Add or change a game rule: update `src/engine.js`, add or update the matching document in `docs/rules-*.md`, and add a focused engine test.
- Change setup or scenario forces: inspect `newGame()` and `setupPlace()` in `src/engine.js`, plus `src/ai.js` setup and `test/engine.test.js`.
- Change movement costs or terrain: inspect `terrain()`, `road()`, `moveCost()`, `reachableSteps()` and `legalSteps()`.
- Change squad order or selection: check `assignTerranSquads()`, `squadOrder()`, `addUnits()` and movement navigation. Keep display order in `docs/requirements.md`, not scenario rules.
- Change combat: check the relevant engine preview and resolution together with map selection, panel selection and computer orders. Test concealed garrisons in both combat phases.
- Change victory: check `SCENARIOS`, the scenario-specific engine checks, `render()` and `load()`. Test the winning action and resuming a saved position.
- Change hidden information: inspect `playerView()`, `name()`, `updateHexInspector()` and the concealment tests.
- Change board appearance: inspect `renderBoard()` and `src/style.css`.
- Change hex hover/click details: inspect `terrainInfo()`, `updateHexInspector()`, `highlightHexUnits()` and `onHex()`.
- Change hotseat privacy: inspect `setHandoff()`, `render()` and `#handoff` in `src/template.html`.
- Change save/load: inspect `validSave()`, `save()`, `load()` and engine state construction.
- Change computer behavior: inspect `src/ai.js`, its calls in `scheduleComputer()` and `test/ai.test.js`.

## Product and rules documentation

- `docs/requirements.md`: product requirements, UX, play modes and verification.
- `docs/rules-*.md`: categorized rule references, including surface ranged combat.
- [Development plan](../plans/plan.md): implementation milestones.
- [UX review](../plans/ux-review.md): current-layout recommendations and longer-term redesign proposals, not an inventory of implemented features.
- [16:9 playtest review](../plans/ux-review-16x9.md): measured defects and unimplemented proposals from a playtest, with the functions to change and a check for each.
- `rules/scenario-one-notes.md`: source-linked Scenario One working notes.

## Build and tests

- Build: `npm run build`
- Engine and AI tests: `npm test`
- Browser tests: `npm run test:browser`
- Direct-file browser tests use `index.html` through a `file://` URL.

Before finishing a code change, rebuild the standalone HTML and run the narrowest relevant test first, then broaden to the full suite when the change crosses engine/UI boundaries.
