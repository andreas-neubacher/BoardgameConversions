# Victory and scoring rules

## Game end

- Resolve the entire action before checking immediate victory conditions. If a condition ends the game, stop before any further action or handoff.
- Otherwise, finish the final player segment of the last turn before evaluating the end-of-game conditions.

## Determining the winner

- For points, total each side's awards and penalties by category. The higher total wins. Apply the specified tie rule if totals are equal.
- For objectives, evaluate the stated conditions in priority order. Do not substitute point totals for unmet objectives.

## End-of-game UI

- Identify the winner and show either the decisive objective and relevant counts or both scores with category breakdowns and any tie decision.
- The game state must remain saveable and resumable until the result is accepted or a new game begins.
