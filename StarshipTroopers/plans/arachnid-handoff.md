# Arachnid implementation handoff

Last updated: 2026-12-20.

## Current state

- The annotated tag `mvp-humanoid-newdesign` points to `e83a835`, the
  Humanoid MVP, and is pushed to origin. An earlier coding session became
  unavailable without leaving changes; its cause is unknown.
- A dormant engine foundation supports provisional complex and tunnel setup,
  authorized per-hex views, Engineer movement, breach reveal helpers and
  per-hex tunnel destruction/isolation, Engineer repair and construction,
  per-Brain population and Combat Brain destruction consequences, dormant
  Listening Device activation and repair/construction reports, and HNG effect
  resolution with public markers. Brain destruction causes and announcements,
  HNG delivery, persistent entry effects and marker rendering are not integrated.
  Device lifecycle, action restrictions and live gameplay integration remain
  incomplete; future-turn activation can snapshot geometry prematurely.
  Construction through
  destroyed tunnel hexes is conservatively blocked pending rule clarification.
  No Arachnid scenario is playable yet; breach triggers,
  Listening Device activation and observation updates still need integration.
  Segment endpoint counting is an explicitly documented interpretation that
  should be checked against further source evidence.
- The engine/AI suite passes 98 tests and the standalone build succeeds. The
  full browser suite passed 35 tests on the preceding foundation checkpoint.
- Core Arachnid rules were partially inventoried. Scenario Two, Four, Five-A,
  Five-B, Six and Seven setups, objectives and addenda are documented in
  `docs/rules-scenario-two.md`, `docs/rules-scenario-four.md` and
  `docs/rules-scenario-five-a.md`, `docs/rules-scenario-five-b.md` and
  `docs/rules-scenario-six.md` / `docs/rules-scenario-seven.md`; complete
  general-rule inventory and architecture still need work.
- A proposed Warrior/Worker movement increment was withdrawn during review:
  the advanced rules require authoritative underground occupancy, public
  tunnel markers, combat and disruption/trapping integration. Source-linked
  prerequisites are documented in `docs/rules-arachnid.md`; no such movement
  actions are implemented yet.

## Requirements and decisions

- Implement the entire Arachnid feature set and enable every Arachnid
  scenario, not merely the underground foundation.
- All scenarios use the complete rules rather than the incremental teaching
  sequence. Apply the scenario-specific addenda, including those on
  `rules/IMG_20261219_181031.jpg`.
- The existing provisional 14-by-14 battlefield cannot satisfy the Scenario
  Six requirement for Queens to be at least 24 hexes apart. Use a clearly
  labeled larger provisional map for Arachnid scenarios while preserving the
  Humanoid map and save compatibility; the available board photograph is
  cropped.
- Preserve hidden information throughout authorized engine views, AI, UI,
  previews, logs and hotseat handoffs. Do not expose incomplete scenarios as
  playable.

## Remaining work

- [ ] Complete the source-verified general rules inventory and revisit scenario
  details and addenda as integration exposes dependencies or ambiguity.
- [ ] Design the staged engine, privacy, interface and AI architecture.
- [ ] Document Arachnid rules and scenario details in the applicable
  `docs/rules-*.md` files, with source references.
- [ ] Complete the provisional battlefield, secret complex setup, tunnel
  geometry and authorized views; the dormant foundation is only a first step.
- [ ] Implement the complete Arachnid turn sequence, movement, combat,
  underground interactions, engineering, demolition and equipment.
- [ ] Implement all Arachnid scenarios, forces, setup and objectives.
- [ ] Implement the interface, privacy handoffs and legal AI for both sides.
- [ ] Verify all scenarios and play modes, hidden-information invariance,
  save/load, offline browser behavior and existing Humanoid scenarios.
- [ ] Rebuild and host the standalone HTML, review changes, and publish each
  small coherent increment to `main`.

## Resume

Read `AGENTS.md` and `docs/source-code-overview.md` first. Check `git status`,
the latest commits and any surviving coding session before resuming; preserve
other people's changes. Review and test each coding increment, update this
handoff with its actual state and remaining work, then commit and push it.
Do not treat an interrupted or unreviewed coding session as completed work.
