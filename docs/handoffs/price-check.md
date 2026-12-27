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

Slice 2 ships in two PRs, because together they pass the 600-line cap. What gets built is the same:

- Part 1: AC-5 and AC-6 (`src/form.ts`, the 400 and 502 pages, the time limit).
- Part 2: AC-4 and AC-7, and the rest of the "Fix in slice 2" list below. It starts from main after part 1 merges.

Slice 2 detail, reviewed 2026-12-27 by the main session:

- `src/form.ts` (new) reads and checks the form. Make, model and trim can't be blank. Year is 4 digits, mileage a whole number of 0 or more (blank is refused, `45,141` is fine), ZIP code 5 digits. An asking price that is not a number still counts as not given (AC-3).
- AC-5: any problem gives a 400 with the form again, one message per bad field that starts with the field's label, and what the buyer typed kept and escaped. MarketCheck is not called.
- AC-4: the handler takes the cars from `similarCars` when `estimatePrice` returns null. The page shows "Too few similar cars for an estimate", the table if there are any cars, and no estimate or gap. The status stays 200.
- AC-6: `marketCheckSearch(getApiKey, fetcher, timeoutMs = 10_000)` passes `fetcher` an `AbortSignal`; the limit covers reading the reply too. Every failure (key, network, timeout, status, unreadable reply) becomes an error whose message is fixed text, with no `cause`, URL or reply text. The handler catches any rejection, logs one fixed line with `console.error`, and shows a 502 "could not get listings" page.
- AC-7: `Listing` gains `priceIncludesFees` and `cleanTitle`, true only when `price_includes_fees` and `carfax_clean_title` are exactly `true`. A Notes column says "Price may not include dealer fees" and "Clean title not shown".
- Cut-off: `SearchResult` gains `returned`, the raw row count. The message is "MarketCheck found 80 listings. Only the first 50 were searched." It shows on the too-few page too. The AC-3 test that expects the old words changes with it.
- `toListing` checks every field's type: numbers must be finite numbers, texts must be strings. The 60-mile radius moves to `src/estimate.ts`, and the search and the page both import it.
- Extra tests: blank mileage is refused, a `javascript:` link stays plain text, `rows` is 50 and `append_api_key` is `false`.

## Slices

| #   | State       | Branch                         | PR  |
| --- | ----------- | ------------------------------ | --- |
| 1   | merged      | `feat/price-check-slice-1`     | #4  |
| 2   | in review   | `claude/project-thread-tv46aj` |     |
| 3   | not started |                                |     |
| 4   | not started |                                |     |

## Next session

Start line: `Build slice 2 of docs/specs/price-check.md`, part 2 only, in a new session from latest main.

Now: branch `claude/project-thread-tv46aj`, uncommitted none, last `pnpm check` passed, next action merge the part 1 PR, then build part 2.

Read: the spec, `packages/app/AGENTS.md`.

Fix in slice 2, part 2, from the slice 1 review:

- The cut-off message compares `num_found` with the raw row count, not with the listings kept, and says "searched", not "uses". Add a test.
- `toListing` keeps `price` and `miles` only when they are numbers; `num_found` too. A string would reach the HTML unescaped.
- Date the hybrid input and the 50-listing message in the spec's Decisions.
- `page.ts` repeats the 60-mile radius; no test checks `rows` or `append_api_key`, or that a link that is not a web address stays plain text.

Lessons:

- Cloud threads start on Node 22; put Node 26 first on `PATH`.
- `pnpm slice:size` counts tests too. Slice 2 went over the 600-line cap because its tests are longer than its code. Plan slice 3 with room for them, and check MarketCheck's terms on keeping results for 24 hours before it starts.
- A failed search logs one fixed line, so the log doesn't say whether the key, the network or MarketCheck failed. Slice 3 reads MarketCheck's reply headers, so it can add a safe reason there.
