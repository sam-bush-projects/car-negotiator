---
spec: docs/specs/price-check.md
---

# price-check: handoff

## Plan

Reviewed 2026-12-27 by the main session. Slice 1 was drafted before this repo had its harness, so the main session wrote the plan, the tests and the code. The later slices use the subagents.

| AC           | Test file                               | Source                                                                  |
| ------------ | --------------------------------------- | ----------------------------------------------------------------------- |
| AC-1, AC-2   | `packages/app/test/estimate.test.ts`    | `src/estimate.ts`                                                       |
| AC-3         | `packages/app/test/price-check.test.ts` | `src/marketcheck.ts`, `src/handler.ts`, `src/page.ts`                   |
| AC-4 to AC-7 | as the spec names                       | `src/handler.ts`, `src/page.ts`, `src/marketcheck.ts`                   |
| AC-8, AC-9   | `packages/app/test/budget.test.ts`      | a new budget module, stored in Cloudflare KV                            |
| AC-10        | live procedure                          | `src/worker.ts` and the deployment config, with no account or store IDs |

- Hybrids are found by `build.powertrain_type` (`HEV`), checked on real replies on 2026-12-27.
- AC-8 uses the `Quota-Remaining` header, so calls from other tools on the account count too.
- The Worker entry waits for slice 4, so the public page never exists without the monthly limit and the sign-in. It builds the search with `marketCheckSearch(() => env.MARKETCHECK_API_KEY.get())`.
- Before slice 3, check that MarketCheck's terms allow keeping results for 24 hours.

## Slices

| #   | State       | Branch                     | PR  |
| --- | ----------- | -------------------------- | --- |
| 1   | in review   | `feat/price-check-slice-1` |     |
| 2   | not started |                            |     |
| 3   | not started |                            |     |
| 4   | not started |                            |     |

## Next session

Start line: `Build slice 2 of docs/specs/price-check.md`, in a new session from latest main.

Now: branch `feat/price-check-slice-1`, uncommitted none, last `pnpm check` passed, next action open the PR once the harness is on main.

Read: the spec, `packages/app/AGENTS.md`.

Lessons: cloud threads start on Node 22; put Node 26 first on `PATH`.
