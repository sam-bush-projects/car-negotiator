# packages/app

The product: a website for a Cloudflare Worker. Today it checks a used car's price against similar cars nearby. It is not deployed. Only a human deploys it: `docs/setup.md`, price-check pilot.

## Commands

```sh
pnpm --filter @ai-bootstrap/app test   # its tests (also run by pnpm check)
pnpm --filter @ai-bootstrap/app test:e2e  # Wrangler dry run of the deploy config, offline
pnpm --filter @ai-bootstrap/app deploy:app  # human only: needs SECRETS_STORE_ID and a Cloudflare sign-in
```

## Map

| Path                        | What it is                                                             |
| --------------------------- | ---------------------------------------------------------------------- |
| `src/worker.ts`             | The Worker entry. Nothing is served without Cloudflare Access.         |
| `deploy/worker.json`        | The Worker config, with no account, store or namespace ID.             |
| `deploy/config.mjs`         | Writes `dist/wrangler.json` with the store ID, for `deploy:app`.       |
| `src/estimate.ts`           | Domain rules: which cars are similar, and the estimate. The only copy. |
| `src/budget.ts`             | Domain rule: the monthly limit on MarketCheck calls. The only copy.    |
| `src/marketcheck.ts`        | The only code that calls MarketCheck. Inventory Search, within budget. |
| `src/form.ts`               | Reads and checks the form.                                             |
| `src/handler.ts`            | Runs one search, shows the estimate, too few cars, limit or error.     |
| `src/page.ts`               | The HTML. Escapes everything that comes from outside.                  |
| `test/fixtures/marketcheck` | Made-up cars in the shape of a real reply; see its `README.md`.        |

## Specs

- `docs/specs/price-check.md` → `test/estimate.test.ts` (AC-1, AC-2), `test/price-check.test.ts` (AC-3 to AC-5, AC-7), `test/marketcheck.test.ts` (AC-6), `test/budget.test.ts` (AC-8), `test/worker.test.ts`, `test/deploy.test.ts` and `test/deploy.e2e.test.ts` (AC-10; its live procedure is in `docs/setup.md`)

## Gotchas

- MarketCheck takes its key in the URL. Never log or show a request URL.
- Every request must pass the `ctx.access` check in `src/worker.ts` before anything else.
- Keep traces and invocation logs off in `deploy/worker.json`: traces record request URLs, which hold the key.
- Never add a `wrangler.json` to this folder: without a store ID it makes every Wrangler command run here fail.
- The free plan allows 500 calls a month. `src/budget.ts` stops at 50 calls left.
- Build every search with `marketCheckSearch(getApiKey, monthlyBudget(store))`. The store is a KV binding.
- MarketCheck's terms ban caching replies. Store only the quota count and its reset time, never listings.
- Never call another MarketCheck service without the product owner's agreement: they have per-call fees on paid plans.
- The key and the Cloudflare account and store IDs never go in this repo. It is public.
