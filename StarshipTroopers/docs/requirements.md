# Game requirements

## Rules source

- The copied [rulebook, reference sheets and source photographs](../rules/) are authoritative for exact board-game rules.
- Use the [complete rules and Scenario Addenda](rules-setup.md#complete-rules) for every scenario. Keep individual scenario names, force lists and exceptions out of the standard rules. Document explicit overrides in the relevant scenario document.
- Scenario documents define forces, deployment, turn limits, victory conditions and explicit exceptions:
  - [Scenario One setup and victory](rules-scenario-one.md)
  - [Scenario Three setup and victory](rules-scenario-three.md)
- Standard rules:
  - [Setup and placement](rules-setup.md)
  - [Turn sequence](rules-turnsequence.md)
  - [Movement](rules-movement.md)
  - [Combat and damage](rules-combat.md)
  - [Concealment and objectives](rules-concealment.md)
  - [Victory and scoring](rules-victory.md)
  - [Surface ranged combat](rules-ranged.md)
- When a rule has not been verified or a source image is incomplete, record the uncertainty before implementing it. Do not silently replace a photographed rule with a new interpretation.

## Scope

- Adapt the board game faithfully, starting with the complete Scenario One experience.
- Develop incrementally, keeping earlier scenarios playable. The addenda are mandatory, not selectable variants. Record unimplemented rules as gaps rather than treating the teaching versions as the standard.
- Optional rules must be separately selectable and must not become active by default.
- Online multiplayer is outside the initial release.

## Play modes

- **PvE:** one person plays against a local computer opponent and may choose either side.
- The PvE opponent must follow the applicable rules and use only information available to its side.
- The opponent must not infer concealed unit types, hidden identities or private information from the other side's view.
- **PvP:** two people play on the same device using hotseat handoffs.
- Hotseat mode must show a privacy screen between sides before any side-specific view is revealed.
- Privacy screens prevent accidental disclosure but not inspection of exported or browser-local game data.
- Both play modes must support every scenario, variant and optional rule that is released.

## Gameplay

- The game must provide the scenario setup, board, units, legal actions and end-of-game result needed to play from start to finish.
- It must enforce setup restrictions, stacking, movement, turn order, combat eligibility and victory conditions.
- It must show legal choices and explain rejected actions in plain language.
- The UI must distinguish active, moved, stunned, damaged and eliminated units without hiding core board state.
- The UI must support scenario selection, side selection and play-mode selection before a new game starts.
- Unit selection must expose relevant public values while concealing enemy values that the rules hide.

### Battlefield and inspection

- The play screen has three distinct desktop areas: a left force-management/roster panel, a dominant battlefield in the center, and a right location-inspection/contextual-order panel.
- The left roster is collapsible/compact on smaller displays; the right panel remains separate from the selected actor and inspected location.
- A valid selected acting unit or pending ranged-weapon target selection must remain independent of hex hover and inspection. Inspecting another hex or stack does not discard the actor or pending ranged order.
- Actor, target and inspected-hex state must remain separate across hover, clicks, phase transitions and hotseat handoffs. Handoffs clear private actor, target and overlay state before the next side is shown.
- Battlefield zoom controls must provide Fit battlefield, Zoom in, Zoom out, Center selected unit and Return to previous view. Tactical zoom may zoom around the pointer; movement, engagements and range/line-of-sight remain automatically prioritized overlays.
- Optional overlays must be available for readiness, objectives, squads and damage. Overlays must use public or friendly information only and must be cleared or concealed in private hotseat transitions.
- Group movement preview is allowed only for units of the same compatible type and side with a verified common destination and stacking limits. It must present an individual activation sequence and require an explicit confirmation; it must never claim simultaneous movement.
- Humanoid-only supported scenarios must not add Underground or Combined controls or locations. Surface Humanoid scenarios use the same three-area layout only.
- Underground, tunnel, combined-layer and subterranean construction controls are deferred until an authorized rules engine and authorized surface/underground player view exist. They must not be inferred from Scenario One or Scenario Three, and no hidden-tunnel data or speculative Arachnid mechanics may be shown.
- Clicking or hovering over a hex must show a status box containing the hex coordinates, terrain name and terrain movement or combat information.
- Keep the hex inspector at a fixed height. On hover or focus, summarize each faction by count and unit type, player's faction first, without scrolling. Group installations together and preserve concealment. Show coordinates once, with no individual IDs or states. On leaving the hex, retain individual friendly selection for the clicked stack.
- Hovering or focusing a hex temporarily previews it. Restore the selected hex when the pointer or focus leaves. Enter or Space on a focused hex activates it.
- Humanoid counters must show their public identity or clearly say whether they are concealed, according to the current player's view.
- Clicking or hovering over a hex must highlight matching counters in applicable command lists.
- Hexes must not display coordinates or other labels on the map itself; coordinates belong in the hex status box.
- Terrain must include recognizable visual structure, such as building silhouettes in city hexes and rocks or hills in rough hexes, rather than relying on color alone.
- City terrain must use a compact skyline-style arrangement of rectangular buildings without slanted or house-style roofs, and all city graphics must remain inside their hexes.
- The interface should be optimized for 16:9 and other wide desktop displays, prioritizing a large horizontal battlefield and a compact right-side status panel.
- Hex status and inspection information should appear in the right-side status area rather than below the map.
- Draw counters above terrain. In a shared hex, reserve separate rows for Terrans (blue, above) and Humanoids (red, below). Never obscure either side's count.
- Use a type pictogram or mixed-stack symbol, a total counter count (not combat strength), and a question mark for concealed contents. Show friendly readiness as ready/total. Do not require H/T letters.
- Include a map legend for factions, selection, moved, damaged, concealed and legal movement. Keep selection distinguishable from unit condition.
- Unit lists should group units of the same type into horizontal rows, for example Marauder #9 #16 or Warrior #1 #2.
- Help text for movement and combat should move to hover overlays so it does not consume persistent panel space.

### Movement and squad navigation

- Movement should show the entire reachable area and moving a unit should require only one hex selection; the selected unit should follow a legal path automatically.
- On hover or focus, show the selected unit's movement cost and MP left after reaching the destination, or explain that no legal route exists.
- Movement destinations must take priority over automatic friendly-stack reselection; explicit roster/stack selection switches units.
- Provide explicit Undo move, Hold position, Next/Previous unit, Locate selected and Auto-select next controls. Selecting a moved card inspects it without undoing anything.
- Outside focused controls, use Space/Shift+Space for next/previous ready unit, `U` for undo, `F` to locate the selection and `1`-`6` for available squads A-F. Escape or right-click on the board or command panel cancels selection without reversing a committed action.
- Hold position (`S`) ends a deployed unit's movement without changing its hex. Mark it Moved and remove it from the ready count and automatic selection.
- Auto-select next defaults to off. When enabled, choosing a destination completes movement even if MP remain. After moving or holding, select the next ready unit in roster order, continuing across squads and wrapping only at the end. Clear selection when none remain. With it disabled, allow additional movement while MP remain.
- Movement selection by hex, inspector, next/previous or automatic advance must activate the unit's squad and reveal its details and roster card without moving the desktop battlefield.
- When selecting a movement origin, select a lone friendly mobile unit directly. For a stack, let the player choose the unit in the inspector.
- For initial drops, preselect the first undeployed squad and list only squads in the force. Show six directions, the launch line and potential drift before confirmation. Disable deployed squads and replace normal movement controls until deployment ends.
- In every scenario, organize the Terran roster by squad, even when the force fits in one squad. Scenario One has Squad A; Scenario Three has squads A-F.
- Within each squad, display Command (1), Scout (2), then Marauders (3-9) in ascending unit number order. Use the same order for movement navigation. Assign heavy weapons starting with the lowest-numbered Marauder, one per carrier, keeping each scenario's inventory.
- Selectable unit cards must wrap to at most two cards per row and must not require horizontal scrolling.
- Frequent unit attributes should use short labels such as ATK, DFN and MV rather than full repeated words.
- Unit status must be visible through card/map border, icon or short label, not only hover text.
- Show only present Terran squad tabs, each with a ready/total count. Hex selection selects the first matching squad and highlights tabs containing units in the hex. Allow manual browsing without changing the acting unit.
- Hovering a squad tab highlights its matching roster entries. Hovering a deployed squad member highlights roster entries sharing its hex.
- Show equipment once per card and distinguish unplaced units from deployed units.
- Damaged Terran counters must keep their blue background and use a red status border.
- Moved counters and cards must use a dotted border.
- Communications and power installations must share an Installation list heading.

### Combat selection and previews

- Selecting a close-combat hex with one eligible target automatically checks all eligible attackers and that target. A protected garrison counts as one target. Multiple independent targets require manual selection.
- Outline a close-combat hex in red only if all available attackers together can reach at least 1:3 against at least one legal target. Count each such hex once and cycle through them with Next engagement. Disable navigation when none remain. Other hexes remain inspectable without attack controls or odds errors.
- List eligible ranged weapons separately from their targets. Show weapon locations, ranges and strengths. Selecting a weapon in the list must immediately update map range and eligible targets without requiring a click on its origin hex.
- Allow multiple ranged weapons and exactly one target hex. List only unfired hexes reachable by every selected weapon. Explain out-of-range or blocked shots in the inspector. Clear an invalidated choice immediately.
- List affected units and known defenses under each hex, not as selectable subsets. Exclude Terran shots into friendly survivors; flag each Humanoid friendly-fire risk. Show independent previews and results for the full combined strength against each target, withholding concealed identities and private odds.
- In both combat phases, present an occupied strongpoint as one defense-9 garrison, selectable from the map or panel without revealing concealed identities. Do not offer an empty strongpoint as a target.
- Mark selected ranged target hexes with a solid gold outline distinct from the dashed blue range overlay. Update the highlight immediately for selections from either the target list or the map.
- Clearly highlight every selected ranged shooter on the map and in the ranged weapon list with a mint/green selection treatment, including stacks containing multiple selected shooters. Keep shooter highlights distinct from the dashed blue range overlay and solid gold selected target. Update them immediately when weapons are selected or deselected, targets change, shots are resolved, or the phase/handoff resets. Do not reveal hidden identities or private values.
- Ranged weapon selection must remain pinned while targets change, and eligibility and preview must check range and line of sight from every selected origin.
- Clear ranged target highlights on deselection or firing. Changing targets must move the highlight without losing the selected weapons.
- Place combat controls above the selected hex's unit list and the roll button above the preview. Provide additional explanations on hover.
- Before either a ranged or close-combat roll, show attack, defense, odds, terrain modifier, outcome probabilities and a table mapping die rolls 1-6 to their results. Refresh on selection changes. Clear stale results and disable rolling for incomplete or invalid selections.
- Stunned opponents remain eligible defenders until they have already been defended in the combat segment; a unit stunned by one attack must not need to recover before it can be attacked again within the segment.
- Eliminated units must disappear from the board and all hex/status lists immediately after a combat roll.

### Turn progress and results

- Show the current side, turn and scenario turn limit, phase and phase progress. Keep common actions in the game bar and put Load and New game in the secondary menu.
- Below the battlefield and command panel, show phase-specific readiness, moved and disabled counts. Offer Next available unit in movement and show the remaining engagement count in close combat.
- Hide player readiness controls while the computer acts. Do not derive enemy weapon readiness from concealed unit types.
- End-of-game result copy must explicitly state the winner before totals or the decisive scenario objective.
- Show the Scenario Three result immediately when an early victory condition is met, without requiring another phase or handoff. Use the [scenario objectives](rules-scenario-three.md#victory), not point totals.
- In Scenario One, end early only after the specified completed resolution or installation-destruction check, or on load, when no surviving Warrior, Humanoid Heavy Weapon or installation remains. Use normal Scenario One scoring and Humanoid-favored ties; do not treat stunned units or phase handoffs as absent threats. Keep this rule out of setup and Scenario Three.
- For point-based scenarios, give each side a separate score card with its total in a faction-colored header and its category breakdown directly underneath. For Scenario Three, show remaining installations, Terran casualties and the deciding objective.

## Hidden information and logs

- Preserve each side's view of concealed units and private information across setup, movement, combat and handoffs.
- Re-conceal applicable counters after reveal conditions end.
- Logs and summaries must not expose a concealed enemy type or type-bearing identifier to the wrong side.
- Save files must contain enough complete state to resume a game but must be treated as private to both players.

## Saving and resuming

- Allow players to export a complete game as a JSON file.
- Allow players to load a compatible exported file and resume the exact game state.
- Accept compatible saves from both scenarios, including older saves without squad assignments. Restore missing squads without changing positions or equipment. Check for an already-achieved Scenario Three victory before resuming play or starting a computer turn.
- Reject malformed or unsupported saves clearly.
- Browser-local autosave may be added, but exported files remain the portable save mechanism.

## Interface and presentation

- Use original interface art and counters; do not use rulebook photographs as game graphics.
- The board, counters and controls must remain readable on desktop and mobile-sized browser viewports.
- Repeated game actions must use consistent controls and stable board positions.
- At 1366x768 and 1920x1080, fit the full battlefield at default zoom without page scrolling. Scroll long rosters and selected stack controls inside the right panel, not hover summaries.
- The interface must provide a rules/help view with links to the category rule documents or equivalent in-game summaries.
- Explain the provisional map on the welcome screen, not above the battlefield. Show the latest outcome below the unit status row so results do not shift the board.

## Offline operation

- Deliver a self-contained HTML file that opens directly in a modern browser.
- Playing must require no web server, network access or external runtime assets.
- Development, building and automated tests may require Node.js, but the released game must not.

## Verification

- Test rules in the engine separately from rendering and input.
- Verify setup, turn order, movement costs, stacking, combat tables, status changes, hidden information and scoring.
- Play complete games in hotseat and PvE with the human on each side.
- Test save/load, privacy handoffs and direct-file offline operation in a browser.
- Add scenario-specific tests before enabling a later scenario or variant.

See the [development plan](../plans/plan.md) for milestones, the [UX review](../plans/ux-review.md) for design rationale and future proposals, and [Scenario One](../rules/scenario-one-notes.md) for source-linked working notes.
