# Arachnid foundation (provisional)

## Verified rule scope

This document records only the rules implemented by the first Arachnid
rules-engine increment. No Arachnid scenario is exposed as playable yet.

Sources are photographs of the supplied rulebook:

- Circular seven-cell complex geometry: **Scenario Two, section II.B**,
  page 5, [`rules/IMG_20261219_175532.jpg`](../rules/IMG_20261219_175532.jpg)
  (bottom).
- Linear complexes and their unrestricted cell ordering:
  **Scenario Seven, section VII.B.1**, page 13,
  [`rules/IMG_20261219_180622.jpg`](../rules/IMG_20261219_180622.jpg).
- Combat Brain tunnel ownership and construction geometry: **Scenario Two,
  section II.B.3**, page 6,
  [`rules/IMG_20261219_175716.jpg`](../rules/IMG_20261219_175716.jpg).
- Engineer tunnel movement and breach creation: **Scenario Two,
  sections II.C.1--4 and II.D.1--4**, page 6,
  [`rules/IMG_20261219_175716.jpg`](../rules/IMG_20261219_175716.jpg).
- Secret complex placement is described in **Scenario Two, section II.B**,
  page 5, and hidden underground state around breaches in **Scenario Six,
  section VI.H**, page 13:
  [`rules/IMG_20261219_175532.jpg`](../rules/IMG_20261219_175532.jpg) and
  [`rules/IMG_20261219_180622.jpg`](../rules/IMG_20261219_180622.jpg).

## Implemented foundation

- A complex has seven cells: one Queen, one Master Brain and five Combat
  Brains. Circular geometry preserves the source diagram; linear cells may
  occur in any ordering.
- Every tunnel system is owned by one Combat Brain cell. Its one primary
  segment is ten hexes long. Secondary construction permits any subset of one
  five-hex segment and two three-hex segments.
- A secondary segment must intersect an existing segment owned by the same
  Combat Brain. The intersection may be anywhere on either straight segment,
  but a secondary must not start, end or pass through the parent Combat Brain.
- Tunnel paths are straight axial hex rows. Tunnels of different Combat Brain
  systems cannot intersect, including shared endpoints. Tunnels cannot cross
  another complex cell.
- The initial procedural map is explicitly provisional and larger than the
  14-by-14 Humanoid map. This is an engineering decision for future work, not
  a quoted board-game rule or a published Scenario Seven map.
- Terran views accept per-hex authorization and expose only a deduplicated,
  coordinate-sorted set, with no cell role, identifier, layout, segment
  identity, ownership or construction order. Arachnid views receive the
  complete setup.
- Engineers are established in intact tunnel hexes under a parent Combat Brain,
  at most one per Brain; they may never enter the Brain cell. Underground
  movement begins from the Engineer's actual tunnel position and can remain
  on a still-intact disconnected fragment after damage, but cannot cross a
  destroyed connector or enter another Brain's system.
- A breach can be created only while its Engineer occupies an intact tunnel
  hex, never its Brain cell, and duplicate breaches are rejected. Creation may
  request immediate disclosure or retain concealment. The public breach marker
  discloses only its map coordinate; the Engineer's position and tunnel/Brain
  ownership remain private. A concealed breach must be disclosed when a
  functional Terran enters/passes the hex, an Arachnid unit enters/exits, or
  a live Special Talent with valid coordinates is within ten hexes. Gameplay
  event callbacks are not yet integrated, so the engine exposes reveal helpers
  but cannot guarantee automatic disclosure in a live scenario.
- A Terran HE demolition detonation destroys tunnel hexes in the detonation
  hex individually, not the entire segment. Brain and Queen cells are unaffected
  by HE demolition, units in the destroyed tunnel hex are destroyed, and a
  breach in that hex is removed: **Scenario Four, IV.B.3 and IV.E**, page 9,
  [`rules/IMG_20261219_180115.jpg`](../rules/IMG_20261219_180115.jpg).
- Engineers cannot move into or through destroyed tunnel hexes. A same-system
  intersection is one physical hex, so its destruction disconnects every
  segment that shares it; intact fragments remain usable from the fragment on
  which an Engineer is already located. Parent-connectivity and isolation are
  therefore computed per hex rather than from whole-segment flags:
  **IV.E and IV.E.1--3**, page 10,
  [`rules/IMG_20261219_180314.jpg`](../rules/IMG_20261219_180314.jpg).
- Destroyed tunnels cease to exist for current Listening Device detection:
  **V.H.5.d**, page 11,
  [`rules/IMG_20261219_180432.jpg`](../rules/IMG_20261219_180432.jpg).
  This is not a rule to erase previously observed information. Terran player
  views remain authorization/observation based until an explicit observation
  update is implemented, so unseen destruction does not alter a view.

- Ground Listening Devices have a four-hex detection radius. If any tunnel is
  in range, the authoritative result exposes only the nearest tunnel distance
  from the same hex through four, or no detection; it does not disclose
  direction, count, ownership, cell identity or layout: **V.H.5.a**, page 11,
  [`rules/IMG_20261219_180432.jpg`](../rules/IMG_20261219_180432.jpg).
  The helper intentionally excludes activation, carrying, unit eligibility,
  authorization state and phase/event integration.

- Tunnel repair is implemented as an explicit Arachnid special-function
  phase action. Each Engineer may repair at most one destroyed hex per turn.
  At the start of that phase the Engineer must occupy an intact tunnel hex
  connected and adjacent to a destroyed hex in the same parent system. The
  repair completes at phase end and is usable after completion, including in
  the same turn. **IV.E.2**, page 10,
  [`rules/IMG_20261219_180314.jpg`](../rules/IMG_20261219_180314.jpg).
- Repair and breaching are mutually exclusive for that same Engineer during
  the turn, as stated by IV.E.2.d. A different Engineer can independently
  perform its own special action.
- During the Arachnid special function phase, an Engineer may construct one
  new straight segment of one or two hexes from its intact occupied tunnel
  hex. The extension must use new hexes, cannot connect a foreign system or
  enter a Brain/Queen cell, and becomes immediately usable after the special
  phase in that turn. Repair and construction are mutually exclusive for the
  same Engineer/action phase; the source does not impose the repair/breach
  restriction on construction versus breaching: **V.G.1--6**, page 10,
  [`rules/IMG_20261219_180314.jpg`](../rules/IMG_20261219_180314.jpg),
  and **V.G.7**, page 11,
  [`rules/IMG_20261219_180432.jpg`](../rules/IMG_20261219_180432.jpg).
- Newly constructed tunnels participate in same-phase V.H.6 notifications
  because the rule requires the Arachnid to report proximity for new
  construction relevant to the detection report. Broader live event/UI
  integration remains unimplemented, so construction itself never alters a
  Terran player view until a separate authorized observation occurs:
  **V.H.6**, page 11,
  [`rules/IMG_20261219_180432.jpg`](../rules/IMG_20261219_180432.jpg).
- Ground Listening activation is available only as an explicitly authorized
  dormant action. It requires a live, functional, unstunned on-map M.I. unit
  carrying one LD, at most once for that unit and turn. The observation
  contains only the nearest distance, or no detection: **V.H.1--5**, page 11,
  [`rules/IMG_20261219_180432.jpg`](../rules/IMG_20261219_180432.jpg).
- Activated devices monitor repair/construction only for V.H.6 notifications:
  the report is the proximity of that particular repaired hex or newly built
  segment, not a generic nearest-distance report that could be dominated by a
  nearer preexisting tunnel. It exposes no direction, count or Brain identity.
- LD activation and same-phase repair/construction notification helpers are
  implemented; live LD carrying/transfer, SW&E inventory, UI and broader event
  integration remain unimplemented. The activation authorization object is
  caller-supplied metadata, not independent identity proof; callers must not
  treat it as a security boundary. Because the dormant subsystem has no global
  game calendar, callers may activate a future-turn device and thereby snapshot
  its geometry early; its report is still matched only to that recorded turn.
  Live turn/phase ordering, automatic device deactivation, and no-move,
  no-attack or other SW&E restrictions during activation are not yet enforced.
- Construction through a previously destroyed tunnel coordinate is
  conservatively rejected until the hex is repaired. This preserves the
  implemented damage model and avoids claiming a new segment at a coordinate
  whose wreckage/reuse semantics are not resolved here.
- The future HNG “wreckage/unrepairable” distinction remains tracked as
  unavailable. No unsupported restriction or
  casualty is inferred from that unimplemented system.

## Combat population foundation

- The basic arrangement places **five Warriors, five Workers, one Heavy Weapon
  and one Engineer** in each Combat Brain cell. Ownership is by individual
  Brain: **II.B.2**, page 6,
  [`rules/IMG_20261219_175716.jpg`](../rules/IMG_20261219_175716.jpg).
- `addArachnidPopulation()` accepts explicit counts per Brain; scenario pools
  and addenda remain the caller's responsibility.
- Population entries have unique IDs and fixed parent Brain ownership. Terran
  views omit them. Actual location updates, movement authorization, public
  TUNNEL visibility and automatic combat integration remain unimplemented.
- Terran HE demolition destroys Arachnid units occupying the tunnel in the
  detonation hex, but not Brain or Queen cells: **IV.B.3**, page 9,
  [`rules/IMG_20261219_180115.jpg`](../rules/IMG_20261219_180115.jpg).
  The foundation kills only recorded tunnel occupants, not Brain or surface
  occupants.
- Nuclear damage, movement, attacks, public underground markers and
  scenario/UI/AI occupancy rules remain pending.
- Destroying a Combat Brain removes all Warrior, Worker and Heavy Weapon units
  belonging to that Brain regardless of Brain/tunnel/surface location. Queen or
  Master Brain destruction does not trigger this population consequence:
  **VI.F.1--4**, page 12,
  [`rules/IMG_20261219_180537.jpg`](../rules/IMG_20261219_180537.jpg).
- `resolveCombatBrainDestruction()` is an authoritative, idempotent
  consequence helper. It accepts no cause and does not implement MI attack,
  nuclear/HE demolition, HNG, capture, announcement or turn integration.
- Activation/delivery and later HNG lifecycle are not implemented; V.I.5
  effect resolution is implemented below without extrapolating HNG limits onto
  VI.F.3's ordinary Combat Brain destruction rule.
- `resolveActivatedHng()` implements only authoritative V.I.5 effect
  resolution for already-activated gas at a valid intact tunnel hex. Normal
  gas kills underground Warrior/Worker population and Engineers in that hex;
  surface, Brain-cell and Heavy Weapon population are excluded. At the primary
  tunnel hex adjacent to and connected with its parent Combat Brain, V.I.5.c
  additionally destroys that Brain and all population and the Engineer owned by
  that Brain, regardless of location. **V.I.5.a--c**, page 11,
  [`rules/IMG_20261219_180432.jpg`](../rules/IMG_20261219_180432.jpg).
- V.I.4 requires a public HNG counter in every activated hex. Terran views
  expose only these coordinates; UI rendering remains unimplemented.
- Activated HNG is recorded by tunnel coordinate and repeat resolution returns
  no newly killed IDs. This helper does not implement inventory, delivery,
  activation timing, H.E./HNG wreckage interaction, future entry/movement
  effects, Arachnid demolition removal, UI or announcements. Apart from the
  public HNG coordinate, hidden Terran state remains unchanged.

## Warrior/Worker tunnel movement — documented prerequisites, not implemented

This subsystem is intentionally not implemented. The source dependencies cannot
be represented safely by the current engine's hidden tunnel foundation:

- **II.D.4--5, page 6** permits units from the parent Brain to reach a newly
  placed or existing breach during the Arachnid special function phase at no
  movement cost and to move normally on the surface that turn. It separately
  prohibits both emergence and re-entry in the same turn, in either order;
  surface units must be at the breach at the start of the Arachnid segment,
  or the breach must be newly created under them, before entering.
  [`rules/IMG_20261219_175716.jpg`](../rules/IMG_20261219_175716.jpg).
- **VI.C.1--2, page 12** requires units ending subterranean movement to be placed
  on the mapboard with a TUNNEL marker. Friendly movement stops on entering a
  subterranean hex containing functional enemy units. Thus the current private
  observation-only tunnel state is insufficient to model authoritative
  occupied underground hexes. [`rules/IMG_20261219_180537.jpg`](../rules/IMG_20261219_180537.jpg).
- **VI.C.5 and VI.E.2.a/5--6, page 12** allow units to remain in tunnels
  under specific circumstances, including attack, disruption by Terran
  attacks, or trapping by demolition. Warriors alone may initiate Arachnid
  tunnel combat; movement from Brain/tunnel/breach locations to initiate
  an attack is permitted.
  Implementation requires underground occupancy, attack initiation, close
  combat, disruption and trapped-state transitions. [`rules/IMG_20261219_180537.jpg`](../rules/IMG_20261219_180537.jpg).
- HE demolition destroys Arachnid tunnels and any Arachnid unit occupying the
  detonation tunnel hex, while destroying the breach there: **IV.B.3,
  page 9**, [`rules/IMG_20261219_180115.jpg`](../rules/IMG_20261219_180115.jpg).
- A breach entered/exited by Arachnid units is disclosed under **VI.H.1.b,
  page 13**. [`rules/IMG_20261219_180622.jpg`](../rules/IMG_20261219_180622.jpg).

Required prerequisites before production work resumes are: authoritative
underground occupancy with public TUNNEL markers; Warrior-only attack
initiation and close-combat integration; disrupted/trapped/unit-damage state;
same-turn segment-start tracking for surface re-entry; and casualty processing
for Engineers, Warriors and Workers in a destroyed tunnel hex. No Worker/Warrior
movement action or scenario/UI/AI integration is exported.

## Segment length interpretation

The secondary examples show a row of tunnel hexes: the engine stores a
five-hex secondary as five coordinates (four adjacent steps) and a three-hex
secondary as three coordinates. A primary is distinguished by II.B.3.a's
attachment to the parent Brain cell: the Brain is not itself a tunnel hex, so
a ten-hex primary stores eleven coordinates including that construction
anchor. The photographs do not explicitly define endpoint counting in text;
this interpretation follows the depicted straight rows and keeps the parent
cell outside the tunnel-hex count.

## Deliberately excluded

Playable scenarios, Alien unit production and placement, surface tunnel
movement, combat sequencing, NUC charts, demo charges and Scenario Seven
victory are not implemented. Those systems require separate source-backed
increments.
