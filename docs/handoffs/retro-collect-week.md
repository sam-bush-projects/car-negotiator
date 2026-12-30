---
spec: docs/specs/retro-collect-week.md
---

# retro-collect-week: handoff

## Plan

Reviewed 2026-12-30 by the main session. Each slice is a port of the template's PR for that slice, one `template-sync` issue each. The script and the tests stay the same as the template's, so later ports apply cleanly.

- **Slice 1** (AC-1 to AC-3): template PR #140.
- **Slice 2** (AC-4, AC-5): template PR #141. It changes `reviewRounds()` in `scripts/retro-collect.mjs`, with a fixture and AC-4 tests in `retro-collect.test.ts`. Add a pending row for AC-5 to `docs/setup.md`, with this repo's own expected values from the spec.

## Slices

| #   | State     | Branch                       | PR  |
| --- | --------- | ---------------------------- | --- |
| 1   | merged    | claude/project-thread-s24977 | #18 |
| 2   | in review | claude/project-thread-sr65nf |     |

## Next session

Start line: `Record AC-5 of docs/specs/retro-collect-week.md and close the spec`, in a new session from latest main, once slice 2's PR is merged.

Now: branch claude/project-thread-sr65nf, uncommitted none, last `pnpm check` passed, next action once slice 2's PR is merged: mark slice 2 merged, run AC-5 and record it in the spec, set the spec to `implemented` there and in the index, mark the `docs/setup.md` row done, move any lessons out of this file, then delete it.

Read: the spec, this file, the AC-5 row in `docs/setup.md`.

Lessons:

- AC-5 already looks right on real data: on 2026-12-30, before the merge, slice 2's collector gave the 9 PRs #1 to #9 with the rounds AC-5 expects. It still has to run on `main` after the merge.
- `1 round` (singular) shows `?`, as the spec's wording says. The template is checking it, so it is not changed only here.
