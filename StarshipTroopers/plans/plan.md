# Browser game development plan

See [requirements.md](../docs/requirements.md) for the main product requirements and
the [Scenario One notes](../rules/scenario-one-notes.md) for a source-linked
rules overview.

The [UX review](ux-review.md) separates improvements to the current layout
from a larger redesign for scenarios with Arachnid tunnels.

## Current status

A first Scenario One MVP is available in [index.html](../index.html), with
hotseat and both PvE sides. It uses an approved provisional map and the attack
table for the documented combat discrepancy. The original board still needs
to be obtained and digitized before the map can be considered faithful.
Section A of the battlefield UX review is implemented within the existing
layout: predictable movement and undo, pinned ranged weapon selection,
readable faction stacks and phase status, linked inspector/roster navigation,
and compact 16:9 desktop fit with phase and engagement progress.

A later [16:9 playtest review](ux-review-16x9.md) lists remaining defects
and proposals in four batches. None of them is implemented yet. Remaining
todos, in the suggested order: batch 1 items 1.1, 1.2, 1.5, 1.6; batch 2;
batch 1 items 1.3, 1.4; batch 3; batch 4.

## Goal and constraints

Build a faithful, incrementally developed adaptation that runs offline when
its HTML file is opened directly in a browser. The first release covers only
the introductory rules and setup for Scenario One. Later releases add the
remaining scenarios and their rules in the rulebook's order.

Support both single-player against a computer opponent (PvE) and two-player
pass-and-play on one device (hotseat PvP). In PvE, the human can choose either
side. Online multiplayer is outside the initial release. The hotseat privacy
screen should prevent accidental disclosure of hidden information; it cannot
prevent a determined player from inspecting local game data.

## 0. Prepare the source material

- Extract and cross-check the rules, setup, terrain effects, combat tables and
  scoring against the photos in [rules](../rules/). Store useful working
  material, such as source-linked rules notes and structured rule data, in
  the repository alongside the photos.
- Digitize the hex map, including terrain, roads, city and spaceport hexes, and
  map boundaries. The photographed control pad appears cropped; obtain a
  complete mapboard or control-pad image before claiming a faithful map. The
  first MVP uses a clearly labeled provisional map, with the user's approval.
- Record uncertain interpretations and resolve them before implementing the
  affected rules. In particular, the combat example on
  [page 5](../rules/IMG_20261219_175532.jpg) describes a roll of 3 at 4:1 as
  an elimination, while the
  [Terran attack table](../rules/IMG_20261219_181558.jpg) lists disruption.
  For the MVP, use the attack table as approved by the user.
- Create original interface art and counters rather than relying on the
  rulebook photos as game graphics.

## 1. Release Scenario One

Use the [introductory rules](../rules/IMG_20261219_175426.jpg), their
[continuation](../rules/IMG_20261219_175532.jpg), the
[scenario setup](../rules/IMG_20261219_180811.jpg), and both combat tables
and the terrain chart.

1. **Board and setup:** display a navigable hex map and unit stacks. Implement
   the scenario's forces and placement restrictions, including concealed
   Humanoid units, strongpoints, decoys and critical installations. Terran
   units enter from the southern edge in turn one.
2. **Turn and movement:** implement the Terran and Humanoid movement and
   close-combat phases, in order. Enforce individual movement, terrain and
   road costs, stacking limits and phase transitions; show legal choices and
   explain rejected actions.
3. **Combat:** allow players to choose and divide same-hex attacks, calculate
   odds and terrain modifiers, roll a die, and apply the appropriate attack
   table. Track disruption, stun, heavy damage, wounds and casualties, including
   when temporary effects expire.
4. **Hidden information and objectives:** reveal and re-conceal counters when
   the rules require it. Implement strongpoint protection and the conditions
   for destroying installations. Mask private information during handoffs and
   in logs and summaries.
5. **Completion and persistence:** enforce the 12-turn limit, compute points
   for damage, casualties and installations, and display the winner and a
   scoring breakdown. Support saving and resuming via exported game files;
   browser-local autosave may be added where supported.
6. **Computer opponent:** implement a local, rule-following opponent for either
   side, including setup, movement, combat and objectives. Base its decisions
   on information its side is entitled to know, not concealed enemy details.
   Start with simple heuristics and improve their play through testing.
7. **Verification:** test rulebook examples and edge cases for setup, movement,
   combat, hidden information, status recovery and scoring. Play complete
   games in hotseat and PvE with the human on each side. Check AI decisions
   for legality and hidden-information leaks, and confirm save/load and offline
   operation by opening the release HTML directly.

Scenario One is complete only when both modes can play from setup through the
final result without needing later-scenario rules or a web server.

## 2. Add scenarios incrementally

For each milestone, implement its specific setup, new rules, victory conditions
and computer-player behavior for either side. Add focused tests, play through
both modes, and rerun earlier scenario tests. Keep the original introductory
scenarios available as new rules are added.

| Milestone | Main additions |
| --- | --- |
| Scenario 2 | Arachnid forces, hidden complexes and tunnels, breaches, ranged combat, equipment and extended jumps. |
| Scenario 3 | Initial drop and scatter, Humanoid heavy weapons, and delayed-action charges. |
| Scenario 4 | Combat engineers, air cars, demolition, tunnel damage and repair. |
| Scenarios 5A and 5B | Retrieval boats and beacons, soft landings, casualty recovery and capture, tunnel construction, detection and nerve gas. |
| Scenario 6 | Nuclear effects, detailed subterranean movement and combat, brains, special talents and hidden breaches. |
| Scenario 7 | Variable complexes and demolition charges, prisoner rescue and engineer breaching. |
| Full-rules addenda | Apply the rulebook's later additions to earlier scenarios as distinct selectable variants; keep optional rules separately selectable. |

Later phases include actions that can interrupt the opponent's movement; their
interfaces and handoffs must preserve the relevant hidden information.

## Technical approach

- Keep the game state and rules engine independent of rendering and input.
  Represent maps, unit types, scenario setups, phases and victory rules as
  data where practical, without implementing future scenarios prematurely.
- Use a hex-coordinate model with explicit terrain, road connections and
  individual unit states. Apply actions through validated game-state
  transitions; inject deterministic dice rolls in tests.
- Give human and computer players access to the same legal-action interface.
  Supply the computer with its own side's view of the state so it cannot use
  information hidden by the rules.
- Maintain readable source files and produce a single HTML release with its
  scripts, styles and required assets embedded. Do not rely on runtime network
  requests, a local web server, or module loading that fails under `file://`.
- Test the rules engine and computer decisions separately from the interface,
  and perform browser checks on the bundled file, including both modes, offline
  play, handoffs and save/load.
