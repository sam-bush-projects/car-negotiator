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
| AC-8         | `packages/app/test/budget.test.ts`      | a new budget module, stored in Cloudflare KV                            |
| AC-10        | live procedure                          | `src/worker.ts` and the deployment config, with no account or store IDs |

- Hybrids are found by `build.powertrain_type` (`HEV`), checked on real replies on 2026-12-27.
- AC-8 uses the `Quota-Remaining` header, so calls from other tools on the account count too.
- The Worker entry waits for slice 4, so the public page never exists without the monthly limit and the sign-in. It builds the search with `marketCheckSearch(() => env.MARKETCHECK_API_KEY.get())`.
- MarketCheck's terms do not allow keeping results for 24 hours, so the product owner dropped AC-9 on 2026-12-29. See "Slice 3 detail".

Slice 2 ships in two PRs, because together they pass the 600-line cap. What gets built is the same:

- Part 1, merged in #5: AC-5 and AC-6 (`src/form.ts`, the 400 and 502 pages, the time limit).
- Part 2: AC-4 and AC-7, and the slice 1 review follow-ups: the cut-off message, the field type checks, the radius and the spec dates.

Slice 2 detail, reviewed 2026-12-27 by the main session:

- `src/form.ts` (new) reads and checks the form. Make, model and trim can't be blank. Year is 4 digits, mileage a whole number of 0 or more (blank is refused, `45,141` is fine), ZIP code 5 digits. An asking price that is not a number still counts as not given (AC-3).
- AC-5: any problem gives a 400 with the form again, one message per bad field that starts with the field's label, and what the buyer typed kept and escaped. MarketCheck is not called.
- AC-4: the handler takes the cars from `similarCars` when `estimatePrice` returns null. The page shows "Too few similar cars for an estimate", the table if there are any cars, and no estimate or gap. The status stays 200.
- AC-6: `marketCheckSearch(getApiKey, fetcher, timeoutMs = 10_000)` passes `fetcher` an `AbortSignal`; the limit covers reading the reply too. Every failure (key, network, timeout, status, unreadable reply) becomes an error whose message is fixed text, with no `cause`, URL or reply text. The handler catches any rejection, logs one fixed line with `console.error`, and shows a 502 "could not get listings" page.
- AC-7: `Listing` gains `priceIncludesFees` and `cleanTitle`, true only when `price_includes_fees` and `carfax_clean_title` are exactly `true`. A Notes column says "Price may not include dealer fees" and "Clean title not shown".
- Cut-off: `SearchResult` gains `returned`, the raw row count. The message is "MarketCheck found 80 listings. Only the first 50 were searched." It shows on the too-few page too. The AC-3 test that expects the old words changes with it.
- `toListing` checks every field's type: numbers must be finite numbers, texts must be strings. The 60-mile radius moves to `src/estimate.ts`, and the search and the page both import it.
- Extra tests: blank mileage is refused, a `javascript:` link stays plain text, `rows` is 50 and `append_api_key` is `false`.

Slice 3 detail, reviewed 2026-12-27 by the main session. It builds AC-8 only:

- AC-9 is dropped. MarketCheck's developer terms (https://developers.marketcheck.com/terms, updated 2026-10-20, read 2026-12-27) ban caching "beyond what is strictly necessary to render a single end-user request" (7.1), and what is held for one request must not answer later ones (7.2). Only Enterprise customers can negotiate this (7.4). Nothing from a reply is stored except the quota count and its reset time.
- `src/budget.ts` (new) owns the rule. `MIN_CALLS_LEFT = 50`. `monthlyBudget(store, now = () => new Date())` returns `{ check(), record(headers) }`. `store` is `BudgetStore`: `get(key): Promise<string | null>` and `put(key, value): Promise<void>`, which a Cloudflare KV binding fits.
- `record(headers)` reads `Quota-Remaining` (a whole number of 0 or more) and `Quota-Reset-Time`, and stores both as JSON under one fixed key. With no usable `Quota-Remaining`, it stores nothing and logs one fixed line. The reset time counts only when it is ahead and at most a day after the start of the next calendar month in UTC; otherwise the reset is that start. If the store fails, it logs one fixed line and the search goes on: MarketCheck itself blocks calls past 500.
- `check()` rejects with `MonthlyLimitError` when the stored count is 50 or less and `now` is before the stored reset time. No stored count, an unreadable one, or one from before the reset passes. The reset time comes from MarketCheck, so a call made just after midnight UTC but before their reset can't block the whole new month. If the store can't be read, `check()` rejects with another error: no count, no call.
- `marketCheckSearch(getApiKey, budget, fetcher, timeoutMs)`: `budget` is required, so no search can be built without the limit. It checks before the key is read or MarketCheck is called, and records every reply's headers before looking at its status, so error replies count too. `MonthlyLimitError` passes through; every other failure stays the fixed error of AC-6. The time limit covers the store too.
- `src/handler.ts` turns `MonthlyLimitError` into a 429 page with "Monthly search limit reached" and logs nothing. Any other failure stays 502.
- Tests: `test/budget.test.ts`, through `handlePriceCheck` and a made-up `Map` store. The existing tests only change to pass a budget.
- KV can take 60 seconds to show a write elsewhere. The 50 calls held back cover that.

Slice 4 detail, reviewed 2026-12-29 by the main session. AC-10 itself is a live procedure; the tests below guard the parts that code can prove:

- Sign-in is Cloudflare Access, attached to the Worker, so it covers every address of the Worker. `ctx.access` is set only when Access let the request in (https://developers.cloudflare.com/workers/configuration/cloudflare-access/). `src/worker.ts` (new) answers 403 with a plain page before anything else when it is missing. So the app is closed, not public, between the first deploy and turning Access on, and if Access is ever turned off.
- `src/worker.ts` default export is `{ fetch(request, env, ctx) }`. It calls `handlePriceCheck(request, marketCheckSearch(() => env.MARKETCHECK_API_KEY.get(), monthlyBudget(env.QUOTA)))`. `Env` is `{ MARKETCHECK_API_KEY: { get(): Promise<string> }; QUOTA: BudgetStore }`. `ctx` needs only `{ access?: unknown }`. No Cloudflare types package. The 403 page is `signInPage()` in `src/page.ts`; `html` moves from `src/handler.ts` to where both can use it, so the 403 has the same security headers.
- `packages/app/deploy/worker.json` (new, committed) has no account, store or namespace ID: name `price-check`, main, `compatibility_date`, `workers_dev: true`, `preview_urls: false`, KV binding `QUOTA` with no `id` (Wrangler creates the namespace on the first deploy and keeps it linked), Secrets Store binding `MARKETCHECK_API_KEY` with no `store_id`. Logs are on; `invocation_logs` is false and `traces` is off, because traces record request URLs and MarketCheck's URL holds the key. `redact_query_string` is true as a second guard.
- The template is not named `wrangler.json` because Wrangler auto-loads that name and every command in `packages/app` then fails on the missing `store_id`.
- `packages/app/deploy/config.mjs` (new) exports `deployConfig(template, storeId)`: returns a copy with `store_id` filled in and `main` made relative to `dist/`. It throws `Set SECRETS_STORE_ID` when the ID is missing or blank. It never prints the ID. Run directly, it reads `deploy/worker.json` and `SECRETS_STORE_ID` and writes `packages/app/dist/wrangler.json`, which is gitignored.
- `package.json`: `deploy:app` runs `node deploy/config.mjs && wrangler deploy --config dist/wrangler.json`. The account comes from `CLOUDFLARE_ACCOUNT_ID` or the Wrangler sign-in. `wrangler` is a dev dependency, pinned at 4.177.0. `pnpm-workspace.yaml` lists its build scripts (`esbuild`, `sharp`, `workerd`) as ignored.
- Nothing in CI deploys. Merging does not deploy.
- Tests: `test/worker.test.ts` (unit: 403 for GET and POST without Access, with no key read, store read or MarketCheck call; form, search, stored count and 429 with Access, through a stubbed global `fetch`), `test/deploy.test.ts` (unit: the committed config has no IDs, previews and traces off, bindings named as `Env`; `deployConfig` fills the ID, leaves the template unchanged and refuses a missing or blank one), `test/deploy.e2e.test.ts` (e2e: `config.mjs` with a made-up ID, then `wrangler deploy --dry-run` accepts the config and bundles the Worker, offline). The e2e test needs `vitest.e2e.config.ts` and a `test:e2e` script, as in `packages/harness`.
- Docs: the live procedure's exact steps go in `docs/setup.md` with their rows; `packages/app/AGENTS.md`, `AGENTS.md` Status and the spec's Live procedure results point there.
- Left out: a safe reason in the failed-search log line. AC-6 fixes one line; changing it needs its own review.

## Slices

| #   | State     | Branch                         | PR     |
| --- | --------- | ------------------------------ | ------ |
| 1   | merged    | `feat/price-check-slice-1`     | #4     |
| 2   | merged    | `claude/project-thread-tv46aj` | #5, #6 |
| 3   | merged    | `claude/project-thread-vyci0c` | #8     |
| 4   | in review | `claude/project-thread-sg9jg3` |        |

## Next session

Start line: `Run the live check of price-check AC-10 with docs/setup.md`, in a new session from latest main, after the product owner says to go live.

Now: branch `claude/project-thread-sg9jg3`, uncommitted none, last `pnpm check` passed, next action merge the slice 4 PR, then the steps under "price-check pilot" in `docs/setup.md`.

Read: `docs/setup.md` (price-check pilot), `packages/app/AGENTS.md`.

Before testers get access:

- MarketCheck's acceptable use policy (https://developers.marketcheck.com/acceptable-use, section 2.3, updated 2026-08-14, read 2026-12-27) says the free tier is "solely for evaluation and development purposes" and not "a production data source". It doesn't mention pilots. Ask the product owner first.
- The product owner gives the tester emails. They go only in the Access policy, never in the repo.

Lessons:

- Cloud threads start on Node 22; put Node 26 first on `PATH`.
- `pnpm slice:size` counts tests too. Plan slices with room for them.
- `wrangler dev` with an `access.dev` block in the config simulates a signed-in person; without it, `ctx.access` is missing and the app answers 403. Both were tried on 2026-12-29.
- Wrangler reads `--outdir` relative to the config file, not the current folder.
- A failed search logs one fixed line, so the log doesn't say whether the key, the store, the network or MarketCheck failed. Adding a safe reason is a possible follow-up.
