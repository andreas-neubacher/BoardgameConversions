# Battlefield UX review

[Development plan](plan.md) | [Product requirements](../docs/requirements.md)

Make the battlefield the primary place to issue orders. Use the roster to
find units and the inspector to answer questions about the selected location.
Players should spend their time choosing a tactic, not finding counters or
reselecting a unit after inspecting a target.

Keep automatic pathfinding, reachable-area highlighting, terrain graphics,
suggested deployment, squad organization, combat previews and automatic
selection when there is only one choice. Preserve hotseat privacy and the
distinction between public and concealed information.

## What happens today

In Chromium, at the start of Terran movement against the computer, the
following unit cards were fully visible without scrolling. Scenario Three
shows one squad of nine at a time, out of 54 Terran counters.

| Viewport | Scenario One | Scenario Three, active squad |
| --- | ---: | ---: |
| 1366 x 768 | 4 of 9 | 0 of 9 |
| 1920 x 1080 | 8 of 9 | 4 of 9 |

The bottom status row was below the viewport in all four cases. At 1366 x 768,
southern entry hex 7,14 began at approximately y=774, entirely off screen.
The first movement task can require scrolling before the first order.

Two interactions blocked otherwise straightforward orders in browser checks:

1. **Friendly stacking.** In Scenario One, enter a Command unit at 7,14.
   Select an off-board Scout and click that same green legal destination.
   The Command unit becomes selected instead of the Scout entering.
2. **Ranged targeting.** In a Scenario Three test position, select a Heavy
   Beam at 7,7 and click an enemy Scout at 8,7. The engine previews 3:1,
   but changing hex clears the weapon selection. The panel lists weapons
   and defenders only from the same hex.

The [input and rendering code](../src/ui.js) also shows why stacks are hard
to read: counters are 22 SVG units wide but offset horizontally by only 5.
Later counters can cover earlier counts. One member with a condition supplies
the status of the whole group. A player cannot reliably tell how many units
are ready without inspecting them.

## A. Improvements within the current layout

### 1. Make movement predictable

Give a legal move priority over automatic reselection. Distinguish clicking
the destination hex from explicitly selecting another unit in the roster or
stack picker.

| Situation | Result |
| --- | --- |
| No selection, one eligible friendly unit | Select it |
| No selection, several eligible units | Open a compact picker at the stack |
| Unit selected, legal destination, occupied or empty | Move there using the previewed route |
| Explicitly select another friendly unit | Switch units under the movement rules |
| Inspect an opponent | Show public information without losing the order |
| Escape or right-click | Cancel the pending selection, not committed movement |

On hover or keyboard focus, draw the path and show cost and remaining MP,
for example `Cost 3 MP / 5 MP left`. Explain illegal destinations without
requiring a failed move. Keep ordinary legal moves free of confirmation dialogs.
Selecting a moved card should inspect it, not undo it. Give Undo its own control.

Offer **Auto-select next** for repetitive placement and movement. Advance
within the squad when a move is complete, not after every intermediate stop.
Allow the player to continue with remaining MP or explicitly hold position.
Respect [movement and stacking limits](../docs/rules-movement.md).

| Proposed shortcut | Action |
| --- | --- |
| Space / Shift+Space | Next / previous eligible unit |
| S | Skip or hold position |
| Esc | Cancel selection |
| U | Undo an eligible move |
| F | Locate the selected unit |
| 1 through 6 | Select squad A through F |

Keep visible controls for these actions and preserve normal keyboard
activation of focused controls.

### 2. Keep the weapon selected while choosing a target

Aim for **weapon, target, roll**. List eligible weapons independently of the
inspected hex. Keep selected weapons pinned when changing targets, including
when combining eligible attackers. Choose an unambiguous defender automatically;
offer an explicit choice for multiple targets in a hex.

```text
RANGED ATTACK
Heavy Beam   07,07     ATK 9   Range 6
Scout A2     08,07     DFN 3   Distance 1
Odds 3:1                [Roll attack]
```

Show range, eligible targets and the line of sight to the hovered target.
Explain blocked shots and friendly occupancy. Check each weapon's range and
line of sight from its own origin, not just the first origin and longest
range. Reconcile eligibility, preview and resolution with the
[surface ranged rules](../docs/rules-ranged.md) before relying on highlights.
Do not reveal concealed values through odds or explanations.

### 3. Make stacks readable at a glance

Reserve consistent positions for each faction. Keep faction colors stable
when players change sides. Overlap counter edges only, never counts. Use
type pictograms and counts, not extra coordinate or faction labels on the map.

```text
One type       Mixed friendly types      Contested hex
+-------+      +----------------+         +----------------+
|  ◆ 3  |      |  ▲1  ◆2  ▰3    |         |  ▲1  ◆2  ▰3    |  blue
+-------+      +----------------+         |  ⬟2      ?3    |  red
                                          +----------------+
```

If the symbols cannot fit, show one readable total per side plus a stack
indicator. Expand on hover, focus or tap. Never imply an unknown enemy
composition by allocating space for hidden types.

Use separate visual cues for independent facts:

| Information | Cue |
| --- | --- |
| Faction, type, quantity | Stable background, pictogram, readable count |
| Selected | Bright outer halo independent of the counter border |
| Moved | Dotted border |
| Damage | Red border or corner marker without changing faction color |
| Stun, protection, concealment | Lightning, shield, question mark |
| Remaining actions | Readiness dots or a compact fraction for friendly stacks |

For four Marauders with two ready, one moved and one stunned, show `2/4`
available in movement and the full breakdown in the inspector. Recalculate
readiness by phase: moving does not necessarily prevent attacking, and a
worker that can move cannot initiate close combat. Never apply a single
member's condition to the entire stack.

### 4. Connect the inspector, roster and map

Keep a fixed-height inspector. Show the viewer's forces first and name both
factions. Separate temporary hover information from a pinned selection.
Provide selectable rows for individual friendly units, including units from
different squads in the same hex.

```text
HEX 07,14                                  CITY
Entry cost 3 MP     Connected road 1 MP
YOUR FORCES (Terran)                          4
Command   A1      8 MP                    Ready
Scout     A2      5 MP                    Ready
Marauder  A3      0 MP                    Moved
Marauder  B4        --                  Stunned
OPPONENT (Humanoid)                           3
Warrior x1               Concealed x2
2 units available to move
```

This is an illustrative layout, not a fixed terrain or force assignment.
Report applicable terrain effects, protection and combat eligibility.
Keep the selected unit and its origin visible when previewing a destination.

- Hover or focus a roster entry to highlight its hex. Selecting the entry
  reveals its location. Offer a separate center-on-unit action.
- Hover a hex to highlight matching entries and squad tabs. Selecting the
  stack reveals its members without requiring a search through six tabs.
- Hover a squad tab to highlight the squad. Show readiness as `A 4/9`,
  `B 7/9`, `C 0/9`, with a separate marker for squads in the inspected hex.
- Put shared stats in group headings. Show equipment only once, location
  and remaining MP per row, and full details only for the selected unit.

```text
[All 54] [Ready 31] [Moved 18] [Disabled 5]
MARAUDERS                          ATK / DFN / MV
A3    HE      07,14      8 MP      Ready
A4    DAP     08,12      0 MP      Moved
A5    DAR     09,11      6 MP      Ready
A6    HE      07,14        --      Stunned
```

During combat, use filters such as Can attack, Engaged and Already attacked.
Emphasize remaining actions without making unavailable units impossible to find.

### 5. Fit the play area and show phase progress

```text
Scenario III | Turn 3/10 | Terran movement | [Finish movement] [Menu]
31 ready     | 18 moved  | 5 disabled      | [Next available unit]
+------------------------------------------+------------------------+
|                                          | Fixed hex inspector    |
|                                          | Selected unit          |
|              Battlefield                 | Squads A through F     |
|                                          | Scrollable roster      |
+------------------------------------------+------------------------+
Terrain and status legend | Last action | Undo
```

Combine the masthead and operation bar, collapse the provisional-map notice
after initial display, and move secondary actions into a menu. Fit the entire
board at default desktop zoom. Scroll the roster and inspector internally,
not the page. Keep important instructions available on focus as well as hover.
Replace the obsolete T/H legend with actual counter examples. Read the turn
limit from the scenario: Scenario Three ends at 10, not the displayed 12.

Show remaining engagements and a **Next engagement** action in combat.
Make unfinished mandatory tasks explicit. Warn about abandoned meaningful
actions at phase boundaries rather than confirming every routine order.

## B. Larger redesign for later scenarios

### Section B implementation status

The surface-only implementation now keeps acting units, targets and hex
inspection in separate UI state across hover, clicks, phase transitions and
hotseat handoffs. It also includes tactical zoom controls and public movement,
engagement, range/LOS, readiness, objective, squad and damage overlays. Group
orders are previewed only for compatible units of the same side and type; they
show an explicit individual move sequence and require confirmation.

Underground, tunnel, Combined and subterranean construction controls remain
deferred. They are not authorized for the current surface-only rules engine or
player view, and no hidden-tunnel or speculative Arachnid mechanics are
represented.

### 1. Separate force management, map orders and inspection

```text
Scenario | Turn | Side | Phase                              [End phase]
+---------------+---------------------------------+---------------------+
| Forces        | Surface  Underground  Combined   | Inspected location  |
| Readiness     |                                 | Surface contents    |
| Groups        |          Battlefield            | Underground contents|
| Units         |                                 | Known connections   |
| Casualties    |                                 | Contextual orders   |
+---------------+---------------------------------+---------------------+
Selected unit | Layer | MP | Next unit | Undo | Log
```

Collapse the left roster on smaller displays. Keep the map dominant and use
the right panel for the current location, action preview and resolution.
Show only controls relevant to the scenario and permitted by the rules.

### 2. Separate the acting units from the inspected location

Represent an order with actors, origin(s), active action, target, layer and
preview. Track what the player is inspecting independently. A player should
be able to inspect terrain or another stack without discarding a shot.

| Example | Actor | Origin | Target | Preview |
| --- | --- | --- | --- | --- |
| Ranged fire | Heavy Beam | Surface 7,7 | Surface 8,7 | Range, line of sight, odds |
| Possible future construction | Worker | Underground 7,7 | Underground 8,7 | Eligibility and cost |

Use the same approach for drops, movement, breaches and interruptible actions.
Keep validation in the rules engine. Future examples here illustrate interface
needs, not approved Arachnid rules.

### 3. Give surface and underground locations distinct views

- **Surface:** terrain, surface forces and only known entrances, breaches
  and other public markers.
- **Underground:** authorized tunnel connections, junctions, construction
  and units. Use subdued surface landmarks for orientation where permitted.
  Distinguish tunnels from roads by line style and geometry as well as color.
- **Combined:** optional analysis view with translucent known connections,
  separate stack indicators for each layer and highlighted vertical links.
  Avoid drawing every underground counter over the normal board.

Switch layers in one action without changing zoom, map position or inspected
coordinates. Preserve selections and pending orders where legal. For example:

```text
HEX 12,08                                      ROUGH
SURFACE       Marauder A3 ready / A4 moved
Known feature Breach
UNDERGROUND   Warriors x3 / Workers x2
Connections   NE / E / SW
ORDERS        [Move] [Other legal actions]
```

Show this combined detail only to a viewer entitled to it. Generate the
entire presentation from that player's [authorized view](../src/engine.js).
Hidden tunnels must not affect spacing, empty sections, totals, disabled
controls, highlights, tooltips or path previews in ways that disclose them.
Clear private selections, overlays and previews during hotseat handoffs.

### 4. Adjust detail with zoom and orders

At strategic zoom show faction concentrations and objectives. At tactical
zoom show composition and readiness. At detailed zoom expose individual
counters. Zoom around the pointer and offer Fit battlefield, Fit squad,
Center selected unit and Return to previous view.

Activate overlays automatically for movement costs, remaining engagements,
range and line of sight. Offer optional overlays for readiness, objectives,
squads, damage, known tunnel networks and connections. Do not require an
extra toggle before every order.

### 5. Support group orders only where legal

Select a stack, squad or type, and allow adding or removing individual units.
Show common reachable destinations. Preserve each unit's cost, activation
order, stacking limits and possible interruptions. If simultaneous movement
is not permitted, preview a sequence of legal individual moves and identify
exceptions before committing. Never silently leave a unit behind.

## Success measures

These are proposed targets, not measured improvements. Count from an idle
selection unless stated otherwise. Also record pointer travel, scrolling,
visual searches and accidental reselections.

| Task | Target |
| --- | --- |
| Inspect a visible hex or locate a roster unit by hover | 0 clicks |
| Identify visible stack totals by side and friendly readiness | 0 clicks |
| Read selected unit's remaining MP | 0 additional clicks |
| Move one unit, including onto a legal friendly stack | 2 clicks |
| Move the next automatically selected unit | 1 click |
| Select a specific member of a stack | At most 2 clicks |
| Resolve unambiguous close combat | 2 clicks |
| Resolve straightforward ranged combat | 3 clicks |
| Switch map layer | 1 click |
| See the full default board at both tested desktop sizes | No page scrolling |

Illustrative click budgets assume one destination per unit, no interruptions
and no phase transitions. Auto-advance reduces two clicks per unit to one
initial selection plus one click per destination. Squad drops below include
selecting a direction and confirming each drop.

| Task | Individual selection | Proposed |
| --- | ---: | ---: |
| Move 9 units | 18 | 10 |
| Move 54 units | 108 | 55 |
| Place 18 counters manually | 36 | 19 |
| Deploy six squads | 24 | 19 |
| Move six compatible units from one stack | 12 | 2-3 with group orders |
| Move nine compatible squad members | 18 | 2-3 with group orders |
| Move four chosen attackers to a common engagement | 8 | 3-5 with group orders |

## Recommended sequence

1. **Reliability:** fix occupied destinations, ranged selection, inspection
   versus undo, misleading labels and desktop fit. Repeat both browser
   reproductions and viewport checks.
2. **Readability:** improve stacks, phase-specific status, roster navigation,
   squad counts and next-unit or next-engagement controls. Test mixed-status,
   mixed-faction and concealed stacks from both sides.
3. **Interaction model:** separate actors, inspection and targets. Introduce
   contextual orders, zoom, overlays and legally compatible group selection.
4. **Underground scenarios:** add layer-aware orders, inspection and map
   views only as their rules are verified. Compare views with different hidden
   networks but identical public information, including across handoffs.
