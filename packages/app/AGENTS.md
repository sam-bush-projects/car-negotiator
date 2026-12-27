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
| `src/marketcheck.ts`        | The only code that calls MarketCheck. Inventory Search only.           |
| `src/form.ts`               | Reads and checks the form.                                             |
| `src/handler.ts`            | Runs one search, shows the estimate, too few cars or an error.         |
| `src/page.ts`               | The HTML. Escapes everything that comes from outside.                  |
| `test/fixtures/marketcheck` | Made-up cars in the shape of a real reply; see its `README.md`.        |

## Specs

- `docs/specs/price-check.md` → `test/estimate.test.ts` (AC-1, AC-2), `test/price-check.test.ts` (AC-3 to AC-5, AC-7), `test/marketcheck.test.ts` (AC-6)

## Gotchas

- MarketCheck takes its key in the URL. Never log or show a request URL.
- The free plan allows 500 calls a month. The Worker entry comes in slice 4, after the monthly limit (slice 3) and together with the sign-in.
- Never call another MarketCheck service without the product owner's agreement: they have per-call fees on paid plans.
- The key and the Cloudflare account and store IDs never go in this repo. It is public.
