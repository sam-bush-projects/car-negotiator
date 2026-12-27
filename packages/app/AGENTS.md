# packages/app

The product: a website for a Cloudflare Worker. Today it checks a used car's price against similar cars nearby. It has no Worker entry yet, so nothing can be deployed.

## Commands

```sh
pnpm --filter @ai-bootstrap/app test   # its tests (also run by pnpm check)
```

## Map

| Path                        | What it is                                                             |
| --------------------------- | ---------------------------------------------------------------------- |
| `src/estimate.ts`           | Domain rules: which cars are similar, and the estimate. The only copy. |
| `src/budget.ts`             | Domain rule: the monthly limit on MarketCheck calls. The only copy.    |
| `src/marketcheck.ts`        | The only code that calls MarketCheck. Inventory Search, within budget. |
| `src/form.ts`               | Reads and checks the form.                                             |
| `src/handler.ts`            | Runs one search, shows the estimate, too few cars, limit or error.     |
| `src/page.ts`               | The HTML. Escapes everything that comes from outside.                  |
| `test/fixtures/marketcheck` | Made-up cars in the shape of a real reply; see its `README.md`.        |

## Specs

- `docs/specs/price-check.md` → `test/estimate.test.ts` (AC-1, AC-2), `test/price-check.test.ts` (AC-3 to AC-5, AC-7), `test/marketcheck.test.ts` (AC-6), `test/budget.test.ts` (AC-8); AC-9 is not built (see Gotchas)

## Gotchas

- MarketCheck takes its key in the URL. Never log or show a request URL.
- The free plan allows 500 calls a month. `src/budget.ts` stops at 50 calls left. The Worker entry comes in slice 4, together with the sign-in.
- Build every search with `marketCheckSearch(getApiKey, monthlyBudget(store))`. The store is a KV binding.
- MarketCheck's terms ban caching replies. Store only the quota count and its reset time, never listings.
- Never call another MarketCheck service without the product owner's agreement: they have per-call fees on paid plans.
- The key and the Cloudflare account and store IDs never go in this repo. It is public.
