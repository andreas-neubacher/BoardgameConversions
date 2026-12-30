# Repository instructions

- When the user tells you to remember something, add it to this file.
- Save early and often: after each small, coherent step, update the current
  state and remaining todos in `plans/`, commit the step, and push it to
  `main` so a later session can recover if the Codespace stops.
- After each change, host the standalone HTML on a local port in the Codespace.
- Helper files, such as OCR text from the rulebook, may be added in appropriate
  repository subdirectories so they are available in future sessions.
- Before searching or navigating source code, consult
  [docs/source-code-overview.md](docs/source-code-overview.md) for the key files,
  symbols and common change routes. This file must also be updated whenever the code structure changes in significant ways.
- For any problems reported by the user, add a test when fixing them.
- If the user asks for a change in UX design, document that in requirements.
- If the user asks for a change in gameplay that deviates from the board game rules, update the resp. rules .md file, accompanying that rule with a note saying that it was changed from the board game.

## Mandatory implementation handoff

1. The premium parent session owns analysis, planning, review, verification
   and publishing. It must not write implementation code.
2. Before the first implementation edit, launch an autopilot coding
   sub-session using a low-cost, effective coding model (usually MAI Code 2 Flash or MAI Code 2 for harder tasks). This applies to
   direct requests, bug fixes, small changes and follow-ups, even without
   a formal plan. There is no size or tool-call threshold.
3. Give the sub-session the requirements, scope, acceptance criteria and
   validation commands. It owns the actual production changes, regression
   tests and related documentation. Delegating only tests, research or
   review does not satisfy this requirement. The coding sub-session performs
   the work directly; it must not recursively delegate it.
4. Review and verify the result. Return corrections to the coding sub-session
   rather than patching them in the parent. Report what was delegated and
   what was verified. Do not claim a specific model unless confirmed.
5. If the required handoff is unavailable, stop before editing and report the
   blocker. Never silently fall back to parent implementation. Only an explicit
   user instruction permitting direct implementation for that task overrides
   this rule. Standalone documentation and instruction edits may be made directly.
