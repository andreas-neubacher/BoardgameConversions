# Combat and damage rules

## Close combat

- Close combat occurs between opposing units in the same hex.
- Attacks are optional and may be divided between eligible units.
- Selected attackers must all belong to the active side and be eligible to attack.
- Selected defenders must belong to the opposing side and be in the selected hex.
- Workers and dedicated heavy weapons cannot initiate close combat. Neither can stunned, heavily damaged, wounded or killed units. Equipped Terrans can still attack after [ranged fire](rules-ranged.md).
- A unit cannot attack or defend more than once in the same attack segment as enforced by the engine.
- A stunned or disrupted defender remains eligible for another attack until it has already been selected as a defender in that segment. Stun is not by itself an immunity to attack.

## Odds and terrain modifiers

1. Add the selected attackers' attack strengths.
2. Add the selected defenders' defense strengths.
3. Find the odds column from the ratio of attack to defense.
4. The minimum supported column is 1:3.
5. Apply the applicable hex terrain modifier to the die result row.
6. Roll one die and read the applicable side's attack table.

Subtract one from the die roll for Terran attacks in city or rough hexes and Humanoid attacks in city hexes. Show the selected odds and modifier before rolling.

## Attack tables

- Terran attacks use the [Terran attack table](../rules/IMG_20261219_181558.jpg).
- Humanoid attacks use the [Alien attack table](../rules/IMG_20261219_181647.jpg).
- The MVP uses the printed tables as the controlling source.
- The combat example on [page 5](../rules/IMG_20261219_175532.jpg) differs from the Terran table for a roll of 3 at 4:1. The implementation uses the table result, currently recorded as disrupted.

## Damage states

Terran and Alien table results may produce:

- Miss
- Disrupted or stunned
- Light damage
- Heavy damage
- Wounded
- Killed or eliminated

Results and status persistence must follow the active table and unit type. A more severe existing state is not downgraded by a later result.

## Strongpoint combat

- Protected units in a strongpoint must be attacked together.
- Sheltered units use a combined strongpoint defense of 9 in the MVP rules engine.
- Sheltered units cannot be divided from the protected garrison during an attack.
- If the protected garrison is eliminated, the strongpoint is destroyed.

## Source

- [Introductory rules, page 4](../rules/IMG_20261219_175426.jpg)
- [Rules continuation and combat example](../rules/IMG_20261219_175532.jpg)
