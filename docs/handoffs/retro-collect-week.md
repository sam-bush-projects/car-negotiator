---
spec: docs/specs/retro-collect-week.md
---

# retro-collect-week: handoff

## Plan

Reviewed 2026-12-30 by the main session. Each slice is a port of the template's PR for that slice, one `template-sync` issue each. The script and the tests stay the same as the template's, so later ports apply cleanly.

- **Slice 1** (AC-1 to AC-3): template PR #140.
- **Slice 2** (AC-4, AC-5): the template's next PR for this spec. It changes `reviewRounds()` in `scripts/retro-collect.mjs`, with a fixture and AC-4 tests in `retro-collect.test.ts`. Add a pending row for AC-5 to `docs/setup.md`, with this repo's own expected values from the spec.

## Slices

| #   | State       | Branch                       | PR  |
| --- | ----------- | ---------------------------- | --- |
| 1   | in review   | claude/project-thread-s24977 |     |
| 2   | not started |                              |     |

## Next session

Start line: `Build slice 2 of docs/specs/retro-collect-week.md`, in a new session from latest main, once the template has merged its slice 2.

Now: branch claude/project-thread-s24977, uncommitted none, last `pnpm check` passed, next action port the template's slice 2 with `port-template` (mark slice 1 merged first). After its merge, run AC-5 and record it in the spec, set the spec to `implemented` there and in the index, move any lessons out of this file, then delete it.

Read: the spec, this file, `.claude/skills/port-template/SKILL.md`.

Lessons:

- The first half of AC-5 already works on real data: on 2026-12-30 slice 1's collector gave the 9 PRs #1 to #9. It showed `?` for #1, #2 and #3, whose descriptions say `not run`; slice 2 makes that 0.
